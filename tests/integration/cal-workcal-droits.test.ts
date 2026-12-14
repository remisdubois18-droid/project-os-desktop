/** CAL-b (D-136 Q8, D-121) : la personne du poste écrit les jours de l'équipe, sans compte (V1 locale, D-313). */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv | undefined;
afterEach(() => {
  env?.cleanup();
  env = undefined;
});
const set = { rhythm: null, closed: [{ from: '2026-12-24', to: '2026-12-24', part: 'day' as const }], worked: [], alsaceMoselle: false, holidaysOff: [] };
describe('CAL-b : écriture des jours (Q8)', () => {
  it('mode individuel : la personne écrit sans compte', async () => {
    env = testEnv();
    const a = env.makeApp();
    await a.call('workspace.create', { directory: join(env.workspacesDir, 'solo'), name: 'Seul' });
    expect(await a.call('workcal.setTeam', set)).toMatchObject({ team: { source: 'team' } });
  });
});
