'use client'

import { useState, useEffect, useCallback, useMemo } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { AnimatePresence, motion } from 'framer-motion'
import { createClient } from '@/lib/supabase/client'
import { useDevice } from '@/lib/device'
import {
  INCIDENT_CATEGORIES,
  getCategoryConfig,
  getIncidentProcedure,
  getIncidentTypeLabel,
  resolveIncidentCategory,
  type IncidentCategory,
} from '@/lib/incidents/categories'
import { getRoutingPreview } from '@/lib/incidents/routing'
import {
  CheckCircle2,
  XCircle,
  Clock,
  MapPin,
  Camera,
  Save,
  RotateCcw,
  X,
  ExternalLink,
  Loader2,
  SlidersHorizontal,
  WifiOff,
  FileText,
  AlertTriangle,
  Shield,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  Search,
  Waves,
  Trees,
  Landmark,
  Plus,
  FilterX,
  UserCheck,
  ShieldAlert,
  FishOff,
  Lock,
  MessageSquare,
} from 'lucide-react'

export interface PatrolLogItem {
  id: string
  ranger_id: string | null
  patrol_type: string
  sector: string | null
  start_lat?: number | null
  start_lng?: number | null
  start_time: string
  end_time?: string | null
  violations: number | null
  warnings: number | null
  fuel_used_l?: number | null
  vessel_id?: string | null
  profiles: { full_name: string | null } | null
}

export interface CSIncidentItem {
  id: string
  reporter_id: string | null
  report_type: string
  severity: number | null
  incident_type: string | null
  description: string | null
  photo_urls: string[] | null
  gps_lat: number | null
  gps_lng: number | null
  validation_status: 'pending' | 'approved' | 'accepted' | 'responded' | 'resolved' | 'rejected' | string
  validator_id: string | null
  validator_notes: string | null
  public_resolution_note?: string | null
  validated_at: string | null
  is_offline_sync: boolean | null
  created_at: string
  is_resolved?: boolean
}

interface PatrolDashboardClientProps {
  activePatrols: PatrolLogItem[]
  recentPatrols: PatrolLogItem[]
  initialIncidents: CSIncidentItem[]
  canReview: boolean
}

const SEVERITY_LABELS: Record<number, string> = {
  1: '1 — Low',
  2: '2 — Moderate',
  3: '3 — Significant',
  4: '4 — High',
  5: '5 — Critical',
}

const CATEGORY_ICONS: Record<IncidentCategory, typeof Waves> = {
  marine: Waves,
  terrestrial: Trees,
  heritage: Landmark,
}

function severityColor(s: number): string {
  if (s >= 4) return '#ef4444'
  if (s === 3) return '#f59e0b'
  return '#22c55e'
}

function isSafePhotoHref(url: string): boolean {
  try {
    const parsed = new URL(url)
    return parsed.protocol === 'https:'
  } catch {
    return false
  }
}

function statusMeta(
  status: string,
  isResolved?: boolean
): { label: string; color: string; bg: string; border: string } {
  if (status === 'responded') {
    return {
      label: 'Responded',
      color: '#10b981',
      bg: 'rgba(16,185,129,0.12)',
      border: 'rgba(16,185,129,0.32)',
    }
  }
  if ((isResolved || status === 'resolved') && status !== 'rejected') {
    return {
      label: 'Resolved',
      color: '#10b981',
      bg: 'rgba(16,185,129,0.12)',
      border: 'rgba(16,185,129,0.3)',
    }
  }
  if (status === 'approved' || status === 'accepted') {
    return {
      label: 'Accepted / Monitoring',
      color: '#0ea5e9',
      bg: 'rgba(14,165,233,0.12)',
      border: 'rgba(14,165,233,0.3)',
    }
  }
  if (status === 'rejected') {
    return {
      label: 'Rejected',
      color: '#ef4444',
      bg: 'rgba(239,68,68,0.12)',
      border: 'rgba(239,68,68,0.3)',
    }
  }
  return {
    label: 'Pending',
    color: '#f59e0b',
    bg: 'rgba(245,158,11,0.12)',
    border: 'rgba(245,158,11,0.3)',
  }
}

function isIncidentOngoing(item: CSIncidentItem): boolean {
  return (
    item.validation_status !== 'rejected' &&
    item.validation_status !== 'responded' &&
    item.validation_status !== 'resolved' &&
    !item.is_resolved
  )
}

function PatrolTypeBadge({ type }: { type: string }) {
  const map: Record<string, { color: string; bg: string }> = {
    boat: { color: '#4fb3e8', bg: 'rgba(79,179,232,0.12)' },
    foot: { color: '#22c55e', bg: 'rgba(34,197,94,0.12)' },
    drone: { color: '#8b5cf6', bg: 'rgba(139,92,246,0.12)' },
    vehicle: { color: '#f59e0b', bg: 'rgba(245,158,11,0.12)' },
  }
  const s = map[type] ?? { color: 'var(--text-muted)', bg: 'var(--surface2)' }
  return (
    <span
      style={{
        fontSize: '0.65rem',
        fontWeight: 700,
        letterSpacing: '0.06em',
        textTransform: 'uppercase',
        padding: '2px 8px',
        borderRadius: '3px',
        color: s.color,
        background: s.bg,
      }}
    >
      {type}
    </span>
  )
}

function CategoryBadge({ category }: { category: IncidentCategory }) {
  const cfg = getCategoryConfig(category)
  const Icon = CATEGORY_ICONS[category]
  return (
    <span
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: '4px',
        fontSize: '0.62rem',
        fontWeight: 700,
        letterSpacing: '0.05em',
        textTransform: 'uppercase',
        padding: '2px 7px',
        borderRadius: '4px',
        color: cfg.color,
        background: cfg.bg,
        border: `1px solid ${cfg.border}`,
        whiteSpace: 'nowrap',
      }}
    >
      <Icon size={10} />
      {cfg.label}
    </span>
  )
}

function Duration({ start, end }: { start: string; end?: string | null }) {
  const startMs = new Date(start).getTime()
  const endMs = end ? new Date(end).getTime() : Date.now()
  const mins = Math.max(0, Math.floor((endMs - startMs) / 60000))
  if (mins < 60) return <span>{mins}m</span>
  return (
    <span>
      {Math.floor(mins / 60)}h {mins % 60}m
    </span>
  )
}

type WorkspaceTab = 'patrols' | 'incidents' | 'illegal_fishing'
type StatusFilter = 'ongoing' | 'pending' | 'approved' | 'responded' | 'rejected' | 'all'
type CategoryFilter = 'all' | IncidentCategory
type SeverityFilter = 'all' | 'high_plus' | '5' | '4' | '3' | '2' | '1'
type DateRangeFilter = 'all' | 'today' | '7d' | '30d' | 'custom'
type SortField = 'date' | 'severity' | 'category'
type SortDir = 'desc' | 'asc'

