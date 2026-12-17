'use client'
import { useEffect, useState, useCallback, useRef } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import dynamic from 'next/dynamic'
import {
  Map as MapIcon,
  Edit3,
  Trash2,
  GitMerge,
  Sprout,
  Layers,
  CheckCircle2,
  Clock,
  Upload,
  Plus,
  Search,
  EyeOff,
  RotateCcw,
  ArrowUpRight,
  X,
  Save,
  Loader2,
  AlertTriangle,
} from 'lucide-react'
import { createClient, MANAGER_ROLES, resolveEffectiveRole } from '@/lib/supabase/client'
import { useDevice } from '@/lib/device'
import {
  LAYER_GROUPS,
  LAYER_GROUP_MAP,
  RESTORATION_TYPES,
  RESTORATION_TYPE_MAP,
  RESTORATION_STATUS_LABELS,
  getCobiStatusLabel,
  type CobiReviewStatus,
  type DuplicateClusterSummary,
  type EnrichedParkLayer,
  type LayerGroupId,
  type RestorationSite,
  type RestorationStatus,
  type RestorationType,
} from '@/lib/map/gis-catalog'

// Lazy-load uploader (uses shpjs which is large)
const ShapefileUploader = dynamic(() => import('@/components/map/ShapefileUploader'), { ssr: false })

type ActiveTab = 'catalog' | 'duplicates' | 'restoration'

const ADMIN_ROLES = ['system_admin']
const DEFINITION_ROLES = [...MANAGER_ROLES, 'scientist']

function useDebounce<T extends (...args: Parameters<T>) => void>(fn: T, delay: number): T {
  const ref = useRef<ReturnType<typeof setTimeout> | null>(null)
  return useCallback(
    (...args: Parameters<T>) => {
      if (ref.current) clearTimeout(ref.current)
      ref.current = setTimeout(() => fn(...args), delay)
    },
    [fn, delay]
  ) as T
}

function Toggle({ checked, onChange, disabled }: { checked: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => !disabled && onChange(!checked)}
      style={{
        width: '40px',
        height: '22px',
        borderRadius: '11px',
        border: 'none',
        cursor: disabled ? 'default' : 'pointer',
        background: checked ? '#0d9488' : 'var(--border)',
        position: 'relative',
        transition: 'background 180ms',
        flexShrink: 0,
        opacity: disabled ? 0.55 : 1,
      }}
    >
      <span
        style={{
          position: 'absolute',
          top: '3px',
          left: checked ? '21px' : '3px',
          width: '16px',
          height: '16px',
          borderRadius: '50%',
          background: '#fff',
          transition: 'left 180ms',
        }}
      />
    </button>
  )
}

interface DefinitionDraft {
  layerId: string
  whatItIs: string
  whyItMatters: string
  rulesGuidance: string
  groupId: LayerGroupId
  cobiStatus: CobiReviewStatus
  cobiNotes: string
}

interface RestorationFormState {
  id: string
  name: string
  restorationType: RestorationType
  status: RestorationStatus
  areaHa: string
  locationLabel: string
  whatItIs: string
  whyItMatters: string
  rulesGuidance: string
  targetSpecies: string
  leadPartner: string
  startedYear: string
  geojsonText: string
  isNew: boolean
}

const DEFAULT_POLYGON_TEMPLATE = JSON.stringify(
  {
    type: 'Feature',
    properties: { site_code: 'RS-NEW-01' },
    geometry: {
      type: 'Polygon',
      coordinates: [
        [
          [-61.7652, 17.0052],
          [-61.7634, 17.0052],
          [-61.7634, 17.0038],
          [-61.7652, 17.0038],
          [-61.7652, 17.0052],
        ],
      ],
    },
  },
  null,
  2
)

