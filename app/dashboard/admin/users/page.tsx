'use client'
import { useCallback, useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Check, Copy, Eye, EyeOff, KeyRound, Plus, RefreshCw, Search, X } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { ROLE_LABELS, type UserRole } from '@/lib/supabase/client'
import { useDevice } from '@/lib/device'

interface UserRecord {
  id: string
  email: string
  full_name: string | null
  role: UserRole
  phone: string | null
  is_active: boolean
  created_at: string
  last_login: string | null
}

const ROLE_COLORS: Record<string, string> = {
  system_admin: '#ef4444',
  park_manager: '#f59e0b',
  harbour_master: '#6366f1',
  scientist: '#00bcd4',
  ranger: '#10b981',
  read_only: '#6b7280',
  visitor: '#8b5cf6',
  citizen: '#84cc16',
}

function generateStrongPassword(length = 14): string {
  const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ'
  const lower = 'abcdefghijkmnopqrstuvwxyz'
  const digits = '23456789'
  const symbols = '!@#$%^&*-_=+'
  const all = upper + lower + digits + symbols

  const getRandomIndex = (max: number) => {
    const arr = new Uint32Array(1)
    const limit = Math.floor(0xffffffff / max) * max
    let value = 0
    do {
      window.crypto.getRandomValues(arr)
      value = arr[0]
    } while (value >= limit)
    return value % max
  }

  const chars: string[] = [
    upper[getRandomIndex(upper.length)],
    lower[getRandomIndex(lower.length)],
    digits[getRandomIndex(digits.length)],
    symbols[getRandomIndex(symbols.length)],
  ]

  for (let i = chars.length; i < length; i++) {
    chars.push(all[getRandomIndex(all.length)])
  }

  // Fisher-Yates shuffle using cryptographic randomness
  for (let i = chars.length - 1; i > 0; i--) {
    const j = getRandomIndex(i + 1)
    ;[chars[i], chars[j]] = [chars[j], chars[i]]
  }

  return chars.join('')
}

