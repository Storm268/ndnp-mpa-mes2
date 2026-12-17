'use client'
import { useEffect, useState, useCallback, useRef, useMemo } from 'react'
import Link from 'next/link'
import {
  MapContainer,
  TileLayer,
  WMSTileLayer,
  Marker,
  Popup,
  Tooltip,
  GeoJSON,
  useMapEvents,
  useMap,
  ZoomControl,
} from 'react-leaflet'
import 'leaflet.markercluster'
import 'leaflet.markercluster/dist/MarkerCluster.css'
import 'leaflet.markercluster/dist/MarkerCluster.Default.css'
import L, { divIcon } from 'leaflet'
import {
  ChevronDown,
  ChevronRight,
  Info,
  Layers,
  Map as MapIcon,
  X,
  Crosshair,
  Thermometer,
  BarChart3,
  Plus,
  Download,
  Check,
  Loader2,
  Compass,
  SlidersHorizontal,
} from 'lucide-react'
import { createClient, MANAGER_ROLES, resolveEffectiveRole } from '@/lib/supabase/client'
import { useDevice } from '@/lib/device'
import { getIncidentTypeLabel } from '@/lib/incidents/categories'
import { isInAntiguaRegion } from '@/lib/visitor/geofence'
import {
  cacheParkMapOffline,
  isMapCachedOffline,
  OFFLINE_FALLBACK_TILE_DATA_URL,
} from '@/lib/map/offline-tiles'
import {
  getGisPointIcon,
  getMonitoringStationIcon,
  getHeritageSiteIcon,
  getWildlifeIcon,
  getIncidentBadgeIcon,
  getUserLocationIcon,
} from '@/lib/map-icons'
import {
  LAYER_GROUPS,
  LAYER_GROUP_MAP,
  RESTORATION_TYPES,
  RESTORATION_TYPE_MAP,
  RESTORATION_STATUS_LABELS,
  STARTER_RESTORATION_SITES,
  escapeHtml,
  getCobiStatusLabel,
  resolveLayerDefinition,
  type EnrichedParkLayer,
  type LayerGroupId,
  type RawParkLayer,
  type RestorationSite,
  type RestorationType,
} from '@/lib/map/gis-catalog'
import {
  ACA_BENTHIC_LEGEND,
  ACA_COLOR_BY_CLASS,
  ACA_NDNP_BENTHIC_GEOJSON,
  NOAA_CRW_WMS_LAYER,
  NOAA_CRW_WMS_URL,
  type AcaZoneFeatureProperties,
} from '@/lib/map/allen-coral-atlas'
import CoralComparisonDrawer from '@/components/map/CoralComparisonDrawer'

// Override default Leaflet icon settings to use original Leaflet default icons via CDN as fallback
delete (L.Icon.Default.prototype as unknown as { _getIconUrl?: unknown })._getIconUrl
L.Icon.Default.mergeOptions({
  iconRetinaUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-icon-2x.png',
  iconUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-icon.png',
  shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-shadow.png',
})

// ── Data types ────────────────────────────────────────────────
interface Station { id: string; station_code: string; name: string; lat: number; lng: number; station_type: string }
interface Heritage { id: string; site_code: string; name: string; lat: number; lng: number; current_condition: number; site_type: string }
interface ParkIncidentReport {
  id: string
  report_type: string
  species_type: string | null
  incident_type: string | null
  severity: number | null
  gps_lat: number
  gps_lng: number
  validation_status: string
  created_at: string
  behavior: string | null
}

const COND = ['', 'Critical', 'Poor', 'Fair', 'Good', 'Excellent']
const COND_COLOR = ['', '#ef4444', '#ea580c', '#f59e0b', '#22c55e', '#0d9488']

// ── Fallback datasets for Nelson's Dockyard National Park ──────
const FALLBACK_STATIONS: Station[] = [
  { id: 'fb-st-1', station_code: 'WQ-EH01', name: 'English Harbour Basin', lat: 17.0065, lng: -61.7645, station_type: 'marine' },
  { id: 'fb-st-2', station_code: 'WQ-FB02', name: "Freeman's Bay Coral Reef", lat: 17.0018, lng: -61.7630, station_type: 'reef' },
  { id: 'fb-st-3', station_code: 'WQ-SH03', name: 'Shirley Heights Atmospheric', lat: 17.0008, lng: -61.7519, station_type: 'terrestrial' },
  { id: 'fb-st-4', station_code: 'WQ-GB04', name: 'Galleon Beach Coastal Sensor', lat: 17.0028, lng: -61.7602, station_type: 'coastal' },
  { id: 'fb-st-5', station_code: 'WQ-CH05', name: 'Clarence House Mangrove Watch', lat: 17.0090, lng: -61.7615, station_type: 'mangrove' },
  { id: 'fb-st-6', station_code: 'WQ-FB06', name: 'Fort Berkeley Marine Outpost', lat: 17.0035, lng: -61.7672, station_type: 'marine' },
  { id: 'fb-st-7', station_code: 'WQ-FH07', name: 'Falmouth Outer Channel Buoy', lat: 17.0125, lng: -61.7760, station_type: 'marine' },
  { id: 'fb-st-8', station_code: 'WQ-MG08', name: 'Middle Ground Sensor Station', lat: 17.0042, lng: -61.7655, station_type: 'terrestrial' },
]

const FALLBACK_HERITAGE: Heritage[] = [
  { id: 'fb-hs-1', site_code: 'ND-01', name: "Nelson's Dockyard Historic Core", lat: 17.0076, lng: -61.7645, current_condition: 5, site_type: 'historic_dockyard' },
  { id: 'fb-hs-2', site_code: 'ND-02', name: 'Clarence House', lat: 17.0089, lng: -61.7612, current_condition: 4, site_type: 'governor_residence' },
  { id: 'fb-hs-3', site_code: 'ND-03', name: 'Fort Berkeley & Gun Battery', lat: 17.0033, lng: -61.7674, current_condition: 3, site_type: 'fortification' },
  { id: 'fb-hs-4', site_code: 'ND-04', name: 'Shirley Heights Lookout', lat: 17.0008, lng: -61.7519, current_condition: 4, site_type: 'military_outpost' },
  { id: 'fb-hs-5', site_code: 'ND-05', name: 'Blockhouse Military Ruins', lat: 17.0032, lng: -61.7485, current_condition: 3, site_type: 'military_ruins' },
  { id: 'fb-hs-6', site_code: 'ND-06', name: "Dow's Hill Interpretation Centre", lat: 17.0145, lng: -61.7580, current_condition: 5, site_type: 'interpretation_centre' },
  { id: 'fb-hs-7', site_code: 'ND-07', name: 'Naval Capstan House', lat: 17.0071, lng: -61.7642, current_condition: 4, site_type: 'naval_heritage' },
  { id: 'fb-hs-8', site_code: 'ND-08', name: 'Sail Loft & Copper Store', lat: 17.0074, lng: -61.7638, current_condition: 5, site_type: 'naval_store' },
  { id: 'fb-hs-9', site_code: 'ND-09', name: "Officers' Quarters & Mess", lat: 17.0069, lng: -61.7649, current_condition: 4, site_type: 'barracks' },
  { id: 'fb-hs-10', site_code: 'ND-10', name: 'Old Naval Hospital Site', lat: 17.0095, lng: -61.7592, current_condition: 2, site_type: 'hospital_ruins' },
]

const FALLBACK_WILDLIFE: ParkIncidentReport[] = [
  { id: 'fb-wl-1', report_type: 'wildlife_sighting', species_type: 'Hawksbill Sea Turtle', incident_type: null, severity: null, gps_lat: 17.0022, gps_lng: -61.7612, validation_status: 'approved', created_at: new Date(Date.now() - 3600000).toISOString(), behavior: 'Foraging on seagrass bed' },
  { id: 'fb-wl-2', report_type: 'wildlife_sighting', species_type: 'Green Sea Turtle', incident_type: null, severity: null, gps_lat: 17.0030, gps_lng: -61.7625, validation_status: 'approved', created_at: new Date(Date.now() - 7200000).toISOString(), behavior: 'Surfacing for air near Freeman Bay' },
  { id: 'fb-wl-3', report_type: 'wildlife_sighting', species_type: 'Spotted Eagle Ray', incident_type: null, severity: null, gps_lat: 17.0051, gps_lng: -61.7658, validation_status: 'approved', created_at: new Date(Date.now() - 14400000).toISOString(), behavior: 'Gliding along harbour basin entry' },
  { id: 'fb-wl-4', report_type: 'wildlife_sighting', species_type: 'Magnificent Frigatebird', incident_type: null, severity: null, gps_lat: 17.0018, gps_lng: -61.7530, validation_status: 'approved', created_at: new Date(Date.now() - 21600000).toISOString(), behavior: 'Thermals above Shirley Heights cliffs' },
  { id: 'fb-wl-5', report_type: 'wildlife_sighting', species_type: 'Brown Pelican', incident_type: null, severity: null, gps_lat: 17.0040, gps_lng: -61.7668, validation_status: 'approved', created_at: new Date(Date.now() - 28800000).toISOString(), behavior: 'Plunge diving for silversides' },
  { id: 'fb-wl-6', report_type: 'wildlife_sighting', species_type: 'Nurse Shark', incident_type: null, severity: null, gps_lat: 17.0012, gps_lng: -61.7635, validation_status: 'approved', created_at: new Date(Date.now() - 43200000).toISOString(), behavior: 'Resting on sand patch in reef' },
  { id: 'fb-wl-7', report_type: 'wildlife_sighting', species_type: 'Antillean Crested Hummingbird', incident_type: null, severity: null, gps_lat: 17.0080, gps_lng: -61.7610, validation_status: 'approved', created_at: new Date(Date.now() - 50400000).toISOString(), behavior: 'Feeding on hibiscus flowers' },
  { id: 'fb-wl-8', report_type: 'wildlife_sighting', species_type: 'Red-billed Tropicbird', incident_type: null, severity: null, gps_lat: 17.0005, gps_lng: -61.7490, validation_status: 'approved', created_at: new Date(Date.now() - 60000000).toISOString(), behavior: 'Courting flight along southern sea cliffs' },
  { id: 'fb-wl-9', report_type: 'wildlife_sighting', species_type: 'Bottlenose Dolphin', incident_type: null, severity: null, gps_lat: 17.0002, gps_lng: -61.7690, validation_status: 'approved', created_at: new Date(Date.now() - 72000000).toISOString(), behavior: 'Pod of 4 traveling west' },
  { id: 'fb-wl-10', report_type: 'wildlife_sighting', species_type: 'Elkhorn Coral Colony', incident_type: null, severity: null, gps_lat: 17.0018, gps_lng: -61.7620, validation_status: 'approved', created_at: new Date(Date.now() - 86400000).toISOString(), behavior: 'Healthy vibrant growth cluster' },
]

