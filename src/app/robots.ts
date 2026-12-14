import type { MetadataRoute } from 'next'
import { SITE_URL } from '@/lib/site'

/** Account, payment and admin areas stay out of search; everything else is crawlable. */
const PRIVATE_PREFIXES = ['/admin/', '/api/', '/auth/', '/dashboard/', '/payment', '/preview/', '/qr/', '/ticket/', '/sign-in', '/sign-up', '/unauthorized']

export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: '*', allow: '/', disallow: PRIVATE_PREFIXES },
    sitemap: `${SITE_URL}/sitemap.xml`,
    host: SITE_URL,
  }
}
