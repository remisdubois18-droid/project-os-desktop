/** Styles de titre qu'une page Word de Project OS reçoit avec la charte (D-691). À part : le lecteur des pages les reconnaît comme siens. */
export const CHARTER_STYLES = [
  { id: 'ProjectOsTitre', name: 'Title', color: 'accent' },
  { id: 'ProjectOsTitre1', name: 'heading 1', color: 'accent' },
  { id: 'ProjectOsTitre2', name: 'heading 2', color: 'second' },
  { id: 'ProjectOsTitre3', name: 'heading 3', color: 'accent' },
] as const;

const PREFIX = CHARTER_STYLES[0].id;
export const isCharterStyle = (id: string): boolean => CHARTER_STYLES.some((s) => s.id === id);
/** Style d'un titre (`level` absent) ou d'un intertitre. */
export const charterStyleOf = (level?: number): string => `${PREFIX}${level ?? ''}`;
