/**
 * GIS Layer Catalog, Plain-Language Definitions, Duplicate Detection,
 * Hierarchical Sub-Layer Taxonomy, and NDNP Restoration Sites Model.
 */

export type LayerGroupId =
  | 'habitats'
  | 'restoration'
  | 'marine_use'
  | 'heritage_park'

export type CobiReviewStatus =
  | 'cobi_verified'
  | 'pending_cobi_review'
  | 'custom'

export type RestorationType =
  | 'seagrass'
  | 'mangrove'
  | 'natural_vegetation'
  | 'urchin_barren_exclusion'

export type RestorationStatus =
  | 'planned'
  | 'active_restoration'
  | 'monitoring'
  | 'recovered'

export interface LayerGroupMeta {
  id: LayerGroupId
  label: string
  shortLabel: string
  description: string
  accent: string
  order: number
}

export const LAYER_GROUPS: LayerGroupMeta[] = [
  {
    id: 'habitats',
    label: 'Marine & Coastal Habitats',
    shortLabel: 'Habitats',
    description: 'Overlapping reef, seagrass, and mangrove ecosystems. Toggle individual sub-layers to inspect co-located habitats.',
    accent: '#0d9488',
    order: 1,
  },
  {
    id: 'restoration',
    label: 'Restoration Sites',
    shortLabel: 'Restoration',
    description: 'Active ecological recovery zones across NDNP covering seagrass, mangrove, natural vegetation, and urchin barren exclusion areas.',
    accent: '#10b981',
    order: 2,
  },
  {
    id: 'marine_use',
    label: 'Marine Use & Navigation Zones',
    shortLabel: 'Marine Use',
    description: 'Boating safety, vessel speed, fishing, hurricane shelter, and no-propeller rules for park waters.',
    accent: '#0284c7',
    order: 3,
  },
  {
    id: 'heritage_park',
    label: 'Park & Heritage Boundaries',
    shortLabel: 'Heritage & Park',
    description: 'UNESCO World Heritage core areas, historic buffers, coastal landmarks, and park management boundaries.',
    accent: '#d97706',
    order: 4,
  },
]

export const LAYER_GROUP_MAP: Record<LayerGroupId, LayerGroupMeta> = {
  habitats: LAYER_GROUPS[0],
  restoration: LAYER_GROUPS[1],
  marine_use: LAYER_GROUPS[2],
  heritage_park: LAYER_GROUPS[3],
}

export interface RestorationTypeMeta {
  id: RestorationType
  label: string
  shortLabel: string
  color: string
  fillPattern: 'solid' | 'dashed'
  whatItIs: string
  whyItMatters: string
  rulesGuidance: string
}

export const RESTORATION_TYPES: RestorationTypeMeta[] = [
  {
    id: 'seagrass',
    label: 'Seagrass Restoration',
    shortLabel: 'Seagrass',
    color: '#10b981',
    fillPattern: 'dashed',
    whatItIs: 'Underwater meadows where native turtle grass and manatee grass are being replanted and protected from anchor and propeller scars.',
    whyItMatters: 'Seagrass stabilizes sandy seabeds, keeps harbour water clear, stores blue carbon, and feeds endangered green sea turtles and juvenile fish.',
    rulesGuidance: 'Do not drop anchors or run outboard propellers in shallow seagrass plots. Stay on moorings or drift clear of marked restoration stakes.',
  },
  {
    id: 'mangrove',
    label: 'Mangrove Restoration',
    shortLabel: 'Mangrove',
    color: '#059669',
    fillPattern: 'dashed',
    whatItIs: 'Coastal red, black, and white mangrove nursery zones undergoing seedling outplanting and tidal channel recovery.',
    whyItMatters: 'Mangrove roots act as Antigua’s natural hurricane barrier, filtering land runoff and sheltering juvenile snappers, lobsters, and nesting birds.',
    rulesGuidance: 'Avoid tying vessels directly to young mangroves, cutting branches, or discharging bilge/greywater near shoreline restoration fringes.',
  },
  {
    id: 'natural_vegetation',
    label: 'Natural Vegetation Restoration',
    shortLabel: 'Natural Vegetation',
    color: '#84cc16',
    fillPattern: 'dashed',
    whatItIs: 'Coastal hillside and dry-forest plots being replanted with native Antiguan drought-tolerant trees, coastal shrubs, and sea grape.',
    whyItMatters: 'Healthy hillside vegetation prevents soil and mud from washing onto nearby coral reefs during heavy tropical rainstorms.',
    rulesGuidance: 'Stay on marked walking trails, keep off replanted slopes, and never light bonfires or clear brush inside restoration areas.',
  },
  {
    id: 'urchin_barren_exclusion',
    label: 'Urchin Barren Exclusion Areas',
    shortLabel: 'Urchin Barren Exclusion',
    color: '#a855f7',
    fillPattern: 'dashed',
    whatItIs: 'Managed rocky reef zones where scientists monitor and balance sea urchin populations (including Diadema recovery and barren control) so baby corals can settle.',
    whyItMatters: 'Too few grazing urchins lets algae smother coral reefs, while localized overgrazed barrens strip habitat—controlled exclusion plots help reefs regenerate.',
    rulesGuidance: 'Look but do not touch or harvest sea urchins, reef fish, or monitoring cages inside marked scientific exclusion areas.',
  },
]

export const RESTORATION_TYPE_MAP: Record<RestorationType, RestorationTypeMeta> = {
  seagrass: RESTORATION_TYPES[0],
  mangrove: RESTORATION_TYPES[1],
  natural_vegetation: RESTORATION_TYPES[2],
  urchin_barren_exclusion: RESTORATION_TYPES[3],
}

