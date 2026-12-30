/** D-1417 : une rubrique d'un projet précis parmi les favoris, à côté des rubriques de l'application. */
import { describe, expect, it } from 'vitest';
import { MenuFavoritesSchema } from '../../src/core/ui/layout';
import { everySpace } from '../../src/renderer/features/projects/projectNavAdapter';
import type { CurrentProjectNav } from '../../src/renderer/features/projects/current-project-nav';
import { canBeFavorite, favoritesIn, projectEntries, projectFavoriteKey, readProjectFavorite } from '../../src/renderer/shell/menu/project-favorites';

const ID = '0198a1b2-1111-7000-8000-00000000abcd';
const nav: CurrentProjectNav = {
  projectId: ID,
  projectName: 'Refonte du portail',
  openTab: () => undefined,
  addSpace: () => undefined,
  groups: [
    { key: 'budget', label: 'Budget et achats', tabs: [{ key: 'tab:finance', label: 'Budget' }] },
    { key: 'taches', label: 'Tâches', tabs: [{ key: 'view:kanban', label: 'Kanban' }, { key: 'proposals', label: 'Propositions' }] },
  ],
};

describe('D-1417 : favoris d’un projet', () => {
  it('la clé se relit, même avec un nom de rubrique composé', () => {
    for (const tab of ['tab:finance', 'view:kanban', 'cockpit']) expect(readProjectFavorite(projectFavoriteKey(ID, tab))).toEqual({ projectId: ID, tab });
    for (const other of ['backup', 'shell:projects', 'project:court:tab:finance', `project:${ID}:`]) expect(readProjectFavorite(other), other).toBeNull();
  });

  it('chaque favori porte le nom de la rubrique et celui du projet ; une rubrique de passage n’en est pas un', () => {
    expect(projectEntries(nav)).toEqual([
      { key: projectFavoriteKey(ID, 'tab:finance'), label: 'Budget', project: 'Refonte du portail' },
      { key: projectFavoriteKey(ID, 'view:kanban'), label: 'Kanban', project: 'Refonte du portail' },
    ]);
    expect(canBeFavorite('proposals')).toBe(false);
  });

  it('une rubrique réunie retrouve le favori choisi dans le menu « Complet »', () => {
    const merged: CurrentProjectNav = { ...nav, groups: [{ key: 'risques', label: 'Risques et décisions', tabs: [{ key: 'tab:changes', label: 'Changements', views: [{ key: 'tab:changes' }, { key: 'view:changements' }] }] }] };
    expect(favoritesIn(merged).map((e) => [readProjectFavorite(e.key)!.tab, e.label])).toEqual([['tab:changes', 'Changements'], ['view:changements', 'Changements']]);
    expect(projectEntries(merged)).toHaveLength(1);
  });

  it('se garde avec les autres favoris, sans migration', () => {
    const entries = ['backup', projectFavoriteKey(ID, 'tab:finance'), projectFavoriteKey(ID, 'view:kanban')];
    const keep = (list: string[]) => MenuFavoritesSchema.parse({ format: 'project-os/ui-favorites', version: 1, entries: list }).entries;
    expect(keep(entries)).toEqual(entries);
    for (const tab of everySpace().flatMap((g) => g.tabs)) expect(keep([projectFavoriteKey(ID, tab.key)])).toHaveLength(1);
  });
});
