/**
 * Preloaded Nelson's Dockyard National Park (NDNP) UNESCO Heritage Sites.
 *
 * Used as an automatic fallback by the Heritage Condition Assessment form (FR-FORM-03)
 * whenever the `heritage_sites` Supabase table returns empty or fails to load,
 * matching the idempotent seed migration in `supabase/migrations/20260402_seed_ndnp_heritage_sites.sql`.
 */

export interface HeritageSiteOption {
  id: string
  site_code: string
  name: string
  site_type?: string
  lat?: number
  lng?: number
  is_fallback?: boolean
}

export const DEFAULT_NDNP_HERITAGE_SITES: HeritageSiteOption[] = [
  {
    id: '10000000-0000-4000-8000-000000000001',
    site_code: 'HS-01',
    name: "Nelson's Dockyard",
    site_type: 'naval_dockyard',
    lat: 17.0079,
    lng: -61.7647,
    is_fallback: true,
  },
  {
    id: '10000000-0000-4000-8000-000000000002',
    site_code: 'HS-02',
    name: 'Shirley Heights Lookout',
    site_type: 'military_fortification',
    lat: 17.0014,
    lng: -61.7519,
    is_fallback: true,
  },
  {
    id: '10000000-0000-4000-8000-000000000003',
    site_code: 'HS-03',
    name: 'Fort Berkeley',
    site_type: 'military_fortification',
    lat: 17.0034,
    lng: -61.7667,
    is_fallback: true,
  },
  {
    id: '10000000-0000-4000-8000-000000000004',
    site_code: 'HS-04',
    name: "Dow's Hill Interpretation Centre",
    site_type: 'heritage_centre',
    lat: 17.0094,
    lng: -61.7568,
    is_fallback: true,
  },
  {
    id: '10000000-0000-4000-8000-000000000005',
    site_code: 'HS-05',
    name: 'Blockhouse Ruins',
    site_type: 'military_ruins',
    lat: 17.0044,
    lng: -61.7475,
    is_fallback: true,
  },
  {
    id: '10000000-0000-4000-8000-000000000006',
    site_code: 'HS-06',
    name: 'Clarence House',
    site_type: 'historic_residence',
    lat: 17.0086,
    lng: -61.7592,
    is_fallback: true,
  },
  {
    id: '10000000-0000-4000-8000-000000000007',
    site_code: 'HS-07',
    name: "Admiral's House",
    site_type: 'historic_building',
    lat: 17.0081,
    lng: -61.7644,
    is_fallback: true,
  },
  {
    id: '10000000-0000-4000-8000-000000000008',
    site_code: 'HS-08',
    name: 'Copper and Lumber Store',
    site_type: 'historic_building',
    lat: 17.0074,
    lng: -61.7651,
    is_fallback: true,
  },
  {
    id: '10000000-0000-4000-8000-000000000009',
    site_code: 'HS-09',
    name: 'Fort Charlotte / Pillars of Hercules',
    site_type: 'coastal_fortification',
    lat: 17.0005,
    lng: -61.7591,
    is_fallback: true,
  },
  {
    id: '10000000-0000-4000-8000-000000000010',
    site_code: 'HS-10',
    name: 'Galleon Beach Historic Ruins',
    site_type: 'coastal_ruins',
    lat: 17.0037,
    lng: -61.7604,
    is_fallback: true,
  },
]
