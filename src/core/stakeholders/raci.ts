/**
 * Chantier BAO-12 — matrice RACI : calcul pur. Lignes : les éléments des types d'activité que la méthode choisit
 * (`raci.activityTypes`) ; colonnes : les parties prenantes. Une lettre R, A, C ou I est **un lien** du noyau, d'un genre
 * propre au module (`stakeholders.raci_r|a|c|i`), de la partie prenante (`fromId`) vers l'activité (`toId`).
 *
 * Rien n'interdit, dans le noyau, deux lettres dans une même cellule (deux postes, ou un échec en cours de changement) : la
 * matrice les **montre toutes**, les compte « à corriger », et `planRaciChange` sait n'en garder qu'une. Changer une lettre =
 * créer la nouvelle **puis** retirer l'ancienne : un échec entre les deux laisse deux lettres visibles, jamais une perte muette.
 * Aucune règle n'est imposée (question Q2 de la fiche) : une ligne sans « A » ou avec plusieurs « A » reçoit un avertissement.
 * Un lien vers un élément supprimé, ou que le compte ne lit pas, n'est pas montré : seuls les éléments reçus comptent.
 */
import type { Item } from '../contracts/entities';
import type { MethodDefinition } from '../contracts/method';
import { stateCategory } from '../domain/method-model';
import type { StakeholdersConfig } from './config';

export const RACI_LETTERS = ['R', 'A', 'C', 'I'] as const;
export type RaciLetter = (typeof RACI_LETTERS)[number];

/** Genre de lien de chaque lettre (préfixe = identifiant du module). */
export const RACI_KINDS: Record<RaciLetter, string> = {
  R: 'stakeholders.raci_r',
  A: 'stakeholders.raci_a',
  C: 'stakeholders.raci_c',
  I: 'stakeholders.raci_i',
};

/** Sens usuel des lettres (libellés d'aide, jamais une règle). */
export const RACI_LABELS: Record<RaciLetter, string> = {
  R: 'Réalise',
  A: 'Approuve et rend compte',
  C: 'Consulté',
  I: 'Informé',
};

export function raciLetterOfKind(kind: string): RaciLetter | null {
  return RACI_LETTERS.find((l) => RACI_KINDS[l] === kind) ?? null;
}

export function isRaciKind(kind: string): boolean {
  return raciLetterOfKind(kind) !== null;
}

/** Ce que la matrice lit d'un lien du noyau. */
export interface RaciLink {
  id: string;
  fromId: string;
  toId: string;
  kind: string;
}

export interface RaciCellLetter {
  letter: RaciLetter;
  /** Liens qui portent cette lettre dans la cellule (plusieurs : le même lien posé sur deux postes). */
  linkIds: string[];
}

export interface RaciCell {
  activityId: string;
  stakeholderId: string;
  /** Lettres de la cellule, dans l'ordre R, A, C, I. */
  letters: RaciCellLetter[];
  /** Vrai si la cellule porte plusieurs lettres différentes : à corriger. */
  conflict: boolean;
  /** Liens en trop : la même lettre portée par plusieurs liens (le même lien posé sur deux postes). 0 : aucun doublon. */
  duplicates: number;
}

export interface RaciRow {
  activity: { id: string; ref: string; title: string; typeLabel: string };
  /** Une cellule par colonne, dans l'ordre des colonnes. */
  cells: RaciCell[];
  /** Vrai si la ligne ne porte aucune lettre. */
  empty: boolean;
  /** Avertissement de la ligne (jamais un refus) ; `null` : rien à dire. */
  warning: string | null;
}

export interface RaciMatrix {
  columns: { id: string; ref: string; title: string }[];
  rows: RaciRow[];
  /** Nombre de cellules à plusieurs lettres. */
  conflicts: number;
  /** Nombre de cellules où une même lettre est portée par plusieurs liens (doublon). */
  duplicates: number;
  /** Activités terminées ou annulées non montrées (sélection « ouvertes »). */
  hiddenClosed: number;
}

export type RaciScope = 'open' | 'all';

