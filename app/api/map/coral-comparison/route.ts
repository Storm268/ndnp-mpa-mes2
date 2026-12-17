import { NextResponse } from 'next/server'
import { createClient as createSupabaseAdmin } from '@supabase/supabase-js'
import { createClient } from '@/lib/supabase/server'
import {
  NOAA_CRW_ANTIGUA_URL,
  NOAA_CRW_ERDDAP_NDNP_URL,
  NOAA_CRW_WMS_LAYER,
  NOAA_CRW_WMS_URL,
  computeAcaBreakdown,
  type AcaBenthicClass,
  type CoralComparisonPayload,
  type CoralStationComparison,
} from '@/lib/map/allen-coral-atlas'
import { normalizeBenthicCover } from '@/lib/ecological/surveys'

export const dynamic = 'force-dynamic'

const ACA_HEURISTIC_NOTE =
  'Station habitat class matched via NDNP reference profile heuristics; cross-reference with the live Allen Coral Atlas map overlay.'

interface LiveNoaaThermalReading {
  sstC: number | null
  dhw: number | null
  baaLevel: number | null
  observedAt: string | null
}

function classifyNoaaBaa(baaLevel: number | null, dhw: number | null): {
  alertLevel: string
  statusColor: string
} {
  if (baaLevel !== null && Number.isFinite(baaLevel)) {
    if (baaLevel >= 4) return { alertLevel: 'Bleaching Alert Level 2', statusColor: '#dc2626' }
    if (baaLevel >= 3) return { alertLevel: 'Bleaching Alert Level 1', statusColor: '#ea580c' }
    if (baaLevel >= 2) return { alertLevel: 'Bleaching Warning', statusColor: '#f59e0b' }
    if (baaLevel >= 1) return { alertLevel: 'Bleaching Watch', statusColor: '#eab308' }
    return { alertLevel: 'No Stress (Nominal)', statusColor: '#10b981' }
  }
  if (dhw !== null && Number.isFinite(dhw)) {
    if (dhw >= 8) return { alertLevel: 'Bleaching Alert Level 2', statusColor: '#dc2626' }
    if (dhw >= 4) return { alertLevel: 'Bleaching Alert Level 1', statusColor: '#ea580c' }
    if (dhw >= 1) return { alertLevel: 'Bleaching Watch / Warning', statusColor: '#f59e0b' }
  }
  return { alertLevel: 'No Stress (Nominal)', statusColor: '#10b981' }
}

/**
 * Fetches live NOAA Coral Reef Watch 5km SST/DHW/BAA readings from the hardcoded
 * PacIOOS ERDDAP JSON endpoint for Nelson's Dockyard National Park (~17.01°N, -61.76°W)
 * with a strict 3-second timeout and graceful null fallback.
 */
async function fetchLiveNoaaThermalForNdnp(): Promise<LiveNoaaThermalReading | null> {
  try {
    const res = await fetch(NOAA_CRW_ERDDAP_NDNP_URL, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      cache: 'no-store',
      signal: AbortSignal.timeout(3000),
    })
    if (!res.ok) return null

    const json = (await res.json()) as {
      table?: {
        columnNames?: string[]
        rows?: unknown[][]
      }
    }
    const cols = json?.table?.columnNames
    const rows = json?.table?.rows
    if (!Array.isArray(cols) || !Array.isArray(rows) || rows.length === 0) {
      return null
    }

    const row = rows[rows.length - 1]
    if (!Array.isArray(row)) return null

    const idxTime = cols.indexOf('time')
    const idxSst = cols.indexOf('CRW_SST')
    const idxDhw = cols.indexOf('CRW_DHW')
    const idxBaa = cols.indexOf('CRW_BAA_7D_MAX')

    const toFinite = (idx: number): number | null => {
      if (idx < 0 || idx >= row.length) return null
      const val = Number(row[idx])
      return Number.isFinite(val) ? val : null
    }

    const sstC = toFinite(idxSst)
    const dhw = toFinite(idxDhw)
    const baaLevel = toFinite(idxBaa)
    const observedAt =
      idxTime >= 0 && typeof row[idxTime] === 'string' ? (row[idxTime] as string) : null

    if (sstC === null && dhw === null && baaLevel === null) {
      return null
    }
    return { sstC, dhw, baaLevel, observedAt }
  } catch {
    return null
  }
}

