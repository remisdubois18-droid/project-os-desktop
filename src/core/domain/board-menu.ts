/**
 * Entrées du menu du tableau et du menu de la colonne (TL2, UC-16) : calcul pur, sans texte d'écran, sans importation hors du noyau.
 * Il rend la **liste des clés** d'entrées disponibles d'après les droits (lus sans trace par l'écran), l'état du projet, la colonne
 * et la lecture seule ; les phrases vivent dans `kanban-menu-messages.ts`. Les tranches suivantes (archiver, copier, trier, replier)
 * **ajoutent** des clés ici sans réécrire les composants. Aucune entrée « bientôt » : une clé absente n'est jamais affichée,
 * même inactive. Un menu sans clé n'est pas affiché.
 */

export type ProjectState = 'active' | 'closed' | 'archived';

export type ColumnMenuKey = 'rename' | 'addTop' | 'fromTemplate' | 'limit' | 'selectAll' | 'moveAll' | 'archiveCards' | 'intake' | 'archive';

export interface ColumnMenuState {
  /** Colonne provisoire d'un tableau sans colonne (identifiant vide, jamais modifiable). */
  provisional: boolean;
  /** Lecture seule du tableau (projet clos ou archivé, copie) ou repli (lecture limitée, copie partielle) : même drapeau que le glisser. */
  locked: boolean;
  /** Droit de renommer une colonne (`board.updateColumn`). */
  canRename: boolean;
  /** Droits de l'ajout en tête : créer une carte **et** la placer (réordonner dans la première colonne, ranger dans les autres). */
  canAddTop: boolean;
  /** Droit de régler la limite de cartes (`board.setLimit`) : lecture complète, droit acquis, projet actif. */
  canLimit: boolean;
  /** T4b : « Archiver la colonne » : droit d’archiver et de restaurer une colonne, lu sans trace, projet actif, ni colonne des cartes nouvelles ni dernière colonne visible. */
  canArchive?: boolean;
  /** T4b : « Archiver toutes les cartes de cette colonne » : droits acquis, projet actif, la colonne affiche au moins une carte. */
  canArchiveCards?: boolean;
  /** T4b : « Déplacer toutes les cartes… » : droit acquis, projet actif, la colonne affiche au moins une carte et une autre colonne visible existe. */
  canMoveAll?: boolean;
  /** T4b : « Faire de cette colonne celle des cartes nouvelles » : droit acquis, projet actif (inactive, avec sa raison, quand elle l'est déjà). */
  canIntake?: boolean;
  /** T5a : « Choisir toutes les cartes de cette colonne » : le mode « Choisir des cartes » est ouvert et la colonne affiche au moins une carte. */
  canSelectAll?: boolean;
  /** T5b : « Ajouter une carte depuis un modèle… » : droit de créer et de ranger, lecture des modèles acquise, au moins un modèle utilisable dans ce tableau, projet actif. */
  canFromTemplate?: boolean;
}

/** Entrées du menu d'une colonne, dans l'ordre d'affichage. */
export function columnMenuEntries(s: ColumnMenuState): ColumnMenuKey[] {
  if (s.provisional || s.locked) return [];
  const keys: ColumnMenuKey[] = [];
  if (s.canRename) keys.push('rename');
  if (s.canAddTop) keys.push('addTop');
  if (s.canFromTemplate === true) keys.push('fromTemplate');
  if (s.canLimit) keys.push('limit');
  if (s.canSelectAll === true) keys.push('selectAll');
  if (s.canMoveAll === true) keys.push('moveAll');
  if (s.canArchiveCards === true) keys.push('archiveCards');
  if (s.canIntake === true) keys.push('intake');
  if (s.canArchive === true) keys.push('archive');
  return keys;
}

export type BoardMenuKey = 'columns' | 'labels' | 'select' | 'templates' | 'archive' | 'history' | 'close' | 'reopen';

export interface BoardMenuState {
  status: ProjectState;
  /** Le compte peut régler les colonnes (droit lu sans trace), le projet est actif et le tableau a au moins une colonne. */
  canColumns: boolean;
  /** Copie partielle : ni étiquettes ni clôture. */
  copy: boolean;
  /** Le compte peut créer ou gérer les étiquettes et les lit (lecture non limitée). */
  canLabels: boolean;
  /** T4a : le compte lit l'archive des cartes (droit lu sans trace, lecture non limitée) : l'entrée « Éléments archivés… » ouvre le panneau. */
  canArchive?: boolean;
  /** T5a : « Choisir des cartes » : écriture possible sur le tableau, projet actif, hors copie reçue et hors repli en lecture limitée ; absente quand le mode est déjà ouvert. */
  canSelect?: boolean;
  /** T5b : « Modèles de carte… » : le compte lit les modèles (droit lu sans trace, lecture entière du projet), projet actif, hors copie reçue. */
  canTemplates?: boolean;
  /** Droits de clôture lus sans trace (`projects.close`, `projects.reopen`). */
  canClose: boolean;
  canReopen: boolean;
}

/** Entrées du menu du tableau, dans l'ordre d'affichage. L'historique du projet y est toujours, comme l'onglet « Historique ». */
export function boardMenuEntries(s: BoardMenuState): BoardMenuKey[] {
  const keys: BoardMenuKey[] = [];
  if (s.status === 'active' && !s.copy && s.canColumns) keys.push('columns');
  if (s.status === 'active' && !s.copy && s.canLabels) keys.push('labels');
  if (s.status === 'active' && !s.copy && s.canSelect === true) keys.push('select');
  if (s.status === 'active' && !s.copy && s.canTemplates === true) keys.push('templates');
  if (s.status === 'active' && !s.copy && s.canArchive === true) keys.push('archive');
  keys.push('history');
  if (!s.copy) {
    if (s.status === 'active' && s.canClose) keys.push('close');
    if (s.status === 'closed' && s.canReopen) keys.push('reopen');
  }
  return keys;
}

/** Phrase à dire à côté du menu : un projet archivé ne se clôture ni ne se rouvre. */
export function boardMenuNote(s: Pick<BoardMenuState, 'status' | 'copy'>): 'archived' | null {
  return s.status === 'archived' && !s.copy ? 'archived' : null;
}
