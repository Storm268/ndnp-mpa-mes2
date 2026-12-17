'use client'
import { useEffect, useState, useCallback } from 'react'
import { createClient, MANAGER_ROLES, resolveEffectiveRole, type UserRole } from '@/lib/supabase/client'
import { audit } from '@/lib/audit/log-action'
import { useDevice } from '@/lib/device'
import {
  BOAT_GROUNDING_PROCEDURE,
  OIL_SPILL_PROCEDURE,
  getIncidentProcedure,
  type IncidentResponseProcedure,
} from '@/lib/incidents/categories'
import {
  DEFAULT_ROUTING_RULES,
  type OfficerRoutingRule,
  type OfficerRoutingRuleId,
} from '@/lib/incidents/routing'
import {
  Bell,
  Mail,
  ShieldAlert,
  UserCheck,
  ChevronDown,
  ChevronUp,
  Save,
  CheckCircle2,
  AlertTriangle,
  Sliders,
  BookOpen,
} from 'lucide-react'

// ── Types ──────────────────────────────────────────────────────
type AlertType =
  | 'patrol_incident'
  | 'geofence_entry'
  | 'low_sync'
  | 'bleaching_alert'
  | 'severity_high'
  | 'wq_exceedance'
  | 'heritage_critical'
type FilterTab = 'all' | 'new' | 'acknowledged' | 'resolved'
type OfficerFilter = 'all' | OfficerRoutingRuleId
type PageSection = 'alerts' | 'routing' | 'sops'

interface Alert {
  id: string
  alert_type: AlertType
  title: string
  message: string
  is_read: boolean
  recipients: Record<string, unknown> | null
  channel: string
  created_at: string
  triggered_by: string | null
  related_record_id: string | null
  related_table: string | null
  severity?: number | null
  gps_lat?: number | null
  gps_lng?: number | null
}

// ── Alert status helpers ────────────────────────────────────────
function getStatus(a: Alert): 'new' | 'acknowledged' | 'resolved' {
  if (!a.is_read) return 'new'
  if (a.recipients && typeof a.recipients.resolved_at === 'string') return 'resolved'
  return 'acknowledged'
}

function formatRelatedTable(table: string | null): string {
  if (!table) return ''
  if (table === 'citizen_science_reports') return 'Park Incidents'
  return table.replace(/_/g, ' ')
}

function getEmailStatusBadge(status: unknown): { label: string; color: string; bg: string } | null {
  if (status === 'sent') {
    return { label: 'Email Dispatched', color: '#22c55e', bg: 'rgba(34,197,94,0.12)' }
  }
  if (status === 'queued_no_provider') {
    return { label: 'In-App Active · Configure Email Key', color: '#f59e0b', bg: 'rgba(245,158,11,0.12)' }
  }
  if (status === 'disabled') {
    return { label: 'Email Routing Paused', color: '#94a3b8', bg: 'rgba(148,163,184,0.12)' }
  }
  if (status === 'failed') {
    return { label: 'Email Delivery Failed', color: '#ef4444', bg: 'rgba(239,68,68,0.12)' }
  }
  return null
}

// ── Alert type config ───────────────────────────────────────────
const TYPE_CONFIG: Record<AlertType, { label: string; color: string; bg: string; border: string; svgPath: string }> = {
  severity_high:     { label: 'Priority Incident', color: '#ef4444', bg: 'rgba(239,68,68,0.08)',   border: 'rgba(239,68,68,0.25)',   svgPath: 'M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0zM12 9v4m0 4h.01' },
  heritage_critical: { label: 'Heritage Critical', color: '#f97316', bg: 'rgba(249,115,22,0.08)',  border: 'rgba(249,115,22,0.25)',  svgPath: 'M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z' },
  patrol_incident:   { label: 'Park Incident',     color: '#4fb3e8', bg: 'rgba(79,179,232,0.08)',  border: 'rgba(79,179,232,0.25)',  svgPath: 'M12 22s-8-4.5-8-11.8A8 8 0 0 1 12 2a8 8 0 0 1 8 8.2c0 7.3-8 11.8-8 11.8z' },
  bleaching_alert:   { label: 'Bleaching Alert',   color: '#f59e0b', bg: 'rgba(245,158,11,0.08)',  border: 'rgba(245,158,11,0.25)',  svgPath: 'M12 2a10 10 0 0 1 10 10c0 5.5-4.5 10-10 10S2 17.5 2 12' },
  wq_exceedance:     { label: 'WQ Exceedance',     color: '#0891b2', bg: 'rgba(8,145,178,0.08)',   border: 'rgba(8,145,178,0.25)',   svgPath: 'M12 2.69l5.66 5.66a8 8 0 1 1-11.31 0z' },
  geofence_entry:    { label: 'Geofence Entry',    color: '#8b5cf6', bg: 'rgba(139,92,246,0.08)', border: 'rgba(139,92,246,0.25)', svgPath: 'M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z' },
  low_sync:          { label: 'Low Sync',          color: '#64748b', bg: 'rgba(100,116,139,0.08)', border: 'rgba(100,116,139,0.25)', svgPath: 'M1 6v16l7-4 8 4 7-4V2l-7 4-8-4-7 4zm7-4v16m8-20v16' },
}

