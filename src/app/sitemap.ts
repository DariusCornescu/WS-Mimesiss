import type { MetadataRoute } from 'next'
import { getPublishedProjects } from '@/lib/projects'
import { SITE_URL } from '@/lib/site'

/** Public pages that always exist. Project pages from the admin are added below. */
const STATIC_ROUTES = [
  '/',
  '/despre',
  '/contact',
  '/proiecte',
  '/proiecte/mimesiss',
  '/proiecte/path',
  '/proiecte/path/workshops',
  '/proiecte/path/inscrieri',
  '/proiecte/balul-bobocilor',
  '/proiecte/cortul-imm',
  '/congres',
  '/congres/info',
  '/congres/program',
  '/congres/workshops',
  '/congres/editii',
  '/congres/gallery',
  '/congres/reg',
  '/congres/ghid',
]

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  let projectRoutes: string[] = []
  try {
    projectRoutes = (await getPublishedProjects()).map(project => project.href)
  } catch (error) {
    // A database outage should not take the sitemap down; the fixed routes still apply.
    console.error('sitemap: published projects unavailable', error)
  }
  const routes = [...new Set([...STATIC_ROUTES, ...projectRoutes])]
  return routes.map(route => ({
    url: route === '/' ? SITE_URL : `${SITE_URL}${route}`,
    changeFrequency: route === '/' || route.startsWith('/congres/workshops') ? 'daily' : 'weekly',
    priority: route === '/' ? 1 : route.split('/').length === 2 ? 0.8 : 0.6,
  }))
}
