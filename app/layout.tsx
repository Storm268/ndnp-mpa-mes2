import type { Metadata, Viewport } from 'next'
import PWARegister from '@/components/PWARegister'
import OfflineBar from '@/components/offline/OfflineBar'
import { ThemeProvider } from '@/components/theme-provider'
import { DeviceProvider } from '@/lib/device'
import './globals.css'
import 'leaflet/dist/leaflet.css'
import 'leaflet.markercluster/dist/MarkerCluster.css'
import 'leaflet.markercluster/dist/MarkerCluster.Default.css'

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000'

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: 'NDNP MPA-MES',
  description: "Marine Protected Area Management & Ecological System — Nelson's Dockyard National Park",
  openGraph: {
    title: 'NDNP MPA-MES',
    description: "Marine Protected Area Management & Ecological System — Nelson's Dockyard National Park",
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'NDNP MPA-MES',
    description: "Marine Protected Area Management & Ecological System — Nelson's Dockyard National Park",
  },
  robots: { index: false, follow: false },
  manifest: '/manifest.json',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: 'NDNP MPA-MES',
  },
  icons: {
    icon: [
      { url: '/icons/favicon-32.png', sizes: '32x32', type: 'image/png' },
      { url: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
    ],
    apple: [{ url: '/icons/apple-touch-icon.png', sizes: '180x180', type: 'image/png' }],
  },
}

export const viewport: Viewport = {
  themeColor: '#00bcd4',
  width: 'device-width',
  initialScale: 1,
  minimumScale: 1,
  maximumScale: 5,
  userScalable: true,
  viewportFit: 'cover',
}

const DEVICE_BOOT_SCRIPT = `
(function(){
  try {
    var w = window.innerWidth || document.documentElement.clientWidth || 1280;
    var h = window.innerHeight || document.documentElement.clientHeight || 800;
    var ua = navigator.userAgent || '';
    var coarse = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
    var touch = coarse || (navigator.maxTouchPoints > 0);
    var phoneUA = /iphone|ipod|android.*mobile|windows phone|blackberry/i.test(ua);
    var tabletUA = /ipad|tablet|playbook|silk|(android(?!.*mobile))/i.test(ua) || (navigator.maxTouchPoints > 0 && /macintosh/i.test(ua));
    var d = 'laptop';
    if (w < 768) d = 'phone';
    else if (touch && (phoneUA || h <= 480) && w < 960) d = 'phone';
    else if (w < 1024) d = 'tablet';
    else if (touch && tabletUA && w <= 1366) d = 'tablet';
    document.documentElement.dataset.device = d;
    document.documentElement.dataset.orientation = w >= h ? 'landscape' : 'portrait';
    document.documentElement.dataset.touch = String(!!touch);
  } catch (e) {}
})();
`

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <meta name="mobile-web-app-capable" content="yes" />
        <meta name="application-name" content="NDNP MPA-MES" />
        <meta name="msapplication-TileColor" content="#020b14" />
        <meta name="msapplication-TileImage" content="/icons/icon-192.png" />
        <script dangerouslySetInnerHTML={{ __html: DEVICE_BOOT_SCRIPT }} />
      </head>
      <body style={{ fontFamily: 'var(--font-jakarta), system-ui, sans-serif' }}>
        <ThemeProvider
          attribute="data-theme"
          defaultTheme="default"
          enableSystem={false}
          themes={['light', 'dark', 'default']}
        >
          <DeviceProvider>
            <OfflineBar />
            {children}
            <PWARegister />
          </DeviceProvider>
        </ThemeProvider>
      </body>
    </html>
  )
}
