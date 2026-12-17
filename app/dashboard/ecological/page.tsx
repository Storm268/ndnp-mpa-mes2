import Link from 'next/link'
import { createClient } from '@/lib/supabase/server'
import { createClient as createSupabaseAdmin } from '@supabase/supabase-js'
import {
  BENTHIC_CATEGORIES,
  SEAGRASS_COVER_CATEGORIES,
  formatMonthYear,
  formatSurveyYear,
  getLatestIsoTimestamp,
  normalizeBenthicCover,
  normalizeFishSurveyEntries,
  sumSeagrassCover,
  type BenthicCoverValues,
} from '@/lib/ecological/surveys'
import { loadSeagrassSurveys } from '@/lib/ecological/seagrass-persistence'

export const dynamic = 'force-dynamic'

function WQStatusText({ status }: { status: string | null }) {
  const map: Record<string, { color: string; label: string }> = {
    pass: { color: '#22c55e', label: 'Pass' },
    warning: { color: '#f59e0b', label: 'Warning' },
    fail: { color: '#ef4444', label: 'Fail' },
  }
  const s = status ? map[status] ?? { color: 'var(--text-muted)', label: status } : { color: 'var(--text-muted)', label: 'No data' }
  return (
    <span style={{ fontSize: '0.72rem', fontWeight: 700, color: s.color }}>
      {s.label}
    </span>
  )
}

function formatDateShort(iso: unknown): string {
  if (typeof iso !== 'string' || !iso) return '—'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return '—'
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
}

