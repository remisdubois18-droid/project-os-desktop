/**
 * IMP-MPP, relance 1 — borne de 5 000 lignes d'un import appliquée par le service au planning `.mpp` : le lecteur est
 * appelé avec 5 001 lignes au plus ; 5 001 tâches (ou `more`) sont refusées au message commun, 5 000 acceptées.
 * Le lecteur est remplacé par un résultat synthétique (aucun fichier d'essai de MPXJ ne compte 5 000 tâches) : ce qui est
 * éprouvé ici est le service, pas la passerelle Java (éprouvée par `imp-mpp-lecteur.test.ts`).
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { MppResult } from '../../src/core/imports/mpp';
import { pilotageSimpleMethod } from '../fixtures/example-methods';
import { testEnv, type TestEnv } from '../helpers/backend';

const reader = vi.hoisted(() => ({ result: undefined as unknown, calls: [] as number[] }));
vi.mock('../../src/backend/modules/imports/mpp', async (original) => ({
  ...(await original<object>()),
  readMpp: async (_content: Uint8Array, maxRows: number) => { reader.calls.push(maxRows); return { result: reader.result, leftover: undefined }; },
}));

const base = JSON.parse(readFileSync(resolve('tests/fixtures/imports/mpp/resultat-synthetique.json'), 'utf8')) as MppResult;
const withTasks = (count: number, more = false): MppResult => ({
  ...base,
  tasks: Array.from({ length: count }, (_, i) => ({ ...base.tasks[1]!, uid: String(i + 1), id: String(i + 1), name: `Tâche ${i + 1}`, predecessors: [], resourceNames: [] })),
  more: { tasks: more, resources: false },
});

let env: TestEnv;
let app: BackendApp;
let projectId: string;
beforeEach(async () => {
  reader.calls = [];
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  await app.call('methods.importDefinition', { definition: pilotageSimpleMethod() });
  projectId = (await app.call('projects.create', { name: 'Refonte', methodKey: 'exemple.simple_pilotage' })).id;
});
afterEach(() => env.cleanup());

const preview = (sourcePath: string) => app.call('imports.preview', { target: { projectId }, sourcePath, typeKey: 'action' });

describe('planning .mpp de plus de 5 000 tâches (borne d’un import)', () => {
  it('5 001 tâches lues : refus au message commun, aucune ligne ; lecteur appelé avec 5 001 lignes au plus', async () => {
    const path = join(env.root, 'long.mpp');
    writeFileSync(path, Buffer.from([0xd0, 0xcf, 0x11, 0xe0]));
    reader.result = withTasks(5001);
    const p = await preview(path);
    expect(reader.calls).toEqual([5001]);
    expect(p.problems).toEqual(['Ce fichier contient plus de 5 000 lignes dans la table « Tâches » : la limite est de 5 000 par import (lecture arrêtée après 5 001 lignes).']);
    expect(p.rows).toEqual([]);
  });

  it('5 000 tâches mais lecture coupée (`more`) : même refus ; 5 000 tâches sans suite : acceptées', async () => {
    const path = join(env.root, 'juste.mpp');
    writeFileSync(path, Buffer.from([0xd0, 0xcf, 0x11, 0xe0]));
    reader.result = withTasks(5000, true);
    expect((await preview(path)).problems).toEqual(['Ce fichier contient plus de 5 000 lignes dans la table « Tâches » : la limite est de 5 000 par import (lecture arrêtée après 5 000 lignes).']);
    reader.result = withTasks(5000);
    const ok = await preview(path);
    expect(ok.problems).toEqual([]);
    expect(ok.source).toMatchObject({ sheet: 'Tâches', dataRows: 5000 });
  });
});
