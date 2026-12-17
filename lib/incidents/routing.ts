/**
 * Automated Officer Notification Routing & Email Dispatch
 * Routes Park Incidents automatically by category/subcategory:
 * - Heritage (Looting, Removal of Artifacts, Unauthorized Bonfires, Structural Damage) -> Desley (Heritage Manager)
 * - Oil Spill / Marine Pollution & Boat Grounding -> Edward (Harbour Master)
 * - General Marine & Terrestrial Incidents -> Duty Park Manager
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import {
  getIncidentProcedure,
  getIncidentTypeLabel,
  type IncidentCategory,
} from '@/lib/incidents/categories'

export type OfficerRoutingRuleId = 'heritage_manager' | 'harbour_master' | 'duty_manager'

export interface OfficerRoutingRule {
  id: OfficerRoutingRuleId
  officerName: string
  officerRole: string
  email: string
  emailEnabled: boolean
  inAppEnabled: boolean
  triggerSummary: string
  badgeColor: string
}

export interface NotificationRoutingConfig {
  rules: OfficerRoutingRule[]
  updatedAt: string | null
  updatedBy: string | null
}

export interface ResolvedOfficerRoute {
  ruleId: OfficerRoutingRuleId
  officerName: string
  officerRole: string
  email: string
  emailEnabled: boolean
  inAppEnabled: boolean
  badgeColor: string
  triggerReason: string
}

export type EmailDispatchStatus = 'sent' | 'queued_no_provider' | 'disabled' | 'failed'

export interface EmailDispatchResult {
  status: EmailDispatchStatus
  providerId?: string
  note?: string
}

export const DEFAULT_ROUTING_RULES: OfficerRoutingRule[] = [
  {
    id: 'heritage_manager',
    officerName: 'Desley',
    officerRole: 'Heritage Manager',
    email: 'heritage@nationalparksantigua.com',
    emailEnabled: true,
    inAppEnabled: true,
    triggerSummary: 'All Heritage incidents (Looting, Removal of Artifacts, Unauthorized Bonfires, Structural Damage)',
    badgeColor: '#f59e0b',
  },
  {
    id: 'harbour_master',
    officerName: 'Edward',
    officerRole: 'Harbour Master',
    email: 'harbourmaster@nationalparksantigua.com',
    emailEnabled: true,
    inAppEnabled: true,
    triggerSummary: 'Oil Spill / Marine Pollution & Boat Grounding / Vessel Stranding',
    badgeColor: '#6366f1',
  },
  {
    id: 'duty_manager',
    officerName: 'Duty Park Manager',
    officerRole: 'Park Operations',
    email: 'operations@nationalparksantigua.com',
    emailEnabled: true,
    inAppEnabled: true,
    triggerSummary: 'All other Marine & Terrestrial Park Incidents',
    badgeColor: '#0d9488',
  },
]

export const DEFAULT_NOTIFICATION_ROUTING: NotificationRoutingConfig = {
  rules: DEFAULT_ROUTING_RULES,
  updatedAt: null,
  updatedBy: null,
}

const VALID_RULE_IDS = new Set<OfficerRoutingRuleId>([
  'heritage_manager',
  'harbour_master',
  'duty_manager',
])

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/

export function isValidEmail(val: unknown): val is string {
  return typeof val === 'string' && val.trim().length <= 160 && EMAIL_REGEX.test(val.trim())
}

/**
 * Determines which routing rule applies to a given incident category & subcategory.
 */
export function matchRoutingRuleId(
  category: IncidentCategory | null | undefined,
  incidentType: string | null | undefined
): OfficerRoutingRuleId {
  const key = (incidentType || '').trim().toLowerCase()
  if (
    key === 'marine_pollution' ||
    key === 'boat_grounding' ||
    key.includes('oil') ||
    key.includes('spill') ||
    key.includes('ground') ||
    key.includes('strand')
  ) {
    return 'harbour_master'
  }
  if (category === 'heritage') {
    return 'heritage_manager'
  }
  return 'duty_manager'
}

/**
 * Client-safe preview (never returns private officer email addresses).
 */
