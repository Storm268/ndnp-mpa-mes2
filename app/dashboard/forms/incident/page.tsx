'use client'
import { useState } from 'react'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/client'
import { FormShell, FieldGroup, Field, inputStyle, selectStyle } from '@/components/forms/FormShell'
import { GPSCapture } from '@/components/forms/GPSCapture'
import PhotoCapture from '@/components/forms/PhotoCapture'
import { audit } from '@/lib/audit/log-action'
import {
  INCIDENT_CATEGORIES,
  getCategoryConfig,
  getIncidentProcedure,
  getIncidentTypeLabel,
  type IncidentCategory,
} from '@/lib/incidents/categories'
import { getRoutingPreview } from '@/lib/incidents/routing'
import { Waves, Trees, Landmark, UserCheck, ShieldAlert } from 'lucide-react'

const CATEGORY_ICONS: Record<IncidentCategory, typeof Waves> = {
  marine: Waves,
  terrestrial: Trees,
  heritage: Landmark,
}

const SEV_LABELS = ['Minor', 'Low', 'Moderate', 'High', 'Critical']
const SEV_COLORS = ['#22c55e', '#84cc16', '#f59e0b', '#f97316', '#ef4444']

export default function IncidentForm() {
  const [category, setCategory] = useState<IncidentCategory>('marine')
  const [incidentType, setIncidentType] = useState('')
  const [severity, setSeverity] = useState(0)
  const [description, setDescription] = useState('')
  const [gpsLat, setGpsLat] = useState('')
  const [gpsLng, setGpsLng] = useState('')
  const [photoUrls, setPhotoUrls] = useState<string[]>([])
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [loading, setLoading] = useState(false)
  const [success, setSuccess] = useState(false)
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [alertSent, setAlertSent] = useState(false)
  const [routedTo, setRoutedTo] = useState<{ officer_name: string; officer_role: string; rule_id: string } | null>(null)

  const activeCategoryConfig = getCategoryConfig(category)
  const routingPreview = getRoutingPreview(category, incidentType)
  const activeProcedure = getIncidentProcedure(incidentType)

  function handleCategoryChange(next: IncidentCategory) {
    setCategory(next)
    const cfg = getCategoryConfig(next)
    if (!cfg.subcategories.some((s) => s.value === incidentType)) {
      setIncidentType('')
    }
  }

  function validate() {
    const e: Record<string, string> = {}
    if (!incidentType) e.incidentType = `Please select a ${activeCategoryConfig.label} incident subcategory`
    if (severity === 0) e.severity = 'Severity level is required'
    if (!gpsLat || !gpsLng) e.gps = 'GPS coordinates are required'
    if (!description.trim()) e.description = 'Description is required'
    setErrors(e)
    return Object.keys(e).length === 0
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!validate()) return
    setLoading(true)
    setSubmitError(null)
    setSuccess(false)
    setAlertSent(false)

    try {
      const sb = createClient()
      const { data: { session } } = await sb.auth.getSession()
      const latNum = parseFloat(gpsLat)
      const lngNum = parseFloat(gpsLng)
      const subLabel = getIncidentTypeLabel(incidentType)

      const res = await fetch('/api/reports/submit', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(session?.access_token ? { Authorization: `Bearer ${session.access_token}` } : {}),
        },
        body: JSON.stringify({
          report_type: 'environmental_incident',
          incident_category: category,
          incident_type: incidentType,
          title: `${activeCategoryConfig.label}: ${subLabel}`,
          description: description.trim(),
          gps_lat: latNum,
          gps_lng: lngNum,
          severity,
          photo_urls: photoUrls,
          include_account_info: true,
          is_internal_staff_report: true,
        }),
      })

      const json = (await res.json().catch(() => ({}))) as {
        id?: string
        error?: string
        routed_to?: { officer_name: string; officer_role: string; rule_id: string } | null
      }

      if (!res.ok || json.error) {
        setSubmitError(json.error || 'Failed to submit Park Incident report.')
        setLoading(false)
        return
      }

      setAlertSent(true)
      setRoutedTo(json.routed_to ?? null)
      await audit.formSubmit(
        'citizen_science_reports',
        json.id ?? '',
        `Park Incident — ${activeCategoryConfig.label} (${subLabel})`
      )
      setSuccess(true)
      setLoading(false)
      setIncidentType('')
      setSeverity(0)
      setDescription('')
      setGpsLat('')
      setGpsLng('')
      setPhotoUrls([])
    } catch {
      setSubmitError('Network error while submitting incident report.')
      setLoading(false)
    }
  }

  return (
    <FormShell
      title="Park Incident Report"
      subtitle="Log Marine, Terrestrial, or Heritage Park Incidents with evidence photos. Alerts automatically route to Desley (Heritage Manager), Edward (Harbour Master), or Duty Park Manager."
      frId="FR-FORM-08"
      onSubmit={onSubmit}
      loading={loading}
      success={success}
      error={submitError}
      submitLabel="Report Park Incident"
    >
      {/* High severity warning */}
      {severity >= 4 && (
        <div
          style={{
            background: 'rgba(239,68,68,0.08)',
            border: '1px solid rgba(239,68,68,0.3)',
            borderRadius: '8px',
            padding: '12px 16px',
            marginBottom: '20px',
            display: 'flex',
            alignItems: 'center',
            gap: '10px',
          }}
        >
          <svg
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="#ef4444"
            strokeWidth="2"
            style={{ flexShrink: 0 }}
          >
            <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0zM12 9v4m0 4h.01" />
          </svg>
          <div>
            <div style={{ fontSize: '0.82rem', fontWeight: 700, color: '#ef4444', marginBottom: '1px' }}>
              High-Severity Incident
            </div>
            <div style={{ fontSize: '0.72rem', color: '#fca5a5' }}>
              Submitting this report will automatically send a high-priority alert to the duty park manager for immediate response.
            </div>
          </div>
        </div>
      )}

      {alertSent && success && (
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
              ? `Park Incident alert automatically routed to ${routedTo.officer_name} (${routedTo.officer_role}).`
              : 'Park Incident alert dispatched to park operations & duty officer.'}
          </span>
        </div>
      )}

      <FieldGroup title="Incident Classification">
        <Field label="Top-Level Category" required>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '8px', marginTop: '2px' }}>
            {INCIDENT_CATEGORIES.map((cat) => {
              const Icon = CATEGORY_ICONS[cat.id]
              const active = category === cat.id
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => handleCategoryChange(cat.id)}
                  className="touch-btn"
                  style={{
                    padding: '11px 12px',
                    borderRadius: '8px',
                    border: `2px solid ${active ? cat.color : 'var(--border)'}`,
                    background: active ? cat.bg : 'var(--surface)',
                    color: active ? cat.color : 'var(--text)',
                    cursor: 'pointer',
                    textAlign: 'left',
                    fontFamily: 'inherit',
                    transition: 'all 150ms',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '7px', fontWeight: 700, fontSize: '0.84rem' }}>
                    <Icon size={15} />
                    <span>{cat.label}</span>
                  </div>
                  <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)', marginTop: '3px', lineHeight: 1.35 }}>
                    {cat.description}
                  </div>
                </button>
              )
            })}
          </div>
        </Field>

        <Field label={`${activeCategoryConfig.label} Subcategory`} required error={errors.incidentType}>
          <select value={incidentType} onChange={(e) => setIncidentType(e.target.value)} style={selectStyle}>
            <option value="">Select {activeCategoryConfig.label.toLowerCase()} incident subcategory…</option>
            {activeCategoryConfig.subcategories
              .filter((sub) => sub.value !== 'illegal_fishing')
              .map((sub) => (
                <option key={sub.value} value={sub.value}>
                  {sub.label}
                </option>
              ))}
          </select>
          {category === 'marine' && (
            <div
              style={{
                marginTop: '8px',
                padding: '8px 11px',
                borderRadius: '7px',
                background: 'var(--surface2)',
                border: '1px solid var(--border)',
                fontSize: '0.72rem',
                color: 'var(--text-muted)',
              }}
            >
              Reporting <strong style={{ color: 'var(--text)' }}>Illegal Fishing / Poaching</strong>?{' '}
              <Link
                href="/dashboard/patrol/illegal-fishing"
                style={{ color: 'var(--teal)', fontWeight: 700, textDecoration: 'underline' }}
              >
                Use the dedicated Patrol &amp; Incidents Illegal Fishing form →
              </Link>
            </div>
          )}
          {incidentType && (
            <div style={{ marginTop: '6px', fontSize: '0.72rem', color: 'var(--text-muted)' }}>
              {activeCategoryConfig.subcategories.find((s) => s.value === incidentType)?.description}
            </div>
          )}

          {/* Automated Officer Routing Preview */}
          <div
            style={{
              marginTop: '10px',
              padding: '9px 12px',
              borderRadius: '8px',
              background: `${routingPreview.badgeColor}12`,
              border: `1px solid ${routingPreview.badgeColor}40`,
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              fontSize: '0.75rem',
            }}
          >
            <UserCheck size={14} style={{ color: routingPreview.badgeColor, flexShrink: 0 }} />
            <span style={{ color: 'var(--text)' }}>
              <strong>Auto-Routed Officer:</strong>{' '}
              <strong style={{ color: routingPreview.badgeColor }}>
                {routingPreview.officerName} ({routingPreview.officerRole})
              </strong>{' '}
              — <span style={{ color: 'var(--text-muted)' }}>{routingPreview.reason}</span>
            </span>
          </div>

          {/* Inline Oil Spill / Boat Grounding Formal SOP */}
          {activeProcedure && (
            <div
              style={{
                marginTop: '10px',
                padding: '12px 14px',
                borderRadius: '9px',
                background: `${activeProcedure.badgeColor}0e`,
                border: `1px solid ${activeProcedure.badgeColor}45`,
                borderLeft: `4px solid ${activeProcedure.badgeColor}`,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '7px', marginBottom: '4px' }}>
                <ShieldAlert size={15} style={{ color: activeProcedure.badgeColor, flexShrink: 0 }} />
                <span style={{ fontSize: '0.78rem', fontWeight: 800, color: 'var(--text)' }}>
                  {activeProcedure.title}
                </span>
              </div>
              <div style={{ fontSize: '0.71rem', color: 'var(--text-muted)', marginBottom: '8px', lineHeight: 1.45 }}>
                <strong style={{ color: 'var(--text)' }}>Lead Authority:</strong> {activeProcedure.leadAuthority}
                <br />
                <strong style={{ color: 'var(--text)' }}>NPA Role:</strong> {activeProcedure.npaRole}
              </div>
              <ol style={{ margin: 0, paddingLeft: '18px', fontSize: '0.71rem', color: 'var(--text-dim)', lineHeight: 1.5 }}>
                {activeProcedure.steps.map((s) => (
                  <li key={s.step} style={{ marginBottom: '3px' }}>
                    <strong style={{ color: 'var(--text)' }}>{s.title}:</strong> {s.detail}
                  </li>
                ))}
              </ol>
            </div>
          )}
        </Field>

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
                  transition: 'all 150ms',
                  textAlign: 'center',
                }}
              >
                <div style={{ fontSize: '1.3rem', fontWeight: 800, color: n === severity ? SEV_COLORS[n - 1] : 'var(--text-muted)' }}>{n}</div>
                <div style={{ fontSize: '0.52rem', fontWeight: 700, color: n === severity ? SEV_COLORS[n - 1] : 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.04em', marginTop: '1px' }}>
                  {SEV_LABELS[n - 1]}
                </div>
              </button>
            ))}
          </div>
          {severity > 0 && (
            <div style={{ marginTop: '8px', fontSize: '0.72rem', color: SEV_COLORS[severity - 1] }}>
              {severity <= 2 && 'Severity 1–2: Document for records. Routine monitoring.'}
              {severity === 3 && 'Severity 3: Moderate concern. Description and photos recommended.'}
              {severity >= 4 && 'Severity 4–5: Critical. Immediate alert to duty manager upon submission.'}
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
          label="Incident Evidence Photos"
        />
      </FieldGroup>

      <FieldGroup title="Description">
        <Field
          label="Incident Description"
          required
          error={errors.description}
          hint="Include extent, duration, affected habitat or heritage structure, and any immediate actions taken."
        >
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            rows={4}
            style={{ ...inputStyle, resize: 'vertical', borderColor: errors.description ? 'rgba(239,68,68,0.5)' : undefined }}
            placeholder="Describe the incident: what you observed, estimated extent, vessels or persons involved, or immediate threats…"
          />
        </Field>
      </FieldGroup>
    </FormShell>
  )
}
