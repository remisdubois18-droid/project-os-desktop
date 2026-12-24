/**
 * Tableau Kanban : les deux modes de colonnes (D1B, UC-16, UC-37, UC-42). Fonctions pures, sans importation hors du noyau.
 *
 * - **Fixe** : les types de la vue partagent un même flux ; les colonnes sont les étapes de la méthode. Le projet peut en
 *   régler l'affichage (nom, ordre, masquage, regroupement) sans jamais en ajouter ni toucher la méthode.
 * - **Libre** : aucun type de la vue n'a de flux ; les colonnes sont celles que la personne construit.
 * - **Mélangé** : refusé par la validation de la méthode ; l'écran le dit au lieu de s'effondrer.
 *
 * Le rang d'une colonne est celui de `rank.ts` (clé fractionnaire, comparée octet à octet). L'espace des rangs de colonnes
 * est séparé de celui des cartes : on ne les compare jamais entre eux. Aucune règle ne se fonde sur une heure de ligne.
 */
import type { MethodDefinition, StateCategory, ViewDef, WorkflowDef } from '../contracts/method';
import { compareRank, rankBetween, rankFromIndex } from './rank';
import { isBlankText, plural } from './text';

/** Bornes partagées par l'écran et le service (décision à ratifier : 30 colonnes, 60 signes, 10 créées d'un coup). */
export const BOARD_MAX_COLUMNS = 30;
export const BOARD_LABEL_MAX = 60;
/** Caractères refusés dans un nom de colonne : contrôle (sauts de ligne, tabulation, nul…) et séparateurs de ligne ou de paragraphe. */
export const BOARD_LABEL_CONTROL = /[\p{Cc}\p{Zl}\p{Zp}]/u;
export const BOARD_LABEL_CONTROL_MESSAGE = 'Le nom d’une colonne ne peut pas contenir de saut de ligne ni de caractère de contrôle.';
export const BOARD_CREATE_MAX = 10;
/** Cartes rangées d'un coup quand une colonne est retirée. */
export const BOARD_REMOVE_MAX_CARDS = 500;

/** Identifiant de la colonne provisoire d'un tableau libre sans colonne (non modifiable, jamais écrite). */
export const PROVISIONAL_COLUMN_ID = '';
export const PROVISIONAL_COLUMN_LABEL = 'Cartes';

export const COLUMN_RANK_OVERFLOW_MESSAGE = 'Cette colonne a été déplacée trop de fois à cet endroit : placez-la ailleurs.';
const UNKNOWN_COLUMN_MESSAGE = 'Cette colonne n’existe plus : rouvrez la fenêtre et recommencez.';

/* ---------------------------------------------------------------------------------------------------------- Mode */

export type BoardMode = 'fixed' | 'free' | 'mixed';
export type BoardModeInfo = { mode: 'fixed'; workflow: WorkflowDef } | { mode: 'free'; workflow: null } | { mode: 'mixed'; workflow: null };

/** Mode du tableau d'une vue, lu dans la méthode (jamais choisi) : un flux partagé, aucun flux, ou un mélange. */
export function boardMode(def: MethodDefinition, view: Pick<ViewDef, 'typeKeys'>): BoardModeInfo {
  const flows = new Set<string>();
  for (const key of view.typeKeys) {
    const type = def.objectTypes.find((t) => t.key === key);
    if (!type) return { mode: 'mixed', workflow: null };
    flows.add(type.workflow ?? '');
  }
  if (flows.size !== 1) return { mode: 'mixed', workflow: null };
  const key = [...flows][0]!;
  if (key === '') return { mode: 'free', workflow: null };
  const workflow = def.workflows.find((w) => w.key === key);
  return workflow ? { mode: 'fixed', workflow } : { mode: 'mixed', workflow: null };
}

/* -------------------------------------------------------------------------------------------- Rang d'une colonne */

export type ColumnMove = { ok: true; rank: string } | { ok: false; message: string };

/**
 * Rang d'une colonne déposée à `index` parmi les autres (leurs rangs, dans l'ordre affiché, sans la colonne déplacée).
 * Voisines de rang égal : la colonne se place après le groupe égal. Échec du calcul (aucun rang ne tient, clé trop longue) :
 * rien n'est envoyé, l'ordre reste, la phrase est à afficher.
 */
