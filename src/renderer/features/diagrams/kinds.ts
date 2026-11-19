/** Sortes de schéma proposées à la création (chantier SCHEMAS) : carte d'idées (T2), procédure simple (T3). */
import type { DiagramKind } from '../../../core/diagrams';

export interface DiagramKindChoice {
  kind: DiagramKind;
  label: string;
  hint: string;
  /** Libellé du premier nœud d'une procédure (la carte d'idées part de son titre). */
  firstNode: string;
}

export const DIAGRAM_KIND_CHOICES: readonly DiagramKindChoice[] = [
  { kind: 'mindmap', label: 'Carte d’idées', hint: 'une idée centrale et ses branches', firstNode: 'Idée centrale' },
  { kind: 'procedure', label: 'Procédure', hint: 'des étapes, des décisions et des couloirs par acteur', firstNode: 'Début' },
];

export const DIAGRAM_KIND_LABELS: Readonly<Record<DiagramKind, string>> = { mindmap: 'Carte d’idées', procedure: 'Procédure' };
