import { NextRequest, NextResponse } from 'next/server'
import { createClient as createServerClient } from '@/lib/supabase/server'
import { createClient as createSupabaseAdmin } from '@supabase/supabase-js'
import {
  getCategoryConfig,
  getIncidentProcedure,
  getIncidentTypeLabel,
  resolveIncidentCategory,
  sanitizePhotoUrls,
} from '@/lib/incidents/categories'
import { loadNotificationRoutingConfig, resolveOfficerRoute } from '@/lib/incidents/routing'
import {
  isSchemaConstraintOrMissingColumnError,
  loadPublicFeedbackMap,
  mergeReportWithPublicFeedback,
  savePublicFeedbackSidecar,
} from '@/lib/incidents/public-feedback'

const REVIEW_ROLES = ['system_admin', 'park_manager', 'harbour_master', 'ranger', 'scientist']
const VALID_STATUSES = [
  'pending',
  'approved',
  'accepted',
  'responded',
  'resolved',
  'rejected',
] as const

type ValidationStatus = (typeof VALID_STATUSES)[number]

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params
    const supabase = await createServerClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const { data: profile } = await supabase
      .from('profiles')
      .select('role')
      .eq('id', user.id)
      .single()

    if (!profile || !REVIEW_ROLES.includes(profile.role)) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }

    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY
    const db = serviceKey
      ? createSupabaseAdmin(process.env.NEXT_PUBLIC_SUPABASE_URL!, serviceKey)
      : supabase

    const { data: report, error } = await db
      .from('citizen_science_reports')
      .select('*')
      .eq('id', id)
      .single()

    if (error || !report) {
      return NextResponse.json({ error: error?.message || 'Report not found' }, { status: 404 })
    }

    const feedbackMap = await loadPublicFeedbackMap(db, [id])
    const mergedReport = mergeReportWithPublicFeedback(report, feedbackMap.get(id))

    return NextResponse.json({ report: mergedReport })
  } catch (err) {
    console.error('GET /api/reports/[id] error:', err)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params
    const supabase = await createServerClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const { data: profile } = await supabase
      .from('profiles')
      .select('role, full_name, email')
      .eq('id', user.id)
      .single()

    if (!profile || !REVIEW_ROLES.includes(profile.role)) {
      return NextResponse.json(
        { error: 'Forbidden — only authorized staff can update or validate reports.' },
        { status: 403 }
      )
    }

    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY
    const db = serviceKey
      ? createSupabaseAdmin(process.env.NEXT_PUBLIC_SUPABASE_URL!, serviceKey)
      : supabase

    const { data: rawExisting, error: fetchErr } = await db
      .from('citizen_science_reports')
      .select('*')
      .eq('id', id)
      .single()

    if (fetchErr || !rawExisting) {
      return NextResponse.json(
        { error: fetchErr?.message || 'Incident report not found.' },
        { status: 404 }
      )
    }

    const existingFeedbackMap = await loadPublicFeedbackMap(db, [id])
    const existing = mergeReportWithPublicFeedback(rawExisting, existingFeedbackMap.get(id))

    const body = await request.json()
    const updates: Record<string, unknown> = {}

    if (typeof body.incident_type === 'string' && body.incident_type.trim()) {
      updates.incident_type = body.incident_type.trim().slice(0, 100)
    }

    if (Array.isArray(body.photo_urls)) {
      updates.photo_urls = sanitizePhotoUrls(body.photo_urls, 6)
    }

    if (body.severity !== undefined && body.severity !== null) {
      const sev = Number(body.severity)
      if (isNaN(sev) || sev < 1 || sev > 5) {
        return NextResponse.json({ error: 'Severity must be between 1 and 5.' }, { status: 400 })
      }
      updates.severity = Math.round(sev)
    }

    if (typeof body.description === 'string') {
      const trimmedDesc = body.description.trim()
      if (!trimmedDesc) {
        return NextResponse.json({ error: 'Description cannot be empty.' }, { status: 400 })
      }
      updates.description = trimmedDesc
    }

    if (body.gps_lat !== undefined && body.gps_lat !== null && body.gps_lat !== '') {
      const lat = Number(body.gps_lat)
      if (isNaN(lat) || lat < -90 || lat > 90) {
        return NextResponse.json({ error: 'Invalid GPS latitude.' }, { status: 400 })
      }
      updates.gps_lat = lat
    }

    if (body.gps_lng !== undefined && body.gps_lng !== null && body.gps_lng !== '') {
      const lng = Number(body.gps_lng)
      if (isNaN(lng) || lng < -180 || lng > 180) {
        return NextResponse.json({ error: 'Invalid GPS longitude.' }, { status: 400 })
      }
      updates.gps_lng = lng
    }

    if (body.validator_notes !== undefined) {
      updates.validator_notes =
        typeof body.validator_notes === 'string' && body.validator_notes.trim()
          ? body.validator_notes.trim().slice(0, 4000)
          : null
    }

    const hasPublicNoteField = body.public_resolution_note !== undefined
    const nextPublicResolutionNote: string | null = hasPublicNoteField
      ? typeof body.public_resolution_note === 'string' && body.public_resolution_note.trim()
        ? body.public_resolution_note.trim().slice(0, 2000)
        : null
      : existing.public_resolution_note ?? null

    if (hasPublicNoteField) {
      updates.public_resolution_note = nextPublicResolutionNote
    }

    let statusDecision: ValidationStatus | null = null
    if (body.validation_status !== undefined) {
      const rawStatus = String(body.validation_status).trim().toLowerCase() as ValidationStatus
      if (!VALID_STATUSES.includes(rawStatus)) {
        return NextResponse.json(
          {
            error:
              'validation_status must be pending, approved, accepted, responded, resolved, or rejected.',
          },
          { status: 400 }
        )
      }

      // Normalize 'accepted' alias to 'approved' for backwards compatibility with existing records
      const normalizedStatus: ValidationStatus = rawStatus === 'accepted' ? 'approved' : rawStatus

      if (normalizedStatus === 'responded') {
        const currentStatus = (existing.validation_status || 'pending').toLowerCase()
        if (
          currentStatus !== 'approved' &&
          currentStatus !== 'accepted' &&
          currentStatus !== 'responded' &&
          currentStatus !== 'resolved'
        ) {
          return NextResponse.json(
            {
              error:
                'Accept the incident report before marking it as Responded with a public resolution summary.',
            },
            { status: 400 }
          )
        }
        if (!nextPublicResolutionNote) {
          return NextResponse.json(
            {
              error:
                'A sanitized Public Resolution Summary is required when marking a report as Responded.',
            },
            { status: 400 }
          )
        }
      }

      updates.validation_status = normalizedStatus
      statusDecision = normalizedStatus

      if (
        normalizedStatus === 'approved' ||
        normalizedStatus === 'responded' ||
        normalizedStatus === 'resolved' ||
        normalizedStatus === 'rejected'
      ) {
        updates.validator_id = user.id
        updates.validated_at = new Date().toISOString()
      } else {
        updates.validator_id = null
        updates.validated_at = null
      }
    }

    const wantEscalate = body.escalate === true
    if (wantEscalate) {
      const currentSev =
        typeof updates.severity === 'number'
          ? updates.severity
          : typeof existing.severity === 'number'
            ? existing.severity
            : 3
      updates.severity = Math.max(4, currentSev)
    }

    if (Object.keys(updates).length === 0) {
      return NextResponse.json({ error: 'No valid update fields provided.' }, { status: 400 })
    }

    let updatedRow: Record<string, unknown> | null = null
    let usedSidecarFallback = false

    const primaryRes = await db
      .from('citizen_science_reports')
      .update(updates)
      .eq('id', id)
      .select('*')
      .single()

    if (!primaryRes.error && primaryRes.data) {
      updatedRow = primaryRes.data as Record<string, unknown>
    } else if (isSchemaConstraintOrMissingColumnError(primaryRes.error)) {
      // Automatic dual-write fallback when `20260402_incident_public_feedback.sql` has not been applied yet
      usedSidecarFallback = true
      const fallbackUpdates: Record<string, unknown> = { ...updates }
      delete fallbackUpdates.public_resolution_note

      if (
        fallbackUpdates.validation_status === 'responded' ||
        fallbackUpdates.validation_status === 'resolved'
      ) {
        fallbackUpdates.validation_status = 'approved'
      }

      if (Object.keys(fallbackUpdates).length > 0) {
        const retryRes = await db
          .from('citizen_science_reports')
          .update(fallbackUpdates)
          .eq('id', id)
          .select('*')
          .single()

        if (retryRes.error || !retryRes.data) {
          return NextResponse.json(
            { error: retryRes.error?.message || 'Failed to update report.' },
            { status: 400 }
          )
        }
        updatedRow = retryRes.data as Record<string, unknown>
      } else {
        updatedRow = rawExisting as Record<string, unknown>
      }
    } else {
      return NextResponse.json(
        { error: primaryRes.error?.message || 'Failed to update report.' },
        { status: 400 }
      )
    }

    // Mirror public feedback in sidecar whenever fallback is needed or public feedback/status changes
    const shouldWriteSidecar =
      usedSidecarFallback ||
      hasPublicNoteField ||
      statusDecision === 'responded' ||
      statusDecision === 'resolved' ||
      statusDecision === 'pending' ||
      statusDecision === 'rejected' ||
      statusDecision === 'approved'

    const effectiveStatusOverride: 'responded' | 'resolved' | null =
      statusDecision === 'responded' || statusDecision === 'resolved'
        ? statusDecision
        : statusDecision === 'pending' ||
            statusDecision === 'rejected' ||
            statusDecision === 'approved'
          ? null
          : existing.validation_status === 'responded' || existing.validation_status === 'resolved'
            ? (existing.validation_status as 'responded' | 'resolved')
            : null

    if (shouldWriteSidecar) {
      const sidecarRes = await savePublicFeedbackSidecar(
        db,
        {
          report_id: id,
          public_resolution_note: nextPublicResolutionNote,
          status_override: effectiveStatusOverride,
          responded_at: new Date().toISOString(),
          responded_by: user.id,
        },
        user.id
      )
      if (!sidecarRes.ok && usedSidecarFallback) {
        return NextResponse.json(
          { error: sidecarRes.error || 'Failed to save public resolution summary.' },
          { status: 500 }
        )
      }
    }

    const updated: Record<string, unknown> = {
      ...updatedRow,
      validation_status:
        statusDecision ??
        (effectiveStatusOverride ?? (updatedRow.validation_status as string) ?? 'pending'),
      public_resolution_note: nextPublicResolutionNote,
    }

    // Trigger high-severity alert when explicitly escalated OR severity raised to >= 4 from < 4
    const oldSev = typeof existing.severity === 'number' ? existing.severity : 0
    const newSev = typeof updated.severity === 'number' ? updated.severity : 0
    if ((wantEscalate || (newSev >= 4 && oldSev < 4)) && updated.validation_status !== 'rejected') {
      try {
        const cat = resolveIncidentCategory(
          updated.incident_type as string | null,
          updated.description as string | null
        )
        const catCfg = getCategoryConfig(cat)
        const subLabel = getIncidentTypeLabel(updated.incident_type as string | null)
        const procedure = getIncidentProcedure(updated.incident_type as string | null)
        const routingConfig = await loadNotificationRoutingConfig(db)
        const route = resolveOfficerRoute(routingConfig, cat, updated.incident_type as string | null)

        const { error: alertErr } = await db.from('alerts').insert({
          alert_type: 'severity_high',
          title: `Escalated Park Incident: ${catCfg.label} — ${subLabel}`,
          message: `Routed to ${route.officerName} (${route.officerRole}). Escalated to severity ${newSev}/5 by ${profile.full_name || user.email}. GPS: ${Number(updated.gps_lat).toFixed(4)}, ${Number(updated.gps_lng).toFixed(4)}.`,
          triggered_by: user.id,
          channel: 'in_app',
          is_read: false,
          recipients: {
            severity: newSev,
            incident_category: cat,
            incident_type: (updated.incident_type as string) || 'other',
            gps_lat: updated.gps_lat,
            gps_lng: updated.gps_lng,
            escalated: true,
            assigned_officer_id: route.ruleId,
            assigned_officer_name: route.officerName,
            assigned_officer_role: route.officerRole,
            assigned_officer_email: route.email,
            procedure_id: procedure?.id ?? null,
          },
          related_record_id: updated.id,
          related_table: 'citizen_science_reports',
        })
        if (alertErr) {
          console.error('PATCH /api/reports/[id] alert insert error:', alertErr)
        }
      } catch (alertErr) {
        console.warn('Non-blocking alert insert failed:', alertErr)
      }
    }

    // Immutable audit trail
    try {
      const isValidationDecision =
        statusDecision === 'approved' ||
        statusDecision === 'responded' ||
        statusDecision === 'resolved' ||
        statusDecision === 'rejected'
      await db.from('audit_log').insert({
        user_id: user.id,
        user_email: profile.email ?? user.email ?? null,
        user_role: profile.role,
        action_type: isValidationDecision ? 'validation_decision' : 'update',
        table_name: 'citizen_science_reports',
        record_id: id,
        before_value: {
          incident_type: existing.incident_type,
          severity: existing.severity,
          validation_status: existing.validation_status,
          validator_notes: existing.validator_notes,
          public_resolution_note: existing.public_resolution_note ?? null,
        },
        after_value: {
          description: wantEscalate
            ? `Park incident escalated to severity ${updated.severity}/5`
            : isValidationDecision
              ? `Park incident marked ${statusDecision}`
              : 'Park incident updated',
          incident_type: updated.incident_type,
          severity: updated.severity,
          validation_status: updated.validation_status,
          validator_notes: updated.validator_notes,
          public_resolution_note: updated.public_resolution_note,
        },
        ip_address: request.headers.get('x-forwarded-for') || null,
      })
    } catch (auditErr) {
      console.warn('Non-blocking audit log insert failed:', auditErr)
    }

    return NextResponse.json({
      success: true,
      report: updated,
      storage_mode: usedSidecarFallback ? 'dual_write_fallback' : 'native_column',
    })
  } catch (err) {
    console.error('PATCH /api/reports/[id] error:', err)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
