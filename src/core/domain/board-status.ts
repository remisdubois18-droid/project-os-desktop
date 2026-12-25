/**
 * Tranche l3-6 (D-293 Q28) : « déplacer une carte change son statut », au choix du chef de projet, pour son projet. Règle unique,
 * pure, sans importation hors du noyau : employée par l'écran (`use-board-state.ts`, `use-status-follow.ts`) et par les trois contrôles
 * de liste du service (`archive.ts` `shownCards` et `unplacedCards`, `sort-copy.ts` `shownIn`), pour que l'écran et le service voient
 * la même colonne pour chaque carte.
 *
 * Une **colonne-statut** est une colonne de départ d'un tableau à statuts (identifiant calculé par le service, `startColumnId`, jamais
 * recalculé ici : le noyau n'a pas `node:crypto`) qui existe encore dans le tableau. En mode « Oui », une carte est dans la
 * colonne-statut visible de son statut, sauf si elle est rangée dans une colonne libre, qui l'emporte. Une colonne-statut archivée ne
 * masque que les cartes parties avec elle : une carte qui prend ce statut plus tard reste visible (une carte bloquée ne disparaît jamais).
 * Rien n'est écrit par cette règle : c'est un affichage dérivé, identique sur tous les postes qui ont le même état. En mode « Non », la
 * règle d'avant s'applique (D-66) ; sans réponse, c'est « Oui » (D-321, `followsStatusOf`).
 */
import type { BoardState } from '../contracts/api/boards';
import type { MethodDefinition, ViewDef, WorkflowDef } from '../contracts/method';
import { boardMode } from './board';

/** Une colonne-statut : colonne de départ existante ↔ statut de la méthode. */
export interface StatusColumn {
  columnId: string;
  stateKey: string;
}

/** Ce que la règle lit d'un tableau. */
export interface StatusLayout {
  /** Le statut suit la colonne : vrai par défaut et pour « Oui », faux seulement si le chef de projet a choisi « Non » (`followsStatusOf`). */
  follows: boolean;
  /** Colonnes-statuts **visibles** (non archivées). */
  statusColumns: readonly StatusColumn[];
  /** Colonnes-statuts archivées : les cartes qui y sont rangées et qui ont encore ce statut sont masquées avec elles. */
  archivedStatusColumns: readonly StatusColumn[];
  /** Colonnes visibles du tableau. */
  visibleIds: ReadonlySet<string>;
  /** Toutes les colonnes du tableau, archivées comprises. */
  knownIds: ReadonlySet<string>;
}

/** Une carte vue par la règle : son rangement brut (`raw`, absent : aucun) et son statut. */
export interface CardPlace {
  raw: string | null | undefined;
  state: string | null;
}

export const STATUS_CHOICE_INELIGIBLE = 'Les cartes de ce projet n’ont pas de statuts communs : déplacer une carte ne peut que la ranger.';

/** Couples colonne ↔ statut, dans l'ordre des statuts : la colonne de départ de chaque statut, gardée si elle existe encore. */
export function statusColumnPairs(workflow: Pick<WorkflowDef, 'states'>, existingIds: Iterable<string>, idOf: (stateKey: string) => string): StatusColumn[] {
  const existing = new Set(existingIds);
  const out: StatusColumn[] = [];
  for (const state of workflow.states) {
    const columnId = idOf(state.key);
    if (existing.has(columnId)) out.push({ columnId, stateKey: state.key });
  }
  return out;
}

/** Colonne-statut visible d'un statut, ou `undefined`. */
export const statusColumnOf = (layout: Pick<StatusLayout, 'statusColumns'>, state: string | null): string | undefined =>
  state === null ? undefined : layout.statusColumns.find((c) => c.stateKey === state)?.columnId;

/** Statut que suit une colonne (colonne-statut visible), ou `null`. */
export const stateOfColumn = (layout: Pick<StatusLayout, 'statusColumns'>, columnId: string): string | null =>
  layout.statusColumns.find((c) => c.columnId === columnId)?.stateKey ?? null;

/**
 * Colonne où est une carte ; `undefined` : la colonne des cartes nouvelles. Une colonne archivée se rend aussi : la carte est masquée
 * avec elle. Dans l'ordre : « Non » → le rangement brut ; rangée dans une colonne libre, archivée ou non → elle ; sinon (sans rangement,
 * colonne disparue ou colonne-statut) → la colonne visible de son statut ; à défaut le rangement brut.
 *
 * Statut dont la colonne est archivée : la carte n'est masquée que si elle y est rangée. Archiver une colonne y range les cartes qu'elle
 * montre (`archiveColumn`), et un changement de statut les en sort (`leaveArchivedStatus`). Toute autre carte de ce statut reste visible :
 * dans la colonne visible où elle est rangée, sinon avec les cartes nouvelles.
 */
export function effectivePlacement(p: StatusLayout & CardPlace): string | undefined {
  const raw = p.raw ?? undefined;
  if (!p.follows) return raw;
  const isStatusColumn = [...p.statusColumns, ...p.archivedStatusColumns].some((c) => c.columnId === raw);
  if (raw !== undefined && p.knownIds.has(raw) && !isStatusColumn) return raw;
  const shown = statusColumnOf(p, p.state);
  if (shown !== undefined) return shown;
  const archived = statusColumnOf({ statusColumns: p.archivedStatusColumns }, p.state);
  if (archived === undefined) return raw;
  return raw !== undefined && (raw === archived || p.visibleIds.has(raw)) ? raw : undefined;
}