export function rankForColumnMove(otherRanks: readonly string[], index: number): ColumnMove {
  const at = Math.max(0, Math.min(index, otherRanks.length));
  const before = at > 0 ? otherRanks[at - 1]! : null;
  let after: string | null = at < otherRanks.length ? otherRanks[at]! : null;
  if (before !== null && after !== null && compareRank(before, after) >= 0) {
    after = otherRanks.slice(at).find((r) => compareRank(r, before) > 0) ?? null;
  }
  try {
    return { ok: true, rank: rankBetween(before, after) };
  } catch {
    return { ok: false, message: COLUMN_RANK_OVERFLOW_MESSAGE };
  }
}

/* --------------------------------------------------------------------------------------------- Mode fixe */

/** Réglage d'affichage d'une étape de la méthode, pour un projet. `null` : valeur de la méthode. */
export interface DisplaySetting {
  stateKey: string;
  label: string | null;
  hidden: boolean;
  rank: string | null;
  mergedInto: string | null;
}

export interface FixedColumn {
  /** Clé de l'étape de la méthode (`data-state`), même quand la colonne est renommée. */
  key: string;
  /** Nom affiché. */
  label: string;
  /** Nom de l'étape dans la méthode. */
  methodLabel: string;
  renamed: boolean;
  category: StateCategory;
  rank: string;
  hidden: boolean;
  /** Étapes dont les cartes sont montrées dans cette colonne : la sienne d'abord, puis celles qu'elle accueille. */
  stateKeys: string[];
  isInitial: boolean;
  /** Colonne hôte valable (regroupement retenu), ou `null`. */
  mergedInto: string | null;
}

interface Resolved extends FixedColumn {
  position: number;
  /** Hôte valable, ou `null`. */
  host: string | null;
}

function resolve(workflow: WorkflowDef, settings: readonly DisplaySetting[]): Resolved[] {
  const byKey = new Map(settings.map((x) => [x.stateKey, x]));
  const known = new Set(workflow.states.map((st) => st.key));
  const base = workflow.states.map((st, position): Resolved => {
    const set = byKey.get(st.key);
    const isInitial = st.key === workflow.initial;
    const name = set?.label?.trim() ?? '';
    const label = name === '' ? st.label : name;
    return {
      key: st.key,
      label,
      methodLabel: st.label,
      renamed: label !== st.label,
      category: st.category,
      rank: set?.rank ?? rankFromIndex(position + 1),
      // La colonne de départ ne se masque pas : un réglage reçu pour elle est ignoré.
      hidden: !!set?.hidden && !isInitial,
      stateKeys: [st.key],
      isInitial,
      mergedInto: null,
      position,
      host: null,
    };
  });
  const find = (key: string) => base.find((c) => c.key === key)!;
  // Un regroupement n'est retenu que s'il est sans chaîne ni cycle, vers une colonne affichée, et si la colonne regroupée n'est pas masquée ni celle de départ.
  for (const c of base) {
    const target = byKey.get(c.key)?.mergedInto ?? null;
    if (target === null || !known.has(target) || target === c.key) continue;
    const host = find(target);
    if (c.isInitial || c.hidden || host.hidden) continue;
    if ((byKey.get(host.key)?.mergedInto ?? null) !== null) continue;
    c.host = host.key;
    c.mergedInto = host.key;
  }
  // Une colonne qui accueille ne doit pas être elle-même regroupée (déjà exclu ci-dessus), et un hôte garde ses étapes.
  for (const c of base) if (c.host) find(c.host).stateKeys.push(c.key);
  for (const c of base) c.stateKeys.sort((a, b) => (a === c.key ? -1 : b === c.key ? 1 : find(a).position - find(b).position));
  return base;
}

const byRankThenPosition = (a: Resolved, b: Resolved): number => compareRank(a.rank, b.rank) || a.position - b.position;

/**
 * Colonnes affichées d'un tableau à étapes : méthode ⨝ réglages. Une ligne pour une étape inconnue est ignorée ; une étape
 * nouvelle apparaît visible, à sa place. Les colonnes regroupées ne figurent plus à part : leurs étapes sont dans l'hôte.
 */
