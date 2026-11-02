/**
 * Insérer, déplacer et glisser les colonnes du tableau (T6a, UC-16, UC-42) : règles pures, sans importation hors du noyau.
 *
 * - **Une seule règle de rang** pour la fenêtre « Colonnes », l'ajout, le menu, le clavier et le glisser : le rang d'une colonne placée
 *   à côté d'une autre se calcule sur **tous** les rangs du tableau, colonnes archivées comprises (T4b : une archivée garde son rang) ;
 *   le service ne calcule jamais un rang, l'écran envoie une valeur absolue.
 * - **Glisser** : une colonne se glisse avec son propre type de données, jamais `text/plain` (celui d'une carte).
 * - **Colonne des cartes nouvelles** (point 4 de la fiche) : quand la première colonne visible change et que personne n'a rien choisi,
 *   l'ancienne première est gardée comme colonne des cartes nouvelles ; rien ne bouge sans que la personne le sache.
 */
import { BOARD_MAX_COLUMNS, compareFreeColumns, cutColumnName, rankForColumnMove, validateColumnLabel, validateNewColumns, type ColumnMove, type FreeColumn } from './board';
import { COPY_MAX_CARDS } from './board-selection';
import { ranksToAppend } from './board-archive';
import { compareRank } from './rank';

/** Type de données d'un glisser de colonne (celui d'une carte est `text/plain`). */
export const COLUMN_DRAG_TYPE = 'application/x-pos-column';

const UNKNOWN_ANCHOR_MESSAGE = 'Cette colonne n’existe plus : rouvrez le tableau et recommencez.';

export type Side = 'before' | 'after';

/**
 * Rang d'une colonne placée juste avant ou juste après `anchorId`, parmi **toutes** les colonnes (`all`, archivées comprises).
 * `movingId` : la colonne qui bouge (écartée du calcul) ; `null` pour une insertion. Aucun rang ne tient : la phrase de dépassement.
 */
export function rankBeside(all: readonly FreeColumn[], anchorId: string, side: Side, movingId: string | null): ColumnMove {
  const others = [...all].filter((c) => c.id !== movingId).sort(compareFreeColumns);
  const at = others.findIndex((c) => c.id === anchorId);
  if (at < 0) return { ok: false, message: UNKNOWN_ANCHOR_MESSAGE };
  return rankForColumnMove(others.map((c) => c.rank), side === 'before' ? at : at + 1);
}

/** Rang d'une colonne ajoutée à la fin du tableau : après la dernière colonne, archivées comprises. */
export function rankAtEnd(all: readonly FreeColumn[]): ColumnMove {
  return rankForColumnMove([...all].sort(compareFreeColumns).map((c) => c.rank), all.length);
}

/**
 * Rang d'une colonne `movingId` déposée à l'index `visibleIndex` parmi les colonnes **visibles** sans elle (celles que la personne voit).
 * Au bout : après la dernière visible. Le calcul se fait sur tous les rangs.
 */
export function placeAmongVisible(all: readonly FreeColumn[], visible: readonly FreeColumn[], movingId: string | null, visibleIndex: number): ColumnMove {
  const others = [...visible].filter((c) => c.id !== movingId).sort(compareFreeColumns);
  if (others.length === 0) return rankForColumnMove([...all].filter((c) => c.id !== movingId).map((c) => c.rank), 0);
  if (visibleIndex < others.length) return rankBeside(all, others[Math.max(0, visibleIndex)]!.id, 'before', movingId);
  return rankBeside(all, others[others.length - 1]!.id, 'after', movingId);
}

/** Où va `id` s'il se décale d'une place (`-1` gauche, `1` droite) parmi les colonnes visibles : à côté de la voisine ; `null` au bord. */
export function neighbourPlacement(visibleIds: readonly string[], id: string, delta: -1 | 1): { anchorId: string; side: Side } | null {
  const at = visibleIds.indexOf(id);
  if (at < 0) return null;
  const neighbour = visibleIds[at + delta];
  if (neighbour === undefined) return null;
  return { anchorId: neighbour, side: delta < 0 ? 'before' : 'after' };
}

export interface ColumnBox {
  id: string;
  left: number;
  right: number;
}

/** Index d'insertion d'un glisser de colonne parmi les colonnes **sans** la colonne glissée : celles dont le milieu est à gauche du pointeur. */
export function columnDropIndex(pointerX: number, boxes: readonly ColumnBox[], draggedId: string | null): number {
  return boxes.filter((b) => b.id !== draggedId && (b.left + b.right) / 2 < pointerX).length;
}

