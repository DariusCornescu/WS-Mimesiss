'use client'

import { useId, useState } from 'react'
import { textPreview } from '@/lib/text-preview'
import styles from './PathProject.module.css'

/** A workshop description cut to a preview, with a button that shows the rest in place. */
export default function WorkshopDescription({ text }: { text: string }) {
  const [expanded, setExpanded] = useState(false)
  const id = useId()
  const { preview, truncated } = textPreview(text)
  return <div className={styles.workshopDescription}>
    <p id={id} className={styles.workshopText}>{expanded || !truncated ? text : preview}</p>
    {truncated && <button type="button" className={styles.readMore} aria-expanded={expanded} aria-controls={id} onClick={() => setExpanded(value => !value)}>
      {expanded ? 'Arată mai puțin' : 'Citește mai mult'}
    </button>}
  </div>
}