export function getRoutingPreview(
  category: IncidentCategory | null | undefined,
  incidentType: string | null | undefined
): {
  ruleId: OfficerRoutingRuleId
  officerName: string
  officerRole: string
  badgeColor: string
  reason: string
} {
  const ruleId = matchRoutingRuleId(category, incidentType)
  const rule = DEFAULT_ROUTING_RULES.find((r) => r.id === ruleId) ?? DEFAULT_ROUTING_RULES[2]
  const reason =
    ruleId === 'harbour_master'
      ? 'Maritime emergency / grounding automatically routed to Harbour Master'
      : ruleId === 'heritage_manager'
        ? 'UNESCO Heritage complaint automatically routed to Heritage Manager'
        : 'Park Incident routed to Duty Park Manager & Field Operations'

  return {
    ruleId: rule.id,
    officerName: rule.officerName,
    officerRole: rule.officerRole,
    badgeColor: rule.badgeColor,
    reason,
  }
}

export function resolveOfficerRoute(
  config: NotificationRoutingConfig,
  category: IncidentCategory | null | undefined,
  incidentType: string | null | undefined
): ResolvedOfficerRoute {
  const ruleId = matchRoutingRuleId(category, incidentType)
  const fallback = DEFAULT_ROUTING_RULES.find((r) => r.id === ruleId) ?? DEFAULT_ROUTING_RULES[2]
  const rule = config.rules.find((r) => r.id === ruleId) ?? fallback

  return {
    ruleId: rule.id,
    officerName: rule.officerName,
    officerRole: rule.officerRole,
    email: rule.email,
    emailEnabled: rule.emailEnabled,
    inAppEnabled: rule.inAppEnabled,
    badgeColor: rule.badgeColor,
    triggerReason: rule.triggerSummary,
  }
}

export function validateRoutingRules(
  input: unknown
): { ok: true; rules: OfficerRoutingRule[] } | { ok: false; error: string } {
  if (!Array.isArray(input) || input.length === 0) {
    return { ok: false, error: 'At least one notification routing rule is required.' }
  }

  const byId = new Map<OfficerRoutingRuleId, OfficerRoutingRule>()
  for (const raw of input) {
    if (!raw || typeof raw !== 'object') {
      return { ok: false, error: 'Invalid routing rule entry.' }
    }
    const obj = raw as Record<string, unknown>
    const id = String(obj.id || '') as OfficerRoutingRuleId
    if (!VALID_RULE_IDS.has(id)) {
      return { ok: false, error: `Unknown routing rule id: ${id}` }
    }
    const base = DEFAULT_ROUTING_RULES.find((r) => r.id === id)!
    const officerName = typeof obj.officerName === 'string' ? obj.officerName.trim().slice(0, 80) : ''
    const officerRole = typeof obj.officerRole === 'string' ? obj.officerRole.trim().slice(0, 80) : base.officerRole
    const email = typeof obj.email === 'string' ? obj.email.trim().slice(0, 160) : ''
    const emailEnabled = obj.emailEnabled !== false
    const inAppEnabled = obj.inAppEnabled !== false

    if (!officerName) {
      return { ok: false, error: `Officer name is required for ${base.officerRole}.` }
    }
    if (emailEnabled && !isValidEmail(email)) {
      return { ok: false, error: `Please enter a valid email address for ${officerName} (${officerRole}).` }
    }
    if (email && !isValidEmail(email)) {
      return { ok: false, error: `Invalid email format for ${officerName}.` }
    }

    byId.set(id, {
      id,
      officerName,
      officerRole: officerRole || base.officerRole,
      email: email || base.email,
      emailEnabled,
      inAppEnabled,
      triggerSummary: base.triggerSummary,
      badgeColor: base.badgeColor,
    })
  }

  // Ensure all 3 canonical rules exist in deterministic order
  const normalized = DEFAULT_ROUTING_RULES.map((base) => byId.get(base.id) ?? base)
  return { ok: true, rules: normalized }
}

const CONFIG_DEVICE_ID = 'system-config'
const CONFIG_FORM_TYPE = 'notification_routing_config'

/**
 * Loads the persisted officer notification routing config from Supabase (server-side only).
 */
