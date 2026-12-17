import { createClient } from '@/lib/supabase/server'
import { ROLE_HOME } from '@/lib/supabase/client'
import { redirect } from 'next/navigation'
import Link from 'next/link'
import PWAInstallButton from '@/components/pwa/PWAInstallButton'
import { LandingNav } from '@/components/nav/LandingNav'

export const dynamic = 'force-dynamic'

export default async function RootPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  if (user) {
    const { data: profile } = await supabase
      .from('profiles')
      .select('role')
      .eq('id', user.id)
      .single()
    const home = profile?.role ? ROLE_HOME[profile.role as keyof typeof ROLE_HOME] : '/dashboard/operational'
    redirect(home || '/dashboard/operational')
  }

  return (
    <div style={{ minHeight: '100dvh', background: 'var(--bg)', color: 'var(--text-primary)', fontFamily: 'var(--font-jakarta)' }}>
      <LandingNav />

      {/* Hero */}
      <section style={{ padding: 'clamp(36px, 7vw, 80px) clamp(16px, 4vw, 32px) clamp(32px, 5vw, 60px)', textAlign: 'center', maxWidth: '900px', margin: '0 auto', position: 'relative' }}>
        <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '5px 14px', borderRadius: '20px', background: 'rgba(0,188,212,0.1)', border: '1px solid rgba(0,188,212,0.25)', marginBottom: '20px', maxWidth: '100%' }}>
          <span style={{ width: '6px', height: '6px', borderRadius: '50%', background: '#10b981', display: 'inline-block', flexShrink: 0, animation: 'pulse 2s infinite' }} />
          <span style={{ fontSize: 'clamp(10px, 2.4vw, 12px)', color: 'var(--teal)', fontWeight: '700', letterSpacing: '0.6px' }}>
            NELSON&apos;S DOCKYARD NATIONAL PARK — UNESCO WORLD HERITAGE SITE
          </span>
        </div>
        <h1 style={{ fontSize: 'clamp(28px, 5vw, 56px)', fontWeight: '800', color: 'var(--text)', lineHeight: '1.1', marginBottom: '18px', letterSpacing: '-1px' }}>
          Welcome to the<br />
          <span style={{ background: 'linear-gradient(135deg, #00bcd4, #0077a8)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent' }}>
            NDNP Marine Sanctuary
          </span>
        </h1>
        <p style={{ fontSize: 'clamp(15px, 2.2vw, 18px)', color: 'var(--text-muted)', lineHeight: '1.7', maxWidth: '680px', margin: '0 auto 32px' }}>
          Protecting over 120km² of pristine Caribbean coral sanctuaries, sea turtle nesting beaches, and historic naval fortifications in Antigua &amp; Barbuda.
          Explore the interactive marine trail map or report environmental observations directly to park rangers.
        </p>
        <div style={{ display: 'flex', gap: '12px', justifyContent: 'center', flexWrap: 'wrap' }}>
          <Link href="/dashboard/citizen" className="touch-btn" style={{ padding: '13px 26px', background: 'linear-gradient(135deg, #00bcd4, #0077a8)', borderRadius: '10px', color: '#fff', fontSize: '15px', fontWeight: '700', textDecoration: 'none', boxShadow: '0 4px 20px rgba(0,188,212,0.35)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>
            Enter Citizen Portal
          </Link>
          <PWAInstallButton variant="hero" />
          <Link href="/report" className="touch-btn" style={{ padding: '13px 26px', background: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.35)', borderRadius: '10px', color: '#f87171', fontSize: '15px', fontWeight: '700', textDecoration: 'none', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>
            Report an Incident
          </Link>
          <Link href="/register" className="touch-btn" style={{ padding: '13px 26px', background: 'var(--surface2)', border: '1px solid var(--border)', borderRadius: '10px', color: 'var(--text)', fontSize: '15px', fontWeight: '700', textDecoration: 'none', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>
            Register as Citizen
          </Link>
        </div>
      </section>

      {/* Stats */}
      <section style={{ padding: 'clamp(24px, 4vw, 40px) clamp(16px, 4vw, 32px)', maxWidth: '900px', margin: '0 auto' }}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 150px), 1fr))', gap: '14px' }}>
          {[
            { value: '120km²', label: 'Protected Area', color: '#00bcd4' },
            { value: '6', label: 'Monitoring Stations', color: '#10b981' },
            { value: '4', label: 'Marine Zones', color: '#f59e0b' },
            { value: '24/7', label: 'Ranger Patrols', color: '#8b5cf6' },
          ].map((s) => (
            <div key={s.label} style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: '14px', padding: '18px', textAlign: 'center', boxShadow: 'var(--card-shadow)' }}>
              <div className="tabular-nums" style={{ fontSize: '28px', fontWeight: '800', color: s.color, marginBottom: '6px' }}>{s.value}</div>
              <div style={{ fontSize: '12px', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.5px', fontWeight: '600' }}>{s.label}</div>
            </div>
          ))}
        </div>
      </section>

      {/* Park Overview */}
      <section style={{ padding: 'clamp(36px, 5vw, 60px) clamp(16px, 4vw, 32px)', maxWidth: '900px', margin: '0 auto' }}>
        <div className="form-grid-2" style={{ gap: '28px', alignItems: 'center' }}>
          <div>
            <div style={{ fontSize: '11px', fontWeight: '700', color: 'var(--teal)', textTransform: 'uppercase', letterSpacing: '1px', marginBottom: '12px' }}>About the Park</div>
            <h2 style={{ fontSize: 'clamp(22px, 3vw, 26px)', fontWeight: '700', color: 'var(--text)', marginBottom: '14px', letterSpacing: '-0.3px' }}>A Living Coral Sanctuary</h2>
            <p style={{ fontSize: '14px', color: 'var(--text-dim)', lineHeight: '1.8', marginBottom: '14px' }}>
              The NDNP MPA encompasses four distinct marine zones protecting critical habitats including
              coral reefs, seagrass beds, mangrove forests, and open water ecosystems.
            </p>
            <p style={{ fontSize: '14px', color: 'var(--text-dim)', lineHeight: '1.8' }}>
              Our team of marine scientists, park rangers, and heritage officers work year-round
              to monitor, protect, and restore these vital Caribbean ecosystems.
            </p>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 140px), 1fr))', gap: '12px' }}>
            {[
              { name: 'Coral Reef Zone', type: 'Core Zone', color: '#ef4444' },
              { name: 'Seagrass Beds', type: 'Buffer Zone', color: '#f59e0b' },
              { name: 'Mangrove Coast', type: 'Heritage Zone', color: '#10b981' },
              { name: 'Open Water', type: 'Transition Zone', color: '#00bcd4' },
            ].map((z) => (
              <div key={z.name} style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: '12px', padding: '14px', boxShadow: 'var(--card-shadow)' }}>
                <div style={{ width: '8px', height: '8px', borderRadius: '50%', background: z.color, marginBottom: '8px' }} />
                <div style={{ fontSize: '13px', fontWeight: '600', color: 'var(--text)', marginBottom: '3px' }}>{z.name}</div>
                <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>{z.type}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* How to Report */}
      <section style={{ padding: 'clamp(36px, 5vw, 60px) clamp(16px, 4vw, 32px)', background: 'var(--surface2)', borderTop: '1px solid var(--border)', borderBottom: '1px solid var(--border)' }}>
        <div style={{ maxWidth: '900px', margin: '0 auto' }}>
          <div style={{ fontSize: '11px', fontWeight: '700', color: '#f87171', textTransform: 'uppercase', letterSpacing: '1px', marginBottom: '12px' }}>Report an Incident</div>
          <h2 style={{ fontSize: 'clamp(22px, 3vw, 26px)', fontWeight: '700', color: 'var(--text)', marginBottom: '14px' }}>See Something? Report It.</h2>
          <p style={{ fontSize: '14px', color: 'var(--text-dim)', lineHeight: '1.8', marginBottom: '28px', maxWidth: '560px' }}>
            You don&apos;t need an account to report environmental threats. All reports are reviewed
            by our ranger team within 24 hours. Provide as much detail as possible.
          </p>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 170px), 1fr))', gap: '14px', marginBottom: '28px' }}>
            {[
              { icon: '🪸', label: 'Coral Damage', desc: 'Bleaching, breakage, anchor damage' },
              { icon: '🐟', label: 'Illegal Fishing', desc: 'Poaching, unlicensed nets, dynamite' },
              { icon: '🗑️', label: 'Pollution', desc: 'Oil spills, plastic dumping, runoff' },
              { icon: '⚠️', label: 'Other Threats', desc: 'Boats, dive violations, disturbance' },
            ].map((item) => (
              <div key={item.label} style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: '12px', padding: '16px', boxShadow: 'var(--card-shadow)' }}>
                <div style={{ fontSize: '24px', marginBottom: '8px' }}>{item.icon}</div>
                <div style={{ fontSize: '13px', fontWeight: '600', color: 'var(--text)', marginBottom: '4px' }}>{item.label}</div>
                <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>{item.desc}</div>
              </div>
            ))}
          </div>
          <Link href="/report" className="touch-btn" style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', padding: '12px 28px', background: 'rgba(239,68,68,0.15)', border: '1px solid rgba(239,68,68,0.4)', borderRadius: '10px', color: '#f87171', fontSize: '14px', fontWeight: '700', textDecoration: 'none' }}>
            <svg width="16" height="16" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2"><path strokeLinecap="round" strokeLinejoin="round" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"/></svg>
            Submit Anonymous Report
          </Link>
        </div>
      </section>

      {/* Register as Citizen */}
      <section style={{ padding: 'clamp(36px, 5vw, 60px) clamp(16px, 4vw, 32px)', maxWidth: '900px', margin: '0 auto' }}>
        <div style={{ fontSize: '11px', fontWeight: '700', color: 'var(--green)', textTransform: 'uppercase', letterSpacing: '1px', marginBottom: '12px' }}>Citizen Registration</div>
        <h2 style={{ fontSize: 'clamp(22px, 3vw, 26px)', fontWeight: '700', color: 'var(--text)', marginBottom: '14px' }}>Join as a Registered Citizen</h2>
        <p style={{ fontSize: '14px', color: 'var(--text-dim)', lineHeight: '1.8', marginBottom: '28px', maxWidth: '560px' }}>
          Create an account to track your incident reports, receive updates on marine conditions,
          and contribute to citizen science data collection in the park.
        </p>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 190px), 1fr))', gap: '14px', marginBottom: '28px' }}>
          {[
            { icon: '📋', title: 'Track Reports', desc: 'Follow up on every incident you submit' },
            { icon: '🔔', title: 'Get Alerts', desc: 'Receive marine condition updates' },
            { icon: '🔬', title: 'Citizen Science', desc: 'Contribute observations to research' },
            { icon: '🎯', title: 'Community', desc: 'Join a network of conservation stewards' },
          ].map((item) => (
            <div key={item.title} style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: '12px', padding: '16px', boxShadow: 'var(--card-shadow)' }}>
              <div style={{ fontSize: '24px', marginBottom: '8px' }}>{item.icon}</div>
              <div style={{ fontSize: '13px', fontWeight: '600', color: 'var(--text)', marginBottom: '4px' }}>{item.title}</div>
              <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>{item.desc}</div>
            </div>
          ))}
        </div>
        <Link href="/register" className="touch-btn" style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', padding: '12px 28px', background: 'linear-gradient(135deg, #00bcd4, #0077a8)', borderRadius: '10px', color: '#fff', fontSize: '14px', fontWeight: '700', textDecoration: 'none', boxShadow: '0 4px 16px rgba(0,188,212,0.3)' }}>
          <svg width="16" height="16" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2"><path strokeLinecap="round" strokeLinejoin="round" d="M18 9v3m0 0v3m0-3h3m-3 0h-3m-2-5a4 4 0 11-8 0 4 4 0 018 0zM3 20a6 6 0 0112 0v1H3v-1z"/></svg>
          Create Citizen Account
        </Link>
      </section>

      {/* Contact */}
      <section style={{ padding: 'clamp(28px, 4vw, 40px) clamp(16px, 4vw, 32px)', background: 'var(--surface2)', borderTop: '1px solid var(--border)' }}>
        <div style={{ maxWidth: '900px', margin: '0 auto', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 200px), 1fr))', gap: '24px' }}>
          <div>
            <div style={{ fontSize: '11px', fontWeight: '700', color: 'var(--teal)', textTransform: 'uppercase', letterSpacing: '1px', marginBottom: '12px' }}>Contact</div>
            <div style={{ fontSize: '14px', color: 'var(--text-dim)', lineHeight: '2' }}>
              <div>Emergency: +1 (800) PARK-911</div>
              <div>Info Line: +1 (800) NDNP-INFO</div>
              <div>Email: info@ndnp-mpa.gov</div>
            </div>
          </div>
          <div>
            <div style={{ fontSize: '11px', fontWeight: '700', color: 'var(--teal)', textTransform: 'uppercase', letterSpacing: '1px', marginBottom: '12px' }}>Visitor Hours</div>
            <div style={{ fontSize: '14px', color: 'var(--text-dim)', lineHeight: '2' }}>
              <div>Mon–Fri: 7:00 AM – 6:00 PM</div>
              <div>Weekends: 8:00 AM – 5:00 PM</div>
              <div>Ranger Patrol: 24/7</div>
            </div>
          </div>
          <div>
            <div style={{ fontSize: '11px', fontWeight: '700', color: 'var(--teal)', textTransform: 'uppercase', letterSpacing: '1px', marginBottom: '12px' }}>Quick Links</div>
            <div style={{ fontSize: '14px', lineHeight: '2' }}>
              <div><Link href="/dashboard/citizen" style={{ color: 'var(--teal)', textDecoration: 'none', fontWeight: 600 }}>Citizen Portal</Link></div>
              <div><Link href="/dashboard/citizen?tab=reports" style={{ color: 'var(--teal)', textDecoration: 'none', fontWeight: 600 }}>Check Report Status</Link></div>
              <div><Link href="/report" style={{ color: '#f87171', textDecoration: 'none' }}>Report an Incident</Link></div>
              <div><Link href="/register" style={{ color: 'var(--text-dim)', textDecoration: 'none' }}>Citizen Registration</Link></div>
              <div><Link href="/login" style={{ color: 'var(--text-muted)', textDecoration: 'none' }}>Citizen &amp; Staff Login</Link></div>
            </div>
          </div>
        </div>
      </section>

      <footer style={{ padding: '20px 16px', textAlign: 'center', borderTop: '1px solid var(--border)', background: 'var(--surface)' }}>
        <p style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
          © {new Date().getFullYear()} National Designated Natural Park — Marine Protected Area. All rights reserved.
        </p>
      </footer>
    </div>
  )
}
