/**
 * Shared ecological survey schemas, category definitions, legacy-safe normalizers,
 * and periodic snapshot timestamp formatters for NDNP MSP-MES.
 *
 * Underlying DB tables (`coral_surveys`, `fish_surveys`) remain backwards-compatible.
 */

// ── Benthic Survey (FR-FORM-01, stored in `coral_surveys`) ──────────────────

export type BenthicCategoryKey =
  | 'coral_cover'
  | 'cca'
  | 'turf_algae'
  | 'macroalgae'
  | 'cyanobacteria'

export interface BenthicCategoryMeta {
  key: BenthicCategoryKey
  label: string
  shortLabel: string
  description: string
  color: string
}

export const BENTHIC_CATEGORIES: BenthicCategoryMeta[] = [
  {
    key: 'coral_cover',
    label: 'Coral cover',
    shortLabel: 'Coral cover',
    description: 'Live reef-building stony and soft coral colonies',
    color: '#0d9488',
  },
  {
    key: 'cca',
    label: 'Crustose coralline algae (CCA)',
    shortLabel: 'CCA',
    description: 'Pink/purple calcifying algae that cements reef substrate & aids coral recruitment',
    color: '#db2777',
  },
  {
    key: 'turf_algae',
    label: 'Turf algae',
    shortLabel: 'Turf algae',
    description: 'Short filamentous algal mats grazed by parrotfish and urchins',
    color: '#84cc16',
  },
  {
    key: 'macroalgae',
    label: 'Macroalgae',
    shortLabel: 'Macroalgae',
    description: 'Fleshy leafy algae (e.g. Dictyota, Sargassum) competing with coral for space',
    color: '#d97706',
  },
  {
    key: 'cyanobacteria',
    label: 'Cyanobacteria',
    shortLabel: 'Cyanobacteria',
    description: 'Microbial mats indicative of nutrient enrichment or disturbance',
    color: '#7c3aed',
  },
]

export type BenthicCoverValues = Record<BenthicCategoryKey, number>

export const EMPTY_BENTHIC_COVER: BenthicCoverValues = {
  coral_cover: 0,
  cca: 0,
  turf_algae: 0,
  macroalgae: 0,
  cyanobacteria: 0,
}

function clampPct(val: unknown): number {
  const n = typeof val === 'number' ? val : Number(val)
  if (!Number.isFinite(n) || n < 0) return 0
  return Math.min(100, Math.round(n * 10) / 10)
}

/**
 * Normalizes a `coral_surveys` row into the 5 standardized Benthic Survey categories.
 * Backwards-compatible with older rows containing `hard_coral`, `soft_coral`, `algae`, etc.
 */
export function normalizeBenthicCover(
  benthicCoverRaw: unknown,
  fallbackLiveCoralPct?: unknown
): BenthicCoverValues {
  const obj =
    benthicCoverRaw && typeof benthicCoverRaw === 'object'
      ? (benthicCoverRaw as Record<string, unknown>)
      : {}

  const hasNewSchema =
    'coral_cover' in obj ||
    'cca' in obj ||
    'turf_algae' in obj ||
    'macroalgae' in obj ||
    'cyanobacteria' in obj

  if (hasNewSchema) {
    return {
      coral_cover: clampPct(obj.coral_cover ?? fallbackLiveCoralPct ?? 0),
      cca: clampPct(obj.cca ?? 0),
      turf_algae: clampPct(obj.turf_algae ?? 0),
      macroalgae: clampPct(obj.macroalgae ?? 0),
      cyanobacteria: clampPct(obj.cyanobacteria ?? 0),
    }
  }

  // Legacy fallback: map hard_coral + soft_coral -> coral_cover, algae -> turf_algae
  const legacyCoral = clampPct(
    (Number(obj.hard_coral) || 0) + (Number(obj.soft_coral) || 0) ||
      (typeof fallbackLiveCoralPct === 'number' ? fallbackLiveCoralPct : 0)
  )
  const legacyAlgae = clampPct(obj.algae ?? 0)

  return {
    coral_cover: legacyCoral,
    cca: 0,
    turf_algae: legacyAlgae,
    macroalgae: 0,
    cyanobacteria: 0,
  }
}

export function sumBenthicCover(values: BenthicCoverValues): number {
  const total =
    values.coral_cover +
    values.cca +
    values.turf_algae +
    values.macroalgae +
    values.cyanobacteria
  return Math.round(total * 10) / 10
}

// ── Fish Survey (FR-FORM-02, stored in `fish_surveys`) ──────────────────────

export type FishMetricKey =
  | 'parrotfish_biomass'
  | 'snappers'
  | 'groupers'
  | 'doctorfish'
  | 'urchins'

