import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import MapsPageClient from '@/components/map/MapsPageClient'

export default async function MapsPage() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  return <MapsPageClient />
}
