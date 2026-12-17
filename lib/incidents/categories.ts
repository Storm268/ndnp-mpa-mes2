/**
 * Shared Incident Taxonomy & Safe Media Helpers
 * Supports Marine, Terrestrial, and Heritage top-level categories
 * with dedicated Heritage subcategories (Looting, Removal of Artifacts,
 * Unauthorized Bonfires, Structural Damage) plus backward-compatible
 * resolution for legacy incident records.
 */

export type IncidentCategory = 'marine' | 'terrestrial' | 'heritage'

export interface IncidentSubcategory {
  value: string
  label: string
  category: IncidentCategory
  description: string
}

export interface IncidentCategoryConfig {
  id: IncidentCategory
  label: string
  shortLabel: string
  color: string
  bg: string
  border: string
  description: string
  subcategories: IncidentSubcategory[]
}

export const INCIDENT_CATEGORIES: IncidentCategoryConfig[] = [
  {
    id: 'marine',
    label: 'Marine',
    shortLabel: 'Marine',
    color: '#0ea5e9',
    bg: 'rgba(14, 165, 233, 0.12)',
    border: 'rgba(14, 165, 233, 0.35)',
    description: 'Coral reefs, water quality, vessels, fisheries, and marine wildlife',
    subcategories: [
      {
        value: 'coral_damage',
        label: 'Coral Damage / Anchor Strike',
        category: 'marine',
        description: 'Bleaching, breakage, grounding, or anchor strike on reef',
      },
      {
        value: 'illegal_fishing',
        label: 'Illegal Fishing / Poaching',
        category: 'marine',
        description: 'Unpermitted nets, traps, spearfishing, or no-take zone fishing',
      },
      {
        value: 'vessel_violation',
        label: 'Vessel / Anchoring Violation',
        category: 'marine',
        description: 'Speeding, mooring violation, jet ski in swim zone, or grounding',
      },
      {
        value: 'boat_grounding',
        label: 'Boat Grounding / Vessel Stranding',
        category: 'marine',
        description: 'Vessel grounded on reef, shoal, seagrass bed, or shoreline (routed to Harbour Master)',
      },
      {
        value: 'marine_pollution',
        label: 'Oil Spill / Marine Pollution',
        category: 'marine',
        description: 'Fuel sheen, bilge/oil discharge, sewage, or chemical spill (routed to Harbour Master)',
      },
      {
        value: 'wildlife_disturbance',
        label: 'Marine Wildlife Disturbance',
        category: 'marine',
        description: 'Harassment of sea turtles, rays, nurse sharks, or nesting sites',
      },
      {
        value: 'algal_bloom',
        label: 'Algal Bloom / Mass Mortality',
        category: 'marine',
        description: 'Sargassum event, fish kill, or unusual water discoloration',
      },
    ],
  },
  {
    id: 'terrestrial',
    label: 'Terrestrial',
    shortLabel: 'Terrestrial',
    color: '#10b981',
    bg: 'rgba(16, 185, 129, 0.12)',
    border: 'rgba(16, 185, 129, 0.35)',
    description: 'Trails, coastal habitats, mangroves, littering, and land ecosystems',
    subcategories: [
      {
        value: 'trail_erosion',
        label: 'Trail Erosion / Coastal Damage',
        category: 'terrestrial',
        description: 'Trail washouts, landslides, unauthorized off-trail clearing',
      },
      {
        value: 'terrestrial_dumping',
        label: 'Littering / Illegal Dumping',
        category: 'terrestrial',
        description: 'Solid waste dumping, plastic accumulation, or hazardous land waste',
      },
      {
        value: 'mangrove_damage',
        label: 'Mangrove / Vegetation Damage',
        category: 'terrestrial',
        description: 'Cutting, burning, or encroaching on coastal mangrove or dry forest',
      },
      {
        value: 'invasive_species',
        label: 'Invasive Species Sighting',
        category: 'terrestrial',
        description: 'Invasive flora or fauna threatening native park habitats',
      },
      {
        value: 'terrestrial_wildlife_threat',
        label: 'Terrestrial Wildlife Threat',
        category: 'terrestrial',
        description: 'Injured land wildlife, poaching, or nest/habitat disturbance',
      },
    ],
  },
  {
    id: 'heritage',
    label: 'Heritage',
    shortLabel: 'Heritage',
    color: '#f59e0b',
    bg: 'rgba(245, 158, 11, 0.12)',
    border: 'rgba(245, 158, 11, 0.35)',
    description: 'UNESCO World Heritage fortifications, artifacts, ruins, and monuments',
    subcategories: [
      {
        value: 'looting',
        label: 'Looting',
        category: 'heritage',
        description: 'Unauthorized excavation, metal detecting, or theft at historic sites',
      },
      {
        value: 'removal_of_artifacts',
        label: 'Removal of Artifacts',
        category: 'heritage',
        description: 'Taking historic bricks, pottery, cannons, masonry, or marine relics',
      },
      {
        value: 'unauthorized_bonfires',
        label: 'Unauthorized Bonfires',
        category: 'heritage',
        description: 'Open fires, grilling, or smoke damage near historic walls or ruins',
      },
      {
        value: 'structural_damage',
        label: 'Structural Damage',
        category: 'heritage',
        description: 'Vandalism, graffiti, collapsing masonry, or impact damage to structures',
      },
    ],
  },
]

