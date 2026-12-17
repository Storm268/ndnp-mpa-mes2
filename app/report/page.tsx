'use client'
import { useState, useEffect } from 'react'
import { createClient } from '@/lib/supabase/client'
import Link from 'next/link'
import dynamic from 'next/dynamic'
import PhotoCapture from '@/components/forms/PhotoCapture'
import { enqueueReport } from '@/lib/offline/db'
import { ThemeToggle } from '@/components/theme-toggle'
import { useDevice } from '@/lib/device'
import {
  INCIDENT_CATEGORIES,
  getCategoryConfig,
  getIncidentProcedure,
  getIncidentTypeLabel,
  type IncidentCategory,
} from '@/lib/incidents/categories'
import { getRoutingPreview } from '@/lib/incidents/routing'
import { Waves, Trees, Landmark, UserCheck, ShieldAlert, ChevronDown, ChevronUp } from 'lucide-react'

const MapLocationLoader = dynamic(() => import('@/components/forms/MapLocationLoader'), { ssr: false })

const CATEGORY_ICONS: Record<IncidentCategory, typeof Waves> = {
  marine: Waves,
  terrestrial: Trees,
  heritage: Landmark,
}

const SEV_LABEL = ['', 'Low — Observe only', 'Moderate — Monitor', 'Significant — Investigate', 'High — Urgent', 'Critical — Emergency']
const SEV_COLOR = ['', '#10b981', '#84cc16', '#f59e0b', '#f97316', '#ef4444']

interface SignedInReporter {
  id: string
  full_name: string
  email: string
  phone: string
}

