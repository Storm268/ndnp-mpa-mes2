import { NextRequest, NextResponse } from 'next/server'
import { createClient as createServerClient } from '@/lib/supabase/server'
import { createClient as createSupabaseAdmin } from '@supabase/supabase-js'
import {
  getCategoryConfig,
  getIncidentProcedure,
  getIncidentTypeLabel,
  isValidIncidentCategory,
  isValidIncidentType,
  resolveIncidentCategory,
  sanitizePhotoUrls,
} from '@/lib/incidents/categories'
import {
  dispatchOfficerEmail,
  loadNotificationRoutingConfig,
  resolveOfficerRoute,
} from '@/lib/incidents/routing'

const PARK_CENTER_LAT = 17.0058
const PARK_CENTER_LNG = -61.7641

export async function POST(request: NextRequest) {
  try {
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
    const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY

    if (!supabaseUrl || !serviceRoleKey) {
      return NextResponse.json(
        { error: 'Database service configuration missing.' },
        { status: 500 }
      )
    }

    const admin = createSupabaseAdmin(supabaseUrl, serviceRoleKey)
    const serverSupabase = await createServerClient()
    let {
      data: { user: sessionUser },
    } = await serverSupabase.auth.getUser()

    if (!sessionUser) {
      const authHeader = request.headers.get('authorization') || ''
      const token = authHeader.toLowerCase().startsWith('bearer ')
        ? authHeader.slice(7).trim()
        : ''
      if (token) {
        const { data: tokenData } = await admin.auth.getUser(token)
        if (tokenData?.user) sessionUser = tokenData.user
      }
    }

    const body = await request.json()

    const rawReportType = String(body.report_type || '').trim().toLowerCase()
    const isWildlife = rawReportType === 'wildlife_sighting' || rawReportType === 'wildlife'
    const report_type = isWildlife ? 'wildlife_sighting' : 'environmental_incident'

    const rawIncidentType = String(body.incident_type || rawReportType || '')
      .trim()
      .toLowerCase()

    let incident_type: string | null = null
    if (!isWildlife) {
      if (!rawIncidentType || !isValidIncidentType(rawIncidentType)) {
        return NextResponse.json(
          { error: 'Please select a valid Marine, Terrestrial, or Heritage incident subcategory.' },
          { status: 400 }
        )
      }
      incident_type = rawIncidentType
    }

    const resolvedCategory = isWildlife
      ? null
      : isValidIncidentCategory(body.incident_category)
        ? body.incident_category
        : resolveIncidentCategory(incident_type)

    const species_type = isWildlife && typeof body.species_type === 'string'
      ? body.species_type.trim().slice(0, 120) || null
      : null
    const species_count = isWildlife && body.species_count ? parseInt(String(body.species_count), 10) : null
    const behavior = isWildlife && typeof body.behavior === 'string'
      ? body.behavior.trim().slice(0, 120) || null
      : null

    // Severity validation (1-5)
    let severity = typeof body.severity === 'number' ? body.severity : parseInt(String(body.severity), 10)
    if (isNaN(severity) || severity < 1 || severity > 5) {
      severity = isWildlife ? null : 3
    }

    // Latitude & Longitude with range validation and fallback to NDNP center
    let gps_lat = typeof body.gps_lat === 'number' ? body.gps_lat : parseFloat(String(body.gps_lat))
    let gps_lng = typeof body.gps_lng === 'number' ? body.gps_lng : parseFloat(String(body.gps_lng))

    if (isNaN(gps_lat) || gps_lat < -90 || gps_lat > 90) {
      gps_lat = PARK_CENTER_LAT
    }
    if (isNaN(gps_lng) || gps_lng < -180 || gps_lng > 180) {
      gps_lng = PARK_CENTER_LNG
    }

    // Validate photo URLs strictly against Supabase storage bucket origin/path
    const photo_urls = sanitizePhotoUrls(body.photo_urls, 6)

    // Determine reporter_id strictly from authenticated session (never trust arbitrary client reporter_id)
    const includeAccountInfo = body.include_account_info !== false
    let reporter_id: string | null = null
    let contactName = body.contact_name ? String(body.contact_name).trim().slice(0, 120) : ''
    let contactEmail = body.contact_email ? String(body.contact_email).trim().slice(0, 160) : ''
    let contactPhone = body.contact_phone ? String(body.contact_phone).trim().slice(0, 40) : ''

    if (sessionUser && includeAccountInfo) {
      reporter_id = sessionUser.id
      const { data: profile } = await admin
        .from('profiles')
        .select('full_name, email, phone')
        .eq('id', sessionUser.id)
        .maybeSingle()
      if (!contactName && profile?.full_name) contactName = profile.full_name
      if (!contactEmail) contactEmail = profile?.email || sessionUser.email || ''
      if (!contactPhone && profile?.phone) contactPhone = profile.phone
    }

    // Compile informative description with category tag for backward-compatible filtering
    const refId =
      typeof body.reference_id === 'string' && /^[A-Z0-9-]{4,32}$/i.test(body.reference_id.trim())
        ? body.reference_id.trim().toUpperCase()
        : `INC-${Date.now().toString(36).toUpperCase()}`
    const title = body.title ? String(body.title).trim().slice(0, 160) : ''
    const rawDesc = body.description ? String(body.description).trim().slice(0, 4000) : ''
    const locationText =
      body.location_text || body.location_description
        ? String(body.location_text || body.location_description).trim().slice(0, 240)
        : ''
    const contactParts = [contactName, contactEmail, contactPhone].filter(Boolean)

    if (!isWildlife && !rawDesc) {
      return NextResponse.json(
        { error: 'Please provide an incident description.' },
        { status: 400 }
      )
    }

    const categoryConfig = resolvedCategory ? getCategoryConfig(resolvedCategory) : null
    const subcategoryLabel = incident_type ? getIncidentTypeLabel(incident_type) : null

    const descSections: string[] = []
    if (title) descSections.push(`[${title}]`)
    if (categoryConfig && subcategoryLabel) {
      descSections.push(`🏷️ Category: ${categoryConfig.label} — ${subcategoryLabel}`)
    }
    if (rawDesc) descSections.push(rawDesc)
    if (locationText) descSections.push(`📍 Location details: ${locationText}`)
    descSections.push(`🆔 Reference: ${refId}`)
    if (contactParts.length > 0) {
      descSections.push(`👤 Contact: ${contactParts.join(' | ')}`)
    } else if (!body.is_internal_staff_report) {
      descSections.push(`👤 Reporter: Anonymous public report`)
    }

    const description = descSections.join('\n\n')

    const insertPayload = {
      reporter_id,
      report_type,
      incident_type,
      species_type,
      species_count,
      behavior,
      severity,
      description,
      photo_urls,
      gps_lat,
      gps_lng,
      validation_status: 'pending',
      is_offline_sync: Boolean(body.is_offline_sync),
    }

    const { data, error } = await admin
      .from('citizen_science_reports')
      .insert(insertPayload)
      .select('id, created_at, report_type, incident_type, severity, photo_urls')
      .single()

    if (error) {
      console.error('Error inserting report:', error)
      return NextResponse.json({ error: error.message }, { status: 400 })
    }

    // Automated Officer Notification Routing & Alert Dispatch
    let routedSummary: { officer_name: string; officer_role: string; rule_id: string } | null = null
    if (report_type === 'environmental_incident') {
      try {
        const formattedType = subcategoryLabel || 'Park Incident'
        const catLabel = categoryConfig ? categoryConfig.label : 'Marine'
        const catPrefix = `${catLabel} — `
        const effectiveSeverity = severity ?? 3
        const procedure = getIncidentProcedure(incident_type)
        const isPriorityAlert =
          effectiveSeverity >= 4 ||
          procedure !== null ||
          resolvedCategory === 'heritage'

        const routingConfig = await loadNotificationRoutingConfig(admin)
        const route = resolveOfficerRoute(routingConfig, resolvedCategory, incident_type)
        routedSummary = {
          officer_name: route.officerName,
          officer_role: route.officerRole,
          rule_id: route.ruleId,
        }

        const emailResult = await dispatchOfficerEmail(route, {
          referenceId: refId,
          categoryLabel: catLabel,
          incidentType: incident_type || 'other',
          severity: effectiveSeverity,
          gpsLat: gps_lat,
          gpsLng: gps_lng,
          description: rawDesc || description,
          photoCount: photo_urls.length,
        })

        const alertTitle = isPriorityAlert
          ? `${route.ruleId === 'harbour_master' ? 'Harbour Master Alert' : route.ruleId === 'heritage_manager' ? 'Heritage Alert' : 'High-Severity Park Incident'}: ${catPrefix}${formattedType}`
          : `Park Incident Reported: ${catPrefix}${formattedType}`

        const alertMessage = `Routed to ${route.officerName} (${route.officerRole}). Severity ${effectiveSeverity}/5 ${catPrefix.toLowerCase()}${formattedType.toLowerCase()} reported at GPS ${gps_lat.toFixed(4)}, ${gps_lng.toFixed(4)}. Reference: ${refId}.${procedure ? ` Follow ${procedure.title}.` : ''}`

        if (route.inAppEnabled) {
          const { error: alertErr } = await admin.from('alerts').insert({
            alert_type: isPriorityAlert ? 'severity_high' : 'patrol_incident',
            title: alertTitle,
            message: alertMessage,
            triggered_by: reporter_id,
            channel: emailResult.status === 'sent' ? 'email' : 'in_app',
            is_read: false,
            recipients: {
              severity: effectiveSeverity,
              incident_category: resolvedCategory || 'marine',
              incident_type: incident_type || 'other',
              reference_id: refId,
              gps_lat,
              gps_lng,
              photo_count: photo_urls.length,
              assigned_officer_id: route.ruleId,
              assigned_officer_name: route.officerName,
              assigned_officer_role: route.officerRole,
              assigned_officer_email: route.email,
              email_dispatch_status: emailResult.status,
              email_dispatch_note: emailResult.note ?? null,
              procedure_id: procedure?.id ?? null,
            },
            related_record_id: data.id,
            related_table: 'citizen_science_reports',
          })
          if (alertErr) {
            console.error('Failed to insert alert for park incident:', alertErr)
          }
        }
      } catch (alertErr) {
        console.warn('Failed to process officer routing/alert for park incident:', alertErr)
      }
    }

    return NextResponse.json(
      {
        success: true,
        id: data.id,
        reference_id: refId,
        incident_category: resolvedCategory,
        routed_to: routedSummary,
        report: data,
      },
      { status: 201 }
    )
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Internal Server Error'
    console.error('Submit report error:', err)
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
