/**
 * Allen Coral Atlas Benthic & Geomorphic Reference Overlay +
 * NOAA Coral Reef Watch 5km Bleaching Cross-Reference for NDNP (Antigua & Barbuda).
 */

export type AcaBenthicClass =
  | 'Coral/Algae'
  | 'Seagrass'
  | 'Sand'
  | 'Rock'
  | 'Rubble'
  | 'Microalgal Mats'

export interface AcaClassLegendItem {
  className: AcaBenthicClass
  color: string
  plainDescription: string
}

/**
 * Official Allen Coral Atlas benthic color palette.
 */
export const ACA_BENTHIC_LEGEND: AcaClassLegendItem[] = [
  {
    className: 'Coral/Algae',
    color: '#ff6161',
    plainDescription: 'Hard & soft corals mixed with benthic algae on shallow reef structures — primary bleaching sensitivity zone.',
  },
  {
    className: 'Seagrass',
    color: '#668438',
    plainDescription: 'Submerged coastal seagrass meadows mapped from satellite multispectral reflectance.',
  },
  {
    className: 'Rock',
    color: '#b19c3a',
    plainDescription: 'Exposed coastal limestone reef flats and volcanic rock shelves suitable for coral recruitment.',
  },
  {
    className: 'Rubble',
    color: '#e0d05e',
    plainDescription: 'Loose broken coral fragments often indicating historical storm surge, anchoring, or thermal stress impacts.',
  },
  {
    className: 'Sand',
    color: '#ffffbe',
    plainDescription: 'Unconsolidated carbonate sand channels and harbour floors safe for designated anchoring.',
  },
  {
    className: 'Microalgal Mats',
    color: '#9bcc4f',
    plainDescription: 'Sheltered sediment mats near inner bays and mangrove edges.',
  },
]

export const ACA_COLOR_BY_CLASS: Record<AcaBenthicClass, string> = {
  'Coral/Algae': '#ff6161',
  Seagrass: '#668438',
  Sand: '#ffffbe',
  Rock: '#b19c3a',
  Rubble: '#e0d05e',
  'Microalgal Mats': '#9bcc4f',
}

/**
 * Direct deep-link to Allen Coral Atlas centered on Nelson's Dockyard National Park, Antigua.
 */
export const ALLEN_CORAL_ATLAS_NDNP_URL =
  'https://allencoralatlas.org/atlas/#13.20/17.0058/-61.7641'

/**
 * Public NOAA Coral Reef Watch 5km Bleaching Alert Area WMS endpoint hosted by PacIOOS THREDDS.
 */
export const NOAA_CRW_WMS_URL =
  'https://pae-paha.pacioos.hawaii.edu/thredds/wms/dhw_5km'
export const NOAA_CRW_WMS_LAYER = 'CRW_BAA_max7d'
export const NOAA_CRW_ERDDAP_NDNP_URL =
  'https://pae-paha.pacioos.hawaii.edu/erddap/griddap/dhw_5km.json?CRW_SST[(last)][(17.0058)][(-61.7641)],CRW_DHW[(last)][(17.0058)][(-61.7641)],CRW_BAA_7D_MAX[(last)][(17.0058)][(-61.7641)]'
export const NOAA_CRW_ANTIGUA_URL =
  'https://coralreefwatch.noaa.gov/product/vs/gauges/antigua_barbuda.php'

export interface AcaZoneFeatureProperties {
  id: string
  zoneName: string
  benthicClass: AcaBenthicClass
  geomorphicZone: string
  depthRangeM: string
  areaHa: number
  bleachingSensitivity: 'High' | 'Moderate' | 'Low'
  notes: string
}

/**
 * NDNP-calibrated Allen Coral Atlas benthic & geomorphic reference zones
 * around English Harbour, Freeman's Bay, Pillars of Hercules, Galleon Beach,
 * Fort Berkeley, and Falmouth Outer Reef.
 */
