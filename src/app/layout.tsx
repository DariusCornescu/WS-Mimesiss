import type { Metadata, Viewport } from "next";
import { Inter, JetBrains_Mono } from "next/font/google";
import AuthBoundary from '@/components/auth/AuthBoundary';
import MobileTabBar from '@/components/navigation/MobileTabBar';
import { SpeedInsights } from '@vercel/speed-insights/next';
import { Analytics } from '@vercel/analytics/react';
import GoogleAnalytics from '@/components/analytics/GoogleAnalytics';
import { ToastProvider } from "@/components/ui/ToastProvider";
import Header from "@/components/ui/Header";
import "./globals.css";
import Footer from "@/components/ui/Footer";
import { AppSettingsProvider } from '@/contexts/AppSettingsContext';
import { getAppSettings } from '@/lib/settings';
import PublicSurface from '@/components/asociatie/PublicSurface';
import { BRAND } from '@/lib/brand';
import { OG_IMAGE, SITE_URL } from '@/lib/site';

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
  display: "swap",
  preload: true,
  fallback: ['system-ui', 'arial'],
});

const jetbrainsMono = JetBrains_Mono({
  variable: "--font-jetbrains-mono",
  subsets: ["latin"],
  display: "swap",
  preload: false, // Less critical font
  fallback: ['Consolas', 'Monaco', 'monospace'],
});

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  // Radacina site-ului este acum asociatia; congresul isi pune propria
  // metadata din src/app/congres/layout.tsx.
  title: {
    default: "ASMM — Asociația Studenților în Medicină Militară",
    template: "%s | ASMM"
  },
  description: "Asociația Studenților în Medicină Militară (ASMM) — proiectele, echipa și congresul MIMESISS. Workshopuri practice, conferințe și comunicări științifice pentru studenții la medicina militară.",
  keywords: [
    "ASMM",
    "MIMESISS",
    "PATH",
    "medicina militară",
    "studenți medicină",
    "workshopuri medicale",
    "comunicări științifice",
    "congres medical",
    "cercetare medicală",
    "medicină de urgență"
  ],
  authors: [{ name: "Asociația Studenților în Medicină Militară (ASMM)" }],
  creator: "ASMM",
  publisher: "ASMM",
  formatDetection: {
    email: false,
    address: false,
    telephone: false,
  },
  icons: {
    icon: [
      { url: '/favicon.ico', sizes: 'any', type: 'image/x-icon' },
      { url: '/icons/favicon-96x96.png', sizes: '96x96', type: 'image/png' },
    ],
    apple: { url: '/icons/apple-touch-icon.png', sizes: '180x180', type: 'image/png' },
    shortcut: '/favicon.ico',
  },
  manifest: '/manifest.webmanifest',
  openGraph: {
    type: "website",
    locale: "ro_RO",
    url: "/",
    siteName: "ASMM",
    title: "ASMM — Asociația Studenților în Medicină Militară",
    description: "Asociația Studenților în Medicină Militară (ASMM) — proiectele, echipa și congresul MIMESISS. Workshopuri practice, conferințe și comunicări științifice pentru studenții la medicina militară.",
    images: [OG_IMAGE],
  },
  twitter: {
    card: "summary_large_image",
    title: "ASMM — Asociația Studenților în Medicină Militară",
    description: "Asociația Studenților în Medicină Militară (ASMM) — proiectele, echipa și congresul MIMESISS. Workshopuri practice, conferințe și comunicări științifice pentru studenții la medicina militară.",
    images: [OG_IMAGE.url],
    creator: "@asmm_romania",
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-video-preview": -1,
      "max-image-preview": "large",
      "max-snippet": -1,
    },
  },
  category: "education",
};

// The browser bar matches the burgundy header, and `cover` lets the
// env(safe-area-inset-*) paddings in the header and stories take effect.
export const viewport: Viewport = {
  themeColor: BRAND.header,
  viewportFit: 'cover',
  colorScheme: 'dark',
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const appSettings = await getAppSettings()

  return (
    <html lang="ro" className="dark">
      <head>
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link rel="dns-prefetch" href="https://vitals.vercel-insights.com" />
        <link rel="dns-prefetch" href="https://va.vercel-scripts.com" />
        {/* Critical first-paint colours must match :root in globals.css. */}
        <style dangerouslySetInnerHTML={{__html: `:root{--background:340.000 6.977% 8.431%;--foreground:33.103 52.727% 89.216%}body{margin:0;background:hsl(var(--background));color:hsl(var(--foreground))}`}} />
      </head>
      <body className={`${inter.variable} ${jetbrainsMono.variable} antialiased bg-background text-foreground min-h-screen`}>
        <AuthBoundary>
          <AppSettingsProvider settings={appSettings}>
            <ToastProvider>
              <PublicSurface>
                <Header />
                <main id="site-main" tabIndex={-1} className="min-h-[calc(100svh-var(--header-h))] bg-gradient-to-br from-background via-background/95 to-background">
                  {children}
                </main>
                <Footer />
                <MobileTabBar />
              </PublicSurface>
            </ToastProvider>
          </AppSettingsProvider>
        </AuthBoundary>
        <SpeedInsights />
        <Analytics />
        <GoogleAnalytics />
      </body>
    </html>
  );
}
