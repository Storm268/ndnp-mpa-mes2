import { NextResponse } from 'next/server'
import { createClient as createSupabaseAdmin } from '@supabase/supabase-js'
import { createClient } from '@/lib/supabase/server'
import { resolveEffectiveRole, type UserRole } from '@/lib/supabase/client'
import {
  createSeagrassSurvey,
  loadSeagrassSurveys,
  validateSeagrassSurveyInput,
} from '@/lib/ecological/seagrass-persistence'

export const dynamic = 'force-dynamic'

const ALLOWED_SUBMIT_ROLES: UserRole[] = [
  'system_admin',
  'park_manager',
  'harbour_master',
  'scientist',
  'ranger',
]

function getServiceClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !key) return null
  return createSupabaseAdmin(url, key)
}

export async function GET() {
  try {
    const supabase = await createClient()
    const {
      data: { user },
    } = await supabase.auth.getUser()
    if (!user) {
      return NextResponse.json({ error: 'Authentication required.' }, { status: 401 })
    }

    const db = getServiceClient() ?? supabase
    const surveys = await loadSeagrassSurveys(db, 40)
    return NextResponse.json({ surveys }, { headers: { 'Cache-Control': 'no-store' } })
  } catch (err) {
    console.error('GET /api/ecological/seagrass error:', err)
    return NextResponse.json(
      { error: 'Failed to load seagrass surveys.' },
      { status: 500 }
    )
  }
}

export async function POST(req: Request) {
  try {
    const supabase = await createClient()
    const {
      data: { user },
    } = await supabase.auth.getUser()
    if (!user) {
      return NextResponse.json({ error: 'Authentication required.' }, { status: 401 })
    }

    const { data: profile } = await supabase
      .from('profiles')
      .select('role')
      .eq('id', user.id)
      .maybeSingle()

    const role = resolveEffectiveRole(profile?.role, user.app_metadata)
    if (!ALLOWED_SUBMIT_ROLES.includes(role)) {
      return NextResponse.json(
        { error: 'Your role is not authorized to submit Seagrass Surveys.' },
        { status: 403 }
      )
    }

    const body = await req.json().catch(() => null)
    const validated = validateSeagrassSurveyInput(body)
    if (!validated.ok) {
      return NextResponse.json({ error: validated.error }, { status: 400 })
    }

    const db = getServiceClient() ?? supabase
    const result = await createSeagrassSurvey(db, validated.data, user.id)
    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: 500 })
    }

    return NextResponse.json({ survey: result.record }, { status: 201 })
  } catch (err) {
    console.error('POST /api/ecological/seagrass error:', err)
    return NextResponse.json(
      { error: 'Failed to save Seagrass Survey.' },
      { status: 500 }
    )
  }
}
