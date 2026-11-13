/** V2-4 (D-2 d'AUD-8) : la ligne d'intégrité du Journal accorde « événement » avec leur nombre (aucun « (s) »). */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => env?.cleanup());

describe('V2-4 : ligne « Numérotation continue » du contrôle d’intégrité', () => {
  it('pluriel, rendu exact (le singulier n’est pas atteignable : un espace garde au moins les événements de sa création)', async () => {
    env = testEnv();
    const app = env.makeApp();
    await app.call('workspace.create', { directory: join(env.root, 'espaces', 'e'), name: 'E' });
    const db = app.requireSession().db;
    const n = db.get<{ n: number }>('SELECT COUNT(*) AS n FROM events')!.n;
    const ligne = (messages: string[]) => messages.find((m) => m.startsWith('Numérotation continue'))!;
    const full = await app.call('backup.auditIntegrity');
    expect(ligne(full.messages)).toBe(`Numérotation continue : ${n} événements, sans lacune.`);
    expect(n).toBeGreaterThan(1);
    expect(full.messages.join(' ')).not.toMatch(/\(s\)/);
  });
});
