/**
 * Server-side Supabase persistence for Seagrass Surveys (FR-FORM-09).
 *
 * Strategy:
 * 1. Primary: `public.seagrass_surveys` (when the SQL migration has been applied).
 * 2. Automatic Fallback: `public.sync_queue` with `form_type = 'seagrass_survey_record'`
 *    so Seagrass Survey submissions persist immediately in Supabase without blocking
 *    on manual migration execution.
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import type { SeagrassSurveyRecord } from '@/lib/ecological/surveys'

const SEAGRASS_QUEUE_FORM_TYPE = 'seagrass_survey_record'
const SEAGRASS_DEVICE_ID = 'ecological-seagrass'

export interface SeagrassSurveyInput {
  station_id: string
  turtle_grass_pct: number
  manatee_grass_pct: number
  broadleaf_pct: number
  urchins_count: number
  halimeda_pct: number
  depth_m: number | null
  transect_len_m: number | null
  gps_lat: number
  gps_lng: number
  notes: string | null
  surveyed_at?: string
}

function isMissingTableError(err: { code?: string; message?: string } | null): boolean {
  if (!err) return false
  const msg = (err.message ?? '').toLowerCase()
  return (
    err.code === '42P01' ||
    err.code === 'PGRST205' ||
    msg.includes('seagrass_surveys') && (msg.includes('does not exist') || msg.includes('schema cache'))
  )
}

export function validateSeagrassSurveyInput(
  raw: unknown
): { ok: true; data: SeagrassSurveyInput } | { ok: false; error: string } {
  if (!raw || typeof raw !== 'object') {
    return { ok: false, error: 'Invalid Seagrass Survey payload.' }
  }
  const obj = raw as Record<string, unknown>

  const station_id = typeof obj.station_id === 'string' ? obj.station_id.trim() : ''
  if (!station_id) {
    return { ok: false, error: 'Monitoring station is required.' }
  }

  const parsePct = (val: unknown, label: string): number | string => {
    const n = Number(val)
    if (!Number.isFinite(n) || n < 0 || n > 100) {
      return `${label} must be between 0 and 100%.`
    }
    return Math.round(n * 10) / 10
  }

  const turtle = parsePct(obj.turtle_grass_pct ?? 0, 'Turtle grass')
  if (typeof turtle === 'string') return { ok: false, error: turtle }

  const manatee = parsePct(obj.manatee_grass_pct ?? 0, 'Manatee grass')
  if (typeof manatee === 'string') return { ok: false, error: manatee }

  const broadleaf = parsePct(obj.broadleaf_pct ?? 0, 'Broadleaf')
  if (typeof broadleaf === 'string') return { ok: false, error: broadleaf }

  const halimeda = parsePct(obj.halimeda_pct ?? 0, 'Halimeda')
  if (typeof halimeda === 'string') return { ok: false, error: halimeda }

  const coverSum = Math.round((turtle + manatee + broadleaf + halimeda) * 10) / 10
  if (coverSum > 100) {
    return {
      ok: false,
      error: `Combined seagrass & Halimeda cover (${coverSum}%) cannot exceed 100%.`,
    }
  }

  const urchinsRaw = Number(obj.urchins_count ?? 0)
  if (!Number.isFinite(urchinsRaw) || urchinsRaw < 0 || !Number.isInteger(urchinsRaw)) {
    return { ok: false, error: 'Urchins count must be a non-negative whole number.' }
  }

  const gpsLat = Number(obj.gps_lat)
  const gpsLng = Number(obj.gps_lng)
  if (!Number.isFinite(gpsLat) || gpsLat < -90 || gpsLat > 90) {
    return { ok: false, error: 'Valid GPS latitude is required.' }
  }
  if (!Number.isFinite(gpsLng) || gpsLng < -180 || gpsLng > 180) {
    return { ok: false, error: 'Valid GPS longitude is required.' }
  }

  const depthRaw =
    obj.depth_m !== null && obj.depth_m !== undefined && obj.depth_m !== ''
      ? Number(obj.depth_m)
      : null
  if (depthRaw !== null && (!Number.isFinite(depthRaw) || depthRaw < 0)) {
    return { ok: false, error: 'Depth must be a non-negative number.' }
  }

  const transectRaw =
    obj.transect_len_m !== null &&
    obj.transect_len_m !== undefined &&
    obj.transect_len_m !== ''
      ? Number(obj.transect_len_m)
      : null
  if (transectRaw !== null && (!Number.isFinite(transectRaw) || transectRaw <= 0)) {
    return { ok: false, error: 'Transect length must be a positive number.' }
  }

  const notes =
    typeof obj.notes === 'string' && obj.notes.trim().length > 0
      ? obj.notes.trim().slice(0, 2000)
      : null

  const surveyed_at =
    typeof obj.surveyed_at === 'string' && !Number.isNaN(new Date(obj.surveyed_at).getTime())
      ? new Date(obj.surveyed_at).toISOString()
      : new Date().toISOString()

  return {
    ok: true,
    data: {
      station_id,
      turtle_grass_pct: turtle,
      manatee_grass_pct: manatee,
      broadleaf_pct: broadleaf,
      urchins_count: urchinsRaw,
      halimeda_pct: halimeda,
      depth_m: depthRaw !== null ? Math.round(depthRaw * 10) / 10 : null,
      transect_len_m: transectRaw !== null ? Math.round(transectRaw * 10) / 10 : null,
      gps_lat: gpsLat,
      gps_lng: gpsLng,
      notes,
      surveyed_at,
    },
  }
}

export async function loadSeagrassSurveys(
  db: SupabaseClient,
  limit = 25
): Promise<SeagrassSurveyRecord[]> {
  const results: SeagrassSurveyRecord[] = []
  const seenIds = new Set<string>()

  // 1. Try native `public.seagrass_surveys` table if migrated
  try {
    const { data, error } = await db
      .from('seagrass_surveys')
      .select(
        'id, station_id, surveyor_id, turtle_grass_pct, manatee_grass_pct, broadleaf_pct, urchins_count, halimeda_pct, depth_m, transect_len_m, gps_lat, gps_lng, notes, surveyed_at, monitoring_stations(name, station_code)'
      )
      .order('surveyed_at', { ascending: false })
      .limit(limit)

    if (!error && Array.isArray(data)) {
      for (const row of data as Record<string, unknown>[]) {
        const ms = row.monitoring_stations as { name?: string; station_code?: string } | null
        const id = String(row.id)
        seenIds.add(id)
        results.push({
          id,
          station_id: typeof row.station_id === 'string' ? row.station_id : null,
          station_code: ms?.station_code ?? null,
          station_name: ms?.name ?? null,
          surveyor_id: typeof row.surveyor_id === 'string' ? row.surveyor_id : null,
          turtle_grass_pct: Number(row.turtle_grass_pct) || 0,
          manatee_grass_pct: Number(row.manatee_grass_pct) || 0,
          broadleaf_pct: Number(row.broadleaf_pct) || 0,
          urchins_count: Math.round(Number(row.urchins_count) || 0),
          halimeda_pct: Number(row.halimeda_pct) || 0,
          depth_m: typeof row.depth_m === 'number' ? row.depth_m : null,
          transect_len_m: typeof row.transect_len_m === 'number' ? row.transect_len_m : null,
          gps_lat: typeof row.gps_lat === 'number' ? row.gps_lat : null,
          gps_lng: typeof row.gps_lng === 'number' ? row.gps_lng : null,
          notes: typeof row.notes === 'string' ? row.notes : null,
          surveyed_at: typeof row.surveyed_at === 'string' ? row.surveyed_at : new Date().toISOString(),
          storage_source: 'seagrass_surveys',
        })
      }
    }
  } catch {
    // Table may not exist yet — continue to sync_queue fallback
  }

  // 2. Also load auto-persisted records from `sync_queue`
  try {
    const { data: qRows, error: qErr } = await db
      .from('sync_queue')
      .select('id, user_id, form_data, created_at')
      .eq('form_type', SEAGRASS_QUEUE_FORM_TYPE)
      .order('created_at', { ascending: false })
      .limit(limit)

    if (!qErr && Array.isArray(qRows) && qRows.length > 0) {
      // Lookup station names for station_ids in one query
      const stationIds = Array.from(
        new Set(
          qRows
            .map((r) => {
              const fd = r.form_data as Record<string, unknown> | null
              return typeof fd?.station_id === 'string' ? fd.station_id : ''
            })
            .filter(Boolean)
        )
      )

      const stationMap = new Map<string, { station_code: string; name: string }>()
      if (stationIds.length > 0) {
        const { data: stRows } = await db
          .from('monitoring_stations')
          .select('id, station_code, name')
          .in('id', stationIds)
        for (const st of (stRows ?? []) as Array<{ id: string; station_code: string; name: string }>) {
          stationMap.set(st.id, { station_code: st.station_code, name: st.name })
        }
      }

      for (const row of qRows as Array<{
        id: string
        user_id: string | null
        form_data: Record<string, unknown> | null
        created_at: string
      }>) {
        const fd = row.form_data
        if (!fd || typeof fd !== 'object') continue
        const recId = String(fd.id ?? row.id)
        if (seenIds.has(recId)) continue
        seenIds.add(recId)

        const sid = typeof fd.station_id === 'string' ? fd.station_id : null
        const stMeta = sid ? stationMap.get(sid) : undefined

        results.push({
          id: recId,
          station_id: sid,
          station_code:
            stMeta?.station_code ??
            (typeof fd.station_code === 'string' ? fd.station_code : null),
          station_name:
            stMeta?.name ??
            (typeof fd.station_name === 'string' ? fd.station_name : null),
          surveyor_id: row.user_id ?? (typeof fd.surveyor_id === 'string' ? fd.surveyor_id : null),
          turtle_grass_pct: Number(fd.turtle_grass_pct) || 0,
          manatee_grass_pct: Number(fd.manatee_grass_pct) || 0,
          broadleaf_pct: Number(fd.broadleaf_pct) || 0,
          urchins_count: Math.round(Number(fd.urchins_count) || 0),
          halimeda_pct: Number(fd.halimeda_pct) || 0,
          depth_m: typeof fd.depth_m === 'number' ? fd.depth_m : null,
          transect_len_m: typeof fd.transect_len_m === 'number' ? fd.transect_len_m : null,
          gps_lat: typeof fd.gps_lat === 'number' ? fd.gps_lat : null,
          gps_lng: typeof fd.gps_lng === 'number' ? fd.gps_lng : null,
          notes: typeof fd.notes === 'string' ? fd.notes : null,
          surveyed_at:
            typeof fd.surveyed_at === 'string' ? fd.surveyed_at : row.created_at,
          storage_source: 'sync_queue',
        })
      }
    }
  } catch {
    // Ignore fallback read failure
  }

  results.sort(
    (a, b) => new Date(b.surveyed_at).getTime() - new Date(a.surveyed_at).getTime()
  )
  return results.slice(0, limit)
}

export async function createSeagrassSurvey(
  db: SupabaseClient,
  input: SeagrassSurveyInput,
  userId: string
): Promise<
  | { ok: true; record: SeagrassSurveyRecord }
  | { ok: false; error: string }
> {
  const surveyedAt = input.surveyed_at ?? new Date().toISOString()

  // Resolve station code/name for crisp display metadata
  let station_code: string | null = null
  let station_name: string | null = null
  const { data: stRow } = await db
    .from('monitoring_stations')
    .select('station_code, name')
    .eq('id', input.station_id)
    .maybeSingle()
  if (stRow) {
    station_code = stRow.station_code ?? null
    station_name = stRow.name ?? null
  }

  // 1. Try native `public.seagrass_surveys` first
  const { data: inserted, error: insertErr } = await db
    .from('seagrass_surveys')
    .insert({
      station_id: input.station_id,
      surveyor_id: userId,
      turtle_grass_pct: input.turtle_grass_pct,
      manatee_grass_pct: input.manatee_grass_pct,
      broadleaf_pct: input.broadleaf_pct,
      urchins_count: input.urchins_count,
      halimeda_pct: input.halimeda_pct,
      depth_m: input.depth_m,
      transect_len_m: input.transect_len_m,
      gps_lat: input.gps_lat,
      gps_lng: input.gps_lng,
      notes: input.notes,
      is_offline_sync: false,
      surveyed_at: surveyedAt,
    })
    .select('id')
    .single()

  if (!insertErr && inserted?.id) {
    return {
      ok: true,
      record: {
        id: String(inserted.id),
        station_id: input.station_id,
        station_code,
        station_name,
        surveyor_id: userId,
        turtle_grass_pct: input.turtle_grass_pct,
        manatee_grass_pct: input.manatee_grass_pct,
        broadleaf_pct: input.broadleaf_pct,
        urchins_count: input.urchins_count,
        halimeda_pct: input.halimeda_pct,
        depth_m: input.depth_m,
        transect_len_m: input.transect_len_m,
        gps_lat: input.gps_lat,
        gps_lng: input.gps_lng,
        notes: input.notes,
        surveyed_at: surveyedAt,
        storage_source: 'seagrass_surveys',
      },
    }
  }

  // 2. If table does not exist yet, auto-persist cleanly in `sync_queue`
  if (isMissingTableError(insertErr)) {
    const generatedId = `sg-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
    const payload = {
      id: generatedId,
      station_id: input.station_id,
      station_code,
      station_name,
      surveyor_id: userId,
      turtle_grass_pct: input.turtle_grass_pct,
      manatee_grass_pct: input.manatee_grass_pct,
      broadleaf_pct: input.broadleaf_pct,
      urchins_count: input.urchins_count,
      halimeda_pct: input.halimeda_pct,
      depth_m: input.depth_m,
      transect_len_m: input.transect_len_m,
      gps_lat: input.gps_lat,
      gps_lng: input.gps_lng,
      notes: input.notes,
      surveyed_at: surveyedAt,
    }

    const { error: qErr } = await db.from('sync_queue').insert({
      device_id: SEAGRASS_DEVICE_ID,
      user_id: userId,
      form_type: SEAGRASS_QUEUE_FORM_TYPE,
      form_data: payload,
      synced_at: surveyedAt,
    })

    if (qErr) {
      return { ok: false, error: qErr.message }
    }

    return {
      ok: true,
      record: {
        ...payload,
        storage_source: 'sync_queue',
      },
    }
  }

  return {
    ok: false,
    error: insertErr?.message ?? 'Failed to save Seagrass Survey record.',
  }
}
