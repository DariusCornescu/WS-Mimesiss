import { ProjectListing } from '@/components/asociatie/ProjectPages'
import { getPublishedProjects, type ProjectCard } from '@/lib/projects'
import { projects as stories, type StoryProject } from '@/components/project-stories/lib/content'
import { storyRoutes } from '@/components/project-stories/lib/routes'
import { withPathProject } from '@/lib/path-project'

export const metadata = { title: 'Proiecte', description: 'Proiectele Asociației Studenților în Medicină Militară.', alternates: { canonical: '/proiecte' } }

/** Card for a story page that has no published project document behind it. */
function storyCard(story: StoryProject): ProjectCard {
  return {
    slug: storyRoutes[story.id].replace('/proiecte/', ''),
    title: story.id === 'cort' ? 'Cortul IMM' : story.title,
    kicker: story.kicker || undefined,
    summary: story.subtitle || story.description[0],
    coverImage: story.hero,
    coverPositionX: 50,
    coverPositionY: 50,
    kind: story.id === 'mimesiss' ? 'congress' : 'standard',
    span: '',
    href: storyRoutes[story.id],
  }
}

/**
 * The index of every project, linking to each one's own page. The MIMESISS
 * story lives only at /proiecte/mimesiss, so it is no longer duplicated here.
 */
export default async function Page() {
  const published = withPathProject(await getPublishedProjects())
  const missing = stories.filter(story => !published.some(project => project.href === storyRoutes[story.id])).map(storyCard)
  const congress = missing.filter(card => card.kind === 'congress')
  return <ProjectListing projects={[...congress, ...published, ...missing.filter(card => card.kind !== 'congress')]} />
}