/** Matrice sur les éléments reçus (ceux que le compte lit) et les liens reçus ; ordre des éléments conservé. */
export function computeRaciMatrix(def: MethodDefinition, config: StakeholdersConfig, items: readonly Item[], links: readonly RaciLink[], options: { scope?: RaciScope } = {}): RaciMatrix {
  if (!config.raci) return { columns: [], rows: [], conflicts: 0, duplicates: 0, hiddenClosed: 0 };
  const stakeholderTypes = new Set(config.types.map((t) => t.typeKey));
  const activityTypes = new Set(config.raci.activityTypes);
  const live = items.filter((i) => !i.deletedAt);
  const stakeholders = live.filter((i) => stakeholderTypes.has(i.typeKey));
  const activities = live.filter((i) => activityTypes.has(i.typeKey));
  const closed = (i: Item) => {
    const c = stateCategory(def, i.typeKey, i.state);
    return c === 'done' || c === 'cancelled';
  };
  const shown = options.scope === 'all' ? activities : activities.filter((i) => !closed(i));

  /** Clé « partie prenante → activité » → lettre → liens. */
  const byCell = new Map<string, Map<RaciLetter, string[]>>();
  const stakeholderIds = new Set(stakeholders.map((i) => i.id));
  const activityIds = new Set(activities.map((i) => i.id));
  for (const l of links) {
    const letter = raciLetterOfKind(l.kind);
    if (!letter || !stakeholderIds.has(l.fromId) || !activityIds.has(l.toId)) continue;
    const key = `${l.fromId}\u0000${l.toId}`;
    const letters = byCell.get(key) ?? new Map<RaciLetter, string[]>();
    letters.set(letter, [...(letters.get(letter) ?? []), l.id]);
    byCell.set(key, letters);
  }

  let conflicts = 0;
  let duplicated = 0;
  const rows: RaciRow[] = shown.map((activity) => {
    const cells: RaciCell[] = stakeholders.map((s) => {
      const found = byCell.get(`${s.id}\u0000${activity.id}`);
      const letters = RACI_LETTERS.flatMap((letter) => (found?.has(letter) ? [{ letter, linkIds: found.get(letter)! }] : []));
      const conflict = letters.length > 1;
      if (conflict) conflicts++;
      const duplicates = letters.reduce((n, l) => n + l.linkIds.length - 1, 0);
      if (duplicates > 0) duplicated++;
      return { activityId: activity.id, stakeholderId: s.id, letters, conflict, duplicates };
    });
    const accountable = cells.filter((c) => c.letters.some((l) => l.letter === 'A')).length;
    const empty = cells.every((c) => c.letters.length === 0);
    const warning = empty ? null : accountable === 0 ? 'Aucun « A »' : accountable > 1 ? `Plusieurs « A » (${accountable})` : null;
    return {
      activity: { id: activity.id, ref: activity.ref, title: activity.title, typeLabel: def.objectTypes.find((t) => t.key === activity.typeKey)?.label ?? activity.typeKey },
      cells,
      empty,
      warning,
    };
  });
  return {
    columns: stakeholders.map((s) => ({ id: s.id, ref: s.ref, title: s.title })),
    rows,
    conflicts,
    duplicates: duplicated,
    hiddenClosed: activities.length - shown.length,
  };
}

export type RaciStep = { op: 'create'; kind: string; fromId: string; toId: string } | { op: 'delete'; linkId: string };

/**
 * Écritures qui amènent une cellule à la lettre voulue (`null` : aucune lettre), **création d'abord**. Avec la lettre déjà
 * présente, rien n'est créé : seuls les autres liens sont retirés (y compris un doublon de la même lettre).
 */
export function planRaciChange(cell: RaciCell, target: RaciLetter | null): RaciStep[] {
  const steps: RaciStep[] = [];
  const kept = target ? cell.letters.find((l) => l.letter === target) : undefined;
  if (target && !kept) steps.push({ op: 'create', kind: RACI_KINDS[target], fromId: cell.stakeholderId, toId: cell.activityId });
  for (const l of cell.letters) {
    const linkIds = l === kept ? l.linkIds.slice(1) : l.linkIds;
    for (const linkId of linkIds) steps.push({ op: 'delete', linkId });
  }
  return steps;
}

/** Droit lu par l'aperçu des droits : acquis, refusé, ou « selon l'élément » (droit par type, à règle…). */
export type RightLevel = 'yes' | 'no' | 'partial';

export interface RaciWriteRights {
  /** Poser une lettre dans une case vide. */
  canCreate: boolean;
  /** Changer ou retirer une lettre (demande de retirer un lien). */
  canRemove: boolean;
  /**
   * Ce que l'écran doit dire : projet en lecture seule ; création refusée ; création « selon l'élément », à essayer sur un
   * geste explicite ; retrait « selon l'élément », à essayer sur un geste explicite ; retrait refusé ; `null` : rien.
   */
  notice: 'read-only' | 'no-create' | 'ask-create' | 'ask-remove' | 'no-remove' | null;
}

/**
 * Ce que le compte peut écrire dans la matrice. Un droit « selon l'élément » n'est **jamais** tenu pour acquis, ni pour créer ni
 * pour retirer : rien n'est tenté sans un geste explicite (`tryAnyway`), car un essai refusé est inscrit au Journal.
 */
export function raciWriteRights(input: { writable: boolean; create: RightLevel; remove: RightLevel; tryAnyway: boolean }): RaciWriteRights {
  const none = { canCreate: false, canRemove: false };
  if (!input.writable) return { ...none, notice: 'read-only' };
  if (input.create === 'no') return { ...none, notice: 'no-create' };
  if (input.create === 'partial' && !input.tryAnyway) return { ...none, notice: 'ask-create' };
  if (input.remove === 'no') return { canCreate: true, canRemove: false, notice: 'no-remove' };
  if (input.remove === 'partial' && !input.tryAnyway) return { canCreate: true, canRemove: false, notice: 'ask-remove' };
  return { canCreate: true, canRemove: true, notice: null };
}

export interface CreationOffer {
  /** Vrai : le bouton de création est montré. */
  offered: boolean;
  /** Projet en lecture seule ; droit refusé ; droit « selon l'élément » (l'enregistrement peut être refusé) ; `null` : rien à dire. */
  notice: 'read-only' | 'no-right' | 'by-type' | null;
}

/**
 * Offre d'un bouton de création d'élément (registre, plan, reprise) selon le droit `items.create` lu sans trace. `undefined` :
 * droit pas encore lu — aucun bouton. « Selon l'élément » : le bouton est offert (un rôle limité au type « Partie prenante » doit
 * pouvoir créer), avec un avertissement ; c'est l'enregistrement, geste explicite, qui est contrôlé par le noyau.
 */
export function creationOffer(writable: boolean, permission: RightLevel | undefined): CreationOffer {
  if (!writable) return { offered: false, notice: 'read-only' };
  if (permission === undefined) return { offered: false, notice: null };
  if (permission === 'no') return { offered: false, notice: 'no-right' };
  return { offered: true, notice: permission === 'partial' ? 'by-type' : null };
}