export default async function EcologicalDashboard() {
  const supabase = await createClient()
  const serviceUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY
  const seagrassDb =
    serviceUrl && serviceKey ? createSupabaseAdmin(serviceUrl, serviceKey) : supabase

  const [{ data: coral }, { data: wq }, { data: fish }, seagrassRecords] = await Promise.all([
    supabase
      .from('coral_surveys')
      .select('station_id, live_coral_pct, bleaching_count, bleaching_pct, depth_m, benthic_cover, surveyed_at, monitoring_stations(name, station_code)')
      .order('surveyed_at', { ascending: false })
      .limit(30),
    supabase
      .from('water_quality')
      .select('station_id, ph, do_mgl, temperature_c, salinity_ppt, turbidity_ntu, compliance_status, sampled_at, monitoring_stations(name, station_code)')
      .order('sampled_at', { ascending: false })
      .limit(20),
    supabase
      .from('fish_surveys')
      .select('id, station_id, species_entries, transect_len_m, transect_width_m, depth_m, notes, surveyed_at, monitoring_stations(name, station_code)')
      .order('surveyed_at', { ascending: false })
      .limit(20),
    loadSeagrassSurveys(seagrassDb, 20),
  ])

  // Latest Benthic Survey per station
  const latestBenthicMap = new Map<string, Record<string, unknown>>()
  ;(coral ?? []).forEach((s: Record<string, unknown>) => {
    const sid = String(s.station_id ?? '')
    if (sid && !latestBenthicMap.has(sid)) latestBenthicMap.set(sid, s)
  })
  const benthicStations = Array.from(latestBenthicMap.values()).map((row) => {
    const ms = row.monitoring_stations as { name?: string; station_code?: string } | null
    const cover = normalizeBenthicCover(row.benthic_cover, row.live_coral_pct)
    return {
      stationId: String(row.station_id),
      stationCode: ms?.station_code ?? 'STN',
      stationName: ms?.name ?? 'Monitoring Station',
      cover,
      depthM: typeof row.depth_m === 'number' ? row.depth_m : null,
      bleachingPct: typeof row.bleaching_pct === 'number' ? row.bleaching_pct : 0,
      bleachingCount: typeof row.bleaching_count === 'number' ? row.bleaching_count : 0,
      surveyedAt: typeof row.surveyed_at === 'string' ? row.surveyed_at : null,
    }
  })

  // Park-wide averages across all 5 Benthic Survey categories
  const benthicAverages: BenthicCoverValues = {
    coral_cover: 0,
    cca: 0,
    turf_algae: 0,
    macroalgae: 0,
    cyanobacteria: 0,
  }
  if (benthicStations.length > 0) {
    for (const cat of BENTHIC_CATEGORIES) {
      const sum = benthicStations.reduce((acc, s) => acc + s.cover[cat.key], 0)
      benthicAverages[cat.key] = Math.round((sum / benthicStations.length) * 10) / 10
    }
  }
  const avgCoralCover = benthicStations.length > 0 ? benthicAverages.coral_cover : null
  const bleachingAlertsCount = benthicStations.filter((s) => s.bleachingPct > 20).length

  // Latest Water Quality per station
  const latestWQMap = new Map<string, Record<string, unknown>>()
  ;(wq ?? []).forEach((r: Record<string, unknown>) => {
    const sid = String(r.station_id ?? '')
    if (sid && !latestWQMap.has(sid)) latestWQMap.set(sid, r)
  })
  const wqArr = Array.from(latestWQMap.values())
  const failCount = wqArr.filter((r) => r.compliance_status === 'fail').length
  const warnCount = wqArr.filter((r) => r.compliance_status === 'warning').length

  // Fish Survey normalized rows
  const fishRows = ((fish ?? []) as Record<string, unknown>[]).map((f) => {
    const ms = f.monitoring_stations as { name?: string; station_code?: string } | null
    const metrics = normalizeFishSurveyEntries(f.species_entries)
    return {
      id: String(f.id ?? ''),
      stationCode: ms?.station_code ?? '—',
      stationName: ms?.name ?? 'Unknown Station',
      metrics,
      transectLen: typeof f.transect_len_m === 'number' ? f.transect_len_m : null,
      transectWidth: typeof f.transect_width_m === 'number' ? f.transect_width_m : null,
      depthM: typeof f.depth_m === 'number' ? f.depth_m : null,
      notes: typeof f.notes === 'string' ? f.notes : null,
      surveyedAt: typeof f.surveyed_at === 'string' ? f.surveyed_at : null,
    }
  })

  const structuredFish = fishRows.filter((f) => f.metrics.hasStructuredMetrics)
  const avgParrotfishBiomass =
    structuredFish.length > 0
      ? Math.round(
          (structuredFish.reduce((sum, f) => sum + f.metrics.parrotfish_biomass, 0) /
            structuredFish.length) *
            10
        ) / 10
      : null
  const maxParrotfishBiomass = Math.max(
    1,
    ...fishRows.map((f) => f.metrics.parrotfish_biomass)
  )

  // Seagrass latest per station + averages
  const avgSeagrassCover =
    seagrassRecords.length > 0
      ? Math.round(
          (seagrassRecords.reduce((sum, r) => sum + sumSeagrassCover(r), 0) /
            seagrassRecords.length) *
            10
        ) / 10
      : null

  // Periodic snapshot timestamps
  const latestBenthicIso = getLatestIsoTimestamp(benthicStations.map((s) => s.surveyedAt))
  const latestFishIso = getLatestIsoTimestamp(fishRows.map((f) => f.surveyedAt))
  const latestSeagrassIso = getLatestIsoTimestamp(seagrassRecords.map((s) => s.surveyed_at))
  const latestWqIso = getLatestIsoTimestamp(
    wqArr.map((r) => (typeof r.sampled_at === 'string' ? r.sampled_at : null))
  )
  const overallLastUpdatedIso = getLatestIsoTimestamp([
    latestBenthicIso,
    latestFishIso,
    latestSeagrassIso,
    latestWqIso,
  ])

  return (
    <div className="app-page" style={{ maxWidth: '1200px' }}>
      {/* Page Header — Periodic Snapshot Framing */}
      <div
        style={{
          marginBottom: '22px',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'flex-start',
          gap: '14px',
          flexWrap: 'wrap',
        }}
      >
        <div>
          <h1
            style={{
              fontSize: '1.45rem',
              fontWeight: 800,
              color: 'var(--text)',
              letterSpacing: '-0.02em',
              marginBottom: '4px',
            }}
          >
            Ecological Monitoring
          </h1>
          <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
            Periodic ecological survey datasets across Benthic, Fish, Seagrass, and Water Quality stations ·{' '}
            <strong style={{ color: 'var(--text)' }}>
              Last updated: {formatMonthYear(overallLastUpdatedIso)}
            </strong>
          </p>
        </div>

        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          <Link
            href="/dashboard/forms/coral"
            style={{
              padding: '7px 12px',
              borderRadius: '7px',
              border: '1px solid var(--border)',
              background: 'var(--surface)',
              color: 'var(--text)',
              fontSize: '0.74rem',
              fontWeight: 600,
              textDecoration: 'none',
              whiteSpace: 'nowrap',
            }}
          >
            Log Benthic Survey
          </Link>
          <Link
            href="/dashboard/forms/fish"
            style={{
              padding: '7px 12px',
              borderRadius: '7px',
              border: '1px solid var(--border)',
              background: 'var(--surface)',
              color: 'var(--text)',
              fontSize: '0.74rem',
              fontWeight: 600,
              textDecoration: 'none',
              whiteSpace: 'nowrap',
            }}
          >
            Log Fish Survey
          </Link>
          <Link
            href="/dashboard/forms/seagrass"
            style={{
              padding: '7px 12px',
              borderRadius: '7px',
              border: '1px solid rgba(21,128,61,0.4)',
              background: 'rgba(21,128,61,0.1)',
              color: '#16a34a',
              fontSize: '0.74rem',
              fontWeight: 600,
              textDecoration: 'none',
              whiteSpace: 'nowrap',
            }}
          >
            Log Seagrass Survey
          </Link>
        </div>
      </div>

      {/* KPI Metrics Strip */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))',
          gap: '12px',
          marginBottom: '28px',
        }}
      >
        {[
          {
            val: avgCoralCover != null ? `${avgCoralCover.toFixed(1)}%` : '—',
            label: 'Benthic Coral Cover',
            color:
              avgCoralCover != null
                ? avgCoralCover >= 40
                  ? '#16a34a'
                  : avgCoralCover >= 20
                    ? '#d97706'
                    : '#dc2626'
                : 'var(--text-muted)',
            sub: `3-year cycle · ${benthicStations.length} stations`,
          },
          {
            val: avgParrotfishBiomass != null ? `${avgParrotfishBiomass.toFixed(1)}` : '—',
            unit: avgParrotfishBiomass != null ? 'g/100m²' : undefined,
            label: 'Avg Parrotfish Biomass',
            color: 'var(--teal)',
            sub: `${fishRows.length} fish surveys recorded`,
          },
          {
            val: avgSeagrassCover != null ? `${avgSeagrassCover.toFixed(1)}%` : '—',
            label: 'Avg Seagrass Bed Cover',
            color: '#15803d',
            sub: `${seagrassRecords.length} seagrass surveys`,
          },
          {
            val: bleachingAlertsCount,
            label: 'Bleaching Alerts',
            color: bleachingAlertsCount > 0 ? '#ef4444' : '#22c55e',
            sub: 'Stations >20% bleached',
          },
          {
            val: `${failCount} / ${warnCount}`,
            label: 'WQ Manual Threshold Flags',
            color: failCount > 0 ? '#ef4444' : warnCount > 0 ? '#f59e0b' : '#22c55e',
            sub: `Manual field samples · ${wqArr.length} stations`,
          },
        ].map((m) => (
          <div key={m.label} className="card" style={{ padding: '16px 18px' }}>
            <div style={{ display: 'flex', alignItems: 'baseline', gap: '5px', marginBottom: '5px' }}>
              <span className="stat-value tabular-nums" style={{ color: m.color }}>
                {m.val}
              </span>
              {m.unit && (
                <span style={{ fontSize: '0.7rem', fontFamily: 'monospace', color: 'var(--text-muted)' }}>
                  {m.unit}
                </span>
              )}
            </div>
            <div style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--text)', marginBottom: '2px' }}>
              {m.label}
            </div>
            <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>{m.sub}</div>
          </div>
        ))}
      </div>

      {/* ================================================================= */}
      {/* 1. BENTHIC SURVEY (3-YEAR SURVEY CYCLE · 5 SUBSTRATE CATEGORIES)  */}
      {/* ================================================================= */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'baseline',
          flexWrap: 'wrap',
          gap: '8px',
          marginBottom: '10px',
        }}
      >
        <h2 style={{ fontSize: '0.92rem', fontWeight: 700, color: 'var(--text)', margin: 0 }}>
          Benthic Survey — Substrate Composition by Station
        </h2>
        <div style={{ fontSize: '0.73rem', color: 'var(--text-muted)' }}>
          3-year survey cycle · Latest Available Survey:{' '}
          <strong style={{ color: 'var(--text)' }}>{formatSurveyYear(latestBenthicIso)}</strong>
          {latestBenthicIso && ` (${formatMonthYear(latestBenthicIso)})`}
        </div>
      </div>

      <div className="card" style={{ padding: '20px 22px', marginBottom: '28px' }}>
        {/* Legend + Park-Wide Category Averages */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(145px, 1fr))',
            gap: '10px',
            paddingBottom: '16px',
            marginBottom: '18px',
            borderBottom: '1px solid var(--border)',
          }}
        >
          {BENTHIC_CATEGORIES.map((cat) => (
            <div key={cat.key}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '3px' }}>
                <span
                  style={{
                    width: '9px',
                    height: '9px',
                    borderRadius: '2px',
                    background: cat.color,
                    flexShrink: 0,
                  }}
                />
                <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)', fontWeight: 600 }}>
                  {cat.shortLabel}
                </span>
              </div>
              <div
                className="tabular-nums"
                style={{ fontSize: '1.05rem', fontWeight: 700, fontFamily: 'monospace', color: 'var(--text)' }}
              >
                {benthicStations.length > 0 ? `${benthicAverages[cat.key].toFixed(1)}%` : '—'}
              </div>
              <div style={{ fontSize: '0.64rem', color: 'var(--text-muted)' }}>Park average</div>
            </div>
          ))}
        </div>

        {benthicStations.length === 0 ? (
          <p style={{ fontSize: '0.82rem', color: 'var(--text-muted)', margin: 0 }}>
            No Benthic Surveys recorded yet. Field scientists can log a 3-year cycle survey via FR-FORM-01.
          </p>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
            {benthicStations.map((st) => (
              <div
                key={st.stationId}
                style={{
                  paddingBottom: '14px',
                  borderBottom: '1px solid var(--border)',
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'baseline',
                    flexWrap: 'wrap',
                    gap: '8px',
                    marginBottom: '7px',
                  }}
                >
                  <div>
                    <span style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--text)' }}>
                      {st.stationCode} · {st.stationName}
                    </span>
                    <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)', marginLeft: '10px' }}>
                      {st.depthM != null ? `${st.depthM.toFixed(1)}m depth · ` : ''}
                      Surveyed {formatDateShort(st.surveyedAt)}
                    </span>
                  </div>
                  <div className="tabular-nums" style={{ fontSize: '0.76rem', fontFamily: 'monospace', color: 'var(--teal)', fontWeight: 700 }}>
                    Coral cover {st.cover.coral_cover.toFixed(1)}%
                  </div>
                </div>

                {/* 5-Category Stacked Horizontal Bar */}
                <div
                  style={{
                    height: '12px',
                    borderRadius: '4px',
                    background: 'var(--surface2)',
                    overflow: 'hidden',
                    display: 'flex',
                    marginBottom: '8px',
                  }}
                >
                  {BENTHIC_CATEGORIES.map((cat) => (
                    <div
                      key={cat.key}
                      style={{
                        width: `${Math.min(100, st.cover[cat.key])}%`,
                        background: cat.color,
                      }}
                      title={`${cat.label}: ${st.cover[cat.key].toFixed(1)}%`}
                    />
                  ))}
                </div>

                {/* Tabular Breakdown for all 5 Categories */}
                <div
                  style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    gap: '12px',
                    fontSize: '0.72rem',
                    color: 'var(--text-muted)',
                    fontFamily: 'monospace',
                  }}
                  className="tabular-nums"
                >
                  {BENTHIC_CATEGORIES.map((cat) => (
                    <span key={cat.key}>
                      {cat.shortLabel}:{' '}
                      <strong style={{ color: 'var(--text)' }}>{st.cover[cat.key].toFixed(1)}%</strong>
                    </span>
                  ))}
                </div>

                {st.bleachingPct > 0 && (
                  <div style={{ fontSize: '0.71rem', color: '#ef4444', marginTop: '6px' }}>
                    Bleaching observed: {st.bleachingPct.toFixed(1)}% ({st.bleachingCount} colonies)
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* ================================================================= */}
      {/* 2. FISH SURVEY (PARROTFISH BIOMASS g/100m² + 4 ORGANISM COUNTS)   */}
      {/* ================================================================= */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'baseline',
          flexWrap: 'wrap',
          gap: '8px',
          marginBottom: '10px',
        }}
      >
        <h2 style={{ fontSize: '0.92rem', fontWeight: 700, color: 'var(--text)', margin: 0 }}>
          Fish Survey — Parrotfish Biomass &amp; Indicator Organism Counts
        </h2>
        <div style={{ fontSize: '0.73rem', color: 'var(--text-muted)' }}>
          Periodic field survey · Last updated:{' '}
          <strong style={{ color: 'var(--text)' }}>{formatMonthYear(latestFishIso)}</strong>
        </div>
      </div>

      <div className="card responsive-table-desktop" style={{ overflow: 'hidden', marginBottom: '28px' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.8rem' }}>
          <thead>
            <tr style={{ borderBottom: '1px solid var(--border)', background: 'var(--surface2)' }}>
              {[
                { label: 'Station', align: 'left' },
                { label: 'Parrotfish Biomass (g/100m²)', align: 'left' },
                { label: 'Snappers', align: 'right' },
                { label: 'Groupers', align: 'right' },
                { label: 'Doctorfish', align: 'right' },
                { label: 'Urchins', align: 'right' },
                { label: 'Transect', align: 'left' },
                { label: 'Surveyed', align: 'right' },
              ].map((h) => (
                <th
                  key={h.label}
                  style={{
                    padding: '10px 14px',
                    textAlign: h.align as 'left' | 'right',
                    fontSize: '0.66rem',
                    fontWeight: 700,
                    color: 'var(--text-muted)',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {h.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {fishRows.length === 0 ? (
              <tr>
                <td colSpan={8} style={{ padding: '18px 14px', color: 'var(--text-muted)', fontSize: '0.82rem' }}>
                  No Fish Surveys recorded yet. Submit FR-FORM-02 from Data Collection.
                </td>
              </tr>
            ) : (
              fishRows.map((f) => {
                const biomassPct = Math.min(100, (f.metrics.parrotfish_biomass / maxParrotfishBiomass) * 100)
                const transectStr =
                  f.transectLen && f.transectWidth ? `${f.transectLen}m × ${f.transectWidth}m` : '—'
                return (
                  <tr key={f.id} style={{ borderBottom: '1px solid var(--border)' }}>
                    <td style={{ padding: '10px 14px', whiteSpace: 'nowrap' }}>
                      <div style={{ fontSize: '0.7rem', fontWeight: 700, color: 'var(--sky)' }}>{f.stationCode}</div>
                      <div style={{ fontSize: '0.78rem', color: 'var(--text)' }}>{f.stationName}</div>
                    </td>
                    <td style={{ padding: '10px 14px', minWidth: '175px' }}>
                      {f.metrics.hasStructuredMetrics ? (
                        <div>
                          <div className="tabular-nums" style={{ fontFamily: 'monospace', fontWeight: 700, color: 'var(--teal)', marginBottom: '4px' }}>
                            {f.metrics.parrotfish_biomass.toFixed(1)}{' '}
                            <span style={{ fontSize: '0.66rem', fontWeight: 500, color: 'var(--text-muted)' }}>g/100m²</span>
                          </div>
                          <div style={{ height: '6px', borderRadius: '3px', background: 'var(--surface2)', overflow: 'hidden' }}>
                            <div style={{ width: `${biomassPct}%`, height: '100%', background: '#0d9488' }} />
                          </div>
                        </div>
                      ) : (
                        <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>Legacy count record</span>
                      )}
                    </td>
                    <td className="tabular-nums" style={{ padding: '10px 14px', textAlign: 'right', fontFamily: 'monospace', fontWeight: 600, color: 'var(--text)' }}>
                      {f.metrics.snappers}
                    </td>
                    <td className="tabular-nums" style={{ padding: '10px 14px', textAlign: 'right', fontFamily: 'monospace', fontWeight: 600, color: 'var(--text)' }}>
                      {f.metrics.groupers}
                    </td>
                    <td className="tabular-nums" style={{ padding: '10px 14px', textAlign: 'right', fontFamily: 'monospace', fontWeight: 600, color: 'var(--text)' }}>
                      {f.metrics.doctorfish}
                    </td>
                    <td className="tabular-nums" style={{ padding: '10px 14px', textAlign: 'right', fontFamily: 'monospace', fontWeight: 600, color: '#7c3aed' }}>
                      {f.metrics.urchins}
                    </td>
                    <td style={{ padding: '10px 14px', fontSize: '0.73rem', color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>
                      {transectStr}
                      {f.depthM != null ? ` · ${f.depthM}m` : ''}
                    </td>
                    <td className="tabular-nums" style={{ padding: '10px 14px', textAlign: 'right', fontSize: '0.73rem', color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>
                      {formatDateShort(f.surveyedAt)}
                    </td>
                  </tr>
                )
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Fish Surveys Mobile Cards */}
      <div className="responsive-cards-mobile" style={{ marginBottom: '28px' }}>
        {fishRows.length === 0 ? (
          <div className="card" style={{ padding: '16px', color: 'var(--text-muted)', fontSize: '0.82rem' }}>
            No Fish Surveys recorded yet. Submit FR-FORM-02 from Data Collection.
          </div>
        ) : (
          fishRows.map((f) => (
            <div key={f.id} className="card" style={{ padding: '14px 16px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '8px', gap: '8px' }}>
                <div>
                  <div style={{ fontSize: '0.68rem', fontWeight: 700, color: 'var(--sky)' }}>{f.stationCode}</div>
                  <div style={{ fontSize: '0.84rem', fontWeight: 700, color: 'var(--text)' }}>{f.stationName}</div>
                </div>
                <div style={{ textAlign: 'right' }}>
                  <div className="tabular-nums" style={{ fontFamily: 'monospace', fontSize: '0.9rem', fontWeight: 800, color: 'var(--teal)' }}>
                    {f.metrics.hasStructuredMetrics ? `${f.metrics.parrotfish_biomass.toFixed(1)} g/100m²` : 'Legacy'}
                  </div>
                  <div style={{ fontSize: '0.64rem', color: 'var(--text-muted)' }}>Parrotfish biomass</div>
                </div>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '6px', marginBottom: '8px' }}>
                {[
                  ['Snappers', f.metrics.snappers],
                  ['Groupers', f.metrics.groupers],
                  ['Doctorfish', f.metrics.doctorfish],
                  ['Urchins', f.metrics.urchins],
                ].map(([lbl, val]) => (
                  <div key={String(lbl)} style={{ background: 'var(--surface2)', borderRadius: '6px', padding: '6px', textAlign: 'center' }}>
                    <div style={{ fontSize: '0.62rem', color: 'var(--text-muted)' }}>{lbl}</div>
                    <div className="tabular-nums" style={{ fontFamily: 'monospace', fontSize: '0.82rem', fontWeight: 700, color: 'var(--text)' }}>
                      {val}
                    </div>
                  </div>
                ))}
              </div>
              <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)', textAlign: 'right' }}>
                Surveyed {formatDateShort(f.surveyedAt)}
              </div>
            </div>
          ))
        )}
      </div>

      {/* ================================================================= */}
      {/* 3. SEAGRASS SURVEY (TURTLE, MANATEE, BROADLEAF, HALIMEDA, URCHINS)*/}
      {/* ================================================================= */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'baseline',
          flexWrap: 'wrap',
          gap: '8px',
          marginBottom: '10px',
        }}
      >
        <h2 style={{ fontSize: '0.92rem', fontWeight: 700, color: 'var(--text)', margin: 0 }}>
          Seagrass Survey — Meadow Cover &amp; Grazer Counts
        </h2>
        <div style={{ fontSize: '0.73rem', color: 'var(--text-muted)' }}>
          Periodic field survey · Last updated:{' '}
          <strong style={{ color: 'var(--text)' }}>{formatMonthYear(latestSeagrassIso)}</strong>
        </div>
      </div>

      <div className="card" style={{ padding: '20px 22px', marginBottom: '28px' }}>
        {/* Legend */}
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            gap: '14px',
            paddingBottom: '14px',
            marginBottom: '16px',
            borderBottom: '1px solid var(--border)',
            fontSize: '0.73rem',
            color: 'var(--text-muted)',
          }}
        >
          {SEAGRASS_COVER_CATEGORIES.map((cat) => (
            <span key={cat.key} style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
              <span style={{ width: '9px', height: '9px', borderRadius: '2px', background: cat.color }} />
              <strong style={{ color: 'var(--text)' }}>{cat.label}</strong> (% cover)
            </span>
          ))}
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
            <span style={{ width: '9px', height: '9px', borderRadius: '2px', background: '#7c3aed' }} />
            <strong style={{ color: 'var(--text)' }}>Urchins</strong> (count/transect)
          </span>
        </div>

        {seagrassRecords.length === 0 ? (
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
            <p style={{ fontSize: '0.82rem', color: 'var(--text-muted)', margin: 0 }}>
              No Seagrass Surveys recorded yet. Submit FR-FORM-09 to record Turtle grass, Manatee grass, Broadleaf, Halimeda, and Urchin counts.
            </p>
            <Link
              href="/dashboard/forms/seagrass"
              style={{
                padding: '7px 13px',
                borderRadius: '7px',
                background: '#15803d',
                color: '#fff',
                fontSize: '0.74rem',
                fontWeight: 700,
                textDecoration: 'none',
                whiteSpace: 'nowrap',
              }}
            >
              Log First Seagrass Survey
            </Link>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            {seagrassRecords.map((sg) => {
              const totalCover = sumSeagrassCover(sg)
              return (
                <div key={sg.id} style={{ paddingBottom: '14px', borderBottom: '1px solid var(--border)' }}>
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'baseline',
                      flexWrap: 'wrap',
                      gap: '8px',
                      marginBottom: '7px',
                    }}
                  >
                    <div>
                      <span style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--text)' }}>
                        {sg.station_code ?? 'SG'} · {sg.station_name ?? 'Seagrass Station'}
                      </span>
                      <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)', marginLeft: '10px' }}>
                        {sg.depth_m != null ? `${sg.depth_m.toFixed(1)}m depth · ` : ''}
                        Surveyed {formatDateShort(sg.surveyed_at)}
                      </span>
                    </div>
                    <div className="tabular-nums" style={{ fontSize: '0.76rem', fontFamily: 'monospace', color: '#15803d', fontWeight: 700 }}>
                      Total bed cover {totalCover.toFixed(1)}% · Urchins: {sg.urchins_count}
                    </div>
                  </div>

                  {/* Stacked Seagrass Cover Bar */}
                  <div
                    style={{
                      height: '12px',
                      borderRadius: '4px',
                      background: 'var(--surface2)',
                      overflow: 'hidden',
                      display: 'flex',
                      marginBottom: '8px',
                    }}
                  >
                    {SEAGRASS_COVER_CATEGORIES.map((cat) => (
                      <div
                        key={cat.key}
                        style={{
                          width: `${Math.min(100, sg[cat.key])}%`,
                          background: cat.color,
                        }}
                        title={`${cat.label}: ${sg[cat.key].toFixed(1)}%`}
                      />
                    ))}
                  </div>

                  <div
                    className="tabular-nums"
                    style={{
                      display: 'flex',
                      flexWrap: 'wrap',
                      gap: '12px',
                      fontSize: '0.72rem',
                      fontFamily: 'monospace',
                      color: 'var(--text-muted)',
                    }}
                  >
                    <span>
                      Turtle grass: <strong style={{ color: 'var(--text)' }}>{sg.turtle_grass_pct.toFixed(1)}%</strong>
                    </span>
                    <span>
                      Manatee grass: <strong style={{ color: 'var(--text)' }}>{sg.manatee_grass_pct.toFixed(1)}%</strong>
                    </span>
                    <span>
                      Broadleaf: <strong style={{ color: 'var(--text)' }}>{sg.broadleaf_pct.toFixed(1)}%</strong>
                    </span>
                    <span>
                      Halimeda: <strong style={{ color: 'var(--text)' }}>{sg.halimeda_pct.toFixed(1)}%</strong>
                    </span>
                    <span>
                      Urchins: <strong style={{ color: '#7c3aed' }}>{sg.urchins_count} ind.</strong>
                    </span>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>

      {/* ================================================================= */}
      {/* 4. WATER QUALITY COMPLIANCE (PERIODIC SAMPLING SNAPSHOT)          */}
      {/* ================================================================= */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'baseline',
          flexWrap: 'wrap',
          gap: '8px',
          marginBottom: '10px',
        }}
      >
        <h2 style={{ fontSize: '0.92rem', fontWeight: 700, color: 'var(--text)', margin: 0 }}>
          Water Quality — Manual Sample Threshold Flags
        </h2>
        <div style={{ fontSize: '0.73rem', color: 'var(--text-muted)' }}>
          Periodic manual sampling · Last updated:{' '}
          <strong style={{ color: 'var(--text)' }}>{formatMonthYear(latestWqIso)}</strong>
        </div>
      </div>

      {/* Sensor Hardware Requirement Notice */}
      <div
        style={{
          padding: '11px 14px',
          borderRadius: '8px',
          background: 'rgba(14,165,233,0.08)',
          border: '1px solid rgba(14,165,233,0.28)',
          marginBottom: '12px',
          fontSize: '0.76rem',
          color: 'var(--text-dim)',
          lineHeight: 1.5,
          display: 'flex',
          alignItems: 'flex-start',
          gap: '8px',
        }}
      >
        <span
          style={{
            fontSize: '0.62rem',
            fontWeight: 700,
            textTransform: 'uppercase',
            letterSpacing: '0.05em',
            padding: '2px 7px',
            borderRadius: '4px',
            background: 'rgba(14,165,233,0.16)',
            border: '1px solid rgba(14,165,233,0.35)',
            color: '#0ea5e9',
            flexShrink: 0,
            marginTop: '1px',
          }}
        >
          Manual Sampling Only
        </span>
        <span>
          Based on periodic manual field samples. Automated continuous exceedance alerts require live telemetry stations (SIM/router/base station hardware) and are not currently active.
        </span>
      </div>

      <div className="card responsive-table-desktop" style={{ overflow: 'hidden', marginBottom: '24px' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.8rem' }}>
          <thead>
            <tr style={{ borderBottom: '1px solid var(--border)', background: 'var(--surface2)' }}>
              {['Station', 'pH', 'DO (mg/L)', 'Temp (°C)', 'Salinity', 'Manual Sample Flag', 'Sampled'].map((h) => (
                <th
                  key={h}
                  style={{
                    padding: '10px 14px',
                    textAlign: 'left',
                    fontSize: '0.66rem',
                    fontWeight: 700,
                    color: 'var(--text-muted)',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {wqArr.length === 0 ? (
              <tr>
                <td colSpan={7} style={{ padding: '16px 14px', color: 'var(--text-muted)', fontSize: '0.82rem' }}>
                  No water quality samples recorded yet. Submit FR-FORM-05.
                </td>
              </tr>
            ) : (
              wqArr.map((r: Record<string, unknown>, i: number) => {
                const ms = r.monitoring_stations as Record<string, string> | null
                const fmt = (v: unknown, dec = 1) => (typeof v === 'number' ? v.toFixed(dec) : '—')
                return (
                  <tr key={i} style={{ borderBottom: '1px solid var(--border)' }}>
                    <td style={{ padding: '10px 14px' }}>
                      <div style={{ fontSize: '0.7rem', fontWeight: 700, color: 'var(--sky)' }}>{ms?.station_code}</div>
                      <div style={{ fontSize: '0.75rem', color: 'var(--text)' }}>{ms?.name}</div>
                    </td>
                    <td className="tabular-nums" style={{ padding: '10px 14px', fontFamily: 'monospace', color: typeof r.ph === 'number' && (r.ph < 7.8 || r.ph > 8.4) ? '#ef4444' : 'var(--text)' }}>
                      {fmt(r.ph)}
                    </td>
                    <td className="tabular-nums" style={{ padding: '10px 14px', fontFamily: 'monospace', color: typeof r.do_mgl === 'number' && (r.do_mgl as number) < 5 ? '#ef4444' : 'var(--text)' }}>
                      {fmt(r.do_mgl)}
                    </td>
                    <td className="tabular-nums" style={{ padding: '10px 14px', fontFamily: 'monospace', color: typeof r.temperature_c === 'number' && (r.temperature_c as number) > 30 ? '#f59e0b' : 'var(--text)' }}>
                      {fmt(r.temperature_c)}
                    </td>
                    <td className="tabular-nums" style={{ padding: '10px 14px', fontFamily: 'monospace', color: 'var(--text)' }}>
                      {fmt(r.salinity_ppt)} ppt
                    </td>
                    <td style={{ padding: '10px 14px' }}>
                      <WQStatusText status={typeof r.compliance_status === 'string' ? r.compliance_status : null} />
                    </td>
                    <td className="tabular-nums" style={{ padding: '10px 14px', fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                      {formatDateShort(r.sampled_at)}
                    </td>
                  </tr>
                )
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Water Quality Mobile Cards */}
      <div className="responsive-cards-mobile" style={{ marginBottom: '24px' }}>
        {wqArr.length === 0 ? (
          <div className="card" style={{ padding: '16px', color: 'var(--text-muted)', fontSize: '0.82rem' }}>
            No water quality samples recorded yet. Submit FR-FORM-05.
          </div>
        ) : (
          wqArr.map((r: Record<string, unknown>, i: number) => {
            const ms = r.monitoring_stations as Record<string, string> | null
            const fmt = (v: unknown, dec = 1) => (typeof v === 'number' ? v.toFixed(dec) : '—')
            return (
              <div key={i} className="card" style={{ padding: '14px 16px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '8px', marginBottom: '10px' }}>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: '0.68rem', fontWeight: 700, color: 'var(--sky)' }}>{ms?.station_code}</div>
                    <div style={{ fontSize: '0.84rem', fontWeight: 700, color: 'var(--text)' }}>{ms?.name}</div>
                  </div>
                  <WQStatusText status={typeof r.compliance_status === 'string' ? r.compliance_status : null} />
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '6px', marginBottom: '8px' }}>
                  <div style={{ background: 'var(--surface2)', borderRadius: '6px', padding: '6px 8px', textAlign: 'center' }}>
                    <div style={{ fontSize: '0.62rem', color: 'var(--text-muted)' }}>pH</div>
                    <div className="tabular-nums" style={{ fontSize: '0.8rem', fontWeight: 700, color: typeof r.ph === 'number' && (r.ph < 7.8 || r.ph > 8.4) ? '#ef4444' : 'var(--text)' }}>{fmt(r.ph)}</div>
                  </div>
                  <div style={{ background: 'var(--surface2)', borderRadius: '6px', padding: '6px 8px', textAlign: 'center' }}>
                    <div style={{ fontSize: '0.62rem', color: 'var(--text-muted)' }}>DO</div>
                    <div className="tabular-nums" style={{ fontSize: '0.8rem', fontWeight: 700, color: typeof r.do_mgl === 'number' && (r.do_mgl as number) < 5 ? '#ef4444' : 'var(--text)' }}>{fmt(r.do_mgl)}</div>
                  </div>
                  <div style={{ background: 'var(--surface2)', borderRadius: '6px', padding: '6px 8px', textAlign: 'center' }}>
                    <div style={{ fontSize: '0.62rem', color: 'var(--text-muted)' }}>Temp</div>
                    <div className="tabular-nums" style={{ fontSize: '0.8rem', fontWeight: 700, color: typeof r.temperature_c === 'number' && (r.temperature_c as number) > 30 ? '#f59e0b' : 'var(--text)' }}>{fmt(r.temperature_c)}°</div>
                  </div>
                  <div style={{ background: 'var(--surface2)', borderRadius: '6px', padding: '6px 8px', textAlign: 'center' }}>
                    <div style={{ fontSize: '0.62rem', color: 'var(--text-muted)' }}>Salinity</div>
                    <div className="tabular-nums" style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--text)' }}>{fmt(r.salinity_ppt)}</div>
                  </div>
                </div>
                <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)', textAlign: 'right' }}>
                  Sampled {formatDateShort(r.sampled_at)}
                </div>
              </div>
            )
          })
        )}
      </div>
    </div>
  )
}
