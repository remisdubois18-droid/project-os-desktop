/**
 * Import d'un planning en chaîne de 2 000 tâches avec ses 1 999 liens (D-411, relecture) : le contrôle de boucle est fait une fois en mémoire
 * (pas de requêtes répétées à chaque lien, temps au carré du nombre de liens) ; l'aperçu et l'exécution restent de l'ordre de quelques secondes.
 */
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { ImportSettings, ImportTarget } from '../../src/core/contracts/api/imports';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
});
afterEach(() => env.cleanup());

const N = 2000;

function chain(): string {
  const tasks = Array.from({ length: N }, (_, i) => {
    const uid = i + 1;
    const pred = uid > 1 ? `<PredecessorLink><PredecessorUID>${uid - 1}</PredecessorUID><Type>1</Type></PredecessorLink>` : '';
    return `<Task><UID>${uid}</UID><ID>${uid}</ID><Name>Tâche ${uid}</Name><Start>2027-01-04T08:00:00</Start><Finish>2027-01-04T17:00:00</Finish>${pred}</Task>`;
  }).join('');
  return `<?xml version="1.0" encoding="UTF-8"?><Project xmlns="http://schemas.microsoft.com/project"><Name>Chaîne</Name><Tasks>${tasks}</Tasks></Project>`;
}

describe('import d’une chaîne de 2 000 tâches liées', () => {
  it('crée les 1 999 liens en quelques secondes', async () => {
    const path = join(env.root, 'chaine.xml');
    writeFileSync(path, chain());
    const target: ImportTarget = { newProject: { name: 'Chaîne', methodKey: 'builtin.simple' } };
    const p0 = await app.call('imports.preview', { target, sourcePath: path, typeKey: 'action' });
    const mapping = p0.columns.map((c) => ({ Nom: 'title' })[c.header] ?? '');
    const settings: ImportSettings = { mapping, keepLinks: true };
    const t0 = performance.now();
    const preview = await app.call('imports.preview', { target, sourcePath: path, typeKey: 'action', settings });
    const t1 = performance.now();
    expect(preview.links).toMatchObject({ created: N - 1, ignored: 0 });
    const batch = await app.call('imports.execute', { target, sourcePath: path, typeKey: 'action', settings, fingerprint: preview.fingerprint });
    const t2 = performance.now();
    expect(batch.links).toMatchObject({ created: N - 1, ignored: 0 });
    console.log(`D-411 chaîne de ${N} tâches : aperçu ${Math.round(t1 - t0)} ms, exécution ${Math.round(t2 - t1)} ms`);
    // Borne large (machine de CI partagée) : avant la correction, plusieurs dizaines de secondes par étape.
    expect(t2 - t0).toBeLessThan(60_000);
  }, 300_000);
});