export default function PatrolDashboardClient({
  activePatrols,
  recentPatrols,
  initialIncidents,
  canReview,
}: PatrolDashboardClientProps) {
  const { isPhone } = useDevice()
  const router = useRouter()

  // Dedicated workspace separation: Active Patrols vs Ongoing Incidents
  const [workspaceTab, setWorkspaceTab] = useState<WorkspaceTab>('incidents')

  const [incidents, setIncidents] = useState<CSIncidentItem[]>(initialIncidents)
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ongoing')
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>('all')
  const [severityFilter, setSeverityFilter] = useState<SeverityFilter>('all')
  const [dateRangeFilter, setDateRangeFilter] = useState<DateRangeFilter>('all')
  const [customStartDate, setCustomStartDate] = useState('')
  const [customEndDate, setCustomEndDate] = useState('')
  const [searchQuery, setSearchQuery] = useState('')
  const [sortField, setSortField] = useState<SortField>('date')
  const [sortDir, setSortDir] = useState<SortDir>('desc')

  const [selected, setSelected] = useState<CSIncidentItem | null>(null)
  const [quickActingId, setQuickActingId] = useState<string | null>(null)
  const [toast, setToast] = useState<{ text: string; type: 'success' | 'error' } | null>(null)

  // Modal form state
  const [editType, setEditType] = useState('')
  const [editSeverity, setEditSeverity] = useState<number>(3)
  const [editDescription, setEditDescription] = useState('')
  const [editLat, setEditLat] = useState('')
  const [editLng, setEditLng] = useState('')
  const [editNotes, setEditNotes] = useState('')
  const [editPublicNote, setEditPublicNote] = useState('')
  const [checkedSopSteps, setCheckedSopSteps] = useState<Record<number, boolean>>({})
  const [savingAction, setSavingAction] = useState<
    'save' | 'approved' | 'responded' | 'rejected' | 'pending' | 'escalate' | null
  >(null)
  const [modalError, setModalError] = useState<string | null>(null)

  useEffect(() => {
    setIncidents(initialIncidents)
  }, [initialIncidents])

  const showToast = useCallback((text: string, type: 'success' | 'error' = 'success') => {
    setToast({ text, type })
    setTimeout(() => setToast(null), 4000)
  }, [])

  // Realtime subscription to citizen_science_reports
  useEffect(() => {
    const sb = createClient()
    const channel = sb
      .channel('patrol-cs-incidents')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'citizen_science_reports' },
        (payload) => {
          if (payload.eventType === 'INSERT') {
            const row = payload.new as CSIncidentItem
            if (row.report_type !== 'environmental_incident') return
            setIncidents((prev) => (prev.some((x) => x.id === row.id) ? prev : [row, ...prev]))
          } else if (payload.eventType === 'UPDATE') {
            const row = payload.new as CSIncidentItem
            if (row.report_type !== 'environmental_incident') return
            setIncidents((prev) =>
              prev.map((x) => (x.id === row.id ? { ...x, ...row } : x))
            )
            setSelected((curr) => (curr && curr.id === row.id ? { ...curr, ...row } : curr))
          } else if (payload.eventType === 'DELETE') {
            const oldId = (payload.old as { id?: string })?.id
            if (oldId) {
              setIncidents((prev) => prev.filter((x) => x.id !== oldId))
            }
          }
        }
      )
      .subscribe()

    return () => {
      sb.removeChannel(channel)
    }
  }, [])

  const openReport = useCallback((item: CSIncidentItem) => {
    setSelected(item)
    setEditType(item.incident_type || 'coral_damage')
    setEditSeverity(typeof item.severity === 'number' ? item.severity : 3)
    setEditDescription(item.description || '')
    setEditLat(typeof item.gps_lat === 'number' ? String(item.gps_lat) : '')
    setEditLng(typeof item.gps_lng === 'number' ? String(item.gps_lng) : '')
    setEditNotes(item.validator_notes || '')
    setEditPublicNote(item.public_resolution_note || '')
    setCheckedSopSteps({})
    setModalError(null)
  }, [])

  useEffect(() => {
    if (!selected) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !savingAction) setSelected(null)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [selected, savingAction])

  async function submitUpdate(
    reportId: string,
    body: Record<string, unknown>,
    actionMode: 'save' | 'approved' | 'responded' | 'rejected' | 'pending' | 'escalate'
  ) {
    setSavingAction(actionMode)
    setModalError(null)
    try {
      const res = await fetch(`/api/reports/${reportId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      const json = await res.json()
      if (!res.ok || !json.report) {
        const msg = json.error || 'Failed to update report.'
        setModalError(msg)
        showToast(msg, 'error')
        setSavingAction(null)
        return
      }

      const updated = json.report as CSIncidentItem
      setIncidents((prev) =>
        prev.map((r) => (r.id === updated.id ? { ...r, ...updated } : r))
      )
      setSelected((curr) => (curr ? { ...curr, ...updated } : updated))
      if (typeof updated.severity === 'number') {
        setEditSeverity(updated.severity)
      }

      const labelMap = {
        save: 'Incident report details updated.',
        approved: 'Incident accepted and placed under active monitoring.',
        responded: 'Public resolution summary published and incident marked Responded.',
        rejected: 'Incident report rejected and closed internally.',
        pending: 'Incident report reopened to pending triage.',
        escalate: 'Incident escalated with high-severity alert dispatched.',
      }
      showToast(labelMap[actionMode], 'success')
      router.refresh()

      if (actionMode === 'responded' || actionMode === 'rejected') {
        setSelected(null)
      }
    } catch {
      setModalError('Network error while saving changes.')
      showToast('Network error while saving changes.', 'error')
    } finally {
      setSavingAction(null)
    }
  }

  async function handleQuickDecision(
    e: React.MouseEvent,
    item: CSIncidentItem,
    decision: 'approved' | 'rejected'
  ) {
    e.stopPropagation()
    if (!canReview) return
    setQuickActingId(item.id)
    try {
      const res = await fetch(`/api/reports/${item.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ validation_status: decision }),
      })
      const json = await res.json()
      if (!res.ok || !json.report) {
        showToast(json.error || 'Failed to update report status.', 'error')
        setQuickActingId(null)
        return
      }
      const updated = json.report as CSIncidentItem
      setIncidents((prev) =>
        prev.map((r) => (r.id === updated.id ? { ...r, ...updated } : r))
      )
      showToast(
        decision === 'approved' ? 'Incident verified & monitoring.' : 'Incident report rejected.',
        'success'
      )
      router.refresh()
    } catch {
      showToast('Network error while updating report.', 'error')
    } finally {
      setQuickActingId(null)
    }
  }

  function handleModalAction(
    mode: 'save' | 'approved' | 'responded' | 'rejected' | 'pending' | 'escalate'
  ) {
    if (!selected) return
    if (!editDescription.trim()) {
      setModalError('Description cannot be empty.')
      return
    }
    if (mode === 'responded' && !editPublicNote.trim()) {
      setModalError(
        'Please enter a sanitized Public Resolution Summary before marking this incident as Responded.'
      )
      return
    }
    const lat = editLat.trim() !== '' ? Number(editLat) : null
    const lng = editLng.trim() !== '' ? Number(editLng) : null
    if (lat !== null && (isNaN(lat) || lat < -90 || lat > 90)) {
      setModalError('Latitude must be a valid number between -90 and 90.')
      return
    }
    if (lng !== null && (isNaN(lng) || lng < -180 || lng > 180)) {
      setModalError('Longitude must be a valid number between -180 and 180.')
      return
    }

    const payload: Record<string, unknown> = {
      incident_type: editType,
      severity: mode === 'escalate' ? Math.max(4, editSeverity) : editSeverity,
      description: editDescription.trim(),
      validator_notes: editNotes.trim() || null,
      public_resolution_note: editPublicNote.trim() || null,
    }
    if (lat !== null) payload.gps_lat = lat
    if (lng !== null) payload.gps_lng = lng
    if (mode === 'escalate') {
      payload.escalate = true
    } else if (mode !== 'save') {
      payload.validation_status = mode
    }

    submitUpdate(selected.id, payload, mode)
  }

  function toggleSortColumn(field: SortField) {
    if (sortField === field) {
      setSortDir((prev) => (prev === 'desc' ? 'asc' : 'desc'))
    } else {
      setSortField(field)
      setSortDir(field === 'category' ? 'asc' : 'desc')
    }
  }

  function clearFilters() {
    setStatusFilter('ongoing')
    setCategoryFilter('all')
    setSeverityFilter('all')
    setDateRangeFilter('all')
    setCustomStartDate('')
    setCustomEndDate('')
    setSearchQuery('')
    setSortField('date')
    setSortDir('desc')
  }

  const hasActiveFilters =
    statusFilter !== 'ongoing' ||
    categoryFilter !== 'all' ||
    severityFilter !== 'all' ||
    dateRangeFilter !== 'all' ||
    searchQuery.trim() !== ''

  // Derived operational metrics
  const totalViolationsRecent = recentPatrols.reduce(
    (a, p) => a + (typeof p.violations === 'number' ? p.violations : 0),
    0
  )
  const totalWarningsRecent = recentPatrols.reduce(
    (a, p) => a + (typeof p.warnings === 'number' ? p.warnings : 0),
    0
  )

  const ongoingCount = useMemo(
    () => incidents.filter((r) => isIncidentOngoing(r)).length,
    [incidents]
  )
  const highSeverityOngoingCount = useMemo(
    () =>
      incidents.filter(
        (r) => isIncidentOngoing(r) && typeof r.severity === 'number' && r.severity >= 4
      ).length,
    [incidents]
  )
  const pendingCount = useMemo(
    () => incidents.filter((r) => r.validation_status === 'pending').length,
    [incidents]
  )
  const approvedCount = useMemo(
    () =>
      incidents.filter(
        (r) => r.validation_status === 'approved' || r.validation_status === 'accepted'
      ).length,
    [incidents]
  )
  const respondedCount = useMemo(
    () =>
      incidents.filter(
        (r) =>
          r.validation_status === 'responded' ||
          r.validation_status === 'resolved' ||
          Boolean(r.is_resolved)
      ).length,
    [incidents]
  )
  const rejectedCount = useMemo(
    () => incidents.filter((r) => r.validation_status === 'rejected').length,
    [incidents]
  )
  const illegalFishingIncidents = useMemo(
    () => incidents.filter((r) => r.incident_type === 'illegal_fishing'),
    [incidents]
  )
  const ongoingIllegalFishingCount = useMemo(
    () => illegalFishingIncidents.filter((r) => isIncidentOngoing(r)).length,
    [illegalFishingIncidents]
  )

  // Filtered and sorted complaints / incidents
  const filteredAndSortedIncidents = useMemo(() => {
    const now = new Date()
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()
    const q = searchQuery.trim().toLowerCase()

    const sourceList = workspaceTab === 'illegal_fishing' ? illegalFishingIncidents : incidents

    const filtered = sourceList.filter((r) => {
      // Status filter
      if (statusFilter === 'ongoing' && !isIncidentOngoing(r)) return false
      if (statusFilter === 'pending' && r.validation_status !== 'pending') return false
      if (
        statusFilter === 'approved' &&
        r.validation_status !== 'approved' &&
        r.validation_status !== 'accepted'
      ) {
        return false
      }
      if (
        statusFilter === 'responded' &&
        r.validation_status !== 'responded' &&
        r.validation_status !== 'resolved' &&
        !r.is_resolved
      ) {
        return false
      }
      if (statusFilter === 'rejected' && r.validation_status !== 'rejected') return false

      // Category filter (Marine / Terrestrial / Heritage)
      const cat = resolveIncidentCategory(r.incident_type, r.description)
      if (workspaceTab !== 'illegal_fishing' && categoryFilter !== 'all' && cat !== categoryFilter) {
        return false
      }

      // Severity filter
      const sev = typeof r.severity === 'number' ? r.severity : 0
      if (severityFilter === 'high_plus' && sev < 4) return false
      if (['1', '2', '3', '4', '5'].includes(severityFilter) && sev !== Number(severityFilter)) {
        return false
      }

      // Date range filter
      const createdMs = r.created_at ? new Date(r.created_at).getTime() : 0
      if (dateRangeFilter === 'today' && createdMs < startOfToday) return false
      if (dateRangeFilter === '7d' && createdMs < now.getTime() - 7 * 86400000) return false
      if (dateRangeFilter === '30d' && createdMs < now.getTime() - 30 * 86400000) return false
      if (dateRangeFilter === 'custom') {
        if (customStartDate) {
          const fromMs = new Date(`${customStartDate}T00:00:00`).getTime()
          if (createdMs < fromMs) return false
        }
        if (customEndDate) {
          const toMs = new Date(`${customEndDate}T23:59:59.999`).getTime()
          if (createdMs > toMs) return false
        }
      }

      // Text search
      if (q) {
        const subLabel = getIncidentTypeLabel(r.incident_type).toLowerCase()
        const desc = (r.description || '').toLowerCase()
        const idStr = r.id.toLowerCase()
        if (
          !subLabel.includes(q) &&
          !cat.includes(q) &&
          !desc.includes(q) &&
          !idStr.includes(q)
        ) {
          return false
        }
      }

      return true
    })

    // Sort by Date, Severity, or Category
    const sorted = [...filtered].sort((a, b) => {
      let cmp = 0
      if (sortField === 'date') {
        const ta = a.created_at ? new Date(a.created_at).getTime() : 0
        const tb = b.created_at ? new Date(b.created_at).getTime() : 0
        cmp = ta - tb
      } else if (sortField === 'severity') {
        const sa = typeof a.severity === 'number' ? a.severity : 0
        const sb = typeof b.severity === 'number' ? b.severity : 0
        cmp = sa - sb
        if (cmp === 0) {
          const ta = a.created_at ? new Date(a.created_at).getTime() : 0
          const tb = b.created_at ? new Date(b.created_at).getTime() : 0
          cmp = ta - tb
        }
      } else if (sortField === 'category') {
        const ca = resolveIncidentCategory(a.incident_type, a.description)
        const cb = resolveIncidentCategory(b.incident_type, b.description)
        cmp = ca.localeCompare(cb)
        if (cmp === 0) {
          const la = getIncidentTypeLabel(a.incident_type)
          const lb = getIncidentTypeLabel(b.incident_type)
          cmp = la.localeCompare(lb)
        }
      }
      return sortDir === 'asc' ? cmp : -cmp
    })

    return sorted
  }, [
    incidents,
    illegalFishingIncidents,
    workspaceTab,
    statusFilter,
    categoryFilter,
    severityFilter,
    dateRangeFilter,
    customStartDate,
    customEndDate,
    searchQuery,
    sortField,
    sortDir,
  ])

  const inputStyle: React.CSSProperties = {
    width: '100%',
    padding: '9px 12px',
    borderRadius: '8px',
    border: '1px solid var(--border)',
    background: 'var(--surface2)',
    color: 'var(--text)',
    fontSize: '0.82rem',
    fontFamily: 'inherit',
    outline: 'none',
  }

  const filterControlStyle: React.CSSProperties = {
    padding: '7px 10px',
    borderRadius: '7px',
    border: '1px solid var(--border)',
    background: 'var(--surface2)',
    color: 'var(--text)',
    fontSize: '0.76rem',
    fontWeight: 600,
    fontFamily: 'inherit',
    outline: 'none',
    cursor: 'pointer',
  }

  const labelStyle: React.CSSProperties = {
    display: 'block',
    fontSize: '0.68rem',
    fontWeight: 700,
    letterSpacing: '0.06em',
    textTransform: 'uppercase',
    color: 'var(--text-muted)',
    marginBottom: '6px',
  }

  const renderSortIcon = (field: SortField) => {
    if (sortField !== field) return <ArrowUpDown size={11} style={{ opacity: 0.45 }} />
    return sortDir === 'asc' ? <ArrowUp size={11} /> : <ArrowDown size={11} />
  }

  return (
    <div className="app-page" style={{ maxWidth: '1240px' }}>
      {/* Header */}
      <div
        style={{
          marginBottom: '20px',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'flex-start',
          gap: '16px',
          flexWrap: 'wrap',
        }}
      >
        <div>
          <h1
            style={{
              fontSize: isPhone ? '1.25rem' : '1.42rem',
              fontWeight: 800,
              color: 'var(--text)',
              letterSpacing: '-0.02em',
              marginBottom: '4px',
            }}
          >
            Patrol Operations &amp; Park Incidents
          </h1>
          <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
            FR-DASH-03 · Separated field patrol tracking and ongoing Park Incident monitoring
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          <Link
            href="/dashboard/forms/patrol"
            className="touch-btn"
            style={{
              padding: '8px 13px',
              borderRadius: '8px',
              border: '1px solid rgba(79,179,232,0.35)',
              background: 'rgba(79,179,232,0.1)',
              color: '#4fb3e8',
              fontSize: '0.75rem',
              fontWeight: 700,
              textDecoration: 'none',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '5px',
            }}
          >
            <Shield size={13} />
            Log Patrol
          </Link>
          <Link
            href="/dashboard/patrol/illegal-fishing"
            className="touch-btn"
            style={{
              padding: '8px 13px',
              borderRadius: '8px',
              border: '1px solid rgba(220,38,38,0.45)',
              background: 'rgba(220,38,38,0.14)',
              color: '#ef4444',
              fontSize: '0.75rem',
              fontWeight: 700,
              textDecoration: 'none',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '5px',
            }}
          >
            <FishOff size={13} />
            Log Illegal Fishing
          </Link>
          <Link
            href="/dashboard/forms/incident"
            className="touch-btn"
            style={{
              padding: '8px 13px',
              borderRadius: '8px',
              border: '1px solid rgba(245,158,11,0.35)',
              background: 'rgba(245,158,11,0.1)',
              color: '#f59e0b',
              fontSize: '0.75rem',
              fontWeight: 700,
              textDecoration: 'none',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '5px',
            }}
          >
            <Plus size={13} />
            Log Park Incident
          </Link>
        </div>
      </div>

      {toast && (
        <div
          style={{
            marginBottom: '16px',
            padding: '10px 14px',
            borderRadius: '8px',
            fontSize: '0.78rem',
            fontWeight: 600,
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            background: toast.type === 'success' ? 'rgba(34,197,94,0.12)' : 'rgba(239,68,68,0.12)',
            border: `1px solid ${toast.type === 'success' ? 'rgba(34,197,94,0.35)' : 'rgba(239,68,68,0.35)'}`,
            color: toast.type === 'success' ? '#22c55e' : '#ef4444',
          }}
        >
          {toast.type === 'success' ? <CheckCircle2 size={15} /> : <XCircle size={15} />}
          <span>{toast.text}</span>
        </div>
      )}

      {/* Key Operational Metrics (clicking focuses corresponding workspace) */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: isPhone ? 'repeat(2, 1fr)' : 'repeat(auto-fit, minmax(165px, 1fr))',
          gap: '12px',
          marginBottom: '20px',
        }}
      >
        {[
          {
            val: activePatrols.length,
            label: 'Active Patrols',
            color: '#4fb3e8',
            sub: 'Rangers in the field',
            onClick: () => setWorkspaceTab('patrols'),
          },
          {
            val: ongoingCount,
            label: 'Ongoing Park Incidents',
            color: ongoingCount > 0 ? '#f59e0b' : '#22c55e',
            sub: 'Unresolved under monitoring',
            onClick: () => {
              setWorkspaceTab('incidents')
              setStatusFilter('ongoing')
            },
          },
          {
            val: highSeverityOngoingCount,
            label: 'High-Severity Ongoing',
            color: highSeverityOngoingCount > 0 ? '#ef4444' : '#22c55e',
            sub: 'Unresolved Sev 4–5',
            onClick: () => {
              setWorkspaceTab('incidents')
              setStatusFilter('ongoing')
              setSeverityFilter('high_plus')
            },
          },
          {
            val: pendingCount,
            label: 'Pending Triage',
            color: pendingCount > 0 ? '#f59e0b' : '#8b5cf6',
            sub: 'Awaiting ranger review',
            onClick: () => {
              setWorkspaceTab('incidents')
              setStatusFilter('pending')
            },
          },
          {
            val: `${totalViolationsRecent} / ${totalWarningsRecent}`,
            label: 'Violations / Warnings',
            color: totalViolationsRecent > 0 ? '#ef4444' : 'var(--text)',
            sub: 'Recent completed patrols',
            onClick: () => setWorkspaceTab('patrols'),
          },
        ].map((m) => (
          <button
            key={m.label}
            type="button"
            onClick={m.onClick}
            className="card"
            style={{
              padding: '15px 17px',
              textAlign: 'left',
              cursor: 'pointer',
              fontFamily: 'inherit',
              transition: 'border-color 140ms',
            }}
          >
            <div className="stat-value tabular-nums" style={{ color: m.color, marginBottom: '5px' }}>
              {m.val}
            </div>
            <div style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--text)', marginBottom: '2px' }}>
              {m.label}
            </div>
            <div style={{ fontSize: '0.67rem', color: 'var(--text-muted)' }}>{m.sub}</div>
          </button>
        ))}
      </div>

      {/* Primary Separation Switcher: Active Patrols vs Ongoing Incidents vs Illegal Fishing */}
      <div
        role="tablist"
        aria-label="Patrol Operations Sections"
        style={{
          display: 'grid',
          gridTemplateColumns: isPhone ? '1fr' : 'repeat(3, 1fr)',
          gap: '10px',
          marginBottom: '22px',
          padding: '6px',
          background: 'var(--surface)',
          border: '1px solid var(--border)',
          borderRadius: '12px',
        }}
      >
        <button
          role="tab"
          aria-selected={workspaceTab === 'patrols'}
          type="button"
          onClick={() => setWorkspaceTab('patrols')}
          className="touch-btn"
          style={{
            padding: '12px 16px',
            borderRadius: '9px',
            border: workspaceTab === 'patrols' ? '1.5px solid rgba(79,179,232,0.55)' : '1px solid transparent',
            background: workspaceTab === 'patrols' ? 'rgba(79,179,232,0.12)' : 'transparent',
            color: workspaceTab === 'patrols' ? '#4fb3e8' : 'var(--text-muted)',
            cursor: 'pointer',
            fontFamily: 'inherit',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '10px',
            textAlign: 'left',
            transition: 'all 140ms',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <Shield size={18} />
            <div>
              <div style={{ fontSize: '0.88rem', fontWeight: 800, color: workspaceTab === 'patrols' ? 'var(--text)' : 'var(--text-dim)' }}>
                Active Patrols
              </div>
              <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>
                Rangers currently deployed in the field &amp; patrol logs
              </div>
            </div>
          </div>
          <span
            className="tabular-nums"
            style={{
              padding: '3px 9px',
              borderRadius: '99px',
              fontSize: '0.74rem',
              fontWeight: 800,
              background: 'rgba(79,179,232,0.16)',
              color: '#4fb3e8',
              border: '1px solid rgba(79,179,232,0.35)',
            }}
          >
            {activePatrols.length} live
          </span>
        </button>

        <button
          role="tab"
          aria-selected={workspaceTab === 'incidents'}
          type="button"
          onClick={() => setWorkspaceTab('incidents')}
          className="touch-btn"
          style={{
            padding: '12px 16px',
            borderRadius: '9px',
            border: workspaceTab === 'incidents' ? '1.5px solid rgba(245,158,11,0.55)' : '1px solid transparent',
            background: workspaceTab === 'incidents' ? 'rgba(245,158,11,0.12)' : 'transparent',
            color: workspaceTab === 'incidents' ? '#f59e0b' : 'var(--text-muted)',
            cursor: 'pointer',
            fontFamily: 'inherit',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '10px',
            textAlign: 'left',
            transition: 'all 140ms',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <AlertTriangle size={18} />
            <div>
              <div style={{ fontSize: '0.88rem', fontWeight: 800, color: workspaceTab === 'incidents' ? 'var(--text)' : 'var(--text-dim)' }}>
                Ongoing Park Incidents
              </div>
              <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>
                Unresolved Park Incidents &amp; complaints under monitoring
              </div>
            </div>
          </div>
          <span
            className="tabular-nums"
            style={{
              padding: '3px 9px',
              borderRadius: '99px',
              fontSize: '0.74rem',
              fontWeight: 800,
              background: 'rgba(245,158,11,0.16)',
              color: '#f59e0b',
              border: '1px solid rgba(245,158,11,0.35)',
            }}
          >
            {ongoingCount} open
          </span>
        </button>

        <button
          role="tab"
          aria-selected={workspaceTab === 'illegal_fishing'}
          type="button"
          onClick={() => setWorkspaceTab('illegal_fishing')}
          className="touch-btn"
          style={{
            padding: '12px 16px',
            borderRadius: '9px',
            border: workspaceTab === 'illegal_fishing' ? '1.5px solid rgba(239,68,68,0.55)' : '1px solid transparent',
            background: workspaceTab === 'illegal_fishing' ? 'rgba(239,68,68,0.12)' : 'transparent',
            color: workspaceTab === 'illegal_fishing' ? '#ef4444' : 'var(--text-muted)',
            cursor: 'pointer',
            fontFamily: 'inherit',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '10px',
            textAlign: 'left',
            transition: 'all 140ms',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <FishOff size={18} />
            <div>
              <div style={{ fontSize: '0.88rem', fontWeight: 800, color: workspaceTab === 'illegal_fishing' ? 'var(--text)' : 'var(--text-dim)' }}>
                Illegal Fishing
              </div>
              <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>
                Poaching, unlicensed nets &amp; enforcement reports
              </div>
            </div>
          </div>
          <span
            className="tabular-nums"
            style={{
              padding: '3px 9px',
              borderRadius: '99px',
              fontSize: '0.74rem',
              fontWeight: 800,
              background: 'rgba(239,68,68,0.16)',
              color: '#ef4444',
              border: '1px solid rgba(239,68,68,0.35)',
            }}
          >
            {ongoingIllegalFishingCount} open
          </span>
        </button>
      </div>

      {/* ================================================================= */}
      {/* TAB 1: ACTIVE PATROLS (RANGERS CURRENTLY IN THE FIELD)            */}
      {/* ================================================================= */}
      {workspaceTab === 'patrols' && (
        <div>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '10px',
              flexWrap: 'wrap',
              marginBottom: '12px',
            }}
          >
            <h2
              style={{
                fontSize: '0.72rem',
                fontWeight: 700,
                letterSpacing: '0.1em',
                textTransform: 'uppercase',
                color: 'var(--text-muted)',
                margin: 0,
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
              }}
            >
              Rangers Currently in the Field ({activePatrols.length})
              {activePatrols.length > 0 && (
                <span style={{ display: 'flex', alignItems: 'center', gap: '4px', fontSize: '0.6rem', fontWeight: 700, color: 'var(--teal)' }}>
                  <span
                    style={{
                      width: '6px',
                      height: '6px',
                      borderRadius: '50%',
                      background: 'var(--teal)',
                      display: 'inline-block',
                      animation: 'livePulse 2s ease-in-out infinite',
                    }}
                  />
                  Live Field Units
                </span>
              )}
            </h2>
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 290px), 1fr))',
              gap: '12px',
              marginBottom: '28px',
            }}
          >
            {activePatrols.length === 0 ? (
              <div className="card" style={{ padding: '20px', color: 'var(--text-muted)', fontSize: '0.82rem' }}>
                No rangers are currently deployed on an active patrol. Submit FR-FORM-04 to start a field patrol.
              </div>
            ) : (
              activePatrols.map((p) => (
                <div key={p.id} className="card" style={{ padding: '15px 17px', borderLeft: '3px solid #4fb3e8' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '8px', gap: '8px' }}>
                    <div>
                      <div style={{ fontSize: '0.88rem', fontWeight: 700, color: 'var(--text)' }}>
                        {p.profiles?.full_name ?? 'Ranger'}
                      </div>
                      <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                        Sector: {p.sector || 'General Park Perimeter'}
                      </div>
                    </div>
                    <PatrolTypeBadge type={p.patrol_type} />
                  </div>

                  <div style={{ display: 'flex', gap: '16px', flexWrap: 'wrap', fontSize: '0.75rem', color: 'var(--text-dim)', marginBottom: '6px' }}>
                    <span>
                      Elapsed:{' '}
                      <b style={{ color: 'var(--text)' }}>
                        <Duration start={p.start_time} />
                      </b>
                    </span>
                    {typeof p.violations === 'number' && p.violations > 0 && (
                      <span>
                        Violations: <b style={{ color: '#ef4444' }}>{p.violations}</b>
                      </span>
                    )}
                    {typeof p.warnings === 'number' && p.warnings > 0 && (
                      <span>
                        Warnings: <b style={{ color: '#f59e0b' }}>{p.warnings}</b>
                      </span>
                    )}
                  </div>

                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.68rem', color: 'var(--text-muted)', marginTop: '6px', paddingTop: '6px', borderTop: '1px solid var(--border)' }}>
                    <span>{p.vessel_id ? `Vessel: ${p.vessel_id}` : 'Field Patrol Unit'}</span>
                    {typeof p.start_lat === 'number' && typeof p.start_lng === 'number' && (
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '3px', fontFamily: 'monospace' }}>
                        <MapPin size={10} />
                        {p.start_lat.toFixed(4)}, {p.start_lng.toFixed(4)}
                      </span>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Recent Completed Patrols */}
          <h2
            style={{
              fontSize: '0.72rem',
              fontWeight: 700,
              letterSpacing: '0.1em',
              textTransform: 'uppercase',
              color: 'var(--text-muted)',
              marginBottom: '12px',
            }}
          >
            Recent Completed Patrol Logs ({recentPatrols.length})
          </h2>

          <div className="card responsive-table-desktop" style={{ overflow: 'hidden' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.8rem' }}>
              <thead>
                <tr style={{ borderBottom: '1px solid var(--border)' }}>
                  {['Ranger', 'Type', 'Sector', 'Duration', 'Violations', 'Warnings', 'Fuel (L)'].map((h) => (
                    <th
                      key={h}
                      style={{
                        padding: '10px 14px',
                        textAlign: 'left',
                        fontSize: '0.62rem',
                        fontWeight: 700,
                        letterSpacing: '0.07em',
                        textTransform: 'uppercase',
                        color: 'var(--text-muted)',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {recentPatrols.length === 0 ? (
                  <tr>
                    <td colSpan={7} style={{ padding: '16px 14px', color: 'var(--text-muted)', fontSize: '0.82rem' }}>
                      No completed patrols logged yet.
                    </td>
                  </tr>
                ) : (
                  recentPatrols.map((p) => (
                    <tr key={p.id} style={{ borderBottom: '1px solid var(--border)' }}>
                      <td style={{ padding: '10px 14px', color: 'var(--text)', fontWeight: 600 }}>
                        {p.profiles?.full_name ?? 'Ranger'}
                      </td>
                      <td style={{ padding: '10px 14px' }}>
                        <PatrolTypeBadge type={p.patrol_type} />
                      </td>
                      <td style={{ padding: '10px 14px', color: 'var(--text-muted)' }}>{p.sector || '—'}</td>
                      <td style={{ padding: '10px 14px', color: 'var(--text)' }}>
                        {p.start_time && p.end_time ? <Duration start={p.start_time} end={p.end_time} /> : '—'}
                      </td>
                      <td
                        style={{
                          padding: '10px 14px',
                          color: typeof p.violations === 'number' && p.violations > 0 ? '#ef4444' : 'var(--text)',
                          fontWeight: typeof p.violations === 'number' && p.violations > 0 ? 700 : 400,
                        }}
                      >
                        {typeof p.violations === 'number' ? p.violations : 0}
                      </td>
                      <td style={{ padding: '10px 14px', color: typeof p.warnings === 'number' && p.warnings > 0 ? '#f59e0b' : 'var(--text)' }}>
                        {typeof p.warnings === 'number' ? p.warnings : 0}
                      </td>
                      <td style={{ padding: '10px 14px', color: 'var(--text-muted)' }}>
                        {typeof p.fuel_used_l === 'number' ? p.fuel_used_l.toFixed(1) : '—'}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <div className="responsive-cards-mobile">
            {recentPatrols.length === 0 ? (
              <div className="card" style={{ padding: '16px', color: 'var(--text-muted)', fontSize: '0.82rem' }}>
                No completed patrols logged yet.
              </div>
            ) : (
              recentPatrols.map((p) => (
                <div key={p.id} className="card" style={{ padding: '14px 16px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px', gap: '8px' }}>
                    <div>
                      <div style={{ fontSize: '0.86rem', fontWeight: 700, color: 'var(--text)' }}>{p.profiles?.full_name ?? 'Ranger'}</div>
                      <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>{p.sector || 'General sector'}</div>
                    </div>
                    <PatrolTypeBadge type={p.patrol_type} />
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '6px', background: 'var(--surface2)', borderRadius: '7px', padding: '7px 8px', textAlign: 'center', fontSize: '0.74rem' }}>
                    <div>
                      <div style={{ fontSize: '0.6rem', color: 'var(--text-muted)' }}>Duration</div>
                      <div style={{ fontWeight: 700, color: 'var(--text)' }}>{p.start_time && p.end_time ? <Duration start={p.start_time} end={p.end_time} /> : '—'}</div>
                    </div>
                    <div>
                      <div style={{ fontSize: '0.6rem', color: 'var(--text-muted)' }}>Violations</div>
                      <div className="tabular-nums" style={{ fontWeight: 700, color: typeof p.violations === 'number' && p.violations > 0 ? '#ef4444' : 'var(--text)' }}>{typeof p.violations === 'number' ? p.violations : 0}</div>
                    </div>
                    <div>
                      <div style={{ fontSize: '0.6rem', color: 'var(--text-muted)' }}>Warnings</div>
                      <div className="tabular-nums" style={{ fontWeight: 700, color: typeof p.warnings === 'number' && p.warnings > 0 ? '#f59e0b' : 'var(--text)' }}>{typeof p.warnings === 'number' ? p.warnings : 0}</div>
                    </div>
                    <div>
                      <div style={{ fontSize: '0.6rem', color: 'var(--text-muted)' }}>Fuel</div>
                      <div className="tabular-nums" style={{ fontWeight: 700, color: 'var(--text-muted)' }}>{typeof p.fuel_used_l === 'number' ? `${p.fuel_used_l.toFixed(1)}L` : '—'}</div>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 2 & 3: ONGOING INCIDENTS & ILLEGAL FISHING ENFORCEMENT QUEUE  */}
      {/* ================================================================= */}
      {(workspaceTab === 'incidents' || workspaceTab === 'illegal_fishing') && (
        <div>
          {/* Section Header + Status Filter Tabs */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '12px',
              flexWrap: 'wrap',
              marginBottom: '12px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
              <h2 style={{ fontSize: '0.72rem', fontWeight: 700, letterSpacing: '0.1em', textTransform: 'uppercase', color: 'var(--text-muted)', margin: 0 }}>
                {workspaceTab === 'illegal_fishing'
                  ? 'Illegal Fishing Incidents & Enforcement Queue'
                  : 'Ongoing Park Incidents & Complaints Queue'}
              </h2>
              {workspaceTab === 'illegal_fishing' && (
                <Link
                  href="/dashboard/patrol/illegal-fishing"
                  style={{
                    fontSize: '0.72rem',
                    fontWeight: 700,
                    color: '#ef4444',
                    textDecoration: 'underline',
                  }}
                >
                  + Log Illegal Fishing Incident
                </Link>
              )}
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
              {(
                [
                  { id: 'ongoing', label: 'Ongoing', count: ongoingCount, color: '#f59e0b' },
                  { id: 'pending', label: 'Pending', count: pendingCount, color: '#eab308' },
                  { id: 'approved', label: 'Accepted', count: approvedCount, color: '#0ea5e9' },
                  { id: 'responded', label: 'Responded', count: respondedCount, color: '#10b981' },
                  { id: 'rejected', label: 'Rejected', count: rejectedCount, color: '#ef4444' },
                  { id: 'all', label: 'All', count: incidents.length, color: 'var(--text-dim)' },
                ] as const
              ).map((tab) => {
                const active = statusFilter === tab.id
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setStatusFilter(tab.id)}
                    style={{
                      padding: '5px 10px',
                      borderRadius: '6px',
                      fontSize: '0.72rem',
                      fontWeight: 600,
                      cursor: 'pointer',
                      fontFamily: 'inherit',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '5px',
                      border: active ? `1px solid ${tab.color}` : '1px solid var(--border)',
                      background: active ? 'var(--surface2)' : 'transparent',
                      color: active ? tab.color : 'var(--text-muted)',
                    }}
                  >
                    <span>{tab.label}</span>
                    <span
                      className="tabular-nums"
                      style={{
                        fontSize: '0.62rem',
                        fontWeight: 700,
                        padding: '1px 6px',
                        borderRadius: '99px',
                        background: 'var(--surface)',
                        border: '1px solid var(--border)',
                      }}
                    >
                      {tab.count}
                    </span>
                  </button>
                )
              })}
            </div>
          </div>

          {/* Filter & Sort Controls Bar (Date, Category, Severity + Search) */}
          <div
            className="card"
            style={{
              padding: '12px 14px',
              marginBottom: '14px',
              display: 'flex',
              flexDirection: 'column',
              gap: '10px',
            }}
          >
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: isPhone
                  ? '1fr'
                  : 'minmax(180px, 1.4fr) repeat(4, minmax(125px, 1fr)) auto',
                gap: '8px',
                alignItems: 'center',
              }}
            >
              {/* Search */}
              <div style={{ position: 'relative' }}>
                <Search
                  size={13}
                  style={{
                    position: 'absolute',
                    left: '10px',
                    top: '50%',
                    transform: 'translateY(-50%)',
                    color: 'var(--text-muted)',
                    pointerEvents: 'none',
                  }}
                />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search type, description, ref…"
                  aria-label="Search incidents"
                  style={{
                    ...filterControlStyle,
                    width: '100%',
                    paddingLeft: '30px',
                    cursor: 'text',
                    fontWeight: 500,
                  }}
                />
              </div>

              {/* Category Filter (hidden in dedicated Illegal Fishing view) */}
              {workspaceTab !== 'illegal_fishing' && (
                <select
                  aria-label="Filter by category"
                  value={categoryFilter}
                  onChange={(e) => setCategoryFilter(e.target.value as CategoryFilter)}
                  style={filterControlStyle}
                >
                  <option value="all">Category: All</option>
                  <option value="marine">Marine</option>
                  <option value="terrestrial">Terrestrial</option>
                  <option value="heritage">Heritage</option>
                </select>
              )}

              {/* Severity Filter */}
              <select
                aria-label="Filter by severity"
                value={severityFilter}
                onChange={(e) => setSeverityFilter(e.target.value as SeverityFilter)}
                style={filterControlStyle}
              >
                <option value="all">Severity: All</option>
                <option value="high_plus">High &amp; Critical (4–5)</option>
                <option value="5">5 — Critical</option>
                <option value="4">4 — High</option>
                <option value="3">3 — Significant</option>
                <option value="2">2 — Moderate</option>
                <option value="1">1 — Low</option>
              </select>

              {/* Date Filter */}
              <select
                aria-label="Filter by date range"
                value={dateRangeFilter}
                onChange={(e) => setDateRangeFilter(e.target.value as DateRangeFilter)}
                style={filterControlStyle}
              >
                <option value="all">Date: All Time</option>
                <option value="today">Today</option>
                <option value="7d">Last 7 Days</option>
                <option value="30d">Last 30 Days</option>
                <option value="custom">Custom Date Range…</option>
              </select>

              {/* Sort Selector */}
              <select
                aria-label="Sort incidents by"
                value={`${sortField}:${sortDir}`}
                onChange={(e) => {
                  const [f, d] = e.target.value.split(':') as [SortField, SortDir]
                  setSortField(f)
                  setSortDir(d)
                }}
                style={filterControlStyle}
              >
                <option value="date:desc">Sort: Date (Newest)</option>
                <option value="date:asc">Sort: Date (Oldest)</option>
                <option value="severity:desc">Sort: Severity (High → Low)</option>
                <option value="severity:asc">Sort: Severity (Low → High)</option>
                <option value="category:asc">Sort: Category (A → Z)</option>
                <option value="category:desc">Sort: Category (Z → A)</option>
              </select>

              {/* Reset button */}
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={clearFilters}
                  title="Reset filters"
                  style={{
                    padding: '7px 10px',
                    borderRadius: '7px',
                    border: '1px solid var(--border)',
                    background: 'var(--surface)',
                    color: 'var(--text-muted)',
                    fontSize: '0.74rem',
                    fontWeight: 600,
                    cursor: 'pointer',
                    fontFamily: 'inherit',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '4px',
                    whiteSpace: 'nowrap',
                  }}
                >
                  <FilterX size={13} />
                  Reset
                </button>
              )}
            </div>

            {/* Custom Date Range Pickers */}
            {dateRangeFilter === 'custom' && (
              <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center', paddingTop: '4px', borderTop: '1px solid var(--border)' }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.72rem', color: 'var(--text-muted)', fontWeight: 600 }}>
                  From:
                  <input
                    type="date"
                    value={customStartDate}
                    onChange={(e) => setCustomStartDate(e.target.value)}
                    style={{ ...filterControlStyle, padding: '5px 8px' }}
                  />
                </label>
                <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.72rem', color: 'var(--text-muted)', fontWeight: 600 }}>
                  To:
                  <input
                    type="date"
                    value={customEndDate}
                    onChange={(e) => setCustomEndDate(e.target.value)}
                    style={{ ...filterControlStyle, padding: '5px 8px' }}
                  />
                </label>
              </div>
            )}

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.7rem', color: 'var(--text-muted)' }}>
              <span>
                Showing <strong style={{ color: 'var(--text)' }}>{filteredAndSortedIncidents.length}</strong> of {incidents.length} incident records
              </span>
              {!isPhone && (
                <span>Click any row to inspect photos, GPS coordinates, or update status</span>
              )}
            </div>
          </div>

          {/* Desktop / Tablet Structured Complaints & Incidents Table */}
          <div className="card responsive-table-desktop" style={{ overflow: 'hidden' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.8rem' }}>
              <thead>
                <tr style={{ borderBottom: '1px solid var(--border)', background: 'var(--surface2)' }}>
                  <th style={{ padding: '10px 12px', textAlign: 'left', width: '78px' }}>
                    <button
                      type="button"
                      onClick={() => toggleSortColumn('severity')}
                      style={{
                        background: 'none',
                        border: 'none',
                        padding: 0,
                        cursor: 'pointer',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '4px',
                        fontSize: '0.62rem',
                        fontWeight: 700,
                        letterSpacing: '0.07em',
                        textTransform: 'uppercase',
                        color: sortField === 'severity' ? 'var(--teal)' : 'var(--text-muted)',
                        fontFamily: 'inherit',
                      }}
                    >
                      Severity {renderSortIcon('severity')}
                    </button>
                  </th>
                  <th style={{ padding: '10px 12px', textAlign: 'left', minWidth: '185px' }}>
                    <button
                      type="button"
                      onClick={() => toggleSortColumn('category')}
                      style={{
                        background: 'none',
                        border: 'none',
                        padding: 0,
                        cursor: 'pointer',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '4px',
                        fontSize: '0.62rem',
                        fontWeight: 700,
                        letterSpacing: '0.07em',
                        textTransform: 'uppercase',
                        color: sortField === 'category' ? 'var(--teal)' : 'var(--text-muted)',
                        fontFamily: 'inherit',
                      }}
                    >
                      Category &amp; Type {renderSortIcon('category')}
                    </button>
                  </th>
                  <th
                    style={{
                      padding: '10px 12px',
                      textAlign: 'left',
                      fontSize: '0.62rem',
                      fontWeight: 700,
                      letterSpacing: '0.07em',
                      textTransform: 'uppercase',
                      color: 'var(--text-muted)',
                    }}
                  >
                    Summary &amp; Location
                  </th>
                  <th
                    style={{
                      padding: '10px 12px',
                      textAlign: 'left',
                      fontSize: '0.62rem',
                      fontWeight: 700,
                      letterSpacing: '0.07em',
                      textTransform: 'uppercase',
                      color: 'var(--text-muted)',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    Photos
                  </th>
                  <th
                    style={{
                      padding: '10px 12px',
                      textAlign: 'left',
                      fontSize: '0.62rem',
                      fontWeight: 700,
                      letterSpacing: '0.07em',
                      textTransform: 'uppercase',
                      color: 'var(--text-muted)',
                    }}
                  >
                    Status
                  </th>
                  <th style={{ padding: '10px 12px', textAlign: 'left', whiteSpace: 'nowrap' }}>
                    <button
                      type="button"
                      onClick={() => toggleSortColumn('date')}
                      style={{
                        background: 'none',
                        border: 'none',
                        padding: 0,
                        cursor: 'pointer',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '4px',
                        fontSize: '0.62rem',
                        fontWeight: 700,
                        letterSpacing: '0.07em',
                        textTransform: 'uppercase',
                        color: sortField === 'date' ? 'var(--teal)' : 'var(--text-muted)',
                        fontFamily: 'inherit',
                      }}
                    >
                      Date {renderSortIcon('date')}
                    </button>
                  </th>
                  <th
                    style={{
                      padding: '10px 12px',
                      textAlign: 'right',
                      fontSize: '0.62rem',
                      fontWeight: 700,
                      letterSpacing: '0.07em',
                      textTransform: 'uppercase',
                      color: 'var(--text-muted)',
                    }}
                  >
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody>
                {filteredAndSortedIncidents.length === 0 ? (
                  <tr>
                    <td colSpan={7} style={{ padding: '24px 16px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.82rem' }}>
                      No incidents match the active filters.
                    </td>
                  </tr>
                ) : (
                  filteredAndSortedIncidents.map((r) => {
                    const sev = typeof r.severity === 'number' ? r.severity : 0
                    const col = severityColor(sev)
                    const sm = statusMeta(r.validation_status, r.is_resolved)
                    const cat = resolveIncidentCategory(r.incident_type, r.description)
                    const photoCount = Array.isArray(r.photo_urls)
                      ? r.photo_urls.filter(isSafePhotoHref).length
                      : 0
                    const isBusy = quickActingId === r.id
                    const dateStr = r.created_at
                      ? new Date(r.created_at).toLocaleDateString('en-GB', {
                          day: 'numeric',
                          month: 'short',
                          hour: '2-digit',
                          minute: '2-digit',
                        })
                      : '—'

                    return (
                      <tr
                        key={r.id}
                        onClick={() => openReport(r)}
                        style={{
                          borderBottom: '1px solid var(--border)',
                          borderLeft: `3px solid ${col}`,
                          cursor: 'pointer',
                        }}
                      >
                        <td style={{ padding: '11px 12px', verticalAlign: 'middle' }}>
                          <span
                            className="tabular-nums"
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              minWidth: '32px',
                              padding: '3px 8px',
                              borderRadius: '6px',
                              fontWeight: 800,
                              fontSize: '0.84rem',
                              color: col,
                              background: `${col}18`,
                              border: `1px solid ${col}40`,
                            }}
                          >
                            {sev || '—'}
                          </span>
                        </td>
                        <td style={{ padding: '11px 12px', verticalAlign: 'middle' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '5px', flexWrap: 'wrap', marginBottom: '4px' }}>
                            <CategoryBadge category={cat} />
                            {(() => {
                              const rp = getRoutingPreview(cat, r.incident_type)
                              if (rp.ruleId === 'duty_manager') return null
                              return (
                                <span
                                  style={{
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '3px',
                                    fontSize: '0.58rem',
                                    fontWeight: 700,
                                    padding: '2px 6px',
                                    borderRadius: '4px',
                                    color: rp.badgeColor,
                                    background: `${rp.badgeColor}18`,
                                    border: `1px solid ${rp.badgeColor}38`,
                                    whiteSpace: 'nowrap',
                                  }}
                                >
                                  <UserCheck size={9} />
                                  {rp.officerName}
                                </span>
                              )
                            })()}
                          </div>
                          <div style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--text)' }}>
                            {getIncidentTypeLabel(r.incident_type)}
                          </div>
                        </td>
                        <td style={{ padding: '11px 12px', verticalAlign: 'middle', maxWidth: '300px' }}>
                          {r.description && (
                            <div
                              style={{
                                fontSize: '0.76rem',
                                color: 'var(--text-dim)',
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                                whiteSpace: 'nowrap',
                                marginBottom: '3px',
                              }}
                            >
                              {r.description}
                            </div>
                          )}
                          <div style={{ display: 'flex', gap: '10px', fontSize: '0.67rem', color: 'var(--text-muted)' }}>
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '3px', fontFamily: 'monospace' }}>
                              <MapPin size={10} />
                              {typeof r.gps_lat === 'number' ? r.gps_lat.toFixed(4) : '?'},{' '}
                              {typeof r.gps_lng === 'number' ? r.gps_lng.toFixed(4) : '?'}
                            </span>
                            {r.is_offline_sync && (
                              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '3px' }}>
                                <WifiOff size={10} /> Synced
                              </span>
                            )}
                            {r.validator_notes && (
                              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '3px', color: '#94a3b8' }}>
                                <Lock size={10} /> Internal Note
                              </span>
                            )}
                            {r.public_resolution_note && (
                              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '3px', color: '#10b981' }}>
                                <MessageSquare size={10} /> Public Response
                              </span>
                            )}
                          </div>
                        </td>
                        <td style={{ padding: '11px 12px', verticalAlign: 'middle', whiteSpace: 'nowrap' }}>
                          {photoCount > 0 ? (
                            <span
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '4px',
                                fontSize: '0.72rem',
                                fontWeight: 700,
                                color: 'var(--teal)',
                              }}
                            >
                              <Camera size={12} /> {photoCount}
                            </span>
                          ) : (
                            <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>—</span>
                          )}
                        </td>
                        <td style={{ padding: '11px 12px', verticalAlign: 'middle', whiteSpace: 'nowrap' }}>
                          <span
                            style={{
                              fontSize: '0.62rem',
                              fontWeight: 700,
                              letterSpacing: '0.05em',
                              textTransform: 'uppercase',
                              padding: '3px 7px',
                              borderRadius: '4px',
                              background: sm.bg,
                              border: `1px solid ${sm.border}`,
                              color: sm.color,
                            }}
                          >
                            {sm.label}
                          </span>
                        </td>
                        <td style={{ padding: '11px 12px', verticalAlign: 'middle', whiteSpace: 'nowrap', fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                          {dateStr}
                        </td>
                        <td style={{ padding: '11px 12px', verticalAlign: 'middle', textAlign: 'right', whiteSpace: 'nowrap' }}>
                          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                            {canReview && r.validation_status === 'pending' && (
                              <>
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={(e) => handleQuickDecision(e, r, 'approved')}
                                  title="Verify & monitor incident"
                                  style={{
                                    padding: '5px 8px',
                                    borderRadius: '5px',
                                    border: '1px solid rgba(34,197,94,0.35)',
                                    background: 'rgba(34,197,94,0.1)',
                                    color: '#22c55e',
                                    fontSize: '0.68rem',
                                    fontWeight: 700,
                                    cursor: isBusy ? 'wait' : 'pointer',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '3px',
                                    fontFamily: 'inherit',
                                  }}
                                >
                                  {isBusy ? <Loader2 size={11} className="animate-spin" /> : <CheckCircle2 size={11} />}
                                  Accept
                                </button>
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={(e) => handleQuickDecision(e, r, 'rejected')}
                                  title="Reject incident"
                                  style={{
                                    padding: '5px 8px',
                                    borderRadius: '5px',
                                    border: '1px solid rgba(239,68,68,0.35)',
                                    background: 'rgba(239,68,68,0.1)',
                                    color: '#ef4444',
                                    fontSize: '0.68rem',
                                    fontWeight: 700,
                                    cursor: isBusy ? 'wait' : 'pointer',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '3px',
                                    fontFamily: 'inherit',
                                  }}
                                >
                                  {isBusy ? <Loader2 size={11} className="animate-spin" /> : <XCircle size={11} />}
                                  Reject
                                </button>
                              </>
                            )}
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation()
                                openReport(r)
                              }}
                              style={{
                                padding: '5px 9px',
                                borderRadius: '5px',
                                border: '1px solid var(--border)',
                                background: 'var(--surface2)',
                                color: 'var(--text)',
                                fontSize: '0.68rem',
                                fontWeight: 600,
                                cursor: 'pointer',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '4px',
                                fontFamily: 'inherit',
                              }}
                            >
                              <SlidersHorizontal size={11} />
                              Open
                            </button>
                          </div>
                        </td>
                      </tr>
                    )
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Mobile Stacked Incident Cards */}
          <div className="responsive-cards-mobile">
            {filteredAndSortedIncidents.length === 0 ? (
              <div className="card" style={{ padding: '20px', color: 'var(--text-muted)', fontSize: '0.82rem' }}>
                No incidents match the active filters.
              </div>
            ) : (
              filteredAndSortedIncidents.map((r) => {
                const sev = typeof r.severity === 'number' ? r.severity : 0
                const col = severityColor(sev)
                const sm = statusMeta(r.validation_status, r.is_resolved)
                const cat = resolveIncidentCategory(r.incident_type, r.description)
                const photoCount = Array.isArray(r.photo_urls)
                  ? r.photo_urls.filter(isSafePhotoHref).length
                  : 0
                const isBusy = quickActingId === r.id
                const dateStr = r.created_at
                  ? new Date(r.created_at).toLocaleDateString('en-GB', {
                      day: 'numeric',
                      month: 'short',
                      hour: '2-digit',
                      minute: '2-digit',
                    })
                  : ''

                return (
                  <div
                    key={r.id}
                    role="button"
                    tabIndex={0}
                    onClick={() => openReport(r)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault()
                        openReport(r)
                      }
                    }}
                    className="card"
                    style={{
                      padding: '13px 15px',
                      borderLeft: `3px solid ${col}`,
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '10px',
                      cursor: 'pointer',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'flex-start', gap: '12px' }}>
                      <div style={{ textAlign: 'center', flexShrink: 0, minWidth: '36px' }}>
                        <div style={{ fontSize: '1.35rem', fontWeight: 800, color: col, lineHeight: 1 }}>{sev || '—'}</div>
                        <div style={{ fontSize: '0.52rem', color: 'var(--text-muted)', textTransform: 'uppercase' }}>Sev</div>
                      </div>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap', marginBottom: '4px' }}>
                          <CategoryBadge category={cat} />
                          <span
                            style={{
                              fontSize: '0.6rem',
                              fontWeight: 700,
                              textTransform: 'uppercase',
                              padding: '2px 6px',
                              borderRadius: '4px',
                              background: sm.bg,
                              border: `1px solid ${sm.border}`,
                              color: sm.color,
                            }}
                          >
                            {sm.label}
                          </span>
                        </div>
                        <div style={{ fontSize: '0.86rem', fontWeight: 700, color: 'var(--text)', marginBottom: '3px' }}>
                          {getIncidentTypeLabel(r.incident_type)}
                        </div>
                        {r.description && (
                          <div
                            style={{
                              fontSize: '0.76rem',
                              color: 'var(--text-dim)',
                              display: '-webkit-box',
                              WebkitLineClamp: 2,
                              WebkitBoxOrient: 'vertical',
                              overflow: 'hidden',
                              marginBottom: '6px',
                            }}
                          >
                            {r.description}
                          </div>
                        )}
                        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', fontSize: '0.67rem', color: 'var(--text-muted)' }}>
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '3px' }}>
                            <Clock size={10} /> {dateStr}
                          </span>
                          {photoCount > 0 && (
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '3px', color: 'var(--teal)' }}>
                              <Camera size={10} /> {photoCount} photo{photoCount > 1 ? 's' : ''}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                      {canReview && r.validation_status === 'pending' && (
                        <>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={(e) => handleQuickDecision(e, r, 'approved')}
                            className="touch-btn"
                            style={{
                              flex: '1 1 85px',
                              justifyContent: 'center',
                              padding: '7px 10px',
                              borderRadius: '6px',
                              border: '1px solid rgba(34,197,94,0.35)',
                              background: 'rgba(34,197,94,0.1)',
                              color: '#22c55e',
                              fontSize: '0.72rem',
                              fontWeight: 700,
                              cursor: isBusy ? 'wait' : 'pointer',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '4px',
                              fontFamily: 'inherit',
                            }}
                          >
                            {isBusy ? <Loader2 size={12} className="animate-spin" /> : <CheckCircle2 size={12} />}
                            Accept
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={(e) => handleQuickDecision(e, r, 'rejected')}
                            className="touch-btn"
                            style={{
                              flex: '1 1 85px',
                              justifyContent: 'center',
                              padding: '7px 10px',
                              borderRadius: '6px',
                              border: '1px solid rgba(239,68,68,0.35)',
                              background: 'rgba(239,68,68,0.1)',
                              color: '#ef4444',
                              fontSize: '0.72rem',
                              fontWeight: 700,
                              cursor: isBusy ? 'wait' : 'pointer',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '4px',
                              fontFamily: 'inherit',
                            }}
                          >
                            {isBusy ? <Loader2 size={12} className="animate-spin" /> : <XCircle size={12} />}
                            Reject
                          </button>
                        </>
                      )}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation()
                          openReport(r)
                        }}
                        className="touch-btn"
                        style={{
                          flex: '1 1 80px',
                          justifyContent: 'center',
                          padding: '7px 11px',
                          borderRadius: '6px',
                          border: '1px solid var(--border)',
                          background: 'var(--surface2)',
                          color: 'var(--text)',
                          fontSize: '0.72rem',
                          fontWeight: 600,
                          cursor: 'pointer',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '5px',
                          fontFamily: 'inherit',
                        }}
                      >
                        <SlidersHorizontal size={12} />
                        Open
                      </button>
                    </div>
                  </div>
                )
              })
            )}
          </div>
        </div>
      )}

      {/* Incident Detail / Reclassify / Accept / Reject Modal */}
      <AnimatePresence>
        {selected && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => {
              if (!savingAction) setSelected(null)
            }}
            style={{
              position: 'fixed',
              inset: 0,
              background: 'rgba(2, 6, 23, 0.72)',
              backdropFilter: 'blur(4px)',
              zIndex: 1600,
              display: 'flex',
              alignItems: isPhone ? 'flex-end' : 'center',
              justifyContent: 'center',
              padding: isPhone ? '0' : '20px',
            }}
          >
            <motion.div
              initial={{ opacity: 0, scale: isPhone ? 1 : 0.97, y: isPhone ? 24 : 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: isPhone ? 1 : 0.97, y: isPhone ? 24 : 8 }}
              transition={{ duration: 0.16 }}
              onClick={(e) => e.stopPropagation()}
              style={{
                width: '100%',
                maxWidth: isPhone ? '100%' : '680px',
                maxHeight: isPhone ? '92dvh' : '90vh',
                overflowY: 'auto',
                background: 'var(--surface)',
                border: '1px solid var(--border)',
                borderRadius: isPhone ? '16px 16px 0 0' : '14px',
                boxShadow: '0 24px 64px rgba(0,0,0,0.45)',
                display: 'flex',
                flexDirection: 'column',
              }}
            >
              {/* Modal Header */}
              <div
                style={{
                  padding: '18px 22px',
                  borderBottom: '1px solid var(--border)',
                  display: 'flex',
                  alignItems: 'flex-start',
                  justifyContent: 'space-between',
                  gap: '12px',
                  position: 'sticky',
                  top: 0,
                  background: 'var(--surface)',
                  zIndex: 2,
                }}
              >
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginBottom: '4px' }}>
                    <h3 style={{ fontSize: '1.05rem', fontWeight: 800, color: 'var(--text)', margin: 0 }}>
                      Park Incident Review
                    </h3>
                    <CategoryBadge category={resolveIncidentCategory(editType || selected.incident_type, selected.description)} />
                    <span
                      style={{
                        fontSize: '0.64rem',
                        fontWeight: 700,
                        letterSpacing: '0.05em',
                        textTransform: 'uppercase',
                        padding: '2px 8px',
                        borderRadius: '99px',
                        background: statusMeta(selected.validation_status, selected.is_resolved).bg,
                        border: `1px solid ${statusMeta(selected.validation_status, selected.is_resolved).border}`,
                        color: statusMeta(selected.validation_status, selected.is_resolved).color,
                      }}
                    >
                      {statusMeta(selected.validation_status, selected.is_resolved).label}
                    </span>
                  </div>
                  <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                    Submitted {new Date(selected.created_at).toLocaleString('en-GB')} · ID: {selected.id.slice(0, 8)}
                    {selected.validated_at && (
                      <> · Reviewed {new Date(selected.validated_at).toLocaleString('en-GB')}</>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  disabled={Boolean(savingAction)}
                  onClick={() => setSelected(null)}
                  aria-label="Close modal"
                  style={{
                    padding: '6px',
                    borderRadius: '8px',
                    border: '1px solid var(--border)',
                    background: 'var(--surface2)',
                    color: 'var(--text-muted)',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <X size={16} />
                </button>
              </div>

              {/* Modal Body */}
              <div style={{ padding: '20px 22px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
                {modalError && (
                  <div
                    style={{
                      padding: '10px 12px',
                      borderRadius: '8px',
                      background: 'rgba(239,68,68,0.1)',
                      border: '1px solid rgba(239,68,68,0.3)',
                      color: '#f87171',
                      fontSize: '0.78rem',
                      fontWeight: 600,
                    }}
                  >
                    {modalError}
                  </div>
                )}

                {/* Automated Officer Routing Strip */}
                {(() => {
                  const activeCat = resolveIncidentCategory(editType || selected.incident_type, selected.description)
                  const routeInfo = getRoutingPreview(activeCat, editType || selected.incident_type)
                  const activeSop = getIncidentProcedure(editType || selected.incident_type)
                  return (
                    <>
                      <div
                        style={{
                          padding: '10px 12px',
                          borderRadius: '8px',
                          background: `${routeInfo.badgeColor}12`,
                          border: `1px solid ${routeInfo.badgeColor}40`,
                          display: 'flex',
                          alignItems: 'center',
                          gap: '9px',
                          fontSize: '0.76rem',
                        }}
                      >
                        <UserCheck size={15} style={{ color: routeInfo.badgeColor, flexShrink: 0 }} />
                        <div style={{ color: 'var(--text)', lineHeight: 1.4 }}>
                          <strong>Assigned Officer:</strong>{' '}
                          <strong style={{ color: routeInfo.badgeColor }}>
                            {routeInfo.officerName} ({routeInfo.officerRole})
                          </strong>{' '}
                          — <span style={{ color: 'var(--text-muted)' }}>{routeInfo.reason}</span>
                        </div>
                      </div>

                      {activeSop && (
                        <div
                          style={{
                            padding: '12px 14px',
                            borderRadius: '9px',
                            background: `${activeSop.badgeColor}0d`,
                            border: `1px solid ${activeSop.badgeColor}40`,
                            borderLeft: `4px solid ${activeSop.badgeColor}`,
                          }}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap', marginBottom: '5px' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.8rem', fontWeight: 800, color: 'var(--text)' }}>
                              <ShieldAlert size={15} style={{ color: activeSop.badgeColor }} />
                              <span>{activeSop.title}</span>
                            </div>
                            <span style={{ fontSize: '0.62rem', fontWeight: 700, textTransform: 'uppercase', color: activeSop.badgeColor }}>
                              SOP Checklist
                            </span>
                          </div>
                          <div style={{ fontSize: '0.71rem', color: 'var(--text-muted)', marginBottom: '8px', lineHeight: 1.45 }}>
                            <strong style={{ color: 'var(--text)' }}>Lead:</strong> {activeSop.leadAuthority}
                            <br />
                            <strong style={{ color: 'var(--text)' }}>NPA Role:</strong> {activeSop.npaRole}
                          </div>
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                            {activeSop.steps.map((s) => {
                              const checked = Boolean(checkedSopSteps[s.step])
                              return (
                                <label
                                  key={s.step}
                                  style={{
                                    display: 'flex',
                                    alignItems: 'flex-start',
                                    gap: '8px',
                                    padding: '7px 9px',
                                    borderRadius: '6px',
                                    background: 'var(--surface2)',
                                    border: '1px solid var(--border)',
                                    cursor: 'pointer',
                                    opacity: checked ? 0.65 : 1,
                                  }}
                                >
                                  <input
                                    type="checkbox"
                                    checked={checked}
                                    onChange={(e) =>
                                      setCheckedSopSteps((prev) => ({ ...prev, [s.step]: e.target.checked }))
                                    }
                                    style={{ marginTop: '2px', accentColor: activeSop.badgeColor, cursor: 'pointer', flexShrink: 0 }}
                                  />
                                  <div style={{ fontSize: '0.72rem', lineHeight: 1.45 }}>
                                    <div style={{ fontWeight: 700, color: 'var(--text)', textDecoration: checked ? 'line-through' : 'none' }}>
                                      {s.step}. {s.title}{' '}
                                      <span style={{ fontWeight: 600, color: activeSop.badgeColor, fontSize: '0.64rem' }}>
                                        ({s.owner})
                                      </span>
                                    </div>
                                    <div style={{ color: 'var(--text-dim)', marginTop: '1px' }}>{s.detail}</div>
                                  </div>
                                </label>
                              )
                            })}
                          </div>
                        </div>
                      )}
                    </>
                  )
                })()}

                {/* Grouped Category/Subcategory & Severity */}
                <div className="form-grid-2">
                  <div>
                    <label style={labelStyle}>Category &amp; Subcategory</label>
                    <select
                      disabled={!canReview || Boolean(savingAction)}
                      value={editType}
                      onChange={(e) => setEditType(e.target.value)}
                      style={inputStyle}
                    >
                      {INCIDENT_CATEGORIES.map((cat) => (
                        <optgroup key={cat.id} label={cat.label}>
                          {cat.subcategories.map((sub) => (
                            <option key={sub.value} value={sub.value}>
                              {sub.label}
                            </option>
                          ))}
                        </optgroup>
                      ))}
                      {editType &&
                        !INCIDENT_CATEGORIES.some((c) =>
                          c.subcategories.some((s) => s.value === editType)
                        ) && (
                          <optgroup label="Legacy">
                            <option value={editType}>{getIncidentTypeLabel(editType)}</option>
                          </optgroup>
                        )}
                    </select>
                  </div>

                  <div>
                    <label style={labelStyle}>Severity ({SEVERITY_LABELS[editSeverity] || editSeverity})</label>
                    <div style={{ display: 'flex', gap: '6px' }}>
                      {[1, 2, 3, 4, 5].map((lvl) => {
                        const active = editSeverity === lvl
                        const col = severityColor(lvl)
                        return (
                          <button
                            key={lvl}
                            type="button"
                            disabled={!canReview || Boolean(savingAction)}
                            onClick={() => setEditSeverity(lvl)}
                            style={{
                              flex: 1,
                              padding: '8px 0',
                              borderRadius: '7px',
                              border: active ? `1px solid ${col}` : '1px solid var(--border)',
                              background: active ? `${col}22` : 'var(--surface2)',
                              color: active ? col : 'var(--text-muted)',
                              fontWeight: 700,
                              fontSize: '0.82rem',
                              cursor: canReview ? 'pointer' : 'default',
                              fontFamily: 'inherit',
                            }}
                          >
                            {lvl}
                          </button>
                        )
                      })}
                    </div>
                  </div>
                </div>

                {/* Description */}
                <div>
                  <label style={labelStyle}>Report Description &amp; Details</label>
                  <textarea
                    rows={5}
                    disabled={!canReview || Boolean(savingAction)}
                    value={editDescription}
                    onChange={(e) => setEditDescription(e.target.value)}
                    style={{ ...inputStyle, resize: 'vertical', lineHeight: 1.55 }}
                  />
                </div>

                {/* GPS Coordinates */}
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                    <label style={{ ...labelStyle, marginBottom: 0 }}>GPS Coordinates</label>
                    {editLat && editLng && !isNaN(Number(editLat)) && !isNaN(Number(editLng)) && (
                      <a
                        href={`https://www.google.com/maps?q=${Number(editLat)},${Number(editLng)}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        style={{
                          fontSize: '0.7rem',
                          fontWeight: 600,
                          color: 'var(--teal-light)',
                          textDecoration: 'none',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '4px',
                        }}
                      >
                        Open in Maps <ExternalLink size={11} />
                      </a>
                    )}
                  </div>
                  <div className="form-grid-2">
                    <input
                      type="number"
                      step="any"
                      disabled={!canReview || Boolean(savingAction)}
                      value={editLat}
                      onChange={(e) => setEditLat(e.target.value)}
                      placeholder="Latitude"
                      style={inputStyle}
                    />
                    <input
                      type="number"
                      step="any"
                      disabled={!canReview || Boolean(savingAction)}
                      value={editLng}
                      onChange={(e) => setEditLng(e.target.value)}
                      placeholder="Longitude"
                      style={inputStyle}
                    />
                  </div>
                </div>

                {/* Evidence Photos */}
                {Array.isArray(selected.photo_urls) &&
                  selected.photo_urls.filter(isSafePhotoHref).length > 0 && (
                    <div>
                      <label style={labelStyle}>
                        Submitted Evidence Photos ({selected.photo_urls.filter(isSafePhotoHref).length})
                      </label>
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(110px, 1fr))', gap: '8px' }}>
                        {selected.photo_urls.filter(isSafePhotoHref).map((url, idx) => (
                          <a
                            key={`${url}-${idx}`}
                            href={url}
                            target="_blank"
                            rel="noopener noreferrer"
                            style={{
                              display: 'block',
                              borderRadius: '8px',
                              overflow: 'hidden',
                              border: '1px solid var(--border)',
                              aspectRatio: '4 / 3',
                              background: 'var(--surface2)',
                            }}
                          >
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={url}
                              alt={`Incident evidence ${idx + 1}`}
                              style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                            />
                          </a>
                        ))}
                      </div>
                    </div>
                  )}

                {/* 1. Internal Ranger / Manager Notes (Never shown to citizens) */}
                <div
                  style={{
                    padding: '12px 14px',
                    borderRadius: '10px',
                    background: 'var(--surface2)',
                    border: '1px solid var(--border)',
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '8px',
                      flexWrap: 'wrap',
                      marginBottom: '6px',
                    }}
                  >
                    <label style={{ ...labelStyle, marginBottom: 0, display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                      <Lock size={11} />
                      Internal Ranger / Manager Notes
                    </label>
                    <span
                      style={{
                        fontSize: '0.62rem',
                        fontWeight: 700,
                        textTransform: 'uppercase',
                        letterSpacing: '0.05em',
                        padding: '2px 7px',
                        borderRadius: '4px',
                        background: 'rgba(245,158,11,0.12)',
                        border: '1px solid rgba(245,158,11,0.32)',
                        color: '#f59e0b',
                      }}
                    >
                      Internal Only — Never Shown to Public
                    </span>
                  </div>
                  <textarea
                    rows={3}
                    disabled={!canReview || Boolean(savingAction)}
                    value={editNotes}
                    onChange={(e) => setEditNotes(e.target.value)}
                    placeholder="Add internal patrol verification details, vessel registrations, enforcement dispatch notes, or internal closure reasons…"
                    style={{ ...inputStyle, resize: 'vertical', lineHeight: 1.5 }}
                  />
                </div>

                {/* 2. Public Resolution Summary (Visible to Citizen Reporter) */}
                <div
                  style={{
                    padding: '12px 14px',
                    borderRadius: '10px',
                    background: 'rgba(0,188,212,0.05)',
                    border: '1px solid rgba(0,188,212,0.28)',
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '8px',
                      flexWrap: 'wrap',
                      marginBottom: '6px',
                    }}
                  >
                    <label
                      style={{
                        ...labelStyle,
                        marginBottom: 0,
                        color: 'var(--teal)',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '5px',
                      }}
                    >
                      <MessageSquare size={11} />
                      Public Resolution Summary
                    </label>
                    <span
                      style={{
                        fontSize: '0.62rem',
                        fontWeight: 700,
                        textTransform: 'uppercase',
                        letterSpacing: '0.05em',
                        padding: '2px 7px',
                        borderRadius: '4px',
                        background: 'rgba(16,185,129,0.12)',
                        border: '1px solid rgba(16,185,129,0.32)',
                        color: '#10b981',
                      }}
                    >
                      Visible to Citizen Reporter
                    </span>
                  </div>
                  <textarea
                    rows={3}
                    disabled={!canReview || Boolean(savingAction)}
                    value={editPublicNote}
                    onChange={(e) => setEditPublicNote(e.target.value)}
                    placeholder="Write a sanitized public update (e.g., 'Rangers attended the site and cleared the marine debris.'). Required to mark an accepted report as Responded."
                    style={{ ...inputStyle, resize: 'vertical', lineHeight: 1.5 }}
                  />
                  <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)', marginTop: '6px', lineHeight: 1.4 }}>
                    Avoid names, license numbers, or sensitive enforcement details. Only this summary is shown on the citizen status tracker.
                  </div>
                </div>
              </div>

              {/* Modal Footer */}
              <div
                style={{
                  padding: '14px 22px',
                  borderTop: '1px solid var(--border)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '10px',
                  flexWrap: 'wrap',
                  background: 'var(--surface2)',
                  borderBottomLeftRadius: '14px',
                  borderBottomRightRadius: '14px',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  {canReview && selected.validation_status !== 'pending' && (
                    <button
                      type="button"
                      disabled={Boolean(savingAction)}
                      onClick={() => handleModalAction('pending')}
                      style={{
                        padding: '8px 12px',
                        borderRadius: '8px',
                        border: '1px solid var(--border)',
                        background: 'var(--surface)',
                        color: 'var(--text-dim)',
                        fontSize: '0.76rem',
                        fontWeight: 600,
                        cursor: savingAction ? 'wait' : 'pointer',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '6px',
                        fontFamily: 'inherit',
                      }}
                    >
                      {savingAction === 'pending' ? <Loader2 size={13} className="animate-spin" /> : <RotateCcw size={13} />}
                      Reset to Pending
                    </button>
                  )}
                </div>

                {canReview ? (
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      disabled={Boolean(savingAction)}
                      onClick={() => handleModalAction('save')}
                      style={{
                        padding: '8px 14px',
                        borderRadius: '8px',
                        border: '1px solid var(--border)',
                        background: 'var(--surface)',
                        color: 'var(--text)',
                        fontSize: '0.78rem',
                        fontWeight: 600,
                        cursor: savingAction ? 'wait' : 'pointer',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '6px',
                        fontFamily: 'inherit',
                      }}
                    >
                      {savingAction === 'save' ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
                      Save Notes
                    </button>

                    <button
                      type="button"
                      disabled={Boolean(savingAction)}
                      onClick={() => handleModalAction('escalate')}
                      title="Raise severity to High (4-5) and dispatch urgent alert to Park Managers"
                      style={{
                        padding: '8px 14px',
                        borderRadius: '8px',
                        border: '1px solid rgba(249,115,22,0.45)',
                        background: 'rgba(249,115,22,0.12)',
                        color: '#f97316',
                        fontSize: '0.78rem',
                        fontWeight: 700,
                        cursor: savingAction ? 'wait' : 'pointer',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '6px',
                        fontFamily: 'inherit',
                      }}
                    >
                      {savingAction === 'escalate' ? <Loader2 size={14} className="animate-spin" /> : <AlertTriangle size={14} />}
                      Escalate
                    </button>

                    <button
                      type="button"
                      disabled={Boolean(savingAction)}
                      onClick={() => handleModalAction('rejected')}
                      style={{
                        padding: '8px 14px',
                        borderRadius: '8px',
                        border: '1px solid rgba(239,68,68,0.4)',
                        background: 'rgba(239,68,68,0.12)',
                        color: '#ef4444',
                        fontSize: '0.78rem',
                        fontWeight: 700,
                        cursor: savingAction ? 'wait' : 'pointer',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '6px',
                        fontFamily: 'inherit',
                      }}
                    >
                      {savingAction === 'rejected' ? <Loader2 size={14} className="animate-spin" /> : <XCircle size={14} />}
                      Reject
                    </button>

                    {selected.validation_status === 'approved' ||
                    selected.validation_status === 'accepted' ||
                    selected.validation_status === 'responded' ||
                    selected.validation_status === 'resolved' ? (
                      <button
                        type="button"
                        disabled={Boolean(savingAction)}
                        onClick={() => handleModalAction('responded')}
                        title="Publish sanitized Public Resolution Summary to the citizen tracker and mark as Responded"
                        style={{
                          padding: '8px 16px',
                          borderRadius: '8px',
                          border: 'none',
                          background: 'linear-gradient(135deg, #00bcd4, #0d9488)',
                          color: '#ffffff',
                          fontSize: '0.78rem',
                          fontWeight: 700,
                          cursor: savingAction ? 'wait' : 'pointer',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '6px',
                          fontFamily: 'inherit',
                        }}
                      >
                        {savingAction === 'responded' ? (
                          <Loader2 size={14} className="animate-spin" />
                        ) : (
                          <MessageSquare size={14} />
                        )}
                        {selected.validation_status === 'responded'
                          ? 'Update Public Response'
                          : 'Mark Responded'}
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={Boolean(savingAction)}
                        onClick={() => handleModalAction('approved')}
                        style={{
                          padding: '8px 16px',
                          borderRadius: '8px',
                          border: 'none',
                          background: '#16a34a',
                          color: '#ffffff',
                          fontSize: '0.78rem',
                          fontWeight: 700,
                          cursor: savingAction ? 'wait' : 'pointer',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '6px',
                          fontFamily: 'inherit',
                        }}
                      >
                        {savingAction === 'approved' ? <Loader2 size={14} className="animate-spin" /> : <CheckCircle2 size={14} />}
                        Accept Report
                      </button>
                    )}
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setSelected(null)}
                    style={{
                      padding: '8px 14px',
                      borderRadius: '8px',
                      border: '1px solid var(--border)',
                      background: 'var(--surface)',
                      color: 'var(--text)',
                      fontSize: '0.78rem',
                      fontWeight: 600,
                      cursor: 'pointer',
                      fontFamily: 'inherit',
                    }}
                  >
                    Close
                  </button>
                )}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