export const ALL_SUBCATEGORIES: IncidentSubcategory[] = INCIDENT_CATEGORIES.flatMap(
  (c) => c.subcategories
)

const SUBCATEGORY_BY_VALUE = new Map<string, IncidentSubcategory>(
  ALL_SUBCATEGORIES.map((s) => [s.value, s])
)

const CATEGORY_BY_ID = new Map<IncidentCategory, IncidentCategoryConfig>(
  INCIDENT_CATEGORIES.map((c) => [c.id, c])
)

// Legacy values accepted for backward compatibility with older records or clients
const LEGACY_TYPE_MAP: Record<string, { category: IncidentCategory; label: string }> = {
  pollution: { category: 'marine', label: 'Pollution / Dumping' },
  other: { category: 'terrestrial', label: 'General Park Threat' },
}

export const ALLOWED_INCIDENT_TYPES = new Set<string>([
  ...ALL_SUBCATEGORIES.map((s) => s.value),
  ...Object.keys(LEGACY_TYPE_MAP),
])

export function isValidIncidentCategory(val: unknown): val is IncidentCategory {
  return val === 'marine' || val === 'terrestrial' || val === 'heritage'
}

export function isValidIncidentType(val: unknown): val is string {
  return typeof val === 'string' && ALLOWED_INCIDENT_TYPES.has(val.trim().toLowerCase())
}

export function getCategoryConfig(category: IncidentCategory): IncidentCategoryConfig {
  return CATEGORY_BY_ID.get(category) ?? INCIDENT_CATEGORIES[0]
}

/**
 * Resolves the top-level IncidentCategory ('marine' | 'terrestrial' | 'heritage')
 * from either a canonical incident_type, legacy free-text incident_type,
 * or explicit Category tag in the report description.
 */
