import styles from './auth.module.css'

/**
 * Frame for every sign-in step. `card={false}` leaves out the card for pages
 * that render the provider's own widget, which already draws one.
 */
export default function AuthShell({ children, card = true }: { children: React.ReactNode; card?: boolean }) {
  return (
    <div className={styles.page}>
      <div className={card ? styles.card : styles.bare}>
        <p className={styles.eyebrow}>Cont ASMM</p>
        {children}
      </div>
    </div>
  )
}
