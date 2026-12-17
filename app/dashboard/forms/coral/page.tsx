'use client'
import { useState, useEffect } from 'react'
import { createClient } from '@/lib/supabase/client'
import { FormShell, FieldGroup, Field, inputStyle, selectStyle } from '@/components/forms/FormShell'
import { GPSCapture } from '@/components/forms/GPSCapture'
import PhotoCapture from '@/components/forms/PhotoCapture'
import { audit } from '@/lib/audit/log-action'
import { useDevice } from '@/lib/device'
import {
  BENTHIC_CATEGORIES,
  EMPTY_BENTHIC_COVER,
  sumBenthicCover,
  type BenthicCategoryKey,
  type BenthicCoverValues,
} from '@/lib/ecological/surveys'

export default function BenthicSurveyForm() {
  const { isPhone } = useDevice()
  const [stations, setStations] = useState<{ id: string; station_code: string; name: string }[]>([])
  const [photoUrls, setPhotoUrls] = useState<string[]>([])
  const [form, setForm] = useState({
    station_id: '',
    survey_date: new Date().toISOString().split('T')[0],
    depth_m: '',
    bleaching_count: '0',
    bleaching_pct: '',
    water_temp_c: '',
    visibility_m: '',
    notes: '',
    gps_lat: '',
    gps_lng: '',
  })
  const [benthic, setBenthic] = useState<BenthicCoverValues>({ ...EMPTY_BENTHIC_COVER })
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [loading, setLoading] = useState(false)
  const [success, setSuccess] = useState(false)
  const [submitError, setSubmitError] = useState<string | null>(null)

  useEffect(() => {
    const sb = createClient()
    sb.from('monitoring_stations')
      .select('id, station_code, name')
      .in('station_type', ['coral', 'multi'])
      .eq('is_active', true)
      .order('station_code')
      .then(({ data }) => setStations(data ?? []))
  }, [])

  const benthicSum = sumBenthicCover(benthic)
  const remainingSubstrate = Math.max(0, Math.round((100 - benthicSum) * 10) / 10)
  const exceedsLimit = benthicSum > 100

  const set = (k: string, v: string) => setForm((p) => ({ ...p, [k]: v }))

  function updateCategory(key: BenthicCategoryKey, raw: string) {
    const parsed = raw === '' ? 0 : Number(raw)
    if (!Number.isFinite(parsed)) return
    const clamped = Math.max(0, Math.min(100, Math.round(parsed * 10) / 10))
    setBenthic((prev) => ({ ...prev, [key]: clamped }))
  }

  function validate() {
    const e: Record<string, string> = {}
    if (!form.station_id) e.station_id = 'Monitoring station is required'
    if (!form.depth_m || parseFloat(form.depth_m) <= 0) e.depth_m = 'Depth must be a positive number'
    if (exceedsLimit) {
      e.benthic = `Combined benthic categories cannot exceed 100% (currently ${benthicSum.toFixed(1)}%)`
    }
    if (benthicSum <= 0) {
      e.benthic = 'Enter at least one benthic category percentage greater than 0%'
    }
    if (!form.gps_lat || !form.gps_lng) e.gps = 'GPS coordinates are required — tap Pick on Map'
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
      setSubmitError('You must be logged in.')
      setLoading(false)
      return
    }

    const surveyedAt = form.survey_date
      ? new Date(`${form.survey_date}T12:00:00Z`).toISOString()
      : new Date().toISOString()

    // Underlying `coral_surveys` table preserved for backwards compatibility
    const { data: inserted, error } = await sb
      .from('coral_surveys')
      .insert({
        station_id: form.station_id,
        depth_m: parseFloat(form.depth_m),
        live_coral_pct: benthic.coral_cover,
        bleaching_count: parseInt(form.bleaching_count, 10) || 0,
        bleaching_pct: form.bleaching_pct ? parseFloat(form.bleaching_pct) : null,
        benthic_cover: benthic,
        water_temp_c: form.water_temp_c ? parseFloat(form.water_temp_c) : null,
        visibility_m: form.visibility_m ? parseFloat(form.visibility_m) : null,
        gps_lat: parseFloat(form.gps_lat),
        gps_lng: parseFloat(form.gps_lng),
        photo_urls: photoUrls.length > 0 ? photoUrls : null,
        notes: form.notes || null,
        surveyor_id: user.id,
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

    setSuccess(true)
    setLoading(false)
    await audit.formSubmit('coral_surveys', inserted?.id ?? '', 'Benthic Survey')
    setForm({
      station_id: '',
      survey_date: new Date().toISOString().split('T')[0],
      depth_m: '',
      bleaching_count: '0',
      bleaching_pct: '',
      water_temp_c: '',
      visibility_m: '',
      notes: '',
      gps_lat: '',
      gps_lng: '',
    })
    setBenthic({ ...EMPTY_BENTHIC_COVER })
    setPhotoUrls([])
  }

  return (
    <FormShell
      title="Benthic Survey"
      subtitle="3-year periodic reef survey cycle · Record Coral cover, Crustose coralline algae (CCA), Turf algae, Macroalgae, Cyanobacteria, and bleaching observations"
      frId="FR-FORM-01"
      onSubmit={onSubmit}
      loading={loading}
      success={success}
      error={submitError}
      submitLabel="Submit Benthic Survey"
    >
      <div
        style={{
          marginBottom: '20px',
          padding: '10px 14px',
          borderRadius: '8px',
          border: '1px solid var(--border)',
          background: 'var(--surface2)',
          fontSize: '0.75rem',
          color: 'var(--text-muted)',
          lineHeight: 1.5,
        }}
      >
        <strong style={{ color: 'var(--text)' }}>Survey Cadence:</strong> Benthic surveys are collected on a{' '}
        <strong style={{ color: 'var(--teal)' }}>3-year periodic cycle</strong>. Dashboards display the latest available survey dataset per station rather than a real-time feed.
      </div>

      <FieldGroup title="Station, Date & Location">
        <div className="form-grid-2">
          <Field label="Monitoring Station" required error={errors.station_id}>
            <select
              value={form.station_id}
              onChange={(e) => set('station_id', e.target.value)}
              style={selectStyle}
            >
              <option value="">Select station…</option>
              {stations.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.station_code} — {s.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Survey Date" hint="Dates the periodic dataset snapshot">
            <input
              type="date"
              value={form.survey_date}
              onChange={(e) => set('survey_date', e.target.value)}
              style={inputStyle}
            />
          </Field>
        </div>

        <Field label="GPS Coordinates" required error={errors.gps}>
          <GPSCapture
            lat={form.gps_lat}
            lng={form.gps_lng}
            onCapture={(lat, lng) =>
              setForm((p) => ({ ...p, gps_lat: lat.toFixed(6), gps_lng: lng.toFixed(6) }))
            }
            required
          />
        </Field>
      </FieldGroup>

      <FieldGroup title="Survey Parameters">
        <div className="form-grid-3">
          <Field label="Depth (m)" required error={errors.depth_m}>
            <input
              type="number"
              step="0.1"
              min="0.1"
              value={form.depth_m}
              onChange={(e) => set('depth_m', e.target.value)}
              style={inputStyle}
              placeholder="e.g. 5.5"
            />
          </Field>
          <Field label="Water Temperature (°C)">
            <input
              type="number"
              step="0.1"
              value={form.water_temp_c}
              onChange={(e) => set('water_temp_c', e.target.value)}
              style={inputStyle}
              placeholder="e.g. 27.3"
            />
          </Field>
          <Field label="Visibility (m)">
            <input
              type="number"
              step="0.5"
              value={form.visibility_m}
              onChange={(e) => set('visibility_m', e.target.value)}
              style={inputStyle}
              placeholder="e.g. 15"
            />
          </Field>
        </div>
      </FieldGroup>

      <FieldGroup title="Benthic Composition (5 Required Categories · Total ≤ 100%)">
        <div
          style={{
            background: 'var(--surface)',
            border: `1px solid ${errors.benthic || exceedsLimit ? 'rgba(239,68,68,0.55)' : 'var(--border)'}`,
            borderRadius: '8px',
            padding: isPhone ? '12px' : '16px',
            marginBottom: '6px',
          }}
        >
          {/* Live stacked composition preview bar */}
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
            {BENTHIC_CATEGORIES.map((cat) => (
              <div
                key={cat.key}
                style={{
                  width: `${Math.min(100, benthic[cat.key])}%`,
                  background: cat.color,
                  transition: 'width 150ms ease',
                }}
                title={`${cat.label}: ${benthic[cat.key]}%`}
              />
            ))}
          </div>

          {BENTHIC_CATEGORIES.map((cat) => (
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
                <div style={{ fontSize: '0.67rem', color: 'var(--text-muted)', marginTop: '2px' }}>
                  {cat.description}
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flex: 1 }}>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={0.5}
                  value={benthic[cat.key]}
                  onChange={(e) => updateCategory(cat.key, e.target.value)}
                  style={{ flex: 1, accentColor: cat.color, minWidth: 0 }}
                />
                <div style={{ display: 'flex', alignItems: 'center', gap: '4px', width: '78px', flexShrink: 0 }}>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    step="0.1"
                    value={benthic[cat.key]}
                    onChange={(e) => updateCategory(cat.key, e.target.value)}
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
                  Exceeds 100% limit — reduce categories by {(benthicSum - 100).toFixed(1)}%
                </span>
              ) : (
                <>
                  Unclassified substrate (sand, rubble, bare rock):{' '}
                  <strong className="tabular-nums" style={{ color: 'var(--text)' }}>
                    {remainingSubstrate.toFixed(1)}%
                  </strong>
                </>
              )}
            </div>
            <div style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--text-muted)' }}>
              Recorded Total:{' '}
              <span
                className="tabular-nums"
                style={{
                  fontSize: '0.92rem',
                  fontWeight: 800,
                  color: exceedsLimit ? '#ef4444' : benthicSum > 0 ? 'var(--teal)' : 'var(--text-muted)',
                }}
              >
                {benthicSum.toFixed(1)}%
              </span>{' '}
              / 100%
            </div>
          </div>
        </div>
        {errors.benthic && (
          <div style={{ fontSize: '0.7rem', color: '#fca5a5', marginTop: '4px' }}>{errors.benthic}</div>
        )}
      </FieldGroup>

      <FieldGroup title="Bleaching Observations">
        <div className="form-grid-2">
          <Field label="Bleaching Count" hint="Number of bleached colonies">
            <input
              type="number"
              min="0"
              value={form.bleaching_count}
              onChange={(e) => set('bleaching_count', e.target.value)}
              style={inputStyle}
            />
          </Field>
          <Field label="Bleaching (%)" hint="% of coral affected">
            <input
              type="number"
              step="0.1"
              min="0"
              max="100"
              value={form.bleaching_pct}
              onChange={(e) => set('bleaching_pct', e.target.value)}
              style={inputStyle}
              placeholder="0–100"
            />
          </Field>
        </div>
      </FieldGroup>

      <FieldGroup title="Photos">
        <PhotoCapture value={photoUrls} onChange={setPhotoUrls} maxPhotos={8} />
      </FieldGroup>

      <FieldGroup title="Notes">
        <Field label="Observation Notes">
          <textarea
            value={form.notes}
            onChange={(e) => set('notes', e.target.value)}
            rows={3}
            style={{ ...inputStyle, resize: 'vertical' }}
            placeholder="Additional benthic observations, transect conditions, substrate notes…"
          />
        </Field>
      </FieldGroup>
    </FormShell>
  )
}
