import Image from 'next/image'
import type { ReactNode } from 'react'
import { associationMission, associationPillars, associationStats } from '@/lib/association-content'
import styles from './AboutShowcase.module.css'

/**
 * "Cine suntem" and "Ce facem", shared by the homepage and /despre so the two
 * pages describe the association the same way: a statement, the figures on one
 * dark strip, then the three activities as photo tiles.
 */
export default function AboutShowcase({ id, eyebrow = 'Cine suntem', actions, anchors = false }: {
  /** Prefix for the heading ids, unique per page. */
  id: string
  eyebrow?: string
  actions?: ReactNode
  /** Adds the #misiune and #activitati anchors used on /despre. */
  anchors?: boolean
}) {
  return (
    <section className={styles.about} aria-labelledby={`${id}-title`}>
      <div id={anchors ? 'misiune' : undefined} className={styles.intro}>
        <p className={styles.eyebrow}>{eyebrow}</p>
        <h2 id={`${id}-title`} className={styles.statement}>Studenți care învață <em>unii de la alții.</em></h2>
        <div className={styles.introRow}>
          <p className={styles.lead}>{associationMission}</p>
          <dl className={styles.stats}>
            {associationStats.map(stat => <div key={stat.label}><dt>{stat.label}</dt><dd>{stat.value}</dd></div>)}
          </dl>
        </div>
      </div>
      <div id={anchors ? 'activitati' : undefined} className={styles.activities}>
        <h3 className={styles.eyebrow}>Ce facem</h3>
        <ul className={styles.bento}>
          {associationPillars.map((pillar, index) => <li key={pillar.title}>
            <Image src={pillar.image} alt="" fill sizes={index === 0 ? '(max-width: 767px) 100vw, 56vw' : '(max-width: 767px) 100vw, 44vw'} className={styles.photo} />
            <div className={styles.tileCopy}>
              <span className={styles.tileIndex} aria-hidden="true">{String(index + 1).padStart(2, '0')}</span>
              <h4>{pillar.title}</h4>
              <p>{pillar.text}</p>
            </div>
          </li>)}
        </ul>
      </div>
      {actions && <div className={styles.actions}>{actions}</div>}
    </section>
  )
}