export function resolveIncidentCategory(
  incidentType: string | null | undefined,
  description?: string | null
): IncidentCategory {
  if (incidentType) {
    const key = incidentType.trim().toLowerCase()
    const canonical = SUBCATEGORY_BY_VALUE.get(key)
    if (canonical) return canonical.category
    const legacy = LEGACY_TYPE_MAP[key]
    if (legacy) return legacy.category

    // Keyword matching for legacy free-text records
    if (
      key.includes('looting') ||
      key.includes('artifact') ||
      key.includes('bonfire') ||
      key.includes('structural') ||
      key.includes('heritage') ||
      key.includes('fort') ||
      key.includes('masonry') ||
      key.includes('graffiti') ||
      key.includes('vandal')
    ) {
      return 'heritage'
    }
    if (
      key.includes('trail') ||
      key.includes('erosion') ||
      key.includes('mangrove') ||
      key.includes('invasive') ||
      key.includes('terrestrial') ||
      key.includes('litter') ||
      key.includes('dump') ||
      key.includes('plastic') ||
      key.includes('vegetation')
    ) {
      return 'terrestrial'
    }
    if (
      key.includes('coral') ||
      key.includes('fish') ||
      key.includes('vessel') ||
      key.includes('ground') ||
      key.includes('strand') ||
      key.includes('boat') ||
      key.includes('anchor') ||
      key.includes('oil') ||
      key.includes('spill') ||
      key.includes('fuel') ||
      key.includes('sewage') ||
      key.includes('algal') ||
      key.includes('jet ski') ||
      key.includes('marine') ||
      key.includes('dredg') ||
      key.includes('chemical') ||
      key.includes('mortality') ||
      key.includes('wildlife')
    ) {
      return 'marine'
    }
  }

  // Fallback: inspect structured category tag in description
  if (description) {
    const m = description.match(/Category:\s*(Marine|Terrestrial|Heritage)/i)
    if (m) {
      const cat = m[1].toLowerCase()
      if (isValidIncidentCategory(cat)) return cat
    }
  }

  return 'marine'
}

export function getIncidentTypeLabel(incidentType: string | null | undefined): string {
  if (!incidentType) return 'Environmental Incident'
  const key = incidentType.trim().toLowerCase()
  const canonical = SUBCATEGORY_BY_VALUE.get(key)
  if (canonical) return canonical.label
  const legacy = LEGACY_TYPE_MAP[key]
  if (legacy) return legacy.label
  return incidentType
    .trim()
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase())
}

/**
 * Validates photo URLs to prevent XSS/SSRF or untrusted protocol injection.
 * Permits only HTTPS URLs hosted on the configured Supabase Storage host
 * (or Supabase *.supabase.co storage report-photos path).
 */
export function sanitizePhotoUrls(raw: unknown, maxPhotos = 6): string[] {
  if (!Array.isArray(raw)) return []
  const configuredHost = (() => {
    try {
      const u = process.env.NEXT_PUBLIC_SUPABASE_URL
      return u ? new URL(u).hostname : null
    } catch {
      return null
    }
  })()

  const valid: string[] = []
  for (const item of raw) {
    if (typeof item !== 'string') continue
    const trimmed = item.trim()
    if (!trimmed || trimmed.length > 2048) continue
    try {
      const parsed = new URL(trimmed)
      if (parsed.protocol !== 'https:') continue
      const hostOk =
        (configuredHost && parsed.hostname === configuredHost) ||
        parsed.hostname.endsWith('.supabase.co')
      const pathOk = parsed.pathname.includes('/storage/v1/object/public/report-photos/')
      if (hostOk && pathOk && !valid.includes(trimmed)) {
        valid.push(trimmed)
      }
    } catch {
      // Ignore malformed URLs
    }
    if (valid.length >= maxPhotos) break
  }
  return valid
}

export interface ResponseProcedureStep {
  step: number
  title: string
  detail: string
  owner: string
}

export interface IncidentResponseProcedure {
  id: 'oil_spill' | 'boat_grounding'
  title: string
  subtitle: string
  leadAuthority: string
  npaRole: string
  badgeColor: string
  publicNotice: string
  steps: ResponseProcedureStep[]
}

