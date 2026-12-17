'use client'
import { useState, useEffect } from 'react'
import { createClient } from '@/lib/supabase/client'
import { FormShell, FieldGroup, Field, inputStyle, selectStyle } from '@/components/forms/FormShell'
import { GPSCapture } from '@/components/forms/GPSCapture'
import { audit } from '@/lib/audit/log-action'
import { buildFishSpeciesEntries, FISH_SURVEY_METRICS } from '@/lib/ecological/surveys'

export default function FishSurveyForm() {
  const [stations, setStations] = useState<{ id: string; station_code: string; name: string }[]>([])
  const [stationId, setStationId] = useState('')
  const [surveyDate, setSurveyDate] = useState(new Date().toISOString().split('T')[0])
  const [parrotfishBiomass, setParrotfishBiomass] = useState('')
  const [snappers, setSnappers] = useState('0')
  const [groupers, setGroupers] = useState('0')
  const [doctorfish, setDoctorfish] = useState('0')
  const [urchins, setUrchins] = useState('0')
  const [gpsLat, setGpsLat] = useState('')
  const [gpsLng, setGpsLng] = useState('')
  const [transectLen, setTransectLen] = useState('25')
  const [transectW, setTransectW] = useState('4')
  const [depth, setDepth] = useState('')
  const [notes, setNotes] = useState('')
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [loading, setLoading] = useState(false)
  const [success, setSuccess] = useState(false)
  const [submitError, setSubmitError] = useState<string | null>(null)

  useEffect(() => {
    createClient()
      .from('monitoring_stations')
      .select('id, station_code, name')
      .in('station_type', ['fish', 'coral', 'multi'])
      .eq('is_active', true)
      .order('station_code')
      .then(({ data }) => setStations(data ?? []))
  }, [])

  function validate() {
    const e: Record<string, string> = {}
    if (!stationId) e.station_id = 'Monitoring station is required'
    if (!gpsLat || !gpsLng) e.gps = 'GPS coordinates are required'

    const pf = Number(parrotfishBiomass)
    if (parrotfishBiomass === '' || !Number.isFinite(pf) || pf < 0) {
      e.parrotfish_biomass = 'Enter a non-negative biomass value in g/100m²'
    }

    const countChecks: Array<[string, string, string]> = [
      ['snappers', snappers, 'Snappers'],
      ['groupers', groupers, 'Groupers'],
      ['doctorfish', doctorfish, 'Doctorfish'],
      ['urchins', urchins, 'Urchins'],
    ]
    for (const [key, raw, label] of countChecks) {
      const n = Number(raw)
      if (raw === '' || !Number.isFinite(n) || n < 0 || !Number.isInteger(n)) {
        e[key] = `${label} must be a whole number (0 or greater)`
      }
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

    const sb = createClient()
    const {
      data: { user },
    } = await sb.auth.getUser()
    if (!user) {
      setSubmitError('You must be logged in to submit a Fish Survey.')
      setLoading(false)
      return
    }

    const species_entries = buildFishSpeciesEntries({
      parrotfish_biomass: parseFloat(parrotfishBiomass) || 0,
      snappers: parseInt(snappers, 10) || 0,
      groupers: parseInt(groupers, 10) || 0,
      doctorfish: parseInt(doctorfish, 10) || 0,
      urchins: parseInt(urchins, 10) || 0,
    })

    const surveyedAt = surveyDate
      ? new Date(`${surveyDate}T12:00:00Z`).toISOString()
      : new Date().toISOString()

    const { data: inserted, error } = await sb
      .from('fish_surveys')
      .insert({
        station_id: stationId,
        surveyor_id: user.id,
        species_entries,
        transect_len_m: transectLen ? parseFloat(transectLen) : null,
        transect_width_m: transectW ? parseFloat(transectW) : null,
        depth_m: depth ? parseFloat(depth) : null,
        gps_lat: parseFloat(gpsLat),
        gps_lng: parseFloat(gpsLng),
        notes: notes.trim() || null,
        is_offline_sync: false,
        surveyed_at: surveyedAt,
      })
      .select('id')
      .single()

    if (error) {
      setSubmitError(error.message)
      setLoading(false)
      return
    }

    await audit.formSubmit('fish_surveys', inserted?.id ?? '', 'Fish Survey')
    setSuccess(true)
    setLoading(false)
    setStationId('')
    setSurveyDate(new Date().toISOString().split('T')[0])
    setParrotfishBiomass('')
    setSnappers('0')
    setGroupers('0')
    setDoctorfish('0')
    setUrchins('0')
    setGpsLat('')
    setGpsLng('')
    setTransectLen('25')
    setTransectW('4')
    setDepth('')
    setNotes('')
  }

  const countInputs = [
    { key: 'snappers', value: snappers, setter: setSnappers, meta: FISH_SURVEY_METRICS[1] },
    { key: 'groupers', value: groupers, setter: setGroupers, meta: FISH_SURVEY_METRICS[2] },
    { key: 'doctorfish', value: doctorfish, setter: setDoctorfish, meta: FISH_SURVEY_METRICS[3] },
    { key: 'urchins', value: urchins, setter: setUrchins, meta: FISH_SURVEY_METRICS[4] },
  ]

  const totalCount =
    (parseInt(snappers, 10) || 0) +
    (parseInt(groupers, 10) || 0) +
    (parseInt(doctorfish, 10) || 0) +
    (parseInt(urchins, 10) || 0)

  return (
    <FormShell
      title="Fish Survey"
      subtitle="Periodic belt-transect reef monitoring · Record Parrotfish biomass (g/100m²) and organism counts per transect for Snappers, Groupers, Doctorfish, and Urchins"
      frId="FR-FORM-02"
      onSubmit={onSubmit}
      loading={loading}
      success={success}
      error={submitError}
      submitLabel="Submit Fish Survey"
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
        <div className="form-grid-3">
          <Field label="Transect Length (m)">
            <input
              type="number"
              step="0.5"
              min="1"
              value={transectLen}
              onChange={(e) => setTransectLen(e.target.value)}
              style={inputStyle}
              placeholder="e.g. 25"
            />
          </Field>
          <Field label="Transect Width (m)">
            <input
              type="number"
              step="0.5"
              min="0.5"
              value={transectW}
              onChange={(e) => setTransectW(e.target.value)}
              style={inputStyle}
              placeholder="e.g. 4"
            />
          </Field>
          <Field label="Depth (m)">
            <input
              type="number"
              step="0.5"
              min="0"
              value={depth}
              onChange={(e) => setDepth(e.target.value)}
              style={inputStyle}
              placeholder="e.g. 8"
            />
          </Field>
        </div>
      </FieldGroup>

      <FieldGroup title="Herbivore Biomass Metric">
        <div
          style={{
            background: 'var(--surface)',
            border: `1px solid ${errors.parrotfish_biomass ? 'rgba(239,68,68,0.55)' : 'var(--border)'}`,
            borderRadius: '8px',
            padding: '14px 16px',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: '8px', flexWrap: 'wrap', marginBottom: '6px' }}>
            <label
              htmlFor="parrotfish-biomass-input"
              style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--text)' }}
            >
              {FISH_SURVEY_METRICS[0].label} <span style={{ color: '#ef4444' }}>*</span>
            </label>
            <span style={{ fontSize: '0.72rem', fontFamily: 'monospace', color: 'var(--teal)', fontWeight: 700 }}>
              Unit: g/100m²
            </span>
          </div>
          <p style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginBottom: '10px' }}>
            {FISH_SURVEY_METRICS[0].description}
          </p>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <input
              id="parrotfish-biomass-input"
              type="number"
              step="0.1"
              min="0"
              value={parrotfishBiomass}
              onChange={(e) => setParrotfishBiomass(e.target.value)}
              className="tabular-nums"
              style={{ ...inputStyle, maxWidth: '220px', fontWeight: 700 }}
              placeholder="e.g. 1420.5"
            />
            <span style={{ fontSize: '0.8rem', fontFamily: 'monospace', color: 'var(--text-muted)' }}>
              g/100m²
            </span>
          </div>
          {errors.parrotfish_biomass && (
            <div style={{ fontSize: '0.7rem', color: '#fca5a5', marginTop: '6px' }}>
              {errors.parrotfish_biomass}
            </div>
          )}
        </div>
      </FieldGroup>

      <FieldGroup title="Indicator Organism Counts (Individuals per Transect)">
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
            gap: '12px',
          }}
        >
          {countInputs.map(({ key, value, setter, meta }) => (
            <div
              key={key}
              style={{
                background: 'var(--surface)',
                border: `1px solid ${errors[key] ? 'rgba(239,68,68,0.55)' : 'var(--border)'}`,
                borderRadius: '8px',
                padding: '12px 14px',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '4px' }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '0.82rem', fontWeight: 700, color: 'var(--text)' }}>
                  <span style={{ width: '8px', height: '8px', borderRadius: '2px', background: meta.color }} />
                  {meta.label}
                </span>
                <span style={{ fontSize: '0.68rem', fontFamily: 'monospace', color: 'var(--text-muted)' }}>
                  count/transect
                </span>
              </div>
              <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)', marginBottom: '8px', lineHeight: 1.4 }}>
                {meta.description}
              </div>
              <input
                type="number"
                step="1"
                min="0"
                value={value}
                onChange={(e) => setter(e.target.value)}
                className="tabular-nums"
                style={{ ...inputStyle, fontWeight: 700 }}
                placeholder="0"
              />
              {errors[key] && (
                <div style={{ fontSize: '0.68rem', color: '#fca5a5', marginTop: '4px' }}>{errors[key]}</div>
              )}
            </div>
          ))}
        </div>

        <div
          style={{
            marginTop: '10px',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '8px',
            fontSize: '0.75rem',
            color: 'var(--text-muted)',
          }}
        >
          <span>
            Parrotfish Biomass:{' '}
            <strong className="tabular-nums" style={{ color: 'var(--teal)' }}>
              {parrotfishBiomass ? `${Number(parrotfishBiomass).toFixed(1)} g/100m²` : '—'}
            </strong>
          </span>
          <span>
            Total Indicator Count:{' '}
            <strong className="tabular-nums" style={{ color: 'var(--text)' }}>
              {totalCount} individuals
            </strong>
          </span>
        </div>
      </FieldGroup>

      <FieldGroup title="Notes">
        <Field label="Observation Notes">
          <textarea
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            rows={2}
            style={{ ...inputStyle, resize: 'vertical' }}
            placeholder="Additional reef fish observations, juvenile presence, visibility, or habitat notes…"
          />
        </Field>
      </FieldGroup>
    </FormShell>
  )
}