export async function loadNotificationRoutingConfig(
  admin: SupabaseClient
): Promise<NotificationRoutingConfig> {
  try {
    const { data, error } = await admin
      .from('sync_queue')
      .select('form_data, created_at')
      .eq('device_id', CONFIG_DEVICE_ID)
      .eq('form_type', CONFIG_FORM_TYPE)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle()

    if (error || !data?.form_data || typeof data.form_data !== 'object') {
      return DEFAULT_NOTIFICATION_ROUTING
    }

    const stored = data.form_data as Record<string, unknown>
    const validated = validateRoutingRules(stored.rules)
    if (!validated.ok) return DEFAULT_NOTIFICATION_ROUTING

    return {
      rules: validated.rules,
      updatedAt: typeof stored.updatedAt === 'string' ? stored.updatedAt : data.created_at ?? null,
      updatedBy: typeof stored.updatedBy === 'string' ? stored.updatedBy : null,
    }
  } catch {
    return DEFAULT_NOTIFICATION_ROUTING
  }
}

/**
 * Persists the officer notification routing config in Supabase (server-side only).
 */
export async function saveNotificationRoutingConfig(
  admin: SupabaseClient,
  rules: OfficerRoutingRule[],
  userId: string,
  updatedByLabel: string
): Promise<{ ok: true; config: NotificationRoutingConfig } | { ok: false; error: string }> {
  const updatedAt = new Date().toISOString()
  const config: NotificationRoutingConfig = {
    rules,
    updatedAt,
    updatedBy: updatedByLabel,
  }

  try {
    const { data: existing } = await admin
      .from('sync_queue')
      .select('id')
      .eq('device_id', CONFIG_DEVICE_ID)
      .eq('form_type', CONFIG_FORM_TYPE)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle()

    if (existing?.id) {
      const { error } = await admin
        .from('sync_queue')
        .update({
          user_id: userId,
          form_data: config,
          synced_at: updatedAt,
        })
        .eq('id', existing.id)
      if (error) return { ok: false, error: error.message }
    } else {
      const { error } = await admin.from('sync_queue').insert({
        device_id: CONFIG_DEVICE_ID,
        user_id: userId,
        form_type: CONFIG_FORM_TYPE,
        form_data: config,
        synced_at: updatedAt,
      })
      if (error) return { ok: false, error: error.message }
    }

    return { ok: true, config }
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Failed to save routing configuration.',
    }
  }
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

/**
 * Dispatches an automated email alert to the routed officer via Resend API
 * when RESEND_API_KEY is configured in server environment variables.
 * Never throws — returns structured dispatch status for alert telemetry.
 */
