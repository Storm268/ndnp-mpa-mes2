import { NextRequest, NextResponse } from 'next/server'
import { createClient as createServerClient } from '@/lib/supabase/server'
import { createClient as createSupabaseAdmin } from '@supabase/supabase-js'
import { MANAGER_ROLES, resolveEffectiveRole } from '@/lib/supabase/client'
import {
  loadNotificationRoutingConfig,
  saveNotificationRoutingConfig,
  validateRoutingRules,
} from '@/lib/incidents/routing'

export const dynamic = 'force-dynamic'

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
        { error: 'Forbidden — only System Admins, Park Managers, and the Harbour Master can manage notification routing.' },
        { status: 403 }
      ),
    }
  }

  return { admin, user, profile, effectiveRole }
}

export async function GET() {
  try {
    const auth = await authorizeManager()
    if ('error' in auth) return auth.error

    const config = await loadNotificationRoutingConfig(auth.admin)
    return NextResponse.json(
      {
        config,
        emailProviderConfigured: Boolean(process.env.RESEND_API_KEY?.trim()),
      },
      { headers: { 'Cache-Control': 'no-store' } }
    )
  } catch (err) {
    console.error('GET /api/admin/notification-routing error:', err)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}

export async function PUT(request: NextRequest) {
  try {
    const auth = await authorizeManager()
    if ('error' in auth) return auth.error

    const body = await request.json()
    const validation = validateRoutingRules(body?.rules)
    if (!validation.ok) {
      return NextResponse.json({ error: validation.error }, { status: 400 })
    }

    const actorLabel = auth.profile?.full_name || auth.user.email || 'Manager'
    const saved = await saveNotificationRoutingConfig(
      auth.admin,
      validation.rules,
      auth.user.id,
      actorLabel
    )

    if (!saved.ok) {
      return NextResponse.json({ error: saved.error }, { status: 500 })
    }

    // Immutable audit trail (non-blocking)
    try {
      await auth.admin.from('audit_log').insert({
        user_id: auth.user.id,
        user_email: auth.profile?.email ?? auth.user.email ?? null,
        user_role: auth.profile?.role ?? 'park_manager',
        action_type: 'update',
        table_name: 'notification_routing',
        after_value: {
          description: `Updated automated Park Incident officer notification routing (${validation.rules.length} rules)`,
          rules: validation.rules.map((r) => ({
            id: r.id,
            officerName: r.officerName,
            officerRole: r.officerRole,
            emailEnabled: r.emailEnabled,
            inAppEnabled: r.inAppEnabled,
          })),
        },
        ip_address: request.headers.get('x-forwarded-for') || null,
      })
    } catch {
      // Non-blocking audit log
    }

    return NextResponse.json({
      success: true,
      config: saved.config,
      emailProviderConfigured: Boolean(process.env.RESEND_API_KEY?.trim()),
    })
  } catch (err) {
    console.error('PUT /api/admin/notification-routing error:', err)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
