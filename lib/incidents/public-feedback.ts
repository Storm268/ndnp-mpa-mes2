/**
 * Public Feedback & Citizen-Safe Status Mapping for Park Incidents.
 *
 * Keeps internal ranger/manager notes (`validator_notes`) strictly separated from
 * sanitized citizen-facing resolution summaries (`public_resolution_note`), and
 * provides automatic dual-write fallback persistence via `public.sync_queue`
 * (`form_type = 'incident_public_feedback'`) whenever the `20260402_incident_public_feedback.sql`
 * migration has not yet been applied to the live database.
 */

import type { SupabaseClient } from '@supabase/supabase-js'

export const PUBLIC_FEEDBACK_FORM_TYPE = 'incident_public_feedback'
export const PUBLIC_FEEDBACK_DEVICE_ID = 'incident-public-feedback'

export type CitizenStatusKey =
  | 'pending'
  | 'accepted'
  | 'responded'
  | 'resolved'
  | 'not_approved'
  | 'offline_pending'

export interface CitizenStatusDisplay {
  status: CitizenStatusKey
  label: string
  step3Label: string
  color: string
  bg: string
  border: string
  summary: string
}

export interface PublicFeedbackRecord {
  report_id: string
  public_resolution_note: string | null
  status_override: 'responded' | 'resolved' | null
  responded_at: string | null
  responded_by: string | null
}

/**
 * Translates any internal workflow status into a strictly citizen-safe display status.
 * Never exposes internal terminology such as "Rejected" to public users.
 */
export function mapCitizenReportStatus(
  rawStatus: string | null | undefined,
  publicResolutionNote?: string | null,
  isResolved?: boolean
): CitizenStatusDisplay {
  const normalized = (rawStatus || 'pending').toLowerCase().trim()
  const hasPublicNote = Boolean(publicResolutionNote && publicResolutionNote.trim().length > 0)

  if (normalized === 'offline_pending') {
    return {
      status: 'offline_pending',
      label: 'Saved Offline',
      step3Label: '3. Pending Sync',
      color: '#00bcd4',
      bg: 'rgba(0,188,212,0.12)',
      border: 'rgba(0,188,212,0.3)',
      summary: 'Saved locally on your device and will upload automatically once connectivity returns.',
    }
  }

  if (normalized === 'rejected' || normalized === 'not_approved') {
    return {
      status: 'not_approved',
      label: 'Not Approved',
      step3Label: '3. Not Approved',
      color: '#94a3b8',
      bg: 'rgba(148,163,184,0.14)',
      border: 'rgba(148,163,184,0.35)',
      summary: hasPublicNote
        ? 'Your submission was reviewed by park operations and could not be approved. See the park response below.'
        : 'Your submission was reviewed by park operations and could not be approved for action at this time.',
    }
  }

  if (normalized === 'responded' || ((normalized === 'resolved' || isResolved) && hasPublicNote)) {
    return {
      status: 'responded',
      label: 'Responded',
      step3Label: '3. Responded',
      color: '#10b981',
      bg: 'rgba(16,185,129,0.12)',
      border: 'rgba(16,185,129,0.3)',
      summary: 'Park operations have responded to your report. Read the official resolution summary below.',
    }
  }

  if (normalized === 'resolved' || isResolved) {
    return {
      status: 'resolved',
      label: 'Resolved',
      step3Label: '3. Resolved',
      color: '#10b981',
      bg: 'rgba(16,185,129,0.12)',
      border: 'rgba(16,185,129,0.3)',
      summary: 'Your report has been reviewed and marked resolved by park operations.',
    }
  }

  if (normalized === 'approved' || normalized === 'accepted') {
    return {
      status: 'accepted',
      label: 'Accepted — Action In Progress',
      step3Label: '3. Action In Progress',
      color: '#0ea5e9',
      bg: 'rgba(14,165,233,0.12)',
      border: 'rgba(14,165,233,0.3)',
      summary: 'Your report has been accepted by park operations and follow-up action is currently underway.',
    }
  }

  return {
    status: 'pending',
    label: 'Under Review',
    step3Label: '3. Outcome',
    color: '#f59e0b',
    bg: 'rgba(245,158,11,0.12)',
    border: 'rgba(245,158,11,0.3)',
    summary: 'Your report has been received and is currently under review by park rangers or managers.',
  }
}

