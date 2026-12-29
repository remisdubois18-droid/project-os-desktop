/** D-885 à D-888 : menu de départ, onglet d'une rubrique ajoutée, page retrouvée après un verrouillage. */
import { describe, expect, it } from 'vitest';
import type { PosErrorData } from '../../src/core/contracts/errors';
import { PROJECT_SPACES } from '../../src/core/spaces/catalog';
import { projectTabs } from '../../src/renderer/features/registry';
import { tabOfAddedSpace } from '../../src/renderer/features/projects/projectNavAdapter';
import { parseLook } from '../../src/renderer/shell/looks';
import { keepPlace, placeAfterClose, placeToReopen } from '../../src/renderer/shell/menu/last-place';

describe('menu de départ (D-885)', () => {
  it('groupes à ouvrir sans choix ; un choix déjà fait est gardé, « Complet » compris', () => {
    expect(parseLook('menu', null)).toBe('groups');
    for (const style of ['full', 'short', 'groups', 'columns'] as const) expect(parseLook('menu', style)).toBe(style);
  });
});

describe('rubrique ajoutée (D-887)', () => {
  it('chaque rubrique du catalogue a son onglet', () => {
    const known = new Set(projectTabs().map((t) => t.key));
    for (const s of PROJECT_SPACES) expect(known, s.id).toContain(tabOfAddedSpace(s.id));
  });
});

describe('page retrouvée (D-888)', () => {
  const ws = { id: 'w1', directory: '/a' };
  const project = { kind: 'project', projectId: 'p1' } as const;
  const locked: PosErrorData = { code: 'WORKSPACE_KEY_NEEDED', message: '', details: { locked: { reason: 'idle', name: 'A' } } };

  it('après un verrouillage du même espace seulement', () => {
    expect(placeToReopen(ws)).toBeNull();
    keepPlace(ws, project);
    expect(placeToReopen(ws)).toBeNull();
    placeAfterClose(locked);
    expect(placeToReopen(ws)).toEqual(project);
    expect(placeToReopen({ ...ws, directory: '/copie' })).toBeNull();
    expect(placeToReopen({ ...ws, id: 'w2' })).toBeNull();
  });

  it('un autre espace ouvert entre-temps, ou une fermeture voulue : écran habituel', () => {
    keepPlace(ws, project);
    placeAfterClose(null);
    expect(placeToReopen(ws)).toBeNull();
    placeAfterClose(locked);
    keepPlace({ id: 'w2', directory: '/b' }, { kind: 'projects' });
    placeAfterClose(locked);
    expect(placeToReopen(ws)).toBeNull();
  });
});
