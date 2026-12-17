'use client'

import { PWAInstallButton } from '@/components/pwa/PWAInstallButton'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { createClient, type UserRole, ROLE_LABELS } from '@/lib/supabase/client'
import { signOutAndRedirect } from '@/lib/supabase/auth-helpers'
import { useDevice } from '@/lib/device'
import { useState, useEffect } from 'react'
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
  Sparkles,
  X,
  Menu,
} from 'lucide-react'

const ALL_STAFF: UserRole[] = ['system_admin', 'park_manager', 'harbour_master', 'scientist', 'ranger', 'read_only']
const MANAGERS: UserRole[] = ['system_admin', 'park_manager', 'harbour_master']

function NavLink({
  href,
  label,
  icon,
  active,
  badge,
  badgeCount,
  onNavigate,
  compact = false,
}: {
  href: string
  label: string
  icon: React.ReactNode
  active: boolean
  badge?: boolean
  badgeCount?: number
  onNavigate?: () => void
  compact?: boolean
}) {
  return (
    <Link
      href={href}
      onClick={onNavigate}
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: '9px',
        padding: compact ? '10px 12px' : '8px 10px',
        minHeight: compact ? '44px' : undefined,
        borderRadius: '7px',
        marginBottom: '2px',
        textDecoration: 'none',
        fontSize: '0.82rem',
        fontWeight: active ? 600 : 400,
        color: active ? 'var(--teal-light)' : 'var(--text-dim)',
        background: active ? 'rgba(13,148,136,0.12)' : 'transparent',
        transition: 'all 150ms',
        cursor: 'pointer',
        position: 'relative',
      }}
    >
      <div style={{ position: 'relative', flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        {icon}
        {badge && !!badgeCount && badgeCount > 0 && (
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
        )}
      </div>
      <span style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{label}</span>
      {badge && !!badgeCount && badgeCount > 0 && (
        <span
          style={{
            fontSize: '0.6rem',
            fontWeight: 800,
            background: '#ef4444',
            color: '#fff',
            borderRadius: '8px',
            padding: '1px 6px',
            flexShrink: 0,
          }}
        >
          {badgeCount > 99 ? '99+' : badgeCount}
        </span>
      )}
    </Link>
  )
}