export interface LayerDefinition {
  whatItIs: string
  whyItMatters: string
  rulesGuidance: string
  groupId: LayerGroupId
  subLayerTag: string
  cobiStatus: CobiReviewStatus
  cobiNotes?: string
  reviewedBy?: string | null
  reviewedAt?: string | null
}

export interface CuratedDefinitionPreset {
  key: string
  canonicalLabel: string
  matchTokens: string[]
  definition: LayerDefinition
}

/**
 * Curated plain-language ("layman's terms") definitions for NDNP GIS layers.
 * Marked as `pending_cobi_review` until the COBI team reviews & verifies them in GIS Layer Management.
 */
export const CURATED_LAYER_DEFINITIONS: CuratedDefinitionPreset[] = [
  {
    key: 'fishing_priority',
    canonicalLabel: 'Fishing Priority Zone',
    matchTokens: ['fishing priority', 'fishery priority', 'artisanal fishing', 'fishing zone', 'fisheries'],
    definition: {
      whatItIs: 'Designated nearshore waters set aside to support sustainable traditional and small-scale Antiguan fishing livelihoods.',
      whyItMatters: 'Protects local food security and historic fishing grounds while separating active fishing gear from high-speed boating and crowded swim areas.',
      rulesGuidance: 'Boaters should give active fishing boats and marked fish pots a wide berth. Commercial trawling and destructive gear are prohibited.',
      groupId: 'marine_use',
      subLayerTag: 'Fishing Priority',
      cobiStatus: 'pending_cobi_review',
      cobiNotes: 'Draft definition ready for COBI team sign-off and gear-rule alignment.',
    },
  },
  {
    key: 'hurricane_hole',
    canonicalLabel: 'Hurricane Hole',
    matchTokens: ['hurricane hole', 'storm shelter', 'hurricane shelter', 'mangrove shelter', 'storm anchorage'],
    definition: {
      whatItIs: 'Naturally sheltered inner-harbour bays surrounded by hills and mangroves where boats historically shelter during tropical storms and hurricanes.',
      whyItMatters: 'Provides critical life-safety refuge for vessels during severe weather, but fragile mangroves and seabed habitats need orderly storm mooring to avoid lasting damage.',
      rulesGuidance: 'Follow Harbour Master storm-mooring procedures during hurricane watches. Outside storm emergencies, avoid tying lines directly to living mangrove roots.',
      groupId: 'marine_use',
      subLayerTag: 'Hurricane Hole',
      cobiStatus: 'pending_cobi_review',
      cobiNotes: 'Confirm hurricane-season mooring capacity & Harbour Master protocol with COBI.',
    },
  },
  {
    key: 'wind_speed_limit',
    canonicalLabel: 'Wind & Vessel Speed Limit Zone',
    matchTokens: ['wind speed', 'speed limit', 'no wake', 'slow speed', '5 knot', 'wake zone', 'vessel speed'],
    definition: {
      whatItIs: 'A slow-speed, low-wake water zone where motorized vessels and high-speed windcraft must reduce speed near harbours, shorelines, and swimmers.',
      whyItMatters: 'Boat wakes erode historic dockyard seawalls, stir up seabed silt that smothers coral reefs, and endanger swimmers, kayakers, and surfacing sea turtles.',
      rulesGuidance: 'Maintain idle / no-wake speed (typically under 5 knots) and keep a vigilant lookout for swimmers, dinghies, and surfacing turtles.',
      groupId: 'marine_use',
      subLayerTag: 'Speed Limit',
      cobiStatus: 'pending_cobi_review',
      cobiNotes: 'Confirm exact knot threshold and windsurfing/kitesurfing guidance with COBI & Harbour Master.',
    },
  },
  {
    key: 'no_propeller',
    canonicalLabel: 'No-Propeller Zone',
    matchTokens: ['no-propeller', 'no propeller', 'no prop', 'no propellor', 'propeller exclusion', 'non-motorized', 'non motorised'],
    definition: {
      whatItIs: 'Shallow nearshore water where boat engines and spinning propellers are strictly off-limits—only swimming, paddling, or drifting is allowed.',
      whyItMatters: 'Propellers carve permanent scars through seagrass meadows, injure grazing sea turtles, and pose a severe safety hazard to bathers and snorkellers.',
      rulesGuidance: 'Raise and shut off outboard engines before entering this zone. Use oars, paddles, or stay outside the marker buoys.',
      groupId: 'marine_use',
      subLayerTag: 'No-Propeller',
      cobiStatus: 'pending_cobi_review',
      cobiNotes: 'Duplicate no-propeller shapefile layers are consolidated under this canonical definition.',
    },
  },
  {
    key: 'navigation_channel',
    canonicalLabel: 'Navigation Channel',
    matchTokens: ['navigation channel', 'nav channel', 'harbour channel', 'harbor channel', 'fairway', 'channel'],
    definition: {
      whatItIs: 'The main deep-water marine highway marked by buoys for yachts, ferries, and workboats safely entering and exiting English and Falmouth Harbours.',
      whyItMatters: 'Keeps deep-draft vessels away from shallow coral heads and reefs, preventing boat groundings, hull damage, and fuel or oil spills.',
      rulesGuidance: 'Never anchor, moor, or swim across the navigation channel. Keep right-of-way clear for vessels constrained by draft.',
      groupId: 'marine_use',
      subLayerTag: 'Navigation Channel',
      cobiStatus: 'pending_cobi_review',
      cobiNotes: 'Consolidates overlapping "Navigation Channel" and "Channel" GIS layers.',
    },
  },
  {
    key: 'coral_reef',
    canonicalLabel: 'Coral Reefs',
    matchTokens: ['coral', 'reef', 'elkhorn', 'benthic reef', 'fringing reef', 'patch reef'],
    definition: {
      whatItIs: 'Living underwater limestone structures built by coral colonies that shelter hundreds of Caribbean fish, lobster, and turtle species.',
      whyItMatters: 'Coral reefs break storm waves before they hit Antigua’s beaches and power tourism and fisheries—but they are highly sensitive to anchors, sediment, and ocean warming.',
      rulesGuidance: 'Never anchor on coral, avoid standing on or touching reef formations, and use reef-safe sunscreen when snorkelling.',
      groupId: 'habitats',
      subLayerTag: 'Coral Reef',
      cobiStatus: 'pending_cobi_review',
      cobiNotes: 'Cross-referenced with Allen Coral Atlas benthic coral/algae classification.',
    },
  },
  {
    key: 'seagrass',
    canonicalLabel: 'Seagrass Beds',
    matchTokens: ['seagrass', 'sea grass', 'turtle grass', 'thalassia'],
    definition: {
      whatItIs: 'Lush underwater flowering-plant meadows growing across sandy harbour floors and shallow coastal bays.',
      whyItMatters: 'Seagrass acts as a nursery for young reef fish and conch, feeds sea turtles, traps murky sediment, and absorbs carbon faster than tropical forests.',
      rulesGuidance: 'Use designated mooring buoys instead of dropping anchors on seagrass beds, and avoid motoring in very shallow water where propellers tear up roots.',
      groupId: 'habitats',
      subLayerTag: 'Seagrass',
      cobiStatus: 'pending_cobi_review',
    },
  },
  {
    key: 'mangrove_wetlands',
    canonicalLabel: 'Mangroves & Coastal Wetlands',
    matchTokens: ['mangrove', 'wetland', 'salt pond', 'saltpond', 'marsh', 'estuary', 'swamp'],
    definition: {
      whatItIs: 'Salt-tolerant coastal mangrove forests and adjoining wetlands along sheltered shorelines and inner harbour basins.',
      whyItMatters: 'These living coastal sponges absorb storm surge during hurricanes, trap polluted runoff before it reaches reefs, and provide vital bird and fish nurseries.',
      rulesGuidance: 'Cutting mangroves, dumping waste, or filling wetlands is prohibited. Keep vessel wakes low near mangrove shorelines.',
      groupId: 'habitats',
      subLayerTag: 'Mangroves & Wetlands',
      cobiStatus: 'pending_cobi_review',
      cobiNotes: 'Consolidates overlapping "Wetlands" and "Mangrove Zone" GIS layers.',
    },
  },
  {
    key: 'mooring_anchorage',
    canonicalLabel: 'Mooring & Anchoring Zone',
    matchTokens: ['mooring', 'anchorage', 'anchoring', 'berth', 'yacht'],
    definition: {
      whatItIs: 'Designated sandy-bottom areas or eco-mooring fields where visiting yachts and local vessels may safely anchor or tie up.',
      whyItMatters: 'Concentrating boats over bare sand or fixed moorings keeps heavy anchor chains off sensitive coral reefs and seagrass beds.',
      rulesGuidance: 'Confirm your anchor is set in sand—not coral or seagrass—and check Harbour Master mooring rules before staying overnight.',
      groupId: 'marine_use',
      subLayerTag: 'Mooring & Anchoring',
      cobiStatus: 'pending_cobi_review',
    },
  },
  {
    key: 'swim_zone',
    canonicalLabel: 'Swimming & Snorkelling Zone',
    matchTokens: ['swim', 'bathing', 'snorkel', 'beach safety', 'recreation'],
    definition: {
      whatItIs: 'Buoyed nearshore waters reserved for swimmers, families, and snorkellers off public beaches such as Galleon Beach and Pigeon Point.',
      whyItMatters: 'Creates a clear physical buffer between people in the water and motorized vessels, dinghies, and jet skis.',
      rulesGuidance: 'Motorized vessels and dinghies must stay outside the swim buoy line at all times.',
      groupId: 'marine_use',
      subLayerTag: 'Swimming Zone',
      cobiStatus: 'pending_cobi_review',
    },
  },
  {
    key: 'turtle_nesting',
    canonicalLabel: 'Turtle Nesting Beach',
    matchTokens: ['turtle', 'nesting', 'hawksbill', 'leatherback'],
    definition: {
      whatItIs: 'Sandy shoreline stretches used by critically endangered Hawksbill and Green sea turtles to lay eggs between May and November.',
      whyItMatters: 'Bright lights, beach bonfires, vehicles, and loose dogs can prevent mother turtles from nesting or disorient newly hatched baby turtles.',
      rulesGuidance: 'Keep beaches dark and quiet at night, never light bonfires on the sand, and report nesting tracks or strandings through the Park Incident form.',
      groupId: 'habitats',
      subLayerTag: 'Turtle Habitat',
      cobiStatus: 'pending_cobi_review',
    },
  },
  {
    key: 'shipwreck_heritage',
    canonicalLabel: 'Shipwrecks & Maritime Heritage',
    matchTokens: ['shipwreck', 'wreck', 'heritage', 'unesco', 'historic', 'fort', 'archaeolog', 'dockyard'],
    definition: {
      whatItIs: 'Protected historic structures, fortifications, and submerged maritime heritage sites inside Antigua’s UNESCO World Heritage landscape.',
      whyItMatters: 'Preserves centuries of Antiguan, Afro-Caribbean, and maritime history for future generations while supporting reef life on historic wrecks.',
      rulesGuidance: 'Take only photos—removing artifacts, metal-detecting, climbing fragile ruins, or disturbing shipwrecks is strictly prohibited.',
      groupId: 'heritage_park',
      subLayerTag: 'Heritage Zone',
      cobiStatus: 'pending_cobi_review',
    },
  },
  {
    key: 'park_boundary',
    canonicalLabel: 'National Park Boundary',
    matchTokens: ['boundary', 'park limit', 'national park', 'ndnp', 'reserve', 'buffer', 'perimeter'],
    definition: {
      whatItIs: 'The official land and marine perimeter of Nelson’s Dockyard National Park managed by the National Parks Authority of Antigua & Barbuda.',
      whyItMatters: 'Defines where national park conservation, heritage preservation, and marine spatial planning rules apply.',
      rulesGuidance: 'All visitors, boaters, and operators inside this boundary must follow NDNP environmental, boating, and heritage regulations.',
      groupId: 'heritage_park',
      subLayerTag: 'Park Boundary',
      cobiStatus: 'pending_cobi_review',
    },
  },
]

