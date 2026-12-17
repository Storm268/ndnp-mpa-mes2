'use client'

import MapLoader from '@/components/map/MapLoader'
import { useDevice } from '@/lib/device'

export default function MapsPageClient() {
  const { isPhone, isTablet } = useDevice()

  return (
    <div
      className="map-shell-root"
      style={{
        display: 'flex',
        flexDirection: 'column',
        height: isPhone ? 'calc(100dvh - 104px)' : 'calc(100dvh - 52px)',
        minHeight: '420px',
        overflow: 'hidden',
      }}
    >
      {/* Page header */}
      <div
        style={{
          padding: isPhone ? '10px 14px' : isTablet ? '12px 18px' : '14px 24px 12px',
          borderBottom: '1px solid var(--border)',
          background: 'var(--surface)',
          flexShrink: 0,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '10px',
        }}
      >
        <div style={{ minWidth: 0 }}>
          <h1
            style={{
              fontSize: isPhone ? '1rem' : '1.18rem',
              fontWeight: 800,
              color: 'var(--text)',
              letterSpacing: '-0.02em',
              marginBottom: isPhone ? 0 : '2px',
              lineHeight: 1.2,
            }}
          >
            Park GIS Map
          </h1>
          {!isPhone && (
            <p
              style={{
                fontSize: '0.74rem',
                color: 'var(--text-muted)',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
              }}
            >
              FR-GIS-01 · Unified NDNP GIS layers · Park Incidents · Monitoring stations · Heritage sites · Wildlife
            </p>
          )}
        </div>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '6px',
            fontSize: '0.65rem',
            fontWeight: 700,
            color: 'var(--teal)',
            textTransform: 'uppercase',
            letterSpacing: '0.06em',
            flexShrink: 0,
            padding: '4px 8px',
            borderRadius: '6px',
            background: 'var(--surface2)',
            border: '1px solid var(--border)',
          }}
        >
          Current Park Layers
        </div>
      </div>

      {/* Map fills remaining viewport cleanly above mobile quick bar */}
      <div style={{ flex: 1, minHeight: 0, overflow: 'hidden', display: 'flex' }}>
        <MapLoader />
      </div>
    </div>
  )
}
