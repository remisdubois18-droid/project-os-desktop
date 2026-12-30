/**
 * Vues enregistrées d'une liste (D-561), dans les préférences de la personne (`lists:<projet>`). Chaque écriture relit les préférences juste
 * avant et passe par une file unique : un geste, ou un « Annuler » cliqué après d'autres gestes, ne remet jamais une liste ancienne.
 */
import { SAVED_LISTS_MAX, type ColorRule, type ListDisplay, type ListsLayout, type UiDocument } from '../../../../core/ui/layout';
import { groupsOf, sortsOf, storedSorts, type ColumnSort } from '../../../../core/domain/list-levels';
import { call } from '../../../api/client';
import { sameStoredFilter } from '../views/kanban-view-config';

export type ListEntry = ListsLayout['lists'][string];
export type SavedViews = ListEntry['saved'];
export type SavedView = SavedViews[number];
export const NOTHING: ListEntry = { current: null, saved: [] };

const nameKey = (name: string) => name.trim().toLocaleLowerCase('fr');
const placeOf = (saved: SavedViews, name: string) => saved.findIndex((s) => nameKey(s.name) === nameKey(name));
const sameFilterOf = (a: ListDisplay, b: ListDisplay) => a.project === b.project && (a.filter === undefined) === (b.filter === undefined) && sameStoredFilter(a.filter ?? null, b.filter ?? null);
/** L'affichage seul : le filtre en cours ne se garde que sous un nom (D-84, D-921). */
export const withoutFilter = ({ filter: _filter, project: _project, ...display }: ListDisplay): ListDisplay => display;
/** Ce que l'écran montre : le tri et le masquage de la session, le reste comme la personne l'a gardé. */
export const shownDisplay = (kept: ListDisplay | null, now: Pick<ListDisplay, 'groupBy' | 'hideClosed'> & { sorts: readonly ColumnSort[] }): ListDisplay => ({
  columns: kept?.columns ?? null,
  groupBy: now.groupBy,
  ...storedSorts(now.sorts),
  hideClosed: now.hideClosed,
  ...(kept?.groupThen && { groupThen: kept.groupThen }),
  ...(kept?.totals && { totals: kept.totals }),
  ...(kept?.widths && { widths: kept.widths }),
});
const totalsKey = (d: ListDisplay) => Object.entries(d.totals ?? {}).sort(([x], [y]) => (x < y ? -1 : 1));
const widthsKey = (d: ListDisplay) => Object.entries(d.widths ?? {}).sort(([x], [y]) => (x < y ? -1 : 1));
const looks = (d: ListDisplay) => JSON.stringify([d.columns, groupsOf(d), sortsOf(d).map((s) => [s.key, s.dir]), d.hideClosed, totalsKey(d), widthsKey(d)]);
const same = (a: ListDisplay, b: ListDisplay) => sameFilterOf(a, b) && looks(a) === looks(b);
/** L'écran montre exactement cette vue ; une vue d'avant D-921 n'a pas d'avis sur le filtre. */
export const isShownView = (view: ListDisplay, shown: ListDisplay): boolean => same(view, view.filter === undefined ? withoutFilter(shown) : shown);

/** La vue qui porte déjà ce nom, aux majuscules près. */
export const viewNamed = (saved: SavedViews, name: string): SavedView | undefined => saved[placeOf(saved, name)];

/** Vues enregistrées avec celle-ci en plus ; un nom déjà pris garde son écriture et reçoit le nouvel affichage. `null` : plus de place. */
export function withSaved(saved: SavedViews, name: string, display: ListDisplay): SavedViews | null {
  const at = placeOf(saved, name);
  if (at >= 0) return saved.map((s, i) => (i === at ? { name: s.name, display } : s));
  return saved.length >= SAVED_LISTS_MAX ? null : [...saved, { name: name.trim(), display }];
}

/**
 * Remet une vue remplacée ou supprimée à sa place. `written` : l'affichage que le geste a écrit sous ce nom, `null` s'il a supprimé la vue. Une
 * autre vue enregistrée depuis sous ce nom n'est pas écrasée : la raison est rendue.
 */
