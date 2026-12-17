import { notFound, redirect } from 'next/navigation'
import { ProjectDetail } from '@/components/asociatie/ProjectPages'
import { getProjectBySlug } from '@/lib/projects'
import { getPartners } from '@/lib/partners'
import { getPublishedAlbum } from '@/lib/gallery'
import type { BlockAlbum } from '@/components/asociatie/ProjectBlocks'
import { getProjectStoryCopy } from '@/lib/editable-project-content'
import { getTentStoryCopy } from '@/lib/project-story-content'
import ProjectStoryPage from '@/components/project-stories/ProjectStoryPage'
import { projects } from '@/components/project-stories/lib/content'
import { storyIdForSlug, storyRoutes } from '@/components/project-stories/lib/routes'
export async function generateMetadata({ params }: { params: Promise<{slug:string}> }) {
  const slug = (await params).slug
  const story = projects.find(project => project.id === storyIdForSlug(slug))
  if (story) return { title: story.title, description: story.description[0], alternates: { canonical: storyRoutes[story.id] } }
  const project = await getProjectBySlug(slug)
  return {title: project?.title || 'Proiect negăsit', description: project?.summary}
}
export default async function Page({ params }: {params:Promise<{slug:string}>}) {
  const slug = (await params).slug
  const storyId = storyIdForSlug(slug)
  if (storyId) return <ProjectStoryPage projectId={storyId} tentCopy={storyId === 'cort' ? await getTentStoryCopy() : undefined} storyCopy={storyId !== 'cort' ? await getProjectStoryCopy(storyId === 'bal' ? 'balul-bobocilor' : 'mimesiss') : undefined} />
  const project = await getProjectBySlug(slug)
  if (!project) notFound()
  if (project.kind === 'congress') redirect('/congres')
  const blocks = project.blocks ?? []
  // Only load what the page's blocks actually show.
  const partners = blocks.some(block => block.type === 'partners') ? await getPartners(true) : []
  const albumIds = [...new Set(blocks.flatMap(block => block.type === 'gallery' && block.albumId ? [block.albumId] : []))]
  const albums: Record<string, BlockAlbum> = {}
  for (const album of await Promise.all(albumIds.map(id => getPublishedAlbum(id)))) {
    if (album) albums[album.id] = { id: album.id, title: album.title, photos: album.photos.map(photo => ({ url: photo.url, alt: photo.alt })) }
  }
  return <ProjectDetail project={project} partners={partners.map(({ id, name, logo }) => ({ id, name, logo }))} albums={albums} />
}