export function fixedBoardColumns(workflow: WorkflowDef, settings: readonly DisplaySetting[]): { shown: FixedColumn[]; hidden: FixedColumn[]; all: FixedColumn[] } {
  const sorted = resolve(workflow, settings).sort(byRankThenPosition);
  const strip = ({ position: _p, host: _h, ...rest }: Resolved): FixedColumn => rest;
  return {
    shown: sorted.filter((c) => !c.hidden && c.host === null).map(strip),
    hidden: sorted.filter((c) => c.hidden).map(strip),
    // Toutes les étapes dans l'ordre de la méthode ⨝ réglages, masquées et regroupées comprises (fenêtre « Colonnes »).
    all: sorted.map(strip),
  };
}

/* ------------------------------------------------------------------------------- Colonnes de départ (K-LIBRE) */

/** Colonne de départ d'un flux : une par étape non regroupée, à renommer, déplacer et retirer librement ensuite. */
export interface StartColumn {
  /** Clé de l'étape dont elle reprend le nom (sert à calculer l'identifiant déterministe de la colonne). */
  key: string;
  label: string;
  rank: string;
  /** Étapes dont les cartes y sont rangées au départ : la sienne d'abord, puis celles qu'elle accueillait. */
  stateKeys: string[];
}

/**
 * Nom d'une colonne bâti sur un libellé d'étape (120 signes au plus) : espaces autour retirés, puis coupé à 60 signes sans
 * séparer une paire de substitution ni un signe de ses accents décomposés, puis espaces de fin retirés. **Idempotente** :
 * `cutColumnName(cutColumnName(x)) === cutColumnName(x)`. Vide si le nom n'a rien de visible.
 */
export function cutColumnName(name: string): string {
  const text = name.trim();
  if (text.length <= BOARD_LABEL_MAX) return text;
  let end = BOARD_LABEL_MAX;
  // Jamais la moitié d'un signe hors plan de base (paire de substitution).
  if (/[\uD800-\uDBFF]/.test(text.charAt(end - 1))) end -= 1;
  // Jamais un accent décomposé séparé de sa lettre : on recule jusqu'à la lettre, qui sort aussi.
  while (end > 0 && /^\p{M}/u.test(text.slice(end))) {
    end -= 1;
    if (end > 0 && /[\uDC00-\uDFFF]/.test(text.charAt(end)) && /[\uD800-\uDBFF]/.test(text.charAt(end - 1))) end -= 1;
  }
  const cut = text.slice(0, end).trimEnd();
  return cut === '' ? text.slice(0, BOARD_LABEL_MAX).trim() : cut;
}

/**
 * Colonnes de départ d'un flux, d'après l'ancien affichage des étapes (`fixedBoardColumns`) : une colonne par étape qui n'est
 * pas regroupée (une étape **masquée** a la sienne, visible), dans l'ordre d'affichage d'avant (rang réglé, puis position),
 * nom réglé ou nom de la méthode coupé par `cutColumnName`, **place `rankFromIndex(i + 1)`** (les rangs réglés ne servent qu'à
 * fixer l'ordre). Flux vide : aucune colonne.
 */
export function startColumns(workflow: WorkflowDef, settings: readonly DisplaySetting[]): StartColumn[] {
  return fixedBoardColumns(workflow, settings)
    .all.filter((c) => c.mergedInto === null)
    .map((c, i): StartColumn => ({
      key: c.key,
      label: cutColumnName(c.label) || cutColumnName(c.methodLabel),
      rank: rankFromIndex(i + 1),
      stateKeys: c.stateKeys,
    }));
}

/** Colonne de départ d'une carte d'après son étape ; `undefined` : carte sans étape ou d'une étape inconnue de la méthode. */
export function startColumnOf(columns: readonly StartColumn[], state: string | null): StartColumn | undefined {
  return state === null ? undefined : columns.find((c) => c.stateKeys.includes(state));
}

/**
 * Colonnes liées aux statuts qui manquent dans `existing` (studio-1), chacune juste après celle du statut d'avant, à défaut juste avant
 * la première d'un statut suivant ; un tableau sans colonne reçoit les colonnes de départ. `idOf` : identifiant de la colonne d'un statut.
 * `keepFirst` : colonne qu'aucune ne précède (celle qui reçoit les cartes sans rangement). Le plafond ne vaut pas pour un statut : sans
 * colonne à lui, ses cartes seraient dans celle d'un autre.
 */