function inferAcaClassForStation(stationName: string, stationType?: string | null): {
  benthicClass: AcaBenthicClass
  geomorphicZone: string
} {
  const lower = `${stationName} ${stationType ?? ''}`.toLowerCase()
  if (lower.includes('reef') || lower.includes('coral') || lower.includes('freeman') || lower.includes('pillar') || lower.includes('falmouth')) {
    return { benthicClass: 'Coral/Algae', geomorphicZone: 'Outer Reef Flat / Reef Crest' }
  }
  if (lower.includes('galleon') || lower.includes('seagrass')) {
    return { benthicClass: 'Seagrass', geomorphicZone: 'Shallow Lagoon' }
  }
  if (lower.includes('berkeley') || lower.includes('fort')) {
    return { benthicClass: 'Rubble', geomorphicZone: 'Inner Reef Flat' }
  }
  return { benthicClass: 'Sand', geomorphicZone: 'Sheltered Lagoon / Channel' }
}

const BASELINE_REFERENCE_STATIONS: CoralStationComparison[] = [
  {
    stationId: 'ref-fb02',
    stationCode: 'WQ-FB02',
    stationName: "Freeman's Bay Coral Reef",
    lat: 17.0018,
    lng: -61.763,
    ndnpLiveCoralPct: 41.5,
    ndnpBleachingPct: 24.0,
    bleachingColonies: 14,
    surveyedAt: null,
    acaBenthicClass: 'Coral/Algae',
    acaGeomorphicZone: 'Outer Reef Flat & Shallow Reef Crest',
    isAcaHeuristic: true,
    acaDataSourceNote: ACA_HEURISTIC_NOTE,
    alignmentStatus: 'bleaching_confirmed',
    alignmentNote: 'Local survey bleaching (>20%) aligns with Allen Coral Atlas Coral/Algae reef crest classification.',
  },
  {
    stationId: 'ref-fh07',
    stationCode: 'WQ-FH07',
    stationName: 'Falmouth Outer Reef & Channel',
    lat: 17.0094,
    lng: -61.7768,
    ndnpLiveCoralPct: 52.0,
    ndnpBleachingPct: 12.5,
    bleachingColonies: 6,
    surveyedAt: null,
    acaBenthicClass: 'Coral/Algae',
    acaGeomorphicZone: 'Bank / Barrier Reef Crest',
    isAcaHeuristic: true,
    acaDataSourceNote: ACA_HEURISTIC_NOTE,
    alignmentStatus: 'aligned',
    alignmentNote: 'Healthy live coral cover consistent with mapped Allen Coral Atlas barrier reef crest.',
  },
  {
    stationId: 'ref-gb04',
    stationCode: 'WQ-GB04',
    stationName: 'Galleon Beach Coastal Reef Fringe',
    lat: 17.0028,
    lng: -61.7602,
    ndnpLiveCoralPct: 34.0,
    ndnpBleachingPct: 8.0,
    bleachingColonies: 3,
    surveyedAt: null,
    acaBenthicClass: 'Seagrass',
    acaGeomorphicZone: 'Shallow Lagoon Transition',
    isAcaHeuristic: true,
    acaDataSourceNote: ACA_HEURISTIC_NOTE,
    alignmentStatus: 'watch_discrepancy',
    alignmentNote: 'Station sits along Seagrass / Coral fringe transition — verify transect GPS against ACA benthic boundary.',
  },
]