export interface DuplicateAliasCluster {
  clusterKey: string
  canonicalTitle: string
  preferredTokens: string[]
  matchTokens: string[]
  reason: string
}

/**
 * Known duplicate/overlapping GIS shapefile pairs identified by park stakeholders.
 */
export const DUPLICATE_ALIAS_CLUSTERS: DuplicateAliasCluster[] = [
  {
    clusterKey: 'navigation_channel',
    canonicalTitle: 'Navigation Channel',
    preferredTokens: ['navigation channel', 'nav channel'],
    matchTokens: ['navigation channel', 'nav channel', 'harbour channel', 'harbor channel', 'channel'],
    reason: '"Navigation Channel" and "Channel" represent the same harbour fairway boundary.',
  },
  {
    clusterKey: 'mangrove_wetlands',
    canonicalTitle: 'Mangroves & Wetlands',
    preferredTokens: ['mangrove zone', 'mangroves', 'mangrove'],
    matchTokens: ['mangrove zone', 'mangrove', 'wetlands', 'wetland'],
    reason: '"Wetlands" and "Mangrove Zone" overlap across the same coastal wetland habitat.',
  },
  {
    clusterKey: 'no_propeller',
    canonicalTitle: 'No-Propeller Zone',
    preferredTokens: ['no-propeller zone', 'no propeller zone'],
    matchTokens: ['no-propeller', 'no propeller', 'no prop', 'no propellor'],
    reason: 'Duplicate "No-Propeller Zone" layers represent the same motor-exclusion boundary.',
  },
]

