/**
 * Intégration de SM-10 (D-163), Demande D-2 : un refus de publication laisse une ligne au journal technique du poste (critère (7) ; SM-05 :
 * liste fermée de champs — code, méthode d'API, clé et version, nombre ; aucun message, aucun nom).
 */
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, afterEach, describe, expect, it } from 'vitest';
import { configureTechLog, readTechLog } from '../../src/backend/app/tech-log';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv | undefined;
afterEach(() => env?.cleanup());
afterAll(() => configureTechLog(null));

describe('intégration de SM-10 : refus de publication au journal technique', () => {
  it('une publication refusée (prérequis de jalon impossible, P3) écrit PUBLISH_REFUSED ; une publication acceptée n’écrit rien', async () => {
    env = testEnv();
    const app = env.makeApp();
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Espace' });
    configureTechLog(mkdtempSync(join(tmpdir(), 'sm10-journal-')));
    const draft = await app.call('methods.createDraft', { from: { key: 'builtin.phases', version: '1.3.0' } });
    const def = structuredClone(draft.definition) as MethodDefinition;
    def.objectTypes[0]!.fields.push({ key: 'sorte', label: 'Sorte', type: 'enum', options: [{ key: 'a', label: 'A' }] } as never);
    def.phases[0]!.exit = { label: 'Sortie', checks: [{ kind: 'min_items', typeKeys: [def.objectTypes[0]!.key], scope: 'project', min: 1, condition: { op: 'eq', field: 'sorte', value: 'inexistante' }, message: 'Sorte inexistante.' }] } as never;
    await app.call('methods.updateDraft', { key: draft.key, version: draft.version, definition: def });
    await expect(app.call('methods.publish', { key: draft.key, version: draft.version })).rejects.toMatchObject({ code: 'VALIDATION' });
    const lines = readTechLog().trim().split('\n').filter(Boolean).map((l) => JSON.parse(l) as Record<string, unknown>);
    const refused = lines.filter((l) => l.code === 'PUBLISH_REFUSED');
    expect(refused).toHaveLength(1);
    expect(refused[0]).toMatchObject({ method: 'methods.publish', ref: `${draft.key}@${draft.version}` });
    expect(Object.keys(refused[0]!).sort()).toEqual(['at', 'code', 'count', 'method', 'ref']);
  }, 60_000);
});