export async function dispatchOfficerEmail(
  route: ResolvedOfficerRoute,
  payload: {
    referenceId: string
    categoryLabel: string
    incidentType: string
    severity: number
    gpsLat: number
    gpsLng: number
    description: string
    photoCount: number
  }
): Promise<EmailDispatchResult> {
  if (!route.emailEnabled) {
    return { status: 'disabled', note: 'Email routing disabled for this officer rule.' }
  }
  if (!isValidEmail(route.email)) {
    return { status: 'failed', note: 'Recipient email address is invalid.' }
  }

  const apiKey = process.env.RESEND_API_KEY?.trim()
  if (!apiKey) {
    return {
      status: 'queued_no_provider',
      note: 'In-app alert active. Set RESEND_API_KEY in server environment to enable live outbound email.',
    }
  }

  const fromEmail =
    process.env.RESEND_FROM_EMAIL?.trim() ||
    'NDNP Park Incidents <alerts@nationalparksantigua.com>'
  const subLabel = getIncidentTypeLabel(payload.incidentType)
  const procedure = getIncidentProcedure(payload.incidentType)

  const subject = `[NDNP Park Incident · Sev ${payload.severity}/5] ${payload.categoryLabel}: ${subLabel} (${payload.referenceId})`
  const excerpt = payload.description.slice(0, 600)

  const procedureHtml = procedure
    ? `<div style="margin-top:16px;padding:12px 14px;background:#fef2f2;border-left:4px solid ${escapeHtml(procedure.badgeColor)};border-radius:6px;">
        <strong style="color:#991b1b;">${escapeHtml(procedure.title)}</strong>
        <p style="margin:6px 0 8px;font-size:13px;color:#334155;">Lead Authority: ${escapeHtml(procedure.leadAuthority)}</p>
        <ol style="margin:0;padding-left:18px;font-size:13px;color:#1e293b;">
          ${procedure.steps
            .map((s) => `<li style="margin-bottom:4px;"><strong>${escapeHtml(s.title)}:</strong> ${escapeHtml(s.detail)}</li>`)
            .join('')}
        </ol>
      </div>`
    : ''

  const html = `
    <div style="font-family:system-ui,-apple-system,sans-serif;max-width:620px;margin:0 auto;color:#0f172a;">
      <div style="background:#0d9488;color:#ffffff;padding:16px 20px;border-radius:8px 8px 0 0;">
        <div style="font-size:12px;text-transform:uppercase;letter-spacing:0.06em;opacity:0.9;">Nelson's Dockyard National Park · Automated Incident Router</div>
        <h2 style="margin:6px 0 0;font-size:18px;">${escapeHtml(payload.categoryLabel)} — ${escapeHtml(subLabel)}</h2>
      </div>
      <div style="border:1px solid #e2e8f0;border-top:none;padding:20px;border-radius:0 0 8px 8px;background:#ffffff;">
        <p style="margin:0 0 12px;font-size:14px;">Hello <strong>${escapeHtml(route.officerName)}</strong> (${escapeHtml(route.officerRole)}),</p>
        <p style="margin:0 0 14px;font-size:14px;color:#334155;">A new Park Incident has been automatically routed to you based on its category.</p>
        <table style="width:100%;border-collapse:collapse;font-size:13px;margin-bottom:14px;">
          <tr><td style="padding:6px 0;color:#64748b;width:140px;">Reference ID</td><td style="padding:6px 0;font-weight:700;">${escapeHtml(payload.referenceId)}</td></tr>
          <tr><td style="padding:6px 0;color:#64748b;">Category</td><td style="padding:6px 0;font-weight:600;">${escapeHtml(payload.categoryLabel)} — ${escapeHtml(subLabel)}</td></tr>
          <tr><td style="padding:6px 0;color:#64748b;">Severity</td><td style="padding:6px 0;font-weight:700;color:${payload.severity >= 4 ? '#dc2626' : '#d97706'};">${payload.severity} / 5</td></tr>
          <tr><td style="padding:6px 0;color:#64748b;">GPS Coordinates</td><td style="padding:6px 0;font-family:monospace;">${payload.gpsLat.toFixed(5)}°N, ${payload.gpsLng.toFixed(5)}°W</td></tr>
          <tr><td style="padding:6px 0;color:#64748b;">Attached Photos</td><td style="padding:6px 0;">${payload.photoCount} photo(s)</td></tr>
        </table>
        <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:6px;padding:12px;font-size:13px;white-space:pre-wrap;color:#1e293b;">${escapeHtml(excerpt)}</div>
        ${procedureHtml}
      </div>
    </div>
  `

  const text = [
    `NDNP Park Incident Routed to ${route.officerName} (${route.officerRole})`,
    `Reference: ${payload.referenceId}`,
    `Category: ${payload.categoryLabel} — ${subLabel}`,
    `Severity: ${payload.severity}/5`,
    `GPS: ${payload.gpsLat.toFixed(5)}, ${payload.gpsLng.toFixed(5)}`,
    `Photos: ${payload.photoCount}`,
    '',
    excerpt,
    procedure ? `\nSOP: ${procedure.title}\nLead: ${procedure.leadAuthority}` : '',
  ].join('\n')

  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: fromEmail,
        to: [route.email],
        subject,
        html,
        text,
      }),
    })

    if (!res.ok) {
      const errText = await res.text().catch(() => 'Email provider error')
      console.warn('Officer email dispatch failed:', res.status, errText.slice(0, 200))
      return { status: 'failed', note: `Provider returned HTTP ${res.status}` }
    }

    const resJson = (await res.json().catch(() => ({}))) as { id?: string }
    return { status: 'sent', providerId: resJson.id }
  } catch (err) {
    console.warn('Officer email dispatch network error:', err)
    return { status: 'failed', note: 'Network error contacting email service.' }
  }
}
