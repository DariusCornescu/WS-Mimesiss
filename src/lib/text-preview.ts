/**
 * A short preview of a long description, for cards that expand on demand.
 *
 * Prefers ending on a whole first paragraph; otherwise cuts at the last word
 * boundary before `max` and adds an ellipsis. Text that is only slightly over
 * the limit stays whole, since a button that reveals a few words wastes a tap.
 */
export function textPreview(text: string, max = 220): { preview: string; truncated: boolean } {
  const full = text.trim()
  if (full.length <= max + 40) return { preview: full, truncated: false }

  const firstParagraph = full.split(/\n\s*\n/)[0].trim()
  if (firstParagraph.length >= max * 0.5 && firstParagraph.length <= max + 40) return { preview: firstParagraph, truncated: true }

  const cut = full.slice(0, max)
  const boundary = cut.search(/\s+\S*$/)
  const preview = (boundary > max * 0.6 ? cut.slice(0, boundary) : cut).replace(/[\s,;:–—-]+$/, '')
  return { preview: `${preview}…`, truncated: true }
}
