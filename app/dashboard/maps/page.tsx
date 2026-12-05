import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import MapLoader from '@/components/map/MapLoader'

export default async function MapsPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  return (
    <div className="flex flex-col h-[calc(100dvh-100px)] md:h-[calc(100vh-52px)] overflow-hidden relative z-0 isolate">
      {/* Page header */}
      <div className="px-4 py-2.5 md:px-7 md:py-3.5 border-b border-[var(--border)] bg-[var(--surface)] shrink-0 flex items-center justify-between gap-2">
        <div className="min-w-0">
          <h1 className="text-base md:text-[1.2rem] font-extrabold text-[var(--text)] tracking-[-0.02em] mb-0.5">Park Map</h1>
          <p className="text-[11px] md:text-xs text-[var(--text-muted)] truncate">FR-GIS-01 · Patrol routes · Monitoring stations · Heritage sites · Citizen science clustering</p>
        </div>
        <div className="flex items-center gap-1.5 text-[10px] md:text-[0.65rem] font-bold text-[var(--teal)] uppercase tracking-[0.06em] shrink-0">
          <span style={{ width:'6px', height:'6px', borderRadius:'50%', background:'var(--teal)', display:'inline-block', animation:'livePulse 2s ease-in-out infinite' }} />
          Real-time
        </div>
      </div>
      {/* Map fills remaining height */}
      <div style={{ flex:1, overflow:'hidden', display:'flex', minHeight: 0, position: 'relative', isolation: 'isolate', zIndex: 0 }}>
        <MapLoader initialSidebarOpen={true} />
      </div>
    </div>
  )
}

