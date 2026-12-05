'use client'
import { type ReactNode } from 'react'

interface FormShellProps {
  title: string
  subtitle: string
  frId: string
  children: ReactNode
  onSubmit: (e: React.FormEvent) => void
  loading: boolean
  success: boolean
  error: string | null
  submitLabel?: string
}

export function FormShell({
  title, subtitle, frId, children, onSubmit, loading, success, error, submitLabel = 'Submit'
}: FormShellProps) {
  return (
    <div className="app-page" style={{ maxWidth: '820px' }}>
      {/* Header */}
      <div style={{ marginBottom: '24px' }}>
        <div className="flex flex-wrap items-center gap-2.5 mb-1">
          <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight" style={{ color: 'var(--text)' }}>{title}</h1>
          <span style={{ fontSize: '0.62rem', fontWeight: 700, letterSpacing: '0.06em', textTransform: 'uppercase', padding: '2px 8px', borderRadius: '3px', background: 'rgba(13,148,136,0.1)', border: '1px solid rgba(13,148,136,0.25)', color: 'var(--teal)', flexShrink: 0 }}>{frId}</span>
        </div>
        <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>{subtitle}</p>
      </div>

      {/* Success banner */}
      {success && (
        <div style={{ background: 'rgba(34,197,94,0.08)', border: '1px solid rgba(34,197,94,0.3)', borderRadius: '8px', padding: '14px 18px', marginBottom: '20px', display: 'flex', alignItems: 'center', gap: '12px' }}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#22c55e" strokeWidth="2.5" style={{ flexShrink: 0 }}><polyline points="20 6 9 17 4 12"/></svg>
          <div>
            <div style={{ fontSize: '0.85rem', fontWeight: 700, color: '#22c55e', marginBottom: '2px' }}>Submitted successfully</div>
            <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Data saved to database. You can submit another record.</div>
          </div>
        </div>
      )}

      {/* Error banner */}
      {error && (
        <div style={{ background: 'rgba(239,68,68,0.08)', border: '1px solid rgba(239,68,68,0.3)', borderRadius: '8px', padding: '12px 16px', marginBottom: '20px', display: 'flex', gap: '10px', alignItems: 'flex-start' }}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#ef4444" strokeWidth="2" style={{ flexShrink: 0, marginTop: '1px' }}><circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/></svg>
          <span style={{ fontSize: '0.8rem', color: '#ef4444' }}>{error}</span>
        </div>
      )}

      <form onSubmit={onSubmit} noValidate>
        {children}

        {/* Submit button */}
        <div className="mt-7 pt-5 flex flex-col sm:flex-row sm:items-center gap-3" style={{ borderTop: '1px solid var(--border)' }}>
          <button
            type="submit" disabled={loading}
            className="w-full sm:w-auto min-h-[44px] inline-flex items-center justify-center gap-2 px-7 py-2.5 rounded-[7px] text-sm font-bold text-white transition-colors"
            style={{ background: loading ? 'rgba(13,148,136,0.5)' : 'var(--teal)', border: 'none', cursor: loading ? 'not-allowed' : 'pointer' }}
          >
            {loading && <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ animation: 'spin 1s linear infinite' }}><path d="M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0"/></svg>}
            {loading ? 'Submitting...' : submitLabel}
          </button>
          <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>All starred fields are required</span>
        </div>
      </form>

      <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
    </div>
  )
}

export function FieldGroup({ children, title }: { children: ReactNode; title?: string }) {
  return (
    <div style={{ marginBottom: '22px' }}>
      {title && <div style={{ fontSize: '0.65rem', fontWeight: 700, letterSpacing: '0.1em', textTransform: 'uppercase', color: 'var(--text-muted)', marginBottom: '12px', paddingBottom: '7px', borderBottom: '1px solid var(--border)' }}>{title}</div>}
      {children}
    </div>
  )
}

export function Field({ label, required, error, hint, children }: { label: string; required?: boolean; error?: string; hint?: string; children: ReactNode }) {
  return (
    <div style={{ marginBottom: '16px', minWidth: 0 }}>
      <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: 600, color: error ? '#ef4444' : 'var(--text-muted)', letterSpacing: '0.05em', textTransform: 'uppercase', marginBottom: '5px' }}>
        {label}{required && <span style={{ color: '#ef4444', marginLeft: '3px' }}>*</span>}
      </label>
      {children}
      {hint && !error && <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)', marginTop: '4px' }}>{hint}</div>}
      {error && <div style={{ fontSize: '0.68rem', color: '#ef4444', marginTop: '4px' }}>{error}</div>}
    </div>
  )
}

export const inputStyle: React.CSSProperties = {
  width: '100%', minHeight: '44px', background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: '7px',
  padding: '10px 12px', fontSize: '0.9rem', color: 'var(--text)', outline: 'none', boxSizing: 'border-box' as const
}

export const selectStyle: React.CSSProperties = {
  ...inputStyle as object, cursor: 'pointer', appearance: 'none' as const
} as React.CSSProperties