export const OIL_SPILL_PROCEDURE: IncidentResponseProcedure = {
  id: 'oil_spill',
  title: 'Oil Spill Response Procedure (NDNP / Harbour Master SOP)',
  subtitle: 'Formal containment, notification, and inter-agency escalation protocol',
  leadAuthority: 'Edward — Harbour Master (Antigua & Barbuda Port Authority / English Harbour)',
  npaRole: 'Immediate perimeter safety, photographic evidence, GPS logging, and ecological damage monitoring',
  badgeColor: '#ef4444',
  publicNotice:
    'Do not enter oil-sheen water or attempt chemical dispersal. This report automatically alerts the Harbour Master (Edward) and Duty Park Manager.',
  steps: [
    {
      step: 1,
      title: 'Immediate Harbour Master Alert & Safety Verification',
      detail: 'Confirm automated dispatch to Edward (Harbour Master) and verify no open flames, smoking, or vessel ignition sources are near the sheen.',
      owner: 'NPA Duty Ranger / Auto-Router',
    },
    {
      step: 2,
      title: 'Source Identification & Fuel Flow Shutoff',
      detail: 'Record vessel name, registration, mooring/berth number, and fuel type (diesel, petrol, bilge oil, hydraulic). Instruct vessel master to halt pumping/transfer immediately if safe.',
      owner: 'Harbour Master (Edward)',
    },
    {
      step: 3,
      title: 'Containment Boom & Absorbent Deployment',
      detail: 'Deploy harbour containment booms and oil-absorbent pads downwind/down-current of the source to protect English Harbour anchorage, seagrass beds, and mangroves.',
      owner: 'Harbour Master / Port Response Crew',
    },
    {
      step: 4,
      title: 'Shoreline Exclusion & Marine Traffic Control',
      detail: 'Clear swimmers, tenders, and non-essential vessels from the spill perimeter; monitor tidal drift toward Falmouth & English Harbour reefs.',
      owner: 'NPA Rangers & Harbour Control',
    },
    {
      step: 5,
      title: 'Evidence Logging & National Agency Escalation',
      detail: 'Attach timestamped GPS photos showing sheen extent, wind/current direction, and affected habitat. Escalate major spills (>50L or continuous discharge) to ABDF Coast Guard, DOE, and NODS.',
      owner: 'Harbour Master & Park Manager',
    },
  ],
}

export const BOAT_GROUNDING_PROCEDURE: IncidentResponseProcedure = {
  id: 'boat_grounding',
  title: 'Boat Grounding & Vessel Stranding Protocol',
  subtitle: 'Direct Harbour Master handoff — closes the public-to-maritime reporting gap',
  leadAuthority: 'Edward — Harbour Master (Primary Operational Responder)',
  npaRole: 'NPA does not perform vessel salvage; NPA logs GPS/photos, routes directly to Harbour Master, and conducts post-extraction reef/seagrass impact survey',
  badgeColor: '#0ea5e9',
  publicNotice:
    'Boat groundings are handled operationally by the Harbour Master (Edward), not NPA salvage crews. Submitting here routes your exact GPS and photos directly to the Harbour Master.',
  steps: [
    {
      step: 1,
      title: 'Immediate Handoff to Harbour Master',
      detail: 'Verify automated notification to Edward (Harbour Master) with GPS coordinates, vessel size/draft, and contact details so maritime response can dispatch.',
      owner: 'Auto-Router / Harbour Master (Edward)',
    },
    {
      step: 2,
      title: 'Life Safety & Fuel Breach Screening',
      detail: 'Confirm all souls aboard are safe and check for hull breach, fuel odor, or oil sheen. If fuel leakage is observed, immediately trigger the Oil Spill Response Procedure.',
      owner: 'Harbour Master & First On-Scene Unit',
    },
    {
      step: 3,
      title: 'Prevent Secondary Reef Scarring',
      detail: 'Advise vessel operator not to power-reverse off coral reefs or seagrass beds without Harbour Master / licensed salvage assessment, preventing prop-wash excavation.',
      owner: 'Harbour Master (Edward)',
    },
    {
      step: 4,
      title: 'Habitat Impact Assessment & Evidence Archive',
      detail: 'Capture timestamped photos of hull contact area and log a follow-up NPA Coral/Marine Assessment once the vessel is safely extracted for ecological restitution records.',
      owner: 'NPA Scientist & Park Manager',
    },
  ],
}

export function getIncidentProcedure(
  incidentType: string | null | undefined
): IncidentResponseProcedure | null {
  if (!incidentType) return null
  const key = incidentType.trim().toLowerCase()
  if (key === 'marine_pollution' || key.includes('oil') || key.includes('spill')) {
    return OIL_SPILL_PROCEDURE
  }
  if (key === 'boat_grounding' || key.includes('ground') || key.includes('strand')) {
    return BOAT_GROUNDING_PROCEDURE
  }
  return null
}

