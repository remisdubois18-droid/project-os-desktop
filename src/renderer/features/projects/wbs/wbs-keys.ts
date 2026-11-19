/**
 * Clavier de l'arbre (motif `treegrid` de WAI-ARIA, BAO-2) : touche → action, pur. Alt + Maj + flèches = « abaisser » et
 * « remonter » (même raccourci que MS Project) ; Alt + flèches seules ne sont pas reprises (prises par le Kanban et le Gantt).
 */
export type WbsKeyAction = 'up' | 'down' | 'first' | 'last' | 'expand' | 'collapse' | 'toChild' | 'toParent' | 'open' | 'indent' | 'outdent';

export interface WbsKey {
  key: string;
  altKey: boolean;
  shiftKey: boolean;
  ctrlKey: boolean;
  metaKey: boolean;
}

export function wbsKeyAction(e: WbsKey, row: { hasChildren: boolean; expanded: boolean; level: number }, canMove: boolean): WbsKeyAction | null {
  if (e.ctrlKey || e.metaKey) return null;
  if (e.altKey && e.shiftKey) {
    if (!canMove) return null;
    if (e.key === 'ArrowRight') return 'indent';
    if (e.key === 'ArrowLeft') return 'outdent';
    return null;
  }
  if (e.altKey || e.shiftKey) return null;
  switch (e.key) {
    case 'ArrowUp':
      return 'up';
    case 'ArrowDown':
      return 'down';
    case 'Home':
      return 'first';
    case 'End':
      return 'last';
    case 'Enter':
      return 'open';
    case 'ArrowRight':
      return row.hasChildren ? (row.expanded ? 'toChild' : 'expand') : null;
    case 'ArrowLeft':
      return row.hasChildren && row.expanded ? 'collapse' : row.level > 1 ? 'toParent' : null;
    default:
      return null;
  }
}
