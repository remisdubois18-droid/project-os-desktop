/**
 * Clavier de l'arbre (motif `treegrid` de WAI-ARIA, BAO-2) : touche → action, pur. Alt + Maj + flèches = « abaisser » et
 * « remonter » (même raccourci que MS Project) ; Alt + flèche haut ou bas range la ligne, comme dans le Gantt (D-1389).
 */
export type WbsKeyAction = 'up' | 'down' | 'first' | 'last' | 'expand' | 'collapse' | 'toChild' | 'toParent' | 'open' | 'in' | 'out' | 'moveUp' | 'moveDown';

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
    if (e.key === 'ArrowRight') return 'in';
    if (e.key === 'ArrowLeft') return 'out';
    return null;
  }
  if (e.altKey && canMove && !e.shiftKey) return e.key === 'ArrowUp' ? 'moveUp' : e.key === 'ArrowDown' ? 'moveDown' : null;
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