export function missingStatusColumns(workflow: WorkflowDef, existing: readonly FreeColumn[], idOf: (stateKey: string) => string, keepFirst: string | null = null): FreeColumn[] {
  const start = startColumns(workflow, []).map((c): FreeColumn => ({ id: idOf(c.key), label: c.label, rank: c.rank }));
  if (existing.length === 0) return start;
  const columns = [...existing].sort(compareFreeColumns);
  const indexOf = (id: string | null): number => columns.findIndex((c) => c.id === id);
  const added: FreeColumn[] = [];
  start.forEach((c, i) => {
    if (indexOf(c.id) >= 0) return;
    const next = start.slice(i + 1).map((x) => indexOf(x.id)).find((at) => at >= 0);
    const index = Math.max(i > 0 ? indexOf(start[i - 1]!.id) + 1 : (next ?? columns.length), indexOf(keepFirst) + 1);
    const move = rankForColumnMove(columns.map((x) => x.rank), index);
    const column = { ...c, rank: move.ok ? move.rank : columns[Math.max(0, index - 1)]!.rank };
    added.push(column);
    columns.push(column);
    columns.sort(compareFreeColumns);
  });
  return added;
}

const displayLabel = (workflow: WorkflowDef, settings: readonly DisplaySetting[], key: string): string =>
  resolve(workflow, settings).find((c) => c.key === key)?.label ?? key;

const rawMerge = (settings: readonly DisplaySetting[], key: string): string | null => settings.find((x) => x.stateKey === key)?.mergedInto ?? null;
const isHidden = (settings: readonly DisplaySetting[], key: string): boolean => !!settings.find((x) => x.stateKey === key)?.hidden;
const hostsSomeone = (settings: readonly DisplaySetting[], key: string): boolean => settings.some((x) => x.mergedInto === key);

/** Raison d'un refus de masquer l'étape `key`, ou `null`. */
export function validateHide(workflow: WorkflowDef, settings: readonly DisplaySetting[], key: string): string | null {
  if (!workflow.states.some((st) => st.key === key)) return 'Cette colonne n’existe pas dans la méthode.';
  if (key === workflow.initial) return `La colonne « ${displayLabel(workflow, settings, key)} » reçoit les cartes nouvelles : elle ne peut pas être masquée.`;
  if (rawMerge(settings, key) !== null || hostsSomeone(settings, key)) return `La colonne « ${displayLabel(workflow, settings, key)} » fait partie d’un regroupement : défaites-le d’abord.`;
  return null;
}

/** Raison d'un refus de regrouper `guest` dans `host`, ou `null`. Ni chaîne, ni cycle, ni vers soi, ni vers une colonne masquée. */
export function validateMerge(workflow: WorkflowDef, settings: readonly DisplaySetting[], guest: string, host: string): string | null {
  const exists = (k: string) => workflow.states.some((st) => st.key === k);
  if (!exists(guest) || !exists(host)) return 'Cette colonne n’existe pas dans la méthode.';
  const g = displayLabel(workflow, settings, guest);
  const h = displayLabel(workflow, settings, host);
  if (guest === host) return `Une colonne ne peut pas être regroupée avec elle-même (« ${g} »).`;
  if (guest === workflow.initial) return `La colonne « ${g} » reçoit les cartes nouvelles : elle ne peut pas être regroupée dans une autre.`;
  if (isHidden(settings, guest)) return `La colonne « ${g} » est masquée : affichez-la avant de la regrouper.`;
  if (isHidden(settings, host)) return `La colonne « ${h} » est masquée : affichez-la avant d’y regrouper une autre colonne.`;
  if (hostsSomeone(settings, guest)) return `La colonne « ${g} » accueille déjà d’autres colonnes : défaites ce regroupement d’abord.`;
  if (rawMerge(settings, host) !== null) return `La colonne « ${h} » est déjà regroupée dans une autre : on ne chaîne pas les regroupements.`;
  return null;
}

/** Colonnes masquées et cartes qu'elles contiennent (étapes masquées seulement : les cartes restent dans le projet). */
export function hiddenSummary(hidden: readonly FixedColumn[], cards: readonly { state: string | null }[]): { columns: number; cards: number } {
  const keys = new Set(hidden.flatMap((c) => c.stateKeys));
  return { columns: hidden.length, cards: cards.filter((c) => c.state !== null && keys.has(c.state)).length };
}

/* ------------------------------------------------------------------------------------------- Mode libre */

export interface FreeColumn {
  id: string;
  label: string;
  rank: string;
}

export interface FreeBoardColumn extends FreeColumn {
  provisional?: true;
  cardIds: string[];
}

