import type { Metadata, Viewport } from 'next'
import { Geist, Geist_Mono } from 'next/font/google'
import './globals.css'
import Container from '@/ui/Container/Container'
import { ThemeProvider } from 'next-themes'
import { IndexedDBProvider } from '@/components/providers/indexedDB'
import { AppHeader } from '@/components/Layout/AppHeader'
import { ToastProvider } from '@/components/providers/toast'
import { GlobalLoader, LoadingProvider } from '@/components/providers/loading'
import { SettingsProvider } from '@/components/providers/settings'

const geistSans = Geist({
  variable: '--font-geist-sans',
  subsets: ['latin'],
})

const geistMono = Geist_Mono({
  variable: '--font-geist-mono',
  subsets: ['latin'],
})

export const metadata: Metadata = {
  title: 'Time Tracker',
  description: 'Track your time effectively',
  manifest: '/manifest.json',
  icons: {
    icon: [
      {
        url: '/icons/favicon-196.png',
        type: 'image/png',
        sizes: '196x196',
      },
    ],
    apple: [
      {
        url: '/icons/apple-icon-180.png',
        type: 'image/png',
        sizes: '180x180',
      },
    ],
  },
  appleWebApp: {
    capable: true,
    title: 'Time Tracker',
  },
}

export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#f8fafc' },
    { media: '(prefers-color-scheme: dark)', color: '#000000' },
  ],
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <meta name="mobile-web-app-capable" content="yes" />
      </head>
      <body
        className={`${geistSans.variable} ${geistMono.variable} antialiased`}
      >
        <ThemeProvider
          attribute="class"
          defaultTheme="system"
          enableSystem
          disableTransitionOnChange
        >
          <LoadingProvider>
            <SettingsProvider>
              <IndexedDBProvider>
                <ToastProvider focusFallbackId="app-content">
                  <div className="grid min-h-dvh grid-rows-[auto_auto_1fr]">
                    <AppHeader />
                    <GlobalLoader />
                    <Container
                      id="app-content"
                      tabIndex={-1}
                      className="grid min-w-0"
                    >
                      {children}
                    </Container>
                  </div>
                </ToastProvider>
              </IndexedDBProvider>
            </SettingsProvider>
          </LoadingProvider>
        </ThemeProvider>
      </body>
    </html>
  )
}
