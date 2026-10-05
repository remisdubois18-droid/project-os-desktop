/**
 * Résolution d'une disposition de menu (chantier U, lot U3 ; ADR-U1 v3 §6.3, §8, §9) : fonction pure, sans appel.
 * - une clé de la disposition absente de l'application est ignorée à l'affichage et gardée dans le document ;
 * - une rubrique de l'application absente de la disposition va dans « Autres rubriques », marquée « nouvelle » si elle
 *   n'est pas dans `known` ;
 * - une rubrique refusée (`denied`) est absente du menu, sauf `shownDespiteDenied` ; `partial` l'affiche ;
 * - « Toutes les rubriques » et « Aide » sont toujours en bas, quoi que dise la disposition.
 */
import type { MenuLayout } from './layout';
import { FIXED_BOTTOM, OTHER_GROUP } from './templates';

export interface AvailableEntry {
  key: string;
  label: string;
}

export type EntryRight = 'yes' | 'partial' | 'no';

export interface ResolvedEntry {
  key: string;
  label: string;
  isNew: boolean;
}

export interface ResolvedGroup {
  key: string;
  label: string;
  entries: ResolvedEntry[];
}

export interface ResolvedMenu {
  groups: ResolvedGroup[];
  /** Entrées fixes du bas (Toutes les rubriques, Aide). */
  bottom: ResolvedEntry[];
  /** Rubriques absentes du menu (masquées par la personne ou refusées), toujours dans « Toutes les rubriques ». */
  outOfMenu: { key: string; label: string; reason: 'hidden' | 'denied' }[];
}

export function resolveMenu(
  layout: MenuLayout,
  available: AvailableEntry[],
  rights: (key: string) => EntryRight,
): ResolvedMenu {
  const byKey = new Map(available.map((e) => [e.key, e]));
  const fixed = new Set<string>(FIXED_BOTTOM);
  const known = new Set(layout.known);
  const hidden = new Set(layout.hidden);
  const shown = new Set(layout.shownDespiteDenied);
  const placed = new Set<string>();
  const outOfMenu: ResolvedMenu['outOfMenu'] = [];

  const accept = (key: string): ResolvedEntry | null => {
    const e = byKey.get(key);
    if (!e || fixed.has(key) || placed.has(key)) return null;
    placed.add(key);
    if (hidden.has(key)) {
      outOfMenu.push({ key, label: e.label, reason: 'hidden' });
      return null;
    }
    if (rights(key) === 'no' && !shown.has(key)) {
      outOfMenu.push({ key, label: e.label, reason: 'denied' });
      return null;
    }
    return { key, label: e.label, isNew: layout.known.length > 0 && !known.has(key) };
  };

  const groups: ResolvedGroup[] = layout.groups
    .map((g) => ({ key: g.key, label: g.label, entries: g.entries.map(accept).filter((e): e is ResolvedEntry => !!e) }))
    .filter((g) => g.entries.length > 0);

  const others = available
    .filter((e) => !placed.has(e.key) && !fixed.has(e.key))
    .map((e) => accept(e.key))
    .filter((e): e is ResolvedEntry => !!e);
  if (others.length > 0) {
    const existing = groups.find((g) => g.key === OTHER_GROUP.key);
    if (existing) existing.entries.push(...others);
    else groups.push({ ...OTHER_GROUP, entries: others });
  }

  const bottom = FIXED_BOTTOM.map((key) => byKey.get(key)).filter((e): e is AvailableEntry => !!e).map((e) => ({ ...e, isNew: false }));
  return { groups, bottom, outOfMenu };
}
