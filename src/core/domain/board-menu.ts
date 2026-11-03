/**
 * Entrées du menu du tableau et du menu de la colonne (TL2, UC-16) : calcul pur, sans texte d'écran, sans importation hors du noyau.
 * Il rend la **liste des clés** d'entrées disponibles d'après les droits (lus sans trace par l'écran), l'état du projet, la colonne
 * et la lecture seule ; les phrases vivent dans `kanban-menu-messages.ts`. Les tranches suivantes (archiver, copier, trier, replier)
 * **ajoutent** des clés ici sans réécrire les composants. Aucune entrée « bientôt » : une clé absente n'est jamais affichée,
 * même inactive. Un menu sans clé n'est pas affiché.
 */

export type ProjectState = 'active' | 'closed' | 'archived';

export type ColumnMenuKey = 'rename' | 'addTop' | 'fromTemplate' | 'sort' | 'insertLeft' | 'insertRight' | 'moveLeft' | 'moveRight' | 'fold' | 'copy' | 'limit' | 'selectAll' | 'moveAll' | 'archiveCards' | 'intake' | 'archive';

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
  /** T6b : « Trier… » : droit de trier (`board.sortColumn`) lu sans trace, projet actif, la colonne affiche au moins deux cartes. */
  canSort?: boolean;
  /** T6a : « Ajouter une colonne à gauche / à droite » : droit de ranger les colonnes, projet actif, moins de 30 colonnes (archivées comprises). */
  canInsert?: boolean;
  /** T6a : « Déplacer à gauche » : droit de ranger, projet actif, la colonne n'est pas la première colonne visible. */
  canMoveLeft?: boolean;
  /** T6a : « Déplacer à droite » : droit de ranger, projet actif, la colonne n'est pas la dernière colonne visible. */
  canMoveRight?: boolean;
  /** T6c : « Copier la colonne… » : droit de copier (`board.copyColumn`) lu sans trace, projet actif, moins de 30 colonnes (archivées comprises). */
  canCopy?: boolean;
  /** T6a : « Replier la colonne » : un état d'écran, offert même en lecture seule ; jamais pour la dernière colonne visible non repliée. */
  canFold?: boolean;
}

/** Entrées du menu d'une colonne, dans l'ordre d'affichage. Lecture seule : le repli seul (il n'écrit rien). */
export function columnMenuEntries(s: ColumnMenuState): ColumnMenuKey[] {
  if (s.provisional) return [];
  if (s.locked) return s.canFold === true ? ['fold'] : [];
  const keys: ColumnMenuKey[] = [];
  if (s.canRename) keys.push('rename');
  if (s.canAddTop) keys.push('addTop');
  if (s.canFromTemplate === true) keys.push('fromTemplate');
  if (s.canSort === true) keys.push('sort');
  if (s.canInsert === true) keys.push('insertLeft', 'insertRight');
  if (s.canMoveLeft === true) keys.push('moveLeft');
  if (s.canMoveRight === true) keys.push('moveRight');
  if (s.canFold === true) keys.push('fold');
  if (s.canCopy === true) keys.push('copy');
  if (s.canLimit) keys.push('limit');
  if (s.canSelectAll === true) keys.push('selectAll');
  if (s.canMoveAll === true) keys.push('moveAll');
  if (s.canArchiveCards === true) keys.push('archiveCards');
  if (s.canIntake === true) keys.push('intake');
  if (s.canArchive === true) keys.push('archive');
  return keys;
}

export type BoardMenuKey = 'columns' | 'foldAll' | 'unfoldAll' | 'labels' | 'select' | 'templates' | 'automations' | 'rules' | 'archive' | 'copyBoard' | 'saveModel' | 'print' | 'exportProject' | 'history' | 'close' | 'reopen';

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
  /** T11a : « Automatisations… » : le compte lit les boutons (droit lu sans trace), hors copie reçue ; la fenêtre se lit même projet clos. */
  canAutomations?: boolean;
  /** T12a : « Règles automatiques… » : le compte lit les règles (droit lu sans trace), hors copie reçue ; la fenêtre se lit même projet clos. */
  canRules?: boolean;
  /** T9b : « Copier le tableau… » : tableau libre lu en entier, droit de créer un projet ; offert aussi sur un projet clos ou archivé (c'est une lecture) ; jamais sur une copie reçue. */
  canCopyBoard?: boolean;
  /** T9b : « Garder comme modèle de tableau… » : mêmes conditions, avec un compte choisi (équipe) et le droit de garder un modèle. */
  canSaveModel?: boolean;
  /** T9c : « Imprimer en colonnes… » : tout compte qui lit le projet (lecture même partielle), tableau avec au moins une colonne, hors copie reçue ; offerte aussi sur un projet clos ou archivé (c'est une lecture). */
  canPrint?: boolean;
  /** T9c : « Exporter le projet… » : espace individuel, droit d'administration de sauvegarde lu sans trace, projet ni prêté ni donné, hors copie reçue ; offerte aussi sur un projet clos ou archivé. */
  canExportProject?: boolean;
  /** T6a : « Tout replier » : au moins deux colonnes visibles dont une autre que la première est dépliée ; un état d'écran, offert même en lecture seule. */
  canFoldAll?: boolean;
  /** T6a : « Tout déplier » : au moins une colonne est repliée. */
  canUnfoldAll?: boolean;
  /** Droits de clôture lus sans trace (`projects.close`, `projects.reopen`). */
  canClose: boolean;
  canReopen: boolean;
}

/** Entrées du menu du tableau, dans l'ordre d'affichage. L'historique du projet y est toujours, comme l'onglet « Historique ». */
export function boardMenuEntries(s: BoardMenuState): BoardMenuKey[] {
  const keys: BoardMenuKey[] = [];
  if (s.status === 'active' && !s.copy && s.canColumns) keys.push('columns');
  if (s.canFoldAll === true) keys.push('foldAll');
  if (s.canUnfoldAll === true) keys.push('unfoldAll');
  if (s.status === 'active' && !s.copy && s.canLabels) keys.push('labels');
  if (s.status === 'active' && !s.copy && s.canSelect === true) keys.push('select');
  if (s.status === 'active' && !s.copy && s.canTemplates === true) keys.push('templates');
  if (!s.copy && s.canAutomations === true) keys.push('automations');
  if (!s.copy && s.canRules === true) keys.push('rules');
  if (s.status === 'active' && !s.copy && s.canArchive === true) keys.push('archive');
  if (!s.copy && s.canCopyBoard === true) keys.push('copyBoard');
  if (!s.copy && s.canSaveModel === true) keys.push('saveModel');
  if (!s.copy && s.canPrint === true) keys.push('print');
  if (!s.copy && s.canExportProject === true) keys.push('exportProject');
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