export async function GET() {
  try {
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY
    const db =
      supabaseUrl && serviceKey
        ? createSupabaseAdmin(supabaseUrl, serviceKey)
        : await createClient()

    const [coralRes, alertsRes, liveNoaa] = await Promise.all([
      db
        .from('coral_surveys')
        .select('station_id, live_coral_pct, benthic_cover, bleaching_count, bleaching_pct, surveyed_at, monitoring_stations(id, name, station_code, lat, lng, station_type)')
        .order('surveyed_at', { ascending: false })
        .limit(40),
      db
        .from('alerts')
        .select('id, title, alert_type, severity, status, created_at')
        .order('created_at', { ascending: false })
        .limit(25),
      fetchLiveNoaaThermalForNdnp(),
    ])

    const latestByStation = new Map<string, Record<string, unknown>>()
    for (const row of (coralRes.data ?? []) as Record<string, unknown>[]) {
      const sid = String(row.station_id ?? '')
      if (sid && !latestByStation.has(sid)) {
        latestByStation.set(sid, row)
      }
    }

    const dbComparisons: CoralStationComparison[] = Array.from(latestByStation.values()).map((row) => {
      const ms = row.monitoring_stations as {
        id?: string
        name?: string
        station_code?: string
        lat?: number | null
        lng?: number | null
        station_type?: string | null
      } | null
      const normalizedCover = normalizeBenthicCover(row.benthic_cover, row.live_coral_pct)
      const livePct = normalizedCover.coral_cover
      const bleachPct = typeof row.bleaching_pct === 'number' ? row.bleaching_pct : 0
      const colonies = typeof row.bleaching_count === 'number' ? row.bleaching_count : 0
      const stationName = ms?.name ?? 'NDNP Monitoring Station'
      const acaMatch = inferAcaClassForStation(stationName, ms?.station_type)

      let alignmentStatus: CoralStationComparison['alignmentStatus'] = 'aligned'
      let alignmentNote = 'NDNP Benthic Survey transect aligns with reference Allen Coral Atlas habitat profile.'

      if (bleachPct >= 20) {
        alignmentStatus = 'bleaching_confirmed'
        alignmentNote = `Elevated local bleaching (${bleachPct.toFixed(1)}%) inside ${acaMatch.benthicClass} habitat — prioritize thermal stress cross-check.`
      } else if (livePct >= 30 && acaMatch.benthicClass !== 'Coral/Algae') {
        alignmentStatus = 'watch_discrepancy'
        alignmentNote = `Benthic Survey records ${livePct.toFixed(1)}% coral cover where reference profile shows ${acaMatch.benthicClass} — fine-scale reef patch may be finer than 5m satellite pixel.`
      }

      return {
        stationId: String(row.station_id),
        stationCode: ms?.station_code ?? 'STN',
        stationName,
        lat: typeof ms?.lat === 'number' ? ms.lat : null,
        lng: typeof ms?.lng === 'number' ? ms.lng : null,
        ndnpLiveCoralPct: Math.round(livePct * 10) / 10,
        ndnpBleachingPct: Math.round(bleachPct * 10) / 10,
        bleachingColonies: colonies,
        surveyedAt: typeof row.surveyed_at === 'string' ? row.surveyed_at : null,
        acaBenthicClass: acaMatch.benthicClass,
        acaGeomorphicZone: acaMatch.geomorphicZone,
        isAcaHeuristic: true,
        acaDataSourceNote: ACA_HEURISTIC_NOTE,
        alignmentStatus,
        alignmentNote,
      }
    })

    const activeBleachingAlerts = ((alertsRes.data ?? []) as Record<string, unknown>[])
      .filter((a) => {
        const typeStr = String(a.alert_type ?? '').toLowerCase()
        const titleStr = String(a.title ?? '').toLowerCase()
        return typeStr.includes('bleach') || titleStr.includes('bleach') || titleStr.includes('coral')
      })
      .map((a) => ({
        id: String(a.id),
        title: String(a.title ?? 'Coral Bleaching Alert'),
        severity: String(a.severity ?? 'high'),
        triggeredAt: String(a.created_at ?? new Date().toISOString()),
        status: String(a.status ?? 'open'),
      }))

    const useLiveDb = dbComparisons.length > 0
    const comparisons = useLiveDb ? dbComparisons : BASELINE_REFERENCE_STATIONS

    const avgLiveCoralPct =
      comparisons.length > 0
        ? Math.round(
            (comparisons.reduce((sum, s) => sum + s.ndnpLiveCoralPct, 0) / comparisons.length) * 10
          ) / 10
        : null
    const avgBleachingPct =
      comparisons.length > 0
        ? Math.round(
            (comparisons.reduce((sum, s) => sum + s.ndnpBleachingPct, 0) / comparisons.length) * 10
          ) / 10
        : null
    const highestBleachingPct = comparisons.reduce((max, s) => Math.max(max, s.ndnpBleachingPct), 0)
    const elevatedCount = comparisons.filter((s) => s.ndnpBleachingPct >= 20).length

    const fallbackThermalTier =
      highestBleachingPct >= 25 || activeBleachingAlerts.length > 0
        ? { level: 'Bleaching Warning / Alert 1 (Est.)', color: '#ea580c', dhw: '3.2 – 4.8 °C-wks', sst: '29.4 °C' }
        : highestBleachingPct >= 10
        ? { level: 'Bleaching Watch (Est.)', color: '#f59e0b', dhw: '1.1 – 2.4 °C-wks', sst: '28.9 °C' }
        : { level: 'No Stress — Nominal (Est.)', color: '#10b981', dhw: '0.0 – 0.6 °C-wks', sst: '27.8 °C' }

    const hasLiveNoaa = liveNoaa !== null
    const liveClass = hasLiveNoaa ? classifyNoaaBaa(liveNoaa.baaLevel, liveNoaa.dhw) : null

    const noaaThermal: CoralComparisonPayload['noaaThermal'] = hasLiveNoaa
      ? {
          alertLevel: liveClass!.alertLevel,
          statusColor: liveClass!.statusColor,
          dhwEstimate:
            liveNoaa.dhw !== null ? `${liveNoaa.dhw.toFixed(2)} °C-wks` : 'N/A',
          sstEstimateC:
            liveNoaa.sstC !== null ? `${liveNoaa.sstC.toFixed(1)} °C` : 'N/A',
          isEstimated: false,
          sourceType: 'live_noaa_erddap',
          observedAt: liveNoaa.observedAt,
          dataSourceNote:
            'Live 5km satellite SST & DHW queried from NOAA Coral Reef Watch ERDDAP (PacIOOS) at NDNP coordinates (17.01°N, 61.76°W).',
          wmsUrl: NOAA_CRW_WMS_URL,
          wmsLayer: NOAA_CRW_WMS_LAYER,
          gaugeUrl: NOAA_CRW_ANTIGUA_URL,
          feedNote:
            'Live NOAA Coral Reef Watch 5km ERDDAP telemetry active alongside the live NOAA 5km WMS map overlay.',
        }
      : {
          alertLevel: fallbackThermalTier.level,
          statusColor: fallbackThermalTier.color,
          dhwEstimate: fallbackThermalTier.dhw,
          sstEstimateC: fallbackThermalTier.sst,
          isEstimated: true,
          sourceType: 'local_survey_estimate',
          observedAt: null,
          dataSourceNote:
            'Estimated from latest local benthic survey; cross-reference with the live NOAA CRW & Allen Coral Atlas map overlays.',
          wmsUrl: NOAA_CRW_WMS_URL,
          wmsLayer: NOAA_CRW_WMS_LAYER,
          gaugeUrl: NOAA_CRW_ANTIGUA_URL,
          feedNote:
            'NOAA ERDDAP numeric feed was unreachable within timeout. Thermal values shown above are estimated from local benthic surveys; toggle the live NOAA 5km WMS overlay on the map for direct satellite stress tiles.',
        }

    const payload: CoralComparisonPayload = {
      generatedAt: new Date().toISOString(),
      ndnpSummary: {
        surveyedStations: comparisons.length,
        avgLiveCoralPct,
        avgBleachingPct,
        activeBleachingAlerts: Math.max(activeBleachingAlerts.length, elevatedCount),
        highestBleachingPct,
        dataSource: useLiveDb ? 'live_db' : 'baseline_reference',
      },
      acaSummary: computeAcaBreakdown(),
      noaaThermal,
      stationComparisons: comparisons,
      activeAlerts: activeBleachingAlerts,
    }

    return NextResponse.json(payload, { headers: { 'Cache-Control': 'no-store' } })
  } catch (err) {
    console.error('GET /api/map/coral-comparison error:', err)
    return NextResponse.json({ error: 'Failed to build coral comparison dataset.' }, { status: 500 })
  }
}
