'use client'

import { PWAInstallButton } from '@/components/pwa/PWAInstallButton'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { createClient, type UserRole, ROLE_LABELS } from '@/lib/supabase/client'
import { signOutAndRedirect } from '@/lib/supabase/auth-helpers'
import { ThemeToggle } from '@/components/theme-toggle'
import { useState, useEffect, type ReactNode } from 'react'
import {
  Activity,
  Compass,
  Shield,
  Landmark,
  ClipboardList,
  Map as MapIcon,
  Bell,
  FileBarChart,
  Layers,
  ScrollText,
  Users,
  LogOut,
  LogIn,
  Sparkles,
  Menu,
  X,
} from 'lucide-react'

const ALL_STAFF: UserRole[] = ['system_admin', 'park_manager', 'scientist', 'ranger', 'read_only']
const MANAGERS: UserRole[] = ['system_admin', 'park_manager']

function NavLink({
  href,
  label,
  icon,
  active,
  badge,
  badgeCount,
  onClick,
}: {
  href: string
  label: string
  icon: ReactNode
  active: boolean
  badge?: boolean
  badgeCount?: number
  onClick?: () => void
}) {
  return (
    <Link
      href={href}
      onClick={onClick}
      className="flex items-center gap-2.5 px-3 min-h-[44px] md:min-h-[38px] rounded-[7px] mb-0.5 no-underline text-[0.84rem] md:text-[0.82rem] transition-colors relative"
      style={{
        fontWeight: active ? 600 : 400,
        color: active ? 'var(--teal-light)' : 'var(--text-dim)',
        background: active ? 'rgba(13,148,136,0.12)' : 'transparent',
      }}
    >
      <div className="relative shrink-0 flex items-center justify-center">
        {icon}
        {badge && badgeCount && badgeCount > 0 ? (
          <span
            style={{
              position: 'absolute',
              top: '-4px',
              right: '-4px',
              width: '7px',
              height: '7px',
              borderRadius: '50%',
              background: '#ef4444',
              border: '1px solid var(--surface)',
              animation: 'livePulse 2s ease-in-out infinite',
            }}
          />
        ) : null}
      </div>
      <span className="flex-1 truncate">{label}</span>
      {badge && badgeCount && badgeCount > 0 ? (
        <span
          style={{
            fontSize: '0.6rem',
            fontWeight: 800,
            background: '#ef4444',
            color: '#fff',
            borderRadius: '8px',
            padding: '1px 6px',
            flexShrink: 0,
            fontVariantNumeric: 'tabular-nums',
          }}
        >
          {badgeCount > 99 ? '99+' : badgeCount}
        </span>
      ) : null}
    </Link>
  )
}

function AdminLink({
  href,
  label,
  icon,
  active,
  onClick,
}: {
  href: string
  label: string
  icon: ReactNode
  active: boolean
  onClick?: () => void
}) {
  return (
    <Link
      href={href}
      onClick={onClick}
      className="flex items-center gap-2.5 px-3 min-h-[44px] md:min-h-[38px] rounded-[7px] mb-0.5 no-underline text-[0.84rem] md:text-[0.82rem] transition-colors"
      style={{
        fontWeight: active ? 600 : 400,
        color: active ? 'var(--teal-light)' : 'var(--text-dim)',
        background: active ? 'rgba(13,148,136,0.12)' : 'transparent',
      }}
    >
      <div className="shrink-0 flex items-center justify-center">{icon}</div>
      <span className="flex-1 truncate">{label}</span>
      <span
        style={{
          fontSize: '0.55rem',
          fontWeight: 700,
          padding: '1px 4px',
          borderRadius: '2px',
          background: 'rgba(239,68,68,0.12)',
          border: '1px solid rgba(239,68,68,0.3)',
          color: '#ef4444',
          flexShrink: 0,
        }}
      >
        ADMIN
      </span>
    </Link>
  )
}

