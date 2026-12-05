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
    <div style={{ minHeight: '100vh', background: 'var(--bg)', color: 'var(--text-primary)', fontFamily: 'var(--font-jakarta)' }}>
      <LandingNav />

      {/* Hero */}
      <section className="px-4 py-12 sm:px-8 sm:py-16 md:py-20 text-center max-w-[900px] mx-auto relative">
        <div
          className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full mb-5 max-w-full"
          style={{ background: 'rgba(0,188,212,0.1)', border: '1px solid rgba(0,188,212,0.25)' }}
        >
          <span style={{ width: '6px', height: '6px', borderRadius: '50%', background: '#10b981', display: 'inline-block', flexShrink: 0 }} />
          <span className="text-[11px] sm:text-xs font-bold tracking-wide text-left sm:text-center" style={{ color: 'var(--teal)' }}>
            NELSON&apos;S DOCKYARD NATIONAL PARK — UNESCO WORLD HERITAGE SITE
          </span>
        </div>

        <h1
          className="font-extrabold mb-4"
          style={{
            fontSize: 'clamp(2rem, 5vw, 3.5rem)',
            color: 'var(--text)',
            lineHeight: '1.1',
            letterSpacing: '-0.025em',
            textWrap: 'balance',
          }}
        >
          Welcome to the<br />
          <span style={{ background: 'linear-gradient(135deg, #00bcd4, #0077a8)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent' }}>
            NDNP Marine Sanctuary
          </span>
        </h1>

        <p className="text-base sm:text-lg leading-relaxed mb-8 max-w-[680px] mx-auto" style={{ color: 'var(--text-muted)' }}>
          Protecting over 120km² of pristine Caribbean coral sanctuaries, sea turtle nesting beaches, and historic naval fortifications in Antigua &amp; Barbuda.
          Explore the interactive marine trail map or report environmental observations directly to park rangers.
        </p>

        <div className="flex flex-col sm:flex-row gap-3 justify-center items-stretch sm:items-center flex-wrap">
          <Link
            href="/dashboard/citizen"
            className="min-h-[48px] px-7 py-3 inline-flex items-center justify-center rounded-[10px] text-[15px] font-bold no-underline text-white"
            style={{ background: 'linear-gradient(135deg, #00bcd4, #0077a8)', boxShadow: '0 4px 20px rgba(0,188,212,0.35)' }}
          >
            Enter Citizen Portal
          </Link>
          <PWAInstallButton variant="hero" />
          <Link
            href="/report"
            className="min-h-[48px] px-7 py-3 inline-flex items-center justify-center rounded-[10px] text-[15px] font-bold no-underline"
            style={{ background: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.35)', color: '#f87171' }}
          >
            Report an Incident
          </Link>
          <Link
            href="/register"
            className="min-h-[48px] px-7 py-3 inline-flex items-center justify-center rounded-[10px] text-[15px] font-bold no-underline"
            style={{ background: 'var(--surface2)', border: '1px solid var(--border)', color: 'var(--text)' }}
          >
            Register as Citizen
          </Link>
        </div>
      </section>

      {/* Stats */}
      <section className="px-4 py-6 sm:px-8 sm:py-10 max-w-[900px] mx-auto">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 sm:gap-4">
          {[
            { value: '120km²', label: 'Protected Area', color: '#00bcd4' },
            { value: '6', label: 'Monitoring Stations', color: '#10b981' },
            { value: '4', label: 'Marine Zones', color: '#f59e0b' },
            { value: '24/7', label: 'Ranger Patrols', color: '#8b5cf6' },
          ].map((s) => (
            <div
              key={s.label}
              className="rounded-[14px] p-4 sm:p-5 text-center"
              style={{ background: 'var(--surface)', border: '1px solid var(--border)', boxShadow: 'var(--card-shadow)' }}
            >
              <div className="text-2xl sm:text-[28px] font-extrabold mb-1.5 tabular-nums" style={{ color: s.color }}>{s.value}</div>
              <div className="text-[11px] sm:text-xs uppercase font-semibold tracking-wide" style={{ color: 'var(--text-muted)' }}>{s.label}</div>
            </div>
          ))}
        </div>
      </section>

      {/* Park Overview */}
      <section className="px-4 py-10 sm:px-8 sm:py-14 max-w-[900px] mx-auto">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-8 items-start">
          <div>
            <div className="text-[11px] font-bold uppercase tracking-widest mb-3" style={{ color: 'var(--teal)' }}>About the Park</div>
            <h2 className="text-2xl sm:text-[26px] font-bold mb-4 tracking-tight" style={{ color: 'var(--text)', textWrap: 'balance' }}>
              A Living Coral Sanctuary
            </h2>
            <p className="text-sm leading-relaxed mb-4" style={{ color: 'var(--text-dim)' }}>
              The NDNP MPA encompasses four distinct marine zones protecting critical habitats including
              coral reefs, seagrass beds, mangrove forests, and open water ecosystems.
            </p>
            <p className="text-sm leading-relaxed" style={{ color: 'var(--text-dim)' }}>
              Our team of marine scientists, park rangers, and heritage officers work year-round
              to monitor, protect, and restore these vital Caribbean ecosystems.
            </p>
          </div>
          <div className="grid grid-cols-2 gap-3">
            {[
              { name: 'Coral Reef Zone', type: 'Core Zone', color: '#ef4444' },
              { name: 'Seagrass Beds', type: 'Buffer Zone', color: '#f59e0b' },
              { name: 'Mangrove Coast', type: 'Heritage Zone', color: '#10b981' },
              { name: 'Open Water', type: 'Transition Zone', color: '#00bcd4' },
            ].map((z) => (
              <div
                key={z.name}
                className="rounded-xl p-3.5"
                style={{ background: 'var(--surface)', border: '1px solid var(--border)', boxShadow: 'var(--card-shadow)' }}
              >
                <div style={{ width: '8px', height: '8px', borderRadius: '50%', background: z.color, marginBottom: '8px' }} />
                <div className="text-[13px] font-semibold mb-0.5" style={{ color: 'var(--text)' }}>{z.name}</div>
                <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>{z.type}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* How to Report */}
      <section
        className="px-4 py-10 sm:px-8 sm:py-14"
        style={{ background: 'var(--surface2)', borderTop: '1px solid var(--border)', borderBottom: '1px solid var(--border)' }}
      >
        <div className="max-w-[900px] mx-auto">
          <div className="text-[11px] font-bold uppercase tracking-widest mb-3" style={{ color: '#f87171' }}>Report an Incident</div>
          <h2 className="text-2xl sm:text-[26px] font-bold mb-4" style={{ color: 'var(--text)', textWrap: 'balance' }}>
            See Something? Report It.
          </h2>
          <p className="text-sm leading-relaxed mb-7 max-w-[560px]" style={{ color: 'var(--text-dim)' }}>
            You don&apos;t need an account to report environmental threats. All reports are reviewed
            by our ranger team within 24 hours. Provide as much detail as possible.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3 sm:gap-4 mb-7">
            {[
              { icon: '🪸', label: 'Coral Damage', desc: 'Bleaching, breakage, anchor damage' },
              { icon: '🐟', label: 'Illegal Fishing', desc: 'Poaching, unlicensed nets, dynamite' },
              { icon: '🗑️', label: 'Pollution', desc: 'Oil spills, plastic dumping, runoff' },
              { icon: '⚠️', label: 'Other Threats', desc: 'Boats, dive violations, disturbance' },
            ].map((item) => (
              <div
                key={item.label}
                className="rounded-xl p-4"
                style={{ background: 'var(--surface)', border: '1px solid var(--border)', boxShadow: 'var(--card-shadow)' }}
              >
                <div className="text-2xl mb-2">{item.icon}</div>
                <div className="text-[13px] font-semibold mb-1" style={{ color: 'var(--text)' }}>{item.label}</div>
                <div className="text-xs" style={{ color: 'var(--text-muted)' }}>{item.desc}</div>
              </div>
            ))}
          </div>
          <Link
            href="/report"
            className="w-full sm:w-auto min-h-[46px] inline-flex items-center justify-center gap-2 px-7 py-3 rounded-[10px] text-sm font-bold no-underline"
            style={{ background: 'rgba(239,68,68,0.15)', border: '1px solid rgba(239,68,68,0.4)', color: '#f87171' }}
          >
            <svg width="16" height="16" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
            </svg>
            Submit Anonymous Report
          </Link>
        </div>
      </section>

      {/* Register as Citizen */}
      <section className="px-4 py-10 sm:px-8 sm:py-14 max-w-[900px] mx-auto">
        <div className="text-[11px] font-bold uppercase tracking-widest mb-3" style={{ color: 'var(--green)' }}>Citizen Registration</div>
        <h2 className="text-2xl sm:text-[26px] font-bold mb-4" style={{ color: 'var(--text)', textWrap: 'balance' }}>
          Join as a Registered Citizen
        </h2>
        <p className="text-sm leading-relaxed mb-7 max-w-[560px]" style={{ color: 'var(--text-dim)' }}>
          Create an account to track your incident reports, receive updates on marine conditions,
          and contribute to citizen science data collection in the park.
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3 sm:gap-4 mb-7">
          {[
            { icon: '📋', title: 'Track Reports', desc: 'Follow up on every incident you submit' },
            { icon: '🔔', title: 'Get Alerts', desc: 'Receive marine condition updates' },
            { icon: '🔬', title: 'Citizen Science', desc: 'Contribute observations to research' },
            { icon: '🎯', title: 'Community', desc: 'Join a network of conservation stewards' },
          ].map((item) => (
            <div
              key={item.title}
              className="rounded-xl p-4"
              style={{ background: 'var(--surface)', border: '1px solid var(--border)', boxShadow: 'var(--card-shadow)' }}
            >
              <div className="text-2xl mb-2">{item.icon}</div>
              <div className="text-[13px] font-semibold mb-1" style={{ color: 'var(--text)' }}>{item.title}</div>
              <div className="text-xs" style={{ color: 'var(--text-muted)' }}>{item.desc}</div>
            </div>
          ))}
        </div>
        <Link
          href="/register"
          className="w-full sm:w-auto min-h-[46px] inline-flex items-center justify-center gap-2 px-7 py-3 rounded-[10px] text-sm font-bold no-underline text-white"
          style={{ background: 'linear-gradient(135deg, #00bcd4, #0077a8)', boxShadow: '0 4px 16px rgba(0,188,212,0.3)' }}
        >
          <svg width="16" height="16" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
            <path strokeLinecap="round" strokeLinejoin="round" d="M18 9v3m0 0v3m0-3h3m-3 0h-3m-2-5a4 4 0 11-8 0 4 4 0 018 0zM3 20a6 6 0 0112 0v1H3v-1z" />
          </svg>
          Create Citizen Account
        </Link>
      </section>

      {/* Contact */}
      <section
        className="px-4 py-10 sm:px-8"
        style={{ background: 'var(--surface2)', borderTop: '1px solid var(--border)' }}
      >
        <div className="max-w-[900px] mx-auto grid grid-cols-1 sm:grid-cols-3 gap-6">
          <div>
            <div className="text-[11px] font-bold uppercase tracking-widest mb-3" style={{ color: 'var(--teal)' }}>Contact</div>
            <div className="text-sm leading-loose" style={{ color: 'var(--text-dim)' }}>
              <div>Emergency: +1 (800) PARK-911</div>
              <div>Info Line: +1 (800) NDNP-INFO</div>
              <div>Email: info@ndnp-mpa.gov</div>
            </div>
          </div>
          <div>
            <div className="text-[11px] font-bold uppercase tracking-widest mb-3" style={{ color: 'var(--teal)' }}>Visitor Hours</div>
            <div className="text-sm leading-loose" style={{ color: 'var(--text-dim)' }}>
              <div>Mon–Fri: 7:00 AM – 6:00 PM</div>
              <div>Weekends: 8:00 AM – 5:00 PM</div>
              <div>Ranger Patrol: 24/7</div>
            </div>
          </div>
          <div>
            <div className="text-[11px] font-bold uppercase tracking-widest mb-3" style={{ color: 'var(--teal)' }}>Quick Links</div>
            <div className="text-sm leading-loose flex flex-col">
              <Link href="/dashboard/citizen" style={{ color: 'var(--teal)', textDecoration: 'none', fontWeight: 600 }}>Citizen Portal</Link>
              <Link href="/dashboard/citizen?tab=reports" style={{ color: 'var(--teal)', textDecoration: 'none', fontWeight: 600 }}>Check Report Status</Link>
              <Link href="/report" style={{ color: '#f87171', textDecoration: 'none' }}>Report an Incident</Link>
              <Link href="/register" style={{ color: 'var(--text-dim)', textDecoration: 'none' }}>Citizen Registration</Link>
              <Link href="/login" style={{ color: 'var(--text-muted)', textDecoration: 'none' }}>Citizen &amp; Staff Login</Link>
            </div>
          </div>
        </div>
      </section>

      <footer className="px-4 py-5 sm:px-8 text-center" style={{ borderTop: '1px solid var(--border)', background: 'var(--surface)' }}>
        <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
          © {new Date().getFullYear()} National Designated Natural Park — Marine Protected Area. All rights reserved.
        </p>
      </footer>
    </div>
  )
}