function AdminLink({
  href,
  label,
  icon,
  active,
  onNavigate,
  compact = false,
}: {
  href: string
  label: string
  icon: React.ReactNode
  active: boolean
  onNavigate?: () => void
  compact?: boolean
}) {
  return (
    <Link
      href={href}
      onClick={onNavigate}
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: '9px',
        padding: compact ? '10px 12px' : '8px 10px',
        minHeight: compact ? '44px' : undefined,
        borderRadius: '7px',
        marginBottom: '2px',
        textDecoration: 'none',
        fontSize: '0.82rem',
        fontWeight: active ? 600 : 400,
        color: active ? 'var(--teal-light)' : 'var(--text-dim)',
        background: active ? 'rgba(13,148,136,0.12)' : 'transparent',
        transition: 'all 150ms',
        cursor: 'pointer',
      }}
    >
      <div style={{ flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{icon}</div>
      <span style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{label}</span>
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

export interface SidebarProps {
  role: UserRole
  fullName: string | null
  drawerOpen?: boolean
  onCloseDrawer?: () => void
  onOpenDrawer?: () => void
}

export function Sidebar({ role, fullName, drawerOpen = false, onCloseDrawer, onOpenDrawer }: SidebarProps) {
  const pathname = usePathname()
  const { isPhone, isTablet, orientation } = useDevice()
  const [signingOut, setSigningOut] = useState(false)
  const [unreadCount, setUnreadCount] = useState(0)

  const useDrawerShell = isPhone || (isTablet && orientation === 'portrait')

  useEffect(() => {
    if (!MANAGERS.includes(role)) return
    const sb = createClient()
    async function fetchCount() {
      const { count } = await sb.from('alerts').select('*', { count: 'exact', head: true }).eq('is_read', false)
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

  useEffect(() => {
    if (useDrawerShell && drawerOpen && onCloseDrawer) {
      onCloseDrawer()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname])

  useEffect(() => {
    if (!drawerOpen) return
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCloseDrawer?.()
    }
    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  }, [drawerOpen, onCloseDrawer])

  async function handleSignOut() {
    setSigningOut(true)
    await signOutAndRedirect('/')
  }

  const navContent = (isDrawer: boolean) => (
    <>
      {/* Brand */}
      <div
        style={{
          padding: isDrawer ? '16px' : '20px 16px 16px',
          borderBottom: '1px solid var(--border)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '10px',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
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
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: '0.75rem', fontWeight: 800, color: 'var(--text)', letterSpacing: '-0.01em', lineHeight: 1.2 }}>
              NDNP MPA-MES
            </div>
            <div style={{ fontSize: '0.6rem', color: 'var(--text-muted)', letterSpacing: '0.02em' }}>
              Field Operations Portal
            </div>
          </div>
        </div>
        {isDrawer && (
          <button
            type="button"
            onClick={onCloseDrawer}
            aria-label="Close navigation menu"
            style={{
              width: '40px',
              height: '40px',
              borderRadius: '8px',
              border: '1px solid var(--border)',
              background: 'var(--surface2)',
              color: 'var(--text-dim)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
              flexShrink: 0,
            }}
          >
            <X size={18} />
          </button>
        )}
      </div>

      {/* Nav */}
      <nav style={{ flex: 1, padding: '12px 10px', overflowY: 'auto' }}>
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
              onNavigate={isDrawer ? onCloseDrawer : undefined}
              compact={isDrawer}
            />
            <NavLink
              href="/dashboard/citizen?tab=reports"
              label="Report Status"
              icon={<ClipboardList size={16} />}
              active={false}
              onNavigate={isDrawer ? onCloseDrawer : undefined}
              compact={isDrawer}
            />
            <NavLink
              href="/report"
              label="Report Sighting / Hazard"
              icon={<Shield size={16} />}
              active={pathname.startsWith('/report')}
              onNavigate={isDrawer ? onCloseDrawer : undefined}
              compact={isDrawer}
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
              onNavigate={isDrawer ? onCloseDrawer : undefined}
              compact={isDrawer}
            />
            {['system_admin', 'park_manager', 'harbour_master', 'scientist'].includes(role) && (
              <NavLink
                href="/dashboard/ecological"
                label="Ecological"
                icon={<Compass size={16} />}
                active={pathname.startsWith('/dashboard/ecological')}
                onNavigate={isDrawer ? onCloseDrawer : undefined}
                compact={isDrawer}
              />
            )}
            {['system_admin', 'park_manager', 'harbour_master', 'ranger', 'scientist'].includes(role) && (
              <NavLink
                href="/dashboard/patrol"
                label="Patrol & Incidents"
                icon={<Shield size={16} />}
                active={pathname.startsWith('/dashboard/patrol')}
                onNavigate={isDrawer ? onCloseDrawer : undefined}
                compact={isDrawer}
              />
            )}
            {['system_admin', 'park_manager', 'harbour_master', 'scientist', 'ranger'].includes(role) && (
              <NavLink
                href="/dashboard/heritage"
                label="Heritage Condition"
                icon={<Landmark size={16} />}
                active={pathname.startsWith('/dashboard/heritage')}
                onNavigate={isDrawer ? onCloseDrawer : undefined}
                compact={isDrawer}
              />
            )}
            <NavLink
              href="/dashboard/forms"
              label="Data Collection"
              icon={<ClipboardList size={16} />}
              active={pathname.startsWith('/dashboard/forms')}
              onNavigate={isDrawer ? onCloseDrawer : undefined}
              compact={isDrawer}
            />
            <NavLink
              href="/dashboard/maps"
              label="Park Map"
              icon={<MapIcon size={16} />}
              active={pathname.startsWith('/dashboard/maps')}
              onNavigate={isDrawer ? onCloseDrawer : undefined}
              compact={isDrawer}
            />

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
                onNavigate={isDrawer ? onCloseDrawer : undefined}
                compact={isDrawer}
              />
            </div>
          </>
        )}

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
              onNavigate={isDrawer ? onCloseDrawer : undefined}
              compact={isDrawer}
            />
            <NavLink
              href="/dashboard/reports"
              label="Reports"
              icon={<FileBarChart size={16} />}
              active={pathname.startsWith('/dashboard/reports')}
              onNavigate={isDrawer ? onCloseDrawer : undefined}
              compact={isDrawer}
            />
            <NavLink
              href="/dashboard/admin/layers"
              label="GIS Layers"
              icon={<Layers size={16} />}
              active={pathname.startsWith('/dashboard/admin/layers')}
              onNavigate={isDrawer ? onCloseDrawer : undefined}
              compact={isDrawer}
            />

            {role === 'system_admin' && (
              <>
                <AdminLink
                  href="/dashboard/audit"
                  label="Audit Log"
                  icon={<ScrollText size={16} />}
                  active={pathname.startsWith('/dashboard/audit')}
                  onNavigate={isDrawer ? onCloseDrawer : undefined}
                  compact={isDrawer}
                />
                <AdminLink
                  href="/dashboard/admin/users"
                  label="User Management"
                  icon={<Users size={16} />}
                  active={pathname.startsWith('/dashboard/admin/users')}
                  onNavigate={isDrawer ? onCloseDrawer : undefined}
                  compact={isDrawer}
                />
              </>
            )}
          </div>
        )}
      </nav>

      {/* User info + sign out */}
      <div style={{ padding: '12px 10px', borderTop: '1px solid var(--border)' }} className={isDrawer ? 'pb-safe' : undefined}>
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
          <div style={{ fontSize: '0.65rem', color: role === 'harbour_master' ? '#6366f1' : 'var(--teal)', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em' }}>
            {ROLE_LABELS[role]}
          </div>
        </div>
        <PWAInstallButton variant="sidebar" />
        <button
          onClick={handleSignOut}
          disabled={signingOut}
          style={{
            width: '100%',
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            padding: isDrawer ? '10px 12px' : '7px 10px',
            minHeight: isDrawer ? '44px' : undefined,
            borderRadius: '7px',
            border: 'none',
            background: 'transparent',
            color: 'var(--text-muted)',
            fontSize: '0.78rem',
            cursor: 'pointer',
            transition: 'all 150ms',
          }}
          onMouseEnter={e => {
            e.currentTarget.style.background = 'rgba(239,68,68,0.08)'
            e.currentTarget.style.color = '#fca5a5'
          }}
          onMouseLeave={e => {
            e.currentTarget.style.background = 'transparent'
            e.currentTarget.style.color = 'var(--text-muted)'
          }}
        >
          <LogOut size={14} />
          {signingOut ? 'Signing out...' : 'Sign Out'}
        </button>
      </div>
    </>
  )

  const bottomQuickItems = (() => {
    if (role === 'citizen') {
      return [
        { href: '/dashboard/citizen', label: 'Portal', icon: <Sparkles size={17} />, match: '/dashboard/citizen' },
        { href: '/dashboard/citizen?tab=reports', label: 'Reports', icon: <ClipboardList size={17} />, match: '__reports__' },
        { href: '/report', label: 'Report+', icon: <Shield size={17} />, match: '/report' },
      ]
    }
    if (MANAGERS.includes(role)) {
      return [
        { href: '/dashboard/operational', label: 'Ops', icon: <Activity size={17} />, match: '/dashboard/operational' },
        { href: '/dashboard/maps', label: 'Map', icon: <MapIcon size={17} />, match: '/dashboard/maps' },
        { href: '/dashboard/forms', label: 'Forms', icon: <ClipboardList size={17} />, match: '/dashboard/forms' },
        { href: '/dashboard/alerts', label: 'Alerts', icon: <Bell size={17} />, match: '/dashboard/alerts', count: unreadCount },
      ]
    }
    if (role === 'ranger') {
      return [
        { href: '/dashboard/operational', label: 'Ops', icon: <Activity size={17} />, match: '/dashboard/operational' },
        { href: '/dashboard/patrol', label: 'Patrol', icon: <Shield size={17} />, match: '/dashboard/patrol' },
        { href: '/dashboard/forms', label: 'Forms', icon: <ClipboardList size={17} />, match: '/dashboard/forms' },
        { href: '/dashboard/maps', label: 'Map', icon: <MapIcon size={17} />, match: '/dashboard/maps' },
      ]
    }
    if (role === 'scientist') {
      return [
        { href: '/dashboard/operational', label: 'Ops', icon: <Activity size={17} />, match: '/dashboard/operational' },
        { href: '/dashboard/ecological', label: 'Ecol', icon: <Compass size={17} />, match: '/dashboard/ecological' },
        { href: '/dashboard/forms', label: 'Forms', icon: <ClipboardList size={17} />, match: '/dashboard/forms' },
        { href: '/dashboard/maps', label: 'Map', icon: <MapIcon size={17} />, match: '/dashboard/maps' },
      ]
    }
    return [
      { href: '/dashboard/operational', label: 'Ops', icon: <Activity size={17} />, match: '/dashboard/operational' },
      { href: '/dashboard/forms', label: 'Forms', icon: <ClipboardList size={17} />, match: '/dashboard/forms' },
      { href: '/dashboard/maps', label: 'Map', icon: <MapIcon size={17} />, match: '/dashboard/maps' },
      { href: '/dashboard/citizen', label: 'Portal', icon: <Sparkles size={17} />, match: '/dashboard/citizen' },
    ]
  })()

  return (
    <>
      {/* Persistent Desktop / Tablet-Landscape Sidebar */}
      {!useDrawerShell && (
        <aside
          style={{
            width: isTablet ? '212px' : '240px',
            minHeight: '100dvh',
            background: 'var(--surface)',
            borderRight: '1px solid var(--border)',
            display: 'flex',
            flexDirection: 'column',
            flexShrink: 0,
            position: 'sticky',
            top: 0,
            height: '100dvh',
            zIndex: 1200,
          }}
        >
          {navContent(false)}
        </aside>
      )}

      {/* Slide-out Drawer (Phone & Tablet Portrait) */}
      {useDrawerShell && drawerOpen && (
        <>
          <div
            onClick={onCloseDrawer}
            style={{
              position: 'fixed',
              inset: 0,
              background: 'rgba(2, 11, 20, 0.65)',
              backdropFilter: 'blur(4px)',
              zIndex: 1490,
            }}
          />
          <aside
            aria-label="Mobile Navigation Drawer"
            style={{
              position: 'fixed',
              top: 0,
              left: 0,
              bottom: 0,
              width: 'min(292px, 84vw)',
              background: 'var(--surface)',
              borderRight: '1px solid var(--border)',
              display: 'flex',
              flexDirection: 'column',
              zIndex: 1500,
              boxShadow: '8px 0 32px rgba(0, 0, 0, 0.45)',
            }}
          >
            {navContent(true)}
          </aside>
        </>
      )}

      {/* Mobile Bottom Quick Bar */}
      {isPhone && (
        <nav
          aria-label="Quick Navigation"
          className="pb-safe"
          style={{
            position: 'fixed',
            bottom: 0,
            left: 0,
            right: 0,
            zIndex: 1300,
            background: 'var(--header-bg)',
            backdropFilter: 'blur(12px)',
            borderTop: '1px solid var(--border)',
            display: 'grid',
            gridTemplateColumns: `repeat(${bottomQuickItems.length + 1}, minmax(0, 1fr))`,
            minHeight: '52px',
            paddingTop: '4px',
          }}
        >
          {bottomQuickItems.map(item => {
            const active = item.match !== '__reports__' && pathname.startsWith(item.match)
            const badgeCount = 'count' in item ? (item.count ?? 0) : 0
            return (
              <Link
                key={item.href}
                href={item.href}
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '2px',
                  minHeight: '44px',
                  minWidth: 0,
                  padding: '2px 4px',
                  textDecoration: 'none',
                  color: active ? 'var(--teal-light)' : 'var(--text-dim)',
                  fontSize: '0.64rem',
                  fontWeight: active ? 700 : 500,
                  position: 'relative',
                }}
              >
                <div style={{ position: 'relative', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  {item.icon}
                  {badgeCount > 0 && (
                    <span
                      style={{
                        position: 'absolute',
                        top: '-4px',
                        right: '-7px',
                        minWidth: '14px',
                        height: '14px',
                        borderRadius: '7px',
                        background: '#ef4444',
                        color: '#fff',
                        fontSize: '0.52rem',
                        fontWeight: 800,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        padding: '0 3px',
                      }}
                    >
                      {badgeCount > 9 ? '9+' : badgeCount}
                    </span>
                  )}
                </div>
                <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: '100%' }}>
                  {item.label}
                </span>
              </Link>
            )
          })}
          <button
            type="button"
            onClick={onOpenDrawer}
            style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '2px',
              minHeight: '44px',
              minWidth: 0,
              padding: '2px 4px',
              background: 'none',
              border: 'none',
              color: drawerOpen ? 'var(--teal-light)' : 'var(--text-dim)',
              fontSize: '0.64rem',
              fontWeight: drawerOpen ? 700 : 500,
              cursor: 'pointer',
              fontFamily: 'inherit',
            }}
          >
            <Menu size={17} />
            <span>Menu</span>
          </button>
        </nav>
      )}
    </>
  )
}