const FALLBACK_INCIDENTS: ParkIncidentReport[] = [
  { id: 'fb-in-1', report_type: 'environmental_incident', species_type: null, incident_type: 'marine_pollution', severity: 4, gps_lat: 17.0065, gps_lng: -61.7650, validation_status: 'approved', created_at: new Date(Date.now() - 10800000).toISOString(), behavior: null },
  { id: 'fb-in-2', report_type: 'environmental_incident', species_type: null, incident_type: 'coral_damage', severity: 4, gps_lat: 17.0020, gps_lng: -61.7622, validation_status: 'approved', created_at: new Date(Date.now() - 25000000).toISOString(), behavior: null },
  { id: 'fb-in-3', report_type: 'environmental_incident', species_type: null, incident_type: 'terrestrial_dumping', severity: 2, gps_lat: 17.0045, gps_lng: -61.7680, validation_status: 'approved', created_at: new Date(Date.now() - 36000000).toISOString(), behavior: null },
  { id: 'fb-in-4', report_type: 'environmental_incident', species_type: null, incident_type: 'vessel_violation', severity: 3, gps_lat: 17.0055, gps_lng: -61.7635, validation_status: 'approved', created_at: new Date(Date.now() - 48000000).toISOString(), behavior: null },
  { id: 'fb-in-5', report_type: 'environmental_incident', species_type: null, incident_type: 'trail_erosion', severity: 2, gps_lat: 17.0025, gps_lng: -61.7595, validation_status: 'approved', created_at: new Date(Date.now() - 70000000).toISOString(), behavior: null },
]

// ── Plain-Language HTML Popup Builders (XSS-Safe via escapeHtml) ─────────────

function buildGisLayerPopupHtml(
  layer: EnrichedParkLayer,
  featureProps?: Record<string, unknown> | null,
  featureTitle?: string | null
): string {
  const def = layer.definition
  const groupLabel = LAYER_GROUP_MAP[layer.groupId]?.shortLabel ?? 'Park Zone'
  const cobiMeta = getCobiStatusLabel(def.cobiStatus)
  const heading = featureTitle && featureTitle !== layer.name ? featureTitle : layer.name

  let attrRows = ''
  if (featureProps) {
    attrRows = Object.entries(featureProps)
      .filter(
        ([k, v]) =>
          v !== null &&
          v !== undefined &&
          String(v).trim() !== '' &&
          !['icon', 'begin', 'end', 'altitudeMo', 'tessellate', 'extrude', 'visibility', 'drawOrder'].includes(k)
      )
      .slice(0, 6)
      .map(
        ([k, v]) =>
          `<tr><td style="color:#94a3b8;padding:2px 8px 2px 0;font-size:11px;font-weight:600;text-transform:capitalize;white-space:nowrap">${escapeHtml(k.replace(/_/g, ' '))}</td><td style="color:#e2e8f0;font-size:11px;word-break:break-word">${escapeHtml(v)}</td></tr>`
      )
      .join('')
  }

  return `
    <div style="font-family:system-ui,-apple-system,sans-serif;min-width:230px;max-width:300px;padding:2px;line-height:1.45;">
      <div style="display:flex;align-items:center;gap:7px;margin-bottom:4px;">
        <span style="width:10px;height:10px;border-radius:3px;background:${escapeHtml(layer.color)};flex-shrink:0;display:inline-block;"></span>
        <span style="font-weight:800;font-size:13px;color:#f8fafc;">${escapeHtml(heading)}</span>
      </div>
      <div style="font-size:10px;color:#94a3b8;margin-bottom:8px;">
        ${escapeHtml(groupLabel)} · <span style="color:${escapeHtml(cobiMeta.color)};font-weight:600;">${escapeHtml(cobiMeta.label)}</span>
      </div>
      <div style="margin-bottom:7px;">
        <div style="font-size:10px;font-weight:700;text-transform:uppercase;letter-spacing:0.05em;color:#94a3b8;margin-bottom:2px;">What this zone is</div>
        <div style="font-size:11.5px;color:#e2e8f0;">${escapeHtml(def.whatItIs)}</div>
      </div>
      <div style="margin-bottom:7px;">
        <div style="font-size:10px;font-weight:700;text-transform:uppercase;letter-spacing:0.05em;color:#94a3b8;margin-bottom:2px;">Why it matters</div>
        <div style="font-size:11.5px;color:#cbd5e1;">${escapeHtml(def.whyItMatters)}</div>
      </div>
      <div style="padding:6px 8px;border-radius:6px;background:rgba(13,148,136,0.14);border:1px solid rgba(13,148,136,0.3);margin-bottom:${attrRows ? '8px' : '2px'};">
        <div style="font-size:10px;font-weight:700;text-transform:uppercase;letter-spacing:0.05em;color:#2dd4bf;margin-bottom:2px;">Guidance for Visitors &amp; Boaters</div>
        <div style="font-size:11px;color:#e2e8f0;">${escapeHtml(def.rulesGuidance)}</div>
      </div>
      ${attrRows ? `<div style="border-top:1px solid #334155;padding-top:6px;margin-top:4px;"><table style="border-collapse:collapse;width:100%">${attrRows}</table></div>` : ''}
    </div>
  `
}

function buildRestorationPopupHtml(site: RestorationSite): string {
  const typeMeta = RESTORATION_TYPE_MAP[site.restorationType]
  const statusMeta = RESTORATION_STATUS_LABELS[site.status]
  return `
    <div style="font-family:system-ui,-apple-system,sans-serif;min-width:235px;max-width:300px;padding:2px;line-height:1.45;">
      <div style="display:flex;align-items:center;gap:7px;margin-bottom:4px;">
        <span style="width:10px;height:10px;border-radius:3px;background:${escapeHtml(typeMeta.color)};flex-shrink:0;display:inline-block;"></span>
        <span style="font-weight:800;font-size:13px;color:#f8fafc;">${escapeHtml(site.name)}</span>
      </div>
      <div style="font-size:10.5px;color:#94a3b8;margin-bottom:8px;">
        ${escapeHtml(typeMeta.label)} · <span style="color:${escapeHtml(statusMeta.color)};font-weight:700;">${escapeHtml(statusMeta.label)}</span> · ${escapeHtml(site.areaHa)} ha
      </div>
      <div style="margin-bottom:6px;">
        <div style="font-size:10px;font-weight:700;text-transform:uppercase;letter-spacing:0.05em;color:#94a3b8;margin-bottom:2px;">About this Restoration Site</div>
        <div style="font-size:11.5px;color:#e2e8f0;">${escapeHtml(site.whatItIs)}</div>
      </div>
      <div style="margin-bottom:6px;">
        <div style="font-size:10px;font-weight:700;text-transform:uppercase;letter-spacing:0.05em;color:#94a3b8;margin-bottom:2px;">Why it matters</div>
        <div style="font-size:11.5px;color:#cbd5e1;">${escapeHtml(site.whyItMatters)}</div>
      </div>
      <div style="padding:6px 8px;border-radius:6px;background:rgba(16,185,129,0.12);border:1px solid rgba(16,185,129,0.3);margin-bottom:7px;">
        <div style="font-size:10px;font-weight:700;text-transform:uppercase;letter-spacing:0.05em;color:#34d399;margin-bottom:2px;">How You Can Help</div>
        <div style="font-size:11px;color:#e2e8f0;">${escapeHtml(site.rulesGuidance)}</div>
      </div>
      <div style="font-size:10px;color:#94a3b8;border-top:1px solid #334155;padding-top:5px;">
        Target: <strong style="color:#cbd5e1;">${escapeHtml(site.targetSpecies)}</strong><br/>
        Lead: ${escapeHtml(site.leadPartner)} · Est. ${escapeHtml(site.startedYear)}
      </div>
    </div>
  `
}

function buildAcaPopupHtml(props: AcaZoneFeatureProperties): string {
  const color = ACA_COLOR_BY_CLASS[props.benthicClass] || '#ff6161'
  return `
    <div style="font-family:system-ui,-apple-system,sans-serif;min-width:225px;max-width:290px;padding:2px;line-height:1.45;">
      <div style="display:flex;align-items:center;gap:7px;margin-bottom:4px;">
        <span style="width:10px;height:10px;border-radius:3px;background:${escapeHtml(color)};flex-shrink:0;display:inline-block;"></span>
        <span style="font-weight:800;font-size:13px;color:#f8fafc;">${escapeHtml(props.zoneName)}</span>
      </div>
      <div style="font-size:10.5px;color:#94a3b8;margin-bottom:8px;">
        Allen Coral Atlas · <strong style="color:${escapeHtml(color)};">${escapeHtml(props.benthicClass)}</strong> · ${escapeHtml(props.areaHa)} ha
      </div>
      <table style="border-collapse:collapse;width:100%;margin-bottom:6px;">
        <tr><td style="color:#94a3b8;font-size:11px;padding:2px 8px 2px 0;font-weight:600;">Geomorphic Zone</td><td style="color:#e2e8f0;font-size:11px;">${escapeHtml(props.geomorphicZone)}</td></tr>
        <tr><td style="color:#94a3b8;font-size:11px;padding:2px 8px 2px 0;font-weight:600;">Typical Depth</td><td style="color:#e2e8f0;font-size:11px;">${escapeHtml(props.depthRangeM)}</td></tr>
        <tr><td style="color:#94a3b8;font-size:11px;padding:2px 8px 2px 0;font-weight:600;">Bleaching Risk</td><td style="color:#f8fafc;font-size:11px;font-weight:700;">${escapeHtml(props.bleachingSensitivity)}</td></tr>
      </table>
      <div style="font-size:11px;color:#cbd5e1;border-top:1px solid #334155;padding-top:5px;">
        ${escapeHtml(props.notes)}
      </div>
    </div>
  `
}

