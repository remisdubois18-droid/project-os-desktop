/**
 * Fonctions nouvelles (D-1415) : un point les signale dans les menus jusqu'à ce que la personne ouvre leur rubrique. La liste vient de la
 * recherche (`since`, gestures.ts) : aucune autre à tenir. Gardé **par poste**, comme la taille du texte ; un poste neuf ne signale rien,
 * puisque tout y est nouveau.
 */
import { useMemo, useSyncExternalStore } from 'react';
import { compareVersions } from '../../core/updates/manifest';
import { menuEntryOf, type MenuStyle } from '../../core/ui/spaces';
import type { CurrentProjectNav } from '../features/projects/current-project-nav';
import { APP_GESTURES, PROJECT_GESTURES } from '../features/search/gestures';
import { pushTo } from '../../core/domain/grouping';

export const NEW_MARKS_KEY = 'projectos.ui.new';
/** Avant cette version, l'application ne signalait rien : un poste déjà utilisé part de là. */
const BEFORE_MARKS = '0.10.10';
/** Au-delà de ce nombre de versions qui ont apporté une nouveauté à signaler, une fonction jamais ouverte n'est plus nouvelle : le menu ne garde pas de point pour toujours. */
const VERSIONS_SHOWN = 3;
/** Un espace créé depuis plus longtemps a déjà servi sur une version d'avant. */
const NEW_WORKSPACE_MS = 24 * 3600 * 1000;

export interface NewMarks {
  /** Rien n'est signalé jusqu'à cette version comprise. */
  base: string;
  /** Fonctions dont la rubrique a été ouverte. */
  seen: readonly string[];
  off?: true;
}
interface Fresh {
  label: string;
  since?: string;
}

const versions = [...new Set([...PROJECT_GESTURES, ...APP_GESTURES].flatMap((g) => g.since ?? []))].sort((a, b) => compareVersions(b, a));
const shown = new Set(versions.slice(0, VERSIONS_SHOWN));
export const isRecent = (g: Fresh): boolean => g.since !== undefined && shown.has(g.since);
export const isUnseen = (g: Fresh, marks: NewMarks | null): boolean => marks !== null && !marks.off && isRecent(g) && compareVersions(g.since!, marks.base) > 0 && !marks.seen.includes(g.label);

export function parseMarks(text: string | null): NewMarks | null {
  try {
    const v = JSON.parse(text ?? 'null') as Partial<NewMarks> | null;
    if (typeof v?.base !== 'string' || !Array.isArray(v.seen)) return null;
    compareVersions(v.base, v.base);
    return { base: v.base, seen: v.seen.filter((x) => typeof x === 'string'), ...(v.off === true ? { off: true } : {}) };
  } catch {
    return null;
  }
}
export const firstMarks = (workspaceCreatedAt: string, now: number): NewMarks => ({ base: now - Date.parse(workspaceCreatedAt) > NEW_WORKSPACE_MS ? BEFORE_MARKS : (versions[0] ?? BEFORE_MARKS), seen: [] });

const listeners = new Set<() => void>();
let current: NewMarks | null = null;
const publish = (next: NewMarks | null): void => {
  current = next;
  listeners.forEach((l) => l());
};
const read = (): NewMarks | null => {
  try {
    return parseMarks(localStorage.getItem(NEW_MARKS_KEY));
  } catch {
    return null;
  }
};
function keep(next: NewMarks): void {
  try {
    localStorage.setItem(NEW_MARKS_KEY, JSON.stringify(next));
  } catch {
    // Stockage refusé : vu jusqu'à la fermeture seulement.
  }
  publish(next);
}

/** À l'ouverture de l'Espace de travail ; suit aussi une autre fenêtre du même poste. */
export function startNewMarks(workspaceCreatedAt: string): () => void {
  const saved = read() ?? current;
  if (saved) publish(saved);
  else keep(firstMarks(workspaceCreatedAt, Date.now()));
  const onStorage = (e: StorageEvent) => {
    if (e.key === NEW_MARKS_KEY) publish(read() ?? current);
  };
  window.addEventListener('storage', onStorage);
  return () => window.removeEventListener('storage', onStorage);
}

function see(labels: readonly string[]): void {
  if (!current) return;
  const added = labels.filter((l) => !current!.seen.includes(l));
  if (added.length === 0) return;
  // Une fonction qui n'est plus nouvelle n'a plus besoin d'être retenue.
  const still = new Set([...PROJECT_GESTURES, ...APP_GESTURES].filter(isRecent).map((g) => g.label));
  keep({ ...current, seen: [...current.seen, ...added].filter((l) => still.has(l)) });
}
export const seeEntry = (marked: string, style: MenuStyle): void => see(APP_GESTURES.filter((g) => isRecent(g) && menuEntryOf(g.entry, style) === marked).map((g) => g.label));
export const seeTab = (groups: CurrentProjectNav['groups'], tab: string): void => see(PROJECT_GESTURES.filter((g) => isRecent(g) && g.tab(groups) === tab).map((g) => g.label));
export function showNewMarks(on: boolean): void {
  if (!current) return;
  const { base, seen } = current;
  keep({ base, seen, ...(on ? {} : { off: true as const }) });
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};
export const useNewMarks = (): NewMarks | null => useSyncExternalStore(subscribe, () => current, () => current);

type ByKey = ReadonlyMap<string, readonly string[]>;
function byKey<G extends Fresh>(gestures: readonly G[], marks: NewMarks | null, keyOf: (g: G) => string | undefined): ByKey {
  const found = new Map<string, string[]>();
  for (const g of gestures) {
    const key = isUnseen(g, marks) ? keyOf(g) : undefined;
    if (key) pushTo(found, key, g.label);
  }
  return found;
}
/** Fonctions nouvelles de chaque rubrique du menu de l'application. */
export const newEntries = (marks: NewMarks | null, style: MenuStyle): ByKey => byKey(APP_GESTURES, marks, (g) => menuEntryOf(g.entry, style));
/** Fonctions nouvelles de chaque rubrique d'un projet. */
export const newTabs = (marks: NewMarks | null, groups: CurrentProjectNav['groups']): ByKey => byKey(PROJECT_GESTURES, marks, (g) => g.tab(groups));

export function useNewEntries(style: MenuStyle): ByKey {
  const marks = useNewMarks();
  return useMemo(() => newEntries(marks, style), [marks, style]);
}
export function useNewTabs(groups: CurrentProjectNav['groups']): ByKey {
  const marks = useNewMarks();
  return useMemo(() => newTabs(marks, groups), [marks, groups]);
}