/** Le glisser en cours porte-t-il une colonne ? (`dataTransfer.types`, lisible pendant `dragover`.) */
export function dragCarriesColumn(types: readonly string[] | undefined): boolean {
  return !!types && types.includes(COLUMN_DRAG_TYPE);
}

/**
 * Colonne des cartes nouvelles à garder quand l'ordre des colonnes visibles passe de `before` à `after` (identifiants). `chosen` : le choix
 * déjà fait (le réglage de la colonne des cartes nouvelles), `null` si personne n'a rien choisi. Un choix qui ne désigne plus une colonne visible vaut « aucun choix ».
 * Rend `{ keep }` (l'ancienne première) quand la première colonne change sans choix ; `null` sinon.
 */
export function firstColumnChange(before: readonly string[], after: readonly string[], chosen: string | null): { keep: string } | null {
  if (before.length === 0) return null;
  if (chosen !== null && before.includes(chosen)) return null;
  return after[0] === before[0] ? null : { keep: before[0]! };
}

/** Nom et plafond d'une colonne insérée : 30 colonnes au plus, archivées comprises ; nom de la règle des noms. */
export function validateInsertion(existing: number, name: string): { ok: true; label: string } | { ok: false; message: string } {
  if (existing + 1 > BOARD_MAX_COLUMNS) return { ok: false, message: `Un tableau compte ${BOARD_MAX_COLUMNS} colonnes au plus.` };
  return validateColumnLabel(name);
}

/* ------------------------------------------------------------------------------------- Plan d'un déplacement ou d'une insertion */

/** Marque, dans un plan, la colonne que l'étape `create` vient de créer (son identifiant est donné par le service). */
export const CREATED = '@created';

export type ArrangeStep =
  /** `setIntakeColumn` : `cardIds` = les cartes sans rangement, rangées dans `previousId` par la même opération. */
  | { kind: 'intake'; columnId: string; previousId: string; cardIds: string[] }
  /** `board.updateColumn` (rang seul). */
  | { kind: 'rank'; id: string; rank: string }
  /** `board.createColumn`. */
  | { kind: 'create'; label: string; rank: string };

export type ArrangeAction =
  | { kind: 'move'; id: string; anchorId: string; side: Side }
  | { kind: 'insert'; label: string; anchorId: string; side: Side };

export interface ArrangeInput {
  /** Toutes les colonnes du tableau, archivées comprises. */
  all: readonly FreeColumn[];
  /** Colonnes visibles (non archivées). */
  visible: readonly FreeColumn[];
  /** Colonne des cartes nouvelles déjà choisie (le réglage de la colonne des cartes nouvelles), `null` : aucun choix. */
  chosen: string | null;
  /** Cartes sans rangement (rangées dans l'ancienne première par le réglage). */
  unplaced: readonly string[];
  action: ArrangeAction;
}

export interface ArrangePlan {
  ok: true;
  steps: ArrangeStep[];
  /** Colonne gardée comme colonne des cartes nouvelles parce que la première colonne visible change, ou `null`. */
  keep: string | null;
  /** Identifiants visibles dans l'ordre obtenu (`@created` pour la colonne insérée). */
  after: string[];
}

const CHOOSE_FIRST_MESSAGE = 'Choisir la colonne des cartes nouvelles se fait depuis un tableau.';
export const ARRANGE_TOO_MANY_UNPLACED = 'Plus de 500 cartes n’ont pas de colonne : rangez-en d’abord une partie dans une colonne, puis recommencez.';

function orderAfter(visible: readonly string[], action: ArrangeAction): string[] {
  const without = visible.filter((id) => id !== (action.kind === 'move' ? action.id : null));
  const at = without.indexOf(action.anchorId);
  const index = at < 0 ? without.length : action.side === 'before' ? at : at + 1;
  return [...without.slice(0, index), action.kind === 'move' ? action.id : CREATED, ...without.slice(index)];
}

/**
 * Écritures d'un déplacement ou d'une insertion, **dans l'ordre**. Le rang est calculé ici (tous les rangs) ; le service ne calcule rien.
 * Quand la première colonne visible change et que personne n'a rien choisi, l'ancienne première est gardée comme colonne des cartes
 * nouvelles **avant** le geste : `setIntakeColumn` ne fait rien sur la colonne qui reçoit déjà (rien à choisir), on passe donc par une
 * autre colonne visible (les cartes sans rangement sont rangées dans l'ancienne première, puis le choix revient sur elle). Sans autre
 * colonne visible (insertion à gauche de l'unique colonne), la colonne est d'abord créée à droite, sert de relais, puis passe à gauche.
 * Si une écriture suivante échoue, l'état visible reste celui d'avant : les cartes ne bougent pas, la seule trace est le choix explicite.
 */
