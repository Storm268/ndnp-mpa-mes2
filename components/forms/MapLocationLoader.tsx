'use client'
import dynamic from 'next/dynamic'
import { useState } from 'react'
import { MapPin } from 'lucide-react'

// Leaflet requires no SSR
const MapLocationPicker = dynamic(() => import('./MapLocationPicker'), { ssr: false })

interface Props {
  value: { lat: number | null; lng: number | null }
  onChange: (coords: { lat: number; lng: number }) => void
  label?: string
}

export default function MapLocationLoader({ value, onChange, label = 'Location' }: Props) {
  const [open, setOpen] = useState(false)

  const hasLocation = value.lat != null && value.lng != null

  return (
    <>
      {/* Trigger button */}
      <div>
        <label style={{ display:'block', fontSize:'0.72rem', fontWeight:'600', color:'var(--text-muted)', textTransform:'uppercase', letterSpacing:'0.05em', marginBottom:'6px' }}>
          {label}
        </label>
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="w-full min-h-[48px] px-3.5 py-2.5 flex items-center gap-2.5 rounded-lg cursor-pointer text-left"
          style={{
            background: hasLocation ? 'rgba(13,148,136,0.08)' : 'var(--surface)',
            border: `1px solid ${hasLocation ? 'rgba(13,148,136,0.4)' : 'var(--border)'}`,
            fontFamily:'inherit',
          }}
        >
          {/* GPS icon */}
          <div style={{ width:'34px', height:'34px', borderRadius:'8px', background: hasLocation ? 'rgba(13,148,136,0.14)' : 'var(--surface2)', display:'flex', alignItems:'center', justifyContent:'center', flexShrink:0 }}>
            <MapPin size={18} color={hasLocation ? 'var(--teal)' : 'var(--text-muted)'} />
          </div>
          <div style={{ flex:1, minWidth:0 }}>
            {hasLocation ? (
              <>
                <div style={{ fontSize:'13px', fontWeight:'700', color:'var(--teal)', marginBottom:'1px' }}>Location selected</div>
                <div className="tabular-nums" style={{ fontSize:'11px', color:'var(--text-muted)', fontFamily:'monospace' }}>
                  {value.lat!.toFixed(5)}°N, {Math.abs(value.lng!).toFixed(5)}°W
                </div>
              </>
            ) : (
              <>
                <div style={{ fontSize:'13px', fontWeight:'600', color:'var(--text)' }}>Tap to pick location on map</div>
                <div style={{ fontSize:'11px', color:'var(--text-muted)' }}>Uses your device GPS or manual tap</div>
              </>
            )}
          </div>
          {hasLocation && (
            <div style={{ fontSize:'11px', color:'var(--teal)', fontWeight:'600', flexShrink:0 }}>Change</div>
          )}
        </button>
      </div>

      {/* Full-screen map picker */}
      {open && (
        <MapLocationPicker
          value={value}
          onChange={coords => { onChange(coords); setOpen(false) }}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  )
}

