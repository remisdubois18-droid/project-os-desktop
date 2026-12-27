/** Sortes de schéma proposées à la création (chantier SCHEMAS) : carte d'idées (T2), procédure simple (T3) ; tableau blanc (TABLEAU-BLANC, TB-5). */
import type { AnyDiagramKind, DiagramColor } from '../../../core/diagrams';

export interface DiagramKindChoice {
  kind: AnyDiagramKind;
  label: string;
  hint: string;
  /** Libellé du premier nœud d'une procédure (la carte d'idées part de son titre). */
  firstNode: string;
}

export const DIAGRAM_KIND_CHOICES: readonly DiagramKindChoice[] = [
  { kind: 'mindmap', label: 'Carte d’idées', hint: 'une idée centrale et ses branches', firstNode: 'Idée centrale' },
  { kind: 'procedure', label: 'Procédure', hint: 'des étapes, des décisions et des couloirs par acteur', firstNode: 'Début' },
  { kind: 'orgchart', label: 'Organigramme', hint: 'des personnes, leur fonction et leur responsable', firstNode: 'Responsable' },
  { kind: 'whiteboard', label: 'Tableau blanc', hint: 'des formes, des notes, du texte, des flèches et des tracés à main levée', firstNode: '' },
];

export const DIAGRAM_KIND_LABELS: Readonly<Record<AnyDiagramKind, string>> = { mindmap: 'Carte d’idées', procedure: 'Procédure', orgchart: 'Organigramme', whiteboard: 'Tableau blanc' };

/** Noms des couleurs d'un schéma, communs à l'éditeur des schémas et à celui du tableau blanc (TB-D19 : une seule écriture). */
export const DIAGRAM_COLOR_LABELS: Readonly<Record<DiagramColor, string>> = { neutral: 'Neutre', blue: 'Bleu', green: 'Vert', yellow: 'Jaune', orange: 'Orange', red: 'Rouge', purple: 'Violet' };
