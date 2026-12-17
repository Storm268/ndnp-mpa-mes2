import { NextRequest, NextResponse } from 'next/server'
import { createClient as createServerClient } from '@/lib/supabase/server'
import { createClient as createSupabaseAdmin } from '@supabase/supabase-js'
import { MANAGER_ROLES, resolveEffectiveRole } from '@/lib/supabase/client'
import {
  enrichAndAnalyzeParkLayers,
  isSafeHttpsUrl,
  type CobiReviewStatus,
  type LayerGroupId,
  type RawParkLayer,
} from '@/lib/map/gis-catalog'
import { loadGisGovernanceConfig, saveGisGovernanceConfig } from '@/lib/map/gis-persistence'

export const dynamic = 'force-dynamic'

const DEFINITION_EDITOR_ROLES = new Set<string>([...MANAGER_ROLES, 'scientist'])
const VALID_GROUPS = new Set<LayerGroupId>(['habitats', 'restoration', 'marine_use', 'heritage_park'])
const VALID_COBI_STATUS = new Set<CobiReviewStatus>(['cobi_verified', 'pending_cobi_review', 'custom'])

async function authorizeEditor() {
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
  if (!DEFINITION_EDITOR_ROLES.has(effectiveRole)) {
    return {
      error: NextResponse.json(
        { error: 'Forbidden — only System Admins, Park Managers, Harbour Master, or Scientists/COBI can edit GIS definitions.' },
        { status: 403 }
      ),
    }
  }

  return { admin, user, profile, effectiveRole }
}

export async function GET() {
  try {
    const supabase = await createServerClient()
    const {
      data: { user },
    } = await supabase.auth.getUser()
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
    const db =
      supabaseUrl && serviceKey
        ? createSupabaseAdmin(supabaseUrl, serviceKey)
        : supabase

    const [{ data, error }, governance] = await Promise.all([
      db
        .from('park_layers')
        .select('id, name, description, color, opacity, is_visible, created_at, updated_at, file_name, feature_count')
        .order('name'),
      loadGisGovernanceConfig(db),
    ])

    if (error) {
      return NextResponse.json({ error: 'Failed to load GIS layer governance data.' }, { status: 500 })
    }

    const analysis = enrichAndAnalyzeParkLayers((data ?? []) as RawParkLayer[], governance)

    return NextResponse.json(
      {
        allLayers: analysis.allLayers,
        visibleCanonicalLayers: analysis.visibleCanonicalLayers,
        duplicateClusters: analysis.duplicateClusters,
        hiddenDuplicatesCount: analysis.hiddenDuplicatesCount,
        governance,
      },
      { headers: { 'Cache-Control': 'no-store' } }
    )
  } catch (err) {
    console.error('GET /api/admin/gis-governance error:', err)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}

export async function PUT(request: NextRequest) {
  try {
    const auth = await authorizeEditor()
    if ('error' in auth) return auth.error

    const body = await request.json()
    const current = await loadGisGovernanceConfig(auth.admin)
    const actorLabel = auth.profile?.full_name || auth.user.email || 'GIS Editor'

    // Support updating either a layer's COBI definition OR custom Allen Coral Atlas tile URL
    if (body?.mode === 'aca_tile_url') {
      const rawUrl = typeof body.customAcaTileUrl === 'string' ? body.customAcaTileUrl.trim() : ''
      if (rawUrl && !isSafeHttpsUrl(rawUrl)) {
        return NextResponse.json(
          { error: 'Custom Allen Coral Atlas tile URL must be a valid HTTPS endpoint.' },
          { status: 400 }
        )
      }
      const nextConfig = {
        ...current,
        customAcaTileUrl: rawUrl || null,
      }
      const saved = await saveGisGovernanceConfig(auth.admin, nextConfig, auth.user.id, actorLabel)
      if (!saved.ok) return NextResponse.json({ error: saved.error }, { status: 500 })
      return NextResponse.json({ success: true, governance: saved.config })
    }

    const layerId = typeof body?.layerId === 'string' ? body.layerId.trim() : ''
    const whatItIs = typeof body?.whatItIs === 'string' ? body.whatItIs.trim().slice(0, 1200) : ''
    const whyItMatters = typeof body?.whyItMatters === 'string' ? body.whyItMatters.trim().slice(0, 1200) : ''
    const rulesGuidance = typeof body?.rulesGuidance === 'string' ? body.rulesGuidance.trim().slice(0, 1200) : ''
    const groupId = body?.groupId as LayerGroupId
    const cobiStatus = body?.cobiStatus as CobiReviewStatus
    const cobiNotes = typeof body?.cobiNotes === 'string' ? body.cobiNotes.trim().slice(0, 600) : ''

    if (!layerId) {
      return NextResponse.json({ error: 'Layer ID is required.' }, { status: 400 })
    }
    if (whatItIs.length < 10) {
      return NextResponse.json(
        { error: 'Please provide a plain-language explanation ("What it is") of at least 10 characters.' },
        { status: 400 }
      )
    }
    if (!VALID_GROUPS.has(groupId)) {
      return NextResponse.json({ error: 'Invalid parent layer group.' }, { status: 400 })
    }
    if (!VALID_COBI_STATUS.has(cobiStatus)) {
      return NextResponse.json({ error: 'Invalid COBI review status.' }, { status: 400 })
    }

    const nowIso = new Date().toISOString()
    const nextConfig = {
      ...current,
      overridesByLayerId: {
        ...current.overridesByLayerId,
        [layerId]: {
          whatItIs,
          whyItMatters,
          rulesGuidance,
          groupId,
          cobiStatus,
          cobiNotes: cobiNotes || undefined,
          reviewedBy: actorLabel,
          reviewedAt: nowIso,
        },
      },
    }

    const saved = await saveGisGovernanceConfig(auth.admin, nextConfig, auth.user.id, actorLabel)
    if (!saved.ok) {
      return NextResponse.json({ error: saved.error }, { status: 500 })
    }

    // Mirror plain-language summary into park_layers.description for universal DB compatibility
    await auth.admin
      .from('park_layers')
      .update({ description: whatItIs })
      .eq('id', layerId)

    // Non-blocking audit log
    try {
      await auth.admin.from('audit_log').insert({
        user_id: auth.user.id,
        user_email: auth.profile?.email ?? auth.user.email ?? null,
        user_role: auth.profile?.role ?? 'park_manager',
        action_type: 'update',
        table_name: 'park_layers',
        record_id: layerId,
        after_value: {
          description: `Updated plain-language GIS definition (${cobiStatus})`,
          groupId,
          cobiStatus,
        },
        ip_address: request.headers.get('x-forwarded-for') || null,
      })
    } catch {
      // Non-blocking audit entry
    }

    return NextResponse.json({
      success: true,
      governance: saved.config,
    })
  } catch (err) {
    console.error('PUT /api/admin/gis-governance error:', err)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