/** Rangements effectifs à donner à `freeBoardColumns` (qui n'est pas modifiée) : une ligne par carte qui a une colonne effective. */
export function effectivePlacements(
  cards: readonly { id: string; state: string | null }[],
  placements: readonly { itemId: string; columnId: string }[],
  layout: StatusLayout,
): { itemId: string; columnId: string }[] {
  const raw = new Map(placements.map((p) => [p.itemId, p.columnId]));
  const out: { itemId: string; columnId: string }[] = [];
  for (const card of cards) {
    const columnId = effectivePlacement({ ...layout, raw: raw.get(card.id), state: card.state });
    if (columnId !== undefined) out.push({ itemId: card.id, columnId });
  }
  return out;
}

/** Carte « sans colonne » : sans rangement valable et, en mode « Oui », sans colonne pour son statut (celle que la colonne d'accueil reçoit). */
export function needsIntake(p: StatusLayout & CardPlace): boolean {
  const at = effectivePlacement(p);
  return at === undefined || !p.knownIds.has(at);
}

export type DropIntent = { kind: 'reorder' } | { kind: 'place' } | { kind: 'transition'; to: string };

/**
 * Ce que fait un dépôt de la carte (colonne affichée `columnId`) dans la colonne `target` : réordonner dans sa colonne ; ranger (colonne
 * libre, même statut, mode « Non », carte sans statut) ; ou changer son statut (mode « Oui », colonne-statut d'un autre statut).
 */
export function dropIntent(card: { state: string | null; columnId: string | null }, target: string, layout: Pick<StatusLayout, 'follows' | 'statusColumns'>): DropIntent {
  if (card.columnId === target) return { kind: 'reorder' };
  if (!layout.follows || card.state === null) return { kind: 'place' };
  const to = stateOfColumn(layout, target);
  return to !== null && to !== card.state ? { kind: 'transition', to } : { kind: 'place' };
}

/**
 * Références des cartes qui changeraient de colonne en passant le choix à `nextFollows` : rien ne change en silence. `intakeId` : colonne
 * des cartes nouvelles (celle d'une carte sans colonne effective visible).
 */
export function switchPreview(
  cards: readonly { id: string; ref: string; state: string | null }[],
  placements: readonly { itemId: string; columnId: string }[],
  layout: StatusLayout & { intakeId: string | null },
  nextFollows: boolean,
): string[] {
  const raw = new Map(placements.map((p) => [p.itemId, p.columnId]));
  const shownIn = (follows: boolean, card: { id: string; state: string | null }): string | null => {
    const at = effectivePlacement({ ...layout, follows, raw: raw.get(card.id), state: card.state });
    return at !== undefined && layout.knownIds.has(at) ? at : layout.intakeId;
  };
  return cards.filter((c) => shownIn(layout.follows, c) !== shownIn(nextFollows, c)).map((c) => c.ref);
}

export type StatusEligibility = 'ok' | 'no-shared-status' | 'no-status-column';

/** Vues Kanban dont tous les types partagent un même statut (mode `fixed` de `boardMode`). */
export function sharedStatusViews(def: MethodDefinition, views: readonly ViewDef[]): ViewDef[] {
  return views.filter((v) => v.kind === 'kanban' && boardMode(def, v).mode === 'fixed');
}

/** Le projet peut-il suivre les statuts ? Aucune vue à statuts communs ; des statuts communs sans aucune colonne-statut ; ou oui. */
export function statusEligibility(def: MethodDefinition, views: readonly ViewDef[], statusColumnsByView: Readonly<Record<string, readonly StatusColumn[]>>): StatusEligibility {
  const fixed = sharedStatusViews(def, views);
  if (fixed.length === 0) return 'no-shared-status';
  return fixed.some((v) => (statusColumnsByView[v.key]?.length ?? 0) > 0) ? 'ok' : 'no-status-column';
}

/**
 * Audit US-029 (UX-04) : des colonnes nommées comme les statuts suivent le statut **par défaut**. Sans réponse du chef de projet, déplacer une
 * carte change son statut ; seul un « Non » explicite fait du tableau un simple rangement. Règle unique, lue par le service et par l'écran.
 */
export const followsStatusOf = (choice: { followsStatus: boolean } | null | undefined): boolean => choice?.followsStatus !== false;

/** Phrase du Journal du choix. */
export function statusChoiceSummary(follows: boolean): string {
  return follows
    ? 'Déplacer une carte change désormais son statut et l’avancement du projet (choix du chef de projet)'
    : 'Déplacer une carte ne change plus son statut ni l’avancement du projet (choix du chef de projet)';
}

/** Disposition que lit la règle d'affichage, d'après l'état lu du tableau ; `null` : tableau sans statuts communs (ou non lu). */
export function layoutFromBoard(board: BoardState | null, archived: ReadonlySet<string>): StatusLayout | null {
  if (!board || !board.statusColumns) return null;
  const known = board.columns.map((c) => c.id);
  return {
    follows: followsStatusOf(board.statusChoice),
    statusColumns: board.statusColumns.filter((c) => !archived.has(c.columnId)),
    archivedStatusColumns: board.statusColumns.filter((c) => archived.has(c.columnId)),
    visibleIds: new Set(known.filter((id) => !archived.has(id))),
    knownIds: new Set(known),
  };
}