export const compareFreeColumns = (a: FreeColumn, b: FreeColumn): number => compareRank(a.rank, b.rank) || compareRank(a.id, b.id);

/**
 * Colonnes d'un tableau libre et colonne de chaque carte. Une carte sans placement, ou placée dans une colonne qui n'existe
 * plus, est dans la première colonne. Sans colonne : une colonne provisoire « Cartes » porte toutes les cartes.
 * `typeKeys` (facultatif) limite aux types de la vue. `intakeId` (facultatif, T4b) : colonne qui reçoit les cartes sans rangement ou rangées
 * dans une colonne disparue ; absente ou inconnue : la première colonne, comme avant T4.
 */
export function freeBoardColumns(
  columns: readonly FreeColumn[],
  cards: readonly { id: string; typeKey: string }[],
  placements: readonly { itemId: string; columnId: string }[],
  typeKeys?: readonly string[],
  intakeId?: string | null,
): { columns: FreeBoardColumn[] } {
  const shown = cards.filter((c) => !typeKeys || typeKeys.includes(c.typeKey));
  const sorted = [...columns].sort(compareFreeColumns);
  if (sorted.length === 0) {
    return { columns: [{ id: PROVISIONAL_COLUMN_ID, label: PROVISIONAL_COLUMN_LABEL, rank: '', provisional: true, cardIds: shown.map((c) => c.id) }] };
  }
  const out: FreeBoardColumn[] = sorted.map((c) => ({ ...c, cardIds: [] }));
  const placed = new Map(placements.map((p) => [p.itemId, p.columnId]));
  for (const card of shown) {
    const target = out.find((c) => c.id === placed.get(card.id)) ?? out.find((c) => c.id === intakeId) ?? out[0]!;
    target.cardIds.push(card.id);
  }
  return { columns: out };
}

/** Raison d'un refus de retirer la colonne `id` (`cardCount` cartes y sont), ou `null`. `destination` : où vont ses cartes. */
export function validateRemoveColumn(columns: readonly FreeColumn[], id: string, destination: string | null, cardCount: number): string | null {
  const sorted = [...columns].sort(compareFreeColumns);
  const column = sorted.find((c) => c.id === id);
  if (!column) return UNKNOWN_COLUMN_MESSAGE;
  if (sorted[0]!.id === id) return 'La première colonne reçoit les cartes nouvelles : placez d’abord une autre colonne en première position.';
  if (cardCount > BOARD_REMOVE_MAX_CARDS) return `La colonne « ${column.label} » contient plus de ${BOARD_REMOVE_MAX_CARDS} cartes : déplacez-en d’abord une partie.`;
  if (cardCount > 0 && destination === null) return `La colonne « ${column.label} » contient ${plural(cardCount, 'carte', 'cartes')}. Où les mettre ?`;
  if (destination !== null) {
    if (destination === id) return 'Choisissez une autre colonne pour y mettre les cartes.';
    if (!sorted.some((c) => c.id === destination)) return UNKNOWN_COLUMN_MESSAGE;
  }
  return null;
}

/* ------------------------------------------------------------------------------------------------- Bornes */

export type LabelCheck = { ok: true; label: string } | { ok: false; message: string };

/** Nom d'une colonne : espaces autour retirés, obligatoire, 60 signes au plus, sans saut de ligne ni caractère de contrôle ; les doublons sont permis. */
export function validateColumnLabel(input: string): LabelCheck {
  const label = input.trim();
  if (isBlankText(label)) return { ok: false, message: 'Le nom de la colonne est obligatoire.' };
  if (label.length > BOARD_LABEL_MAX) return { ok: false, message: `Le nom d’une colonne tient en ${BOARD_LABEL_MAX} signes au plus.` };
  if (BOARD_LABEL_CONTROL.test(label)) return { ok: false, message: BOARD_LABEL_CONTROL_MESSAGE };
  return { ok: true, label };
}

/** Création de `adding` colonnes dans un tableau qui en compte déjà `existing` : tout ou rien. */
export function validateNewColumns(existing: number, adding: number): string | null {
  if (adding < 1) return 'Aucune colonne à ajouter.';
  if (adding > BOARD_CREATE_MAX) return `On ne crée pas plus de ${BOARD_CREATE_MAX} colonnes à la fois.`;
  if (existing + adding > BOARD_MAX_COLUMNS) return `Un tableau compte ${BOARD_MAX_COLUMNS} colonnes au plus.`;
  return null;
}
