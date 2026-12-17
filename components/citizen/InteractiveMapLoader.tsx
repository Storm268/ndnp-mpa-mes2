'use client'

import MapLoader from '@/components/map/MapLoader'

interface InteractiveMapLoaderProps {
  onSelectSite?: (siteId: string) => void
  highlightCoords?: [number, number] | null
  compact?: boolean
}

export default function InteractiveMapLoader({ compact = false }: InteractiveMapLoaderProps) {
  return <MapLoader isCitizenView compactPreview={compact} />
}
