'use client'
import { useCallback, useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Plus, Search, X } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { ROLE_LABELS, type UserRole } from '@/lib/supabase/client'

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
  scientist: '#00bcd4',
  ranger: '#10b981',
  read_only: '#6b7280',
  visitor: '#8b5cf6',
  citizen: '#84cc16',
}

export default function AdminUsersPage() {
  const router = useRouter()
  const [users, setUsers] = useState<UserRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [creating, setCreating] = useState(false)
  const [showForm, setShowForm] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [search, setSearch] = useState('')
  const [form, setForm] = useState({ email: '', password: '', full_name: '', role: 'ranger' as UserRole, phone: '' })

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
    width: '100%', minHeight: '44px', padding: '10px 12px',
    background: 'var(--surface2)',
    border: '1px solid var(--border)',
    borderRadius: '8px', color: 'var(--text)',
    fontSize: '14px', outline: 'none', fontFamily: 'inherit',
  }

  return (
    <div className="app-page tabular-nums" style={{ fontFamily: 'var(--font-jakarta)' }}>
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 mb-6">
        <div>
          <h1 className="text-xl sm:text-[22px] font-extrabold tracking-tight mb-1" style={{ color: 'var(--text)' }}>User Management</h1>
          <p style={{ fontSize: '13px', color: 'var(--text-muted)' }}>Create and manage park staff and citizen accounts</p>
        </div>
        <button onClick={() => { setShowForm(true); setError(''); setSuccess('') }}
          className="w-full sm:w-auto min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-[9px] text-[13px] font-bold text-white border-0 cursor-pointer shrink-0"
          style={{ background: 'linear-gradient(135deg, #00bcd4, #0077a8)', fontFamily: 'inherit' }}>
          <Plus size={15} strokeWidth={2.5} />
          Create User
        </button>
      </div>

      {/* Notifications */}
      {error && <div style={{ marginBottom: '16px', padding: '12px 14px', background: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.3)', borderRadius: '8px', color: '#ef4444', fontSize: '13px' }}>{error}</div>}
      {success && <div style={{ marginBottom: '16px', padding: '12px 14px', background: 'rgba(16,185,129,0.1)', border: '1px solid rgba(16,185,129,0.3)', borderRadius: '8px', color: '#10b981', fontSize: '13px' }}>{success}</div>}

      {/* Create User Form */}
      {showForm && (
        <div className="mb-7 rounded-[14px] p-4 sm:p-6" style={{ background: 'var(--surface)', border: '1px solid var(--border)', boxShadow: 'var(--card-shadow)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '18px' }}>
            <h2 style={{ fontSize: '16px', fontWeight: '700', color: 'var(--text)' }}>Create New User</h2>
            <button onClick={() => setShowForm(false)} aria-label="Close form" className="min-w-[40px] min-h-[40px] inline-flex items-center justify-center" style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', fontSize: '20px' }}>×</button>
          </div>
          <form onSubmit={handleCreate}>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 mb-4">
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
              <div className="sm:col-span-2">
                <label style={{ display: 'block', fontSize: '11px', fontWeight: '600', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: '5px' }}>Role *</label>
                <select required style={{ ...inputStyle, cursor: 'pointer' }} value={form.role} onChange={e => setForm(f => ({ ...f, role: e.target.value as UserRole }))}>
                  {Object.entries(ROLE_LABELS).map(([k, v]) => (
                    <option key={k} value={k}>{v}</option>
                  ))}
                </select>
              </div>
            </div>
            <div className="flex flex-col sm:flex-row gap-2.5">
              <button type="submit" disabled={creating}
                className="w-full sm:w-auto min-h-[44px] px-6 rounded-lg text-[13px] font-bold text-white border-0"
                style={{ background: creating ? 'rgba(0,188,212,0.4)' : 'linear-gradient(135deg, #00bcd4, #0077a8)', cursor: creating ? 'not-allowed' : 'pointer', fontFamily: 'inherit' }}>
                {creating ? 'Creating...' : 'Create User'}
              </button>
              <button type="button" onClick={() => setShowForm(false)}
                className="w-full sm:w-auto min-h-[44px] px-5 rounded-lg text-[13px] cursor-pointer"
                style={{ background: 'var(--surface2)', border: '1px solid var(--border)', color: 'var(--text-dim)', fontFamily: 'inherit' }}>
                Cancel
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Stats Row */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-6">
        {[
          { label: 'Total Users', value: users.length, color: '#00bcd4' },
          { label: 'Active', value: users.filter(u => u.is_active !== false).length, color: '#10b981' },
          { label: 'Staff', value: users.filter(u => u.role !== 'citizen').length, color: '#f59e0b' },
          { label: 'Citizens', value: users.filter(u => u.role === 'citizen').length, color: '#84cc16' },
        ].map(s => (
          <div key={s.label} style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: '12px', padding: '16px', textAlign: 'center', boxShadow: 'var(--card-shadow)' }}>
            <div style={{ fontSize: '22px', fontWeight: '800', color: s.color, marginBottom: '4px' }}>{loading ? '—' : s.value}</div>
            <div style={{ fontSize: '11px', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.5px' }}>{s.label}</div>
          </div>
        ))}
      </div>

      {/* Search */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
        <div className="relative w-full sm:w-[340px]">
          <Search size={14} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)', pointerEvents: 'none' }} />
          <input
            style={{ ...inputStyle, width: '100%', paddingLeft: '34px', paddingRight: search ? '36px' : '12px' }}
            placeholder="Search by name, email, phone, or role..."
            value={search}
            onChange={e => setSearch(e.target.value)}
          />
          {search && (
            <button
              type="button"
              aria-label="Clear search"
              onClick={() => setSearch('')}
              className="min-w-[32px] min-h-[32px] flex items-center justify-center"
              style={{ position: 'absolute', right: '4px', top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', padding: '2px' }}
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

      {/* Users List */}
      {loading ? (
        <div style={{ textAlign: 'center', padding: '40px', color: 'var(--text-muted)', fontSize: '13px' }}>Loading users...</div>
      ) : (
        <>
          {/* Mobile stacked user cards */}
          <div className="md:hidden flex flex-col gap-2.5">
            {filtered.map(u => (
              <div key={`m-${u.id}`} className="rounded-[12px] p-3.5" style={{ background: 'var(--surface)', border: '1px solid var(--border)', boxShadow: 'var(--card-shadow)' }}>
                <div className="flex items-start justify-between gap-2 mb-2.5">
                  <div className="min-w-0">
                    <div className="text-sm font-semibold truncate" style={{ color: 'var(--text)' }}>{u.full_name || '—'}</div>
                    <div className="text-xs truncate" style={{ color: 'var(--text-muted)' }}>{u.email}</div>
                  </div>
                  <span className="shrink-0" style={{ padding: '3px 8px', borderRadius: '20px', fontSize: '11px', fontWeight: '700', background: u.is_active ? 'rgba(16,185,129,0.15)' : 'rgba(107,114,128,0.15)', color: u.is_active ? '#10b981' : '#6b7280', border: `1px solid ${u.is_active ? '#10b981' : '#6b7280'}40` }}>
                    {u.is_active ? 'Active' : 'Inactive'}
                  </span>
                </div>
                <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs mb-3" style={{ color: 'var(--text-dim)' }}>
                  <span>Phone: {u.phone || '—'}</span>
                  <span>Last login: {u.last_login ? new Date(u.last_login).toLocaleDateString() : 'Never'}</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <select value={u.role} onChange={e => changeRole(u.id, e.target.value as UserRole)}
                    className="w-full min-h-[42px] px-2.5 rounded-md text-xs font-bold cursor-pointer outline-none"
                    style={{ border: `1px solid ${ROLE_COLORS[u.role] || '#6b7280'}60`, background: `${ROLE_COLORS[u.role] || '#6b7280'}15`, color: ROLE_COLORS[u.role] || '#6b7280', fontFamily: 'inherit' }}>
                    {Object.entries(ROLE_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                  </select>
                  <button onClick={() => toggleActive(u.id, u.is_active)}
                    className="w-full min-h-[42px] px-3 rounded-md text-xs font-semibold cursor-pointer"
                    style={{ fontFamily: 'inherit', border: '1px solid var(--border)', background: 'var(--surface2)', color: 'var(--text-dim)' }}>
                    {u.is_active ? 'Deactivate Account' : 'Activate Account'}
                  </button>
                </div>
              </div>
            ))}
            {filtered.length === 0 && (
              <div className="rounded-[12px] p-10 text-center text-[13px]" style={{ background: 'var(--surface)', border: '1px solid var(--border)', color: 'var(--text-muted)' }}>
                {normalizedSearch ? `No users match "${search.trim()}"` : 'No users found'}
              </div>
            )}
          </div>

          {/* Desktop table */}
          <div className="hidden md:block rounded-[14px] overflow-hidden" style={{ background: 'var(--surface)', border: '1px solid var(--border)', boxShadow: 'var(--card-shadow)' }}>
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
                      <button onClick={() => toggleActive(u.id, u.is_active)}
                        style={{ padding: '5px 10px', borderRadius: '6px', fontSize: '11px', fontWeight: '600', cursor: 'pointer', fontFamily: 'inherit', border: '1px solid var(--border)', background: 'var(--surface2)', color: 'var(--text-dim)' }}>
                        {u.is_active ? 'Deactivate' : 'Activate'}
                      </button>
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
        </>
      )}
    </div>
  )
}

