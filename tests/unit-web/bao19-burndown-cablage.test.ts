/**
 * BAO-19, relance 1 — câblage de `Burndown.tsx` : dépendances réelles (`BURNDOWN_DEPS` : `call('history.list')` ; V1 sans comptes
 * ni droits, D-428 ; jours de l'équipe par `isWorkday`), copie partielle transmise (aucun appel), relecture seulement sur un
 * avis d'élément du projet, de droits ou de `workcal.` ; `SprintsTab.tsx` ne relit pas le bloc à chaque rendu.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createWorkCalendar } from '../../src/core/domain/workdays';
import sprintsTabSource from '../../src/renderer/features/agile/SprintsTab.tsx?raw';

const calls: string[] = [];
vi.mock('../../src/renderer/api/client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../src/renderer/api/client')>()),
  call: vi.fn(async (method: string) => {
    calls.push(method);
    return [];
  }),
}));
const team = { value: null as unknown };
vi.mock('../../src/renderer/features/projects/views/use-plan-days', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../src/renderer/features/projects/views/use-plan-days')>()),
  loadTeamCalendar: vi.fn(async () => {
    calls.push('workcal');
    return team.value;
  }),
}));

const { BURNDOWN_DEPS, fetchBurndown } = await import('../../src/renderer/features/agile/Burndown');
const { burndownRefresh } = await import('../../src/renderer/features/agile/burndown-load');

beforeEach(() => {
  calls.length = 0;
  team.value = null;
});

describe('Burndown.tsx : dépendances réelles', () => {
  it('history.list est appelé avec les paramètres reçus', async () => {
    await BURNDOWN_DEPS.listHistory({ projectId: 'p', kinds: ['item'], limit: 1000, beforeSeq: 5 });
    const client = await import('../../src/renderer/api/client');
    expect(client.call).toHaveBeenLastCalledWith('history.list', { projectId: 'p', kinds: ['item'], limit: 1000, beforeSeq: 5 });
  });

  it('jours de l’équipe : null si non lus ; sinon les jours de travail de son calendrier', async () => {
    expect(await BURNDOWN_DEPS.loadTeamCalendar('p')).toBeNull();
    team.value = { calendar: createWorkCalendar({ weekdays: [1, 2, 3, 4] }) }; // vendredi non travaillé
    const isWorkday = await BURNDOWN_DEPS.loadTeamCalendar('p');
    expect(typeof isWorkday).toBe('function');
    expect(isWorkday!('2031-01-06')).toBe(true); // lundi
    expect(isWorkday!('2031-01-05')).toBe(false); // dimanche
    expect(isWorkday!('2031-01-10')).toBe(false); // vendredi, non travaillé dans ce calendrier
  });
});

describe('Burndown.tsx : chargement', () => {
  it('copie partielle transmise : aucun appel', async () => {
    expect(await fetchBurndown('p', true, '2031-01-06', 'ok')).toEqual({ kind: 'denied' });
    expect(calls).toEqual([]);
  });

  it('projet ordinaire : historique lu, jours de l’équipe lus', async () => {
    expect(await fetchBurndown('p', false, '2031-01-06', 'ok')).toMatchObject({ kind: 'ok', events: [] });
    expect(calls).toEqual(['history.list', 'workcal']);
  });

  it('sprint sans dates ou aux dates inversées : rien n’est appelé', async () => {
    expect(await fetchBurndown('p', false, null, 'no-dates')).toBeNull();
    expect(await fetchBurndown('p', false, '2031-01-06', 'invalid-dates')).toBeNull();
    expect(calls).toEqual([]);
  });
});

describe('relecture du burndown', () => {
  const refresh = burndownRefresh('p');
  const notice = (entityKind: string, projectId: string | null, action = 'updated') => ({ entityKind, entityId: 'x', projectId, action });
  it('avis d’élément du projet, de droits ou de jours de travail : relu', () => {
    expect(refresh([notice('item', 'p')])).toBe(true);
    expect(refresh([notice('access_grant', null)])).toBe(true);
    expect(refresh([notice('workcal', null, 'workcal.set')])).toBe(true);
  });
  it('autre écriture du projet, ou élément d’un autre projet : pas relu', () => {
    expect(refresh([notice('comment', 'p')])).toBe(false);
    expect(refresh([notice('project', 'p')])).toBe(false);
    expect(refresh([notice('item', 'autre')])).toBe(false);
  });
});

describe('SprintsTab.tsx : bloc lu une fois par définition', () => {
  it('resolveAgileConfig est mémorisé sur la définition', () => {
    const src = sprintsTabSource;
    expect(src).toContain('useMemo(() => resolveAgileConfig(def), [def])');
    expect(src).not.toMatch(/=\s*resolveAgileConfig\(def\);/);
  });
});