export interface RawParkLayer {
  id: string
  name: string
  description: string | null
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  geojson?: any
  color: string
  opacity: number
  is_visible: boolean
  created_at?: string
  updated_at?: string
  file_name: string | null
  feature_count: number | null
}

export interface LayerGovernanceOverride {
  whatItIs: string
  whyItMatters: string
  rulesGuidance: string
  groupId: LayerGroupId
  cobiStatus: CobiReviewStatus
  cobiNotes?: string
  reviewedBy?: string | null
  reviewedAt?: string | null
}

export interface GisGovernanceConfig {
  overridesByLayerId: Record<string, LayerGovernanceOverride>
  hiddenDuplicateIds: string[]
  unhiddenLayerIds: string[]
  canonicalOverrides: Record<string, string>
  customAcaTileUrl: string | null
  updatedAt: string | null
  updatedBy: string | null
}

export const DEFAULT_GIS_GOVERNANCE_CONFIG: GisGovernanceConfig = {
  overridesByLayerId: {},
  hiddenDuplicateIds: [],
  unhiddenLayerIds: [],
  canonicalOverrides: {},
  customAcaTileUrl: null,
  updatedAt: null,
  updatedBy: null,
}

export interface EnrichedParkLayer extends RawParkLayer {
  definition: LayerDefinition
  groupId: LayerGroupId
  duplicateClusterKey: string | null
  isDuplicate: boolean
  isAutoSuppressed: boolean
  duplicateOfId: string | null
  duplicateOfName: string | null
  duplicateReason: string | null
}

export interface DuplicateClusterSummary {
  clusterKey: string
  canonicalTitle: string
  reason: string
  canonicalLayer: EnrichedParkLayer
  duplicateLayers: EnrichedParkLayer[]
}

export interface RestorationSite {
  id: string
  name: string
  restorationType: RestorationType
  status: RestorationStatus
  areaHa: number
  locationLabel: string
  whatItIs: string
  whyItMatters: string
  rulesGuidance: string
  targetSpecies: string
  leadPartner: string
  startedYear: number
  isStarter: boolean
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  geojson: any
  updatedAt: string
  updatedBy?: string | null
}

export const RESTORATION_STATUS_LABELS: Record<RestorationStatus, { label: string; color: string }> = {
  planned: { label: 'Planned', color: '#64748b' },
  active_restoration: { label: 'Active Restoration', color: '#10b981' },
  monitoring: { label: 'Monitoring', color: '#0284c7' },
  recovered: { label: 'Recovered', color: '#16a34a' },
}

/**
 * Starter NDNP Restoration Sites across all 4 required restoration categories.
 * Coordinates are located within English Harbour, Falmouth Harbour, Freeman's Bay,
 * Galleon Beach, Clarence House, and Shirley Heights slopes inside NDNP bounds.
 */