export function withRestored(saved: SavedViews, old: SavedView, place: number, written: ListDisplay | null): SavedViews | string {
  const at = placeOf(saved, old.name);
  const now = saved[at]?.display;
  if (now && same(now, old.display)) return saved;
  if (now && !(written && same(now, written))) return `Une autre vue « ${old.name} » a été enregistrée depuis : l’ancienne n’a pas été remise.`;
  if (now) return saved.map((s, i) => (i === at ? old : s));
  if (saved.length >= SAVED_LISTS_MAX) return `Vous avez déjà ${SAVED_LISTS_MAX} vues pour cette liste : la vue « ${old.name} » n’a pas été remise.`;
  return [...saved.slice(0, place), old, ...saved.slice(place)];
}

export interface ListStore {
  projectId: string;
  viewKey: string;
  save: (scope: string, data: UiDocument) => Promise<void>;
}

let tail: Promise<unknown> = Promise.resolve();
/** Relit, change, écrit. `next` reçoit `null` si rien n'est gardé pour ce projet ; il rend `null` quand il n'y a rien à écrire. */
export function changeList(store: ListStore, next: (entry: ListEntry | null) => ListEntry | null): Promise<void> {
  return changeDocument(store, (doc) => {
    const entry = next(doc ? (doc.lists[store.viewKey] ?? NOTHING) : null);
    return entry && { ...doc, lists: { ...doc?.lists, [store.viewKey]: entry } };
  });
}

/** Garde les couleurs du projet (D-1092). */
export const changeColors = (store: Omit<ListStore, 'viewKey'>, colors: readonly ColorRule[]): Promise<void> =>
  changeDocument(store, (doc) => {
    const { colors: _old, ...rest } = doc ?? { lists: {} };
    return colors.length > 0 ? { ...rest, colors: [...colors] } : doc?.colors ? rest : null;
  });

function changeDocument({ projectId, save }: Omit<ListStore, 'viewKey'>, next: (doc: ListsLayout | undefined) => Pick<ListsLayout, 'lists' | 'colors'> | null): Promise<void> {
  const scope = `lists:${projectId}`;
  const run = async () => {
    const prefs = await call('ui.getPreferences', undefined);
    const doc = next(prefs.entries.find((e) => e.scope === scope)?.data as ListsLayout | undefined);
    if (doc) await save(scope, { ...doc, format: 'project-os/ui-lists', version: 1, projectId });
  };
  const done = tail.then(run, run);
  tail = done.catch(() => undefined);
  return done;
}

/** Une vue que le geste vient de remplacer ou de supprimer. `undo` rend la raison d'un refus, ou `null` une fois la vue remise. */
export interface GoneView {
  name: string;
  undo: () => Promise<string | null>;
}
const gone = (store: ListStore, old: SavedView, place: number, written: ListDisplay | null): GoneView => ({
  name: old.name,
  undo: async () => {
    let refusal: string | null = null;
    await changeList(store, (entry) => {
      // Les préférences d'un projet partent avec lui : rien à remettre.
      const saved = entry ? withRestored(entry.saved, old, place, written) : `La vue « ${old.name} » n’a pas été remise : son projet a été supprimé.`;
      if (typeof saved === 'string') refusal = saved;
      return typeof saved === 'string' || saved === entry?.saved ? null : { ...entry!, saved };
    });
    return refusal;
  },
});

/** Garde l'affichage sous ce nom. `full` : plus de place ; `replaced` : la vue d'avant, s'il y en avait une. */
export async function saveView(store: ListStore, name: string, display: ListDisplay): Promise<{ full: boolean; replaced: GoneView | null }> {
  let result: { full: boolean; replaced: GoneView | null } = { full: true, replaced: null };
  await changeList(store, (entry) => {
    const before = (entry ?? NOTHING).saved;
    const saved = withSaved(before, name, display);
    if (!saved) return null;
    const at = placeOf(before, name);
    result = { full: false, replaced: before[at] && !same(before[at].display, display) ? gone(store, before[at], at, display) : null };
    return { current: withoutFilter(display), saved };
  });
  return result;
}

/** Supprime la vue de ce nom ; `null` : elle n'y était plus. */
export async function forgetView(store: ListStore, name: string): Promise<GoneView | null> {
  let removed: GoneView | null = null;
  await changeList(store, (entry) => {
    const at = entry ? placeOf(entry.saved, name) : -1;
    if (!entry || at < 0) return null;
    removed = gone(store, entry.saved[at]!, at, null);
    return { ...entry, saved: entry.saved.filter((_, i) => i !== at) };
  });
  return removed;
}
