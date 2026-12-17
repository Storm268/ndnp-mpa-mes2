import { NextRequest, NextResponse } from 'next/server'
import { createClient as createServerClient } from '@/lib/supabase/server'
import { createClient as createSupabaseAdmin } from '@supabase/supabase-js'
import { MANAGER_ROLES, resolveEffectiveRole } from '@/lib/supabase/client'
import {
  loadGisGovernanceConfig,
  mergeGeojsonCollections,
  saveGisGovernanceConfig,
} from '@/lib/map/gis-persistence'

export const dynamic = 'force-dynamic'

type DuplicateAction = 'merge' | 'archive' | 'unarchive' | 'promote'

async function authorizeManager() {
  const supabase = await createServerClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return { error: NextResponse.json({ error: 'Unauthorized' }, { status: 401 }) }

  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
  if (!serviceKey || !supabaseUrl) {
    return { error: NextResponse.json({ error: 'Server configuration missing' }, { status: 500 }) }
  }

  const admin = createSupabaseAdmin(supabaseUrl, serviceKey)
  const { data: profile } = await admin
    .from('profiles')
    .select('role, full_name, email')
    .eq('id', user.id)
    .single()

  const effectiveRole = resolveEffectiveRole(profile?.role, user.app_metadata)
  if (!MANAGER_ROLES.includes(effectiveRole)) {
    return {
      error: NextResponse.json(
        { error: 'Forbidden — only System Admins, Park Managers, and the Harbour Master can consolidate duplicate GIS layers.' },
        { status: 403 }
      ),
    }
  }

  return { admin, user, profile, effectiveRole }
}