const OFFICER_FILTER_OPTIONS: { id: OfficerFilter; label: string; color: string }[] = [
  { id: 'all', label: 'All Officers', color: 'var(--teal)' },
  { id: 'heritage_manager', label: 'Desley · Heritage', color: '#f59e0b' },
  { id: 'harbour_master', label: 'Edward · Harbour Master', color: '#6366f1' },
  { id: 'duty_manager', label: 'Duty Park Manager', color: '#0d9488' },
]

function ProcedureCard({ proc, compact = false }: { proc: IncidentResponseProcedure; compact?: boolean }) {
  return (
    <div
      style={{
        background: 'var(--surface)',
        border: `1px solid ${proc.badgeColor}44`,
        borderLeft: `4px solid ${proc.badgeColor}`,
        borderRadius: '10px',
        padding: compact ? '12px 14px' : '16px 18px',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap', marginBottom: '6px' }}>
        <div style={{ fontSize: compact ? '0.8rem' : '0.92rem', fontWeight: 800, color: 'var(--text)' }}>
          {proc.title}
        </div>
        <span
          style={{
            fontSize: '0.62rem',
            fontWeight: 700,
            textTransform: 'uppercase',
            letterSpacing: '0.05em',
            padding: '2px 7px',
            borderRadius: '4px',
            background: `${proc.badgeColor}18`,
            color: proc.badgeColor,
            border: `1px solid ${proc.badgeColor}40`,
          }}
        >
          Formal SOP
        </span>
      </div>
      <div style={{ fontSize: '0.73rem', color: 'var(--text-muted)', marginBottom: '10px' }}>
        <strong style={{ color: 'var(--text)' }}>Lead Authority:</strong> {proc.leadAuthority}
        <br />
        <strong style={{ color: 'var(--text)' }}>NPA Role:</strong> {proc.npaRole}
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
        {proc.steps.map((s) => (
          <div
            key={s.step}
            style={{
              background: 'var(--surface2)',
              border: '1px solid var(--border)',
              borderRadius: '7px',
              padding: '9px 11px',
              display: 'flex',
              gap: '10px',
              alignItems: 'flex-start',
            }}
          >
            <span
              style={{
                width: '22px',
                height: '22px',
                borderRadius: '50%',
                background: `${proc.badgeColor}20`,
                color: proc.badgeColor,
                fontSize: '0.72rem',
                fontWeight: 800,
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              {s.step}
            </span>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '6px', flexWrap: 'wrap', marginBottom: '2px' }}>
                <span style={{ fontSize: '0.76rem', fontWeight: 700, color: 'var(--text)' }}>{s.title}</span>
                <span style={{ fontSize: '0.62rem', fontWeight: 700, color: proc.badgeColor }}>{s.owner}</span>
              </div>
              <div style={{ fontSize: '0.72rem', color: 'var(--text-dim)', lineHeight: 1.45 }}>{s.detail}</div>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

export default function AlertsPage() {
  const { isPhone, isTablet } = useDevice()
  const [section, setSection] = useState<PageSection>('alerts')
  const [alerts, setAlerts] = useState<Alert[]>([])
  const [loading, setLoading] = useState(true)
  const [filter, setFilter] = useState<FilterTab>('new')
  const [officerFilter, setOfficerFilter] = useState<OfficerFilter>('all')
  const [expandedSopId, setExpandedSopId] = useState<string | null>(null)
  const [acting, setActing] = useState<string | null>(null)
  const [flash, setFlash] = useState<{ id: string; type: 'ack' | 'res' } | null>(null)
  const [liveAlert, setLiveAlert] = useState<string | null>(null)

  // Routing Config State (managers only)
  const [userRole, setUserRole] = useState<UserRole | null>(null)
  const [rules, setRules] = useState<OfficerRoutingRule[]>(DEFAULT_ROUTING_RULES)
  const [routingMeta, setRoutingMeta] = useState<{ updatedAt: string | null; updatedBy: string | null }>({
    updatedAt: null,
    updatedBy: null,
  })
  const [emailProviderConfigured, setEmailProviderConfigured] = useState<boolean>(false)
  const [routingLoading, setRoutingLoading] = useState(false)
  const [routingSaving, setRoutingSaving] = useState(false)
  const [routingError, setRoutingError] = useState<string | null>(null)
  const [routingSaved, setRoutingSaved] = useState<string | null>(null)

  const canManageRouting = userRole !== null && MANAGER_ROLES.includes(userRole)

  // ── Detect effective role ─────────────────────────────────────
  useEffect(() => {
    async function loadRole() {
      const sb = createClient()
      const { data: { user } } = await sb.auth.getUser()
      if (!user) return
      const { data: profile } = await sb.from('profiles').select('role').eq('id', user.id).single()
      const effective = resolveEffectiveRole(profile?.role, user.app_metadata)
      setUserRole(effective)
    }
    loadRole()
  }, [])

  // ── Fetch routing config when manager ─────────────────────────
  const fetchRoutingConfig = useCallback(async () => {
    if (!canManageRouting) return
    setRoutingLoading(true)
    setRoutingError(null)
    try {
      const res = await fetch('/api/admin/notification-routing', { cache: 'no-store' })
      if (!res.ok) {
        const j = await res.json().catch(() => ({}))
        setRoutingError(j.error || 'Unable to load notification routing rules.')
      } else {
        const j = await res.json()
        if (Array.isArray(j.config?.rules)) {
          setRules(j.config.rules)
          setRoutingMeta({
            updatedAt: j.config.updatedAt ?? null,
            updatedBy: j.config.updatedBy ?? null,
          })
        }
        setEmailProviderConfigured(Boolean(j.emailProviderConfigured))
      }
    } catch {
      setRoutingError('Network error while loading notification routing settings.')
    } finally {
      setRoutingLoading(false)
    }
  }, [canManageRouting])

  useEffect(() => {
    if (canManageRouting) fetchRoutingConfig()
  }, [canManageRouting, fetchRoutingConfig])

  // ── Fetch Alerts ──────────────────────────────────────────────
  const fetchAlerts = useCallback(async () => {
    const sb = createClient()
    const { data, error } = await sb
      .from('alerts')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(100)
    if (!error && data) {
      setAlerts(data as Alert[])
    }
    setLoading(false)
  }, [])

  // ── Realtime ──────────────────────────────────────────────────
  useEffect(() => {
    fetchAlerts()
    const sb = createClient()
    const ch = sb
      .channel('alerts-live')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'alerts' }, (payload) => {
        if (payload.eventType === 'INSERT') {
          const a = payload.new as Alert
          setAlerts((p) => (p.some((x) => x.id === a.id) ? p : [a, ...p]))
          setLiveAlert(a.title)
          setTimeout(() => setLiveAlert(null), 6000)
        } else if (payload.eventType === 'UPDATE') {
          setAlerts((p) => p.map((a) => (a.id === (payload.new as Alert).id ? (payload.new as Alert) : a)))
          fetchAlerts()
        }
      })
      .subscribe()
    return () => {
      sb.removeChannel(ch)
    }
  }, [fetchAlerts])

  // ── Alert Actions ─────────────────────────────────────────────
  async function acknowledge(id: string) {
    setActing(id)
    const sb = createClient()
    const { data: { user } } = await sb.auth.getUser()
    const existing = alerts.find((a) => a.id === id)?.recipients ?? {}
    await sb
      .from('alerts')
      .update({
        is_read: true,
        recipients: { ...existing, acknowledged_at: new Date().toISOString(), acknowledged_by: user?.id ?? 'unknown' },
      })
      .eq('id', id)
    await audit.alertAcknowledged(id, alerts.find((a) => a.id === id)?.title ?? 'Alert')
    setFlash({ id, type: 'ack' })
    setTimeout(() => setFlash(null), 2000)
    setActing(null)
    fetchAlerts()
  }

  async function resolve(id: string) {
    setActing(id)
    const sb = createClient()
    const { data: { session } } = await sb.auth.getSession()
    const res = await fetch('/api/alerts/resolve', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(session?.access_token ? { Authorization: `Bearer ${session.access_token}` } : {}),
      },
      body: JSON.stringify({ id }),
    })
    if (!res.ok) {
      const { data: { user } } = await sb.auth.getUser()
      const existing = alerts.find((a) => a.id === id)?.recipients ?? {}
      await sb
        .from('alerts')
        .update({
          is_read: true,
          recipients: { ...existing, resolved_at: new Date().toISOString(), resolved_by: user?.id ?? 'unknown' },
        })
        .eq('id', id)
      await audit.alertResolved(id, alerts.find((a) => a.id === id)?.title ?? 'Alert')
    }
    setFlash({ id, type: 'res' })
    setTimeout(() => setFlash(null), 2000)
    setActing(null)
    fetchAlerts()
  }

  async function reopen(id: string) {
    setActing(id)
    const sb = createClient()
    const existing = { ...(alerts.find((a) => a.id === id)?.recipients ?? {}) }
    delete existing.acknowledged_at
    delete existing.acknowledged_by
    delete existing.resolved_at
    delete existing.resolved_by
    await sb.from('alerts').update({ is_read: false, recipients: existing }).eq('id', id)
    setActing(null)
    fetchAlerts()
  }

  // ── Routing Rule Editing ──────────────────────────────────────
  function updateRule(id: OfficerRoutingRuleId, patch: Partial<OfficerRoutingRule>) {
    setRules((prev) => prev.map((r) => (r.id === id ? { ...r, ...patch } : r)))
    setRoutingSaved(null)
    setRoutingError(null)
  }

  async function saveRoutingRules(e: React.FormEvent) {
    e.preventDefault()
    setRoutingSaving(true)
    setRoutingError(null)
    setRoutingSaved(null)
    try {
      const res = await fetch('/api/admin/notification-routing', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rules }),
      })
      const json = await res.json().catch(() => ({}))
      if (!res.ok) {
        setRoutingError(json.error || 'Failed to save notification routing rules.')
      } else {
        if (Array.isArray(json.config?.rules)) {
          setRules(json.config.rules)
          setRoutingMeta({
            updatedAt: json.config.updatedAt ?? null,
            updatedBy: json.config.updatedBy ?? null,
          })
        }
        setEmailProviderConfigured(Boolean(json.emailProviderConfigured))
        setRoutingSaved('Officer notification routing saved and active for new Park Incidents.')
      }
    } catch {
      setRoutingError('Network error while saving notification routing rules.')
    } finally {
      setRoutingSaving(false)
    }
  }

  // ── Filter Alerts ─────────────────────────────────────────────
  const displayed = alerts.filter((a) => {
    const s = getStatus(a)
    if (filter === 'new' && s !== 'new') return false
    if (filter === 'acknowledged' && s !== 'acknowledged') return false
    if (filter === 'resolved' && s !== 'resolved') return false
    if (officerFilter !== 'all') {
      const assigned = a.recipients && typeof a.recipients.assigned_officer_id === 'string'
        ? a.recipients.assigned_officer_id
        : null
      if (assigned !== officerFilter) return false
    }
    return true
  })

  const counts = {
    all: alerts.length,
    new: alerts.filter((a) => getStatus(a) === 'new').length,
    acknowledged: alerts.filter((a) => getStatus(a) === 'acknowledged').length,
    resolved: alerts.filter((a) => getStatus(a) === 'resolved').length,
  }

  const TAB_COLOR: Record<FilterTab, string> = {
    all: 'var(--text-muted)',
    new: '#ef4444',
    acknowledged: '#f59e0b',
    resolved: '#22c55e',
  }

  const fieldInputStyle: React.CSSProperties = {
    width: '100%',
    padding: '8px 11px',
    borderRadius: '7px',
    border: '1px solid var(--border)',
    background: 'var(--surface2)',
    color: 'var(--text)',
    fontSize: '0.82rem',
    fontFamily: 'inherit',
    outline: 'none',
  }

  // ── Render ────────────────────────────────────────────────────
  return (
    <div className="app-page" style={{ maxWidth: '960px' }}>
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: '18px', flexWrap: 'wrap', gap: '10px' }}>
        <div style={{ minWidth: 0, flex: '1 1 240px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '4px', flexWrap: 'wrap' }}>
            <h1 style={{ fontSize: isPhone ? '1.25rem' : '1.4rem', fontWeight: 800, color: 'var(--text)', letterSpacing: '-0.02em' }}>
              Alerts &amp; Officer Routing
            </h1>
            {counts.new > 0 && (
              <span style={{ background: '#ef4444', color: '#fff', fontSize: '0.65rem', fontWeight: 800, padding: '2px 8px', borderRadius: '10px', letterSpacing: '0.04em' }}>
                {counts.new} NEW
              </span>
            )}
          </div>
          <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
            FR-ALERT-01 · Automated Park Incident notifications · Heritage (Desley), Harbour Master (Edward) &amp; Park Operations
          </p>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.65rem', fontWeight: 700, color: 'var(--teal)', textTransform: 'uppercase', letterSpacing: '0.06em', flexShrink: 0 }}>
          <span style={{ width: '6px', height: '6px', borderRadius: '50%', background: 'var(--teal)', display: 'inline-block', animation: 'livePulse 2s ease-in-out infinite' }} />
          Live
        </div>
      </div>

      {/* Top Section Switcher */}
      <div
        role="tablist"
        aria-label="Alerts Workspace Sections"
        style={{
          display: 'grid',
          gridTemplateColumns: isPhone ? '1fr' : 'repeat(3, 1fr)',
          gap: '6px',
          marginBottom: '18px',
          padding: '5px',
          background: 'var(--surface)',
          border: '1px solid var(--border)',
          borderRadius: '10px',
        }}
      >
        {[
          { id: 'alerts' as PageSection, label: `Live Alerts (${counts.new} new)`, Icon: Bell },
          { id: 'routing' as PageSection, label: 'Officer Email Routing', Icon: Sliders },
          { id: 'sops' as PageSection, label: 'Oil Spill & Grounding SOPs', Icon: BookOpen },
        ].map(({ id, label, Icon }) => {
          const active = section === id
          return (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setSection(id)}
              className="touch-btn"
              style={{
                padding: '9px 12px',
                borderRadius: '7px',
                border: active ? '1px solid rgba(13,148,136,0.45)' : '1px solid transparent',
                background: active ? 'rgba(13,148,136,0.12)' : 'transparent',
                color: active ? 'var(--teal)' : 'var(--text-muted)',
                fontSize: '0.78rem',
                fontWeight: active ? 700 : 500,
                cursor: 'pointer',
                fontFamily: 'inherit',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '7px',
              }}
            >
              <Icon size={14} />
              <span>{label}</span>
            </button>
          )
        })}
      </div>

      {/* Live alert banner */}
      {liveAlert && (
        <div style={{ background: 'rgba(239,68,68,0.08)', border: '1px solid rgba(239,68,68,0.3)', borderRadius: '8px', padding: '10px 16px', marginBottom: '16px', display: 'flex', alignItems: 'center', gap: '10px', animation: 'fadeIn 0.3s ease' }}>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#ef4444" strokeWidth="2"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0zM12 9v4m0 4h.01" /></svg>
          <span style={{ fontSize: '0.8rem', fontWeight: 600, color: '#fca5a5' }}>New alert: {liveAlert}</span>
        </div>
      )}

      {/* ============================================================ */}
      {/* SECTION 1: LIVE ALERTS FEED                                  */}
      {/* ============================================================ */}
      {section === 'alerts' && (
        <>
          {/* Status filter tabs */}
          <div style={{ display: isPhone ? 'grid' : 'flex', gridTemplateColumns: isPhone ? '1fr 1fr' : undefined, gap: '4px', marginBottom: '10px', background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: '8px', padding: '4px' }}>
            {(['new', 'acknowledged', 'resolved', 'all'] as FilterTab[]).map((tab) => (
              <button
                key={tab}
                onClick={() => setFilter(tab)}
                className="touch-btn"
                style={{
                  flex: 1,
                  padding: '8px 6px',
                  borderRadius: '5px',
                  border: 'none',
                  cursor: 'pointer',
                  fontSize: '0.75rem',
                  fontWeight: filter === tab ? 700 : 400,
                  background: filter === tab ? 'var(--surface2)' : 'transparent',
                  color: filter === tab ? TAB_COLOR[tab] : 'var(--text-muted)',
                  transition: 'all 150ms',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '6px',
                }}
              >
                {tab.charAt(0).toUpperCase() + tab.slice(1)}
                <span style={{ background: filter === tab ? `${TAB_COLOR[tab]}20` : 'transparent', border: filter === tab ? `1px solid ${TAB_COLOR[tab]}40` : 'none', borderRadius: '4px', padding: '0 5px', fontSize: '0.65rem', fontWeight: 700, color: filter === tab ? TAB_COLOR[tab] : 'var(--text-muted)' }}>
                  {counts[tab]}
                </span>
              </button>
            ))}
          </div>

          {/* Officer routing filter strip */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap', marginBottom: '16px' }}>
            <span style={{ fontSize: '0.68rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em', marginRight: '2px' }}>
              Routed Officer:
            </span>
            {OFFICER_FILTER_OPTIONS.map((opt) => {
              const active = officerFilter === opt.id
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setOfficerFilter(opt.id)}
                  style={{
                    padding: '5px 10px',
                    borderRadius: '6px',
                    border: active ? `1px solid ${opt.color}` : '1px solid var(--border)',
                    background: active ? `${opt.color}18` : 'var(--surface)',
                    color: active ? opt.color : 'var(--text-dim)',
                    fontSize: '0.72rem',
                    fontWeight: active ? 700 : 500,
                    cursor: 'pointer',
                    fontFamily: 'inherit',
                  }}
                >
                  {opt.label}
                </button>
              )
            })}
          </div>

          {loading && (
            <div style={{ textAlign: 'center', padding: '40px', color: 'var(--text-muted)', fontSize: '0.85rem' }}>
              Loading alerts…
            </div>
          )}

          {!loading && displayed.length === 0 && (
            <div style={{ textAlign: 'center', padding: '48px 24px', background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: '10px', color: 'var(--text-muted)' }}>
              <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" style={{ display: 'block', margin: '0 auto 12px', opacity: 0.4 }}><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9M13.73 21a2 2 0 0 1-3.46 0" /></svg>
              <div style={{ fontWeight: 600, marginBottom: '4px', fontSize: '0.9rem' }}>
                No {filter === 'all' ? '' : filter} alerts{officerFilter !== 'all' ? ' for this officer' : ''}
              </div>
              <div style={{ fontSize: '0.78rem' }}>
                New Park Incidents automatically route in-app and email alerts to the responsible officer.
              </div>
            </div>
          )}

          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            {displayed.map((a) => {
              const cfg = TYPE_CONFIG[a.alert_type] ?? TYPE_CONFIG.low_sync
              const status = getStatus(a)
              const isActing = acting === a.id
              const isFlash = flash?.id === a.id
              const recObj = a.recipients && typeof a.recipients === 'object' ? a.recipients : null
              const sev = recObj && 'severity' in recObj ? Number(recObj.severity) : a.severity
              const gpsLat = typeof a.gps_lat === 'number' ? a.gps_lat : (recObj && typeof recObj.gps_lat === 'number' ? recObj.gps_lat : null)
              const gpsLng = typeof a.gps_lng === 'number' ? a.gps_lng : (recObj && typeof recObj.gps_lng === 'number' ? recObj.gps_lng : null)
              const assignedName = recObj && typeof recObj.assigned_officer_name === 'string' ? recObj.assigned_officer_name : null
              const assignedRole = recObj && typeof recObj.assigned_officer_role === 'string' ? recObj.assigned_officer_role : null
              const assignedId = recObj && typeof recObj.assigned_officer_id === 'string' ? recObj.assigned_officer_id : null
              const officerColor = assignedId === 'harbour_master' ? '#6366f1' : assignedId === 'heritage_manager' ? '#f59e0b' : '#0d9488'
              const emailBadge = getEmailStatusBadge(recObj?.email_dispatch_status)
              const incidentTypeStr = recObj && typeof recObj.incident_type === 'string' ? recObj.incident_type : null
              const procedureIdStr = recObj && typeof recObj.procedure_id === 'string' ? recObj.procedure_id : null
              const procedure =
                procedureIdStr === 'oil_spill'
                  ? OIL_SPILL_PROCEDURE
                  : procedureIdStr === 'boat_grounding'
                    ? BOAT_GROUNDING_PROCEDURE
                    : getIncidentProcedure(incidentTypeStr)
              const sopOpen = expandedSopId === a.id
              const ackAt = recObj && typeof recObj.acknowledged_at === 'string' ? recObj.acknowledged_at : null
              const resAt = recObj && typeof recObj.resolved_at === 'string' ? recObj.resolved_at : null

              return (
                <div
                  key={a.id}
                  style={{
                    background: isFlash ? (flash?.type === 'ack' ? 'rgba(245,158,11,0.05)' : 'rgba(34,197,94,0.05)') : cfg.bg,
                    border: `1px solid ${isFlash ? (flash?.type === 'ack' ? 'rgba(245,158,11,0.4)' : 'rgba(34,197,94,0.4)') : cfg.border}`,
                    borderRadius: '10px',
                    padding: '16px 18px',
                    transition: 'all 300ms',
                    opacity: status === 'resolved' ? 0.7 : 1,
                    borderLeft: `4px solid ${cfg.color}`,
                  }}
                >
                  <div style={{ display: 'flex', gap: '12px', alignItems: 'flex-start' }}>
                    <div style={{ width: '34px', height: '34px', borderRadius: '8px', background: `${cfg.color}18`, border: `1px solid ${cfg.color}30`, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, marginTop: '1px' }}>
                      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke={cfg.color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <path d={cfg.svgPath} />
                      </svg>
                    </div>

                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '10px', marginBottom: '4px' }}>
                        <div style={{ flex: 1 }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap', marginBottom: '4px' }}>
                            <span style={{ fontSize: '0.64rem', fontWeight: 700, letterSpacing: '0.06em', textTransform: 'uppercase', padding: '1px 7px', borderRadius: '3px', background: `${cfg.color}15`, border: `1px solid ${cfg.color}30`, color: cfg.color }}>
                              {cfg.label}
                            </span>
                            {sev ? (
                              <span style={{ fontSize: '0.64rem', fontWeight: 700, padding: '1px 6px', borderRadius: '3px', background: 'rgba(239,68,68,0.12)', border: '1px solid rgba(239,68,68,0.3)', color: '#ef4444' }}>
                                Severity {sev}/5
                              </span>
                            ) : null}
                            {assignedName && (
                              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: '0.64rem', fontWeight: 700, padding: '1px 7px', borderRadius: '3px', background: `${officerColor}18`, border: `1px solid ${officerColor}40`, color: officerColor }}>
                                <UserCheck size={10} />
                                {assignedName}{assignedRole ? ` · ${assignedRole}` : ''}
                              </span>
                            )}
                            {emailBadge && (
                              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: '0.62rem', fontWeight: 700, padding: '1px 7px', borderRadius: '3px', background: emailBadge.bg, color: emailBadge.color }}>
                                <Mail size={10} />
                                {emailBadge.label}
                              </span>
                            )}
                            {status === 'new' && <span style={{ fontSize: '0.6rem', fontWeight: 700, color: '#ef4444', background: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.3)', padding: '1px 6px', borderRadius: '3px' }}>NEW</span>}
                            {status === 'acknowledged' && <span style={{ fontSize: '0.6rem', fontWeight: 700, color: '#f59e0b', background: 'rgba(245,158,11,0.1)', border: '1px solid rgba(245,158,11,0.3)', padding: '1px 6px', borderRadius: '3px' }}>ACK</span>}
                            {status === 'resolved' && <span style={{ fontSize: '0.6rem', fontWeight: 700, color: '#22c55e', background: 'rgba(34,197,94,0.1)', border: '1px solid rgba(34,197,94,0.3)', padding: '1px 6px', borderRadius: '3px' }}>RESOLVED</span>}
                          </div>
                          <div style={{ fontSize: '0.9rem', fontWeight: 700, color: 'var(--text)', marginBottom: '4px' }}>{a.title}</div>
                          <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', lineHeight: 1.5 }}>{a.message}</div>
                        </div>

                        <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)', flexShrink: 0, textAlign: 'right' }}>
                          {new Date(a.created_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}
                          <br />
                          {new Date(a.created_at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}
                        </div>
                      </div>

                      {/* Meta info */}
                      <div style={{ display: 'flex', gap: '12px', marginTop: '8px', marginBottom: '10px', flexWrap: 'wrap' }}>
                        {gpsLat !== null && gpsLng !== null && (
                          <span style={{ fontSize: '0.68rem', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '4px' }}>
                            <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M12 22s-8-4.5-8-11.8A8 8 0 0 1 12 2a8 8 0 0 1 8 8.2c0 7.3-8 11.8-8 11.8z" /><circle cx="12" cy="10" r="3" /></svg>
                            {gpsLat.toFixed(4)}°N, {gpsLng.toFixed(4)}°W
                          </span>
                        )}
                        {a.related_table && a.related_table !== '__resolved__' && (
                          <span style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>
                            Source: {formatRelatedTable(a.related_table)}
                          </span>
                        )}
                        {status === 'acknowledged' && ackAt && (
                          <span style={{ fontSize: '0.68rem', color: '#f59e0b' }}>
                            Acknowledged {new Date(ackAt).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}
                          </span>
                        )}
                        {status === 'resolved' && resAt && (
                          <span style={{ fontSize: '0.68rem', color: '#22c55e' }}>
                            Resolved {new Date(resAt).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}
                          </span>
                        )}
                      </div>

                      {/* Action buttons + optional SOP toggle */}
                      <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
                        {status === 'new' && (
                          <>
                            <button
                              onClick={() => acknowledge(a.id)}
                              disabled={isActing}
                              className="touch-btn"
                              style={{ padding: isPhone || isTablet ? '9px 14px' : '6px 14px', flex: isPhone ? '1 1 120px' : undefined, justifyContent: 'center', background: 'rgba(245,158,11,0.1)', border: '1px solid rgba(245,158,11,0.35)', borderRadius: '6px', cursor: isActing ? 'not-allowed' : 'pointer', fontSize: '0.75rem', fontWeight: 600, color: '#f59e0b', transition: 'all 150ms', display: 'flex', alignItems: 'center', gap: '5px' }}
                            >
                              <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><polyline points="20 6 9 17 4 12" /></svg>
                              {isActing ? 'Working…' : 'Acknowledge'}
                            </button>
                            <button
                              onClick={() => resolve(a.id)}
                              disabled={isActing}
                              className="touch-btn"
                              style={{ padding: isPhone || isTablet ? '9px 14px' : '6px 14px', flex: isPhone ? '1 1 120px' : undefined, justifyContent: 'center', background: 'rgba(34,197,94,0.08)', border: '1px solid rgba(34,197,94,0.3)', borderRadius: '6px', cursor: isActing ? 'not-allowed' : 'pointer', fontSize: '0.75rem', fontWeight: 600, color: '#22c55e', transition: 'all 150ms', display: 'flex', alignItems: 'center', gap: '5px' }}
                            >
                              <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><circle cx="12" cy="12" r="10" /><line x1="12" y1="8" x2="12" y2="12" /><line x1="12" y1="16" x2="12.01" y2="16" /></svg>
                              {isActing ? 'Working…' : 'Mark Resolved'}
                            </button>
                          </>
                        )}
                        {status === 'acknowledged' && (
                          <>
                            <button
                              onClick={() => resolve(a.id)}
                              disabled={isActing}
                              className="touch-btn"
                              style={{ padding: isPhone || isTablet ? '9px 14px' : '6px 14px', flex: isPhone ? '1 1 120px' : undefined, background: 'rgba(34,197,94,0.08)', border: '1px solid rgba(34,197,94,0.3)', borderRadius: '6px', cursor: isActing ? 'not-allowed' : 'pointer', fontSize: '0.75rem', fontWeight: 600, color: '#22c55e', transition: 'all 150ms' }}
                            >
                              {isActing ? 'Working…' : 'Mark Resolved'}
                            </button>
                            <button
                              onClick={() => reopen(a.id)}
                              disabled={isActing}
                              className="touch-btn"
                              style={{ padding: isPhone || isTablet ? '9px 14px' : '6px 12px', background: 'transparent', border: '1px solid var(--border)', borderRadius: '6px', cursor: isActing ? 'not-allowed' : 'pointer', fontSize: '0.72rem', color: 'var(--text-muted)' }}
                            >
                              Reopen
                            </button>
                          </>
                        )}
                        {status === 'resolved' && (
                          <button
                            onClick={() => reopen(a.id)}
                            disabled={isActing}
                            className="touch-btn"
                            style={{ padding: isPhone || isTablet ? '9px 14px' : '5px 12px', background: 'transparent', border: '1px solid var(--border)', borderRadius: '6px', cursor: isActing ? 'not-allowed' : 'pointer', fontSize: '0.72rem', color: 'var(--text-muted)' }}
                          >
                            Reopen
                          </button>
                        )}

                        {procedure && (
                          <button
                            type="button"
                            onClick={() => setExpandedSopId(sopOpen ? null : a.id)}
                            className="touch-btn"
                            style={{
                              padding: isPhone || isTablet ? '9px 12px' : '6px 11px',
                              borderRadius: '6px',
                              border: `1px solid ${procedure.badgeColor}45`,
                              background: `${procedure.badgeColor}14`,
                              color: procedure.badgeColor,
                              fontSize: '0.72rem',
                              fontWeight: 700,
                              cursor: 'pointer',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '5px',
                              fontFamily: 'inherit',
                            }}
                          >
                            <ShieldAlert size={12} />
                            {sopOpen ? 'Hide Response SOP' : 'View Response SOP'}
                            {sopOpen ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
                          </button>
                        )}
                      </div>

                      {procedure && sopOpen && (
                        <div style={{ marginTop: '12px' }}>
                          <ProcedureCard proc={procedure} compact />
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        </>
      )}

      {/* ============================================================ */}
      {/* SECTION 2: CONFIGURABLE OFFICER EMAIL ROUTING                */}
      {/* ============================================================ */}
      {section === 'routing' && (
        <div>
          {!canManageRouting ? (
            <div className="card" style={{ padding: '24px', textAlign: 'center' }}>
              <AlertTriangle size={24} style={{ color: '#f59e0b', margin: '0 auto 10px' }} />
              <div style={{ fontSize: '0.92rem', fontWeight: 700, color: 'var(--text)', marginBottom: '4px' }}>
                Manager Access Required
              </div>
              <p style={{ fontSize: '0.78rem', color: 'var(--text-muted)', margin: 0 }}>
                Only System Admins, Park Managers, and the Harbour Master can edit automated officer email routing rules.
              </p>
            </div>
          ) : (
            <form onSubmit={saveRoutingRules} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              {/* Outbound Email Delivery Status Banner */}
              <div
                className="card"
                style={{
                  padding: '13px 16px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '12px',
                  flexWrap: 'wrap',
                  borderLeft: `4px solid ${emailProviderConfigured ? '#22c55e' : '#f59e0b'}`,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flex: '1 1 280px' }}>
                  <Mail size={16} style={{ color: emailProviderConfigured ? '#22c55e' : '#f59e0b', flexShrink: 0 }} />
                  <div>
                    <div style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--text)' }}>
                      {emailProviderConfigured
                        ? 'Live Outbound Email Delivery Active'
                        : 'In-App Alerts Active · Outbound Email Standby'}
                    </div>
                    <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                      {emailProviderConfigured
                        ? 'Category-triggered Park Incidents dispatch real-time emails to the configured officer addresses below.'
                        : 'In-app officer routing is active now. Configure RESEND_API_KEY in server environment variables to send live emails.'}
                    </div>
                  </div>
                </div>
                {routingMeta.updatedAt && (
                  <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>
                    Updated {new Date(routingMeta.updatedAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}
                    {routingMeta.updatedBy ? ` by ${routingMeta.updatedBy}` : ''}
                  </div>
                )}
              </div>

              {routingError && (
                <div style={{ padding: '10px 14px', borderRadius: '8px', background: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.35)', color: '#ef4444', fontSize: '0.78rem', fontWeight: 600 }}>
                  {routingError}
                </div>
              )}

              {routingSaved && (
                <div style={{ padding: '10px 14px', borderRadius: '8px', background: 'rgba(34,197,94,0.1)', border: '1px solid rgba(34,197,94,0.35)', color: '#22c55e', fontSize: '0.78rem', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <CheckCircle2 size={15} />
                  <span>{routingSaved}</span>
                </div>
              )}

              {routingLoading ? (
                <div className="card" style={{ padding: '32px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.82rem' }}>
                  Loading routing configuration…
                </div>
              ) : (
                rules.map((rule) => (
                  <div
                    key={rule.id}
                    className="card"
                    style={{
                      padding: '16px 18px',
                      borderLeft: `4px solid ${rule.badgeColor}`,
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '12px',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px', flexWrap: 'wrap' }}>
                      <div>
                        <div style={{ fontSize: '0.88rem', fontWeight: 800, color: 'var(--text)' }}>
                          {rule.officerName} — <span style={{ color: rule.badgeColor }}>{rule.officerRole}</span>
                        </div>
                        <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: '2px' }}>
                          <strong>Triggers on:</strong> {rule.triggerSummary}
                        </div>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '14px', flexWrap: 'wrap' }}>
                        <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '0.74rem', fontWeight: 600, color: 'var(--text)', cursor: 'pointer' }}>
                          <input
                            type="checkbox"
                            checked={rule.inAppEnabled}
                            onChange={(e) => updateRule(rule.id, { inAppEnabled: e.target.checked })}
                            style={{ accentColor: rule.badgeColor, width: '15px', height: '15px', cursor: 'pointer' }}
                          />
                          In-App Alert
                        </label>
                        <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '0.74rem', fontWeight: 600, color: 'var(--text)', cursor: 'pointer' }}>
                          <input
                            type="checkbox"
                            checked={rule.emailEnabled}
                            onChange={(e) => updateRule(rule.id, { emailEnabled: e.target.checked })}
                            style={{ accentColor: rule.badgeColor, width: '15px', height: '15px', cursor: 'pointer' }}
                          />
                          Email Alert
                        </label>
                      </div>
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: isPhone ? '1fr' : '1fr 1fr 1.4fr', gap: '10px' }}>
                      <div>
                        <label style={{ display: 'block', fontSize: '0.66rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--text-muted)', marginBottom: '4px' }}>
                          Officer Name
                        </label>
                        <input
                          type="text"
                          value={rule.officerName}
                          onChange={(e) => updateRule(rule.id, { officerName: e.target.value })}
                          style={fieldInputStyle}
                          required
                        />
                      </div>
                      <div>
                        <label style={{ display: 'block', fontSize: '0.66rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--text-muted)', marginBottom: '4px' }}>
                          Role / Title
                        </label>
                        <input
                          type="text"
                          value={rule.officerRole}
                          onChange={(e) => updateRule(rule.id, { officerRole: e.target.value })}
                          style={fieldInputStyle}
                          required
                        />
                      </div>
                      <div>
                        <label style={{ display: 'block', fontSize: '0.66rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--text-muted)', marginBottom: '4px' }}>
                          Notification Email
                        </label>
                        <input
                          type="email"
                          value={rule.email}
                          onChange={(e) => updateRule(rule.id, { email: e.target.value })}
                          style={fieldInputStyle}
                          placeholder="officer@nationalparksantigua.com"
                          required={rule.emailEnabled}
                        />
                      </div>
                    </div>
                  </div>
                ))
              )}

              <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                <button
                  type="submit"
                  disabled={routingSaving || routingLoading}
                  className="touch-btn"
                  style={{
                    padding: '10px 20px',
                    borderRadius: '8px',
                    border: 'none',
                    background: routingSaving ? 'rgba(13,148,136,0.45)' : 'var(--teal)',
                    color: '#fff',
                    fontSize: '0.82rem',
                    fontWeight: 700,
                    cursor: routingSaving ? 'not-allowed' : 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '7px',
                    fontFamily: 'inherit',
                  }}
                >
                  <Save size={14} />
                  {routingSaving ? 'Saving Routing Rules…' : 'Save Officer Routing'}
                </button>
              </div>
            </form>
          )}
        </div>
      )}

      {/* ============================================================ */}
      {/* SECTION 3: FORMAL OIL SPILL & BOAT GROUNDING SOPs            */}
      {/* ============================================================ */}
      {section === 'sops' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <div className="card" style={{ padding: '14px 16px', fontSize: '0.78rem', color: 'var(--text-muted)', lineHeight: 1.55 }}>
            These standardized procedures govern inter-agency handoff between <strong style={{ color: 'var(--text)' }}>National Parks Authority (NPA)</strong> and <strong style={{ color: '#6366f1' }}>Edward (Harbour Master)</strong> whenever oil spills or vessel groundings are reported in English Harbour, Falmouth Harbour, or adjacent NDNP marine zones.
          </div>
          <ProcedureCard proc={OIL_SPILL_PROCEDURE} />
          <ProcedureCard proc={BOAT_GROUNDING_PROCEDURE} />
        </div>
      )}

      <style>{`
        @keyframes fadeIn { from { opacity:0; transform:translateY(-8px); } to { opacity:1; transform:translateY(0); } }
        @keyframes livePulse { 0%,100% { opacity:.5; } 50% { opacity:1; } }
      `}</style>
    </div>
  )
}