export interface FishMetricMeta {
  key: FishMetricKey
  label: string
  unit: string
  unitShort: string
  metricType: 'biomass' | 'count'
  step: string
  description: string
  color: string
}

export const FISH_SURVEY_METRICS: FishMetricMeta[] = [
  {
    key: 'parrotfish_biomass',
    label: 'Parrotfish biomass',
    unit: 'g/100m²',
    unitShort: 'g/100m²',
    metricType: 'biomass',
    step: '0.1',
    description: 'Key reef herbivore biomass controlling algal overgrowth (grams per 100m²)',
    color: '#0d9488',
  },
  {
    key: 'snappers',
    label: 'Snappers',
    unit: 'count/transect',
    unitShort: 'ind.',
    metricType: 'count',
    step: '1',
    description: 'Organism count of Lutjanidae (e.g., yellowtail, schoolmaster, grey snapper)',
    color: '#0284c7',
  },
  {
    key: 'groupers',
    label: 'Groupers',
    unit: 'count/transect',
    unitShort: 'ind.',
    metricType: 'count',
    step: '1',
    description: 'Organism count of Epinephelidae (e.g., red hind, coney, Nassau, black grouper)',
    color: '#d97706',
  },
  {
    key: 'doctorfish',
    label: 'Doctorfish',
    unit: 'count/transect',
    unitShort: 'ind.',
    metricType: 'count',
    step: '1',
    description: 'Organism count of Acanthuridae (doctorfish, ocean surgeon, blue tang)',
    color: '#2563eb',
  },
  {
    key: 'urchins',
    label: 'Urchins',
    unit: 'count/transect',
    unitShort: 'ind.',
    metricType: 'count',
    step: '1',
    description: 'Organism count of grazing sea urchins (e.g., Diadema antillarum)',
    color: '#7c3aed',
  },
]

export interface NormalizedFishSurvey {
  parrotfish_biomass: number // g/100m²
  snappers: number // count per transect
  groupers: number // count per transect
  doctorfish: number // count per transect
  urchins: number // count per transect
  hasStructuredMetrics: boolean
  legacyTotalCount: number
  legacySpeciesLabels: string[]
}

export interface StoredFishEntry {
  taxon_key?: FishMetricKey
  species: string
  metric_type?: 'biomass' | 'count'
  value?: number
  unit?: string
  count: number
  size_class?: string
}

export function buildFishSpeciesEntries(values: {
  parrotfish_biomass: number
  snappers: number
  groupers: number
  doctorfish: number
  urchins: number
}): StoredFishEntry[] {
  return [
    {
      taxon_key: 'parrotfish_biomass',
      species: 'Parrotfish biomass',
      metric_type: 'biomass',
      value: Math.round(values.parrotfish_biomass * 10) / 10,
      unit: 'g/100m²',
      count: Math.round(values.parrotfish_biomass),
    },
    {
      taxon_key: 'snappers',
      species: 'Snappers',
      metric_type: 'count',
      value: Math.round(values.snappers),
      unit: 'count/transect',
      count: Math.round(values.snappers),
    },
    {
      taxon_key: 'groupers',
      species: 'Groupers',
      metric_type: 'count',
      value: Math.round(values.groupers),
      unit: 'count/transect',
      count: Math.round(values.groupers),
    },
    {
      taxon_key: 'doctorfish',
      species: 'Doctorfish',
      metric_type: 'count',
      value: Math.round(values.doctorfish),
      unit: 'count/transect',
      count: Math.round(values.doctorfish),
    },
    {
      taxon_key: 'urchins',
      species: 'Urchins',
      metric_type: 'count',
      value: Math.round(values.urchins),
      unit: 'count/transect',
      count: Math.round(values.urchins),
    },
  ]
}

/**
 * Extracts standardized Fish Survey indicators from `fish_surveys.species_entries` JSONB.
 * Gracefully maps older Latin species rows into the 5 categories when possible.
 */
