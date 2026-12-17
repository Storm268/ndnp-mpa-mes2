'use client'
import { useState } from 'react'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/client'
import { FormShell, FieldGroup, Field, inputStyle, selectStyle } from '@/components/forms/FormShell'
import { GPSCapture } from '@/components/forms/GPSCapture'
import PhotoCapture from '@/components/forms/PhotoCapture'
import { audit } from '@/lib/audit/log-action'
import { ArrowLeft, FishOff, ShieldAlert, UserCheck } from 'lucide-react'

const VIOLATION_SUBTYPES = [
  { value: 'no_take_poaching', label: 'No-Take / Marine Reserve Poaching' },
  { value: 'unlicensed_nets', label: 'Unlicensed Nets / Seine / Gillnets' },
  { value: 'illegal_spearfishing', label: 'Illegal Spearfishing in Protected Zone' },
  { value: 'unmarked_traps', label: 'Unmarked / Illegal Fish Traps or Pots' },
  { value: 'undersized_catch', label: 'Undersized / Protected Species / Closed-Season Catch' },
  { value: 'commercial_incursion', label: 'Unauthorized Commercial Vessel Incursion' },
]

const SEV_LABELS = ['Minor', 'Low', 'Moderate', 'High', 'Critical']
const SEV_COLORS = ['#22c55e', '#84cc16', '#f59e0b', '#f97316', '#ef4444']

