'use client'
import { useState } from 'react'
import { createClient, ROLE_HOME, type UserRole } from '@/lib/supabase/client'
import { clearClientAuthArtifacts } from '@/lib/supabase/auth-helpers'
import Link from 'next/link'
import { ThemeToggle } from '@/components/theme-toggle'
import { audit } from '@/lib/audit/log-action'

export default function LoginPage() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)
    setError(null)
    const supabase = createClient()

    // Clear any residual session/cookies/SW cache from a previous account before signing in
    try {
      await supabase.auth.signOut({ scope: 'local' })
    } catch {}
    await clearClientAuthArtifacts()
    try {
      await fetch('/api/auth/signout', {
        method: 'POST',
        cache: 'no-store',
        credentials: 'same-origin',
      })
    } catch {}

    const { data, error: authError } = await supabase.auth.signInWithPassword({ email, password })
    if (authError) {
      setError(authError.message)
      setLoading(false)
      return
    }

    // Resolve destination from the newly authenticated user's profile and perform a full hard navigation
    // so Next.js Server Components & Client Router Cache never render a stale session.
    let destination = '/'
    try {
      const userId = data.user?.id
      if (userId) {
        const { data: profile } = await supabase
          .from('profiles')
          .select('role')
          .eq('id', userId)
          .single()
        if (profile?.role && profile.role in ROLE_HOME) {
          destination = ROLE_HOME[profile.role as UserRole]
        }
      }
    } catch {}

    await audit.login('password')
    window.location.replace(destination)
  }

  return (
    <div
      className="min-h-screen flex flex-col px-4 py-6 sm:p-6"
      style={{ background: 'var(--bg)' }}
    >
      {/* Top utility row */}
      <div className="w-full max-w-[400px] mx-auto flex items-center justify-between mb-6">
        <Link
          href="/"
          className="text-xs font-medium no-underline min-h-[44px] inline-flex items-center"
          style={{ color: 'var(--text-muted)' }}
        >
          ← Home
        </Link>
        <ThemeToggle />
      </div>

      <div className="flex-1 flex flex-col items-center justify-center w-full">
        {/* Logo mark */}
        <div className="mb-7 text-center">
          <div style={{ width: '56px', height: '56px', borderRadius: '14px', background: 'rgba(13,148,136,0.15)', border: '1px solid rgba(13,148,136,0.4)', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 16px' }}>
            <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#0d9488" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M3 12a9 9 0 1 0 18 0 9 9 0 0 0-18 0"/>
              <path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10"/>
              <path d="M12 8v4l3 3"/>
            </svg>
          </div>
          <h1 style={{ fontSize: '1.5rem', fontWeight: 800, color: 'var(--text)', marginBottom: '4px' }}>NDNP MPA-MES</h1>
          <p className="text-xs sm:text-[0.8rem]" style={{ color: 'var(--text-muted)' }}>Marine Protected Area Management & Ecological System</p>
        </div>

        {/* Login form */}
        <form onSubmit={handleLogin} className="w-full max-w-[380px]">
          <div className="p-5 sm:p-7 rounded-xl" style={{ background: 'var(--surface)', border: '1px solid var(--border)' }}>
            <h2 style={{ fontSize: '1rem', fontWeight: 700, color: 'var(--text)', marginBottom: '4px' }}>Citizen &amp; Staff Sign In</h2>
            <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginBottom: '18px' }}>Sign in to access the Citizen Portal or Park Operations.</p>

            {error && (
              <div style={{ background: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.3)', borderRadius: '7px', padding: '10px 14px', marginBottom: '16px', fontSize: '0.8rem', color: '#fca5a5' }}>
                {error}
              </div>
            )}

            <div style={{ marginBottom: '14px' }}>
              <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: 600, color: 'var(--text-muted)', letterSpacing: '0.05em', textTransform: 'uppercase', marginBottom: '6px' }}>Email Address</label>
              <input
                type="email" value={email} onChange={e => setEmail(e.target.value)}
                required autoComplete="email"
                className="min-h-[44px]"
                style={{ width: '100%', background: 'var(--bg)', border: '1px solid var(--border)', borderRadius: '7px', padding: '10px 12px', fontSize: '0.95rem', color: 'var(--text)', outline: 'none', boxSizing: 'border-box' }}
                onFocus={e => e.target.style.borderColor = 'var(--teal)'}
                onBlur={e => e.target.style.borderColor = 'var(--border)'}
              />
            </div>

            <div style={{ marginBottom: '20px' }}>
              <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: 600, color: 'var(--text-muted)', letterSpacing: '0.05em', textTransform: 'uppercase', marginBottom: '6px' }}>Password</label>
              <input
                type="password" value={password} onChange={e => setPassword(e.target.value)}
                required autoComplete="current-password"
                className="min-h-[44px]"
                style={{ width: '100%', background: 'var(--bg)', border: '1px solid var(--border)', borderRadius: '7px', padding: '10px 12px', fontSize: '0.95rem', color: 'var(--text)', outline: 'none', boxSizing: 'border-box' }}
                onFocus={e => e.target.style.borderColor = 'var(--teal)'}
                onBlur={e => e.target.style.borderColor = 'var(--border)'}
              />
            </div>

            <button
              type="submit" disabled={loading}
              className="min-h-[46px]"
              style={{ width: '100%', background: loading ? 'rgba(13,148,136,0.5)' : 'var(--teal)', color: '#fff', border: 'none', borderRadius: '7px', padding: '11px', fontSize: '0.925rem', fontWeight: 700, cursor: loading ? 'not-allowed' : 'pointer', transition: 'background 150ms' }}
              onMouseEnter={e => !loading && ((e.target as HTMLButtonElement).style.background = 'var(--teal-light)')}
              onMouseLeave={e => !loading && ((e.target as HTMLButtonElement).style.background = 'var(--teal)')}
            >
              {loading ? 'Signing in...' : 'Sign In'}
            </button>
          </div>

          <div style={{ textAlign: 'center', marginTop: '16px', fontSize: '0.78rem', color: 'var(--text-muted)', lineHeight: 1.7 }}>
            <div>
              New citizen?{' '}
              <Link href="/register" style={{ color: 'var(--teal)', fontWeight: 700, textDecoration: 'none' }}>
                Create a citizen account
              </Link>
            </div>
            <div style={{ fontSize: '0.7rem', marginTop: '4px' }}>
              Staff accounts are provisioned by your System Administrator.
            </div>
          </div>
        </form>
      </div>
    </div>
  )
}