export function normalizeFishSurveyEntries(raw: unknown): NormalizedFishSurvey {
  const result: NormalizedFishSurvey = {
    parrotfish_biomass: 0,
    snappers: 0,
    groupers: 0,
    doctorfish: 0,
    urchins: 0,
    hasStructuredMetrics: false,
    legacyTotalCount: 0,
    legacySpeciesLabels: [],
  }

  if (!Array.isArray(raw)) return result

  for (const item of raw) {
    if (!item || typeof item !== 'object') continue
    const en = item as Record<string, unknown>
    const key = typeof en.taxon_key === 'string' ? en.taxon_key : ''
    const numVal = Number(en.value ?? en.count ?? 0)
    const safeVal = Number.isFinite(numVal) && numVal >= 0 ? numVal : 0

    if (key === 'parrotfish_biomass') {
      result.parrotfish_biomass = Math.round(safeVal * 10) / 10
      result.hasStructuredMetrics = true
      continue
    }
    if (key === 'snappers') {
      result.snappers = Math.round(safeVal)
      result.hasStructuredMetrics = true
      continue
    }
    if (key === 'groupers') {
      result.groupers = Math.round(safeVal)
      result.hasStructuredMetrics = true
      continue
    }
    if (key === 'doctorfish') {
      result.doctorfish = Math.round(safeVal)
      result.hasStructuredMetrics = true
      continue
    }
    if (key === 'urchins') {
      result.urchins = Math.round(safeVal)
      result.hasStructuredMetrics = true
      continue
    }

    // Legacy Latin taxonomy inference
    const sp = typeof en.species === 'string' ? en.species.trim() : ''
    const lower = sp.toLowerCase()
    const cnt = Math.round(Number(en.count) || 0)
    result.legacyTotalCount += cnt
    if (sp) result.legacySpeciesLabels.push(sp)

    if (lower.includes('lutjanus') || lower.includes('ocyurus') || lower.includes('snapper')) {
      result.snappers += cnt
    } else if (
      lower.includes('epinephelus') ||
      lower.includes('mycteroperca') ||
      lower.includes('cephalopholis') ||
      lower.includes('grouper')
    ) {
      result.groupers += cnt
    } else if (lower.includes('acanthurus') || lower.includes('doctorfish')) {
      result.doctorfish += cnt
    } else if (lower.includes('diadema') || lower.includes('urchin')) {
      result.urchins += cnt
    }
  }

  return result
}

// ── Seagrass Survey (FR-FORM-09, `seagrass_surveys` / auto-persisted) ───────

export type SeagrassCoverKey =
  | 'turtle_grass_pct'
  | 'manatee_grass_pct'
  | 'broadleaf_pct'
  | 'halimeda_pct'

export interface SeagrassCoverMeta {
  key: SeagrassCoverKey
  label: string
  scientificName: string
  color: string
}

export const SEAGRASS_COVER_CATEGORIES: SeagrassCoverMeta[] = [
  {
    key: 'turtle_grass_pct',
    label: 'Turtle grass',
    scientificName: 'Thalassia testudinum',
    color: '#15803d',
  },
  {
    key: 'manatee_grass_pct',
    label: 'Manatee grass',
    scientificName: 'Syringodium filiforme',
    color: '#0d9488',
  },
  {
    key: 'broadleaf_pct',
    label: 'Broadleaf',
    scientificName: 'Halophila spp.',
    color: '#65a30d',
  },
  {
    key: 'halimeda_pct',
    label: 'Halimeda',
    scientificName: 'Halimeda spp. (calcareous macroalgae)',
    color: '#ca8a04',
  },
]

export interface SeagrassSurveyRecord {
  id: string
  station_id: string | null
  station_code?: string | null
  station_name?: string | null
  surveyor_id: string | null
  turtle_grass_pct: number
  manatee_grass_pct: number
  broadleaf_pct: number
  urchins_count: number
  halimeda_pct: number
  depth_m: number | null
  transect_len_m: number | null
  gps_lat: number | null
  gps_lng: number | null
  notes: string | null
  surveyed_at: string
  storage_source?: 'seagrass_surveys' | 'sync_queue'
}

export function sumSeagrassCover(r: {
  turtle_grass_pct: number
  manatee_grass_pct: number
  broadleaf_pct: number
  halimeda_pct: number
}): number {
  return (
    Math.round(
      (r.turtle_grass_pct + r.manatee_grass_pct + r.broadleaf_pct + r.halimeda_pct) * 10
    ) / 10
  )
}

// ── Periodic Snapshot Timestamp Helpers ─────────────────────────────────────

export function getLatestIsoTimestamp(values: Array<string | null | undefined>): string | null {
  let latestMs = -Infinity
  let latestIso: string | null = null
  for (const val of values) {
    if (!val) continue
    const ms = new Date(val).getTime()
    if (Number.isFinite(ms) && ms > latestMs) {
      latestMs = ms
      latestIso = val
    }
  }
  return latestIso
}

export function formatMonthYear(iso: string | null | undefined): string {
  if (!iso) return 'No surveys recorded'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return 'No surveys recorded'
  return d.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })
}

export function formatSurveyYear(iso: string | null | undefined): string {
  if (!iso) return 'Not yet surveyed'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return 'Not yet surveyed'
  return String(d.getFullYear())
}