export const ACA_NDNP_BENTHIC_GEOJSON = {
  type: 'FeatureCollection' as const,
  features: [
    {
      type: 'Feature' as const,
      properties: {
        id: 'aca-freemans-reef',
        zoneName: "Freeman's Bay Fringing Reef",
        benthicClass: 'Coral/Algae' as AcaBenthicClass,
        geomorphicZone: 'Outer Reef Flat & Shallow Reef Crest',
        depthRangeM: '2 – 9 m',
        areaHa: 7.4,
        bleachingSensitivity: 'High' as const,
        notes: 'High coral/algae density mapped in Allen Coral Atlas; overlaps NDNP station WQ-FB02.',
      },
      geometry: {
        type: 'Polygon' as const,
        coordinates: [[
          [-61.7662, 17.0022],
          [-61.7618, 17.0021],
          [-61.7615, 16.9997],
          [-61.7660, 16.9999],
          [-61.7662, 17.0022],
        ]],
      },
    },
    {
      type: 'Feature' as const,
      properties: {
        id: 'aca-pillars-reef',
        zoneName: 'Pillars of Hercules & Charlotte Point Reef',
        benthicClass: 'Coral/Algae' as AcaBenthicClass,
        geomorphicZone: 'Reef Slope & Sheltered Reef Crest',
        depthRangeM: '3 – 14 m',
        areaHa: 9.8,
        bleachingSensitivity: 'High' as const,
        notes: 'Flagship snorkelling coral ledge; cross-check local thermal bleaching surveys against satellite Coral/Algae extent.',
      },
      geometry: {
        type: 'Polygon' as const,
        coordinates: [[
          [-61.7612, 17.0018],
          [-61.7564, 17.0015],
          [-61.7560, 16.9985],
          [-61.7609, 16.9988],
          [-61.7612, 17.0018],
        ]],
      },
    },
    {
      type: 'Feature' as const,
      properties: {
        id: 'aca-falmouth-outer',
        zoneName: 'Falmouth Outer Reef & Bishop Shoal',
        benthicClass: 'Coral/Algae' as AcaBenthicClass,
        geomorphicZone: 'Bank / Barrier Reef Crest',
        depthRangeM: '2 – 11 m',
        areaHa: 14.2,
        bleachingSensitivity: 'High' as const,
        notes: 'Extensive barrier reef protecting Falmouth Harbour; high exposure to elevated SST anomalies.',
      },
      geometry: {
        type: 'Polygon' as const,
        coordinates: [[
          [-61.7815, 17.0110],
          [-61.7738, 17.0112],
          [-61.7732, 17.0074],
          [-61.7810, 17.0072],
          [-61.7815, 17.0110],
        ]],
      },
    },
    {
      type: 'Feature' as const,
      properties: {
        id: 'aca-galleon-seagrass',
        zoneName: 'Galleon Beach & English Harbour Seagrass Shelf',
        benthicClass: 'Seagrass' as AcaBenthicClass,
        geomorphicZone: 'Shallow Lagoon',
        depthRangeM: '1 – 5 m',
        areaHa: 11.6,
        bleachingSensitivity: 'Low' as const,
        notes: 'Mapped seagrass habitat adjoining Galleon Beach coral fringe.',
      },
      geometry: {
        type: 'Polygon' as const,
        coordinates: [[
          [-61.7636, 17.0046],
          [-61.7592, 17.0045],
          [-61.7591, 17.0022],
          [-61.7634, 17.0023],
          [-61.7636, 17.0046],
        ]],
      },
    },
    {
      type: 'Feature' as const,
      properties: {
        id: 'aca-fort-berkeley-rock',
        zoneName: 'Fort Berkeley Limestone Shelf & Rubble Apron',
        benthicClass: 'Rubble' as AcaBenthicClass,
        geomorphicZone: 'Inner Reef Flat',
        depthRangeM: '1 – 6 m',
        areaHa: 4.5,
        bleachingSensitivity: 'Moderate' as const,
        notes: 'Coral rubble and limestone pavement near English Harbour entrance; active urchin exclusion monitoring site.',
      },
      geometry: {
        type: 'Polygon' as const,
        coordinates: [[
          [-61.7704, 17.0038],
          [-61.7666, 17.0037],
          [-61.7664, 17.0012],
          [-61.7702, 17.0013],
          [-61.7704, 17.0038],
        ]],
      },
    },
    {
      type: 'Feature' as const,
      properties: {
        id: 'aca-harbour-sand',
        zoneName: 'English Harbour Central Sand Basin',
        benthicClass: 'Sand' as AcaBenthicClass,
        geomorphicZone: 'Deep Lagoon / Channel',
        depthRangeM: '5 – 12 m',
        areaHa: 16.5,
        bleachingSensitivity: 'Low' as const,
        notes: 'Carbonate sand channel suitable for navigation and designated anchoring away from reef edges.',
      },
      geometry: {
        type: 'Polygon' as const,
        coordinates: [[
          [-61.7668, 17.0076],
          [-61.7628, 17.0075],
          [-61.7626, 17.0047],
          [-61.7666, 17.0048],
          [-61.7668, 17.0076],
        ]],
      },
    },
  ],
}

