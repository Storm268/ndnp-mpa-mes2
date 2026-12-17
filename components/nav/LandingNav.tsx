'use client'

import { useState, useEffect } from 'react'
import Link from 'next/link'
import { Menu, X } from 'lucide-react'
import { ThemeToggle } from '@/components/theme-toggle'
import PWAInstallButton from '@/components/pwa/PWAInstallButton'
import { useDevice } from '@/lib/device'

export function LandingNav() {
  const { isPhone, isTablet, orientation } = useDevice()
  const [menuOpen, setMenuOpen] = useState(false)

  const compactMode = isPhone || (isTablet && orientation === 'portrait')

  useEffect(() => {
    if (!compactMode && menuOpen) setMenuOpen(false)
  }, [compactMode, menuOpen])

  return (
    <>
      <nav
        style={{
          borderBottom: '1px solid var(--border)',
          padding: isPhone ? '0 16px' : isTablet ? '0 20px' : '0 32px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          height: isPhone ? '56px' : '64px',
          position: 'sticky',
          top: 0,
          zIndex: 1250,
          background: 'var(--surface)',
          backdropFilter: 'blur(12px)',
          gap: '12px',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
          <div
            style={{
              width: '36px',
              height: '36px',
              borderRadius: '10px',
              background: 'linear-gradient(135deg, #00bcd4, #0077a8)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            <svg width="18" height="18" fill="none" viewBox="0 0 24 24" stroke="white" strokeWidth="2">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M3.055 11H5a2 2 0 012 2v1a2 2 0 002 2 2 2 0 012 2v2.945M8 3.935V5.5A2.5 2.5 0 0010.5 8h.5a2 2 0 012 2 2 2 0 104 0 2 2 0 012-2h1.064M15 20.488V18a2 2 0 012-2h3.064"
              />
            </svg>
          </div>
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: '13px', fontWeight: '700', color: 'var(--text)', letterSpacing: '-0.2px', whiteSpace: 'nowrap' }}>
              NDNP Marine Park
            </div>
            {!isPhone && (
              <div style={{ fontSize: '10px', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.8px' }}>
                Caribbean Protected Area
              </div>
            )}
          </div>
        </div>

        {compactMode ? (
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <ThemeToggle />
            <button
              type="button"
              onClick={() => setMenuOpen(o => !o)}
              aria-label={menuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              style={{
                width: '44px',
                height: '44px',
                borderRadius: '8px',
                border: '1px solid var(--border)',
                background: 'var(--surface2)',
                color: 'var(--text)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
              }}
            >
              {menuOpen ? <X size={20} /> : <Menu size={20} />}
            </button>
          </div>
        ) : (
          <div style={{ display: 'flex', gap: isTablet ? '8px' : '12px', alignItems: 'center', flexWrap: 'wrap', justifyContent: 'flex-end' }}>
            <PWAInstallButton variant="header" />
            <ThemeToggle />
            <Link
              href="/dashboard/citizen"
              style={{
                padding: '8px 14px',
                border: '1px solid rgba(0,188,212,0.5)',
                borderRadius: '8px',
                color: '#fff',
                fontSize: '13px',
                fontWeight: '700',
                textDecoration: 'none',
                background: 'linear-gradient(135deg, #00bcd4, #0077a8)',
                boxShadow: '0 2px 10px rgba(0,188,212,0.25)',
                whiteSpace: 'nowrap',
              }}
            >
              Citizen Portal
            </Link>
            <Link
              href="/report"
              style={{
                padding: '8px 14px',
                border: '1px solid rgba(239,68,68,0.4)',
                borderRadius: '8px',
                color: '#f87171',
                fontSize: '13px',
                fontWeight: '600',
                textDecoration: 'none',
                background: 'rgba(239,68,68,0.08)',
                whiteSpace: 'nowrap',
              }}
            >
              Report Incident
            </Link>
            <Link
              href="/register"
              style={{
                padding: '8px 14px',
                border: '1px solid var(--border)',
                borderRadius: '8px',
                color: 'var(--text)',
                fontSize: '13px',
                fontWeight: '600',
                textDecoration: 'none',
                background: 'var(--surface2)',
                whiteSpace: 'nowrap',
              }}
            >
              Register
            </Link>
            <Link
              href="/login"
              style={{
                padding: '8px 14px',
                borderRadius: '8px',
                border: '1px solid var(--border)',
                color: 'var(--text)',
                fontSize: '13px',
                fontWeight: '600',
                textDecoration: 'none',
                background: 'var(--surface)',
                whiteSpace: 'nowrap',
              }}
            >
              {isTablet ? 'Login' : 'Citizen & Staff Login'}
            </Link>
          </div>
        )}
      </nav>

      {/* Mobile / Portrait Tablet Slide-Down Drawer */}
      {compactMode && menuOpen && (
        <>
          <div
            onClick={() => setMenuOpen(false)}
            style={{
              position: 'fixed',
              inset: 0,
              background: 'rgba(2, 11, 20, 0.55)',
              backdropFilter: 'blur(3px)',
              zIndex: 1490,
            }}
          />
          <div
            style={{
              position: 'fixed',
              top: isPhone ? '56px' : '64px',
              left: 0,
              right: 0,
              background: 'var(--surface)',
              borderBottom: '1px solid var(--border)',
              padding: '16px',
              display: 'flex',
              flexDirection: 'column',
              gap: '10px',
              zIndex: 1500,
              boxShadow: '0 12px 32px rgba(0,0,0,0.35)',
            }}
          >
            <Link
              href="/dashboard/citizen"
              onClick={() => setMenuOpen(false)}
              style={{
                padding: '12px 16px',
                minHeight: '44px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                borderRadius: '10px',
                color: '#fff',
                fontSize: '14px',
                fontWeight: '700',
                textDecoration: 'none',
                background: 'linear-gradient(135deg, #00bcd4, #0077a8)',
              }}
            >
              Citizen Portal
            </Link>
            <Link
              href="/report"
              onClick={() => setMenuOpen(false)}
              style={{
                padding: '12px 16px',
                minHeight: '44px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                border: '1px solid rgba(239,68,68,0.4)',
                borderRadius: '10px',
                color: '#f87171',
                fontSize: '14px',
                fontWeight: '600',
                textDecoration: 'none',
                background: 'rgba(239,68,68,0.08)',
              }}
            >
              Report Incident
            </Link>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
              <Link
                href="/register"
                onClick={() => setMenuOpen(false)}
                style={{
                  padding: '12px',
                  minHeight: '44px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  border: '1px solid var(--border)',
                  borderRadius: '10px',
                  color: 'var(--text)',
                  fontSize: '14px',
                  fontWeight: '600',
                  textDecoration: 'none',
                  background: 'var(--surface2)',
                }}
              >
                Register
              </Link>
              <Link
                href="/login"
                onClick={() => setMenuOpen(false)}
                style={{
                  padding: '12px',
                  minHeight: '44px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  border: '1px solid var(--border)',
                  borderRadius: '10px',
                  color: 'var(--text)',
                  fontSize: '14px',
                  fontWeight: '600',
                  textDecoration: 'none',
                  background: 'var(--surface)',
                }}
              >
                Sign In
              </Link>
            </div>
            <div style={{ display: 'flex', justifyContent: 'center', paddingTop: '4px' }}>
              <PWAInstallButton variant="header" />
            </div>
          </div>
        </>
      )}
    </>
  )
}
