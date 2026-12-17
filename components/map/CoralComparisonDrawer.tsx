'use client'

import { useEffect, useState } from 'react'
import {
  X,
  ExternalLink,
  Layers,
  Thermometer,
  Crosshair,
  AlertTriangle,
  CheckCircle2,
  Info,
  RefreshCw,
} from 'lucide-react'
import {
  ACA_BENTHIC_LEGEND,
  ACA_COLOR_BY_CLASS,
  ALLEN_CORAL_ATLAS_NDNP_URL,
  NOAA_CRW_ANTIGUA_URL,
  type CoralComparisonPayload,
} from '@/lib/map/allen-coral-atlas'

interface CoralComparisonDrawerProps {
  open: boolean
  onClose: () => void
  showAcaOverlay: boolean
  onToggleAcaOverlay: () => void
  showNoaaBleaching: boolean
  onToggleNoaaBleaching: () => void
  onFocusStation: (coords: [number, number]) => void
  isPhone?: boolean
}

export default function CoralComparisonDrawer({
  open,
  onClose,
  showAcaOverlay,
  onToggleAcaOverlay,
  showNoaaBleaching,
  onToggleNoaaBleaching,
  onFocusStation,
  isPhone = false,
}: CoralComparisonDrawerProps) {
  const [data, setData] = useState<CoralComparisonPayload | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function loadComparison() {
    setLoading(true)
    setError(null)
    try {
      const res = await fetch('/api/map/coral-comparison', { credentials: 'include' })
      if (!res.ok) throw new Error('Unable to load coral comparison telemetry.')
      const json = (await res.json()) as CoralComparisonPayload
      setData(json)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Comparison fetch failed.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (open && !data) {
      loadComparison()
    }
  }, [open, data])

  if (!open) return null

  return (
    <div
      role="dialog"
      aria-label="Coral Bleaching and Allen Coral Atlas Comparison"
      style={{
        position: 'absolute',
        top: isPhone ? 0 : '12px',
        right: isPhone ? 0 : '12px',
        bottom: isPhone ? 0 : '12px',
        width: isPhone ? '100%' : 'min(540px, calc(100% - 24px))',
        zIndex: 35,
        background: 'var(--surface)',
        border: isPhone ? 'none' : '1px solid var(--border)',
        borderRadius: isPhone ? 0 : '12px',
        boxShadow: '0 16px 40px rgba(2, 11, 20, 0.45)',
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden',
      }}
    >
      {/* Header */}
      <div
        style={{
          padding: '14px 16px',
          borderBottom: '1px solid var(--border)',
          display: 'flex',
          alignItems: 'flex-start',
          justifyContent: 'space-between',
          gap: '12px',
          background: 'var(--header-bg)',
        }}
      >
        <div>
          <div style={{ fontSize: '0.88rem', fontWeight: 800, color: 'var(--text)', letterSpacing: '-0.01em' }}>
            Coral Bleaching &amp; Allen Coral Atlas Comparison
          </div>
          <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', marginTop: '2px' }}>
            Cross-referencing NDNP local reef surveys against Allen Coral Atlas benthic habitat &amp; NOAA 5km thermal stress
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          <button
            type="button"
            onClick={loadComparison}
            disabled={loading}
            title="Refresh coral telemetry"
            style={{
              background: 'var(--surface2)',
              border: '1px solid var(--border)',
              borderRadius: '6px',
              width: '30px',
              height: '30px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: 'var(--text-muted)',
              cursor: 'pointer',
            }}
          >
            <RefreshCw size={13} style={{ animation: loading ? 'spin 1s linear infinite' : undefined }} />
          </button>
          <button
            type="button"
            onClick={onClose}
            title="Close comparison panel"
            style={{
              background: 'var(--surface2)',
              border: '1px solid var(--border)',
              borderRadius: '6px',
              width: '30px',
              height: '30px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: 'var(--text-muted)',
              cursor: 'pointer',
            }}
          >
            <X size={14} />
          </button>
        </div>
      </div>

      {/* Live Map Overlay Quick Switches */}
      <div
        style={{
          padding: '10px 16px',
          borderBottom: '1px solid var(--border)',
          background: 'var(--surface2)',
          display: 'flex',
          flexWrap: 'wrap',
          gap: '8px',
          alignItems: 'center',
          justifyContent: 'space-between',
        }}
      >
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          <button
            type="button"
            onClick={onToggleAcaOverlay}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              padding: '6px 10px',
              borderRadius: '6px',
              border: `1px solid ${showAcaOverlay ? '#ff6161' : 'var(--border)'}`,
              background: showAcaOverlay ? 'rgba(255, 97, 97, 0.14)' : 'var(--surface)',
              color: showAcaOverlay ? '#ff6161' : 'var(--text)',
              fontSize: '0.72rem',
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            <Layers size={13} />
            <span>Allen Coral Atlas Overlay: {showAcaOverlay ? 'ON' : 'OFF'}</span>
          </button>

          <button
            type="button"
            onClick={onToggleNoaaBleaching}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              padding: '6px 10px',
              borderRadius: '6px',
              border: `1px solid ${showNoaaBleaching ? '#f59e0b' : 'var(--border)'}`,
              background: showNoaaBleaching ? 'rgba(245, 158, 11, 0.14)' : 'var(--surface)',
              color: showNoaaBleaching ? '#f59e0b' : 'var(--text)',
              fontSize: '0.72rem',
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            <Thermometer size={13} />
            <span>NOAA 5km Bleaching WMS: {showNoaaBleaching ? 'ON' : 'OFF'}</span>
          </button>
        </div>

        <a
          href={data?.acaSummary.atlasUrl ?? ALLEN_CORAL_ATLAS_NDNP_URL}
          target="_blank"
          rel="noopener noreferrer"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '4px',
            fontSize: '0.7rem',
            fontWeight: 700,
            color: 'var(--teal)',
            textDecoration: 'none',
          }}
        >
          <span>Open Allen Coral Atlas</span>
          <ExternalLink size={12} />
        </a>
      </div>

      {/* Body */}
      <div style={{ flex: 1, overflowY: 'auto', padding: '14px 16px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
        {loading && !data && (
          <div style={{ padding: '24px 0', textAlign: 'center', fontSize: '0.78rem', color: 'var(--text-muted)' }}>
            Loading NDNP coral surveys &amp; Allen Coral Atlas reference data…
          </div>
        )}

        {error && (
          <div
            style={{
              padding: '10px 12px',
              borderRadius: '8px',
              border: '1px solid rgba(239, 68, 68, 0.3)',
              background: 'rgba(239, 68, 68, 0.08)',
              fontSize: '0.75rem',
              color: '#fca5a5',
            }}
          >
            {error}
          </div>
        )}

        {data && (
          <>
            {/* Side-by-Side Comparison Grid */}
            <div style={{ display: 'grid', gridTemplateColumns: isPhone ? '1fr' : '1fr 1fr', gap: '12px' }}>
              {/* Left: NDNP Local Monitoring */}
              <div
                style={{
                  border: '1px solid var(--border)',
                  borderRadius: '8px',
                  padding: '12px 14px',
                  background: 'var(--surface2)',
                }}
              >
                <div style={{ fontSize: '0.65rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.08em', color: 'var(--teal)', marginBottom: '8px' }}>
                  NDNP Benthic Survey (3-Year Cycle)
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px', marginBottom: '10px' }}>
                  <div>
                    <div style={{ fontSize: '0.64rem', color: 'var(--text-muted)' }}>Avg Coral Cover</div>
                    <div style={{ fontSize: '1.25rem', fontWeight: 800, fontFamily: 'monospace', fontVariantNumeric: 'tabular-nums', color: 'var(--text)' }}>
                      {data.ndnpSummary.avgLiveCoralPct !== null ? `${data.ndnpSummary.avgLiveCoralPct.toFixed(1)}%` : '—'}
                    </div>
                  </div>
                  <div>
                    <div style={{ fontSize: '0.64rem', color: 'var(--text-muted)' }}>Peak Bleaching</div>
                    <div
                      style={{
                        fontSize: '1.25rem',
                        fontWeight: 800,
                        fontFamily: 'monospace',
                        fontVariantNumeric: 'tabular-nums',
                        color: data.ndnpSummary.highestBleachingPct >= 20 ? '#ef4444' : '#f59e0b',
                      }}
                    >
                      {data.ndnpSummary.highestBleachingPct.toFixed(1)}%
                    </div>
                  </div>
                </div>
                <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', lineHeight: 1.45 }}>
                  {data.ndnpSummary.surveyedStations} reef stations · {data.ndnpSummary.activeBleachingAlerts} bleaching alert{data.ndnpSummary.activeBleachingAlerts !== 1 ? 's' : ''}
                  {data.ndnpSummary.dataSource === 'baseline_reference' ? ' · Baseline NDNP reference' : ' · Latest available benthic dataset'}
                </div>
              </div>

              {/* Right: Allen Coral Atlas & NOAA Thermal */}
              <div
                style={{
                  border: '1px solid var(--border)',
                  borderRadius: '8px',
                  padding: '12px 14px',
                  background: 'var(--surface2)',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px', marginBottom: '8px', flexWrap: 'wrap' }}>
                  <div style={{ fontSize: '0.65rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.08em', color: '#ff6161' }}>
                    Allen Coral Atlas &amp; NOAA CRW
                  </div>
                  <span
                    style={{
                      fontSize: '0.58rem',
                      fontWeight: 700,
                      textTransform: 'uppercase',
                      letterSpacing: '0.05em',
                      padding: '2px 6px',
                      borderRadius: '4px',
                      background: data.noaaThermal.isEstimated
                        ? 'rgba(245, 158, 11, 0.14)'
                        : 'rgba(16, 185, 129, 0.14)',
                      border: `1px solid ${
                        data.noaaThermal.isEstimated
                          ? 'rgba(245, 158, 11, 0.38)'
                          : 'rgba(16, 185, 129, 0.38)'
                      }`,
                      color: data.noaaThermal.isEstimated ? '#f59e0b' : '#10b981',
                    }}
                  >
                    {data.noaaThermal.isEstimated ? 'Estimated Fallback' : 'Live NOAA 5km'}
                  </span>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px', marginBottom: '10px' }}>
                  <div>
                    <div style={{ fontSize: '0.64rem', color: 'var(--text-muted)' }}>ACA Ref. Coral/Algae</div>
                    <div style={{ fontSize: '1.25rem', fontWeight: 800, fontFamily: 'monospace', fontVariantNumeric: 'tabular-nums', color: '#ff6161' }}>
                      {data.acaSummary.coralAlgaePct.toFixed(1)}%
                    </div>
                  </div>
                  <div>
                    <div style={{ fontSize: '0.64rem', color: 'var(--text-muted)' }}>Ref. Area Mapped</div>
                    <div style={{ fontSize: '1.25rem', fontWeight: 800, fontFamily: 'monospace', fontVariantNumeric: 'tabular-nums', color: 'var(--text)' }}>
                      {data.acaSummary.mappedReefAreaHa.toFixed(1)} ha
                    </div>
                  </div>
                </div>
                <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', lineHeight: 1.45 }}>
                  <span style={{ color: data.noaaThermal.statusColor, fontWeight: 700 }}>
                    ● {data.noaaThermal.alertLevel}
                  </span>{' '}
                  · DHW {data.noaaThermal.dhwEstimate} · SST {data.noaaThermal.sstEstimateC}
                  {data.noaaThermal.observedAt && !data.noaaThermal.isEstimated && (
                    <span> · Observed {new Date(data.noaaThermal.observedAt).toLocaleDateString()}</span>
                  )}
                </div>
              </div>
            </div>

            {/* Data Source Transparency Notice */}
            <div
              style={{
                padding: '10px 12px',
                borderRadius: '8px',
                border: `1px solid ${data.noaaThermal.isEstimated ? 'rgba(245, 158, 11, 0.35)' : 'rgba(14, 165, 233, 0.3)'}`,
                background: data.noaaThermal.isEstimated
                  ? 'rgba(245, 158, 11, 0.08)'
                  : 'rgba(14, 165, 233, 0.08)',
                fontSize: '0.71rem',
                color: 'var(--text-dim)',
                lineHeight: 1.48,
                display: 'flex',
                alignItems: 'flex-start',
                gap: '8px',
              }}
            >
              <Info
                size={14}
                style={{
                  color: data.noaaThermal.isEstimated ? '#f59e0b' : '#0ea5e9',
                  flexShrink: 0,
                  marginTop: '2px',
                }}
              />
              <div>
                <strong style={{ color: 'var(--text)' }}>
                  {data.noaaThermal.isEstimated
                    ? 'Estimated Thermal Metrics: '
                    : 'Live NOAA Satellite Telemetry + Reference Habitat Model: '}
                </strong>
                {data.noaaThermal.dataSourceNote}{' '}
                {data.acaSummary.isEstimated && data.acaSummary.dataSourceNote}
              </div>
            </div>

            {/* Benthic Composition Breakdown Bar */}
            <div style={{ border: '1px solid var(--border)', borderRadius: '8px', padding: '12px 14px' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px' }}>
                <span style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--text)' }}>
                  Allen Coral Atlas Benthic Composition (NDNP South Coast)
                </span>
                <a
                  href={data.noaaThermal.gaugeUrl || NOAA_CRW_ANTIGUA_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{ fontSize: '0.66rem', color: 'var(--teal)', textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: '3px', fontWeight: 600 }}
                >
                  <span>NOAA Antigua Gauge</span>
                  <ExternalLink size={10} />
                </a>
              </div>
              <div style={{ display: 'flex', height: '8px', borderRadius: '4px', overflow: 'hidden', marginBottom: '10px', background: 'var(--surface2)' }}>
                <div style={{ width: `${data.acaSummary.coralAlgaePct}%`, background: ACA_COLOR_BY_CLASS['Coral/Algae'] }} title={`Coral/Algae ${data.acaSummary.coralAlgaePct}%`} />
                <div style={{ width: `${data.acaSummary.seagrassPct}%`, background: ACA_COLOR_BY_CLASS.Seagrass }} title={`Seagrass ${data.acaSummary.seagrassPct}%`} />
                <div style={{ width: `${data.acaSummary.rubbleRockPct}%`, background: ACA_COLOR_BY_CLASS.Rubble }} title={`Rubble/Rock ${data.acaSummary.rubbleRockPct}%`} />
                <div style={{ width: `${data.acaSummary.sandPct}%`, background: ACA_COLOR_BY_CLASS.Sand }} title={`Sand ${data.acaSummary.sandPct}%`} />
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: '6px' }}>
                {ACA_BENTHIC_LEGEND.slice(0, 5).map((item) => (
                  <div key={item.className} style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.68rem', color: 'var(--text-muted)' }}>
                    <span style={{ width: '9px', height: '9px', borderRadius: '2px', background: item.color, flexShrink: 0, border: '1px solid rgba(0,0,0,0.2)' }} />
                    <span style={{ color: 'var(--text)', fontWeight: 600 }}>{item.className}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Station-by-Station Cross-Reference Table */}
            <div>
              <div style={{ fontSize: '0.68rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.07em', color: 'var(--text-muted)', marginBottom: '8px' }}>
                Station Cross-Reference (Field Transect vs. Satellite Benthic Class)
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {data.stationComparisons.map((st) => {
                  const statusColor =
                    st.alignmentStatus === 'bleaching_confirmed'
                      ? '#ef4444'
                      : st.alignmentStatus === 'watch_discrepancy'
                      ? '#f59e0b'
                      : '#10b981'
                  const StatusIcon =
                    st.alignmentStatus === 'bleaching_confirmed'
                      ? AlertTriangle
                      : st.alignmentStatus === 'watch_discrepancy'
                      ? Info
                      : CheckCircle2
                  const statusText =
                    st.alignmentStatus === 'bleaching_confirmed'
                      ? 'Bleaching Alert Overlap'
                      : st.alignmentStatus === 'watch_discrepancy'
                      ? 'Boundary Review Needed'
                      : 'Aligned'

                  return (
                    <div
                      key={st.stationId}
                      style={{
                        border: '1px solid var(--border)',
                        borderRadius: '8px',
                        padding: '10px 12px',
                        background: 'var(--surface2)',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', marginBottom: '4px' }}>
                        <div style={{ minWidth: 0 }}>
                          <span style={{ fontSize: '0.7rem', fontWeight: 700, fontFamily: 'monospace', color: 'var(--teal)', marginRight: '6px' }}>
                            {st.stationCode}
                          </span>
                          <span style={{ fontSize: '0.76rem', fontWeight: 700, color: 'var(--text)' }}>
                            {st.stationName}
                          </span>
                        </div>
                        {typeof st.lat === 'number' && typeof st.lng === 'number' && (
                          <button
                            type="button"
                            onClick={() => onFocusStation([st.lat as number, st.lng as number])}
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '4px',
                              padding: '3px 7px',
                              borderRadius: '5px',
                              border: '1px solid var(--border)',
                              background: 'var(--surface)',
                              color: 'var(--text-dim)',
                              fontSize: '0.66rem',
                              fontWeight: 600,
                              cursor: 'pointer',
                              flexShrink: 0,
                            }}
                          >
                            <Crosshair size={11} />
                            <span>Locate</span>
                          </button>
                        )}
                      </div>

                      <div
                        style={{
                          display: 'flex',
                          flexWrap: 'wrap',
                          gap: '8px',
                          fontSize: '0.7rem',
                          color: 'var(--text-muted)',
                          fontFamily: 'monospace',
                          fontVariantNumeric: 'tabular-nums',
                          marginBottom: '6px',
                        }}
                      >
                        <span>
                          Coral Cover: <strong style={{ color: 'var(--text)' }}>{st.ndnpLiveCoralPct.toFixed(1)}%</strong>
                        </span>
                        <span>·</span>
                        <span>
                          Bleaching:{' '}
                          <strong style={{ color: st.ndnpBleachingPct >= 20 ? '#ef4444' : 'var(--text)' }}>
                            {st.ndnpBleachingPct.toFixed(1)}%
                          </strong>
                        </span>
                        <span>·</span>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                          {st.isAcaHeuristic ? 'ACA Ref (Est.):' : 'ACA:'}
                          <span
                            style={{
                              width: '7px',
                              height: '7px',
                              borderRadius: '2px',
                              background: ACA_COLOR_BY_CLASS[st.acaBenthicClass],
                              display: 'inline-block',
                            }}
                          />
                          <strong style={{ color: 'var(--text)' }}>{st.acaBenthicClass}</strong>
                        </span>
                      </div>

                      <div style={{ display: 'flex', alignItems: 'flex-start', gap: '6px', fontSize: '0.7rem', color: 'var(--text-muted)', lineHeight: 1.45 }}>
                        <StatusIcon size={13} style={{ color: statusColor, flexShrink: 0, marginTop: '2px' }} />
                        <span>
                          <strong style={{ color: statusColor }}>{statusText}:</strong> {st.alignmentNote}
                        </span>
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>

            {/* Citizen & Scientist Note */}
            <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)', lineHeight: 1.5, borderTop: '1px solid var(--border)', paddingTop: '10px' }}>
              {data.noaaThermal.feedNote} Field transect surveys capture fine-scale colony bleaching that complements 5m satellite benthic classes from Allen Coral Atlas.
            </div>
          </>
        )}
      </div>
    </div>
  )
}
