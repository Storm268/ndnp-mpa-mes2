import { NextRequest, NextResponse } from 'next/server'
import { createClient as createSupabaseAdmin } from '@supabase/supabase-js'
import { createClient } from '@/lib/supabase/server'
import { enrichAndAnalyzeParkLayers, type RawParkLayer } from '@/lib/map/gis-catalog'
import { loadGisGovernanceConfig, loadRestorationSites } from '@/lib/map/gis-persistence'

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  try {
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY

    // Official park GIS boundary & habitat layers are public read-only spatial data
    // so every portal map (citizen, public, staff, admin) renders the exact same canonical GIS layers.
    const db =
      supabaseUrl && serviceKey
        ? createSupabaseAdmin(supabaseUrl, serviceKey)
        : await createClient()

    const includeDuplicates = request.nextUrl.searchParams.get('includeDuplicates') === 'true'

    const [{ data, error }, governance, restorationSites] = await Promise.all([
      db
        .from('park_layers')
        .select('id, name, description, geojson, color, opacity, is_visible, created_at, file_name, feature_count')
        .order('created_at', { ascending: false }),
      loadGisGovernanceConfig(db),
      loadRestorationSites(db),
    ])

    if (error) {
      return NextResponse.json({ error: 'Failed to load park GIS layers' }, { status: 500 })
    }

    const analysis = enrichAndAnalyzeParkLayers((data ?? []) as RawParkLayer[], governance)

    return NextResponse.json(
      {
        layers: includeDuplicates ? analysis.allLayers : analysis.visibleCanonicalLayers,
        allLayersCount: analysis.allLayers.length,
        hiddenDuplicatesCount: analysis.hiddenDuplicatesCount,
        duplicateClustersCount: analysis.duplicateClusters.length,
        restorationSites,
        customAcaTileUrl: governance.customAcaTileUrl,
      },
      { status: 200, headers: { 'Cache-Control': 'no-store' } }
    )
  } catch {
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