export default function ReportPage() {
  const { isPhone } = useDevice()
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [submitted, setSubmitted] = useState(false)
  const [refId, setRefId] = useState('')
  const [routedTo, setRoutedTo] = useState<{ officer_name: string; officer_role: string; rule_id: string } | null>(null)
  const [showSopSteps, setShowSopSteps] = useState(false)
  const [savedOffline, setSavedOffline] = useState(false)
  const [photoUrls, setPhotoUrls] = useState<string[]>([])
  const [photoBlobs, setPhotoBlobs] = useState<string[]>([])
  const [location, setLocation] = useState<{ lat: number | null; lng: number | null }>({ lat: null, lng: null })
  const [signedInUser, setSignedInUser] = useState<SignedInReporter | null>(null)
  const [authChecked, setAuthChecked] = useState(false)
  const [includeAccountInfo, setIncludeAccountInfo] = useState(true)

  const [selectedCategory, setSelectedCategory] = useState<IncidentCategory>('marine')
  const [form, setForm] = useState({
    report_type: '',
    title: '',
    description: '',
    location_text: '',
    severity: 3,
    contact_name: '',
    contact_email: '',
    contact_phone: '',
  })
  const update = (k: string, v: string | number) => setForm((f) => ({ ...f, [k]: v }))

  const activeCategoryConfig = getCategoryConfig(selectedCategory)
  const routingPreview = getRoutingPreview(selectedCategory, form.report_type)
  const activeProcedure = getIncidentProcedure(form.report_type)

  useEffect(() => {
    async function loadSignedInUser() {
      try {
        const supabase = createClient()
        const { data: { user } } = await supabase.auth.getUser()
        if (!user) return

        const { data: profile } = await supabase
          .from('profiles')
          .select('full_name, email, phone')
          .eq('id', user.id)
          .maybeSingle()

        const info: SignedInReporter = {
          id: user.id,
          full_name: profile?.full_name || (user.user_metadata?.full_name as string) || '',
          email: profile?.email || user.email || '',
          phone: profile?.phone || (user.user_metadata?.phone as string) || '',
        }
        setSignedInUser(info)
        setForm((f) => ({
          ...f,
          contact_name: info.full_name,
          contact_email: info.email,
          contact_phone: info.phone,
        }))
      } catch {
      } finally {
        setAuthChecked(true)
      }
    }
    loadSignedInUser()
  }, [])

  function handleSelectCategory(cat: IncidentCategory) {
    setSelectedCategory(cat)
    // Clear subcategory if it belongs to another top-level category
    const cfg = getCategoryConfig(cat)
    if (!cfg.subcategories.some((s) => s.value === form.report_type)) {
      update('report_type', '')
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!form.report_type) {
      setError(`Please select a ${activeCategoryConfig.label} incident subcategory.`)
      return
    }
    if (!form.description.trim()) {
      setError('Please provide a description.')
      return
    }
    setError('')
    setLoading(true)

    const ref = `INC-${Date.now().toString(36).toUpperCase()}`

    const supabase = createClient()
    const [{ data: { user } }, { data: { session } }] = await Promise.all([
      supabase.auth.getUser(),
      supabase.auth.getSession(),
    ])
    const activeUserId = user?.id || signedInUser?.id || null
    if (user && !signedInUser) {
      setSignedInUser({
        id: user.id,
        full_name: (user.user_metadata?.full_name as string) || '',
        email: user.email || '',
        phone: (user.user_metadata?.phone as string) || '',
      })
    }
    const shouldLinkAccount = Boolean(activeUserId && includeAccountInfo)
    const subLabel = getIncidentTypeLabel(form.report_type)

    const payload: Record<string, unknown> = {
      report_type: 'environmental_incident',
      incident_category: selectedCategory,
      incident_type: form.report_type,
      title: form.title.trim() || `${activeCategoryConfig.label}: ${subLabel}`,
      description: form.description.trim(),
      location_text: form.location_text || null,
      gps_lat: location.lat ?? 17.0058,
      gps_lng: location.lng ?? -61.7641,
      severity: form.severity,
      contact_name: shouldLinkAccount
        ? signedInUser?.full_name || form.contact_name || null
        : signedInUser
          ? null
          : form.contact_name || null,
      contact_email: shouldLinkAccount
        ? signedInUser?.email || user?.email || form.contact_email || null
        : signedInUser
          ? null
          : form.contact_email || null,
      contact_phone: shouldLinkAccount
        ? signedInUser?.phone || form.contact_phone || null
        : signedInUser
          ? null
          : form.contact_phone || null,
      photo_urls: photoUrls.length > 0 ? photoUrls : [],
      reference_id: ref,
      include_account_info: shouldLinkAccount,
    }

    if (!navigator.onLine) {
      try {
        await enqueueReport({
          form_type: 'incident_public',
          table: 'citizen_science_reports',
          payload,
          photo_blobs: photoBlobs.length > 0 ? photoBlobs : undefined,
        })
        setRefId(ref)
        setSavedOffline(true)
        setSubmitted(true)
      } catch {
        setError('Failed to save offline. Please try again.')
      }
      setLoading(false)
      return
    }

    try {
      const res = await fetch('/api/reports/submit', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(session?.access_token ? { Authorization: `Bearer ${session.access_token}` } : {}),
        },
        body: JSON.stringify(payload),
      })
      const result = await res.json()
      if (!res.ok || result.error) {
        setError(`Submission failed: ${result.error || 'Server error occurred'}`)
        setLoading(false)
        return
      }
      const submittedId = result.id as string | undefined
      if (submittedId && typeof window !== 'undefined') {
        try {
          const raw = localStorage.getItem('ndnp_citizen_report_ids')
          const existing: string[] = raw ? JSON.parse(raw) : []
          const next = [submittedId, ...existing.filter((x) => x !== submittedId)].slice(0, 50)
          localStorage.setItem('ndnp_citizen_report_ids', JSON.stringify(next))
        } catch {}
      }
      setRefId(result.reference_id || ref)
      setRoutedTo(result.routed_to ?? null)
      setSubmitted(true)
      setLoading(false)
    } catch {
      setError('Network error: Unable to submit report. Please check your connection or save offline.')
      setLoading(false)
    }
  }

  const inputStyle: React.CSSProperties = {
    width: '100%',
    padding: '11px 14px',
    background: 'var(--surface2)',
    border: '1px solid var(--border)',
    borderRadius: '8px',
    color: 'var(--text)',
    fontSize: isPhone ? '16px' : '14px',
    outline: 'none',
    fontFamily: 'inherit',
  }

  return (
    <div style={{ minHeight: '100dvh', background: 'var(--bg)', display: 'flex', flexDirection: 'column', alignItems: 'center', padding: isPhone ? '18px 14px 36px' : '40px 16px', fontFamily: 'var(--font-jakarta)' }}>
      <div style={{ width: '100%', maxWidth: '620px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
          <Link href={signedInUser ? '/dashboard/citizen' : '/'} style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', textDecoration: 'none', minHeight: '36px' }}>
            <span style={{ fontSize: '13px', color: 'var(--text-muted)' }}>{signedInUser ? '← Back to Citizen Portal' : '← Back to Home'}</span>
          </Link>
          <ThemeToggle />
        </div>

        <div style={{ textAlign: 'center', marginBottom: isPhone ? '20px' : '28px' }}>
          {signedInUser && includeAccountInfo ? (
            <>
              <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '5px 12px', borderRadius: '20px', background: 'rgba(0,188,212,0.1)', border: '1px solid rgba(0,188,212,0.3)', marginBottom: '12px' }}>
                <span style={{ fontSize: '11px', color: 'var(--teal)', fontWeight: 600 }}>SIGNED-IN REPORTING · TRACKABLE</span>
              </div>
              <h1 style={{ fontSize: isPhone ? '21px' : '24px', fontWeight: 800, color: 'var(--text)', marginBottom: '6px' }}>Submit a Park Incident Report</h1>
              <p style={{ fontSize: '13px', color: 'var(--text-muted)' }}>
                Submitting as <strong style={{ color: 'var(--text)' }}>{signedInUser.full_name || signedInUser.email}</strong> — automatically linked to your account for live status tracking.
              </p>
            </>
          ) : (
            <>
              <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '5px 12px', borderRadius: '20px', background: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.25)', marginBottom: '12px' }}>
                <span style={{ fontSize: '11px', color: '#f87171', fontWeight: 600 }}>ANONYMOUS REPORTING</span>
              </div>
              <h1 style={{ fontSize: isPhone ? '21px' : '24px', fontWeight: 800, color: 'var(--text)', marginBottom: '6px' }}>Submit a Park Incident Report</h1>
              <p style={{ fontSize: '13px', color: 'var(--text-muted)' }}>Report Marine, Terrestrial, or UNESCO Heritage Park Incidents — automatically routed to the responsible officer.</p>
            </>
          )}
        </div>

        {submitted ? (
          <div style={{ background: savedOffline ? 'rgba(245,158,11,0.06)' : 'rgba(16,185,129,0.06)', border: `1px solid ${savedOffline ? 'rgba(245,158,11,0.25)' : 'rgba(16,185,129,0.25)'}`, borderRadius: '16px', padding: isPhone ? '28px 20px' : '40px', textAlign: 'center', boxShadow: 'var(--card-shadow)' }}>
            <div style={{ width: '56px', height: '56px', borderRadius: '50%', background: savedOffline ? 'rgba(245,158,11,0.15)' : 'rgba(16,185,129,0.15)', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 16px' }}>
              {savedOffline ? (
                <svg width="24" height="24" fill="none" viewBox="0 0 24 24" stroke="#fbbf24" strokeWidth="2">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M8 7H5a2 2 0 00-2 2v9a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-3m-1 4l-3 3m0 0l-3-3m3 3V4" />
                </svg>
              ) : (
                <svg width="24" height="24" fill="none" viewBox="0 0 24 24" stroke="#10b981" strokeWidth="2">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                </svg>
              )}
            </div>
            <h2 style={{ fontSize: '20px', fontWeight: 700, color: savedOffline ? '#fbbf24' : '#10b981', marginBottom: '8px' }}>
              {savedOffline ? 'Saved for Later' : 'Report Submitted'}
            </h2>
            <p style={{ fontSize: '13px', color: 'var(--text-muted)', marginBottom: '16px' }}>
              {savedOffline
                ? 'Your device is offline. The report is safely stored and will sync automatically when connectivity returns.'
                : signedInUser && includeAccountInfo
                  ? 'Your report is linked to your account. You can track ranger review updates anytime.'
                  : 'Thank you for helping protect Nelson\'s Dockyard National Park.'}
            </p>
            <div style={{ background: 'var(--surface2)', border: '1px solid var(--border)', borderRadius: '10px', padding: '12px', marginBottom: '14px' }}>
              <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginBottom: '3px', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Reference ID</div>
              <div style={{ fontSize: '20px', fontWeight: 800, color: 'var(--teal)', fontFamily: 'monospace' }}>{refId}</div>
            </div>
            {routedTo && !savedOffline && (
              <div style={{ background: 'rgba(99,102,241,0.08)', border: '1px solid rgba(99,102,241,0.3)', borderRadius: '10px', padding: '10px 14px', marginBottom: '16px', fontSize: '12px', color: 'var(--text)', display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
                <UserCheck size={15} style={{ color: '#6366f1', flexShrink: 0 }} />
                <span>
                  Automatically routed to <strong>{routedTo.officer_name}</strong> ({routedTo.officer_role})
                </span>
              </div>
            )}
            {savedOffline && (
              <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginBottom: '16px' }}>
                Keep this reference ID — it will appear in the system once synced.
              </div>
            )}
            <div style={{ display: 'flex', gap: '10px', justifyContent: 'center', flexWrap: 'wrap' }}>
              <Link href="/dashboard/citizen?tab=reports" className="touch-btn" style={{ padding: '10px 18px', background: 'linear-gradient(135deg, #00bcd4, #0077a8)', borderRadius: '8px', color: '#ffffff', fontSize: '13px', fontWeight: 700, textDecoration: 'none', display: 'inline-flex', alignItems: 'center' }}>
                {signedInUser && includeAccountInfo ? 'Track in My Reports' : 'Check Report Status'}
              </Link>
              <Link href={signedInUser ? '/dashboard/citizen' : '/'} className="touch-btn" style={{ padding: '10px 18px', border: '1px solid var(--border)', borderRadius: '8px', color: 'var(--text-dim)', fontSize: '13px', fontWeight: 600, textDecoration: 'none', display: 'inline-flex', alignItems: 'center' }}>
                {signedInUser ? 'Back to Portal' : 'Back to Home'}
              </Link>
              {authChecked && !signedInUser && (
                <Link href="/register" className="touch-btn" style={{ padding: '10px 18px', background: 'rgba(0,188,212,0.15)', border: '1px solid rgba(0,188,212,0.3)', borderRadius: '8px', color: '#00bcd4', fontSize: '13px', fontWeight: 600, textDecoration: 'none', display: 'inline-flex', alignItems: 'center' }}>Create Account to Track</Link>
              )}
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: '16px', padding: isPhone ? '18px 16px' : '24px', boxShadow: 'var(--card-shadow)' }}>
            {typeof window !== 'undefined' && !navigator.onLine && (
              <div style={{ marginBottom: '16px', padding: '10px 14px', background: 'rgba(245,158,11,0.1)', border: '1px solid rgba(245,158,11,0.3)', borderRadius: '8px', display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13px', color: '#fbbf24' }}>
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <line x1="1" y1="1" x2="23" y2="23" />
                  <path d="M16.72 11.06A10.94 10.94 0 0 1 19 12.55M5 12.55a10.94 10.94 0 0 1 5.17-2.39M10.71 5.05A16 16 0 0 1 22.56 9M1.42 9a15.91 15.91 0 0 1 4.7-2.88M8.53 16.11a6 6 0 0 1 6.95 0" />
                  <line x1="12" y1="20" x2="12.01" y2="20" />
                </svg>
                <span>You&apos;re offline — your report will be saved locally and synced when connectivity returns.</span>
              </div>
            )}

            {error && (
              <div style={{ marginBottom: '16px', padding: '10px 14px', background: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.3)', borderRadius: '8px', color: '#f87171', fontSize: '13px' }}>
                {error}
              </div>
            )}

            {/* Step 1: Top-Level Category (Marine / Terrestrial / Heritage) */}
            <div style={{ marginBottom: '16px' }}>
              <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: '8px' }}>
                1. Incident Category *
              </label>
              <div style={{ display: 'grid', gridTemplateColumns: isPhone ? '1fr' : 'repeat(3, 1fr)', gap: '8px' }}>
                {INCIDENT_CATEGORIES.map((cat) => {
                  const Icon = CATEGORY_ICONS[cat.id]
                  const active = selectedCategory === cat.id
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      className="touch-btn"
                      onClick={() => handleSelectCategory(cat.id)}
                      style={{
                        padding: '12px',
                        borderRadius: '10px',
                        cursor: 'pointer',
                        textAlign: 'left',
                        fontFamily: 'inherit',
                        border: active ? `1.5px solid ${cat.color}` : '1px solid var(--border)',
                        background: active ? cat.bg : 'var(--surface2)',
                        color: active ? cat.color : 'var(--text)',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '4px',
                        transition: 'all 140ms',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '7px' }}>
                        <Icon size={16} />
                        <span style={{ fontSize: '13px', fontWeight: 800 }}>{cat.label}</span>
                      </div>
                      <span style={{ fontSize: '11px', color: 'var(--text-muted)', lineHeight: 1.35 }}>
                        {cat.description}
                      </span>
                    </button>
                  )
                })}
              </div>
            </div>

            {/* Step 2: Subcategory within selected category */}
            <div style={{ marginBottom: '18px' }}>
              <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: '8px' }}>
                2. {activeCategoryConfig.label} Incident Type *
              </label>
              <div style={{ display: 'grid', gridTemplateColumns: isPhone ? '1fr' : '1fr 1fr', gap: '8px' }}>
                {activeCategoryConfig.subcategories.map((sub) => {
                  const active = form.report_type === sub.value
                  return (
                    <button
                      key={sub.value}
                      type="button"
                      className="touch-btn"
                      onClick={() => update('report_type', sub.value)}
                      style={{
                        padding: '10px 12px',
                        borderRadius: '8px',
                        cursor: 'pointer',
                        textAlign: 'left',
                        fontFamily: 'inherit',
                        border: active ? `1.5px solid ${activeCategoryConfig.color}` : '1px solid var(--border)',
                        background: active ? activeCategoryConfig.bg : 'var(--surface2)',
                        color: active ? activeCategoryConfig.color : 'var(--text)',
                        transition: 'all 140ms',
                      }}
                    >
                      <div style={{ fontSize: '13px', fontWeight: 700 }}>{sub.label}</div>
                      <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '2px', lineHeight: 1.35 }}>
                        {sub.description}
                      </div>
                    </button>
                  )
                })}
              </div>

              {/* Automated Officer Routing Notice */}
              <div
                style={{
                  marginTop: '12px',
                  padding: '10px 12px',
                  borderRadius: '9px',
                  background: `${routingPreview.badgeColor}12`,
                  border: `1px solid ${routingPreview.badgeColor}40`,
                  display: 'flex',
                  alignItems: 'center',
                  gap: '9px',
                  fontSize: '12px',
                }}
              >
                <UserCheck size={15} style={{ color: routingPreview.badgeColor, flexShrink: 0 }} />
                <div style={{ color: 'var(--text)', lineHeight: 1.4 }}>
                  <strong>Auto-Notification:</strong> Will notify{' '}
                  <strong style={{ color: routingPreview.badgeColor }}>
                    {routingPreview.officerName} ({routingPreview.officerRole})
                  </strong>{' '}
                  — <span style={{ color: 'var(--text-muted)' }}>{routingPreview.reason}</span>
                </div>
              </div>

              {/* Formal Oil Spill / Boat Grounding Handoff Procedure Notice */}
              {activeProcedure && (
                <div
                  style={{
                    marginTop: '10px',
                    padding: '12px 14px',
                    borderRadius: '10px',
                    background: `${activeProcedure.badgeColor}0f`,
                    border: `1px solid ${activeProcedure.badgeColor}45`,
                    borderLeft: `4px solid ${activeProcedure.badgeColor}`,
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'flex-start', gap: '8px', marginBottom: '6px' }}>
                    <ShieldAlert size={16} style={{ color: activeProcedure.badgeColor, flexShrink: 0, marginTop: '2px' }} />
                    <div style={{ flex: 1 }}>
                      <div style={{ fontSize: '12.5px', fontWeight: 800, color: 'var(--text)' }}>
                        {activeProcedure.title}
                      </div>
                      <div style={{ fontSize: '11.5px', color: 'var(--text-dim)', lineHeight: 1.45, marginTop: '3px' }}>
                        {activeProcedure.publicNotice}
                      </div>
                    </div>
                  </div>
                  <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginBottom: '6px', lineHeight: 1.45 }}>
                    <strong style={{ color: 'var(--text)' }}>Lead Responder:</strong> {activeProcedure.leadAuthority}
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowSopSteps((v) => !v)}
                    style={{
                      background: 'none',
                      border: 'none',
                      padding: 0,
                      color: activeProcedure.badgeColor,
                      fontSize: '11.5px',
                      fontWeight: 700,
                      cursor: 'pointer',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '4px',
                      fontFamily: 'inherit',
                    }}
                  >
                    {showSopSteps ? 'Hide response steps' : 'View formal response steps'}
                    {showSopSteps ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
                  </button>
                  {showSopSteps && (
                    <ol style={{ margin: '8px 0 0', paddingLeft: '18px', fontSize: '11.5px', color: 'var(--text-dim)', lineHeight: 1.5 }}>
                      {activeProcedure.steps.map((s) => (
                        <li key={s.step} style={{ marginBottom: '4px' }}>
                          <strong style={{ color: 'var(--text)' }}>{s.title}:</strong> {s.detail}
                        </li>
                      ))}
                    </ol>
                  )}
                </div>
              )}
            </div>

            <div style={{ marginBottom: '14px' }}>
              <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: '6px' }}>Brief Title</label>
              <input
                style={inputStyle}
                placeholder={
                  selectedCategory === 'heritage'
                    ? 'e.g. Unauthorized bonfire near Fort Berkeley walls'
                    : selectedCategory === 'terrestrial'
                      ? 'e.g. Coastal trail washout along Shirley Heights path'
                      : 'e.g. Anchor damage to coral at Reef Point'
                }
                value={form.title}
                onChange={(e) => update('title', e.target.value)}
              />
            </div>

            <div style={{ marginBottom: '14px' }}>
              <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: '6px' }}>Description *</label>
              <textarea
                required
                rows={4}
                style={{ ...inputStyle, resize: 'vertical', lineHeight: '1.6' }}
                placeholder="Describe what you observed. Include time, extent, structures/habitats affected, vessels, or persons involved…"
                value={form.description}
                onChange={(e) => update('description', e.target.value)}
              />
            </div>

            <div style={{ marginBottom: '14px' }}>
              <MapLocationLoader label="Incident Location" value={location} onChange={(coords) => setLocation(coords)} />
              <input
                style={{ ...inputStyle, marginTop: '8px' }}
                placeholder="Or describe location: e.g. Fort Berkeley ruins, Galleon Beach, or Marker Buoy #3"
                value={form.location_text}
                onChange={(e) => update('location_text', e.target.value)}
              />
            </div>

            <div style={{ marginBottom: '18px' }}>
              <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: '6px' }}>Severity *</label>
              <input
                type="range"
                min="1"
                max="5"
                value={form.severity}
                onChange={(e) => update('severity', Number(e.target.value))}
                style={{ width: '100%', accentColor: SEV_COLOR[form.severity], cursor: 'pointer', marginBottom: '6px' }}
              />
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '4px' }}>
                <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>1 — Low</span>
                <span style={{ fontSize: '13px', fontWeight: 700, color: SEV_COLOR[form.severity] }}>Level {form.severity}: {SEV_LABEL[form.severity]}</span>
                <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>5 — Critical</span>
              </div>
            </div>

            <div style={{ marginBottom: '18px' }}>
              <PhotoCapture value={photoUrls} onChange={setPhotoUrls} maxPhotos={6} onOfflineBlobs={setPhotoBlobs} />
            </div>

            {signedInUser ? (
              <div style={{ marginBottom: '20px', padding: '14px', background: 'var(--surface2)', borderRadius: '10px', border: includeAccountInfo ? '1px solid rgba(0,188,212,0.35)' : '1px solid var(--border)' }}>
                <label style={{ display: 'flex', alignItems: 'flex-start', gap: '10px', cursor: 'pointer', marginBottom: includeAccountInfo ? '10px' : '0' }}>
                  <input type="checkbox" checked={includeAccountInfo} onChange={(e) => setIncludeAccountInfo(e.target.checked)} style={{ width: '18px', height: '18px', marginTop: '2px', accentColor: '#00bcd4', cursor: 'pointer', flexShrink: 0 }} />
                  <div>
                    <div style={{ fontSize: '12px', fontWeight: 700, color: 'var(--text)', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                      Include my account information to track this report
                    </div>
                    <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '2px' }}>
                      {includeAccountInfo
                        ? 'Your profile contact details will be attached automatically so you can track status in My Reports.'
                        : 'Unchecked — this report will be submitted anonymously without linking your account.'}
                    </div>
                  </div>
                </label>

                {includeAccountInfo && (
                  <div style={{ padding: '10px 12px', borderRadius: '8px', background: 'var(--surface)', border: '1px solid var(--border)', display: 'flex', flexWrap: 'wrap', gap: '10px', alignItems: 'center', justifyContent: 'space-between' }}>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px', fontSize: '12px', color: 'var(--text-dim)' }}>
                      {signedInUser.full_name && <span><strong style={{ color: 'var(--text)' }}>Name:</strong> {signedInUser.full_name}</span>}
                      {signedInUser.email && <span><strong style={{ color: 'var(--text)' }}>Email:</strong> {signedInUser.email}</span>}
                      {signedInUser.phone && <span><strong style={{ color: 'var(--text)' }}>Phone:</strong> {signedInUser.phone}</span>}
                    </div>
                    <span style={{ fontSize: '10px', fontWeight: 700, color: 'var(--teal)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                      Auto-filled from profile
                    </span>
                  </div>
                )}
              </div>
            ) : authChecked ? (
              <div style={{ marginBottom: '20px', padding: '14px', background: 'var(--surface2)', borderRadius: '10px', border: '1px solid var(--border)' }}>
                <div style={{ fontSize: '12px', fontWeight: 700, color: 'var(--text)', textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: '8px' }}>
                  Contact Info <span style={{ fontWeight: 400, textTransform: 'none', letterSpacing: 0, color: 'var(--text-muted)' }}>(optional)</span>
                </div>
                <div className="form-grid-2" style={{ gap: '10px' }}>
                  <input style={inputStyle} placeholder="Name" value={form.contact_name} onChange={(e) => update('contact_name', e.target.value)} />
                  <input style={inputStyle} placeholder="Phone" value={form.contact_phone} onChange={(e) => update('contact_phone', e.target.value)} />
                  <div style={{ gridColumn: '1/-1' }}>
                    <input type="email" style={inputStyle} placeholder="Email" value={form.contact_email} onChange={(e) => update('contact_email', e.target.value)} />
                  </div>
                </div>
              </div>
            ) : null}

            <button
              type="submit"
              disabled={loading}
              className="touch-btn"
              style={{ width: '100%', padding: '13px', background: loading ? 'rgba(239,68,68,0.4)' : 'linear-gradient(135deg,#ef4444,#dc2626)', border: 'none', borderRadius: '10px', color: '#fff', fontSize: '15px', fontWeight: 700, cursor: loading ? 'not-allowed' : 'pointer', fontFamily: 'inherit' }}
            >
              {loading ? 'Saving…' : typeof window !== 'undefined' && !navigator.onLine ? 'Save for Later (Offline)' : 'Submit Report'}
            </button>

            <p style={{ textAlign: 'center', marginTop: '12px', fontSize: '12px', color: 'var(--text-muted)', lineHeight: 1.7 }}>
              Already submitted a report?{' '}
              <Link href="/dashboard/citizen?tab=reports" style={{ color: '#00bcd4', textDecoration: 'none', fontWeight: 600 }}>Check report status</Link>
              {authChecked && !signedInUser && (
                <>
                  {' · '}
                  <Link href="/login" style={{ color: '#00bcd4', textDecoration: 'none', fontWeight: 600 }}>Sign In</Link>
                  {' · '}
                  <Link href="/register" style={{ color: '#00bcd4', textDecoration: 'none' }}>Create a citizen account</Link>
                </>
              )}
            </p>
          </form>
        )}
      </div>
    </div>
  )
}
