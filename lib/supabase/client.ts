import { createBrowserClient } from '@supabase/ssr'

export function createClient() {
  return createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  )
}

export type UserRole =
  | 'system_admin'
  | 'park_manager'
  | 'harbour_master'
  | 'scientist'
  | 'ranger'
  | 'read_only'
  | 'visitor'
  | 'citizen'

export type DatabaseUserRole = Exclude<UserRole, 'harbour_master'>

export interface Profile {
  id: string
  role: UserRole
  full_name: string | null
  email: string | null
  phone: string | null
  nationality: string | null
  is_active: boolean
}

export const ROLE_LABELS: Record<UserRole, string> = {
  system_admin: 'System Admin',
  park_manager: 'Park Manager',
  harbour_master: 'Harbour Master',
  scientist: 'Scientist / Heritage Officer',
  ranger: 'Ranger',
  read_only: 'Read-Only Stakeholder',
  visitor: 'Visitor',
  citizen: 'Citizen / Resident',
}

export const ROLE_HOME: Record<UserRole, string> = {
  system_admin: '/dashboard/operational',
  park_manager: '/dashboard/operational',
  harbour_master: '/dashboard/operational',
  scientist: '/dashboard/ecological',
  ranger: '/dashboard/patrol',
  read_only: '/dashboard/operational',
  visitor: '/dashboard/operational',
  citizen: '/dashboard/citizen',
}

// Staff roles that access the full dashboard
export const STAFF_ROLES: UserRole[] = [
  'system_admin', 'park_manager', 'harbour_master', 'scientist', 'ranger', 'read_only', 'visitor'
]

export const MANAGER_ROLES: UserRole[] = ['system_admin', 'park_manager', 'harbour_master']

export const VALID_USER_ROLES = new Set<UserRole>([
  'system_admin',
  'park_manager',
  'harbour_master',
  'scientist',
  'ranger',
  'read_only',
  'visitor',
  'citizen',
])

export function isValidUserRole(role: unknown): role is UserRole {
  return typeof role === 'string' && VALID_USER_ROLES.has(role as UserRole)
}

/**
 * Maps application roles to live Postgres public.user_role enum values.
 * Harbour Master receives manager-level DB/RLS access (`park_manager`) while
 * retaining its distinct `harbour_master` identity via server-controlled Auth app_metadata.
 */
export function toDatabaseRole(role: UserRole): DatabaseUserRole {
  return role === 'harbour_master' ? 'park_manager' : role
}

/**
 * Resolves the effective application role from the DB `profiles.role` column
 * combined with server-only Supabase Auth `app_metadata.app_role`.
 */
export function resolveEffectiveRole(
  dbRole: string | null | undefined,
  appMetadata?: Record<string, unknown> | null
): UserRole {
  if (dbRole === 'harbour_master') return 'harbour_master'
  if (dbRole === 'park_manager' && appMetadata?.app_role === 'harbour_master') {
    return 'harbour_master'
  }
  if (isValidUserRole(dbRole)) return dbRole
  return 'citizen'
}