export function planArrangement(input: ArrangeInput): ArrangePlan | { ok: false; message: string } {
  const { all, visible, chosen, unplaced, action } = input;
  if (unplaced.length > 500) return { ok: false, message: ARRANGE_TOO_MANY_UNPLACED };
  const sortedVisible = [...visible].sort(compareFreeColumns);
  const visibleIds = sortedVisible.map((c) => c.id);
  if (!visibleIds.includes(action.anchorId)) return { ok: false, message: UNKNOWN_ANCHOR_MESSAGE };
  if (action.kind === 'move' && (!visibleIds.includes(action.id) || action.id === action.anchorId)) return { ok: false, message: UNKNOWN_ANCHOR_MESSAGE };
  if (action.kind === 'insert') {
    const check = validateInsertion(all.length, action.label);
    if (!check.ok) return { ok: false, message: check.message };
  }
  const after = orderAfter(visibleIds, action);
  const rank = rankBeside(all, action.anchorId, action.side, action.kind === 'move' ? action.id : null);
  if (!rank.ok) return { ok: false, message: rank.message };
  const final: ArrangeStep = action.kind === 'move' ? { kind: 'rank', id: action.id, rank: rank.rank } : { kind: 'create', label: action.label.trim(), rank: rank.rank };
  const change = firstColumnChange(visibleIds, after.map((id) => (id === CREATED ? '@new' : id)), chosen);
  if (!change) return { ok: true, steps: [final], keep: null, after };
  const keep = change.keep;
  const relay = visibleIds.find((id) => id !== keep);
  if (relay !== undefined) {
    return {
      ok: true,
      keep,
      after,
      steps: [
        { kind: 'intake', columnId: relay, previousId: keep, cardIds: [...unplaced] },
        { kind: 'intake', columnId: keep, previousId: relay, cardIds: [] },
        final,
      ],
    };
  }
  // Une seule colonne visible, insérée à sa gauche : la nouvelle colonne passe par la droite, le temps du réglage.
  if (action.kind !== 'insert') return { ok: false, message: CHOOSE_FIRST_MESSAGE };
  const right = rankBeside(all, keep, 'after', null);
  if (!right.ok) return { ok: false, message: right.message };
  return {
    ok: true,
    keep,
    after,
    steps: [
      { kind: 'create', label: action.label.trim(), rank: right.rank },
      { kind: 'intake', columnId: CREATED, previousId: keep, cardIds: [...unplaced] },
      { kind: 'intake', columnId: keep, previousId: CREATED, cardIds: [] },
      { kind: 'rank', id: CREATED, rank: rank.rank },
    ],
  };
}

/**
 * Colonne des cartes nouvelles **explicitement choisie** par les écritures déjà faites (`done` premières étapes du plan), ou `null` quand le
 * plan n'a encore rien choisi. `createdId` : l'identifiant donné par le service à la colonne créée par le plan. Sert à dire la vérité quand le
 * geste échoue au milieu : après le premier réglage, c'est la colonne relais qui reçoit les cartes nouvelles, pas encore l'ancienne première.
 */
export function intakeAfterSteps(steps: readonly ArrangeStep[], done: number, createdId: string | null): string | null {
  let chosen: string | null = null;
  for (const s of steps.slice(0, done)) if (s.kind === 'intake') chosen = s.columnId === CREATED ? (createdId ?? s.columnId) : s.columnId;
  return chosen;
}

export interface ArrangeApi {
  intake(columnId: string, previousId: string, cardIds: string[]): Promise<void>;
  rank(id: string, rank: string): Promise<void>;
  /** Rend l'identifiant de la colonne créée. */
  create(label: string, rank: string): Promise<string>;
}

/** Joue les écritures d'un plan dans l'ordre ; s'arrête à la première qui échoue (`done` : écritures déjà faites). */
export async function runArrangement(api: ArrangeApi, steps: readonly ArrangeStep[]): Promise<{ ok: true } | { ok: false; done: number; error: unknown }> {
  let created: string | null = null;
  const real = (id: string) => (id === CREATED ? (created ?? id) : id);
  for (let i = 0; i < steps.length; i++) {
    const s = steps[i]!;
    try {
      if (s.kind === 'create') created = await api.create(s.label, s.rank);
      else if (s.kind === 'rank') await api.rank(real(s.id), s.rank);
      else await api.intake(real(s.columnId), real(s.previousId), s.cardIds);
    } catch (error) {
      return { ok: false, done: i, error };
    }
  }
  return { ok: true };
}