export default function AdminUsersPage() {
  const { isPhone } = useDevice()
  const router = useRouter()
  const [users, setUsers] = useState<UserRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [creating, setCreating] = useState(false)
  const [showForm, setShowForm] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [search, setSearch] = useState('')
  const [form, setForm] = useState({ email: '', password: '', full_name: '', role: 'ranger' as UserRole, phone: '' })

  // Password reset modal state
  const [resetTarget, setResetTarget] = useState<UserRecord | null>(null)
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showNewPassword, setShowNewPassword] = useState(false)
  const [resetting, setResetting] = useState(false)
  const [resetError, setResetError] = useState('')
  const [copiedPassword, setCopiedPassword] = useState(false)

  const fetchUsers = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch('/api/admin/users', { cache: 'no-store' })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        if (res.status === 401) { router.push('/'); return }
        if (res.status === 403) { router.push('/dashboard/operational'); return }
        setError(data.error || 'Failed to load users')
        setUsers([])
        return
      }
      setUsers(Array.isArray(data.users) ? data.users : [])
    } catch {
      setError('Failed to connect to user directory')
      setUsers([])
    } finally {
      setLoading(false)
    }
  }, [router])

  useEffect(() => {
    let active = true
    async function init() {
      const supabase = createClient()
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) { router.push('/'); return }
      const { data: p } = await supabase.from('profiles').select('role').eq('id', user.id).single()
      if (p?.role !== 'system_admin') { router.push('/dashboard/operational'); return }
      if (active) {
        await fetchUsers()
      }
    }
    init()
    return () => { active = false }
  }, [router, fetchUsers])

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault()
    setError(''); setSuccess('')
    if (form.password.length < 8) { setError('Password must be at least 8 characters'); return }
    setCreating(true)
    try {
      const res = await fetch('/api/admin/create-user', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) { setError(data.error || 'Failed to create user'); setCreating(false); return }
      setSuccess(`User ${form.email} created successfully!`)
      setForm({ email: '', password: '', full_name: '', role: 'ranger', phone: '' })
      setShowForm(false)
      await fetchUsers()
    } catch {
      setError('Network error while creating user')
    } finally {
      setCreating(false)
    }
  }

  async function toggleActive(userId: string, isActive: boolean) {
    setError(''); setSuccess('')
    try {
      const res = await fetch('/api/admin/users', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ user_id: userId, is_active: !isActive }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) { setError(data.error || 'Failed to update user status'); return }
      setSuccess(`User ${!isActive ? 'activated' : 'deactivated'} successfully`)
      await fetchUsers()
    } catch {
      setError('Network error while updating user status')
    }
  }

  async function changeRole(userId: string, role: UserRole) {
    setError(''); setSuccess('')
    try {
      const res = await fetch('/api/admin/users', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ user_id: userId, role }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) { setError(data.error || 'Failed to update user role'); return }
      setSuccess(`Role updated to ${ROLE_LABELS[role] || role}`)
      await fetchUsers()
    } catch {
      setError('Network error while updating user role')
    }
  }

  function openResetModal(target: UserRecord) {
    setResetTarget(target)
    setNewPassword('')
    setConfirmPassword('')
    setShowNewPassword(false)
    setResetError('')
    setCopiedPassword(false)
  }

  const closeResetModal = useCallback(() => {
    if (resetting) return
    setResetTarget(null)
    setNewPassword('')
    setConfirmPassword('')
    setShowNewPassword(false)
    setResetError('')
    setCopiedPassword(false)
  }, [resetting])

  useEffect(() => {
    if (!resetTarget) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        closeResetModal()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [resetTarget, closeResetModal])

  function handleGeneratePassword() {
    const generated = generateStrongPassword(14)
    setNewPassword(generated)
    setConfirmPassword(generated)
    setShowNewPassword(true)
    setResetError('')
    setCopiedPassword(false)
  }

  async function handleCopyPassword() {
    if (!newPassword) return
    try {
      await navigator.clipboard.writeText(newPassword)
      setCopiedPassword(true)
      window.setTimeout(() => setCopiedPassword(false), 2500)
    } catch {
      setResetError('Could not copy to clipboard — please copy the password manually.')
    }
  }

  async function handleResetPassword(e: React.FormEvent) {
    e.preventDefault()
    if (!resetTarget) return
    setResetError('')
    setError('')
    setSuccess('')

    if (newPassword.length < 8 || newPassword.trim().length < 8) {
      setResetError('Password must be at least 8 characters long.')
      return
    }
    if (newPassword.length > 128) {
      setResetError('Password must be 128 characters or fewer.')
      return
    }
    if (newPassword !== confirmPassword) {
      setResetError('Passwords do not match.')
      return
    }

    setResetting(true)
    try {
      const res = await fetch('/api/admin/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        cache: 'no-store',
        body: JSON.stringify({
          user_id: resetTarget.id,
          new_password: newPassword,
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setResetError(data.error || 'Failed to reset account password')
        return
      }

      const targetEmail = resetTarget.email
      setResetTarget(null)
      setNewPassword('')
      setConfirmPassword('')
      setShowNewPassword(false)
      setCopiedPassword(false)
      setSuccess(`Password reset successfully for ${targetEmail}`)
    } catch {
      setResetError('Network error while resetting password')
    } finally {
      setResetting(false)
    }
  }

  const normalizedSearch = search.trim().toLowerCase()
  const filtered = normalizedSearch
    ? users.filter(u => {
        const roleLabel = (ROLE_LABELS[u.role] || u.role || '').toLowerCase()
        return (
          (u.email || '').toLowerCase().includes(normalizedSearch) ||
          (u.full_name || '').toLowerCase().includes(normalizedSearch) ||
          (u.phone || '').toLowerCase().includes(normalizedSearch) ||
          (u.role || '').toLowerCase().includes(normalizedSearch) ||
          roleLabel.includes(normalizedSearch)
        )
      })
    : users

  const inputStyle: React.CSSProperties = {
    width: '100%', padding: '10px 12px',
    background: 'var(--surface2)',
    border: '1px solid var(--border)',
    borderRadius: '8px', color: 'var(--text)',
    fontSize: '13px', outline: 'none', fontFamily: 'inherit',
  }

  return (
    <div className="app-page" style={{ fontFamily: 'var(--font-jakarta)' }}>
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '12px', marginBottom: '24px' }}>
        <div>
          <h1 style={{ fontSize: isPhone ? '20px' : '22px', fontWeight: '800', color: 'var(--text)', letterSpacing: '-0.3px', marginBottom: '4px' }}>User Management</h1>
          <p style={{ fontSize: '13px', color: 'var(--text-muted)' }}>Create and manage park staff and citizen accounts</p>
        </div>
        <button onClick={() => { setShowForm(true); setError(''); setSuccess('') }}
          className="touch-btn"
          style={{ padding: '10px 20px', width: isPhone ? '100%' : undefined, justifyContent: 'center', background: 'linear-gradient(135deg, #00bcd4, #0077a8)', border: 'none', borderRadius: '9px', color: '#fff', fontSize: '13px', fontWeight: '700', cursor: 'pointer', fontFamily: 'inherit', display: 'flex', alignItems: 'center', gap: '7px' }}>
          <Plus size={15} strokeWidth={2.5} />
          Create User
        </button>
      </div>

      {/* Notifications */}
      {error && <div style={{ marginBottom: '16px', padding: '12px 14px', background: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.3)', borderRadius: '8px', color: '#f87171', fontSize: '13px' }}>{error}</div>}
      {success && <div style={{ marginBottom: '16px', padding: '12px 14px', background: 'rgba(16,185,129,0.1)', border: '1px solid rgba(16,185,129,0.3)', borderRadius: '8px', color: '#10b981', fontSize: '13px' }}>{success}</div>}

      {/* Create User Form */}
      {showForm && (
        <div style={{ marginBottom: '24px', background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: '14px', padding: isPhone ? '16px' : '24px', boxShadow: 'var(--card-shadow)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
            <h2 style={{ fontSize: '16px', fontWeight: '700', color: 'var(--text)' }}>Create New User</h2>
            <button onClick={() => setShowForm(false)} style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', fontSize: '20px', padding: '4px 8px' }}>×</button>
          </div>
          <form onSubmit={handleCreate}>
            <div className="form-grid-2" style={{ marginBottom: '14px' }}>
              <div>
                <label style={{ display: 'block', fontSize: '11px', fontWeight: '600', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: '5px' }}>Full Name</label>
                <input style={inputStyle} placeholder="Dr. Jane Smith" value={form.full_name} onChange={e => setForm(f => ({ ...f, full_name: e.target.value }))} />
              </div>
              <div>
                <label style={{ display: 'block', fontSize: '11px', fontWeight: '600', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: '5px' }}>Email *</label>
                <input required type="email" style={inputStyle} placeholder="staff@park.gov" value={form.email} onChange={e => setForm(f => ({ ...f, email: e.target.value }))} />
              </div>
              <div>
                <label style={{ display: 'block', fontSize: '11px', fontWeight: '600', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: '5px' }}>Password *</label>
                <input required type="password" style={inputStyle} placeholder="Min. 8 characters" value={form.password} onChange={e => setForm(f => ({ ...f, password: e.target.value }))} />
              </div>
              <div>
                <label style={{ display: 'block', fontSize: '11px', fontWeight: '600', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: '5px' }}>Phone</label>
                <input style={inputStyle} placeholder="+1 (000) 000-0000" value={form.phone} onChange={e => setForm(f => ({ ...f, phone: e.target.value }))} />
              </div>
              <div style={{ gridColumn: '1/-1' }}>
                <label style={{ display: 'block', fontSize: '11px', fontWeight: '600', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: '5px' }}>Role *</label>
                <select required style={{ ...inputStyle, cursor: 'pointer' }} value={form.role} onChange={e => setForm(f => ({ ...f, role: e.target.value as UserRole }))}>
                  {Object.entries(ROLE_LABELS).map(([k, v]) => (
                    <option key={k} value={k}>{v}</option>
                  ))}
                </select>
              </div>
            </div>
            <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
              <button type="submit" disabled={creating}
                className="touch-btn"
                style={{ padding: '10px 24px', flex: isPhone ? '1 1 140px' : undefined, background: creating ? 'rgba(0,188,212,0.4)' : 'linear-gradient(135deg, #00bcd4, #0077a8)', border: 'none', borderRadius: '8px', color: '#fff', fontSize: '13px', fontWeight: '700', cursor: creating ? 'not-allowed' : 'pointer', fontFamily: 'inherit' }}>
                {creating ? 'Creating...' : 'Create User'}
              </button>
              <button type="button" onClick={() => setShowForm(false)}
                className="touch-btn"
                style={{ padding: '10px 20px', flex: isPhone ? '1 1 100px' : undefined, background: 'var(--surface2)', border: '1px solid var(--border)', borderRadius: '8px', color: 'var(--text-dim)', fontSize: '13px', cursor: 'pointer', fontFamily: 'inherit' }}>
                Cancel
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Stats Row */}
      <div style={{ display: 'grid', gridTemplateColumns: isPhone ? 'repeat(2, 1fr)' : 'repeat(auto-fit, minmax(120px, 1fr))', gap: '12px', marginBottom: '20px' }}>
        {[
          { label: 'Total Users', value: users.length, color: '#00bcd4' },
          { label: 'Active', value: users.filter(u => u.is_active !== false).length, color: '#10b981' },
          { label: 'Staff', value: users.filter(u => u.role !== 'citizen').length, color: '#f59e0b' },
          { label: 'Citizens', value: users.filter(u => u.role === 'citizen').length, color: '#84cc16' },
        ].map(s => (
          <div key={s.label} style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: '12px', padding: '14px', textAlign: 'center', boxShadow: 'var(--card-shadow)' }}>
            <div className="tabular-nums" style={{ fontSize: '22px', fontWeight: '800', color: s.color, marginBottom: '4px' }}>{loading ? '—' : s.value}</div>
            <div style={{ fontSize: '11px', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.5px' }}>{s.label}</div>
          </div>
        ))}
      </div>

      {/* Search */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px', marginBottom: '16px' }}>
        <div style={{ position: 'relative', width: isPhone ? '100%' : '320px', maxWidth: '100%' }}>
          <Search size={14} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)', pointerEvents: 'none' }} />
          <input
            style={{ ...inputStyle, width: '100%', paddingLeft: '34px', paddingRight: search ? '32px' : '12px' }}
            placeholder="Search by name, email, phone, or role..."
            value={search}
            onChange={e => setSearch(e.target.value)}
          />
          {search && (
            <button
              type="button"
              aria-label="Clear search"
              onClick={() => setSearch('')}
              style={{ position: 'absolute', right: '8px', top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', padding: '4px', display: 'flex', alignItems: 'center' }}
            >
              <X size={14} />
            </button>
          )}
        </div>
        {!loading && (
          <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
            {normalizedSearch
              ? `Showing ${filtered.length} of ${users.length} users`
              : `${users.length} ${users.length === 1 ? 'user' : 'users'} total`}
          </div>
        )}
      </div>

      {/* Users Table (Desktop/Tablet) + Mobile Cards */}
      {loading ? (
        <div style={{ textAlign: 'center', padding: '40px', color: 'var(--text-muted)', fontSize: '13px' }}>Loading users...</div>
      ) : (
        <>
          <div className="responsive-table-desktop" style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: '14px', overflow: 'hidden', boxShadow: 'var(--card-shadow)' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead>
                <tr style={{ background: 'var(--surface2)', borderBottom: '1px solid var(--border)' }}>
                  {['User', 'Role', 'Phone', 'Last Login', 'Status', 'Actions'].map(h => (
                    <th key={h} style={{ padding: '12px 16px', textAlign: 'left', fontSize: '11px', fontWeight: '700', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.5px' }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filtered.map(u => (
                  <tr key={u.id} style={{ borderBottom: '1px solid var(--border)' }}>
                    <td style={{ padding: '14px 16px' }}>
                      <div style={{ fontSize: '13px', fontWeight: '600', color: 'var(--text)', marginBottom: '2px' }}>{u.full_name || '—'}</div>
                      <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>{u.email}</div>
                    </td>
                    <td style={{ padding: '14px 16px' }}>
                      <select value={u.role} onChange={e => changeRole(u.id, e.target.value as UserRole)}
                        style={{ padding: '4px 8px', borderRadius: '6px', fontSize: '11px', fontWeight: '700', cursor: 'pointer', border: `1px solid ${ROLE_COLORS[u.role] || '#6b7280'}60`, background: `${ROLE_COLORS[u.role] || '#6b7280'}15`, color: ROLE_COLORS[u.role] || '#6b7280', fontFamily: 'inherit', outline: 'none' }}>
                        {Object.entries(ROLE_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                      </select>
                    </td>
                    <td style={{ padding: '14px 16px', fontSize: '12px', color: 'var(--text-dim)' }}>{u.phone || '—'}</td>
                    <td style={{ padding: '14px 16px', fontSize: '12px', color: 'var(--text-muted)' }}>
                      {u.last_login ? new Date(u.last_login).toLocaleDateString() : 'Never'}
                    </td>
                    <td style={{ padding: '14px 16px' }}>
                      <span style={{ padding: '3px 8px', borderRadius: '20px', fontSize: '11px', fontWeight: '700', background: u.is_active ? 'rgba(16,185,129,0.15)' : 'rgba(107,114,128,0.15)', color: u.is_active ? '#10b981' : '#6b7280', border: `1px solid ${u.is_active ? '#10b981' : '#6b7280'}40` }}>
                        {u.is_active ? 'Active' : 'Inactive'}
                      </span>
                    </td>
                    <td style={{ padding: '14px 16px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                        <button
                          type="button"
                          onClick={() => openResetModal(u)}
                          style={{
                            padding: '5px 10px',
                            borderRadius: '6px',
                            fontSize: '11px',
                            fontWeight: '600',
                            cursor: 'pointer',
                            fontFamily: 'inherit',
                            border: '1px solid rgba(0,188,212,0.35)',
                            background: 'rgba(0,188,212,0.1)',
                            color: '#00bcd4',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '5px',
                          }}
                        >
                          <KeyRound size={12} />
                          Reset Password
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleActive(u.id, u.is_active)}
                          style={{ padding: '5px 10px', borderRadius: '6px', fontSize: '11px', fontWeight: '600', cursor: 'pointer', fontFamily: 'inherit', border: '1px solid var(--border)', background: 'var(--surface2)', color: 'var(--text-dim)' }}
                        >
                          {u.is_active ? 'Deactivate' : 'Activate'}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {filtered.length === 0 && (
              <div style={{ textAlign: 'center', padding: '40px', color: 'var(--text-muted)', fontSize: '13px' }}>
                {normalizedSearch ? `No users match "${search.trim()}"` : 'No users found'}
              </div>
            )}
          </div>

          {/* Mobile Stacked Cards */}
          <div className="responsive-cards-mobile">
            {filtered.length === 0 ? (
              <div className="card" style={{ textAlign: 'center', padding: '32px', color: 'var(--text-muted)', fontSize: '13px' }}>
                {normalizedSearch ? `No users match "${search.trim()}"` : 'No users found'}
              </div>
            ) : filtered.map(u => (
              <div key={u.id} className="card" style={{ padding: '14px 16px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '8px' }}>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: '14px', fontWeight: '700', color: 'var(--text)', marginBottom: '2px' }}>{u.full_name || '—'}</div>
                    <div style={{ fontSize: '12px', color: 'var(--text-muted)', overflowWrap: 'anywhere' }}>{u.email}</div>
                  </div>
                  <span style={{ padding: '3px 8px', borderRadius: '20px', fontSize: '11px', fontWeight: '700', flexShrink: 0, background: u.is_active ? 'rgba(16,185,129,0.15)' : 'rgba(107,114,128,0.15)', color: u.is_active ? '#10b981' : '#6b7280', border: `1px solid ${u.is_active ? '#10b981' : '#6b7280'}40` }}>
                    {u.is_active ? 'Active' : 'Inactive'}
                  </span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', color: 'var(--text-muted)', flexWrap: 'wrap', gap: '6px' }}>
                  <span>Phone: {u.phone || '—'}</span>
                  <span>Last login: {u.last_login ? new Date(u.last_login).toLocaleDateString() : 'Never'}</span>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', paddingTop: '6px', borderTop: '1px solid var(--border)' }}>
                  <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                    <select value={u.role} onChange={e => changeRole(u.id, e.target.value as UserRole)}
                      style={{ flex: 1, minHeight: '42px', padding: '6px 10px', borderRadius: '7px', fontSize: '13px', fontWeight: '700', cursor: 'pointer', border: `1px solid ${ROLE_COLORS[u.role] || '#6b7280'}60`, background: `${ROLE_COLORS[u.role] || '#6b7280'}15`, color: ROLE_COLORS[u.role] || '#6b7280', fontFamily: 'inherit', outline: 'none' }}>
                      {Object.entries(ROLE_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                    </select>
                    <button
                      type="button"
                      onClick={() => toggleActive(u.id, u.is_active)}
                      className="touch-btn"
                      style={{ padding: '8px 14px', borderRadius: '7px', fontSize: '12px', fontWeight: '600', cursor: 'pointer', fontFamily: 'inherit', border: '1px solid var(--border)', background: 'var(--surface2)', color: 'var(--text-dim)', flexShrink: 0 }}
                    >
                      {u.is_active ? 'Deactivate' : 'Activate'}
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => openResetModal(u)}
                    className="touch-btn"
                    style={{
                      width: '100%',
                      padding: '8px 14px',
                      borderRadius: '7px',
                      fontSize: '12px',
                      fontWeight: '600',
                      cursor: 'pointer',
                      fontFamily: 'inherit',
                      border: '1px solid rgba(0,188,212,0.35)',
                      background: 'rgba(0,188,212,0.1)',
                      color: '#00bcd4',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '6px',
                    }}
                  >
                    <KeyRound size={14} />
                    Reset Password
                  </button>
                </div>
              </div>
            ))}
          </div>
        </>
      )}

      {/* Reset Password Modal */}
      {resetTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="reset-password-modal-title"
          onClick={e => {
            if (e.target === e.currentTarget) closeResetModal()
          }}
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 1000,
            background: 'rgba(2, 10, 20, 0.72)',
            backdropFilter: 'blur(4px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '16px',
          }}
        >
          <div
            style={{
              width: '100%',
              maxWidth: '460px',
              background: 'var(--surface)',
              border: '1px solid var(--border)',
              borderRadius: '14px',
              padding: isPhone ? '18px' : '24px',
              boxShadow: '0 24px 60px rgba(0, 0, 0, 0.45)',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '12px', marginBottom: '16px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <div
                  style={{
                    width: '36px',
                    height: '36px',
                    borderRadius: '10px',
                    background: 'rgba(0,188,212,0.14)',
                    border: '1px solid rgba(0,188,212,0.3)',
                    color: '#00bcd4',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                  }}
                >
                  <KeyRound size={18} />
                </div>
                <div>
                  <h2 id="reset-password-modal-title" style={{ fontSize: '16px', fontWeight: '700', color: 'var(--text)', marginBottom: '2px' }}>
                    Reset Account Password
                  </h2>
                  <p style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                    Set a new password for this account
                  </p>
                </div>
              </div>
              <button
                type="button"
                aria-label="Close modal"
                disabled={resetting}
                onClick={closeResetModal}
                style={{
                  background: 'none',
                  border: 'none',
                  color: 'var(--text-muted)',
                  cursor: resetting ? 'not-allowed' : 'pointer',
                  padding: '4px',
                  display: 'flex',
                  alignItems: 'center',
                }}
              >
                <X size={18} />
              </button>
            </div>

            {/* Target Account Summary */}
            <div
              style={{
                padding: '12px 14px',
                borderRadius: '10px',
                background: 'var(--surface2)',
                border: '1px solid var(--border)',
                marginBottom: '16px',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: '10px',
                flexWrap: 'wrap',
              }}
            >
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: '13px', fontWeight: '700', color: 'var(--text)' }}>
                  {resetTarget.full_name || 'Unnamed User'}
                </div>
                <div style={{ fontSize: '12px', color: 'var(--text-muted)', overflowWrap: 'anywhere' }}>
                  {resetTarget.email}
                </div>
              </div>
              <span
                style={{
                  padding: '3px 9px',
                  borderRadius: '6px',
                  fontSize: '11px',
                  fontWeight: '700',
                  border: `1px solid ${ROLE_COLORS[resetTarget.role] || '#6b7280'}60`,
                  background: `${ROLE_COLORS[resetTarget.role] || '#6b7280'}15`,
                  color: ROLE_COLORS[resetTarget.role] || '#6b7280',
                  flexShrink: 0,
                }}
              >
                {ROLE_LABELS[resetTarget.role] || resetTarget.role}
              </span>
            </div>

            {resetError && (
              <div
                style={{
                  marginBottom: '14px',
                  padding: '10px 12px',
                  background: 'rgba(239,68,68,0.1)',
                  border: '1px solid rgba(239,68,68,0.3)',
                  borderRadius: '8px',
                  color: '#f87171',
                  fontSize: '12px',
                }}
              >
                {resetError}
              </div>
            )}

            <form onSubmit={handleResetPassword}>
              <div style={{ marginBottom: '12px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '5px', gap: '8px' }}>
                  <label
                    htmlFor="admin-reset-new-password"
                    style={{ fontSize: '11px', fontWeight: '600', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.5px' }}
                  >
                    New Password *
                  </label>
                  <button
                    type="button"
                    onClick={handleGeneratePassword}
                    style={{
                      background: 'none',
                      border: 'none',
                      color: '#00bcd4',
                      fontSize: '11px',
                      fontWeight: '600',
                      cursor: 'pointer',
                      fontFamily: 'inherit',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '4px',
                      padding: 0,
                    }}
                  >
                    <RefreshCw size={11} />
                    Generate Strong Password
                  </button>
                </div>
                <div style={{ position: 'relative' }}>
                  <input
                    id="admin-reset-new-password"
                    type={showNewPassword ? 'text' : 'password'}
                    required
                    minLength={8}
                    maxLength={128}
                    autoComplete="new-password"
                    placeholder="Minimum 8 characters"
                    value={newPassword}
                    onChange={e => {
                      setNewPassword(e.target.value)
                      setCopiedPassword(false)
                      if (resetError) setResetError('')
                    }}
                    style={{ ...inputStyle, paddingRight: newPassword ? '68px' : '38px' }}
                  />
                  <div
                    style={{
                      position: 'absolute',
                      right: '8px',
                      top: '50%',
                      transform: 'translateY(-50%)',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '4px',
                    }}
                  >
                    {newPassword && (
                      <button
                        type="button"
                        aria-label="Copy password"
                        title={copiedPassword ? 'Copied' : 'Copy password'}
                        onClick={handleCopyPassword}
                        style={{
                          background: 'none',
                          border: 'none',
                          color: copiedPassword ? '#10b981' : 'var(--text-muted)',
                          cursor: 'pointer',
                          padding: '4px',
                          display: 'flex',
                          alignItems: 'center',
                        }}
                      >
                        {copiedPassword ? <Check size={14} /> : <Copy size={14} />}
                      </button>
                    )}
                    <button
                      type="button"
                      aria-label={showNewPassword ? 'Hide password' : 'Show password'}
                      onClick={() => setShowNewPassword(v => !v)}
                      style={{
                        background: 'none',
                        border: 'none',
                        color: 'var(--text-muted)',
                        cursor: 'pointer',
                        padding: '4px',
                        display: 'flex',
                        alignItems: 'center',
                      }}
                    >
                      {showNewPassword ? <EyeOff size={14} /> : <Eye size={14} />}
                    </button>
                  </div>
                </div>
              </div>

              <div style={{ marginBottom: '12px' }}>
                <label
                  htmlFor="admin-reset-confirm-password"
                  style={{ display: 'block', fontSize: '11px', fontWeight: '600', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: '5px' }}
                >
                  Confirm New Password *
                </label>
                <input
                  id="admin-reset-confirm-password"
                  type={showNewPassword ? 'text' : 'password'}
                  required
                  minLength={8}
                  maxLength={128}
                  autoComplete="new-password"
                  placeholder="Re-enter new password"
                  value={confirmPassword}
                  onChange={e => {
                    setConfirmPassword(e.target.value)
                    if (resetError) setResetError('')
                  }}
                  style={inputStyle}
                />
                {confirmPassword && newPassword !== confirmPassword && (
                  <p style={{ fontSize: '11px', color: '#f87171', marginTop: '5px' }}>
                    Passwords do not match.
                  </p>
                )}
              </div>

              <p style={{ fontSize: '11px', color: 'var(--text-muted)', lineHeight: 1.5, marginBottom: '18px' }}>
                The new password takes effect immediately. Share it securely with the user and advise them to store it safely. This reset is logged in the audit trail without recording the password.
              </p>

              <div style={{ display: 'flex', gap: '10px', justifyContent: 'flex-end', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  disabled={resetting}
                  onClick={closeResetModal}
                  className="touch-btn"
                  style={{
                    padding: '10px 18px',
                    flex: isPhone ? '1 1 100px' : undefined,
                    background: 'var(--surface2)',
                    border: '1px solid var(--border)',
                    borderRadius: '8px',
                    color: 'var(--text-dim)',
                    fontSize: '13px',
                    cursor: resetting ? 'not-allowed' : 'pointer',
                    fontFamily: 'inherit',
                  }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={resetting || newPassword.length < 8 || newPassword !== confirmPassword}
                  className="touch-btn"
                  style={{
                    padding: '10px 20px',
                    flex: isPhone ? '1 1 140px' : undefined,
                    background:
                      resetting || newPassword.length < 8 || newPassword !== confirmPassword
                        ? 'rgba(0,188,212,0.35)'
                        : 'linear-gradient(135deg, #00bcd4, #0077a8)',
                    border: 'none',
                    borderRadius: '8px',
                    color: '#fff',
                    fontSize: '13px',
                    fontWeight: '700',
                    cursor:
                      resetting || newPassword.length < 8 || newPassword !== confirmPassword
                        ? 'not-allowed'
                        : 'pointer',
                    fontFamily: 'inherit',
                  }}
                >
                  {resetting ? 'Updating...' : 'Reset Password'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}

