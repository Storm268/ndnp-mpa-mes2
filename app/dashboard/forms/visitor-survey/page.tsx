'use client'
import { useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { FormShell, FieldGroup, Field, inputStyle, selectStyle } from '@/components/forms/FormShell'
import { audit } from '@/lib/audit/log-action'

const ACTIVITIES = [
  'Snorkelling','Scuba Diving','Kayaking / Paddleboarding','Glass-bottom Boat Tour',
  'Hiking / Nature Walk','Heritage / Cultural Visit','Bird Watching','Photography',
  'Swimming / Beach','Fishing (recreational)','Sailing / Yacht','Research / Education',
]

const COUNTRIES = [
  'Antigua and Barbuda','Barbados','Belize','Cuba','Dominica','Dominican Republic',
  'Grenada','Guyana','Haiti','Jamaica','Saint Kitts and Nevis','Saint Lucia',
  'Saint Vincent and the Grenadines','Suriname','Trinidad and Tobago',
  'United Kingdom','United States','Canada','France','Germany','Netherlands','Other',
]

export default function VisitorSurveyForm() {
  const [countryOfOrigin, setCountry] = useState('')
  const [selectedActivities, setActivities] = useState<string[]>([])
  const [expenditure, setExpenditure] = useState('')
  const [stayDays, setStayDays] = useState('')
  const [satisfaction, setSatisfaction] = useState(0)
  const [conservationAwareness, setConservationAwareness] = useState<boolean | null>(null)
  const [comments, setComments] = useState('')
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [loading, setLoading] = useState(false); const [success, setSuccess] = useState(false); const [submitError, setSubmitError] = useState<string | null>(null)

  function toggleActivity(a: string) {
    setActivities(p => p.includes(a) ? p.filter(x => x !== a) : [...p, a])
  }

  function validate() {
    const e: Record<string, string> = {}
    if (!countryOfOrigin) e.country = 'Country of origin is required'
    if (selectedActivities.length === 0) e.activities = 'At least one activity must be selected'
    if (expenditure && parseFloat(expenditure) > 50000) e.expenditure = 'Expenditure cannot exceed $50,000 XCD'
    if (expenditure && parseFloat(expenditure) < 0) e.expenditure = 'Expenditure cannot be negative'
    setErrors(e); return Object.keys(e).length === 0
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!validate()) return
    setLoading(true); setSubmitError(null); setSuccess(false)
    const sb = createClient()
    const { data: { user } } = await sb.auth.getUser()
    const { data: inserted, error } = await sb.from('visitor_surveys').insert({
      surveyor_id: user?.id ?? null,
      country_of_origin: countryOfOrigin,
      activities: selectedActivities,
      expenditure_xcd: expenditure ? parseFloat(expenditure) : null,
      length_of_stay_days: stayDays ? parseInt(stayDays) : null,
      satisfaction_rating: satisfaction || null,
      conservation_awareness: conservationAwareness,
      comments: comments || null,
      is_offline_sync: false, surveyed_at: new Date().toISOString(),
    }).select('id').single()
    if (error) { setSubmitError(error.message); setLoading(false); return }
    await audit.formSubmit('visitor_surveys', inserted?.id ?? '', 'Visitor Survey')
    setSuccess(true); setLoading(false)
    setCountry(''); setActivities([]); setExpenditure(''); setStayDays(''); setSatisfaction(0)
    setConservationAwareness(null); setComments('')
  }

  return (
    <FormShell title="Visitor Survey" subtitle="Record visitor activities, expenditure, satisfaction, and conservation awareness" frId="FR-FORM-06" onSubmit={onSubmit} loading={loading} success={success} error={submitError}>
      <FieldGroup title="Visitor Information">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Field label="Country of Origin" required error={errors.country}>
            <select value={countryOfOrigin} onChange={e => setCountry(e.target.value)} style={selectStyle}>
              <option value="">Select country…</option>
              {COUNTRIES.map(c => <option key={c} value={c}>{c}</option>)}
            </select>
          </Field>
          <Field label="Length of Stay (days)">
            <input type="number" min="1" value={stayDays} onChange={e => setStayDays(e.target.value)} style={inputStyle} placeholder="e.g. 7" />
          </Field>
        </div>
        <Field label="Total Expenditure (XCD $)" error={errors.expenditure} hint="Eastern Caribbean Dollar · max $50,000 XCD">
          <div style={{ position: 'relative' }}>
            <span style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', fontSize: '0.85rem', color: 'var(--text-muted)', pointerEvents: 'none' }}>XCD $</span>
            <input type="number" step="0.01" min="0" max="50000" value={expenditure} onChange={e => setExpenditure(e.target.value)}
              style={{...inputStyle, paddingLeft: '58px'}} placeholder="0.00" />
          </div>
        </Field>
      </FieldGroup>

      <FieldGroup title="Activities">
        {errors.activities && <div style={{ fontSize: '0.72rem', color: '#ef4444', marginBottom: '8px' }}>{errors.activities}</div>}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
          {ACTIVITIES.map(a => (
            <label key={a} className="min-h-[44px] flex items-center gap-2 px-3 py-2 rounded-md cursor-pointer text-xs transition-colors"
              style={{ background: selectedActivities.includes(a) ? 'rgba(13,148,136,0.1)' : 'var(--surface)', border: `1px solid ${selectedActivities.includes(a) ? 'rgba(13,148,136,0.4)' : 'var(--border)'}`, color: selectedActivities.includes(a) ? 'var(--teal)' : 'var(--text)' }}>
              <input type="checkbox" checked={selectedActivities.includes(a)} onChange={() => toggleActivity(a)}
                style={{ accentColor: 'var(--teal)', width: '16px', height: '16px', flexShrink: 0 }} />
              {a}
            </label>
          ))}
        </div>
      </FieldGroup>

      <FieldGroup title="Experience Rating">
        <Field label="Satisfaction Rating (1–5)">
          <div className="grid grid-cols-5 gap-2">
            {[1,2,3,4,5].map(n => (
              <button key={n} type="button" onClick={() => setSatisfaction(n)}
                className="min-h-[48px] py-2 rounded-[7px] cursor-pointer text-xl transition-all"
                style={{ border: `2px solid ${n === satisfaction ? '#8b5cf6' : 'var(--border)'}`, background: n === satisfaction ? 'rgba(139,92,246,0.12)' : 'var(--surface)', color: n <= satisfaction ? '#f59e0b' : 'var(--text-muted)' }}>
                {n <= satisfaction ? '★' : '☆'}
              </button>
            ))}
          </div>
        </Field>
        <Field label="Conservation Awareness" hint="Is the visitor aware of marine conservation efforts?">
          <div className="grid grid-cols-2 gap-2.5">
            {[{ val: true, label: 'Yes' }, { val: false, label: 'No' }].map(opt => (
              <button key={opt.label} type="button" onClick={() => setConservationAwareness(opt.val)}
                className="min-h-[44px] py-2 rounded-[7px] cursor-pointer text-sm font-semibold transition-all"
                style={{ border: `1px solid ${conservationAwareness === opt.val ? 'rgba(13,148,136,0.5)' : 'var(--border)'}`, background: conservationAwareness === opt.val ? 'rgba(13,148,136,0.1)' : 'var(--surface)', color: conservationAwareness === opt.val ? 'var(--teal)' : 'var(--text-muted)' }}>
                {opt.label}
              </button>
            ))}
          </div>
        </Field>
      </FieldGroup>

      <FieldGroup title="Comments">
        <Field label="Additional Comments">
          <textarea value={comments} onChange={e => setComments(e.target.value)} rows={3}
            style={{...inputStyle, resize: 'vertical'}} placeholder="Any additional visitor feedback, suggestions, observations…" />
        </Field>
      </FieldGroup>
    </FormShell>
  )
}