export const STARTER_RESTORATION_SITES: RestorationSite[] = [
  {
    id: 'ndnp-rest-seagrass-1',
    name: "Freeman's Bay Seagrass Meadow Recovery",
    restorationType: 'seagrass',
    status: 'active_restoration',
    areaHa: 3.4,
    locationLabel: "Freeman's Bay Shallows",
    whatItIs: 'An active Thalassia (turtle grass) replanting plot restoring anchor-scarred seafloor along the western side of Freeman’s Bay.',
    whyItMatters: 'Rebuilding continuous seagrass stabilizes beach sand, improves water clarity for nearby corals, and restores grazing grounds for juvenile green turtles.',
    rulesGuidance: 'No anchoring or propeller wash inside marked perimeter buoys. Use outer mooring balls only.',
    targetSpecies: 'Thalassia testudinum & Syringodium filiforme',
    leadPartner: 'NPA Marine Unit & COBI',
    startedYear: 2024,
    isStarter: true,
    updatedAt: '2026-01-15T12:00:00.000Z',
    geojson: {
      type: 'Feature',
      properties: { site_code: 'RS-SG-01', habitat: 'Seagrass' },
      geometry: {
        type: 'Polygon',
        coordinates: [[
          [-61.7650, 17.0029],
          [-61.7623, 17.0029],
          [-61.7621, 17.0014],
          [-61.7648, 17.0015],
          [-61.7650, 17.0029],
        ]],
      },
    },
  },
  {
    id: 'ndnp-rest-seagrass-2',
    name: 'Galleon Beach Inner Seagrass Nursery',
    restorationType: 'seagrass',
    status: 'monitoring',
    areaHa: 2.1,
    locationLabel: 'Galleon Beach Cove',
    whatItIs: 'A protected shallow-water seagrass corridor monitored quarterly for shoot density and juvenile queen conch recruitment.',
    whyItMatters: 'Healthy seagrass behind Galleon Beach buffers wave energy and keeps the snorkelling reef free of fine silt.',
    rulesGuidance: 'Keep dinghies outside the swim and seagrass buffer line; drift or paddle when landing.',
    targetSpecies: 'Thalassia testudinum & Halodule wrightii',
    leadPartner: 'NPA Ecological Monitoring Team',
    startedYear: 2023,
    isStarter: true,
    updatedAt: '2026-01-15T12:00:00.000Z',
    geojson: {
      type: 'Feature',
      properties: { site_code: 'RS-SG-02', habitat: 'Seagrass' },
      geometry: {
        type: 'Polygon',
        coordinates: [[
          [-61.7615, 17.0040],
          [-61.7595, 17.0041],
          [-61.7594, 17.0024],
          [-61.7614, 17.0025],
          [-61.7615, 17.0040],
        ]],
      },
    },
  },
  {
    id: 'ndnp-rest-mangrove-1',
    name: 'Clarence House Inner Basin Mangrove Fringe',
    restorationType: 'mangrove',
    status: 'active_restoration',
    areaHa: 2.8,
    locationLabel: 'English Harbour Northeast Cove',
    whatItIs: 'A coastal red and black mangrove outplanting zone rehabilitating shoreline damaged by storm surge and historical clearing.',
    whyItMatters: 'Restored mangrove roots filter harbour runoff, shelter juvenile reef fish, and shield the inner harbour during hurricane season.',
    rulesGuidance: 'No vessel tie-off to mangrove saplings; observe 5-knot no-wake speed along the cove.',
    targetSpecies: 'Rhizophora mangle & Avicennia germinans',
    leadPartner: 'NPA Conservation & Community Volunteers',
    startedYear: 2024,
    isStarter: true,
    updatedAt: '2026-01-15T12:00:00.000Z',
    geojson: {
      type: 'Feature',
      properties: { site_code: 'RS-MG-01', habitat: 'Mangrove' },
      geometry: {
        type: 'Polygon',
        coordinates: [[
          [-61.7634, 17.0097],
          [-61.7606, 17.0098],
          [-61.7604, 17.0082],
          [-61.7632, 17.0083],
          [-61.7634, 17.0097],
        ]],
      },
    },
  },
  {
    id: 'ndnp-rest-mangrove-2',
    name: 'Falmouth Harbour Mangrove Buffer & Hurricane Shelter',
    restorationType: 'mangrove',
    status: 'monitoring',
    areaHa: 4.6,
    locationLabel: 'Falmouth Harbour Eastern Lagoon',
    whatItIs: 'A coastal mangrove wetland buffer stabilizing the sheltered inner lagoon beside Falmouth Harbour.',
    whyItMatters: 'Acts as a natural storm-surge absorber and traps land-based sediment before it reaches outer coral patch reefs.',
    rulesGuidance: 'No cutting, filling, or waste disposal. Maintain slow wake near shoreline roots.',
    targetSpecies: 'Rhizophora mangle & Laguncularia racemosa',
    leadPartner: 'NPA & Environmental Awareness Group',
    startedYear: 2023,
    isStarter: true,
    updatedAt: '2026-01-15T12:00:00.000Z',
    geojson: {
      type: 'Feature',
      properties: { site_code: 'RS-MG-02', habitat: 'Mangrove' },
      geometry: {
        type: 'Polygon',
        coordinates: [[
          [-61.7755, 17.0143],
          [-61.7720, 17.0145],
          [-61.7718, 17.0124],
          [-61.7753, 17.0122],
          [-61.7755, 17.0143],
        ]],
      },
    },
  },
  {
    id: 'ndnp-rest-veg-1',
    name: 'Shirley Heights Coastal Dry-Forest Slope',
    restorationType: 'natural_vegetation',
    status: 'active_restoration',
    areaHa: 6.2,
    locationLabel: 'Shirley Heights Ridge & Lookout Trail',
    whatItIs: 'Native Antiguan dry-forest and coastal scrub replanting zone stabilizing steep trails and viewpoints above English Harbour.',
    whyItMatters: 'Deep native tree roots lock hillside soil in place during tropical downpours, stopping muddy runoff from choking coastal reefs below.',
    rulesGuidance: 'Remain on marked footpaths. No off-trail hiking, clearing, or open fires.',
    targetSpecies: 'Bursera simaruba, Coccoloba uvifera & Tabebuia heterophylla',
    leadPartner: 'NPA Terrestrial Heritage & Forestry',
    startedYear: 2024,
    isStarter: true,
    updatedAt: '2026-01-15T12:00:00.000Z',
    geojson: {
      type: 'Feature',
      properties: { site_code: 'RS-NV-01', habitat: 'Natural Vegetation' },
      geometry: {
        type: 'Polygon',
        coordinates: [[
          [-61.7556, 17.0036],
          [-61.7510, 17.0034],
          [-61.7506, 17.0004],
          [-61.7552, 17.0007],
          [-61.7556, 17.0036],
        ]],
      },
    },
  },
  {
    id: 'ndnp-rest-veg-2',
    name: 'Middle Ground Peninsula Native Scrub Buffer',
    restorationType: 'natural_vegetation',
    status: 'monitoring',
    areaHa: 3.9,
    locationLabel: 'Middle Ground Trail Corridor',
    whatItIs: 'A terrestrial restoration belt removing invasive weeds and restoring native coastal woodland between English and Falmouth Harbours.',
    whyItMatters: 'Restores habitat for native hummingbirds, lizards, and pollinators while preventing coastal trail erosion.',
    rulesGuidance: 'Stay on the Middle Ground Trail; pack out all litter and keep pets leashed.',
    targetSpecies: 'Coccoloba uvifera & Native Coastal Scrub',
    leadPartner: 'NPA Terrestrial Team',
    startedYear: 2023,
    isStarter: true,
    updatedAt: '2026-01-15T12:00:00.000Z',
    geojson: {
      type: 'Feature',
      properties: { site_code: 'RS-NV-02', habitat: 'Natural Vegetation' },
      geometry: {
        type: 'Polygon',
        coordinates: [[
          [-61.7706, 17.0064],
          [-61.7668, 17.0066],
          [-61.7666, 17.0044],
          [-61.7704, 17.0043],
          [-61.7706, 17.0064],
        ]],
      },
    },
  },
  {
    id: 'ndnp-rest-urchin-1',
    name: 'Pillars of Hercules Urchin Barren Exclusion Plot',
    restorationType: 'urchin_barren_exclusion',
    status: 'active_restoration',
    areaHa: 1.8,
    locationLabel: 'Pillars of Hercules Reef Bench',
    whatItIs: 'A scientific exclusion area managing rocky reef urchin densities to allow crustose coralline algae and baby hard corals to re-establish.',
    whyItMatters: 'Balancing urchin grazing prevents both fleshy algae overgrowth and bare scraped rock, accelerating natural coral recruitment after heatwaves.',
    rulesGuidance: 'Snorkellers welcome to observe from the surface—do not touch marker pins, cages, or marine life.',
    targetSpecies: 'Diadema antillarum & Acropora / Orbicella recruits',
    leadPartner: 'COBI & NDNP Marine Science Team',
    startedYear: 2025,
    isStarter: true,
    updatedAt: '2026-01-15T12:00:00.000Z',
    geojson: {
      type: 'Feature',
      properties: { site_code: 'RS-UB-01', habitat: 'Urchin Barren Exclusion' },
      geometry: {
        type: 'Polygon',
        coordinates: [[
          [-61.7606, 17.0012],
          [-61.7580, 17.0013],
          [-61.7578, 16.9994],
          [-61.7604, 16.9994],
          [-61.7606, 17.0012],
        ]],
      },
    },
  },
  {
    id: 'ndnp-rest-urchin-2',
    name: 'Fort Berkeley Outer Reef Grazing Exclusion Area',
    restorationType: 'urchin_barren_exclusion',
    status: 'monitoring',
    areaHa: 1.5,
    locationLabel: 'Fort Berkeley Western Shoal',
    whatItIs: 'A shallow limestone reef exclusion plot comparing grazed vs. excluded benthic recovery to guide park-wide coral restoration.',
    whyItMatters: 'Provides baseline data on how herbivore balance helps NDNP reefs bounce back from coral bleaching events.',
    rulesGuidance: 'No spearfishing, harvesting, or anchoring over the marked research plot.',
    targetSpecies: 'Echinometra viridis, Diadema antillarum & Stony Corals',
    leadPartner: 'NDNP Marine Science & COBI',
    startedYear: 2024,
    isStarter: true,
    updatedAt: '2026-01-15T12:00:00.000Z',
    geojson: {
      type: 'Feature',
      properties: { site_code: 'RS-UB-02', habitat: 'Urchin Barren Exclusion' },
      geometry: {
        type: 'Polygon',
        coordinates: [[
          [-61.7695, 17.0033],
          [-61.7673, 17.0034],
          [-61.7671, 17.0016],
          [-61.7693, 17.0016],
          [-61.7695, 17.0033],
        ]],
      },
    },
  },
]

