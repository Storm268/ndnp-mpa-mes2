'use client'

import { useState } from 'react'
import { Menu } from 'lucide-react'
import { usePathname } from 'next/navigation'
import { Sidebar } from '@/components/nav/sidebar'
import { ThemeToggle } from '@/components/theme-toggle'
import { useDevice } from '@/lib/device'
import type { UserRole } from '@/lib/supabase/client'

export function DashboardShell({
  role,
  fullName,
  children,
}: {
  role: UserRole
  fullName: string | null
  children: React.ReactNode
}) {
  const [drawerOpen, setDrawerOpen] = useState(false)
  const { isPhone, isTablet, orientation } = useDevice()
  const pathname = usePathname()

  const showDrawerButton = isPhone || (isTablet && orientation === 'portrait')
  const isMapRoute = pathname.startsWith('/dashboard/maps')

  return (
    <div style={{ display: 'flex', minHeight: '100dvh', background: 'var(--bg)', color: 'var(--text)' }}>
      <Sidebar
        role={role}
        fullName={fullName}
        drawerOpen={drawerOpen}
        onCloseDrawer={() => setDrawerOpen(false)}
        onOpenDrawer={() => setDrawerOpen(true)}
      />

      <main
        style={{
          flex: 1,
          display: 'flex',
          flexDirection: 'column',
          minWidth: 0,
          minHeight: '100dvh',
        }}
      >
        {/* Top Operations Header Bar */}
        <header
          style={{
            height: isPhone ? '48px' : '52px',
            borderBottom: '1px solid var(--border)',
            background: 'var(--header-bg)',
            backdropFilter: 'blur(10px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: isPhone ? '0 12px' : isTablet ? '0 18px' : '0 24px',
            flexShrink: 0,
            position: 'sticky',
            top: 0,
            zIndex: 1250,
            gap: '8px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0 }}>
            {showDrawerButton && (
              <button
                type="button"
                onClick={() => setDrawerOpen(true)}
                aria-label="Open navigation menu"
                style={{
                  width: '40px',
                  height: '40px',
                  borderRadius: '8px',
                  border: '1px solid var(--border)',
                  background: 'var(--surface2)',
                  color: 'var(--text)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer',
                  flexShrink: 0,
                }}
              >
                <Menu size={18} />
              </button>
            )}
            <span
              style={{
                fontSize: isPhone ? '0.8rem' : '0.84rem',
                fontWeight: 700,
                color: 'var(--text)',
                letterSpacing: '-0.01em',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
              }}
            >
              {isPhone ? 'NDNP Operations' : 'NDNP Operations Hub'}
            </span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexShrink: 0 }}>
            {!isPhone && (
              <span style={{ fontSize: '0.72rem', fontWeight: 600, color: 'var(--text-muted)' }}>
                Appearance:
              </span>
            )}
            <ThemeToggle />
          </div>
        </header>

        <div
          style={{
            flex: 1,
            minWidth: 0,
            paddingBottom: isPhone && !isMapRoute ? '68px' : 0,
          }}
        >
          {children}
        </div>
      </main>
    </div>
  )
}
