/** CSS token mirrors for QR canvas rendering, Stripe Elements and manifests. */
export const BRAND = {
  /** Scoped project-story palette; mirrors --story-* in globals.css. */
  story: { background: '#171415', foreground: '#F2E5D5', accent: '#DFA6A1', mutedForeground: '#B9AAA8', copper: '#DC5A3A' },
  primary: '#7D292F',
  /** Header bar burgundy; mirrors --brand-header. Used for the browser theme colour. */
  header: '#651B20',
  accent: '#DFA6A1',
  /** Deep burgundy keeps QR modules high-contrast against white. */
  primaryDeep: '#42191D',
  onPrimary: '#F2E5D5',
  background: '#171415',
  foreground: '#F2E5D5',
  destructive: '#F87171',
  success: '#5BCB80',
  warning: '#F5B444',
  mutedForeground: '#B9AAA8',
  neutralBorder: '#806B6E',
} as const;