/* ---------------------------------------------------------------------------------------------------------------------- Repli */

/**
 * Règles du repli (un état d'écran, jamais écrit) : `visibleIds` dans l'ordre, `folded` les identifiants repliés. On ne replie pas la
 * dernière colonne visible non repliée ; « Tout replier » garde la première colonne dépliée. Un état qui replierait tout est ramené à rien.
 */
export function effectiveFolded(visibleIds: readonly string[], folded: ReadonlySet<string>): ReadonlySet<string> {
  const keep = new Set(visibleIds.filter((id) => folded.has(id)));
  return keep.size >= visibleIds.length ? new Set() : keep;
}

export interface FoldRules {
  canFold(id: string): boolean;
  /** Colonnes que « Tout replier » replie (toutes sauf la première visible, hors celles déjà repliées). */
  foldAllIds: string[];
  canUnfoldAll: boolean;
}

export function foldRules(visibleIds: readonly string[], folded: ReadonlySet<string>): FoldRules {
  const now = effectiveFolded(visibleIds, folded);
  const open = visibleIds.filter((id) => !now.has(id));
  return {
    canFold: (id) => visibleIds.includes(id) && !now.has(id) && open.length > 1,
    foldAllIds: visibleIds.slice(1).filter((id) => !now.has(id)),
    canUnfoldAll: now.size > 0,
  };
}

/** Rang ordinal en français pour une annonce : « 1re », « 2e », « 3e ». */
export const ordinalFr = (n: number): string => (n === 1 ? '1re' : `${n}e`);

/* ------------------------------------------------------------------------------------------ Copier une colonne (T6c) */

export const COPY_NAME_PREFIX = 'Copie de ';

/** Nom proposé pour la copie d'une colonne : « Copie de X », coupé à 60 signes par `cutColumnName` (idempotent : `cut(cut(x)) = cut(x)`). */
export const copyColumnName = (label: string): string => cutColumnName(`${COPY_NAME_PREFIX}${label}`);

/** Rang de la copie : juste à droite de la source, calculé sur **tous** les rangs (archivées comprises), comme toute insertion. */
export const rankAfterSource = (all: readonly FreeColumn[], sourceId: string): ColumnMove => rankBeside(all, sourceId, 'after', null);

/** Plafond de 30 colonnes (archivées comprises) : la phrase du refus, ou `null`. Même phrase que l'ajout d'une colonne. */
export const copyColumnProblem = (existing: number): string | null => validateNewColumns(existing, 1);

/** « La colonne avec ses cartes » : possible jusqu'à la borne du moteur de copie d'une carte (T5), et s'il y a une carte à copier. */
export const COPY_WITH_CARDS_EMPTY = 'Cette colonne n’a aucune carte à copier.';
export const copyWithCardsProblem = (count: number): { reason: string } | null =>
  count === 0 ? { reason: COPY_WITH_CARDS_EMPTY } : count > COPY_MAX_CARDS ? { reason: `Cette colonne a plus de ${COPY_MAX_CARDS} cartes : la copie de cartes en compte ${COPY_MAX_CARDS} au plus.` } : null;

/**
 * Où ranger les copies des cartes dans la colonne neuve : `column` est la colonne copiée, **cartes affichées** (archivées exclues, filtre
 * ignoré), dans l'ordre d'affichage. Les rangs d'origine sont repris quand ils sont distincts et non vides ; sinon des rangs sont ajoutés à la
 * fin. Rend, pour chaque carte, le rang absolu de sa copie (le même ordre que l'original). Aucune règle de copie de carte ici (T5 décide).
 */
export function copyCardRanks(column: readonly { id: string; rank?: string | undefined }[]): Map<string, string> {
  const ranks = column.map((c) => c.rank ?? '');
  const reusable = ranks.every((r) => r !== '') && new Set(ranks).size === ranks.length;
  const sortedRanks = reusable ? [...ranks].sort(compareRank) : ranksToAppend(null, column.length);
  const out = new Map<string, string>();
  column.forEach((c, i) => out.set(c.id, sortedRanks[i]!));
  return out;
}

/** Résumé du Journal d'une copie de colonne : le nom de la source et celui de la copie, jamais un nombre de cartes ni un titre. */
export const columnCopiedSummary = (source: string, copy: string): string => `Colonne « ${cutColumnName(source)} » copiée sous le nom « ${cutColumnName(copy)} »`;
