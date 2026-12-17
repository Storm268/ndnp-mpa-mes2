import { createClient } from '@/lib/supabase/server'
import { createClient as createSupabaseAdmin } from '@supabase/supabase-js'
import { resolveEffectiveRole } from '@/lib/supabase/client'
import PatrolDashboardClient, {
  type PatrolLogItem,
  type CSIncidentItem,
} from '@/components/patrol/PatrolDashboardClient'
import {
  loadPublicFeedbackMap,
  mergeReportWithPublicFeedback,
} from '@/lib/incidents/public-feedback'

export const dynamic = 'force-dynamic'

const REVIEW_ROLES = ['system_admin', 'park_manager', 'harbour_master', 'ranger', 'scientist']

export default async function PatrolDashboard() {
  const supabase = await createClient()

  const {
    data: { user },
  } = await supabase.auth.getUser()

  let canReview = false
  if (user) {
    const { data: profile } = await supabase
      .from('profiles')
      .select('role')
      .eq('id', user.id)
      .single()
    const effectiveRole = resolveEffectiveRole(profile?.role, user.app_metadata)
    canReview = REVIEW_ROLES.includes(effectiveRole)
  }

  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
  const feedbackDb =
    serviceKey && supabaseUrl ? createSupabaseAdmin(supabaseUrl, serviceKey) : supabase

  const [
    { data: activePatrols },
    { data: recentPatrols },
    incidentsRes,
    { data: linkedAlerts },
  ] = await Promise.all([
    supabase
      .from('patrol_logs')
      .select('id, ranger_id, patrol_type, sector, start_lat, start_lng, start_time, violations, warnings, vessel_id, profiles(full_name)')
      .eq('is_active', true)
      .order('start_time', { ascending: false }),
    supabase
      .from('patrol_logs')
      .select('id, ranger_id, patrol_type, sector, start_time, end_time, violations, warnings, fuel_used_l, profiles(full_name)')
      .eq('is_active', false)
      .order('start_time', { ascending: false })
      .limit(20),
    supabase
      .from('citizen_science_reports')
      .select('*')
      .eq('report_type', 'environmental_incident')
      .order('created_at', { ascending: false })
      .limit(200),
    supabase
      .from('alerts')
      .select('related_record_id, recipients')
      .eq('related_table', 'citizen_science_reports'),
  ])

  const csIncidents = (incidentsRes.data ?? []) as CSIncidentItem[]
  const feedbackMap = await loadPublicFeedbackMap(
    feedbackDb,
    csIncidents.map((inc) => inc.id)
  )

  const resolvedRecordIds = new Set<string>()
  for (const al of linkedAlerts ?? []) {
    const rec = al.recipients as Record<string, unknown> | null
    if (
      typeof al.related_record_id === 'string' &&
      rec &&
      typeof rec.resolved_at === 'string'
    ) {
      resolvedRecordIds.add(al.related_record_id)
    }
  }

  const normalizedActive = (activePatrols ?? []).map((p: Record<string, unknown>) => ({
    ...p,
    profiles: Array.isArray(p.profiles) ? (p.profiles[0] ?? null) : (p.profiles ?? null),
  })) as PatrolLogItem[]

  const normalizedRecent = (recentPatrols ?? []).map((p: Record<string, unknown>) => ({
    ...p,
    profiles: Array.isArray(p.profiles) ? (p.profiles[0] ?? null) : (p.profiles ?? null),
  })) as PatrolLogItem[]

  const normalizedIncidents: CSIncidentItem[] = csIncidents.map((inc) => {
    const merged = mergeReportWithPublicFeedback(inc, feedbackMap.get(inc.id))
    return {
      ...merged,
      is_resolved: resolvedRecordIds.has(inc.id),
    }
  })

  return (
    <PatrolDashboardClient
      activePatrols={normalizedActive}
      recentPatrols={normalizedRecent}
      initialIncidents={normalizedIncidents}
      canReview={canReview}
    />
  )
}
