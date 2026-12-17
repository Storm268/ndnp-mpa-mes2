import { NextRequest, NextResponse } from 'next/server'
import { createClient as createServerClient } from '@/lib/supabase/server'
import { createClient as createSupabaseAdmin } from '@supabase/supabase-js'

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const MIN_PASSWORD_LENGTH = 8
const MAX_PASSWORD_LENGTH = 128

const NO_STORE_HEADERS = {
  'Cache-Control': 'no-store, no-cache, must-revalidate',
}

export async function POST(request: NextRequest) {
  try {
    // Verify caller session
    const supabase = await createServerClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) {
      return NextResponse.json(
        { error: 'Unauthorized' },
        { status: 401, headers: NO_STORE_HEADERS }
      )
    }

    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY
    if (!supabaseUrl || !serviceKey) {
      return NextResponse.json(
        { error: 'Server authentication service is not configured' },
        { status: 500, headers: NO_STORE_HEADERS }
      )
    }

    const adminClient = createSupabaseAdmin(supabaseUrl, serviceKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    })

    // Enforce strict system_admin authorization on the server
    const { data: callerProfile, error: callerProfileError } = await adminClient
      .from('profiles')
      .select('role, email, is_active')
      .eq('id', user.id)
      .single()

    if (callerProfileError || callerProfile?.role !== 'system_admin' || callerProfile?.is_active === false) {
      return NextResponse.json(
        { error: 'Forbidden — system_admin only' },
        { status: 403, headers: NO_STORE_HEADERS }
      )
    }

    // Parse and validate request body
    let body: { user_id?: unknown; new_password?: unknown }
    try {
      body = await request.json()
    } catch {
      return NextResponse.json(
        { error: 'Invalid JSON request body' },
        { status: 400, headers: NO_STORE_HEADERS }
      )
    }

    const userId = typeof body?.user_id === 'string' ? body.user_id.trim() : ''
    const newPassword = typeof body?.new_password === 'string' ? body.new_password : ''

    if (!userId || !UUID_REGEX.test(userId)) {
      return NextResponse.json(
        { error: 'A valid user_id is required' },
        { status: 400, headers: NO_STORE_HEADERS }
      )
    }

    if (
      newPassword.length < MIN_PASSWORD_LENGTH ||
      newPassword.length > MAX_PASSWORD_LENGTH ||
      newPassword.trim().length < MIN_PASSWORD_LENGTH
    ) {
      return NextResponse.json(
        { error: `Password must be between ${MIN_PASSWORD_LENGTH} and ${MAX_PASSWORD_LENGTH} characters` },
        { status: 400, headers: NO_STORE_HEADERS }
      )
    }

    // Confirm target account exists before resetting
    const { data: targetAuthData, error: targetLookupError } =
      await adminClient.auth.admin.getUserById(userId)

    if (targetLookupError || !targetAuthData?.user) {
      return NextResponse.json(
        { error: 'Target user account not found' },
        { status: 404, headers: NO_STORE_HEADERS }
      )
    }

    const { data: targetProfile } = await adminClient
      .from('profiles')
      .select('email, full_name, role')
      .eq('id', userId)
      .maybeSingle()

    // Perform privileged password reset via Supabase Auth Admin API
    const { error: updateError } = await adminClient.auth.admin.updateUserById(userId, {
      password: newPassword,
    })

    if (updateError) {
      return NextResponse.json(
        { error: updateError.message || 'Failed to update account password' },
        { status: 400, headers: NO_STORE_HEADERS }
      )
    }

    const targetEmail = targetProfile?.email ?? targetAuthData.user.email ?? null

    // Record immutable audit trail without ever storing or logging the password
    try {
      await adminClient.from('audit_log').insert({
        user_id: user.id,
        user_email: user.email ?? callerProfile.email ?? null,
        user_role: callerProfile.role,
        action_type: 'password_change',
        table_name: 'profiles',
        record_id: userId,
        after_value: {
          event_type: 'admin_password_reset',
          target_user_id: userId,
          target_email: targetEmail,
          target_full_name: targetProfile?.full_name ?? null,
          target_role: targetProfile?.role ?? null,
          reset_by_admin: true,
          description: `Administrator reset password for ${targetEmail ?? userId}`,
        },
        ip_address: request.headers.get('x-forwarded-for') || null,
      })
    } catch {
      // Non-blocking audit log failure
    }

    return NextResponse.json(
      {
        success: true,
        message: 'Account password has been reset successfully.',
      },
      { headers: NO_STORE_HEADERS }
    )
  } catch (err) {
    console.error('admin reset-password error:', err instanceof Error ? err.message : 'Unexpected error')
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500, headers: NO_STORE_HEADERS }
    )
  }
}