export interface CoralStationComparison {
  stationId: string
  stationCode: string
  stationName: string
  lat: number | null
  lng: number | null
  ndnpLiveCoralPct: number
  ndnpBleachingPct: number
  bleachingColonies: number
  surveyedAt: string | null
  acaBenthicClass: AcaBenthicClass
  acaGeomorphicZone: string
  isAcaHeuristic: boolean
  acaDataSourceNote: string
  alignmentStatus: 'aligned' | 'watch_discrepancy' | 'bleaching_confirmed'
  alignmentNote: string
}

export interface CoralComparisonPayload {
  generatedAt: string
  ndnpSummary: {
    surveyedStations: number
    avgLiveCoralPct: number | null
    avgBleachingPct: number | null
    activeBleachingAlerts: number
    highestBleachingPct: number
    dataSource: 'live_db' | 'baseline_reference'
  }
  acaSummary: {
    mappedReefAreaHa: number
    coralAlgaePct: number
    seagrassPct: number
    rubbleRockPct: number
    sandPct: number
    atlasUrl: string
    isEstimated: boolean
    dataSourceNote: string
  }
  noaaThermal: {
    alertLevel: string
    statusColor: string
    dhwEstimate: string
    sstEstimateC: string
    isEstimated: boolean
    sourceType: 'live_noaa_erddap' | 'local_survey_estimate'
    observedAt: string | null
    dataSourceNote: string
    wmsUrl: string
    wmsLayer: string
    gaugeUrl: string
    feedNote: string
  }
  stationComparisons: CoralStationComparison[]
  activeAlerts: {
    id: string
    title: string
    severity: string
    triggeredAt: string
    status: string
  }[]
}

export function computeAcaBreakdown() {
  const totals: Record<AcaBenthicClass, number> = {
    'Coral/Algae': 0,
    Seagrass: 0,
    Sand: 0,
    Rock: 0,
    Rubble: 0,
    'Microalgal Mats': 0,
  }
  let totalArea = 0
  for (const f of ACA_NDNP_BENTHIC_GEOJSON.features) {
    const cls = f.properties.benthicClass
    const area = f.properties.areaHa
    totals[cls] += area
    totalArea += area
  }
  const pct = (val: number) => (totalArea > 0 ? Math.round((val / totalArea) * 1000) / 10 : 0)
  return {
    mappedReefAreaHa: Math.round(totalArea * 10) / 10,
    coralAlgaePct: pct(totals['Coral/Algae']),
    seagrassPct: pct(totals['Seagrass']),
    rubbleRockPct: pct(totals['Rubble'] + totals['Rock']),
    sandPct: pct(totals['Sand']),
    atlasUrl: ALLEN_CORAL_ATLAS_NDNP_URL,
    isEstimated: true,
    dataSourceNote:
      'Summary area breakdown derived from NDNP-calibrated Allen Coral Atlas reference polygons; cross-reference with the live Allen Coral Atlas map overlay.',
  }
}
