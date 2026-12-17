/**
 * Server-side Supabase persistence for GIS Layer Governance (COBI Definitions,
 * Duplicate Layer Suppression & Merging) and NDNP Restoration Sites.
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import {
  DEFAULT_GIS_GOVERNANCE_CONFIG,
  STARTER_RESTORATION_SITES,
  isSafeHttpsUrl,
  type CobiReviewStatus,
  type GisGovernanceConfig,
  type LayerGovernanceOverride,
  type LayerGroupId,
  type RestorationSite,
  type RestorationStatus,
  type RestorationType,
} from '@/lib/map/gis-catalog'

const CONFIG_DEVICE_ID = 'system-config'
const GIS_GOVERNANCE_FORM_TYPE = 'gis_layer_governance_config'
const RESTORATION_SITES_FORM_TYPE = 'gis_restoration_sites_config'

const VALID_GROUPS = new Set<LayerGroupId>(['habitats', 'restoration', 'marine_use', 'heritage_park'])
const VALID_COBI_STATUS = new Set<CobiReviewStatus>(['cobi_verified', 'pending_cobi_review', 'custom'])
const VALID_RESTORATION_TYPES = new Set<RestorationType>([
  'seagrass',
  'mangrove',
  'natural_vegetation',
  'urchin_barren_exclusion',
])
const VALID_RESTORATION_STATUS = new Set<RestorationStatus>([
  'planned',
  'active_restoration',
  'monitoring',
  'recovered',
])

function sanitizeOverride(raw: unknown): LayerGovernanceOverride | null {
  if (!raw || typeof raw !== 'object') return null
  const obj = raw as Record<string, unknown>
  const whatItIs = typeof obj.whatItIs === 'string' ? obj.whatItIs.trim().slice(0, 1200) : ''
  const whyItMatters = typeof obj.whyItMatters === 'string' ? obj.whyItMatters.trim().slice(0, 1200) : ''
  const rulesGuidance = typeof obj.rulesGuidance === 'string' ? obj.rulesGuidance.trim().slice(0, 1200) : ''
  const groupId = VALID_GROUPS.has(obj.groupId as LayerGroupId) ? (obj.groupId as LayerGroupId) : 'heritage_park'
  const cobiStatus = VALID_COBI_STATUS.has(obj.cobiStatus as CobiReviewStatus)
    ? (obj.cobiStatus as CobiReviewStatus)
    : 'pending_cobi_review'
  const cobiNotes = typeof obj.cobiNotes === 'string' ? obj.cobiNotes.trim().slice(0, 600) : undefined
  const reviewedBy = typeof obj.reviewedBy === 'string' ? obj.reviewedBy.trim().slice(0, 120) : null
  const reviewedAt = typeof obj.reviewedAt === 'string' ? obj.reviewedAt : null

  if (!whatItIs) return null

  return {
    whatItIs,
    whyItMatters,
    rulesGuidance,
    groupId,
    cobiStatus,
    cobiNotes,
    reviewedBy,
    reviewedAt,
  }
}

export async function loadGisGovernanceConfig(db: SupabaseClient): Promise<GisGovernanceConfig> {
  try {
    const { data, error } = await db
      .from('sync_queue')
      .select('form_data, created_at')
      .eq('device_id', CONFIG_DEVICE_ID)
      .eq('form_type', GIS_GOVERNANCE_FORM_TYPE)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle()

    if (error || !data?.form_data || typeof data.form_data !== 'object') {
      return DEFAULT_GIS_GOVERNANCE_CONFIG
    }

    const raw = data.form_data as Record<string, unknown>
    const overridesByLayerId: Record<string, LayerGovernanceOverride> = {}
    if (raw.overridesByLayerId && typeof raw.overridesByLayerId === 'object') {
      for (const [layerId, ov] of Object.entries(raw.overridesByLayerId as Record<string, unknown>)) {
        const clean = sanitizeOverride(ov)
        if (clean) overridesByLayerId[layerId] = clean
      }
    }

    const hiddenDuplicateIds = Array.isArray(raw.hiddenDuplicateIds)
      ? raw.hiddenDuplicateIds.filter((id): id is string => typeof id === 'string' && id.length > 0)
      : []

    const unhiddenLayerIds = Array.isArray(raw.unhiddenLayerIds)
      ? raw.unhiddenLayerIds.filter((id): id is string => typeof id === 'string' && id.length > 0)
      : []

    const canonicalOverrides: Record<string, string> = {}
    if (raw.canonicalOverrides && typeof raw.canonicalOverrides === 'object') {
      for (const [k, v] of Object.entries(raw.canonicalOverrides as Record<string, unknown>)) {
        if (typeof v === 'string' && v.length > 0) canonicalOverrides[k] = v
      }
    }

    const customAcaTileUrl = isSafeHttpsUrl(raw.customAcaTileUrl) ? raw.customAcaTileUrl.trim() : null

    return {
      overridesByLayerId,
      hiddenDuplicateIds,
      unhiddenLayerIds,
      canonicalOverrides,
      customAcaTileUrl,
      updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : data.created_at ?? null,
      updatedBy: typeof raw.updatedBy === 'string' ? raw.updatedBy : null,
    }
  } catch {
    return DEFAULT_GIS_GOVERNANCE_CONFIG
  }
}

export async function saveGisGovernanceConfig(
  admin: SupabaseClient,
  config: GisGovernanceConfig,
  userId: string,
  actorLabel: string
): Promise<{ ok: true; config: GisGovernanceConfig } | { ok: false; error: string }> {
  const updatedAt = new Date().toISOString()
  const payload: GisGovernanceConfig = {
    ...config,
    updatedAt,
    updatedBy: actorLabel,
  }

  try {
    const { data: existing } = await admin
      .from('sync_queue')
      .select('id')
      .eq('device_id', CONFIG_DEVICE_ID)
      .eq('form_type', GIS_GOVERNANCE_FORM_TYPE)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle()

    if (existing?.id) {
      const { error } = await admin
        .from('sync_queue')
        .update({
          user_id: userId,
          form_data: payload,
          synced_at: updatedAt,
        })
        .eq('id', existing.id)
      if (error) return { ok: false, error: error.message }
    } else {
      const { error } = await admin.from('sync_queue').insert({
        device_id: CONFIG_DEVICE_ID,
        user_id: userId,
        form_type: GIS_GOVERNANCE_FORM_TYPE,
        form_data: payload,
        synced_at: updatedAt,
      })
      if (error) return { ok: false, error: error.message }
    }

    return { ok: true, config: payload }
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Failed to persist GIS governance configuration.',
    }
  }
}

// ── Restoration Sites Persistence ────────────────────────────────────────────

export function validateRestorationSiteInput(
  raw: unknown
): { ok: true; site: RestorationSite } | { ok: false; error: string } {
  if (!raw || typeof raw !== 'object') {
    return { ok: false, error: 'Invalid restoration site payload.' }
  }
  const obj = raw as Record<string, unknown>

  const name = typeof obj.name === 'string' ? obj.name.trim().slice(0, 140) : ''
  if (name.length < 3) {
    return { ok: false, error: 'Site name must be at least 3 characters.' }
  }

  const restorationType = obj.restorationType as RestorationType
  if (!VALID_RESTORATION_TYPES.has(restorationType)) {
    return {
      ok: false,
      error: 'Restoration type must be seagrass, mangrove, natural_vegetation, or urchin_barren_exclusion.',
    }
  }

  const status = VALID_RESTORATION_STATUS.has(obj.status as RestorationStatus)
    ? (obj.status as RestorationStatus)
    : 'active_restoration'

  const areaHaNum = Number(obj.areaHa)
  const areaHa = Number.isFinite(areaHaNum) && areaHaNum > 0 && areaHaNum <= 5000 ? Math.round(areaHaNum * 100) / 100 : 1.0

  const locationLabel = typeof obj.locationLabel === 'string' ? obj.locationLabel.trim().slice(0, 140) : "Nelson's Dockyard National Park"
  const whatItIs = typeof obj.whatItIs === 'string' ? obj.whatItIs.trim().slice(0, 1000) : ''
  const whyItMatters = typeof obj.whyItMatters === 'string' ? obj.whyItMatters.trim().slice(0, 1000) : ''
  const rulesGuidance = typeof obj.rulesGuidance === 'string' ? obj.rulesGuidance.trim().slice(0, 1000) : ''
  const targetSpecies = typeof obj.targetSpecies === 'string' ? obj.targetSpecies.trim().slice(0, 200) : 'Native coastal habitat species'
  const leadPartner = typeof obj.leadPartner === 'string' ? obj.leadPartner.trim().slice(0, 140) : 'NPA Conservation Team'
  const yearNum = Number(obj.startedYear)
  const startedYear = Number.isInteger(yearNum) && yearNum >= 1990 && yearNum <= 2100 ? yearNum : new Date().getFullYear()

  if (!whatItIs) {
    return { ok: false, error: 'Please include a plain-language description ("What it is") for this restoration site.' }
  }

  // Validate GeoJSON geometry (Feature, FeatureCollection, or Polygon/MultiPolygon/Point)
  const geojson = obj.geojson
  if (!geojson || typeof geojson !== 'object') {
    return { ok: false, error: 'A valid GeoJSON polygon or feature boundary is required.' }
  }
  const gjType = (geojson as { type?: unknown }).type
  if (
    gjType !== 'Feature' &&
    gjType !== 'FeatureCollection' &&
    gjType !== 'Polygon' &&
    gjType !== 'MultiPolygon'
  ) {
    return { ok: false, error: 'GeoJSON must be a Feature, FeatureCollection, Polygon, or MultiPolygon.' }
  }

  const normalizedGeojson =
    gjType === 'Polygon' || gjType === 'MultiPolygon'
      ? { type: 'Feature', properties: { name, habitat: restorationType }, geometry: geojson }
      : geojson

  const id =
    typeof obj.id === 'string' && obj.id.trim().length > 0
      ? obj.id.trim().slice(0, 80)
      : `ndnp-rest-${restorationType}-${Date.now()}`

  return {
    ok: true,
    site: {
      id,
      name,
      restorationType,
      status,
      areaHa,
      locationLabel: locationLabel || "Nelson's Dockyard National Park",
      whatItIs,
      whyItMatters: whyItMatters || 'Supports ecosystem resilience and coastal habitat recovery across NDNP.',
      rulesGuidance: rulesGuidance || 'Avoid anchoring, clearing, or disturbing marked restoration stakes and transects.',
      targetSpecies: targetSpecies || 'Native species',
      leadPartner: leadPartner || 'NPA Conservation Team',
      startedYear,
      isStarter: Boolean(obj.isStarter),
      geojson: normalizedGeojson,
      updatedAt: new Date().toISOString(),
    },
  }
}

export async function loadRestorationSites(db: SupabaseClient): Promise<RestorationSite[]> {
  try {
    const { data, error } = await db
      .from('sync_queue')
      .select('form_data')
      .eq('device_id', CONFIG_DEVICE_ID)
      .eq('form_type', RESTORATION_SITES_FORM_TYPE)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle()

    if (error || !data?.form_data || typeof data.form_data !== 'object') {
      return STARTER_RESTORATION_SITES
    }

    const stored = data.form_data as { sites?: unknown }
    if (!Array.isArray(stored.sites) || stored.sites.length === 0) {
      return STARTER_RESTORATION_SITES
    }

    const validSites: RestorationSite[] = []
    for (const raw of stored.sites) {
      const check = validateRestorationSiteInput(raw)
      if (check.ok) validSites.push(check.site)
    }

    return validSites.length > 0 ? validSites : STARTER_RESTORATION_SITES
  } catch {
    return STARTER_RESTORATION_SITES
  }
}

export async function saveRestorationSites(
  admin: SupabaseClient,
  sites: RestorationSite[],
  userId: string,
  actorLabel: string
): Promise<{ ok: true; sites: RestorationSite[] } | { ok: false; error: string }> {
  const updatedAt = new Date().toISOString()
  const stamped = sites.map((s) => ({
    ...s,
    updatedAt: s.updatedAt || updatedAt,
    updatedBy: s.updatedBy || actorLabel,
  }))
  const payload = { sites: stamped, updatedAt, updatedBy: actorLabel }

  try {
    const { data: existing } = await admin
      .from('sync_queue')
      .select('id')
      .eq('device_id', CONFIG_DEVICE_ID)
      .eq('form_type', RESTORATION_SITES_FORM_TYPE)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle()

    if (existing?.id) {
      const { error } = await admin
        .from('sync_queue')
        .update({
          user_id: userId,
          form_data: payload,
          synced_at: updatedAt,
        })
        .eq('id', existing.id)
      if (error) return { ok: false, error: error.message }
    } else {
      const { error } = await admin.from('sync_queue').insert({
        device_id: CONFIG_DEVICE_ID,
        user_id: userId,
        form_type: RESTORATION_SITES_FORM_TYPE,
        form_data: payload,
        synced_at: updatedAt,
      })
      if (error) return { ok: false, error: error.message }
    }

    return { ok: true, sites: stamped }
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Failed to save restoration sites.',
    }
  }
}

// ── GeoJSON Feature Extraction & Deduplication for Duplicate Layer Merge ─────

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function normalizeToFeatureArray(geojson: any): any[] {
  if (!geojson) return []
  if (geojson.type === 'FeatureCollection' && Array.isArray(geojson.features)) {
    return geojson.features
  }
  if (geojson.type === 'Feature') {
    return [geojson]
  }
  if (geojson.type === 'GeometryCollection' && Array.isArray(geojson.geometries)) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return geojson.geometries.map((geometry: any) => ({
      type: 'Feature',
      properties: {},
      geometry,
    }))
  }
  if (geojson.type && geojson.coordinates) {
    return [{ type: 'Feature', properties: {}, geometry: geojson }]
  }
  return []
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function mergeGeojsonCollections(targetGeojson: any, sourceGeojson: any): {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  merged: { type: 'FeatureCollection'; features: any[] }
  addedCount: number
  skippedDuplicates: number
} {
  const targetFeatures = normalizeToFeatureArray(targetGeojson)
  const sourceFeatures = normalizeToFeatureArray(sourceGeojson)

  const seenFingerprints = new Set<string>()
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const combined: any[] = []

  const fingerprint = (feat: { geometry?: unknown }) => {
    try {
      return JSON.stringify(feat?.geometry ?? null)
    } catch {
      return ''
    }
  }

  for (const f of targetFeatures) {
    if (!f?.geometry) continue
    const fp = fingerprint(f)
    if (fp) seenFingerprints.add(fp)
    combined.push(f)
  }

  let addedCount = 0
  let skippedDuplicates = 0

  for (const f of sourceFeatures) {
    if (!f?.geometry) continue
    const fp = fingerprint(f)
    if (fp && seenFingerprints.has(fp)) {
      skippedDuplicates += 1
      continue
    }
    if (fp) seenFingerprints.add(fp)
    combined.push(f)
    addedCount += 1
  }

  return {
    merged: {
      type: 'FeatureCollection',
      features: combined,
    },
    addedCount,
    skippedDuplicates,
  }
}
