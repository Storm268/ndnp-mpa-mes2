import { NextRequest, NextResponse } from 'next/server'
import { createClient as createServerClient } from '@/lib/supabase/server'
import { createClient as createSupabaseAdmin } from '@supabase/supabase-js'
import { MANAGER_ROLES, resolveEffectiveRole } from '@/lib/supabase/client'
import { STARTER_RESTORATION_SITES } from '@/lib/map/gis-catalog'
import {
  loadRestorationSites,
  saveRestorationSites,
  validateRestorationSiteInput,
} from '@/lib/map/gis-persistence'

export const dynamic = 'force-dynamic'

const RESTORATION_EDITOR_ROLES = new Set<string>([...MANAGER_ROLES, 'scientist'])

async function authorizeRestorationEditor() {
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
  if (!RESTORATION_EDITOR_ROLES.has(effectiveRole)) {
    return {
      error: NextResponse.json(
        { error: 'Forbidden — only System Admins, Park Managers, Harbour Master, or Scientists can edit restoration sites.' },
        { status: 403 }
      ),
    }
  }

  return { admin, user, profile, effectiveRole }
}

export async function GET() {
  try {
    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
    const db =
      supabaseUrl && serviceKey
        ? createSupabaseAdmin(supabaseUrl, serviceKey)
        : await createServerClient()

    const sites = await loadRestorationSites(db)
    return NextResponse.json({ sites }, { headers: { 'Cache-Control': 'no-store' } })
  } catch (err) {
    console.error('GET /api/admin/restoration-sites error:', err)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  try {
    const auth = await authorizeRestorationEditor()
    if ('error' in auth) return auth.error

    const body = await request.json()
    const actorLabel = auth.profile?.full_name || auth.user.email || 'GIS Manager'

    // Support resetting starter sites if requested explicitly
    if (body?.action === 'reset_starters') {
      const saved = await saveRestorationSites(auth.admin, STARTER_RESTORATION_SITES, auth.user.id, actorLabel)
      if (!saved.ok) return NextResponse.json({ error: saved.error }, { status: 500 })
      return NextResponse.json({ success: true, sites: saved.sites })
    }

    const check = validateRestorationSiteInput({ ...body, isStarter: false })
    if (!check.ok) {
      return NextResponse.json({ error: check.error }, { status: 400 })
    }

    const existing = await loadRestorationSites(auth.admin)
    const nextSites = [
      { ...check.site, updatedBy: actorLabel },
      ...existing.filter((s) => s.id !== check.site.id),
    ]

    const saved = await saveRestorationSites(auth.admin, nextSites, auth.user.id, actorLabel)
    if (!saved.ok) return NextResponse.json({ error: saved.error }, { status: 500 })

    try {
      await auth.admin.from('audit_log').insert({
        user_id: auth.user.id,
        user_email: auth.profile?.email ?? auth.user.email ?? null,
        user_role: auth.profile?.role ?? 'park_manager',
        action_type: 'create',
        table_name: 'restoration_sites',
        after_value: {
          description: `Added restoration site "${check.site.name}" (${check.site.restorationType})`,
          siteId: check.site.id,
        },
        ip_address: request.headers.get('x-forwarded-for') || null,
      })
    } catch {
      // Non-blocking audit
    }

    return NextResponse.json({ success: true, site: check.site, sites: saved.sites }, { status: 201 })
  } catch (err) {
    console.error('POST /api/admin/restoration-sites error:', err)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}

export async function PUT(request: NextRequest) {
  try {
    const auth = await authorizeRestorationEditor()
    if ('error' in auth) return auth.error

    const body = await request.json()
    const check = validateRestorationSiteInput(body)
    if (!check.ok) {
      return NextResponse.json({ error: check.error }, { status: 400 })
    }

    const actorLabel = auth.profile?.full_name || auth.user.email || 'GIS Manager'
    const existing = await loadRestorationSites(auth.admin)
    const found = existing.some((s) => s.id === check.site.id)
    const nextSites = found
      ? existing.map((s) => (s.id === check.site.id ? { ...check.site, updatedBy: actorLabel } : s))
      : [{ ...check.site, updatedBy: actorLabel }, ...existing]

    const saved = await saveRestorationSites(auth.admin, nextSites, auth.user.id, actorLabel)
    if (!saved.ok) return NextResponse.json({ error: saved.error }, { status: 500 })

    try {
      await auth.admin.from('audit_log').insert({
        user_id: auth.user.id,
        user_email: auth.profile?.email ?? auth.user.email ?? null,
        user_role: auth.profile?.role ?? 'park_manager',
        action_type: 'update',
        table_name: 'restoration_sites',
        after_value: {
          description: `Updated restoration site "${check.site.name}" (${check.site.restorationType})`,
          siteId: check.site.id,
        },
        ip_address: request.headers.get('x-forwarded-for') || null,
      })
    } catch {
      // Non-blocking audit
    }

    return NextResponse.json({ success: true, site: check.site, sites: saved.sites })
  } catch (err) {
    console.error('PUT /api/admin/restoration-sites error:', err)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const auth = await authorizeRestorationEditor()
    if ('error' in auth) return auth.error

    const id = request.nextUrl.searchParams.get('id')?.trim()
    if (!id) return NextResponse.json({ error: 'Restoration site id is required.' }, { status: 400 })

    const actorLabel = auth.profile?.full_name || auth.user.email || 'GIS Manager'
    const existing = await loadRestorationSites(auth.admin)
    const target = existing.find((s) => s.id === id)
    if (!target) return NextResponse.json({ error: 'Restoration site not found.' }, { status: 404 })

    const nextSites = existing.filter((s) => s.id !== id)
    const saved = await saveRestorationSites(auth.admin, nextSites, auth.user.id, actorLabel)
    if (!saved.ok) return NextResponse.json({ error: saved.error }, { status: 500 })

    try {
      await auth.admin.from('audit_log').insert({
        user_id: auth.user.id,
        user_email: auth.profile?.email ?? auth.user.email ?? null,
        user_role: auth.profile?.role ?? 'park_manager',
        action_type: 'delete',
        table_name: 'restoration_sites',
        after_value: {
          description: `Deleted restoration site "${target.name}"`,
          siteId: id,
        },
        ip_address: request.headers.get('x-forwarded-for') || null,
      })
    } catch {
      // Non-blocking audit
    }

    return NextResponse.json({ success: true, sites: saved.sites })
  } catch (err) {
    console.error('DELETE /api/admin/restoration-sites error:', err)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