export default function IllegalFishingIncidentForm() {
  const [violationSubtype, setViolationSubtype] = useState('')
  const [vesselInfo, setVesselInfo] = useState('')
  const [gearObserved, setGearObserved] = useState('')
  const [personsCount, setPersonsCount] = useState('')
  const [severity, setSeverity] = useState(4)
  const [gpsLat, setGpsLat] = useState('')
  const [gpsLng, setGpsLng] = useState('')
  const [photoUrls, setPhotoUrls] = useState<string[]>([])
  const [description, setDescription] = useState('')
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [loading, setLoading] = useState(false)
  const [success, setSuccess] = useState(false)
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [routedTo, setRoutedTo] = useState<{ officer_name: string; officer_role: string } | null>(null)

  function validate() {
    const e: Record<string, string> = {}
    if (!violationSubtype) e.violationSubtype = 'Select the type of illegal fishing violation'
    if (severity === 0) e.severity = 'Severity level is required'
    if (!gpsLat || !gpsLng) e.gps = 'GPS coordinates are required'
    if (!description.trim()) e.description = 'Enforcement narrative is required'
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
      const sb = createClient()
      const {
        data: { session },
      } = await sb.auth.getSession()

      const subtypeLabel =
        VIOLATION_SUBTYPES.find((v) => v.value === violationSubtype)?.label ?? 'Illegal Fishing'

      const metadataParts = [
        `Violation: ${subtypeLabel}`,
        vesselInfo.trim() ? `Vessel/ID: ${vesselInfo.trim()}` : null,
        gearObserved.trim() ? `Gear: ${gearObserved.trim()}` : null,
        personsCount.trim() ? `Persons: ${personsCount.trim()}` : null,
      ].filter(Boolean)

      const fullDescription = `${metadataParts.join(' · ')}\n${description.trim()}`

      const res = await fetch('/api/reports/submit', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(session?.access_token ? { Authorization: `Bearer ${session.access_token}` } : {}),
        },
        body: JSON.stringify({
          report_type: 'environmental_incident',
          incident_category: 'marine',
          incident_type: 'illegal_fishing',
          title: `Illegal Fishing: ${subtypeLabel}`,
          description: fullDescription,
          gps_lat: parseFloat(gpsLat),
          gps_lng: parseFloat(gpsLng),
          severity,
          photo_urls: photoUrls,
          include_account_info: true,
          is_internal_staff_report: true,
        }),
      })

      const json = (await res.json().catch(() => ({}))) as {
        id?: string
        error?: string
        routed_to?: { officer_name: string; officer_role: string } | null
      }

      if (!res.ok || json.error) {
        setSubmitError(json.error || 'Failed to submit Illegal Fishing Incident.')
        setLoading(false)
        return
      }

      setRoutedTo(json.routed_to ?? null)
      await audit.formSubmit(
        'citizen_science_reports',
        json.id ?? '',
        `Illegal Fishing Incident — ${subtypeLabel}`
      )
      setSuccess(true)
      setLoading(false)
      setViolationSubtype('')
      setVesselInfo('')
      setGearObserved('')
      setPersonsCount('')
      setSeverity(4)
      setGpsLat('')
      setGpsLng('')
      setPhotoUrls([])
      setDescription('')
    } catch {
      setSubmitError('Network error while submitting Illegal Fishing Incident.')
      setLoading(false)
    }
  }

  return (
    <div>
      <div style={{ maxWidth: '800px', margin: '0 auto', padding: '16px 24px 0' }}>
        <Link
          href="/dashboard/patrol"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px',
            fontSize: '0.76rem',
            fontWeight: 600,
            color: 'var(--teal)',
            textDecoration: 'none',
          }}
        >
          <ArrowLeft size={14} />
          Back to Patrol &amp; Incidents
        </Link>
      </div>

      <FormShell
        title="Illegal Fishing Incident Report"
        subtitle="Patrol & Enforcement reporting · Log poaching, unlicensed nets, no-take zone violations, vessel details, GPS coordinates, and photo evidence"
        frId="PATROL-IF"
        onSubmit={onSubmit}
        loading={loading}
        success={success}
        error={submitError}
        submitLabel="Submit Illegal Fishing Report"
      >
        {success && (
          <div
            style={{
              background: 'rgba(16,185,129,0.08)',
              border: '1px solid rgba(16,185,129,0.35)',
              borderRadius: '8px',
              padding: '10px 14px',
              marginBottom: '16px',
              fontSize: '0.78rem',
              color: '#10b981',
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
            }}
          >
            <UserCheck size={15} />
            <span>
              {routedTo
                ? `Illegal Fishing report logged to Patrol & Incidents and routed to ${routedTo.officer_name} (${routedTo.officer_role}).`
                : 'Illegal Fishing report logged to Patrol & Incidents enforcement queue.'}
            </span>
          </div>
        )}

        <div
          style={{
            marginBottom: '20px',
            padding: '11px 14px',
            borderRadius: '8px',
            background: 'rgba(239,68,68,0.07)',
            border: '1px solid rgba(239,68,68,0.28)',
            display: 'flex',
            alignItems: 'flex-start',
            gap: '10px',
            fontSize: '0.75rem',
            color: 'var(--text-muted)',
          }}
        >
          <FishOff size={16} style={{ color: '#ef4444', flexShrink: 0, marginTop: '1px' }} />
          <div>
            <strong style={{ color: 'var(--text)' }}>Patrol Enforcement Workflow:</strong> Illegal Fishing incidents are tracked directly in the{' '}
            <strong style={{ color: 'var(--text)' }}>Patrol &amp; Incidents</strong> tab (separated from ecological Fish Surveys in Data Collection).
          </div>
        </div>

        <FieldGroup title="Violation Details">
          <Field label="Illegal Fishing Violation Type" required error={errors.violationSubtype}>
            <select
              value={violationSubtype}
              onChange={(e) => setViolationSubtype(e.target.value)}
              style={selectStyle}
            >
              <option value="">Select violation type…</option>
              {VIOLATION_SUBTYPES.map((v) => (
                <option key={v.value} value={v.value}>
                  {v.label}
                </option>
              ))}
            </select>
          </Field>

          <div className="form-grid-3">
            <Field label="Vessel Name / Registration" hint="Color, length, hull ID">
              <input
                type="text"
                value={vesselInfo}
                onChange={(e) => setVesselInfo(e.target.value)}
                style={inputStyle}
                placeholder="e.g. White skiff · AG-412"
              />
            </Field>
            <Field label="Fishing Gear Observed">
              <input
                type="text"
                value={gearObserved}
                onChange={(e) => setGearObserved(e.target.value)}
                style={inputStyle}
                placeholder="e.g. Gillnet, speargun, traps"
              />
            </Field>
            <Field label="Estimated Persons">
              <input
                type="number"
                min="0"
                value={personsCount}
                onChange={(e) => setPersonsCount(e.target.value)}
                style={inputStyle}
                placeholder="e.g. 2"
              />
            </Field>
          </div>

          <Field label="Severity Level" required error={errors.severity}>
            <div style={{ display: 'flex', gap: '6px', marginTop: '2px' }}>
              {[1, 2, 3, 4, 5].map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => setSeverity(n)}
                  className="touch-btn"
                  style={{
                    flex: 1,
                    minHeight: '52px',
                    padding: '10px 4px',
                    border: `2px solid ${n === severity ? SEV_COLORS[n - 1] : 'var(--border)'}`,
                    borderRadius: '8px',
                    background: n === severity ? `${SEV_COLORS[n - 1]}18` : 'var(--surface)',
                    cursor: 'pointer',
                    textAlign: 'center',
                  }}
                >
                  <div style={{ fontSize: '1.25rem', fontWeight: 800, color: n === severity ? SEV_COLORS[n - 1] : 'var(--text-muted)' }}>
                    {n}
                  </div>
                  <div style={{ fontSize: '0.52rem', fontWeight: 700, color: n === severity ? SEV_COLORS[n - 1] : 'var(--text-muted)', textTransform: 'uppercase' }}>
                    {SEV_LABELS[n - 1]}
                  </div>
                </button>
              ))}
            </div>
            {severity >= 4 && (
              <div style={{ marginTop: '8px', display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.72rem', color: '#ef4444' }}>
                <ShieldAlert size={13} />
                High-priority alert will notify duty rangers and park operations upon submission.
              </div>
            )}
          </Field>
        </FieldGroup>

        <FieldGroup title="Location">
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

        <FieldGroup title="Evidence Photos">
          <PhotoCapture
            value={photoUrls}
            onChange={setPhotoUrls}
            maxPhotos={6}
            label="Enforcement Evidence Photos"
          />
        </FieldGroup>

        <FieldGroup title="Enforcement Narrative">
          <Field
            label="Observation & Actions Taken"
            required
            error={errors.description}
            hint="Record heading, zone boundary reference, catch observed, warnings issued, or Coast Guard coordination."
          >
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={4}
              style={{
                ...inputStyle,
                resize: 'vertical',
                borderColor: errors.description ? 'rgba(239,68,68,0.5)' : undefined,
              }}
              placeholder="Describe the illegal fishing activity, location relative to no-take boundaries, vessel direction, and any ranger action taken…"
            />
          </Field>
        </FieldGroup>
      </FormShell>
    </div>
  )
}
