'use client'

import { useState, useEffect } from 'react'
import Link from 'next/link'
import { Menu, X } from 'lucide-react'
import { ThemeToggle } from '@/components/theme-toggle'
import PWAInstallButton from '@/components/pwa/PWAInstallButton'

export function LandingNav() {
  const [menuOpen, setMenuOpen] = useState(false)

  useEffect(() => {
    if (!menuOpen) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [menuOpen])

  return (
    <nav
      className="sticky top-0 z-50 border-b backdrop-blur-md"
      style={{ borderColor: 'var(--border)', background: 'var(--surface)' }}
    >
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 h-14 sm:h-16 flex items-center justify-between gap-3">
        {/* Brand */}
        <Link href="/" className="flex items-center gap-2.5 no-underline min-w-0 shrink-0">
          <div
            style={{
              width: '34px',
              height: '34px',
              borderRadius: '9px',
              background: 'linear-gradient(135deg, #00bcd4, #0077a8)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            <svg width="17" height="17" fill="none" viewBox="0 0 24 24" stroke="white" strokeWidth="2">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M3.055 11H5a2 2 0 012 2v1a2 2 0 002 2 2 2 0 012 2v2.945M8 3.935V5.5A2.5 2.5 0 0010.5 8h.5a2 2 0 012 2 2 2 0 104 0 2 2 0 012-2h1.064M15 20.488V18a2 2 0 012-2h3.064"
              />
            </svg>
          </div>
          <div className="min-w-0">
            <div className="text-[13px] font-bold whitespace-nowrap" style={{ color: 'var(--text)', letterSpacing: '-0.2px' }}>
              NDNP Marine Park
            </div>
            <div
              className="hidden sm:block text-[10px] uppercase whitespace-nowrap"
              style={{ color: 'var(--text-muted)', letterSpacing: '0.8px' }}
            >
              Caribbean Protected Area
            </div>
          </div>
        </Link>

        {/* Desktop Links */}
        <div className="hidden md:flex items-center gap-2.5 shrink-0">
          <PWAInstallButton variant="header" />
          <ThemeToggle />
          <Link
            href="/dashboard/citizen"
            className="px-4 py-2 rounded-lg text-[13px] font-bold no-underline whitespace-nowrap shrink-0"
            style={{
              border: '1px solid rgba(0,188,212,0.5)',
              color: '#fff',
              background: 'linear-gradient(135deg, #00bcd4, #0077a8)',
              boxShadow: '0 2px 10px rgba(0,188,212,0.25)',
            }}
          >
            Citizen Portal
          </Link>
          <Link
            href="/report"
            className="px-3.5 py-2 rounded-lg text-[13px] font-semibold no-underline whitespace-nowrap shrink-0"
            style={{
              border: '1px solid rgba(239,68,68,0.4)',
              color: '#f87171',
              background: 'rgba(239,68,68,0.08)',
            }}
          >
            Report Incident
          </Link>
          <Link
            href="/register"
            className="px-3.5 py-2 rounded-lg text-[13px] font-semibold no-underline whitespace-nowrap shrink-0"
            style={{
              border: '1px solid var(--border)',
              color: 'var(--text)',
              background: 'var(--surface2)',
            }}
          >
            Register
          </Link>
          <Link
            href="/login"
            className="px-3.5 py-2 rounded-lg text-[13px] font-semibold no-underline whitespace-nowrap shrink-0"
            style={{
              border: '1px solid var(--border)',
              color: 'var(--text)',
              background: 'var(--surface)',
            }}
          >
            Citizen &amp; Staff Login
          </Link>
        </div>

        {/* Mobile Compact Actions */}
        <div className="flex md:hidden items-center gap-2 shrink-0">
          <ThemeToggle />
          <Link
            href="/dashboard/citizen"
            className="px-3 min-h-[38px] inline-flex items-center rounded-lg text-xs font-bold no-underline whitespace-nowrap shrink-0"
            style={{
              color: '#fff',
              background: 'linear-gradient(135deg, #00bcd4, #0077a8)',
            }}
          >
            Portal
          </Link>
          <button
            type="button"
            onClick={() => setMenuOpen((o) => !o)}
            aria-label={menuOpen ? 'Close menu' : 'Open menu'}
            aria-expanded={menuOpen}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg cursor-pointer"
            style={{
              background: 'var(--surface2)',
              border: '1px solid var(--border)',
              color: 'var(--text)',
            }}
          >
            {menuOpen ? <X size={18} /> : <Menu size={18} />}
          </button>
        </div>
      </div>

      {/* Mobile Collapsible Menu */}
      {menuOpen && (
        <div
          className="md:hidden px-4 py-3 flex flex-col gap-2 border-t"
          style={{ borderColor: 'var(--border)', background: 'var(--surface)' }}
        >
          <Link
            href="/dashboard/citizen"
            onClick={() => setMenuOpen(false)}
            className="min-h-[44px] px-4 rounded-lg flex items-center justify-between text-sm font-bold no-underline"
            style={{
              background: 'linear-gradient(135deg, #00bcd4, #0077a8)',
              color: '#fff',
            }}
          >
            <span>Enter Citizen Portal</span>
          </Link>
          <Link
            href="/report"
            onClick={() => setMenuOpen(false)}
            className="min-h-[44px] px-4 rounded-lg flex items-center text-sm font-semibold no-underline"
            style={{
              border: '1px solid rgba(239,68,68,0.4)',
              color: '#f87171',
              background: 'rgba(239,68,68,0.08)',
            }}
          >
            Report Environmental Incident
          </Link>
          <div className="grid grid-cols-2 gap-2">
            <Link
              href="/login"
              onClick={() => setMenuOpen(false)}
              className="min-h-[44px] px-3 rounded-lg flex items-center justify-center text-sm font-semibold no-underline text-center"
              style={{
                border: '1px solid var(--border)',
                color: 'var(--text)',
                background: 'var(--surface2)',
              }}
            >
              Sign In
            </Link>
            <Link
              href="/register"
              onClick={() => setMenuOpen(false)}
              className="min-h-[44px] px-3 rounded-lg flex items-center justify-center text-sm font-semibold no-underline text-center"
              style={{
                border: '1px solid var(--border)',
                color: 'var(--text)',
                background: 'var(--surface2)',
              }}
            >
              Register
            </Link>
          </div>
          <div className="pt-1">
            <PWAInstallButton variant="sidebar" />
          </div>
        </div>
      )}
    </nav>
  )
}
