import type { NextConfig } from 'next'

const local = process.env.SUPABASE_INTERNAL_URL
const supabaseHost = process.env.NEXT_PUBLIC_SUPABASE_URL?.startsWith('https://') ? new URL(process.env.NEXT_PUBLIC_SUPABASE_URL).hostname : null

const headers = [
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
  ...(process.env.VERCEL ? [{ key: 'Content-Security-Policy', value: "frame-ancestors 'self'; object-src 'none'; base-uri 'self'" }] : []),
]

const config: NextConfig = {
  poweredByHeader: false,
  allowedDevOrigins: ['*.e2b.app'],
  experimental: { serverActions: { bodySizeLimit: '4mb', allowedOrigins: local ? ['*.e2b.app', 'localhost:3000'] : [] } },
  images: { remotePatterns: supabaseHost ? [{ protocol: 'https', hostname: supabaseHost, pathname: '/storage/v1/object/**' }] : [] },
  serverExternalPackages: ['pdfkit'],
  outputFileTracingIncludes: { '/api/admin/bpl/**': ['./node_modules/@expo-google-fonts/hind-siliguri/{400Regular,700Bold}/*.ttf', './public/images/logo.png'] },
  // Older notifications link to a page name that never existed.
  redirects: async () => [{ source: '/admin/approvals', destination: '/admin/applications', permanent: false }],
  headers: async () => [{ source: '/:path*', headers },
    // Made to be shown inside other websites. It holds no session and no form.
    ...(process.env.VERCEL ? [{ source: '/live/:slug/embed', headers: [{ key: 'Content-Security-Policy', value: "frame-ancestors *; object-src 'none'; base-uri 'self'" }] }] : [])],
  // Local development only: the browser reaches the local API through the same origin.
  rewrites: async () => (local ? [{ source: '/supabase-local/:path*', destination: `${local}/:path*` }] : []),
}
export default config