function SidebarContent({
  role,
  fullName,
  isAuthenticated,
  unreadCount,
  signingOut,
  onSignOut,
  onNavigate,
  onCloseMobile,
}: {
  role: UserRole
  fullName: string | null
  isAuthenticated: boolean
  unreadCount: number
  signingOut: boolean
  onSignOut: () => void
  onNavigate?: () => void
  onCloseMobile?: () => void
}) {
  const pathname = usePathname()

  return (
    <>
      {/* Brand */}
      <div
        className="px-4 pt-5 pb-4 flex items-center justify-between gap-2"
        style={{ borderBottom: '1px solid var(--border)' }}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <div
            style={{
              width: '34px',
              height: '34px',
              background: 'rgba(13,148,136,0.15)',
              border: '1px solid rgba(13,148,136,0.35)',
              borderRadius: '8px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            <Sparkles size={18} color="#0d9488" />
          </div>
          <div className="min-w-0">
            <div
              className="truncate"
              style={{
                fontSize: '0.75rem',
                fontWeight: 800,
                color: 'var(--text)',
                letterSpacing: '-0.01em',
                lineHeight: 1.2,
              }}
            >
              NDNP MPA-MES
            </div>
            <div
              className="truncate"
              style={{ fontSize: '0.6rem', color: 'var(--text-muted)', letterSpacing: '0.02em' }}
            >
              Field Operations Portal
            </div>
          </div>
        </div>

        {onCloseMobile && (
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Close navigation menu"
            className="md:hidden min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg cursor-pointer"
            style={{
              background: 'var(--surface2)',
              border: '1px solid var(--border)',
              color: 'var(--text-dim)',
            }}
          >
            <X size={18} />
          </button>
        )}
      </div>

      {/* Nav */}
      <nav className="flex-1 px-2.5 py-3 overflow-y-auto">
        {role === 'citizen' && (
          <>
            <div
              style={{
                fontSize: '0.6rem',
                fontWeight: 700,
                letterSpacing: '0.08em',
                textTransform: 'uppercase',
                color: 'var(--text-muted)',
                padding: '0 6px',
                marginBottom: '6px',
              }}
            >
              Citizen Stewardship
            </div>
            <NavLink
              href="/dashboard/citizen"
              label="Citizen Portal"
              icon={<Sparkles size={16} />}
              active={pathname.startsWith('/dashboard/citizen')}
              onClick={onNavigate}
            />
            <NavLink
              href="/dashboard/citizen?tab=reports"
              label={isAuthenticated ? 'Report Status' : 'Check Report Status'}
              icon={<ClipboardList size={16} />}
              active={false}
              onClick={onNavigate}
            />
            <NavLink
              href="/report"
              label="Report Sighting / Hazard"
              icon={<Shield size={16} />}
              active={pathname.startsWith('/report')}
              onClick={onNavigate}
            />
          </>
        )}

        {ALL_STAFF.includes(role) && (
          <>
            <div
              style={{
                fontSize: '0.6rem',
                fontWeight: 700,
                letterSpacing: '0.08em',
                textTransform: 'uppercase',
                color: 'var(--text-muted)',
                padding: '0 6px',
                marginBottom: '6px',
              }}
            >
              Dashboards
            </div>
            <NavLink
              href="/dashboard/operational"
              label="Operational"
              icon={<Activity size={16} />}
              active={pathname.startsWith('/dashboard/operational')}
              onClick={onNavigate}
            />
            {['system_admin', 'park_manager', 'scientist'].includes(role) && (
              <NavLink
                href="/dashboard/ecological"
                label="Ecological"
                icon={<Compass size={16} />}
                active={pathname.startsWith('/dashboard/ecological')}
                onClick={onNavigate}
              />
            )}
            {['system_admin', 'park_manager', 'ranger', 'scientist'].includes(role) && (
              <NavLink
                href="/dashboard/patrol"
                label="Patrol & Incidents"
                icon={<Shield size={16} />}
                active={pathname.startsWith('/dashboard/patrol')}
                onClick={onNavigate}
              />
            )}
            {['system_admin', 'park_manager', 'scientist', 'ranger'].includes(role) && (
              <NavLink
                href="/dashboard/heritage"
                label="Heritage Condition"
                icon={<Landmark size={16} />}
                active={pathname.startsWith('/dashboard/heritage')}
                onClick={onNavigate}
              />
            )}
            <NavLink
              href="/dashboard/forms"
              label="Data Collection"
              icon={<ClipboardList size={16} />}
              active={pathname.startsWith('/dashboard/forms')}
              onClick={onNavigate}
            />
            <NavLink
              href="/dashboard/maps"
              label="Park Map"
              icon={<MapIcon size={16} />}
              active={pathname.startsWith('/dashboard/maps')}
              onClick={onNavigate}
            />

            {/* Community & Citizen Section for Staff */}
            <div style={{ marginTop: '10px', paddingTop: '10px', borderTop: '1px solid var(--border)' }}>
              <div
                style={{
                  fontSize: '0.6rem',
                  fontWeight: 700,
                  letterSpacing: '0.08em',
                  textTransform: 'uppercase',
                  color: 'var(--text-muted)',
                  padding: '0 6px',
                  marginBottom: '4px',
                }}
              >
                Citizen Stewardship
              </div>
              <NavLink
                href="/dashboard/citizen"
                label="Citizen Portal"
                icon={<Sparkles size={16} />}
                active={pathname.startsWith('/dashboard/citizen')}
                onClick={onNavigate}
              />
            </div>
          </>
        )}

        {/* Management section */}
        {MANAGERS.includes(role) && (
          <div style={{ marginTop: '10px', paddingTop: '10px', borderTop: '1px solid var(--border)' }}>
            <div
              style={{
                fontSize: '0.6rem',
                fontWeight: 700,
                letterSpacing: '0.08em',
                textTransform: 'uppercase',
                color: 'var(--text-muted)',
                padding: '0 6px',
                marginBottom: '4px',
              }}
            >
              Management
            </div>

            <NavLink
              href="/dashboard/alerts"
              label="Alerts"
              icon={<Bell size={16} />}
              active={pathname.startsWith('/dashboard/alerts')}
              badge
              badgeCount={unreadCount}
              onClick={onNavigate}
            />
            <NavLink
              href="/dashboard/reports"
              label="Reports"
              icon={<FileBarChart size={16} />}
              active={pathname.startsWith('/dashboard/reports')}
              onClick={onNavigate}
            />

            <NavLink
              href="/dashboard/admin/layers"
              label="GIS Layers"
              icon={<Layers size={16} />}
              active={pathname.startsWith('/dashboard/admin/layers')}
              onClick={onNavigate}
            />

            {role === 'system_admin' && (
              <>
                <AdminLink
                  href="/dashboard/audit"
                  label="Audit Log"
                  icon={<ScrollText size={16} />}
                  active={pathname.startsWith('/dashboard/audit')}
                  onClick={onNavigate}
                />
                <AdminLink
                  href="/dashboard/admin/users"
                  label="User Management"
                  icon={<Users size={16} />}
                  active={pathname.startsWith('/dashboard/admin/users')}
                  onClick={onNavigate}
                />
              </>
            )}
          </div>
        )}
      </nav>

      {/* User info + sign out */}
      <div className="px-2.5 py-3" style={{ borderTop: '1px solid var(--border)' }}>
        {isAuthenticated ? (
          <>
            <div
              style={{
                padding: '6px 10px',
                marginBottom: '6px',
                background: 'var(--surface2)',
                borderRadius: '7px',
                border: '1px solid var(--border)',
              }}
            >
              <div
                style={{
                  fontSize: '0.78rem',
                  fontWeight: 600,
                  color: 'var(--text)',
                  marginBottom: '2px',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                }}
              >
                {fullName ?? 'User'}
              </div>
              <div
                style={{
                  fontSize: '0.65rem',
                  color: 'var(--teal)',
                  fontWeight: 600,
                  textTransform: 'uppercase',
                  letterSpacing: '0.04em',
                }}
              >
                {ROLE_LABELS[role]}
              </div>
            </div>
            <PWAInstallButton variant="sidebar" />
            <button
              onClick={onSignOut}
              disabled={signingOut}
              className="w-full flex items-center gap-2 px-2.5 min-h-[44px] md:min-h-[36px] rounded-[7px] border-none bg-transparent cursor-pointer transition-colors"
              style={{ color: 'var(--text-muted)', fontSize: '0.82rem' }}
            >
              <LogOut size={15} />
              <span>{signingOut ? 'Signing out...' : 'Sign Out'}</span>
            </button>
          </>
        ) : (
          <div className="flex flex-col gap-2">
            <PWAInstallButton variant="sidebar" />
            <Link
              href="/login"
              onClick={onNavigate}
              className="w-full flex items-center justify-center gap-2 px-3 min-h-[44px] rounded-lg no-underline font-semibold text-[0.82rem]"
              style={{
                background: 'linear-gradient(135deg, #00bcd4, #0077a8)',
                color: '#ffffff',
              }}
            >
              <LogIn size={15} />
              <span>Citizen &amp; Staff Sign In</span>
            </Link>
          </div>
        )}
      </div>
    </>
  )
}

export function Sidebar({
  role,
  fullName,
  isAuthenticated = true,
  children,
}: {
  role: UserRole
  fullName: string | null
  isAuthenticated?: boolean
  children?: ReactNode
}) {
  const pathname = usePathname()
  const [signingOut, setSigningOut] = useState(false)
  const [unreadCount, setUnreadCount] = useState(0)
  const [mobileOpen, setMobileOpen] = useState(false)

  useEffect(() => {
    setMobileOpen(false)
  }, [pathname])

  useEffect(() => {
    if (!mobileOpen) return
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileOpen(false)
    }
    window.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = prev
      window.removeEventListener('keydown', onKey)
    }
  }, [mobileOpen])

  useEffect(() => {
    if (!MANAGERS.includes(role)) return
    const sb = createClient()
    async function fetchCount() {
      const { count } = await sb
        .from('alerts')
        .select('*', { count: 'exact', head: true })
        .eq('is_read', false)
      setUnreadCount(count ?? 0)
    }
    fetchCount()
    const ch = sb
      .channel('sidebar-alert-count')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'alerts' }, () => {
        fetchCount()
      })
      .subscribe()
    return () => {
      sb.removeChannel(ch)
    }
  }, [role])

  async function handleSignOut() {
    setSigningOut(true)
    await signOutAndRedirect('/')
  }

  const isStaff = ALL_STAFF.includes(role)
  const staffQuickTabs = [
    {
      href: '/dashboard/operational',
      label: 'Ops',
      icon: Activity,
      active: pathname.startsWith('/dashboard/operational'),
    },
    ['system_admin', 'park_manager', 'ranger', 'scientist'].includes(role)
      ? {
          href: '/dashboard/patrol',
          label: 'Patrol',
          icon: Shield,
          active: pathname.startsWith('/dashboard/patrol'),
        }
      : {
          href: '/dashboard/ecological',
          label: 'Eco',
          icon: Compass,
          active: pathname.startsWith('/dashboard/ecological'),
        },
    {
      href: '/dashboard/forms',
      label: 'Forms',
      icon: ClipboardList,
      active: pathname.startsWith('/dashboard/forms'),
    },
    {
      href: '/dashboard/maps',
      label: 'Map',
      icon: MapIcon,
      active: pathname.startsWith('/dashboard/maps'),
    },
  ]

  const citizenQuickTabs = [
    {
      href: '/dashboard/citizen',
      label: 'Portal',
      icon: Sparkles,
      active: pathname === '/dashboard/citizen',
    },
    {
      href: '/dashboard/citizen?tab=reports',
      label: isAuthenticated ? 'Reports' : 'Status',
      icon: ClipboardList,
      active: false,
    },
    {
      href: '/report',
      label: 'Report',
      icon: Shield,
      active: pathname.startsWith('/report'),
    },
  ]

  return (
    <div
      className="flex min-h-screen w-full"
      style={{ background: 'var(--bg)', color: 'var(--text)' }}
    >
      {/* Desktop Persistent Sidebar */}
      <aside
        className="hidden md:flex flex-col shrink-0 sticky top-0 h-screen w-[240px] z-[1200]"
        style={{ background: 'var(--surface)', borderRight: '1px solid var(--border)' }}
      >
        <SidebarContent
          role={role}
          fullName={fullName}
          isAuthenticated={isAuthenticated}
          unreadCount={unreadCount}
          signingOut={signingOut}
          onSignOut={handleSignOut}
        />
      </aside>

      {/* Mobile Slide-Out Drawer */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-[1500] md:hidden flex"
          role="dialog"
          aria-modal="true"
          aria-label="Navigation Menu"
        >
          <div
            className="fixed inset-0 bg-black/60 backdrop-blur-xs"
            onClick={() => setMobileOpen(false)}
          />
          <aside
            className="relative z-10 w-[280px] max-w-[85vw] h-full flex flex-col overflow-hidden shadow-2xl"
            style={{ background: 'var(--surface)', borderRight: '1px solid var(--border)' }}
          >
            <SidebarContent
              role={role}
              fullName={fullName}
              isAuthenticated={isAuthenticated}
              unreadCount={unreadCount}
              signingOut={signingOut}
              onSignOut={handleSignOut}
              onNavigate={() => setMobileOpen(false)}
              onCloseMobile={() => setMobileOpen(false)}
            />
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <main className="flex-1 flex flex-col min-w-0">
        {/* Top Operations Header Bar (48px mobile -> 52px desktop) */}
        <header
          className="h-12 md:h-[52px] px-3 sm:px-5 md:px-6 flex items-center justify-between gap-3 shrink-0 sticky top-0 z-[1250]"
          style={{
            borderBottom: '1px solid var(--border)',
            background: 'var(--header-bg)',
            backdropFilter: 'blur(10px)',
          }}
        >
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
              className="md:hidden min-h-[44px] min-w-[44px] -ml-1.5 flex items-center justify-center rounded-lg relative cursor-pointer"
              style={{
                background: 'transparent',
                border: 'none',
                color: 'var(--text)',
              }}
            >
              <Menu size={20} />
              {MANAGERS.includes(role) && unreadCount > 0 && (
                <span
                  style={{
                    position: 'absolute',
                    top: '9px',
                    right: '9px',
                    width: '7px',
                    height: '7px',
                    borderRadius: '50%',
                    background: '#ef4444',
                    border: '1px solid var(--surface)',
                  }}
                />
              )}
            </button>
            <span
              className="truncate whitespace-nowrap"
              style={{
                fontSize: '0.84rem',
                fontWeight: 700,
                color: 'var(--text)',
                letterSpacing: '-0.01em',
              }}
            >
              {isStaff ? 'NDNP Operations Hub' : 'NDNP Citizen Portal'}
            </span>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <span
              className="hidden sm:inline"
              style={{ fontSize: '0.72rem', fontWeight: 600, color: 'var(--text-muted)' }}
            >
              Appearance:
            </span>
            <ThemeToggle />
          </div>
        </header>

        {/* Scrollable Content + bottom bar clearance on mobile */}
        <div className="flex-1 pb-16 md:pb-0 min-w-0 relative z-0">{children}</div>
      </main>

      {/* Mobile Fixed Bottom Quick Bar (<768px) */}
      <nav
        aria-label="Mobile quick navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-[1300] pb-safe"
        style={{
          background: 'var(--header-bg)',
          backdropFilter: 'blur(12px)',
          borderTop: '1px solid var(--border)',
        }}
      >
        <div
          className={`grid ${isStaff ? 'grid-cols-5' : 'grid-cols-4'} items-center h-[52px]`}
        >
          {(isStaff ? staffQuickTabs : citizenQuickTabs).map((item) => {
            const Icon = item.icon
            return (
              <Link
                key={item.href}
                href={item.href}
                className="flex flex-col items-center justify-center min-h-[44px] no-underline px-1"
                style={{
                  color: item.active ? 'var(--teal-light)' : 'var(--text-dim)',
                }}
              >
                <Icon size={19} strokeWidth={item.active ? 2.4 : 1.9} />
                <span
                  className="text-[10px] mt-0.5 whitespace-nowrap truncate max-w-full"
                  style={{ fontWeight: item.active ? 700 : 500, letterSpacing: '-0.01em' }}
                >
                  {item.label}
                </span>
              </Link>
            )
          })}

          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            className="flex flex-col items-center justify-center min-h-[44px] bg-transparent border-none cursor-pointer px-1 relative"
            style={{ color: mobileOpen ? 'var(--teal-light)' : 'var(--text-dim)' }}
          >
            <div className="relative flex items-center justify-center">
              <Menu size={19} strokeWidth={1.9} />
              {MANAGERS.includes(role) && unreadCount > 0 && (
                <span
                  style={{
                    position: 'absolute',
                    top: '-2px',
                    right: '-4px',
                    width: '7px',
                    height: '7px',
                    borderRadius: '50%',
                    background: '#ef4444',
                    border: '1px solid var(--surface)',
                  }}
                />
              )}
            </div>
            <span className="text-[10px] mt-0.5 whitespace-nowrap font-medium">Menu</span>
          </button>
        </div>
      </nav>

      <style>{`@keyframes livePulse { 0%,100%{opacity:.5} 50%{opacity:1} }`}</style>
    </div>
  )
}
