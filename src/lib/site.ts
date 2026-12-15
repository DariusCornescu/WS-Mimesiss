/** Production origin, used whenever NEXT_PUBLIC_SITE_URL is unset or invalid. */
export const DEFAULT_SITE_URL = 'https://asmm.ro'

/**
 * Canonical origin for metadata, robots.txt and the sitemap, without a trailing
 * slash. Set NEXT_PUBLIC_SITE_URL to point previews or staging at their own host.
 */
export function resolveSiteUrl(value: string | undefined = process.env.NEXT_PUBLIC_SITE_URL): string {
  if (!value) return DEFAULT_SITE_URL
  try {
    const url = new URL(value)
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return DEFAULT_SITE_URL
    return url.origin
  } catch {
    return DEFAULT_SITE_URL
  }
}

export const SITE_URL = resolveSiteUrl()

/** Default share preview (public/og-image.jpg, 1200×630), reused by sections that override openGraph. */
export const OG_IMAGE = {
  url: '/og-image.jpg',
  width: 1200,
  height: 630,
  alt: 'Echipa ASMM la congresul MIMESISS 2025',
}
