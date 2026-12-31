/**
 * Favoris d'un projet précis (D-1417) : « Budget » de tel projet, parmi les autres favoris du menu. La clé ne porte que le projet et la
 * rubrique ; leurs noms sont relus, donc toujours justes. Un projet archivé ou effacé, une rubrique retirée : le favori ne se montre pas.
 */
import type { ChangeNotice } from '../../../core/contracts/entities';
import { FAVORITE_ENTRIES_MAX, FAVORITES_SCOPE } from '../../../core/ui/layout';
import { useQuery } from '../../api/hooks';
import { toApiError } from '../../api/client';
import { useToast } from '../../components/toast';
import type { CurrentProjectNav, NavEntry } from '../../features/projects/current-project-nav';
import { navOf } from '../../features/projects/recent-projects';
import { useLook } from '../looks';
import type { MenuEntry } from './SpaceMenu';
import { usePrefs, type Preferences } from './usePreferences';

const KEY = /^project:([0-9a-f-]{36}):(.+)$/;
export const projectFavoriteKey = (projectId: string, tab: string): string => `project:${projectId}:${tab}`;
export function readProjectFavorite(key: string): { projectId: string; tab: string } | null {
  const m = KEY.exec(key);
  return m ? { projectId: m[1]!, tab: m[2]! } : null;
}
/** Rubriques qui vont et viennent d'elles-mêmes (propositions en attente, liste d'une copie) : un favori s'y perdrait. */
export const canBeFavorite = (tab: string): boolean => tab !== 'proposals' && tab !== 'elements';

/** Rubriques d'un projet, comme des entrées du menu. */
export const projectEntries = (nav: CurrentProjectNav): MenuEntry[] =>
  nav.groups.flatMap((g) => g.tabs.filter((t) => canBeFavorite(t.key)).map((t) => ({ key: projectFavoriteKey(nav.projectId, t.key), label: t.label, project: nav.projectName })));

/** Les mêmes, et chaque affichage d'une rubrique réunie (D-815) : un favori choisi dans le menu « Complet » se retrouve sous son nom à elle. */
export const favoritesIn = (nav: CurrentProjectNav): MenuEntry[] =>
  nav.groups.flatMap((g) => g.tabs.filter((t) => canBeFavorite(t.key)).flatMap((t) => keysOf(t).map((key) => ({ key: projectFavoriteKey(nav.projectId, key), label: t.label, project: nav.projectName }))));
const keysOf = (tab: NavEntry): string[] => [...new Set([tab.key, ...(tab.views ?? []).map((v) => v.key)])];

const projectChanged = (n: readonly ChangeNotice[]): boolean => n.some((x) => ['project', 'method', 'board', 'workspace'].includes(x.entityKind));

/** Favoris de projets encore là, avec leurs noms ; rien n'est lu tant que la personne n'en a pas. Un projet qui ne se lit pas retire son
 * favori, pas ceux des autres : l'ouvrir dit pourquoi. */
export function useProjectFavorites(keys: readonly string[]): readonly MenuEntry[] {
  // Le menu choisi réunit ou sépare des rubriques.
  const menu = useLook('menu');
  const ids = [...new Set(keys.flatMap((k) => readProjectFavorite(k)?.projectId ?? []))];
  const entries = useQuery(async () => (await Promise.all(ids.map((id) => navOf(id).catch(() => null)))).flatMap((nav) => (nav ? favoritesIn(nav) : [])), [ids.join(), menu], projectChanged).data;
  return entries ?? NONE;
}
const NONE: readonly MenuEntry[] = [];

export async function saveFavorites(prefs: Preferences, keys: readonly string[]): Promise<void> {
  if (keys.length > 0) await prefs.save(FAVORITES_SCOPE, { format: 'project-os/ui-favorites', version: 1, entries: [...keys] });
  else await prefs.reset(FAVORITES_SCOPE);
}

/** Étoile de la rubrique ouverte, dans le menu du projet. */
export function useFavoriteTab(projectId: string): { has(tab: NavEntry): boolean; toggle(tab: NavEntry): Promise<void> } | null {
  const prefs = usePrefs();
  const toast = useToast();
  if (!prefs?.canSave) return null;
  const has = (tab: NavEntry) => keysOf(tab).some((k) => prefs.favorites.includes(projectFavoriteKey(projectId, k)));
  return {
    has,
    toggle: async (tab) => {
      const { label } = tab;
      const mine = keysOf(tab).map((k) => projectFavoriteKey(projectId, k));
      const on = !has(tab);
      if (on && prefs.favorites.length >= FAVORITE_ENTRIES_MAX) return toast.error(`Vous avez déjà ${FAVORITE_ENTRIES_MAX} favoris, avec ceux qui ne se montrent pas (projet archivé, rubrique retirée). Retirez-en un dans « Mes favoris ».`);
      try {
        await saveFavorites(prefs, on ? [...prefs.favorites, mine[0]!] : prefs.favorites.filter((k) => !mine.includes(k)));
        toast.success(on ? `« ${label} » de ce projet est dans vos favoris, en haut du menu des autres parties.` : `« ${label} » de ce projet n’est plus dans vos favoris.`);
      } catch (e) {
        toast.error('Vos favoris n’ont pas pu être enregistrés.', [toApiError(e).message]);
      }
    },
  };
}