export default function LayerManagementPage() {
  const { isPhone } = useDevice()
  const router = useRouter()

  const [activeTab, setActiveTab] = useState<ActiveTab>('catalog')
  const [userRole, setUserRole] = useState<string | null>(null)
  const [allLayers, setAllLayers] = useState<EnrichedParkLayer[]>([])
  const [duplicateClusters, setDuplicateClusters] = useState<DuplicateClusterSummary[]>([])
  const [hiddenDuplicatesCount, setHiddenDuplicatesCount] = useState(0)
  const [restorationSites, setRestorationSites] = useState<RestorationSite[]>([])
  const [customAcaTileUrl, setCustomAcaTileUrl] = useState('')
  const [savingAcaUrl, setSavingAcaUrl] = useState(false)

  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [cobiFilter, setCobiFilter] = useState<'all' | 'pending' | 'verified'>('all')
  const [groupFilter, setGroupFilter] = useState<'all' | LayerGroupId>('all')
  const [restorationFilter, setRestorationFilter] = useState<'all' | RestorationType>('all')

  const [renamingId, setRenamingId] = useState<string | null>(null)
  const [renameVal, setRenameVal] = useState('')
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null)
  const [confirmDeleteRestId, setConfirmDeleteRestId] = useState<string | null>(null)
  const [showUpload, setShowUpload] = useState(false)
  const [savingIds, setSavingIds] = useState<Set<string>>(new Set())
  const [toast, setToast] = useState<{ type: 'ok' | 'err'; text: string } | null>(null)

  // Definition Editor state
  const [defDraft, setDefDraft] = useState<DefinitionDraft | null>(null)
  const [savingDef, setSavingDef] = useState(false)

  // Duplicate Merge busy state
  const [mergingKey, setMergingKey] = useState<string | null>(null)

  // Restoration Site Editor state
  const [restForm, setRestForm] = useState<RestorationFormState | null>(null)
  const [savingRest, setSavingRest] = useState(false)

  function showToast(type: 'ok' | 'err', text: string) {
    setToast({ type, text })
    setTimeout(() => setToast(null), 5000)
  }

  // Read initial tab from URL query string if linked directly from Park Map
  useEffect(() => {
    if (typeof window === 'undefined') return
    const params = new URLSearchParams(window.location.search)
    const tab = params.get('tab')
    if (tab === 'duplicates' || tab === 'restoration' || tab === 'catalog') {
      setActiveTab(tab)
    }
  }, [])

  // ── Auth check ────────────────────────────────────────────────────────────
  useEffect(() => {
    async function init() {
      const sb = createClient()
      const {
        data: { user },
      } = await sb.auth.getUser()
      if (!user) {
        router.push('/')
        return
      }
      const { data: p } = await sb.from('profiles').select('role').eq('id', user.id).single()
      const role = p?.role ? resolveEffectiveRole(p.role, user.app_metadata) : null
      setUserRole(role)
      if (!role) {
        router.push('/')
        return
      }
    }
    init()
  }, [router])

  // ── Load full GIS governance + restoration data ───────────────────────────
  const fetchAllData = useCallback(async () => {
    try {
      const [govRes, restRes] = await Promise.all([
        fetch('/api/admin/gis-governance', { credentials: 'include' }),
        fetch('/api/admin/restoration-sites', { credentials: 'include' }),
      ])
      if (govRes.ok) {
        const gData = await govRes.json()
        setAllLayers(gData.allLayers ?? [])
        setDuplicateClusters(gData.duplicateClusters ?? [])
        setHiddenDuplicatesCount(gData.hiddenDuplicatesCount ?? 0)
        setCustomAcaTileUrl(gData.governance?.customAcaTileUrl ?? '')
      }
      if (restRes.ok) {
        const rData = await restRes.json()
        setRestorationSites(rData.sites ?? [])
      }
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchAllData()
  }, [fetchAllData])

  const canManageLayers = MANAGER_ROLES.includes(userRole as never)
  const canEditDefinitions = DEFINITION_ROLES.includes(userRole ?? '')
  const isAdmin = ADMIN_ROLES.includes(userRole ?? '')

  function optimisticUpdate(id: string, changes: Partial<EnrichedParkLayer>) {
    setAllLayers((prev) => prev.map((l) => (l.id === id ? { ...l, ...changes } : l)))
  }

  async function persistLayerPatch(id: string, changes: Record<string, unknown>) {
    setSavingIds((prev) => new Set(prev).add(id))
    const sb = createClient()
    await sb.from('park_layers').update(changes).eq('id', id)
    setSavingIds((prev) => {
      const s = new Set(prev)
      s.delete(id)
      return s
    })
  }

  const debouncedPersist = useDebounce(persistLayerPatch, 500)

  function handleToggle(id: string, current: boolean) {
    optimisticUpdate(id, { is_visible: !current })
    persistLayerPatch(id, { is_visible: !current })
  }

  function handleColor(id: string, color: string) {
    optimisticUpdate(id, { color })
    debouncedPersist(id, { color })
  }

  function handleOpacity(id: string, opacity: number) {
    optimisticUpdate(id, { opacity })
    debouncedPersist(id, { opacity })
  }

  function startRename(layer: EnrichedParkLayer) {
    if (!canManageLayers) return
    setRenamingId(layer.id)
    setRenameVal(layer.name)
  }

  async function commitRename(id: string) {
    const trimmed = renameVal.trim()
    if (trimmed && trimmed !== allLayers.find((l) => l.id === id)?.name) {
      optimisticUpdate(id, { name: trimmed })
      await persistLayerPatch(id, { name: trimmed })
      await fetchAllData()
    }
    setRenamingId(null)
  }

  async function deleteLayer(id: string) {
    if (!isAdmin) return
    const sb = createClient()
    await sb.from('park_layers').delete().eq('id', id)
    setConfirmDeleteId(null)
    showToast('ok', 'Layer removed from database.')
    await fetchAllData()
  }

  // ── COBI Definition Editor ────────────────────────────────────────────────
  function openDefinitionEditor(layer: EnrichedParkLayer) {
    setDefDraft({
      layerId: layer.id,
      whatItIs: layer.definition.whatItIs,
      whyItMatters: layer.definition.whyItMatters,
      rulesGuidance: layer.definition.rulesGuidance,
      groupId: layer.groupId,
      cobiStatus: layer.definition.cobiStatus,
      cobiNotes: layer.definition.cobiNotes ?? '',
    })
  }

  async function saveDefinitionDraft(e: React.FormEvent) {
    e.preventDefault()
    if (!defDraft) return
    setSavingDef(true)
    try {
      const res = await fetch('/api/admin/gis-governance', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(defDraft),
      })
      const json = await res.json()
      if (!res.ok) throw new Error(json.error || 'Failed to save definition.')
      showToast('ok', 'Plain-language definition & COBI status updated on all Park Maps.')
      setDefDraft(null)
      await fetchAllData()
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Save failed.')
    } finally {
      setSavingDef(false)
    }
  }

  async function saveCustomAcaUrl(e: React.FormEvent) {
    e.preventDefault()
    setSavingAcaUrl(true)
    try {
      const res = await fetch('/api/admin/gis-governance', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ mode: 'aca_tile_url', customAcaTileUrl }),
      })
      const json = await res.json()
      if (!res.ok) throw new Error(json.error || 'Failed to update Allen Coral Atlas tile URL.')
      showToast('ok', 'Allen Coral Atlas tile endpoint saved.')
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Update failed.')
    } finally {
      setSavingAcaUrl(false)
    }
  }

  // ── Duplicate Consolidation Actions ───────────────────────────────────────
  async function handleDuplicateAction(
    action: 'merge' | 'archive' | 'unarchive' | 'promote',
    payload: Record<string, string>,
    busyKey: string
  ) {
    setMergingKey(busyKey)
    try {
      const res = await fetch('/api/admin/gis-duplicates', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ action, ...payload }),
      })
      const json = await res.json()
      if (!res.ok) throw new Error(json.error || 'Consolidation action failed.')
      showToast('ok', json.message || 'Duplicate layer updated.')
      await fetchAllData()
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Action failed.')
    } finally {
      setMergingKey(null)
    }
  }

  // ── Restoration Site Editor Actions ───────────────────────────────────────
  function openNewRestorationForm(defaultType: RestorationType = 'seagrass') {
    const typeMeta = RESTORATION_TYPE_MAP[defaultType]
    setRestForm({
      id: '',
      name: '',
      restorationType: defaultType,
      status: 'active_restoration',
      areaHa: '2.0',
      locationLabel: 'English Harbour / NDNP',
      whatItIs: typeMeta.whatItIs,
      whyItMatters: typeMeta.whyItMatters,
      rulesGuidance: typeMeta.rulesGuidance,
      targetSpecies: '',
      leadPartner: 'NPA Marine & Terrestrial Team',
      startedYear: String(new Date().getFullYear()),
      geojsonText: DEFAULT_POLYGON_TEMPLATE,
      isNew: true,
    })
  }

  function openEditRestorationForm(site: RestorationSite) {
    setRestForm({
      id: site.id,
      name: site.name,
      restorationType: site.restorationType,
      status: site.status,
      areaHa: String(site.areaHa),
      locationLabel: site.locationLabel,
      whatItIs: site.whatItIs,
      whyItMatters: site.whyItMatters,
      rulesGuidance: site.rulesGuidance,
      targetSpecies: site.targetSpecies,
      leadPartner: site.leadPartner,
      startedYear: String(site.startedYear),
      geojsonText: JSON.stringify(site.geojson, null, 2),
      isNew: false,
    })
  }

  async function saveRestorationForm(e: React.FormEvent) {
    e.preventDefault()
    if (!restForm) return
    setSavingRest(true)
    try {
      let parsedGeojson: unknown
      try {
        parsedGeojson = JSON.parse(restForm.geojsonText)
      } catch {
        throw new Error('GeoJSON boundary is not valid JSON. Please check brackets and coordinates.')
      }

      const res = await fetch('/api/admin/restoration-sites', {
        method: restForm.isNew ? 'POST' : 'PUT',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          id: restForm.id || undefined,
          name: restForm.name,
          restorationType: restForm.restorationType,
          status: restForm.status,
          areaHa: Number(restForm.areaHa),
          locationLabel: restForm.locationLabel,
          whatItIs: restForm.whatItIs,
          whyItMatters: restForm.whyItMatters,
          rulesGuidance: restForm.rulesGuidance,
          targetSpecies: restForm.targetSpecies,
          leadPartner: restForm.leadPartner,
          startedYear: Number(restForm.startedYear),
          geojson: parsedGeojson,
        }),
      })
      const json = await res.json()
      if (!res.ok) throw new Error(json.error || 'Failed to save restoration site.')
      setRestorationSites(json.sites ?? [])
      setRestForm(null)
      showToast('ok', restForm.isNew ? 'Restoration site added to Park Map.' : 'Restoration site updated.')
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Save failed.')
    } finally {
      setSavingRest(false)
    }
  }

  async function deleteRestorationSite(id: string) {
    try {
      const res = await fetch(`/api/admin/restoration-sites?id=${encodeURIComponent(id)}`, {
        method: 'DELETE',
        credentials: 'include',
      })
      const json = await res.json()
      if (!res.ok) throw new Error(json.error || 'Failed to remove site.')
      setRestorationSites(json.sites ?? [])
      setConfirmDeleteRestId(null)
      showToast('ok', 'Restoration site removed.')
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Delete failed.')
    }
  }

  async function handleGeojsonFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file || !restForm) return
    try {
      const text = await file.text()
      const parsed = JSON.parse(text)
      setRestForm({ ...restForm, geojsonText: JSON.stringify(parsed, null, 2) })
      showToast('ok', `Loaded boundary from ${file.name}`)
    } catch {
      showToast('err', 'Could not parse uploaded GeoJSON file.')
    }
  }

  // ── Derived lists & metrics ───────────────────────────────────────────────
  const canonicalLayers = allLayers.filter((l) => !l.isAutoSuppressed)
  const suppressedLayers = allLayers.filter((l) => l.isAutoSuppressed)
  const pendingCobiCount = canonicalLayers.filter((l) => l.definition.cobiStatus === 'pending_cobi_review').length
  const verifiedCobiCount = canonicalLayers.filter((l) => l.definition.cobiStatus === 'cobi_verified').length

  const filteredCatalog = canonicalLayers.filter((l) => {
    const q = search.trim().toLowerCase()
    const matchesQuery =
      !q ||
      l.name.toLowerCase().includes(q) ||
      (l.file_name ?? '').toLowerCase().includes(q) ||
      l.definition.whatItIs.toLowerCase().includes(q)
    const matchesCobi =
      cobiFilter === 'all' ||
      (cobiFilter === 'pending' && l.definition.cobiStatus === 'pending_cobi_review') ||
      (cobiFilter === 'verified' && l.definition.cobiStatus === 'cobi_verified')
    const matchesGroup = groupFilter === 'all' || l.groupId === groupFilter
    return matchesQuery && matchesCobi && matchesGroup
  })

  const filteredRestoration = restorationSites.filter(
    (s) => restorationFilter === 'all' || s.restorationType === restorationFilter
  )

  if (loading) {
    return (
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%', color: 'var(--text-muted)', gap: '10px', fontSize: '0.85rem' }}>
        <Loader2 size={18} style={{ animation: 'spin 1s linear infinite' }} />
        Loading GIS layer governance…
        <style>{`@keyframes spin{to{transform:rotate(360deg)}}`}</style>
      </div>
    )
  }

  return (
    <div className="app-page" style={{ maxWidth: '1240px', fontFamily: 'var(--font-jakarta)' }}>
      {/* Toast banner */}
      {toast && (
        <div
          style={{
            marginBottom: '16px',
            padding: '10px 14px',
            borderRadius: '8px',
            border: `1px solid ${toast.type === 'ok' ? 'rgba(16,185,129,0.4)' : 'rgba(239,68,68,0.4)'}`,
            background: toast.type === 'ok' ? 'rgba(16,185,129,0.1)' : 'rgba(239,68,68,0.1)',
            color: toast.type === 'ok' ? '#10b981' : '#fca5a5',
            fontSize: '13px',
            fontWeight: 600,
          }}
        >
          {toast.text}
        </div>
      )}

      {/* ── Top Header ── */}
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: '18px', gap: '16px', flexWrap: 'wrap' }}>
        <div>
          <h1 style={{ fontSize: isPhone ? '20px' : '22px', fontWeight: 800, color: 'var(--text)', letterSpacing: '-0.3px', marginBottom: '4px' }}>
            GIS Layer Clarity &amp; Governance
          </h1>
          <p style={{ fontSize: '13px', color: 'var(--text-muted)' }}>
            Manage citizen-friendly COBI layer definitions, consolidate duplicate shapefiles, and maintain NDNP restoration sites
          </p>
        </div>

        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
          <Link
            href="/dashboard/maps"
            style={{
              padding: '8px 13px',
              border: '1px solid var(--border)',
              borderRadius: '8px',
              background: 'var(--surface)',
              color: 'var(--text)',
              fontSize: '12px',
              fontWeight: 700,
              textDecoration: 'none',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
            }}
          >
            <MapIcon size={13} />
            <span>Open Park Map</span>
            <ArrowUpRight size={12} />
          </Link>
          {isAdmin && (
            <button
              type="button"
              onClick={() => setShowUpload((v) => !v)}
              style={{
                padding: '8px 14px',
                background: '#0d9488',
                border: 'none',
                borderRadius: '8px',
                color: '#fff',
                fontSize: '12px',
                fontWeight: 700,
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
              }}
            >
              <Upload size={13} />
              <span>Upload Shapefile</span>
            </button>
          )}
        </div>
      </div>

      {/* ── Upload panel ── */}
      {showUpload && isAdmin && (
        <div style={{ marginBottom: '20px', background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: '10px', padding: '18px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
            <div style={{ fontSize: '14px', fontWeight: 700, color: 'var(--teal)' }}>Upload New Shapefile Layer (.zip)</div>
            <button
              type="button"
              onClick={() => setShowUpload(false)}
              style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}
            >
              <X size={16} />
            </button>
          </div>
          <ShapefileUploader
            onDone={() => {
              setShowUpload(false)
              fetchAllData()
            }}
          />
        </div>
      )}

      {/* ── Precision KPI Strip (Zero-pill, flat 1px border, tabular numerals) ── */}
      <div style={{ display: 'grid', gridTemplateColumns: isPhone ? 'repeat(2, 1fr)' : 'repeat(4, 1fr)', gap: '12px', marginBottom: '18px' }}>
        {[
          { label: 'Canonical Map Layers', val: canonicalLayers.length, sub: `${allLayers.length} total in database`, color: 'var(--teal)' },
          { label: 'Pending COBI Review', val: pendingCobiCount, sub: `${verifiedCobiCount} verified by COBI`, color: pendingCobiCount > 0 ? '#f59e0b' : '#10b981' },
          { label: 'Suppressed Duplicates', val: hiddenDuplicatesCount, sub: `${duplicateClusters.length} overlapping group${duplicateClusters.length !== 1 ? 's' : ''}`, color: hiddenDuplicatesCount > 0 ? '#ef4444' : '#10b981' },
          { label: 'Restoration Sites', val: restorationSites.length, sub: '4 restoration types active', color: '#10b981' },
        ].map((stat) => (
          <div
            key={stat.label}
            style={{
              background: 'var(--surface)',
              border: '1px solid var(--border)',
              borderRadius: '10px',
              padding: '14px 16px',
            }}
          >
            <div style={{ fontSize: '11px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--text-muted)', marginBottom: '4px' }}>
              {stat.label}
            </div>
            <div style={{ fontSize: '24px', fontWeight: 800, fontFamily: 'monospace', fontVariantNumeric: 'tabular-nums', color: stat.color }}>
              {stat.val}
            </div>
            <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '2px' }}>{stat.sub}</div>
          </div>
        ))}
      </div>

      {/* ── Workspace Tabs ── */}
      <div style={{ display: 'flex', gap: '4px', borderBottom: '1px solid var(--border)', marginBottom: '18px', overflowX: 'auto' }}>
        {(
          [
            { id: 'catalog' as const, label: 'Layer Catalog & COBI Definitions', count: canonicalLayers.length, icon: Layers },
            { id: 'duplicates' as const, label: 'Duplicate Consolidation Tool', count: duplicateClusters.length + suppressedLayers.length, icon: GitMerge },
            { id: 'restoration' as const, label: 'Restoration Sites Manager', count: restorationSites.length, icon: Sprout },
          ]
        ).map((tab) => {
          const Icon = tab.icon
          const active = activeTab === tab.id
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '7px',
                padding: '10px 14px',
                background: 'transparent',
                border: 'none',
                borderBottom: active ? '2px solid var(--teal)' : '2px solid transparent',
                color: active ? 'var(--text)' : 'var(--text-muted)',
                fontSize: '13px',
                fontWeight: active ? 800 : 600,
                cursor: 'pointer',
                whiteSpace: 'nowrap',
              }}
            >
              <Icon size={14} style={{ color: active ? 'var(--teal)' : 'var(--text-muted)' }} />
              <span>{tab.label}</span>
              <span style={{ fontFamily: 'monospace', fontSize: '11px', color: active ? 'var(--teal)' : 'var(--text-muted)' }}>
                ({tab.count})
              </span>
            </button>
          )
        })}
      </div>

      {/* ══════════════════════════════════════════════════════════════════════ */}
      {/* TAB 1: LAYER CATALOG & COBI DEFINITIONS                               */}
      {/* ══════════════════════════════════════════════════════════════════════ */}
      {activeTab === 'catalog' && (
        <div>
          {/* Filters Bar */}
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', alignItems: 'center', marginBottom: '16px' }}>
            <div style={{ position: 'relative', flex: '1 1 240px', maxWidth: '340px' }}>
              <Search size={14} style={{ position: 'absolute', left: '11px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
              <input
                placeholder="Search layers or plain-English descriptions…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                style={{
                  width: '100%',
                  padding: '8px 12px 8px 34px',
                  background: 'var(--surface)',
                  border: '1px solid var(--border)',
                  borderRadius: '8px',
                  color: 'var(--text)',
                  fontSize: '13px',
                  outline: 'none',
                }}
              />
            </div>

            <select
              value={groupFilter}
              onChange={(e) => setGroupFilter(e.target.value as 'all' | LayerGroupId)}
              style={{
                padding: '8px 10px',
                background: 'var(--surface)',
                border: '1px solid var(--border)',
                borderRadius: '8px',
                color: 'var(--text)',
                fontSize: '12px',
                fontWeight: 600,
              }}
            >
              <option value="all">All Layer Groups</option>
              {LAYER_GROUPS.filter((g) => g.id !== 'restoration').map((g) => (
                <option key={g.id} value={g.id}>
                  {g.label}
                </option>
              ))}
            </select>

            <select
              value={cobiFilter}
              onChange={(e) => setCobiFilter(e.target.value as 'all' | 'pending' | 'verified')}
              style={{
                padding: '8px 10px',
                background: 'var(--surface)',
                border: '1px solid var(--border)',
                borderRadius: '8px',
                color: 'var(--text)',
                fontSize: '12px',
                fontWeight: 600,
              }}
            >
              <option value="all">All COBI Statuses</option>
              <option value="pending">Needs COBI Review ({pendingCobiCount})</option>
              <option value="verified">Verified by COBI ({verifiedCobiCount})</option>
            </select>
          </div>

          {/* COBI Definition Slide-Down Editor */}
          {defDraft && (
            <form
              onSubmit={saveDefinitionDraft}
              style={{
                marginBottom: '18px',
                background: 'var(--surface)',
                border: '1px solid var(--teal)',
                borderRadius: '10px',
                padding: '18px',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
                <div>
                  <div style={{ fontSize: '14px', fontWeight: 800, color: 'var(--text)' }}>
                    Edit Plain-Language Definition — {allLayers.find((l) => l.id === defDraft.layerId)?.name}
                  </div>
                  <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                    Shown in both the Park Map sidebar dropdown and map click popups for citizens &amp; staff
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setDefDraft(null)}
                  style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}
                >
                  <X size={16} />
                </button>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: isPhone ? '1fr' : '1fr 1fr', gap: '12px', marginBottom: '12px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: 'var(--text-muted)', marginBottom: '4px', textTransform: 'uppercase' }}>
                    Parent Layer Group
                  </label>
                  <select
                    value={defDraft.groupId}
                    onChange={(e) => setDefDraft({ ...defDraft, groupId: e.target.value as LayerGroupId })}
                    style={{ width: '100%', padding: '8px 10px', background: 'var(--surface2)', border: '1px solid var(--border)', borderRadius: '7px', color: 'var(--text)', fontSize: '13px' }}
                  >
                    {LAYER_GROUPS.filter((g) => g.id !== 'restoration').map((g) => (
                      <option key={g.id} value={g.id}>
                        {g.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: 'var(--text-muted)', marginBottom: '4px', textTransform: 'uppercase' }}>
                    COBI Team Definition Status
                  </label>
                  <select
                    value={defDraft.cobiStatus}
                    onChange={(e) => setDefDraft({ ...defDraft, cobiStatus: e.target.value as CobiReviewStatus })}
                    style={{ width: '100%', padding: '8px 10px', background: 'var(--surface2)', border: '1px solid var(--border)', borderRadius: '7px', color: 'var(--text)', fontSize: '13px' }}
                  >
                    <option value="cobi_verified">Verified by COBI</option>
                    <option value="pending_cobi_review">Draft · Pending COBI Review</option>
                    <option value="custom">Park Manager Updated</option>
                  </select>
                </div>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginBottom: '14px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: 'var(--text-muted)', marginBottom: '4px', textTransform: 'uppercase' }}>
                    What this zone is (Layman&apos;s Terms)
                  </label>
                  <textarea
                    rows={2}
                    required
                    value={defDraft.whatItIs}
                    onChange={(e) => setDefDraft({ ...defDraft, whatItIs: e.target.value })}
                    style={{ width: '100%', padding: '8px 10px', background: 'var(--surface2)', border: '1px solid var(--border)', borderRadius: '7px', color: 'var(--text)', fontSize: '13px', fontFamily: 'inherit' }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: 'var(--text-muted)', marginBottom: '4px', textTransform: 'uppercase' }}>
                    Why it matters
                  </label>
                  <textarea
                    rows={2}
                    value={defDraft.whyItMatters}
                    onChange={(e) => setDefDraft({ ...defDraft, whyItMatters: e.target.value })}
                    style={{ width: '100%', padding: '8px 10px', background: 'var(--surface2)', border: '1px solid var(--border)', borderRadius: '7px', color: 'var(--text)', fontSize: '13px', fontFamily: 'inherit' }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: 'var(--text-muted)', marginBottom: '4px', textTransform: 'uppercase' }}>
                    Rules &amp; Guidance for Citizens / Boaters
                  </label>
                  <textarea
                    rows={2}
                    value={defDraft.rulesGuidance}
                    onChange={(e) => setDefDraft({ ...defDraft, rulesGuidance: e.target.value })}
                    style={{ width: '100%', padding: '8px 10px', background: 'var(--surface2)', border: '1px solid var(--border)', borderRadius: '7px', color: 'var(--text)', fontSize: '13px', fontFamily: 'inherit' }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: 'var(--text-muted)', marginBottom: '4px', textTransform: 'uppercase' }}>
                    COBI Editorial Note (Internal)
                  </label>
                  <input
                    value={defDraft.cobiNotes}
                    onChange={(e) => setDefDraft({ ...defDraft, cobiNotes: e.target.value })}
                    placeholder="e.g., Confirmed with COBI marine spatial zoning brief 2026"
                    style={{ width: '100%', padding: '8px 10px', background: 'var(--surface2)', border: '1px solid var(--border)', borderRadius: '7px', color: 'var(--text)', fontSize: '13px' }}
                  />
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
                <button
                  type="button"
                  onClick={() => setDefDraft(null)}
                  style={{ padding: '8px 14px', borderRadius: '7px', border: '1px solid var(--border)', background: 'var(--surface2)', color: 'var(--text-muted)', fontSize: '12px', fontWeight: 700, cursor: 'pointer' }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingDef}
                  style={{
                    padding: '8px 16px',
                    borderRadius: '7px',
                    border: 'none',
                    background: '#0d9488',
                    color: '#fff',
                    fontSize: '12px',
                    fontWeight: 700,
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                  }}
                >
                  <Save size={13} />
                  <span>{savingDef ? 'Saving…' : 'Save COBI Definition'}</span>
                </button>
              </div>
            </form>
          )}

          {/* Canonical Layers List */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginBottom: '22px' }}>
            {filteredCatalog.map((layer) => {
              const cobiMeta = getCobiStatusLabel(layer.definition.cobiStatus)
              const groupMeta = LAYER_GROUP_MAP[layer.groupId]
              const isSaving = savingIds.has(layer.id)

              return (
                <div
                  key={layer.id}
                  style={{
                    background: 'var(--surface)',
                    border: '1px solid var(--border)',
                    borderRadius: '10px',
                    padding: '14px 16px',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '12px', flexWrap: 'wrap', marginBottom: '10px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flex: '1 1 260px', minWidth: 0 }}>
                      {/* Color picker */}
                      <div
                        style={{
                          width: '24px',
                          height: '24px',
                          borderRadius: '6px',
                          background: layer.color,
                          border: '1px solid var(--border)',
                          position: 'relative',
                          overflow: 'hidden',
                          flexShrink: 0,
                        }}
                      >
                        {canManageLayers && (
                          <input
                            type="color"
                            value={layer.color}
                            onChange={(e) => handleColor(layer.id, e.target.value)}
                            style={{ position: 'absolute', inset: '-4px', width: 'calc(100% + 8px)', height: 'calc(100% + 8px)', opacity: 0, cursor: 'pointer' }}
                            title="Change colour"
                          />
                        )}
                      </div>

                      <div style={{ minWidth: 0, flex: 1 }}>
                        {renamingId === layer.id ? (
                          <input
                            autoFocus
                            value={renameVal}
                            onChange={(e) => setRenameVal(e.target.value)}
                            onBlur={() => commitRename(layer.id)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') commitRename(layer.id)
                              if (e.key === 'Escape') setRenamingId(null)
                            }}
                            style={{ width: '100%', fontSize: '14px', fontWeight: 700, background: 'var(--surface2)', border: '1px solid var(--teal)', borderRadius: '5px', color: 'var(--text)', padding: '3px 7px' }}
                          />
                        ) : (
                          <div style={{ fontSize: '14px', fontWeight: 700, color: 'var(--text)' }}>
                            {layer.name}
                          </div>
                        )}
                        <div style={{ fontSize: '11.5px', color: 'var(--text-muted)', marginTop: '2px', fontVariantNumeric: 'tabular-nums' }}>
                          {groupMeta.label} · {layer.feature_count ?? 0} features ·{' '}
                          <span style={{ color: cobiMeta.color, fontWeight: 700 }}>
                            {layer.definition.cobiStatus === 'cobi_verified' ? (
                              <CheckCircle2 size={11} style={{ display: 'inline', verticalAlign: '-1px', marginRight: '3px' }} />
                            ) : (
                              <Clock size={11} style={{ display: 'inline', verticalAlign: '-1px', marginRight: '3px' }} />
                            )}
                            {cobiMeta.label}
                          </span>
                          {isSaving && ' · Saving…'}
                        </div>
                      </div>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                      {canEditDefinitions && (
                        <button
                          type="button"
                          onClick={() => openDefinitionEditor(layer)}
                          style={{
                            padding: '6px 10px',
                            borderRadius: '6px',
                            border: '1px solid var(--border)',
                            background: 'var(--surface2)',
                            color: 'var(--text)',
                            fontSize: '11.5px',
                            fontWeight: 700,
                            cursor: 'pointer',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '5px',
                          }}
                        >
                          <Edit3 size={12} />
                          <span>Edit COBI Definition</span>
                        </button>
                      )}
                      {canManageLayers && (
                        <button
                          type="button"
                          onClick={() => startRename(layer)}
                          style={{
                            padding: '6px 10px',
                            borderRadius: '6px',
                            border: '1px solid var(--border)',
                            background: 'var(--surface2)',
                            color: 'var(--text-muted)',
                            fontSize: '11.5px',
                            fontWeight: 600,
                            cursor: 'pointer',
                          }}
                        >
                          Rename
                        </button>
                      )}
                      {isAdmin &&
                        (confirmDeleteId === layer.id ? (
                          <div style={{ display: 'inline-flex', gap: '4px' }}>
                            <button
                              type="button"
                              onClick={() => deleteLayer(layer.id)}
                              style={{ padding: '6px 9px', borderRadius: '6px', border: 'none', background: '#dc2626', color: '#fff', fontSize: '11px', fontWeight: 700, cursor: 'pointer' }}
                            >
                              Confirm Delete
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              style={{ padding: '6px 8px', borderRadius: '6px', border: '1px solid var(--border)', background: 'var(--surface2)', color: 'var(--text-muted)', fontSize: '11px', cursor: 'pointer' }}
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(layer.id)}
                            title="Delete layer"
                            style={{
                              padding: '6px 8px',
                              borderRadius: '6px',
                              border: '1px solid rgba(239,68,68,0.25)',
                              background: 'transparent',
                              color: '#f87171',
                              cursor: 'pointer',
                              display: 'inline-flex',
                              alignItems: 'center',
                            }}
                          >
                            <Trash2 size={13} />
                          </button>
                        ))}
                      <Toggle
                        checked={layer.is_visible}
                        disabled={!canManageLayers}
                        onChange={() => handleToggle(layer.id, layer.is_visible)}
                      />
                    </div>
                  </div>

                  {/* Layman's-term preview */}
                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: isPhone ? '1fr' : '1.4fr 1.2fr 0.8fr',
                      gap: '12px',
                      paddingTop: '10px',
                      borderTop: '1px solid var(--border)',
                      fontSize: '12px',
                      lineHeight: 1.5,
                    }}
                  >
                    <div>
                      <div style={{ fontSize: '10px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--text-muted)', marginBottom: '2px' }}>
                        What it is
                      </div>
                      <div style={{ color: 'var(--text)' }}>{layer.definition.whatItIs}</div>
                    </div>
                    <div>
                      <div style={{ fontSize: '10px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--text-muted)', marginBottom: '2px' }}>
                        Rules &amp; Guidance
                      </div>
                      <div style={{ color: 'var(--text-muted)' }}>{layer.definition.rulesGuidance}</div>
                    </div>
                    <div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '10px', fontWeight: 700, textTransform: 'uppercase', color: 'var(--text-muted)', marginBottom: '4px' }}>
                        <span>Map Opacity</span>
                        <span style={{ fontFamily: 'monospace' }}>{Math.round(layer.opacity * 100)}%</span>
                      </div>
                      <input
                        type="range"
                        min="0.05"
                        max="1"
                        step="0.05"
                        disabled={!canManageLayers}
                        value={layer.opacity}
                        onChange={(e) => handleOpacity(layer.id, parseFloat(e.target.value))}
                        style={{ width: '100%', accentColor: layer.color, cursor: canManageLayers ? 'pointer' : 'default' }}
                      />
                    </div>
                  </div>
                </div>
              )
            })}

            {filteredCatalog.length === 0 && (
              <div style={{ textAlign: 'center', padding: '44px 20px', border: '1px solid var(--border)', borderRadius: '10px', color: 'var(--text-muted)', fontSize: '13px' }}>
                No canonical GIS layers match the current filter.
              </div>
            )}
          </div>

          {/* Optional Custom Allen Coral Atlas Tile Endpoint */}
          {canEditDefinitions && (
            <form
              onSubmit={saveCustomAcaUrl}
              style={{
                background: 'var(--surface)',
                border: '1px solid var(--border)',
                borderRadius: '10px',
                padding: '14px 16px',
                display: 'flex',
                flexWrap: 'wrap',
                gap: '10px',
                alignItems: 'flex-end',
              }}
            >
              <div style={{ flex: '1 1 320px' }}>
                <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--text-muted)', marginBottom: '4px' }}>
                  Optional Allen Coral Atlas / Google Earth Engine HTTPS Tile URL
                </label>
                <input
                  value={customAcaTileUrl}
                  onChange={(e) => setCustomAcaTileUrl(e.target.value)}
                  placeholder="https://earthengine.googleapis.com/v1/.../{z}/{x}/{y} (leave blank to use built-in NDNP benthic overlay)"
                  style={{ width: '100%', padding: '8px 10px', background: 'var(--surface2)', border: '1px solid var(--border)', borderRadius: '7px', color: 'var(--text)', fontSize: '12px', fontFamily: 'monospace' }}
                />
              </div>
              <button
                type="submit"
                disabled={savingAcaUrl}
                style={{ padding: '8px 14px', borderRadius: '7px', border: '1px solid var(--border)', background: 'var(--surface2)', color: 'var(--text)', fontSize: '12px', fontWeight: 700, cursor: 'pointer' }}
              >
                {savingAcaUrl ? 'Saving…' : 'Save Tile Feed'}
              </button>
            </form>
          )}
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════════════════ */}
      {/* TAB 2: DUPLICATE LAYER CONSOLIDATION TOOL                             */}
      {/* ══════════════════════════════════════════════════════════════════════ */}
      {activeTab === 'duplicates' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <div style={{ padding: '12px 16px', borderRadius: '10px', border: '1px solid var(--border)', background: 'var(--surface)', fontSize: '12.5px', color: 'var(--text-muted)', lineHeight: 1.55 }}>
            <strong style={{ color: 'var(--text)' }}>Automatic Map Deduplication Active:</strong> Known overlapping pairs (
            <em>Navigation Channel / Channel</em>, <em>Wetlands / Mangrove Zone</em>, and duplicate <em>No-Propeller Zone</em> layers) are automatically suppressed from citizen and staff maps so only the canonical zone is shown. Use the consolidation tools below to safely merge unique GeoJSON geometries into the canonical layer or restore archived layers.
          </div>

          {duplicateClusters.length === 0 && suppressedLayers.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '48px 24px', border: '1px solid var(--border)', borderRadius: '10px', background: 'var(--surface)' }}>
              <CheckCircle2 size={24} style={{ color: '#10b981', margin: '0 auto 8px' }} />
              <div style={{ fontSize: '14px', fontWeight: 700, color: 'var(--text)', marginBottom: '4px' }}>
                No Duplicate GIS Layers Detected
              </div>
              <div style={{ fontSize: '12.5px', color: 'var(--text-muted)' }}>
                All uploaded shapefiles have unique canonical boundaries. If overlapping layers such as “Channel” or “Wetlands” are uploaded in the future, they will be flagged here automatically.
              </div>
            </div>
          ) : (
            <>
              {duplicateClusters.map((cluster) => (
                <div
                  key={cluster.clusterKey}
                  style={{
                    background: 'var(--surface)',
                    border: '1px solid var(--border)',
                    borderRadius: '10px',
                    padding: '16px',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '12px', marginBottom: '12px' }}>
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '14px', fontWeight: 800, color: 'var(--text)' }}>
                        <AlertTriangle size={15} style={{ color: '#f59e0b' }} />
                        <span>Duplicate Group: {cluster.canonicalTitle}</span>
                      </div>
                      <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '2px' }}>{cluster.reason}</div>
                    </div>
                  </div>

                  {/* Canonical Row */}
                  <div
                    style={{
                      padding: '10px 12px',
                      borderRadius: '8px',
                      border: '1px solid rgba(16,185,129,0.35)',
                      background: 'rgba(16,185,129,0.06)',
                      marginBottom: '10px',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '10px',
                      flexWrap: 'wrap',
                    }}
                  >
                    <div>
                      <div style={{ fontSize: '13px', fontWeight: 700, color: 'var(--text)' }}>
                        {cluster.canonicalLayer.name}
                      </div>
                      <div style={{ fontSize: '11.5px', color: 'var(--text-muted)', fontVariantNumeric: 'tabular-nums' }}>
                        <span style={{ color: '#10b981', fontWeight: 700 }}>Primary Canonical Layer (Shown on Map)</span> · {cluster.canonicalLayer.feature_count ?? 0} features
                        {cluster.canonicalLayer.file_name ? ` · ${cluster.canonicalLayer.file_name}` : ''}
                      </div>
                    </div>
                  </div>

                  {/* Duplicate Candidate Rows */}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    {cluster.duplicateLayers.map((dup) => {
                      const busy = mergingKey === dup.id
                      return (
                        <div
                          key={dup.id}
                          style={{
                            padding: '10px 12px',
                            borderRadius: '8px',
                            border: '1px solid var(--border)',
                            background: 'var(--surface2)',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            gap: '10px',
                            flexWrap: 'wrap',
                          }}
                        >
                          <div>
                            <div style={{ fontSize: '13px', fontWeight: 700, color: 'var(--text)' }}>{dup.name}</div>
                            <div style={{ fontSize: '11.5px', color: 'var(--text-muted)', fontVariantNumeric: 'tabular-nums' }}>
                              <span style={{ color: dup.isAutoSuppressed ? '#f59e0b' : 'var(--teal)', fontWeight: 700 }}>
                                {dup.isAutoSuppressed ? 'Hidden Duplicate on Map' : 'Visible Separately'}
                              </span>{' '}
                              · {dup.feature_count ?? 0} features
                              {dup.file_name ? ` · ${dup.file_name}` : ''}
                            </div>
                          </div>

                          {canManageLayers && (
                            <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() =>
                                  handleDuplicateAction(
                                    'merge',
                                    { sourceLayerId: dup.id, targetLayerId: cluster.canonicalLayer.id },
                                    dup.id
                                  )
                                }
                                style={{
                                  padding: '6px 10px',
                                  borderRadius: '6px',
                                  border: 'none',
                                  background: '#0d9488',
                                  color: '#fff',
                                  fontSize: '11.5px',
                                  fontWeight: 700,
                                  cursor: 'pointer',
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '5px',
                                }}
                              >
                                <GitMerge size={12} />
                                <span>{busy ? 'Merging…' : 'Merge into Canonical'}</span>
                              </button>

                              <button
                                type="button"
                                disabled={busy}
                                onClick={() =>
                                  handleDuplicateAction(
                                    'promote',
                                    {
                                      clusterKey: cluster.clusterKey,
                                      layerId: dup.id,
                                      previousCanonicalId: cluster.canonicalLayer.id,
                                    },
                                    dup.id
                                  )
                                }
                                style={{
                                  padding: '6px 10px',
                                  borderRadius: '6px',
                                  border: '1px solid var(--border)',
                                  background: 'var(--surface)',
                                  color: 'var(--text)',
                                  fontSize: '11.5px',
                                  fontWeight: 600,
                                  cursor: 'pointer',
                                }}
                              >
                                Make Canonical
                              </button>

                              <button
                                type="button"
                                disabled={busy}
                                onClick={() =>
                                  handleDuplicateAction(
                                    dup.isAutoSuppressed ? 'unarchive' : 'archive',
                                    { layerId: dup.id },
                                    dup.id
                                  )
                                }
                                style={{
                                  padding: '6px 10px',
                                  borderRadius: '6px',
                                  border: '1px solid var(--border)',
                                  background: 'var(--surface)',
                                  color: 'var(--text-muted)',
                                  fontSize: '11.5px',
                                  fontWeight: 600,
                                  cursor: 'pointer',
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '4px',
                                }}
                              >
                                {dup.isAutoSuppressed ? <RotateCcw size={11} /> : <EyeOff size={11} />}
                                <span>{dup.isAutoSuppressed ? 'Restore to Map' : 'Hide Duplicate'}</span>
                              </button>
                            </div>
                          )}
                        </div>
                      )
                    })}
                  </div>
                </div>
              ))}

              {/* Any manually archived duplicates not in an active cluster */}
              {suppressedLayers.filter((l) => !l.duplicateClusterKey).length > 0 && (
                <div style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: '10px', padding: '16px' }}>
                  <div style={{ fontSize: '13px', fontWeight: 800, color: 'var(--text)', marginBottom: '10px' }}>
                    Manually Archived Layers
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    {suppressedLayers
                      .filter((l) => !l.duplicateClusterKey)
                      .map((layer) => (
                        <div
                          key={layer.id}
                          style={{
                            padding: '10px 12px',
                            borderRadius: '8px',
                            border: '1px solid var(--border)',
                            background: 'var(--surface2)',
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            gap: '10px',
                          }}
                        >
                          <div>
                            <div style={{ fontSize: '13px', fontWeight: 700, color: 'var(--text)' }}>{layer.name}</div>
                            <div style={{ fontSize: '11.5px', color: 'var(--text-muted)' }}>
                              Archived · {layer.feature_count ?? 0} features
                            </div>
                          </div>
                          {canManageLayers && (
                            <button
                              type="button"
                              onClick={() => handleDuplicateAction('unarchive', { layerId: layer.id }, layer.id)}
                              style={{ padding: '6px 10px', borderRadius: '6px', border: '1px solid var(--border)', background: 'var(--surface)', color: 'var(--text)', fontSize: '11.5px', fontWeight: 600, cursor: 'pointer' }}
                            >
                              Restore to Map
                            </button>
                          )}
                        </div>
                      ))}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════════════════ */}
      {/* TAB 3: RESTORATION SITES MANAGER                                      */}
      {/* ══════════════════════════════════════════════════════════════════════ */}
      {activeTab === 'restoration' && (
        <div>
          {/* Toolbar */}
          <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '10px', marginBottom: '16px' }}>
            <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
              <button
                type="button"
                onClick={() => setRestorationFilter('all')}
                style={{
                  padding: '6px 11px',
                  borderRadius: '7px',
                  border: `1px solid ${restorationFilter === 'all' ? 'var(--teal)' : 'var(--border)'}`,
                  background: restorationFilter === 'all' ? 'rgba(13,148,136,0.14)' : 'var(--surface)',
                  color: restorationFilter === 'all' ? 'var(--teal)' : 'var(--text-muted)',
                  fontSize: '12px',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                All Types ({restorationSites.length})
              </button>
              {RESTORATION_TYPES.map((rt) => {
                const count = restorationSites.filter((s) => s.restorationType === rt.id).length
                const active = restorationFilter === rt.id
                return (
                  <button
                    key={rt.id}
                    type="button"
                    onClick={() => setRestorationFilter(rt.id)}
                    style={{
                      padding: '6px 11px',
                      borderRadius: '7px',
                      border: `1px solid ${active ? rt.color : 'var(--border)'}`,
                      background: active ? `${rt.color}18` : 'var(--surface)',
                      color: active ? rt.color : 'var(--text-muted)',
                      fontSize: '12px',
                      fontWeight: 700,
                      cursor: 'pointer',
                    }}
                  >
                    {rt.shortLabel} ({count})
                  </button>
                )
              })}
            </div>

            {canEditDefinitions && (
              <button
                type="button"
                onClick={() =>
                  openNewRestorationForm(restorationFilter === 'all' ? 'seagrass' : restorationFilter)
                }
                style={{
                  padding: '8px 13px',
                  borderRadius: '8px',
                  border: 'none',
                  background: '#10b981',
                  color: '#fff',
                  fontSize: '12px',
                  fontWeight: 700,
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                }}
              >
                <Plus size={14} />
                <span>Add Restoration Site</span>
              </button>
            )}
          </div>

          {/* Add / Edit Restoration Site Form */}
          {restForm && (
            <form
              onSubmit={saveRestorationForm}
              style={{
                marginBottom: '18px',
                background: 'var(--surface)',
                border: '1px solid #10b981',
                borderRadius: '10px',
                padding: '18px',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
                <div style={{ fontSize: '14px', fontWeight: 800, color: 'var(--text)' }}>
                  {restForm.isNew ? 'Add New NDNP Restoration Site' : `Edit Restoration Site — ${restForm.name}`}
                </div>
                <button
                  type="button"
                  onClick={() => setRestForm(null)}
                  style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}
                >
                  <X size={16} />
                </button>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: isPhone ? '1fr' : 'repeat(3, 1fr)', gap: '10px', marginBottom: '12px' }}>
                <div style={{ gridColumn: isPhone ? undefined : 'span 2' }}>
                  <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: 'var(--text-muted)', marginBottom: '4px', textTransform: 'uppercase' }}>
                    Site Name
                  </label>
                  <input
                    required
                    value={restForm.name}
                    onChange={(e) => setRestForm({ ...restForm, name: e.target.value })}
                    placeholder="e.g., Pigeon Point Seagrass Replanting Plot"
                    style={{ width: '100%', padding: '8px 10px', background: 'var(--surface2)', border: '1px solid var(--border)', borderRadius: '7px', color: 'var(--text)', fontSize: '13px' }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: 'var(--text-muted)', marginBottom: '4px', textTransform: 'uppercase' }}>
                    Restoration Category
                  </label>
                  <select
                    value={restForm.restorationType}
                    onChange={(e) => setRestForm({ ...restForm, restorationType: e.target.value as RestorationType })}
                    style={{ width: '100%', padding: '8px 10px', background: 'var(--surface2)', border: '1px solid var(--border)', borderRadius: '7px', color: 'var(--text)', fontSize: '13px' }}
                  >
                    {RESTORATION_TYPES.map((rt) => (
                      <option key={rt.id} value={rt.id}>
                        {rt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: 'var(--text-muted)', marginBottom: '4px', textTransform: 'uppercase' }}>
                    Status
                  </label>
                  <select
                    value={restForm.status}
                    onChange={(e) => setRestForm({ ...restForm, status: e.target.value as RestorationStatus })}
                    style={{ width: '100%', padding: '8px 10px', background: 'var(--surface2)', border: '1px solid var(--border)', borderRadius: '7px', color: 'var(--text)', fontSize: '13px' }}
                  >
                    {Object.entries(RESTORATION_STATUS_LABELS).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: 'var(--text-muted)', marginBottom: '4px', textTransform: 'uppercase' }}>
                    Area (Hectares)
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    min="0.1"
                    required
                    value={restForm.areaHa}
                    onChange={(e) => setRestForm({ ...restForm, areaHa: e.target.value })}
                    style={{ width: '100%', padding: '8px 10px', background: 'var(--surface2)', border: '1px solid var(--border)', borderRadius: '7px', color: 'var(--text)', fontSize: '13px', fontFamily: 'monospace' }}
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: 'var(--text-muted)', marginBottom: '4px', textTransform: 'uppercase' }}>
                    Started Year
                  </label>
                  <input
                    type="number"
                    min="1995"
                    max="2050"
                    required
                    value={restForm.startedYear}
                    onChange={(e) => setRestForm({ ...restForm, startedYear: e.target.value })}
                    style={{ width: '100%', padding: '8px 10px', background: 'var(--surface2)', border: '1px solid var(--border)', borderRadius: '7px', color: 'var(--text)', fontSize: '13px', fontFamily: 'monospace' }}
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: 'var(--text-muted)', marginBottom: '4px', textTransform: 'uppercase' }}>
                    Location Label
                  </label>
                  <input
                    value={restForm.locationLabel}
                    onChange={(e) => setRestForm({ ...restForm, locationLabel: e.target.value })}
                    style={{ width: '100%', padding: '8px 10px', background: 'var(--surface2)', border: '1px solid var(--border)', borderRadius: '7px', color: 'var(--text)', fontSize: '13px' }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: 'var(--text-muted)', marginBottom: '4px', textTransform: 'uppercase' }}>
                    Target Species
                  </label>
                  <input
                    value={restForm.targetSpecies}
                    onChange={(e) => setRestForm({ ...restForm, targetSpecies: e.target.value })}
                    placeholder="e.g., Thalassia testudinum"
                    style={{ width: '100%', padding: '8px 10px', background: 'var(--surface2)', border: '1px solid var(--border)', borderRadius: '7px', color: 'var(--text)', fontSize: '13px' }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: 'var(--text-muted)', marginBottom: '4px', textTransform: 'uppercase' }}>
                    Lead Partner
                  </label>
                  <input
                    value={restForm.leadPartner}
                    onChange={(e) => setRestForm({ ...restForm, leadPartner: e.target.value })}
                    style={{ width: '100%', padding: '8px 10px', background: 'var(--surface2)', border: '1px solid var(--border)', borderRadius: '7px', color: 'var(--text)', fontSize: '13px' }}
                  />
                </div>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginBottom: '12px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: 'var(--text-muted)', marginBottom: '4px', textTransform: 'uppercase' }}>
                    Plain-Language Description (What it is)
                  </label>
                  <textarea
                    rows={2}
                    required
                    value={restForm.whatItIs}
                    onChange={(e) => setRestForm({ ...restForm, whatItIs: e.target.value })}
                    style={{ width: '100%', padding: '8px 10px', background: 'var(--surface2)', border: '1px solid var(--border)', borderRadius: '7px', color: 'var(--text)', fontSize: '13px', fontFamily: 'inherit' }}
                  />
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: isPhone ? '1fr' : '1fr 1fr', gap: '10px' }}>
                  <div>
                    <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: 'var(--text-muted)', marginBottom: '4px', textTransform: 'uppercase' }}>
                      Why it matters
                    </label>
                    <textarea
                      rows={2}
                      value={restForm.whyItMatters}
                      onChange={(e) => setRestForm({ ...restForm, whyItMatters: e.target.value })}
                      style={{ width: '100%', padding: '8px 10px', background: 'var(--surface2)', border: '1px solid var(--border)', borderRadius: '7px', color: 'var(--text)', fontSize: '13px', fontFamily: 'inherit' }}
                    />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: 'var(--text-muted)', marginBottom: '4px', textTransform: 'uppercase' }}>
                      Visitor / Boater Guidance
                    </label>
                    <textarea
                      rows={2}
                      value={restForm.rulesGuidance}
                      onChange={(e) => setRestForm({ ...restForm, rulesGuidance: e.target.value })}
                      style={{ width: '100%', padding: '8px 10px', background: 'var(--surface2)', border: '1px solid var(--border)', borderRadius: '7px', color: 'var(--text)', fontSize: '13px', fontFamily: 'inherit' }}
                    />
                  </div>
                </div>
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
                    <label style={{ fontSize: '11px', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase' }}>
                      Polygon Boundary (GeoJSON)
                    </label>
                    <label style={{ fontSize: '11px', fontWeight: 700, color: 'var(--teal)', cursor: 'pointer' }}>
                      Upload .geojson
                      <input type="file" accept=".geojson,.json" style={{ display: 'none' }} onChange={handleGeojsonFileUpload} />
                    </label>
                  </div>
                  <textarea
                    rows={5}
                    required
                    value={restForm.geojsonText}
                    onChange={(e) => setRestForm({ ...restForm, geojsonText: e.target.value })}
                    style={{ width: '100%', padding: '8px 10px', background: 'var(--surface2)', border: '1px solid var(--border)', borderRadius: '7px', color: 'var(--text)', fontSize: '11.5px', fontFamily: 'monospace' }}
                  />
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
                <button
                  type="button"
                  onClick={() => setRestForm(null)}
                  style={{ padding: '8px 14px', borderRadius: '7px', border: '1px solid var(--border)', background: 'var(--surface2)', color: 'var(--text-muted)', fontSize: '12px', fontWeight: 700, cursor: 'pointer' }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingRest}
                  style={{
                    padding: '8px 16px',
                    borderRadius: '7px',
                    border: 'none',
                    background: '#10b981',
                    color: '#fff',
                    fontSize: '12px',
                    fontWeight: 700,
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                  }}
                >
                  <Save size={13} />
                  <span>{savingRest ? 'Saving…' : 'Save Restoration Site'}</span>
                </button>
              </div>
            </form>
          )}

          {/* Restoration Sites Grid */}
          <div style={{ display: 'grid', gridTemplateColumns: isPhone ? '1fr' : 'repeat(2, 1fr)', gap: '12px' }}>
            {filteredRestoration.map((site) => {
              const typeMeta = RESTORATION_TYPE_MAP[site.restorationType]
              const statusMeta = RESTORATION_STATUS_LABELS[site.status]
              return (
                <div
                  key={site.id}
                  style={{
                    background: 'var(--surface)',
                    border: '1px solid var(--border)',
                    borderRadius: '10px',
                    padding: '14px 16px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '8px',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '8px' }}>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '7px', marginBottom: '3px' }}>
                        <span style={{ width: '9px', height: '9px', borderRadius: '2px', background: typeMeta.color, flexShrink: 0 }} />
                        <span style={{ fontSize: '13.5px', fontWeight: 700, color: 'var(--text)' }}>{site.name}</span>
                      </div>
                      <div style={{ fontSize: '11.5px', color: 'var(--text-muted)', fontVariantNumeric: 'tabular-nums' }}>
                        {typeMeta.shortLabel} · <span style={{ color: statusMeta.color, fontWeight: 700 }}>{statusMeta.label}</span> · {site.areaHa} ha · {site.locationLabel}
                      </div>
                    </div>

                    {canEditDefinitions && (
                      <div style={{ display: 'flex', gap: '5px', flexShrink: 0 }}>
                        <button
                          type="button"
                          onClick={() => openEditRestorationForm(site)}
                          style={{
                            padding: '5px 9px',
                            borderRadius: '6px',
                            border: '1px solid var(--border)',
                            background: 'var(--surface2)',
                            color: 'var(--text)',
                            fontSize: '11px',
                            fontWeight: 600,
                            cursor: 'pointer',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '4px',
                          }}
                        >
                          <Edit3 size={11} />
                          <span>Edit</span>
                        </button>
                        {confirmDeleteRestId === site.id ? (
                          <button
                            type="button"
                            onClick={() => deleteRestorationSite(site.id)}
                            style={{ padding: '5px 8px', borderRadius: '6px', border: 'none', background: '#dc2626', color: '#fff', fontSize: '11px', fontWeight: 700, cursor: 'pointer' }}
                          >
                            Confirm
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteRestId(site.id)}
                            title="Delete restoration site"
                            style={{ padding: '5px 7px', borderRadius: '6px', border: '1px solid rgba(239,68,68,0.25)', background: 'transparent', color: '#f87171', cursor: 'pointer' }}
                          >
                            <Trash2 size={12} />
                          </button>
                        )}
                      </div>
                    )}
                  </div>

                  <div style={{ fontSize: '12px', color: 'var(--text)', lineHeight: 1.5 }}>{site.whatItIs}</div>
                  <div style={{ fontSize: '11.5px', color: 'var(--text-muted)', lineHeight: 1.45, borderTop: '1px solid var(--border)', paddingTop: '7px' }}>
                    <strong style={{ color: 'var(--text-dim)' }}>Target:</strong> {site.targetSpecies} · <strong style={{ color: 'var(--text-dim)' }}>Lead:</strong> {site.leadPartner} · Est. {site.startedYear}
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      )}

      {/* Read-only notice */}
      {!canEditDefinitions && userRole && (
        <div style={{ marginTop: '20px', padding: '12px 16px', background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: '8px', fontSize: '12px', color: 'var(--text-muted)', textAlign: 'center' }}>
          You have read-only access to GIS layer governance. Contact a Park Manager, COBI Scientist, or System Admin to update definitions or merge duplicates.
        </div>
      )}

      <style>{`@keyframes spin { to { transform: rotate(360deg) } }`}</style>
    </div>
  )
}