export function isSchemaConstraintOrMissingColumnError(
  err: { code?: string; message?: string } | null | undefined
): boolean {
  if (!err) return false
  const msg = (err.message ?? '').toLowerCase()
  return (
    err.code === '42703' || // undefined_column
    err.code === 'PGRST204' || // PostgREST missing column in schema cache
    err.code === '23514' || // check_violation (e.g., responded not yet in CHECK constraint)
    msg.includes('public_resolution_note') ||
    msg.includes('validation_status')
  )
}

/**
 * Loads sidecar public feedback records stored in `sync_queue` for the given report IDs.
 * Latest entry per `report_id` wins.
 */
export async function loadPublicFeedbackMap(
  db: SupabaseClient,
  reportIds: string[]
): Promise<Map<string, PublicFeedbackRecord>> {
  const map = new Map<string, PublicFeedbackRecord>()
  if (reportIds.length === 0) return map

  try {
    const idSet = new Set(reportIds)
    const { data, error } = await db
      .from('sync_queue')
      .select('form_data, created_at')
      .eq('form_type', PUBLIC_FEEDBACK_FORM_TYPE)
      .order('created_at', { ascending: false })
      .limit(500)

    if (error || !Array.isArray(data)) return map

    for (const row of data as Array<{ form_data: Record<string, unknown> | null; created_at: string }>) {
      const fd = row.form_data
      if (!fd || typeof fd !== 'object') continue
      const reportId = typeof fd.report_id === 'string' ? fd.report_id : ''
      if (!reportId || !idSet.has(reportId) || map.has(reportId)) continue

      const rawOverride = fd.status_override
      const statusOverride: 'responded' | 'resolved' | null =
        rawOverride === 'responded' || rawOverride === 'resolved' ? rawOverride : null

      map.set(reportId, {
        report_id: reportId,
        public_resolution_note:
          typeof fd.public_resolution_note === 'string' && fd.public_resolution_note.trim()
            ? fd.public_resolution_note.trim()
            : null,
        status_override: statusOverride,
        responded_at: typeof fd.responded_at === 'string' ? fd.responded_at : row.created_at,
        responded_by: typeof fd.responded_by === 'string' ? fd.responded_by : null,
      })
    }
  } catch {
    // Non-blocking fallback read
  }

  return map
}

/**
 * Persists a public resolution summary and optional `responded`/`resolved` override
 * into `sync_queue` so dual-write fallback works cleanly even before the SQL migration runs.
 */
export async function savePublicFeedbackSidecar(
  db: SupabaseClient,
  payload: PublicFeedbackRecord,
  userId: string
): Promise<{ ok: boolean; error?: string }> {
  try {
    const nowIso = payload.responded_at ?? new Date().toISOString()
    const { error } = await db.from('sync_queue').insert({
      device_id: PUBLIC_FEEDBACK_DEVICE_ID,
      user_id: userId,
      form_type: PUBLIC_FEEDBACK_FORM_TYPE,
      form_data: {
        report_id: payload.report_id,
        public_resolution_note: payload.public_resolution_note,
        status_override: payload.status_override,
        responded_at: nowIso,
        responded_by: payload.responded_by ?? userId,
      },
      synced_at: nowIso,
    })
    if (error) {
      return { ok: false, error: error.message }
    }
    return { ok: true }
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Sidecar persistence failed' }
  }
}

/**
 * Merges a database `citizen_science_reports` row with any sidecar public feedback metadata.
 * Native DB columns take precedence when present, while sidecar fills in missing column/status values.
 */
export function mergeReportWithPublicFeedback<
  T extends {
    id: string
    validation_status?: string | null
    public_resolution_note?: string | null
    validated_at?: string | null
  },
>(
  row: T,
  sidecar?: PublicFeedbackRecord
): T & { public_resolution_note: string | null } {
  const nativeNote =
    typeof row.public_resolution_note === 'string' && row.public_resolution_note.trim()
      ? row.public_resolution_note.trim()
      : null

  const publicNote = nativeNote ?? sidecar?.public_resolution_note ?? null
  let effectiveStatus = row.validation_status ?? 'pending'

  if (
    sidecar?.status_override &&
    effectiveStatus !== 'rejected' &&
    effectiveStatus !== 'pending' &&
    effectiveStatus !== 'responded' &&
    effectiveStatus !== 'resolved'
  ) {
    effectiveStatus = sidecar.status_override
  }

  return {
    ...row,
    validation_status: effectiveStatus,
    public_resolution_note: publicNote,
    validated_at: row.validated_at ?? sidecar?.responded_at ?? null,
  }
}