export async function POST(request: NextRequest) {
  try {
    const auth = await authorizeManager()
    if ('error' in auth) return auth.error

    const body = await request.json()
    const action = body?.action as DuplicateAction
    const actorLabel = auth.profile?.full_name || auth.user.email || 'Admin'
    const current = await loadGisGovernanceConfig(auth.admin)

    if (action === 'merge') {
      const sourceLayerId = typeof body?.sourceLayerId === 'string' ? body.sourceLayerId.trim() : ''
      const targetLayerId = typeof body?.targetLayerId === 'string' ? body.targetLayerId.trim() : ''

      if (!sourceLayerId || !targetLayerId || sourceLayerId === targetLayerId) {
        return NextResponse.json(
          { error: 'Distinct source duplicate layer ID and canonical target layer ID are required.' },
          { status: 400 }
        )
      }

      const [{ data: sourceLayer, error: srcErr }, { data: targetLayer, error: tgtErr }] = await Promise.all([
        auth.admin.from('park_layers').select('id, name, geojson, feature_count').eq('id', sourceLayerId).single(),
        auth.admin.from('park_layers').select('id, name, geojson, feature_count').eq('id', targetLayerId).single(),
      ])

      if (srcErr || !sourceLayer || tgtErr || !targetLayer) {
        return NextResponse.json({ error: 'Could not locate both layers for merging.' }, { status: 404 })
      }

      const { merged, addedCount, skippedDuplicates } = mergeGeojsonCollections(
        targetLayer.geojson,
        sourceLayer.geojson
      )

      const { error: updateTargetErr } = await auth.admin
        .from('park_layers')
        .update({
          geojson: merged,
          feature_count: merged.features.length,
          is_visible: true,
        })
        .eq('id', targetLayerId)

      if (updateTargetErr) {
        return NextResponse.json({ error: `Merge failed: ${updateTargetErr.message}` }, { status: 500 })
      }

      // Archive / hide the merged duplicate source row (non-destructive safety)
      await auth.admin
        .from('park_layers')
        .update({ is_visible: false })
        .eq('id', sourceLayerId)

      const hiddenSet = new Set(current.hiddenDuplicateIds)
      hiddenSet.add(sourceLayerId)
      const unhiddenSet = new Set(current.unhiddenLayerIds)
      unhiddenSet.delete(sourceLayerId)

      const saved = await saveGisGovernanceConfig(
        auth.admin,
        {
          ...current,
          hiddenDuplicateIds: Array.from(hiddenSet),
          unhiddenLayerIds: Array.from(unhiddenSet),
        },
        auth.user.id,
        actorLabel
      )

      if (!saved.ok) {
        return NextResponse.json({ error: saved.error }, { status: 500 })
      }

      try {
        await auth.admin.from('audit_log').insert({
          user_id: auth.user.id,
          user_email: auth.profile?.email ?? auth.user.email ?? null,
          user_role: auth.profile?.role ?? 'system_admin',
          action_type: 'update',
          table_name: 'park_layers',
          record_id: targetLayerId,
          after_value: {
            description: `Merged duplicate layer "${sourceLayer.name}" into canonical "${targetLayer.name}" (+${addedCount} unique features, ${skippedDuplicates} identical geometries skipped)`,
            sourceLayerId,
            targetLayerId,
            addedCount,
            skippedDuplicates,
          },
          ip_address: request.headers.get('x-forwarded-for') || null,
        })
      } catch {
        // Non-blocking audit
      }

      return NextResponse.json({
        success: true,
        message: `Merged ${addedCount} unique feature${addedCount !== 1 ? 's' : ''} into "${targetLayer.name}" (${skippedDuplicates} duplicate geometr${skippedDuplicates !== 1 ? 'ies' : 'y'} skipped) and archived "${sourceLayer.name}".`,
        addedCount,
        skippedDuplicates,
        totalFeatures: merged.features.length,
      })
    }

    if (action === 'archive' || action === 'unarchive') {
      const layerId = typeof body?.layerId === 'string' ? body.layerId.trim() : ''
      if (!layerId) return NextResponse.json({ error: 'Layer ID is required.' }, { status: 400 })

      const hiddenSet = new Set(current.hiddenDuplicateIds)
      const unhiddenSet = new Set(current.unhiddenLayerIds)

      if (action === 'archive') {
        hiddenSet.add(layerId)
        unhiddenSet.delete(layerId)
        await auth.admin.from('park_layers').update({ is_visible: false }).eq('id', layerId)
      } else {
        hiddenSet.delete(layerId)
        unhiddenSet.add(layerId)
        await auth.admin.from('park_layers').update({ is_visible: true }).eq('id', layerId)
      }

      const saved = await saveGisGovernanceConfig(
        auth.admin,
        {
          ...current,
          hiddenDuplicateIds: Array.from(hiddenSet),
          unhiddenLayerIds: Array.from(unhiddenSet),
        },
        auth.user.id,
        actorLabel
      )
      if (!saved.ok) return NextResponse.json({ error: saved.error }, { status: 500 })

      return NextResponse.json({
        success: true,
        message: action === 'archive' ? 'Duplicate layer archived and hidden from map views.' : 'Layer restored to map views.',
      })
    }

    if (action === 'promote') {
      const clusterKey = typeof body?.clusterKey === 'string' ? body.clusterKey.trim() : ''
      const layerId = typeof body?.layerId === 'string' ? body.layerId.trim() : ''
      const previousCanonicalId = typeof body?.previousCanonicalId === 'string' ? body.previousCanonicalId.trim() : ''

      if (!clusterKey || !layerId) {
        return NextResponse.json({ error: 'Cluster key and layer ID are required.' }, { status: 400 })
      }

      const hiddenSet = new Set(current.hiddenDuplicateIds)
      hiddenSet.delete(layerId)
      if (previousCanonicalId && previousCanonicalId !== layerId) {
        hiddenSet.add(previousCanonicalId)
        await auth.admin.from('park_layers').update({ is_visible: false }).eq('id', previousCanonicalId)
      }
      await auth.admin.from('park_layers').update({ is_visible: true }).eq('id', layerId)

      const saved = await saveGisGovernanceConfig(
        auth.admin,
        {
          ...current,
          hiddenDuplicateIds: Array.from(hiddenSet),
          canonicalOverrides: {
            ...current.canonicalOverrides,
            [clusterKey]: layerId,
          },
        },
        auth.user.id,
        actorLabel
      )
      if (!saved.ok) return NextResponse.json({ error: saved.error }, { status: 500 })

      return NextResponse.json({
        success: true,
        message: 'Promoted layer to canonical primary map layer.',
      })
    }

    return NextResponse.json({ error: 'Unsupported duplicate consolidation action.' }, { status: 400 })
  } catch (err) {
    console.error('POST /api/admin/gis-duplicates error:', err)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