// ── Security: Strict HTML Escaping for Leaflet Popups ────────────────────────

export function escapeHtml(input: unknown): string {
  const str = String(input ?? '')
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

/**
 * Validates that an external URL is strictly HTTPS (never javascript:, data:, or HTTP).
 */
export function isSafeHttpsUrl(raw: unknown): raw is string {
  if (typeof raw !== 'string') return false
  const trimmed = raw.trim()
  if (!trimmed || trimmed.length > 500) return false
  try {
    const parsed = new URL(trimmed)
    return parsed.protocol === 'https:'
  } catch {
    return false
  }
}

// ── Normalization & Definition Resolution ────────────────────────────────────

export function normalizeLayerName(name: string): string {
  return name
    .toLowerCase()
    .replace(/[_-]+/g, ' ')
    .replace(/\b(copy|final|v\d+|new|draft|layer|zone\s*\d*|\d+)\b/g, ' ')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

export function matchCuratedPreset(layerName: string): CuratedDefinitionPreset | null {
  const lower = layerName.toLowerCase().replace(/[_-]+/g, ' ').trim()
  // Check more specific presets first
  for (const preset of CURATED_LAYER_DEFINITIONS) {
    for (const token of preset.matchTokens) {
      if (lower.includes(token)) {
        return preset
      }
    }
  }
  return null
}

export function resolveLayerDefinition(
  layer: Pick<RawParkLayer, 'id' | 'name' | 'description'>,
  override?: LayerGovernanceOverride | null
): LayerDefinition {
  const preset = matchCuratedPreset(layer.name)
  const fallbackGroup: LayerGroupId = preset?.definition.groupId ?? 'heritage_park'
  const fallbackTag = preset?.definition.subLayerTag ?? 'Park Zone'

  if (override && override.whatItIs.trim().length > 0) {
    return {
      whatItIs: override.whatItIs.trim(),
      whyItMatters: override.whyItMatters.trim() || preset?.definition.whyItMatters || 'Supports marine spatial planning, heritage conservation, and safe visitor use inside Nelson’s Dockyard National Park.',
      rulesGuidance: override.rulesGuidance.trim() || preset?.definition.rulesGuidance || 'Follow posted park signage and Harbour Master guidance while inside this mapped area.',
      groupId: override.groupId || fallbackGroup,
      subLayerTag: fallbackTag,
      cobiStatus: override.cobiStatus || 'custom',
      cobiNotes: override.cobiNotes,
      reviewedBy: override.reviewedBy ?? null,
      reviewedAt: override.reviewedAt ?? null,
    }
  }

  if (preset) {
    // If the database already has a custom non-empty description (different from default), preserve it cleanly
    const dbDesc = (layer.description || '').trim()
    if (dbDesc.length > 25 && dbDesc.toLowerCase() !== 'zone boundary') {
      return {
        ...preset.definition,
        whatItIs: dbDesc,
      }
    }
    return { ...preset.definition }
  }

  const dbDesc = (layer.description || '').trim()
  const cleanName = layer.name.trim() || 'Mapped Park Zone'

  return {
    whatItIs:
      dbDesc.length > 12 && dbDesc.toLowerCase() !== 'zone boundary'
        ? dbDesc
        : `${cleanName} marks a managed spatial area inside Nelson’s Dockyard National Park mapped for conservation, visitor safety, and marine spatial planning.`,
    whyItMatters:
      'Clear spatial boundaries help residents, boaters, and park officers protect fragile coastal habitats and historic landmarks while keeping harbour traffic safe.',
    rulesGuidance:
      'Observe local park rules and Harbour Master instructions when operating inside this area. Contact NDNP or the COBI science team if this zone requires an updated formal definition.',
    groupId: fallbackGroup,
    subLayerTag: fallbackTag,
    cobiStatus: 'pending_cobi_review',
    cobiNotes: 'Pending formal plain-language definition review by the COBI team.',
  }
}

/**
 * Determines whether a layer belongs to one of the known duplicate alias clusters
 * or shares a normalized name with another uploaded layer.
 */
export function getDuplicateClusterMatch(layerName: string): {
  clusterKey: string
  canonicalTitle: string
  reason: string
  priorityScore: number
} | null {
  const lower = layerName.toLowerCase().replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim()

  for (const cluster of DUPLICATE_ALIAS_CLUSTERS) {
    const matched = cluster.matchTokens.some((tok) => {
      if (tok === 'channel') {
        // Match standalone "channel" or "harbour channel" without matching unrelated words
        return /\bchannel\b/.test(lower)
      }
      return lower.includes(tok)
    })
    if (matched) {
      const isPreferred = cluster.preferredTokens.some((pref) => lower.includes(pref))
      return {
        clusterKey: cluster.clusterKey,
        canonicalTitle: cluster.canonicalTitle,
        reason: cluster.reason,
        priorityScore: isPreferred ? 20 : 10,
      }
    }
  }
  return null
}

/**
 * Enriches raw `park_layers` with layman descriptions, hierarchical groups,
 * and automatic duplicate detection / suppression.
 */
export function enrichAndAnalyzeParkLayers(
  rawLayers: RawParkLayer[],
  governance: GisGovernanceConfig
): {
  allLayers: EnrichedParkLayer[]
  visibleCanonicalLayers: EnrichedParkLayer[]
  duplicateClusters: DuplicateClusterSummary[]
  hiddenDuplicatesCount: number
} {
  const hiddenSet = new Set(governance.hiddenDuplicateIds ?? [])
  const unhiddenSet = new Set(governance.unhiddenLayerIds ?? [])

  // Group candidate duplicates by alias cluster OR exact normalized name
  const bucketMap = new Map<
    string,
    {
      clusterKey: string
      canonicalTitle: string
      reason: string
      items: { layer: RawParkLayer; priorityScore: number }[]
    }
  >()

  for (const layer of rawLayers) {
    const aliasMatch = getDuplicateClusterMatch(layer.name)
    if (aliasMatch) {
      const existing = bucketMap.get(aliasMatch.clusterKey)
      if (existing) {
        existing.items.push({ layer, priorityScore: aliasMatch.priorityScore })
      } else {
        bucketMap.set(aliasMatch.clusterKey, {
          clusterKey: aliasMatch.clusterKey,
          canonicalTitle: aliasMatch.canonicalTitle,
          reason: aliasMatch.reason,
          items: [{ layer, priorityScore: aliasMatch.priorityScore }],
        })
      }
    } else {
      const norm = normalizeLayerName(layer.name)
      if (!norm) continue
      const key = `exact:${norm}`
      const existing = bucketMap.get(key)
      if (existing) {
        existing.items.push({ layer, priorityScore: 10 })
      } else {
        bucketMap.set(key, {
          clusterKey: key,
          canonicalTitle: layer.name,
          reason: `Multiple layers share the same normalized name (“${layer.name}”).`,
          items: [{ layer, priorityScore: 10 }],
        })
      }
    }
  }

  // Map duplicate metadata by layer id
  const dupMetaById = new Map<
    string,
    {
      clusterKey: string
      isDuplicate: boolean
      duplicateOfId: string | null
      duplicateOfName: string | null
      duplicateReason: string | null
    }
  >()

  for (const bucket of bucketMap.values()) {
    if (bucket.items.length < 2) continue

    const preferredId = governance.canonicalOverrides?.[bucket.clusterKey]
    const sorted = [...bucket.items].sort((a, b) => {
      if (preferredId && a.layer.id === preferredId) return -1
      if (preferredId && b.layer.id === preferredId) return 1
      if (b.priorityScore !== a.priorityScore) return b.priorityScore - a.priorityScore
      const aHidden = hiddenSet.has(a.layer.id) ? 1 : 0
      const bHidden = hiddenSet.has(b.layer.id) ? 1 : 0
      if (aHidden !== bHidden) return aHidden - bHidden
      const featDiff = (b.layer.feature_count ?? 0) - (a.layer.feature_count ?? 0)
      if (featDiff !== 0) return featDiff
      return a.layer.name.length - b.layer.name.length
    })

    const canonical = sorted[0].layer
    dupMetaById.set(canonical.id, {
      clusterKey: bucket.clusterKey,
      isDuplicate: false,
      duplicateOfId: null,
      duplicateOfName: null,
      duplicateReason: null,
    })

    for (let idx = 1; idx < sorted.length; idx++) {
      const dup = sorted[idx].layer
      dupMetaById.set(dup.id, {
        clusterKey: bucket.clusterKey,
        isDuplicate: true,
        duplicateOfId: canonical.id,
        duplicateOfName: canonical.name,
        duplicateReason: bucket.reason,
      })
    }
  }

  const allLayers: EnrichedParkLayer[] = rawLayers.map((layer) => {
    const override = governance.overridesByLayerId?.[layer.id] ?? null
    const definition = resolveLayerDefinition(layer, override)
    const dupInfo = dupMetaById.get(layer.id)
    const explicitlyHidden = hiddenSet.has(layer.id)
    const explicitlyUnhidden = unhiddenSet.has(layer.id)
    const isDuplicate = Boolean(dupInfo?.isDuplicate) || explicitlyHidden
    const isAutoSuppressed = explicitlyHidden || (Boolean(dupInfo?.isDuplicate) && !explicitlyUnhidden)

    return {
      ...layer,
      color: layer.color || '#00bcd4',
      opacity: typeof layer.opacity === 'number' && layer.opacity >= 0.05 ? layer.opacity : 0.45,
      definition,
      groupId: definition.groupId,
      duplicateClusterKey: dupInfo?.clusterKey ?? null,
      isDuplicate,
      isAutoSuppressed,
      duplicateOfId: dupInfo?.duplicateOfId ?? null,
      duplicateOfName: dupInfo?.duplicateOfName ?? null,
      duplicateReason: dupInfo?.duplicateReason ?? (explicitlyHidden ? 'Archived as duplicate layer by administrator.' : null),
    }
  })

  // Build cluster summaries for Admin Duplicate Merge Tool
  const enrichedById = new Map(allLayers.map((l) => [l.id, l]))
  const duplicateClusters: DuplicateClusterSummary[] = []

  for (const bucket of bucketMap.values()) {
    if (bucket.items.length < 2) continue
    const enrichedItems = bucket.items
      .map((i) => enrichedById.get(i.layer.id))
      .filter((x): x is EnrichedParkLayer => Boolean(x))
    const canonicalLayer = enrichedItems.find((l) => !l.duplicateOfId) ?? enrichedItems[0]
    const duplicateLayers = enrichedItems.filter((l) => l.id !== canonicalLayer.id)
    if (canonicalLayer && duplicateLayers.length > 0) {
      duplicateClusters.push({
        clusterKey: bucket.clusterKey,
        canonicalTitle: bucket.canonicalTitle,
        reason: bucket.reason,
        canonicalLayer,
        duplicateLayers,
      })
    }
  }

  const visibleCanonicalLayers = allLayers.filter((l) => !l.isAutoSuppressed)
  const hiddenDuplicatesCount = allLayers.length - visibleCanonicalLayers.length

  return {
    allLayers,
    visibleCanonicalLayers,
    duplicateClusters,
    hiddenDuplicatesCount,
  }
}

export function getCobiStatusLabel(status: CobiReviewStatus): { label: string; color: string } {
  switch (status) {
    case 'cobi_verified':
      return { label: 'Verified by COBI', color: '#10b981' }
    case 'custom':
      return { label: 'Park Manager Updated', color: '#0284c7' }
    case 'pending_cobi_review':
    default:
      return { label: 'Draft · Pending COBI Review', color: '#f59e0b' }
  }
}