// ── GIS GeoJSON separation helper (Points vs Polygons/Lines) ──
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function extractGisFeatures(geojson: any) {
  if (!geojson) return { pointFeatures: [], nonPointGeojson: null }
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let rawFeatures: any[] = []
  if (geojson.type === 'FeatureCollection' && Array.isArray(geojson.features)) {
    rawFeatures = geojson.features
  } else if (geojson.type === 'Feature') {
    rawFeatures = [geojson]
  } else if (geojson.type === 'GeometryCollection' && Array.isArray(geojson.geometries)) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    rawFeatures = geojson.geometries.map((geometry: any) => ({
      type: 'Feature',
      properties: {},
      geometry,
    }))
  } else if (geojson.type && geojson.coordinates) {
    rawFeatures = [{ type: 'Feature', properties: {}, geometry: geojson }]
  } else if (Array.isArray(geojson)) {
    rawFeatures = geojson
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const pointFeatures: any[] = []
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const nonPointFeatures: any[] = []

  for (const f of rawFeatures) {
    if (!f || !f.geometry) continue
    const t = f.geometry.type
    if (t === 'Point' || t === 'MultiPoint') {
      pointFeatures.push(f)
    } else if (t === 'GeometryCollection' && Array.isArray(f.geometry.geometries)) {
      for (const g of f.geometry.geometries) {
        if (!g) continue
        if (g.type === 'Point' || g.type === 'MultiPoint') {
          pointFeatures.push({ ...f, geometry: g })
        } else {
          nonPointFeatures.push({ ...f, geometry: g })
        }
      }
    } else {
      nonPointFeatures.push(f)
    }
  }

  const nonPointGeojson =
    nonPointFeatures.length > 0
      ? {
          type: 'FeatureCollection' as const,
          features: nonPointFeatures,
        }
      : null

  return { pointFeatures, nonPointGeojson }
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function getFeaturePointCoords(feature: any): [number, number] | null {
  if (!feature || !feature.geometry) return null
  const { type, coordinates } = feature.geometry
  if (type === 'Point' && Array.isArray(coordinates) && coordinates.length >= 2) {
    const lng = Number(coordinates[0])
    const lat = Number(coordinates[1])
    if (!isNaN(lat) && !isNaN(lng)) return [lat, lng]
  }
  if (type === 'MultiPoint' && Array.isArray(coordinates) && Array.isArray(coordinates[0])) {
    const lng = Number(coordinates[0][0])
    const lat = Number(coordinates[0][1])
    if (!isNaN(lat) && !isNaN(lng)) return [lat, lng]
  }
  return null
}

// ── Custom cluster icon generator for leaflet.markercluster ───
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function createClusterIcon(cluster: any) {
  const count = cluster.getChildCount()
  let size = 36
  let bg = '#0d9488'
  let ring = 'rgba(13, 148, 136, 0.45)'
  let border = '#2dd4bf'

  if (count >= 50) {
    size = 46
    bg = '#dc2626'
    ring = 'rgba(220, 38, 38, 0.45)'
    border = '#f87171'
  } else if (count >= 20) {
    size = 42
    bg = '#ea580c'
    ring = 'rgba(234, 88, 12, 0.45)'
    border = '#fb923c'
  } else if (count >= 10) {
    size = 38
    bg = '#d97706'
    ring = 'rgba(217, 119, 6, 0.45)'
    border = '#fbbf24'
  }

  return divIcon({
    html: `
      <div style="
        width: ${size}px;
        height: ${size}px;
        border-radius: 50%;
        background: ${bg};
        border: 2px solid #ffffff;
        box-shadow: 0 0 0 3px ${border}, 0 4px 12px ${ring}, 0 2px 6px rgba(0,0,0,0.6);
        display: flex;
        align-items: center;
        justify-content: center;
        color: #ffffff;
        font-family: system-ui, -apple-system, sans-serif;
        font-weight: 800;
        font-size: ${size >= 42 ? 14 : 12}px;
        line-height: 1;
        cursor: pointer;
        user-select: none;
      ">
        <span>${count}</span>
      </div>
    `,
    className: 'custom-map-icon cluster-icon-container',
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
  })
}

// ── Native Leaflet Marker Cluster Component ───────────────────
interface NativeClusterLayerProps {
  clusteringEnabled: boolean
  stations: Station[]
  heritage: Heritage[]
  wildlife: ParkIncidentReport[]
  incidents: ParkIncidentReport[]
  parkLayers: EnrichedParkLayer[]
  show: { stations: boolean; heritage: boolean; wildlife: boolean; incidents: boolean }
}

function NativeClusterLayer({
  clusteringEnabled,
  stations,
  heritage,
  wildlife,
  incidents,
  parkLayers,
  show,
}: NativeClusterLayerProps) {
  const map = useMap()

  useEffect(() => {
    if (!map) return

    const leafletWithCluster = L as unknown as {
      markerClusterGroup?: (options: Record<string, unknown>) => L.FeatureGroup
    }
    const mcg: L.FeatureGroup =
      clusteringEnabled && typeof leafletWithCluster.markerClusterGroup === 'function'
        ? leafletWithCluster.markerClusterGroup({
            chunkedLoading: true,
            iconCreateFunction: createClusterIcon,
            maxClusterRadius: 65,
            spiderfyOnMaxZoom: true,
            showCoverageOnHover: false,
            zoomToBoundsOnClick: true,
            animate: true,
          })
        : L.featureGroup()

    // 1. Monitoring Stations
    if (show.stations) {
      stations.forEach((s) => {
        if (typeof s.lat !== 'number' || typeof s.lng !== 'number') return
        const m = L.marker([s.lat, s.lng], {
          icon: getMonitoringStationIcon(s.station_type),
          title: `${s.name} (${s.station_code})`,
        })
        m.bindTooltip(
          `<span style="font-weight:600">${escapeHtml(s.name)}</span> · <span style="text-transform:capitalize">${escapeHtml(s.station_type.replace('_', ' '))}</span>`,
          { direction: 'top', offset: [0, -42], opacity: 0.95 }
        )
        m.bindPopup(`
          <div style="font-family:system-ui;min-width:170px;">
            <div style="font-weight:700;font-size:13px;color:#0d9488;margin-bottom:3px;">${escapeHtml(s.station_code)}</div>
            <div style="font-weight:600;font-size:12px;margin-bottom:5px;">${escapeHtml(s.name)}</div>
            <div style="font-size:11px;color:#64748b;text-transform:capitalize;">${escapeHtml(s.station_type.replace('_', ' '))} Monitoring Station</div>
            <div style="font-size:10px;color:#94a3b8;margin-top:4px;">${s.lat.toFixed(4)}°N, ${Math.abs(s.lng).toFixed(4)}°W</div>
          </div>
        `)
        mcg.addLayer(m)
      })
    }

    // 2. Heritage Sites
    if (show.heritage) {
      heritage.forEach((h) => {
        if (typeof h.lat !== 'number' || typeof h.lng !== 'number') return
        const condIdx = Math.max(1, Math.min(5, h.current_condition || 3))
        const m = L.marker([h.lat, h.lng], {
          icon: getHeritageSiteIcon(condIdx),
          title: `${h.name} (${h.site_code})`,
        })
        m.bindTooltip(
          `<span style="font-weight:600">${escapeHtml(h.name)}</span> · <span>Condition ${condIdx}/5</span>`,
          { direction: 'top', offset: [0, -42], opacity: 0.95 }
        )
        m.bindPopup(`
          <div style="font-family:system-ui;min-width:170px;">
            <div style="font-weight:700;font-size:13px;color:${COND_COLOR[condIdx]};margin-bottom:3px;">${escapeHtml(h.site_code)}</div>
            <div style="font-weight:600;font-size:12px;margin-bottom:5px;">${escapeHtml(h.name)}</div>
            <div style="font-size:11px;">Condition: <b style="color:${COND_COLOR[condIdx]}">${condIdx}/5 — ${COND[condIdx]}</b></div>
            ${h.site_type ? `<div style="font-size:11px;color:#64748b;margin-top:3px;text-transform:capitalize;">${escapeHtml(h.site_type.replace(/_/g, ' '))}</div>` : ''}
            <div style="font-size:10px;color:#94a3b8;margin-top:4px;">${h.lat.toFixed(4)}°N, ${Math.abs(h.lng).toFixed(4)}°W</div>
          </div>
        `)
        mcg.addLayer(m)
      })
    }

    // 3. Wildlife Sightings
    if (show.wildlife) {
      wildlife.forEach((w) => {
        if (typeof w.gps_lat !== 'number' || typeof w.gps_lng !== 'number') return
        const m = L.marker([w.gps_lat, w.gps_lng], {
          icon: getWildlifeIcon(w.species_type),
          title: w.species_type ?? 'Wildlife Sighting',
        })
        m.bindTooltip(
          `<span style="font-weight:600">${escapeHtml(w.species_type ?? 'Wildlife Sighting')}</span>`,
          { direction: 'top', offset: [0, -40], opacity: 0.95 }
        )
        const dateStr = new Date(w.created_at).toLocaleDateString('en-GB', {
          day: 'numeric',
          month: 'short',
          hour: '2-digit',
          minute: '2-digit',
        })
        const statusColor =
          w.validation_status === 'approved' ? '#16a34a' : w.validation_status === 'rejected' ? '#dc2626' : '#d97706'
        m.bindPopup(`
          <div style="font-family:system-ui;min-width:170px;">
            <div style="font-weight:700;font-size:13px;color:#16a34a;margin-bottom:3px;">Wildlife Sighting</div>
            <div style="font-weight:600;font-size:12px;margin-bottom:3px;">${escapeHtml(w.species_type ?? 'Unknown species')}</div>
            ${w.behavior ? `<div style="font-size:11px;color:#64748b;">Behaviour: ${escapeHtml(w.behavior)}</div>` : ''}
            <div style="font-size:11px;margin-top:3px;">Status: <span style="color:${statusColor};font-weight:600;text-transform:capitalize;">${escapeHtml(w.validation_status)}</span></div>
            <div style="font-size:10px;color:#94a3b8;margin-top:4px;">${escapeHtml(dateStr)}</div>
          </div>
        `)
        mcg.addLayer(m)
      })
    }

    // 4. Park Incidents
    if (show.incidents) {
      incidents.forEach((i) => {
        if (typeof i.gps_lat !== 'number' || typeof i.gps_lng !== 'number') return
        const incidentLabel = getIncidentTypeLabel(i.incident_type)
        const m = L.marker([i.gps_lat, i.gps_lng], {
          icon: getIncidentBadgeIcon(i.incident_type, i.severity),
          title: incidentLabel,
        })
        m.bindTooltip(
          `<span style="font-weight:600">${escapeHtml(incidentLabel)}</span> · <span>Severity ${i.severity ?? '?'}/5</span>`,
          { direction: 'top', offset: [0, -42], opacity: 0.95 }
        )
        const dateStr = new Date(i.created_at).toLocaleDateString('en-GB', {
          day: 'numeric',
          month: 'short',
          hour: '2-digit',
          minute: '2-digit',
        })
        const statusColor = i.validation_status === 'approved' ? '#16a34a' : '#d97706'
        const headerColor = i.severity && i.severity >= 4 ? '#dc2626' : '#f59e0b'
        m.bindPopup(`
          <div style="font-family:system-ui;min-width:170px;">
            <div style="font-weight:700;font-size:13px;color:${headerColor};margin-bottom:3px;">Park Incident</div>
            <div style="font-weight:600;font-size:12px;margin-bottom:3px;">${escapeHtml(incidentLabel)}</div>
            <div style="font-size:11px;">Severity: <b style="color:${COND_COLOR[i.severity ?? 1] ?? '#f59e0b'}">${escapeHtml(i.severity ?? '?')}/5</b></div>
            <div style="font-size:11px;margin-top:2px;">Status: <span style="color:${statusColor};font-weight:600;text-transform:capitalize;">${escapeHtml(i.validation_status)}</span></div>
            <div style="font-size:10px;color:#94a3b8;margin-top:4px;">${escapeHtml(dateStr)}</div>
          </div>
        `)
        mcg.addLayer(m)
      })
    }

    // 5. GIS Shapefile Point Features (canonical visible parkLayers)
    parkLayers
      .filter((l) => l.is_visible && l.geojson)
      .forEach((layer) => {
        const { pointFeatures } = extractGisFeatures(layer.geojson)
        pointFeatures.forEach((feat) => {
          const coords = getFeaturePointCoords(feat)
          if (!coords) return
          const [lat, lng] = coords
          const props = (feat?.properties ?? undefined) as Record<string, unknown> | undefined
          const icon = getGisPointIcon(layer.name, props, layer.color)
          const title = String(props?.Name || props?.NAME || props?.title || props?.label || layer.name)

          const m = L.marker([lat, lng], { icon, title })
          m.bindTooltip(escapeHtml(title), { direction: 'top', offset: [0, -32], opacity: 0.95 })
          m.bindPopup(buildGisLayerPopupHtml(layer, props, title))
          mcg.addLayer(m)
        })
      })

    map.addLayer(mcg)

    return () => {
      map.removeLayer(mcg)
      if (typeof mcg.clearLayers === 'function') {
        mcg.clearLayers()
      }
    }
  }, [map, clusteringEnabled, stations, heritage, wildlife, incidents, parkLayers, show])

  return null
}

// ── Coordinate display child component ───────────────────────
function CoordTracker({ onCoords }: { onCoords: (lat: number, lng: number) => void }) {
  useMapEvents({ mousemove: (e) => onCoords(e.latlng.lat, e.latlng.lng) })
  return null
}

// ── English Harbour, Antigua — 17.0058°N, 61.7641°W ──────────
const PARK_CENTER: [number, number] = [17.0058, -61.7641]
const PARK_ZOOM = 13

export interface MapViewProps {
  isCitizenView?: boolean
  initialSidebarOpen?: boolean
  compactPreview?: boolean
  height?: string
  currentUserId?: string
  onReportClick?: () => void
}

function MapFlyController({ target }: { target: [number, number] | null }) {
  const map = useMap()
  useEffect(() => {
    if (target) {
      map.flyTo(target, 15, { duration: 1.1 })
    }
  }, [map, target])
  return null
}

// ── Main MapView component ────────────────────────────────────
export default function MapView(props: MapViewProps = {}) {
  const {
    isCitizenView = false,
    initialSidebarOpen,
    compactPreview = false,
    height,
  } = props

  const { isPhone, isTablet, orientation, mounted } = useDevice()
  const useOverlaySidebar = isPhone || (isTablet && orientation === 'portrait')

  const [stations, setStations] = useState<Station[]>([])
  const [heritage, setHeritage] = useState<Heritage[]>([])
  const [wildlife, setWildlife] = useState<ParkIncidentReport[]>([])
  const [incidents, setIncidents] = useState<ParkIncidentReport[]>([])
  const [loading, setLoading] = useState(true)
  const [coords, setCoords] = useState<[number, number] | null>(null)
  const [newAlert, setNewAlert] = useState<string | null>(null)

  // Unified map layer toggles — identical across all portals; Patrol Routes removed
  const [show, setShow] = useState({
    stations: true,
    heritage: true,
    wildlife: true,
    incidents: true,
  })
  const [clusteringEnabled, setClusteringEnabled] = useState(true)
  const toggle = (k: keyof typeof show) => setShow((p) => ({ ...p, [k]: !p[k] }))

  // Restoration Sites (4 individual sub-layers)
  const [restorationSites, setRestorationSites] = useState<RestorationSite[]>(STARTER_RESTORATION_SITES)
  const [restorationVisible, setRestorationVisible] = useState<Record<RestorationType, boolean>>({
    seagrass: true,
    mangrove: true,
    natural_vegetation: true,
    urchin_barren_exclusion: true,
  })

  // Allen Coral Atlas & NOAA 5km Bleaching Cross-Reference
  const [showAcaOverlay, setShowAcaOverlay] = useState(false)
  const [showNoaaBleaching, setShowNoaaBleaching] = useState(false)
  const [customAcaTileUrl, setCustomAcaTileUrl] = useState<string | null>(null)
  const [coralDrawerOpen, setCoralDrawerOpen] = useState(false)

  // Collapsible parent groups & inline plain-language info dropdowns
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({
    habitats: true,
    restoration: true,
    marine_use: true,
    heritage_park: false,
    coral_reference: true,
  })
  const [openInfoKey, setOpenInfoKey] = useState<string | null>(null)

  const toggleGroupExpand = (key: string) =>
    setExpandedGroups((prev) => ({ ...prev, [key]: !prev[key] }))

  const toggleInfoDropdown = (key: string) =>
    setOpenInfoKey((prev) => (prev === key ? null : key))

  // UI state for adaptive sidebar
  const userToggledSidebarRef = useRef(false)
  const [isSidebarOpen, setIsSidebarOpen] = useState(
    initialSidebarOpen !== undefined ? initialSidebarOpen : !compactPreview
  )

  useEffect(() => {
    if (!mounted || initialSidebarOpen !== undefined || userToggledSidebarRef.current) return
    setIsSidebarOpen(!compactPreview && !useOverlaySidebar)
  }, [mounted, compactPreview, useOverlaySidebar, initialSidebarOpen])

  const [userLocation, setUserLocation] = useState<[number, number] | null>(null)
  const [locating, setLocating] = useState(false)
  const [offlineMapReady, setOfflineMapReady] = useState(false)
  const [offlineCaching, setOfflineCaching] = useState(false)
  const [offlineStatusMsg, setOfflineStatusMsg] = useState<string | null>(null)

  useEffect(() => {
    isMapCachedOffline().then(setOfflineMapReady)
  }, [])

  const handleCacheMap = async () => {
    setOfflineCaching(true)
    setOfflineStatusMsg('Caching park satellite tiles...')
    const res = await cacheParkMapOffline((p) => {
      setOfflineStatusMsg(`Caching tiles: ${p.loaded}/${p.total} (${p.percent}%)`)
    })
    setOfflineCaching(false)
    if (res.success) {
      setOfflineMapReady(true)
      setOfflineStatusMsg(`Cached ${res.totalCached} tiles offline`)
    } else {
      setOfflineStatusMsg('Offline fallback basemap active')
    }
    setTimeout(() => setOfflineStatusMsg(null), 4000)
  }

  const [flyTarget, setFlyTarget] = useState<[number, number] | null>(null)

  // ── GIS (shapefile) layers ───────────────────────────────────
  const [parkLayers, setParkLayers] = useState<EnrichedParkLayer[]>([])
  const [hiddenDuplicatesCount, setHiddenDuplicatesCount] = useState(0)
  const [userRole, setUserRole] = useState<string | null>(null)
  const [uploading, setUploading] = useState(false)
  const [uploadStatus, setUploadStatus] = useState('')
  const [layerError, setLayerError] = useState('')
  const layersInitializedRef = useRef(false)
  const fileInputRef = useRef<HTMLInputElement>(null)

  // Check role
  useEffect(() => {
    async function checkRole() {
      const sb = createClient()
      const {
        data: { user },
      } = await sb.auth.getUser()
      if (user) {
        const { data: p } = await sb.from('profiles').select('role').eq('id', user.id).single()
        setUserRole(p?.role ? resolveEffectiveRole(p.role, user.app_metadata) : null)
      }
    }
    checkRole()
  }, [])

  const isAdmin = userRole === 'system_admin'
  const isManagerOrScientist = MANAGER_ROLES.includes(userRole as never) || userRole === 'scientist'

  // Fetch canonical GIS layers + curated layman definitions + restoration sites
  const fetchLayers = useCallback(async () => {
    try {
      const res = await fetch('/api/map/layers', { credentials: 'include' })
      if (res.ok) {
        const payload = (await res.json()) as {
          layers?: EnrichedParkLayer[]
          hiddenDuplicatesCount?: number
          restorationSites?: RestorationSite[]
          customAcaTileUrl?: string | null
        }
        const normalized = (payload.layers ?? []).map((layer) => ({
          ...layer,
          color: layer.color || '#00bcd4',
          opacity: typeof layer.opacity === 'number' && layer.opacity > 0.05 ? layer.opacity : 0.45,
          is_visible: layersInitializedRef.current ? layer.is_visible : layer.is_visible !== false,
        }))
        layersInitializedRef.current = true
        setParkLayers(normalized)
        setHiddenDuplicatesCount(payload.hiddenDuplicatesCount ?? 0)
        if (Array.isArray(payload.restorationSites) && payload.restorationSites.length > 0) {
          setRestorationSites(payload.restorationSites)
        }
        setCustomAcaTileUrl(payload.customAcaTileUrl ?? null)
        return
      }
    } catch {
      // Fall back to direct client read below
    }

    const sb = createClient()
    const { data } = await sb.from('park_layers').select('*').order('created_at', { ascending: false })
    const raw = (data ?? []) as RawParkLayer[]
    const fallbackEnriched: EnrichedParkLayer[] = raw.map((layer) => {
      const definition = resolveLayerDefinition(layer)
      return {
        ...layer,
        color: layer.color || '#00bcd4',
        opacity: typeof layer.opacity === 'number' && layer.opacity > 0.05 ? layer.opacity : 0.45,
        is_visible: layersInitializedRef.current ? layer.is_visible : layer.is_visible !== false,
        definition,
        groupId: definition.groupId,
        duplicateClusterKey: null,
        isDuplicate: false,
        isAutoSuppressed: false,
        duplicateOfId: null,
        duplicateOfName: null,
        duplicateReason: null,
      }
    })
    layersInitializedRef.current = true
    setParkLayers(fallbackEnriched)
  }, [])

  useEffect(() => {
    fetchLayers()
  }, [fetchLayers])

  // Handle shapefile ZIP upload (Admin only)
  async function handleUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    setUploading(true)
    setLayerError('')
    setUploadStatus('Parsing shapefile…')

    try {
      if (!file.name.toLowerCase().endsWith('.zip')) {
        throw new Error('Upload a ZIP file containing .shp, .dbf, and .shx files.')
      }

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const shpjs = (await import('shpjs')).default as any
      const buf = await file.arrayBuffer()
      const raw = await shpjs(buf)

      const collection = Array.isArray(raw) ? raw[0] : raw
      const featureCount: number = collection?.features?.length ?? 0

      if (!collection || !collection.type) throw new Error('Could not parse GeoJSON from shapefile.')

      setUploadStatus('Saving layer…')
      const sb = createClient()
      const {
        data: { user },
      } = await sb.auth.getUser()
      const layerName = file.name.replace(/\.zip$/i, '').replace(/[_-]/g, ' ')

      const { error } = await sb.from('park_layers').insert({
        name: layerName,
        geojson: collection,
        color: '#00bcd4',
        opacity: 0.45,
        is_visible: true,
        created_by: user?.id,
        file_name: file.name,
        feature_count: featureCount,
      })

      if (error) throw new Error(error.message)

      setUploadStatus(`Added “${layerName}” (${featureCount} features)`)
      await fetchLayers()
      setTimeout(() => setUploadStatus(''), 4000)
    } catch (err) {
      setLayerError(err instanceof Error ? err.message : 'Upload failed.')
      setUploadStatus('')
    } finally {
      setUploading(false)
      if (fileInputRef.current) fileInputRef.current.value = ''
    }
  }

  // Client-side visibility toggles (admin persists globally, citizens/staff toggle their live view cleanly)
  async function toggleLayerVisible(id: string, current: boolean) {
    setParkLayers((p) => p.map((l) => (l.id === id ? { ...l, is_visible: !current } : l)))
    if (isAdmin) {
      const sb = createClient()
      await sb.from('park_layers').update({ is_visible: !current }).eq('id', id)
    }
  }

  function toggleGroupLayers(groupId: LayerGroupId, enable: boolean) {
    setParkLayers((p) => p.map((l) => (l.groupId === groupId ? { ...l, is_visible: enable } : l)))
  }

  function updateLayerOpacityLocal(id: string, opacity: number) {
    setParkLayers((p) => p.map((l) => (l.id === id ? { ...l, opacity } : l)))
  }

  // Group canonical GIS layers into collapsible parent categories
  const layersByGroup = useMemo(() => {
    const map: Record<LayerGroupId, EnrichedParkLayer[]> = {
      habitats: [],
      restoration: [],
      marine_use: [],
      heritage_park: [],
    }
    for (const l of parkLayers) {
      const g = map[l.groupId] ? l.groupId : 'heritage_park'
      map[g].push(l)
    }
    return map
  }, [parkLayers])

  // Group restoration sites by the 4 required restoration types
  const restorationByType = useMemo(() => {
    const map: Record<RestorationType, RestorationSite[]> = {
      seagrass: [],
      mangrove: [],
      natural_vegetation: [],
      urchin_barren_exclusion: [],
    }
    for (const site of restorationSites) {
      if (map[site.restorationType]) map[site.restorationType].push(site)
    }
    return map
  }, [restorationSites])

  const activeRestorationTypesCount = RESTORATION_TYPES.filter((t) => restorationVisible[t.id]).length

  // ── Fetch all unified map data ──
  const fetchData = useCallback(async () => {
    const sb = createClient()
    const [s, h, cs] = await Promise.all([
      sb.from('monitoring_stations').select('id,station_code,name,lat,lng,station_type').eq('is_active', true),
      sb.from('heritage_sites').select('id,site_code,name,lat,lng,current_condition,site_type').eq('is_active', true),
      sb
        .from('citizen_science_reports')
        .select('id,report_type,species_type,incident_type,severity,gps_lat,gps_lng,validation_status,created_at,behavior')
        .order('created_at', { ascending: false })
        .limit(200),
    ])

    const dbStations = ((s.data ?? []) as unknown as Station[]).filter((st) => isInAntiguaRegion(st.lat, st.lng))
    const dbHeritage = ((h.data ?? []) as unknown as Heritage[]).filter((hs) => isInAntiguaRegion(hs.lat, hs.lng))
    const csData = ((cs.data ?? []) as unknown as ParkIncidentReport[]).filter((r) => isInAntiguaRegion(r.gps_lat, r.gps_lng))
    const dbWildlife = csData.filter((r) => r.report_type === 'wildlife_sighting')
    const dbIncidents = csData.filter((r) => r.report_type === 'environmental_incident')

    setStations(dbStations.length > 0 ? dbStations : FALLBACK_STATIONS)
    setHeritage(dbHeritage.length > 0 ? dbHeritage : FALLBACK_HERITAGE)
    setWildlife(dbWildlife.length > 0 ? dbWildlife : FALLBACK_WILDLIFE)
    setIncidents(dbIncidents.length > 0 ? dbIncidents : FALLBACK_INCIDENTS)
    setLoading(false)
  }, [])

  function handleLocateMe() {
    if (typeof window === 'undefined' || !navigator.geolocation) {
      const fallback: [number, number] = [17.0076, -61.7645]
      setUserLocation(fallback)
      setFlyTarget(fallback)
      return
    }
    setLocating(true)
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const raw: [number, number] = [pos.coords.latitude, pos.coords.longitude]
        setUserLocation(raw)
        setFlyTarget(raw)
        setLocating(false)
      },
      () => {
        const fallback: [number, number] = [17.0076, -61.7645]
        setUserLocation(fallback)
        setFlyTarget(fallback)
        setLocating(false)
      },
      { timeout: 8000, enableHighAccuracy: true }
    )
  }

  // ── Realtime subscription ───────────────────────────────────
  useEffect(() => {
    fetchData()
    const sb = createClient()
    const channel = sb
      .channel('map-realtime')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'citizen_science_reports' }, (payload) => {
        const r = payload.new as unknown as ParkIncidentReport
        if (r.report_type === 'wildlife_sighting') {
          setWildlife((p) => [r, ...p])
          setNewAlert(`New wildlife sighting: ${r.species_type ?? 'Unknown species'}`)
        } else {
          setIncidents((p) => [r, ...p])
          const label = getIncidentTypeLabel(r.incident_type)
          if ((r.severity ?? 0) >= 4) setNewAlert(`High-severity Park Incident: ${label} (severity ${r.severity})`)
          else setNewAlert(`New Park Incident: ${label}`)
        }
        setTimeout(() => setNewAlert(null), 6000)
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'park_layers' }, () => {
        fetchLayers()
      })

    channel.subscribe()
    return () => {
      sb.removeChannel(channel)
    }
  }, [fetchData, fetchLayers])

  if (loading)
    return (
      <div
        style={{
          flex: 1,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          background: 'var(--bg)',
          color: 'var(--text-muted)',
          fontSize: '0.85rem',
          gap: '10px',
        }}
      >
        <Loader2 size={18} style={{ animation: 'spin 1s linear infinite' }} />
        Loading map data…
        <style>{`@keyframes spin{to{transform:rotate(360deg)}}`}</style>
      </div>
    )

  return (
    <div
      className="map-shell-root"
      style={{ display: 'flex', width: '100%', height: height || '100%', position: 'relative', overflow: 'hidden' }}
    >
      {/* Backdrop for overlay GIS layers drawer on phone/tablet portrait */}
      {useOverlaySidebar && isSidebarOpen && (
        <div
          onClick={() => {
            userToggledSidebarRef.current = true
            setIsSidebarOpen(false)
          }}
          style={{
            position: 'absolute',
            inset: 0,
            background: 'rgba(2, 11, 20, 0.55)',
            backdropFilter: 'blur(3px)',
            zIndex: 25,
          }}
        />
      )}

      {/* ════════════ Left Control & Hierarchical Layer Panel ════════════ */}
      {isSidebarOpen && (
        <div
          style={{
            position: useOverlaySidebar ? 'absolute' : 'relative',
            top: useOverlaySidebar ? 0 : undefined,
            bottom: useOverlaySidebar ? 0 : undefined,
            left: useOverlaySidebar ? 0 : undefined,
            width: useOverlaySidebar ? 'min(315px, 88vw)' : isTablet ? '280px' : '316px',
            maxWidth: '90vw',
            height: useOverlaySidebar ? '100%' : undefined,
            background: 'var(--surface)',
            borderRight: '1px solid var(--border)',
            display: 'flex',
            flexDirection: 'column',
            overflowY: 'auto',
            flexShrink: 0,
            zIndex: useOverlaySidebar ? 30 : 20,
          }}
        >
          {/* Real-time alert */}
          {newAlert && (
            <div
              style={{
                padding: '10px 14px',
                background: 'rgba(239,68,68,0.1)',
                borderBottom: '1px solid rgba(239,68,68,0.25)',
                fontSize: '0.72rem',
                color: '#fca5a5',
                lineHeight: 1.5,
              }}
            >
              <div style={{ fontWeight: 700, marginBottom: '2px', color: '#ef4444' }}>● Live Update</div>
              {newAlert}
            </div>
          )}

          {/* Header */}
          <div
            style={{
              padding: '12px 14px 10px',
              borderBottom: '1px solid var(--border)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              background: 'var(--header-bg)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <MapIcon size={16} style={{ color: 'var(--teal)' }} />
              <div>
                <div style={{ fontSize: '0.82rem', fontWeight: 800, color: 'var(--text)', letterSpacing: '-0.01em' }}>
                  Park GIS Map
                </div>
                <div style={{ fontSize: '0.64rem', color: 'var(--text-muted)' }}>
                  Tap any zone or <Info size={10} style={{ display: 'inline', verticalAlign: 'middle' }} /> for plain-English guide
                </div>
              </div>
            </div>
            <button
              onClick={() => {
                userToggledSidebarRef.current = true
                setIsSidebarOpen(false)
              }}
              title="Collapse Layers Panel"
              style={{
                background: 'var(--surface2)',
                border: '1px solid var(--border)',
                borderRadius: '6px',
                width: '30px',
                height: '30px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: 'var(--text-muted)',
                cursor: 'pointer',
              }}
            >
              <X size={14} />
            </button>
          </div>

          {/* Citizen Quick Action Button */}
          {isCitizenView && (
            <div style={{ padding: '12px 14px 4px' }}>
              <Link
                href="/report"
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '6px',
                  padding: '9px 12px',
                  background: 'linear-gradient(135deg, #00bcd4, #0077a8)',
                  borderRadius: '8px',
                  color: '#ffffff',
                  fontSize: '0.75rem',
                  fontWeight: 700,
                  textDecoration: 'none',
                }}
              >
                <Plus size={14} />
                <span>Report Incident or Sighting</span>
              </Link>
            </div>
          )}

          {/* ── 1. Core Map Points ── */}
          <div style={{ padding: '12px 14px', borderBottom: '1px solid var(--border)' }}>
            <div
              style={{
                fontSize: '0.62rem',
                fontWeight: 700,
                letterSpacing: '0.09em',
                textTransform: 'uppercase',
                color: 'var(--text-muted)',
                marginBottom: '8px',
              }}
            >
              Park Map Points
            </div>
            {(
              [
                { key: 'stations' as const, label: 'Monitoring Stations', color: '#0d9488', count: stations.length },
                { key: 'heritage' as const, label: 'Heritage Sites', color: '#f59e0b', count: heritage.length },
                { key: 'wildlife' as const, label: 'Wildlife Sightings', color: '#22c55e', count: wildlife.length },
                { key: 'incidents' as const, label: 'Park Incidents', color: '#ef4444', count: incidents.length },
              ]
            ).map((item) => (
              <button
                key={item.key}
                type="button"
                onClick={() => toggle(item.key)}
                style={{
                  width: '100%',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  padding: '6px 8px',
                  minHeight: isPhone ? '38px' : undefined,
                  borderRadius: '6px',
                  border: 'none',
                  background: show[item.key] ? `${item.color}14` : 'transparent',
                  cursor: 'pointer',
                  marginBottom: '2px',
                  textAlign: 'left',
                }}
              >
                <span
                  style={{
                    width: '12px',
                    height: '12px',
                    borderRadius: '3px',
                    background: show[item.key] ? item.color : 'transparent',
                    border: `1.5px solid ${show[item.key] ? item.color : 'var(--border)'}`,
                    flexShrink: 0,
                  }}
                />
                <span
                  style={{
                    flex: 1,
                    fontSize: '0.76rem',
                    fontWeight: 600,
                    color: show[item.key] ? 'var(--text)' : 'var(--text-muted)',
                  }}
                >
                  {item.label}
                </span>
                <span
                  style={{
                    fontSize: '0.68rem',
                    fontFamily: 'monospace',
                    fontVariantNumeric: 'tabular-nums',
                    color: 'var(--text-muted)',
                  }}
                >
                  {item.count}
                </span>
              </button>
            ))}

            {/* Marker Clustering Switch */}
            <button
              type="button"
              onClick={() => setClusteringEnabled((p) => !p)}
              style={{
                width: '100%',
                marginTop: '6px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '7px 8px',
                borderRadius: '6px',
                border: '1px solid var(--border)',
                background: 'var(--surface2)',
                cursor: 'pointer',
              }}
            >
              <div style={{ textAlign: 'left' }}>
                <div style={{ fontSize: '0.73rem', fontWeight: 700, color: 'var(--text)' }}>Cluster Markers</div>
                <div style={{ fontSize: '0.62rem', color: 'var(--text-muted)' }}>
                  {clusteringEnabled ? 'Grouped at low zoom' : 'Showing all pins individually'}
                </div>
              </div>
              <div
                style={{
                  width: '30px',
                  height: '16px',
                  borderRadius: '10px',
                  background: clusteringEnabled ? 'var(--teal)' : 'var(--border)',
                  position: 'relative',
                }}
              >
                <div
                  style={{
                    width: '12px',
                    height: '12px',
                    borderRadius: '50%',
                    background: '#ffffff',
                    position: 'absolute',
                    top: '2px',
                    left: clusteringEnabled ? '16px' : '2px',
                    transition: 'left 150ms ease',
                  }}
                />
              </div>
            </button>
          </div>

          {/* ── 2. Restoration Sites (4 Sub-Layers) ── */}
          <div style={{ padding: '12px 14px', borderBottom: '1px solid var(--border)' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px' }}>
              <button
                type="button"
                onClick={() => toggleGroupExpand('restoration')}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                  background: 'none',
                  border: 'none',
                  padding: 0,
                  cursor: 'pointer',
                  color: 'var(--text)',
                  flex: 1,
                  textAlign: 'left',
                }}
              >
                {expandedGroups.restoration ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                <span style={{ fontSize: '0.72rem', fontWeight: 800, letterSpacing: '0.02em' }}>
                  Restoration Sites
                </span>
                <span style={{ fontSize: '0.64rem', color: 'var(--text-muted)', fontFamily: 'monospace' }}>
                  {activeRestorationTypesCount}/{RESTORATION_TYPES.length}
                </span>
              </button>
              <button
                type="button"
                onClick={() => {
                  const next = activeRestorationTypesCount < RESTORATION_TYPES.length
                  setRestorationVisible({
                    seagrass: next,
                    mangrove: next,
                    natural_vegetation: next,
                    urchin_barren_exclusion: next,
                  })
                }}
                style={{
                  background: 'none',
                  border: 'none',
                  color: 'var(--teal)',
                  fontSize: '0.65rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                {activeRestorationTypesCount < RESTORATION_TYPES.length ? 'All' : 'Hide'}
              </button>
            </div>

            {expandedGroups.restoration && (
              <div style={{ marginTop: '8px', display: 'flex', flexDirection: 'column', gap: '4px' }}>
                {RESTORATION_TYPES.map((rt) => {
                  const sitesForType = restorationByType[rt.id]
                  const isOn = restorationVisible[rt.id]
                  const infoKey = `rest-${rt.id}`
                  const isInfoOpen = openInfoKey === infoKey

                  return (
                    <div
                      key={rt.id}
                      style={{
                        border: '1px solid var(--border)',
                        borderRadius: '7px',
                        background: 'var(--surface2)',
                        padding: '6px 8px',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '7px' }}>
                        <input
                          type="checkbox"
                          checked={isOn}
                          onChange={() =>
                            setRestorationVisible((prev) => ({ ...prev, [rt.id]: !prev[rt.id] }))
                          }
                          aria-label={`Toggle ${rt.label}`}
                          style={{ accentColor: rt.color, cursor: 'pointer', width: '13px', height: '13px' }}
                        />
                        <span
                          style={{
                            width: '10px',
                            height: '10px',
                            borderRadius: '2px',
                            background: rt.color,
                            flexShrink: 0,
                          }}
                        />
                        <span
                          style={{
                            flex: 1,
                            fontSize: '0.73rem',
                            fontWeight: 600,
                            color: isOn ? 'var(--text)' : 'var(--text-muted)',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                          }}
                        >
                          {rt.shortLabel}
                        </span>
                        <span style={{ fontSize: '0.64rem', color: 'var(--text-muted)', fontFamily: 'monospace' }}>
                          {sitesForType.length}
                        </span>
                        <button
                          type="button"
                          onClick={() => toggleInfoDropdown(infoKey)}
                          aria-expanded={isInfoOpen}
                          title={`Plain-language guide for ${rt.label}`}
                          style={{
                            background: isInfoOpen ? 'rgba(13,148,136,0.18)' : 'transparent',
                            border: 'none',
                            borderRadius: '4px',
                            color: isInfoOpen ? 'var(--teal)' : 'var(--text-muted)',
                            cursor: 'pointer',
                            padding: '2px',
                            display: 'flex',
                            alignItems: 'center',
                          }}
                        >
                          <Info size={13} />
                        </button>
                      </div>

                      {isInfoOpen && (
                        <div
                          style={{
                            marginTop: '7px',
                            paddingTop: '7px',
                            borderTop: '1px solid var(--border)',
                            fontSize: '0.68rem',
                            lineHeight: 1.5,
                            color: 'var(--text-muted)',
                            display: 'flex',
                            flexDirection: 'column',
                            gap: '5px',
                          }}
                        >
                          <div>
                            <strong style={{ color: 'var(--text)' }}>What it is:</strong> {rt.whatItIs}
                          </div>
                          <div>
                            <strong style={{ color: 'var(--text)' }}>Why it matters:</strong> {rt.whyItMatters}
                          </div>
                          <div>
                            <strong style={{ color: 'var(--teal)' }}>Guidance:</strong> {rt.rulesGuidance}
                          </div>
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            )}
          </div>

          {/* ── 3. Hierarchical GIS Park Zones & Overlapping Habitat Sub-Layers ── */}
          <div style={{ padding: '12px 14px', borderBottom: '1px solid var(--border)' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px', gap: '6px' }}>
              <div
                style={{
                  fontSize: '0.62rem',
                  fontWeight: 700,
                  letterSpacing: '0.09em',
                  textTransform: 'uppercase',
                  color: 'var(--text-muted)',
                }}
              >
                GIS Zones &amp; Sub-Layers ({parkLayers.length})
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={uploading}
                    title="Upload Shapefile ZIP (.shp, .dbf, .shx)"
                    style={{
                      fontSize: '0.66rem',
                      fontWeight: 700,
                      color: 'var(--teal)',
                      background: 'transparent',
                      border: 'none',
                      cursor: 'pointer',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '2px',
                      padding: 0,
                    }}
                  >
                    <Plus size={12} />
                    <span>Upload</span>
                  </button>
                )}
                {isManagerOrScientist && (
                  <Link
                    href="/dashboard/admin/layers"
                    title="Manage COBI definitions, duplicates & restoration sites"
                    style={{
                      fontSize: '0.65rem',
                      fontWeight: 600,
                      color: 'var(--text-muted)',
                      textDecoration: 'none',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '3px',
                    }}
                  >
                    <SlidersHorizontal size={11} />
                    <span>Manage</span>
                  </Link>
                )}
              </div>
            </div>

            <input ref={fileInputRef} type="file" accept=".zip" style={{ display: 'none' }} onChange={handleUpload} />

            {uploadStatus && (
              <div
                style={{
                  padding: '6px 10px',
                  borderRadius: '6px',
                  background: 'rgba(0,188,212,0.1)',
                  border: '1px solid rgba(0,188,212,0.25)',
                  fontSize: '0.68rem',
                  color: '#00bcd4',
                  marginBottom: '8px',
                }}
              >
                {uploadStatus}
              </div>
            )}
            {layerError && (
              <div
                style={{
                  padding: '6px 10px',
                  borderRadius: '6px',
                  background: 'rgba(239,68,68,0.1)',
                  border: '1px solid rgba(239,68,68,0.25)',
                  fontSize: '0.68rem',
                  color: '#fca5a5',
                  marginBottom: '8px',
                }}
              >
                {layerError}
              </div>
            )}

            {hiddenDuplicatesCount > 0 && isManagerOrScientist && (
              <div
                style={{
                  marginBottom: '10px',
                  padding: '7px 9px',
                  borderRadius: '6px',
                  border: '1px solid var(--border)',
                  background: 'var(--surface2)',
                  fontSize: '0.66rem',
                  color: 'var(--text-muted)',
                  lineHeight: 1.4,
                }}
              >
                {hiddenDuplicatesCount} duplicate layer{hiddenDuplicatesCount !== 1 ? 's' : ''} hidden from map view.{' '}
                <Link href="/dashboard/admin/layers?tab=duplicates" style={{ color: 'var(--teal)', fontWeight: 700, textDecoration: 'none' }}>
                  Review &amp; merge →
                </Link>
              </div>
            )}

            {parkLayers.length === 0 ? (
              <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', lineHeight: 1.5, padding: '6px 0' }}>
                No custom GIS shapefiles uploaded yet. Restoration Sites and Coral Reference overlays remain active.
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                {LAYER_GROUPS.filter((g) => g.id !== 'restoration').map((group) => {
                  const groupLayers = layersByGroup[group.id]
                  if (groupLayers.length === 0) return null
                  const activeCount = groupLayers.filter((l) => l.is_visible).length
                  const isExpanded = expandedGroups[group.id] !== false

                  return (
                    <div key={group.id}>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '5px' }}>
                        <button
                          type="button"
                          onClick={() => toggleGroupExpand(group.id)}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: '5px',
                            background: 'none',
                            border: 'none',
                            padding: 0,
                            cursor: 'pointer',
                            color: 'var(--text)',
                            flex: 1,
                            textAlign: 'left',
                          }}
                        >
                          {isExpanded ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
                          <span style={{ fontSize: '0.72rem', fontWeight: 700 }}>{group.label}</span>
                          <span style={{ fontSize: '0.63rem', color: 'var(--text-muted)', fontFamily: 'monospace' }}>
                            {activeCount}/{groupLayers.length}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleGroupLayers(group.id, activeCount < groupLayers.length)}
                          style={{
                            background: 'none',
                            border: 'none',
                            color: 'var(--teal)',
                            fontSize: '0.64rem',
                            fontWeight: 700,
                            cursor: 'pointer',
                          }}
                        >
                          {activeCount < groupLayers.length ? 'All' : 'None'}
                        </button>
                      </div>

                      {isExpanded && (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '5px', paddingLeft: '6px' }}>
                          {groupLayers.map((layer) => {
                            const infoKey = `gis-${layer.id}`
                            const isInfoOpen = openInfoKey === infoKey
                            const cobiMeta = getCobiStatusLabel(layer.definition.cobiStatus)

                            return (
                              <div
                                key={layer.id}
                                style={{
                                  background: 'var(--surface2)',
                                  borderRadius: '7px',
                                  padding: '7px 8px',
                                  border: `1px solid ${layer.is_visible ? `${layer.color}55` : 'var(--border)'}`,
                                }}
                              >
                                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                  <input
                                    type="checkbox"
                                    checked={layer.is_visible}
                                    onChange={() => toggleLayerVisible(layer.id, layer.is_visible)}
                                    aria-label={`Toggle ${layer.name}`}
                                    style={{ accentColor: layer.color, cursor: 'pointer', width: '13px', height: '13px' }}
                                  />
                                  <span
                                    style={{
                                      width: '10px',
                                      height: '10px',
                                      borderRadius: '2px',
                                      background: layer.color,
                                      flexShrink: 0,
                                    }}
                                  />
                                  <span
                                    title={layer.name}
                                    style={{
                                      flex: 1,
                                      fontSize: '0.73rem',
                                      fontWeight: 600,
                                      color: layer.is_visible ? 'var(--text)' : 'var(--text-muted)',
                                      overflow: 'hidden',
                                      textOverflow: 'ellipsis',
                                      whiteSpace: 'nowrap',
                                    }}
                                  >
                                    {layer.name}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => toggleInfoDropdown(infoKey)}
                                    aria-expanded={isInfoOpen}
                                    title={`Read plain-language explanation for ${layer.name}`}
                                    style={{
                                      background: isInfoOpen ? 'rgba(13,148,136,0.18)' : 'transparent',
                                      border: 'none',
                                      borderRadius: '4px',
                                      color: isInfoOpen ? 'var(--teal)' : 'var(--text-muted)',
                                      cursor: 'pointer',
                                      padding: '2px',
                                      display: 'flex',
                                      alignItems: 'center',
                                    }}
                                  >
                                    <Info size={13} />
                                  </button>
                                </div>

                                {/* Inline Plain-Language Description Dropdown */}
                                {isInfoOpen && (
                                  <div
                                    style={{
                                      marginTop: '7px',
                                      paddingTop: '7px',
                                      borderTop: '1px solid var(--border)',
                                      fontSize: '0.68rem',
                                      lineHeight: 1.5,
                                      color: 'var(--text-muted)',
                                      display: 'flex',
                                      flexDirection: 'column',
                                      gap: '5px',
                                    }}
                                  >
                                    <div>
                                      <strong style={{ color: 'var(--text)' }}>What it is:</strong> {layer.definition.whatItIs}
                                    </div>
                                    <div>
                                      <strong style={{ color: 'var(--text)' }}>Why it matters:</strong> {layer.definition.whyItMatters}
                                    </div>
                                    <div>
                                      <strong style={{ color: 'var(--teal)' }}>Rules &amp; Guidance:</strong> {layer.definition.rulesGuidance}
                                    </div>
                                    <div style={{ fontSize: '0.63rem', color: cobiMeta.color, fontWeight: 600 }}>
                                      {cobiMeta.label}
                                      {layer.feature_count ? ` · ${layer.feature_count} features` : ''}
                                    </div>
                                  </div>
                                )}

                                {/* Opacity control when visible */}
                                {layer.is_visible && (
                                  <div
                                    style={{
                                      display: 'flex',
                                      alignItems: 'center',
                                      gap: '6px',
                                      marginTop: '6px',
                                      paddingTop: '5px',
                                      borderTop: '1px solid rgba(255,255,255,0.05)',
                                    }}
                                  >
                                    <span style={{ fontSize: '0.6rem', color: 'var(--text-muted)', minWidth: '38px' }}>Opacity</span>
                                    <input
                                      type="range"
                                      min="0.1"
                                      max="1"
                                      step="0.05"
                                      value={layer.opacity}
                                      onChange={(e) => updateLayerOpacityLocal(layer.id, parseFloat(e.target.value))}
                                      style={{ flex: 1, height: '3px', accentColor: layer.color, cursor: 'pointer' }}
                                    />
                                    <span
                                      style={{
                                        fontSize: '0.6rem',
                                        color: 'var(--text-muted)',
                                        fontFamily: 'monospace',
                                        minWidth: '26px',
                                        textAlign: 'right',
                                      }}
                                    >
                                      {Math.round(layer.opacity * 100)}%
                                    </span>
                                  </div>
                                )}
                              </div>
                            )
                          })}
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            )}
          </div>

          {/* ── 4. Coral & Bleaching Cross-Reference (Allen Coral Atlas + NOAA 5km) ── */}
          <div style={{ padding: '12px 14px', borderBottom: '1px solid var(--border)' }}>
            <button
              type="button"
              onClick={() => toggleGroupExpand('coral_reference')}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                background: 'none',
                border: 'none',
                padding: 0,
                cursor: 'pointer',
                color: 'var(--text)',
                width: '100%',
                textAlign: 'left',
                marginBottom: expandedGroups.coral_reference ? '8px' : 0,
              }}
            >
              {expandedGroups.coral_reference ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
              <span style={{ fontSize: '0.72rem', fontWeight: 800 }}>Coral &amp; Bleaching Reference</span>
            </button>

            {expandedGroups.coral_reference && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                <label
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '7px',
                    padding: '6px 8px',
                    borderRadius: '7px',
                    border: `1px solid ${showAcaOverlay ? '#ff616166' : 'var(--border)'}`,
                    background: 'var(--surface2)',
                    cursor: 'pointer',
                  }}
                >
                  <input
                    type="checkbox"
                    checked={showAcaOverlay}
                    onChange={() => setShowAcaOverlay((v) => !v)}
                    style={{ accentColor: '#ff6161', cursor: 'pointer' }}
                  />
                  <span style={{ width: '10px', height: '10px', borderRadius: '2px', background: '#ff6161', flexShrink: 0 }} />
                  <span style={{ flex: 1, fontSize: '0.72rem', fontWeight: 600, color: 'var(--text)' }}>
                    Allen Coral Atlas Benthic
                  </span>
                </label>

                <label
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '7px',
                    padding: '6px 8px',
                    borderRadius: '7px',
                    border: `1px solid ${showNoaaBleaching ? '#f59e0b66' : 'var(--border)'}`,
                    background: 'var(--surface2)',
                    cursor: 'pointer',
                  }}
                >
                  <input
                    type="checkbox"
                    checked={showNoaaBleaching}
                    onChange={() => setShowNoaaBleaching((v) => !v)}
                    style={{ accentColor: '#f59e0b', cursor: 'pointer' }}
                  />
                  <Thermometer size={12} style={{ color: '#f59e0b', flexShrink: 0 }} />
                  <span style={{ flex: 1, fontSize: '0.72rem', fontWeight: 600, color: 'var(--text)' }}>
                    NOAA 5km Bleaching Thermal
                  </span>
                </label>

                {showAcaOverlay && (
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', padding: '2px 2px 4px' }}>
                    {ACA_BENTHIC_LEGEND.slice(0, 5).map((item) => (
                      <span
                        key={item.className}
                        style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: '0.62rem', color: 'var(--text-muted)' }}
                      >
                        <span
                          style={{
                            width: '7px',
                            height: '7px',
                            borderRadius: '2px',
                            background: item.color,
                            border: '1px solid rgba(0,0,0,0.2)',
                          }}
                        />
                        {item.className}
                      </span>
                    ))}
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => setCoralDrawerOpen(true)}
                  style={{
                    width: '100%',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '6px',
                    padding: '7px 10px',
                    borderRadius: '7px',
                    border: '1px solid rgba(255, 97, 97, 0.35)',
                    background: 'rgba(255, 97, 97, 0.1)',
                    color: '#ff6161',
                    fontSize: '0.72rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  <BarChart3 size={13} />
                  <span>Compare Coral &amp; Bleaching</span>
                </button>
              </div>
            )}
          </div>

          {/* ── Legend ── */}
          <div style={{ padding: '10px 14px', fontSize: '0.66rem', color: 'var(--text-muted)' }}>
            <div style={{ fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.08em', fontSize: '0.58rem', marginBottom: '5px' }}>
              Heritage Condition Score
            </div>
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              {COND.slice(1).map((label, i) => (
                <span key={label} style={{ display: 'flex', alignItems: 'center', gap: '3px', fontSize: '0.62rem' }}>
                  <span style={{ width: '7px', height: '7px', borderRadius: '50%', background: COND_COLOR[i + 1], display: 'inline-block' }} />
                  {label}
                </span>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ════════════ Leaflet Map Stage ════════════ */}
      <div style={{ flex: 1, position: 'relative', height: '100%', overflow: 'hidden' }}>
        {/* Floating Button to re-open sidebar when collapsed */}
        {!isSidebarOpen && (
          <button
            type="button"
            onClick={() => {
              userToggledSidebarRef.current = true
              setIsSidebarOpen(true)
            }}
            style={{
              position: 'absolute',
              top: isPhone ? '10px' : '12px',
              left: isPhone ? '10px' : '12px',
              zIndex: 20,
              background: 'var(--surface)',
              border: '1px solid var(--border)',
              borderRadius: '8px',
              padding: isPhone ? '7px 10px' : '7px 12px',
              minHeight: isPhone ? '38px' : undefined,
              color: 'var(--text)',
              fontSize: '0.74rem',
              fontWeight: 700,
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
            }}
          >
            <Layers size={14} style={{ color: 'var(--teal)' }} />
            <span>{isPhone ? 'Layers' : 'Map Layers'}</span>
          </button>
        )}

        {/* Inline notice toast */}
        {(offlineStatusMsg || (newAlert && !isSidebarOpen)) && (
          <div
            style={{
              position: 'absolute',
              bottom: isPhone ? '12px' : '46px',
              left: '50%',
              transform: 'translateX(-50%)',
              zIndex: 25,
              background: 'var(--surface)',
              border: '1px solid var(--teal)',
              borderRadius: '8px',
              padding: '7px 14px',
              fontSize: '0.72rem',
              fontWeight: 700,
              color: 'var(--text)',
              maxWidth: '88vw',
              textAlign: 'center',
            }}
          >
            {offlineStatusMsg || newAlert}
          </div>
        )}

        {/* Floating Top Controls */}
        <div
          style={{
            position: 'absolute',
            top: isPhone ? '10px' : '12px',
            right: isPhone ? '10px' : '12px',
            zIndex: 20,
            display: 'flex',
            alignItems: 'center',
            gap: isPhone ? '5px' : '7px',
            flexWrap: 'wrap',
            justifyContent: 'flex-end',
            maxWidth: !isSidebarOpen && isPhone ? 'calc(100% - 108px)' : 'calc(100% - 24px)',
          }}
        >
          {/* Quick Coral Comparison Button */}
          <button
            type="button"
            onClick={() => setCoralDrawerOpen((v) => !v)}
            title="Compare NDNP coral bleaching alerts with Allen Coral Atlas"
            style={{
              background: coralDrawerOpen || showAcaOverlay ? 'rgba(255, 97, 97, 0.16)' : 'var(--surface)',
              border: `1px solid ${coralDrawerOpen || showAcaOverlay ? '#ff6161' : 'var(--border)'}`,
              borderRadius: '8px',
              padding: isPhone ? '6px 9px' : '5px 11px',
              minHeight: isPhone ? '38px' : undefined,
              color: coralDrawerOpen || showAcaOverlay ? '#ff6161' : 'var(--text)',
              fontSize: '0.7rem',
              fontWeight: 700,
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '5px',
            }}
          >
            <BarChart3 size={13} />
            {!isPhone && <span>Coral Atlas</span>}
          </button>

          {/* Locate Me GPS Button */}
          <button
            type="button"
            onClick={handleLocateMe}
            disabled={locating}
            title="Locate My GPS Position"
            style={{
              background: userLocation ? 'rgba(0,188,212,0.18)' : 'var(--surface)',
              border: `1px solid ${userLocation ? 'var(--teal)' : 'var(--border)'}`,
              borderRadius: '8px',
              padding: isPhone ? '6px 9px' : '5px 11px',
              minHeight: isPhone ? '38px' : undefined,
              color: userLocation ? 'var(--teal)' : 'var(--text)',
              fontSize: '0.7rem',
              fontWeight: 700,
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '5px',
            }}
          >
            <Crosshair size={13} />
            {!isPhone && <span>{locating ? 'Locating…' : userLocation ? 'GPS Active' : 'Locate Me'}</span>}
          </button>

          {/* Offline Map Cache Button */}
          <button
            type="button"
            onClick={handleCacheMap}
            disabled={offlineCaching}
            title="Cache Park Map for Offline Navigation"
            style={{
              background: offlineMapReady ? 'rgba(16,185,129,0.18)' : 'var(--surface)',
              border: `1px solid ${offlineMapReady ? '#10b981' : 'var(--border)'}`,
              borderRadius: '8px',
              padding: isPhone ? '6px 9px' : '5px 11px',
              minHeight: isPhone ? '38px' : undefined,
              color: offlineMapReady ? '#10b981' : 'var(--text)',
              fontSize: '0.7rem',
              fontWeight: 700,
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '5px',
            }}
          >
            {offlineCaching ? <Loader2 size={13} style={{ animation: 'spin 1s linear infinite' }} /> : offlineMapReady ? <Check size={13} /> : <Download size={13} />}
            {!isPhone && <span>{offlineCaching ? 'Caching…' : offlineMapReady ? 'Offline Ready' : 'Cache Offline'}</span>}
          </button>

          {/* Recenter Button */}
          <button
            type="button"
            onClick={() => setFlyTarget(PARK_CENTER)}
            title="Recenter map on Nelson's Dockyard National Park"
            style={{
              background: 'var(--surface)',
              border: '1px solid var(--border)',
              borderRadius: '8px',
              padding: isPhone ? '6px 9px' : '5px 10px',
              minHeight: isPhone ? '38px' : undefined,
              color: 'var(--text)',
              fontSize: '0.7rem',
              fontWeight: 600,
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '5px',
            }}
          >
            <Compass size={13} />
            {!isPhone && <span>Recenter</span>}
          </button>
        </div>

        {/* Side-by-Side Coral Bleaching & Allen Coral Atlas Comparison Drawer */}
        <CoralComparisonDrawer
          open={coralDrawerOpen}
          onClose={() => setCoralDrawerOpen(false)}
          showAcaOverlay={showAcaOverlay}
          onToggleAcaOverlay={() => setShowAcaOverlay((v) => !v)}
          showNoaaBleaching={showNoaaBleaching}
          onToggleNoaaBleaching={() => setShowNoaaBleaching((v) => !v)}
          onFocusStation={(targetCoords) => {
            setShowAcaOverlay(true)
            setFlyTarget(targetCoords)
            if (isPhone) setCoralDrawerOpen(false)
          }}
          isPhone={isPhone}
        />

        <MapContainer
          center={PARK_CENTER}
          zoom={PARK_ZOOM}
          minZoom={3}
          maxZoom={19}
          worldCopyJump={false}
          zoomControl={false}
          style={{ width: '100%', height: '100%', background: 'var(--bg)' }}
        >
          <ZoomControl position="bottomright" />
          <CoordTracker onCoords={(lat, lng) => setCoords([lat, lng])} />
          <MapFlyController target={flyTarget} />

          {/* Basemap: Esri World Imagery + Reference Labels */}
          <TileLayer
            attribution='Tiles &copy; Esri &mdash; Source: Esri, i-cubed, USDA, USGS, AEX, GeoEye, Getmapping, Aerogrid, IGN, IGP, UPR-EGP, and the GIS User Community'
            url="https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"
            opacity={0.92}
            maxZoom={19}
            noWrap={true}
            errorTileUrl={OFFLINE_FALLBACK_TILE_DATA_URL}
          />
          <TileLayer
            attribution=""
            url="https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}"
            opacity={0.7}
            maxZoom={19}
            noWrap={true}
          />

          {/* Optional Custom HTTPS Allen Coral Atlas / GEE Tile Overlay */}
          {showAcaOverlay && customAcaTileUrl && (
            <TileLayer
              attribution="Allen Coral Atlas"
              url={customAcaTileUrl}
              opacity={0.65}
              maxZoom={18}
              noWrap={true}
            />
          )}

          {/* Live NOAA Coral Reef Watch 5km Bleaching Alert Area WMS Layer */}
          {showNoaaBleaching && (
            <WMSTileLayer
              url={NOAA_CRW_WMS_URL}
              layers={NOAA_CRW_WMS_LAYER}
              format="image/png"
              transparent={true}
              opacity={0.55}
              attribution="NOAA Coral Reef Watch 5km (PacIOOS)"
            />
          )}

          {/* User GPS Location Marker */}
          {userLocation && (
            <Marker position={userLocation} icon={getUserLocationIcon()}>
              <Tooltip direction="top" offset={[0, -14]} opacity={0.95} permanent>
                <span style={{ fontWeight: 700, color: '#00bcd4' }}>You are here</span>
              </Tooltip>
              <Popup>
                <div style={{ fontFamily: 'system-ui', minWidth: '160px' }}>
                  <div style={{ fontWeight: 700, color: '#00bcd4', marginBottom: '3px' }}>Your GPS Location</div>
                  <div style={{ fontSize: '11px', color: '#cbd5e1' }}>
                    {userLocation[0].toFixed(5)}°N, {Math.abs(userLocation[1]).toFixed(5)}°W
                  </div>
                </div>
              </Popup>
            </Marker>
          )}

          {/* ── Allen Coral Atlas Benthic & Geomorphic Reference Overlay ── */}
          {showAcaOverlay && (
            <GeoJSON
              key="aca-benthic-reference-overlay"
              data={ACA_NDNP_BENTHIC_GEOJSON}
              style={(feature) => {
                const props = feature?.properties as AcaZoneFeatureProperties | undefined
                const color = props?.benthicClass ? ACA_COLOR_BY_CLASS[props.benthicClass] : '#ff6161'
                return {
                  color,
                  fillColor: color,
                  weight: 2,
                  opacity: 0.95,
                  fillOpacity: 0.42,
                }
              }}
              onEachFeature={(feature, leafletLayer) => {
                const props = feature.properties as AcaZoneFeatureProperties | undefined
                if (props) {
                  leafletLayer.bindTooltip(`${escapeHtml(props.zoneName)} · ${escapeHtml(props.benthicClass)}`, {
                    sticky: true,
                    opacity: 0.94,
                  })
                  leafletLayer.bindPopup(buildAcaPopupHtml(props))
                }
              }}
            />
          )}

          {/* ── NDNP Restoration Sites Overlay (4 Individually Toggleable Sub-Layers) ── */}
          {restorationSites
            .filter((site) => restorationVisible[site.restorationType] && site.geojson)
            .map((site) => {
              const typeMeta = RESTORATION_TYPE_MAP[site.restorationType]
              return (
                <GeoJSON
                  key={`restoration-${site.id}-${site.updatedAt}`}
                  data={site.geojson}
                  style={{
                    color: typeMeta.color,
                    fillColor: typeMeta.color,
                    weight: 2.2,
                    dashArray: '6, 4',
                    opacity: 0.95,
                    fillOpacity: 0.34,
                  }}
                  onEachFeature={(_feature, leafletLayer) => {
                    leafletLayer.bindTooltip(`${escapeHtml(site.name)} · ${escapeHtml(typeMeta.shortLabel)}`, {
                      sticky: true,
                      opacity: 0.94,
                    })
                    leafletLayer.bindPopup(buildRestorationPopupHtml(site))
                  }}
                />
              )
            })}

          {/* ── Canonical GIS Non-Point Features (Polygons, Zones, Boundary Shaders) ── */}
          {parkLayers
            .filter((l) => l.is_visible && l.geojson)
            .map((layer) => {
              const { nonPointGeojson } = extractGisFeatures(layer.geojson)
              if (!nonPointGeojson) return null
              const shaderFillOpacity =
                typeof layer.opacity === 'number' && layer.opacity > 0.05 ? layer.opacity : 0.45
              return (
                <GeoJSON
                  key={`gis-nonpoint-${layer.id}-${layer.name}-${layer.color}-${shaderFillOpacity}-${layer.definition.whatItIs.slice(0, 20)}`}
                  data={nonPointGeojson}
                  style={{
                    color: layer.color,
                    fillColor: layer.color,
                    weight: 2.2,
                    opacity: 0.95,
                    fillOpacity: shaderFillOpacity,
                  }}
                  onEachFeature={(feature, leafletLayer) => {
                    const featureProps = (feature?.properties ?? null) as Record<string, unknown> | null
                    const featureName =
                      featureProps && (featureProps.Name || featureProps.NAME || featureProps.title || featureProps.label)
                        ? String(featureProps.Name || featureProps.NAME || featureProps.title || featureProps.label)
                        : null

                    leafletLayer.bindTooltip(
                      escapeHtml(featureName && featureName !== layer.name ? `${layer.name} — ${featureName}` : layer.name),
                      { sticky: true, opacity: 0.92 }
                    )
                    leafletLayer.bindPopup(buildGisLayerPopupHtml(layer, featureProps, featureName))
                  }}
                />
              )
            })}

          {/* ── Native Leaflet Marker Cluster Layer ── */}
          <NativeClusterLayer
            clusteringEnabled={clusteringEnabled}
            stations={stations}
            heritage={heritage}
            wildlife={wildlife}
            incidents={incidents}
            parkLayers={parkLayers}
            show={show}
          />
        </MapContainer>

        {/* Coordinate bar */}
        {coords && !isPhone && (
          <div
            style={{
              position: 'absolute',
              bottom: '10px',
              left: '10px',
              zIndex: 20,
              background: 'var(--surface)',
              border: '1px solid var(--border)',
              borderRadius: '5px',
              padding: '4px 10px',
              fontFamily: 'monospace',
              fontVariantNumeric: 'tabular-nums',
              fontSize: '0.7rem',
              color: 'var(--text)',
              display: 'flex',
              gap: '12px',
            }}
          >
            <span>{coords[0].toFixed(5)}°N</span>
            <span>{Math.abs(coords[1]).toFixed(5)}°W</span>
          </div>
        )}
      </div>

      <style>{`@keyframes spin{to{transform:rotate(360deg)}}`}</style>
    </div>
  )
}
