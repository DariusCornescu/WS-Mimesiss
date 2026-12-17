/** CSS token mirrors for QR canvas rendering, Stripe Elements and manifests. */
export const BRAND = {
  /** Scoped project-story palette; mirrors --story-* in globals.css. */
  story: { background: '#171415', foreground: '#F2E5D5', accent: '#DFA6A1', mutedForeground: '#B9AAA8', copper: '#DC5A3A' },
  primary: '#761E23',
  /** Header bar burgundy; mirrors --brand-header. Used for the browser theme colour. */
  header: '#651B20',
  /** Mirrors --accent: links, focus and selection on the ivory account surface. */
  accent: '#A33D42',
  /** Deep burgundy keeps QR modules high-contrast against white. */
  primaryDeep: '#42191D',
  onPrimary: '#FFF8ED',
  background: '#FCF8F3',
  /** Mirrors --card and --muted; raised surfaces inside Stripe Elements. */
  card: '#FFFDF9',
  muted: '#F5ECE3',
  /** Mirrors --border; quiet dividers. */
  border: '#E8D4C3',
  foreground: '#42191D',
  destructive: '#A3262A',
  success: '#1E6B3A',
  warning: '#8A4B0F',
  mutedForeground: '#624C4D',
  /** Mirrors --input; form control borders. */
  neutralBorder: '#9C8580',
} as const;
