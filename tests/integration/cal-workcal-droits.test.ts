/**
 * CAL-b (D-136 Q8, D-121) — droits : l'administrateur seul écrit les jours de l'équipe, tout le monde les lit (même un compte limité à un
 * projet) ; un refus à écrire est inscrit au Journal, une lecture permise ne l'est jamais ; le crochet d'écran lit le droit sans trace puis
 * appelle par `callFor`. Mode individuel : la personne seule écrit.
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { buildRules } from '../../src/core/access/catalog';
import { API_MODULE_PARAMS } from '../../src/core/contracts/api';
import { testEnv, type TestEnv } from '../helpers/backend';

const RULES = buildRules(API_MODULE_PARAMS);
let env: TestEnv | undefined;
afterEach(() => {
  env?.cleanup();
  env = undefined;
});
const set = { rhythm: null, closed: [{ from: '2026-12-24', to: '2026-12-24', part: 'day' as const }], worked: [], alsaceMoselle: false, holidaysOff: [] };
describe('CAL-b : droits (Q8)', () => {
  it('catalogue : `workcal.get` toujours permise (lecture) ; `workcal.setTeam` administration, jamais la règle par défaut', () => {
    const get = RULES.get('workcal.get')!;
    const setTeam = RULES.get('workcal.setTeam')!;
    expect(get).toMatchObject({ nature: 'read', group: 'workcal' });
    expect(get.always).toBeTruthy();
    expect(setTeam).toMatchObject({ nature: 'admin', group: 'workcal' });
    expect(setTeam.always).toBeUndefined();
    expect(setTeam.group).not.toBe('default');
  });
  it('mode individuel : la personne écrit sans compte', async () => {
    env = testEnv();
    const a = env.makeApp();
    await a.call('workspace.create', { directory: join(env.workspacesDir, 'solo'), name: 'Seul' });
    expect(await a.call('workcal.setTeam', set)).toMatchObject({ team: { source: 'team' } });
  });
});
