'use client'
import { useState, useEffect } from 'react'
import { createClient } from '@/lib/supabase/client'
import { FormShell, FieldGroup, Field, inputStyle, selectStyle } from '@/components/forms/FormShell'
import { GPSCapture } from '@/components/forms/GPSCapture'
import { audit } from '@/lib/audit/log-action'
import { useDevice } from '@/lib/device'
import {
  SEAGRASS_COVER_CATEGORIES,
  sumSeagrassCover,
  type SeagrassCoverKey,
} from '@/lib/ecological/surveys'

export default function SeagrassSurveyForm() {
  const { isPhone } = useDevice()
  const [stations, setStations] = useState<{ id: string; station_code: string; name: string }[]>([])
  const [stationId, setStationId] = useState('')
  const [surveyDate, setSurveyDate] = useState(new Date().toISOString().split('T')[0])
  const [cover, setCover] = useState<Record<SeagrassCoverKey, number>>({
    turtle_grass_pct: 0,
    manatee_grass_pct: 0,
    broadleaf_pct: 0,
    halimeda_pct: 0,
  })
  const [urchinsCount, setUrchinsCount] = useState('0')
  const [depthM, setDepthM] = useState('')
  const [transectLenM, setTransectLenM] = useState('25')
  const [gpsLat, setGpsLat] = useState('')
  const [gpsLng, setGpsLng] = useState('')
  const [notes, setNotes] = useState('')
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [loading, setLoading] = useState(false)
  const [success, setSuccess] = useState(false)
  const [submitError, setSubmitError] = useState<string | null>(null)

  useEffect(() => {
    createClient()
      .from('monitoring_stations')
      .select('id, station_code, name')
      .eq('is_active', true)
      .order('station_code')
      .then(({ data }) => setStations(data ?? []))
  }, [])

  const coverSum = sumSeagrassCover(cover)
  const openSubstrate = Math.max(0, Math.round((100 - coverSum) * 10) / 10)
  const exceedsLimit = coverSum > 100

  function updateCover(key: SeagrassCoverKey, raw: string) {
    const parsed = raw === '' ? 0 : Number(raw)
    if (!Number.isFinite(parsed)) return
    const clamped = Math.max(0, Math.min(100, Math.round(parsed * 10) / 10))
    setCover((prev) => ({ ...prev, [key]: clamped }))
  }

  function validate() {
    const e: Record<string, string> = {}
    if (!stationId) e.station_id = 'Monitoring station is required'
    if (!gpsLat || !gpsLng) e.gps = 'GPS coordinates are required'
    if (exceedsLimit) {
      e.cover = `Combined seagrass & Halimeda cover (${coverSum.toFixed(1)}%) cannot exceed 100%`
    }
    const urch = Number(urchinsCount)
    if (urchinsCount === '' || !Number.isFinite(urch) || urch < 0 || !Number.isInteger(urch)) {
      e.urchins = 'Urchins count must be a non-negative whole number'
    }
    setErrors(e)
    return Object.keys(e).length === 0
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!validate()) return
    setLoading(true)
    setSubmitError(null)
    setSuccess(false)

    try {
      const surveyedAt = surveyDate
        ? new Date(`${surveyDate}T12:00:00Z`).toISOString()
        : new Date().toISOString()

      const res = await fetch('/api/ecological/seagrass', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          station_id: stationId,
          turtle_grass_pct: cover.turtle_grass_pct,
          manatee_grass_pct: cover.manatee_grass_pct,
          broadleaf_pct: cover.broadleaf_pct,
          halimeda_pct: cover.halimeda_pct,
          urchins_count: parseInt(urchinsCount, 10) || 0,
          depth_m: depthM ? parseFloat(depthM) : null,
          transect_len_m: transectLenM ? parseFloat(transectLenM) : null,
          gps_lat: parseFloat(gpsLat),
          gps_lng: parseFloat(gpsLng),
          notes: notes.trim() || null,
          surveyed_at: surveyedAt,
        }),
      })

      const json = (await res.json().catch(() => ({}))) as {
        survey?: { id: string }
        error?: string
      }

      if (!res.ok || json.error) {
        setSubmitError(json.error || 'Failed to save Seagrass Survey.')
        setLoading(false)
        return
      }

      await audit.formSubmit('seagrass_surveys', json.survey?.id ?? '', 'Seagrass Survey')
      setSuccess(true)
      setLoading(false)
      setStationId('')
      setSurveyDate(new Date().toISOString().split('T')[0])
      setCover({
        turtle_grass_pct: 0,
        manatee_grass_pct: 0,
        broadleaf_pct: 0,
        halimeda_pct: 0,
      })
      setUrchinsCount('0')
      setDepthM('')
      setTransectLenM('25')
      setGpsLat('')
      setGpsLng('')
      setNotes('')
    } catch {
      setSubmitError('Network error while saving Seagrass Survey.')
      setLoading(false)
    }
  }

  return (
    <FormShell
      title="Seagrass Survey"
      subtitle="Periodic seagrass meadow monitoring · Record Turtle grass, Manatee grass, Broadleaf, Halimeda (% cover), and Urchins (count/transect)"
      frId="FR-FORM-09"
      onSubmit={onSubmit}
      loading={loading}
      success={success}
      error={submitError}
      submitLabel="Submit Seagrass Survey"
    >
      <FieldGroup title="Station, Date & Location">
        <div className="form-grid-2">
          <Field label="Monitoring Station" required error={errors.station_id}>
            <select value={stationId} onChange={(e) => setStationId(e.target.value)} style={selectStyle}>
              <option value="">Select station…</option>
              {stations.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.station_code} — {s.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Survey Date" hint="Periodic snapshot timestamp">
            <input
              type="date"
              value={surveyDate}
              onChange={(e) => setSurveyDate(e.target.value)}
              style={inputStyle}
            />
          </Field>
        </div>

        <Field label="GPS Coordinates" required error={errors.gps}>
          <GPSCapture
            lat={gpsLat}
            lng={gpsLng}
            onCapture={(lat, lng) => {
              setGpsLat(lat.toFixed(6))
              setGpsLng(lng.toFixed(6))
            }}
            required
          />
        </Field>
      </FieldGroup>

      <FieldGroup title="Transect Parameters">
        <div className="form-grid-2">
          <Field label="Transect Length (m)">
            <input
              type="number"
              step="0.5"
              min="1"
              value={transectLenM}
              onChange={(e) => setTransectLenM(e.target.value)}
              style={inputStyle}
              placeholder="e.g. 25"
            />
          </Field>
          <Field label="Depth (m)">
            <input
              type="number"
              step="0.1"
              min="0"
              value={depthM}
              onChange={(e) => setDepthM(e.target.value)}
              style={inputStyle}
              placeholder="e.g. 2.5"
            />
          </Field>
        </div>
      </FieldGroup>

      <FieldGroup title="Seagrass & Algal Bed Cover (% Cover · Total ≤ 100%)">
        <div
          style={{
            background: 'var(--surface)',
            border: `1px solid ${errors.cover || exceedsLimit ? 'rgba(239,68,68,0.55)' : 'var(--border)'}`,
            borderRadius: '8px',
            padding: isPhone ? '12px' : '16px',
            marginBottom: '6px',
          }}
        >
          {/* Stacked cover preview bar */}
          <div
            style={{
              height: '10px',
              borderRadius: '5px',
              background: 'var(--surface2)',
              overflow: 'hidden',
              display: 'flex',
              marginBottom: '14px',
            }}
          >
            {SEAGRASS_COVER_CATEGORIES.map((cat) => (
              <div
                key={cat.key}
                style={{
                  width: `${Math.min(100, cover[cat.key])}%`,
                  background: cat.color,
                  transition: 'width 150ms ease',
                }}
                title={`${cat.label}: ${cover[cat.key]}%`}
              />
            ))}
          </div>

          {SEAGRASS_COVER_CATEGORIES.map((cat) => (
            <div
              key={cat.key}
              style={{
                display: 'flex',
                flexDirection: isPhone ? 'column' : 'row',
                alignItems: isPhone ? 'stretch' : 'center',
                gap: isPhone ? '6px' : '12px',
                marginBottom: '12px',
                paddingBottom: '10px',
                borderBottom: '1px solid var(--border)',
              }}
            >
              <div style={{ width: isPhone ? '100%' : '215px', flexShrink: 0 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '7px' }}>
                  <span
                    style={{
                      width: '9px',
                      height: '9px',
                      borderRadius: '2px',
                      background: cat.color,
                      flexShrink: 0,
                    }}
                  />
                  <span style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--text)' }}>
                    {cat.label}
                  </span>
                </div>
                <div style={{ fontSize: '0.67rem', color: 'var(--text-muted)', fontStyle: 'italic', marginTop: '2px' }}>
                  {cat.scientificName}
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flex: 1 }}>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={0.5}
                  value={cover[cat.key]}
                  onChange={(e) => updateCover(cat.key, e.target.value)}
                  style={{ flex: 1, accentColor: cat.color, minWidth: 0 }}
                />
                <div style={{ display: 'flex', alignItems: 'center', gap: '4px', width: '78px', flexShrink: 0 }}>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    step="0.1"
                    value={cover[cat.key]}
                    onChange={(e) => updateCover(cat.key, e.target.value)}
                    className="tabular-nums"
                    style={{
                      ...inputStyle,
                      padding: '5px 7px',
                      fontSize: '0.8rem',
                      textAlign: 'right',
                      fontWeight: 700,
                    }}
                  />
                  <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)', fontWeight: 600 }}>%</span>
                </div>
              </div>
            </div>
          ))}

          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: '8px',
              paddingTop: '4px',
            }}
          >
            <div style={{ fontSize: '0.73rem', color: 'var(--text-muted)' }}>
              {exceedsLimit ? (
                <span style={{ color: '#ef4444', fontWeight: 600 }}>
                  Exceeds 100% limit — reduce cover by {(coverSum - 100).toFixed(1)}%
                </span>
              ) : (
                <>
                  Open sand / bare sediment:{' '}
                  <strong className="tabular-nums" style={{ color: 'var(--text)' }}>
                    {openSubstrate.toFixed(1)}%
                  </strong>
                </>
              )}
            </div>
            <div style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--text-muted)' }}>
              Total Cover:{' '}
              <span
                className="tabular-nums"
                style={{
                  fontSize: '0.92rem',
                  fontWeight: 800,
                  color: exceedsLimit ? '#ef4444' : '#15803d',
                }}
              >
                {coverSum.toFixed(1)}%
              </span>{' '}
              / 100%
            </div>
          </div>
        </div>
        {errors.cover && (
          <div style={{ fontSize: '0.7rem', color: '#fca5a5', marginTop: '4px' }}>{errors.cover}</div>
        )}
      </FieldGroup>

      <FieldGroup title="Seagrass Grazer Count">
        <div
          style={{
            background: 'var(--surface)',
            border: `1px solid ${errors.urchins ? 'rgba(239,68,68,0.55)' : 'var(--border)'}`,
            borderRadius: '8px',
            padding: '14px 16px',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: '8px', flexWrap: 'wrap', marginBottom: '6px' }}>
            <label
              htmlFor="seagrass-urchins-input"
              style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--text)' }}
            >
              Urchins <span style={{ color: '#ef4444' }}>*</span>
            </label>
            <span style={{ fontSize: '0.72rem', fontFamily: 'monospace', color: '#7c3aed', fontWeight: 700 }}>
              Unit: count/transect
            </span>
          </div>
          <p style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginBottom: '10px' }}>
            Total sea urchins observed along the seagrass transect (e.g., Tripneustes ventricosus, Lytechinus, Diadema)
          </p>
          <input
            id="seagrass-urchins-input"
            type="number"
            step="1"
            min="0"
            value={urchinsCount}
            onChange={(e) => setUrchinsCount(e.target.value)}
            className="tabular-nums"
            style={{ ...inputStyle, maxWidth: '200px', fontWeight: 700 }}
            placeholder="0"
          />
          {errors.urchins && (
            <div style={{ fontSize: '0.7rem', color: '#fca5a5', marginTop: '6px' }}>{errors.urchins}</div>
          )}
        </div>
      </FieldGroup>

      <FieldGroup title="Notes">
        <Field label="Observation Notes">
          <textarea
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            rows={2}
            style={{ ...inputStyle, resize: 'vertical' }}
            placeholder="Anchor scarring, epiphytic algae, juvenile fish, or sediment observations…"
          />
        </Field>
      </FieldGroup>
    </FormShell>
  )
}
