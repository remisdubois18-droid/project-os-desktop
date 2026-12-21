/**
 * RCD-12 (audit du 21/12/2026, chantier Fiabilité des données) — budget, valeur acquise et charge du portefeuille prenaient la date
 * du jour en temps universel (`now().slice(0, 10)`) : la veille entre minuit et 1 h (2 h en été) à Paris. Horloge injectée à
 * 01:30 heure de Paris le 15/07/2026 (23:30 universel le 14) : `session.today()` rend le 15, comme les rappels et les étapes.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { testEnv, type TestEnv } from '../helpers/backend';

const INITIAL_TZ = process.env.TZ;
let env: TestEnv;
beforeEach(() => {
  process.env.TZ = 'Europe/Paris';
  env = testEnv();
});
afterEach(() => {
  env.cleanup();
  if (INITIAL_TZ === undefined) delete process.env.TZ;
  else process.env.TZ = INITIAL_TZ;
});

describe('RCD-12 — date du jour du poste', () => {
  it('à 01:30 heure de Paris, la date du jour est celle de Paris, pas la veille universelle', async () => {
    const app = env.makeApp({ clock: () => new Date('2026-07-14T23:30:00.000Z') });
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'espace'), name: 'Espace' });
    const s = app.currentSession!;
    expect(s.now().slice(0, 10)).toBe('2026-07-14');
    expect(s.today()).toBe('2026-07-15');
  });

  it('budget, valeur acquise et portefeuille n’utilisent plus la date en temps universel', () => {
    for (const f of ['finance/service.ts', 'finance/earned-value.ts', 'portfolio/service.ts']) {
      const src = readFileSync(join(__dirname, '../../src/backend/modules', f), 'utf8');
      expect(src, f).not.toMatch(/now\(\)\.slice\(0, 10\)/);
      expect(src, f).toMatch(/\.today\(\)/);
    }
  });
});
