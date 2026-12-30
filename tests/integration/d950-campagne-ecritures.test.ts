/** D-950, D-951 — écritures du déroulé sur une application réelle : constat, résultat et anomalie dans un seul lot, refus sans rien écrire, « Annuler ». */
import { join } from 'node:path';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { InvokeOptions, ProjectOsBridge } from '../../src/core/contracts/bridge';
import type { Item } from '../../src/core/contracts/entities';
import { phasesMethod } from '../../src/core/methods/builtin';
import { testEnv, type TestEnv } from '../helpers/backend';

/* Code de l'interface chargé à l'exécution : `tsconfig.node.json` n'a pas les types du DOM. */
const RUNTIME = { client: '../../src/renderer/api/client', write: '../../src/renderer/features/quality/run-write' };
type Written = { execution: Item; anomaly: Item | null; before: string | null };
type Batch = <T>(fn: (call: unknown) => Promise<T>) => Promise<T>;
let current: BackendApp | null = null;
const bridge = { platform: process.platform, invoke: (m: string, p: unknown, o?: InvokeOptions) => current!.invoke(m, p, o), on: () => () => undefined } as unknown as ProjectOsBridge;
(globalThis as unknown as { window: { projectOs: ProjectOsBridge } }).window = { projectOs: bridge };

describe('écritures d’une campagne déroulée', () => {
  let env: TestEnv;
  let app: BackendApp;
  let projectId: string;
  let withBatch: Batch;
  let writeVerdict: (call: unknown, a: object) => Promise<Written>;
  let undoVerdict: (call: unknown, w: Written, noted: boolean) => Promise<{ execution: Item; kept: Item | null }>;
  let e: Item;
  const mk = (typeKey: string, title: string, fields = {}) => app.call('items.create', { projectId, typeKey, title, fields }) as Promise<Item>;
  const get = (id: string) => app.call('items.get', { id }) as Promise<Item>;
  const anomalies = async () => ((await app.call('items.list', { projectId })) as Item[]).filter((i) => i.typeKey === 'anomalie' && !i.deletedAt);
  const fail = (anomaly: object | null = { typeKey: 'anomalie', title: 'Échec', fields: { execution: e.id, gravite: 'majeure' } }, changed: object = { resultat_obtenu: 'Page blanche' }) =>
    withBatch((c) => writeVerdict(c, { execution: e, changed, to: 'en_echec', comment: '', anomaly }));

  beforeAll(async () => {
    ({ withBatch } = (await import(RUNTIME.client)) as { withBatch: Batch });
    ({ writeVerdict, undoVerdict } = (await import(RUNTIME.write)) as never);
    env = testEnv();
    app = env.makeApp();
    current = app;
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Essai' });
    projectId = ((await app.call('projects.create', { name: 'Portail', methodKey: phasesMethod.key })) as { id: string }).id;
  });
  afterAll(() => env.cleanup());
  beforeEach(async () => {
    const [t, c] = [await mk('cas_de_test', 'Accueil'), await mk('campagne', 'Version 2')];
    e = await mk('execution', 'Accueil', { cas_de_test: t.id, campagne: c.id });
  });

  it('constat, échec et anomalie s’écrivent ensemble', async () => {
    const before = (await anomalies()).length;
    const w = await fail();
    expect(await get(e.id)).toMatchObject({ state: 'en_echec', fields: { resultat_obtenu: 'Page blanche' } });
    expect(await get(w.anomaly!.id)).toMatchObject({ state: 'ouverte', fields: { execution: e.id, gravite: 'majeure' } });
    expect((await anomalies()).length).toBe(before + 1);
  });

  it('une anomalie refusée n’écrit ni l’échec ni le constat ; un échec sans constat est refusé par la méthode', async () => {
    await expect(fail({ typeKey: 'anomalie', title: 'X', fields: { gravite: 'inconnue' } })).rejects.toThrow();
    expect(await get(e.id)).toMatchObject({ state: 'a_executer', rev: e.rev });
    await expect(fail(null, {})).rejects.toThrow(/résultat obtenu/);
    expect(await get(e.id)).toMatchObject({ state: 'a_executer', rev: e.rev });
  });

  it('« Annuler » : le test est de nouveau à exécuter, garde son constat, et l’anomalie va à la corbeille', async () => {
    const w = await fail();
    const back = await withBatch((c) => undoVerdict(c, w, true));
    expect(back.kept).toBeNull();
    expect(await get(e.id)).toMatchObject({ state: 'a_executer', fields: { resultat_obtenu: 'Page blanche' } });
    expect((await get(w.anomaly!.id)).deletedAt).not.toBeNull();
  });

  it('« Annuler » garde une anomalie modifiée depuis ; un résultat changé depuis n’est pas annulé', async () => {
    const w = await fail();
    await app.call('items.update', { id: w.anomaly!.id, rev: w.anomaly!.rev, title: 'Précisée' });
    expect((await withBatch((c) => undoVerdict(c, w, true))).kept?.id).toBe(w.anomaly!.id);
    expect((await get(w.anomaly!.id)).deletedAt).toBeNull();

    e = await get(e.id);
    const again = await fail();
    await app.call('items.transition', { id: e.id, rev: again.execution.rev, to: 'reussie' });
    await expect(withBatch((c) => undoVerdict(c, again, true))).rejects.toThrow(/a changé depuis/);
    expect((await get(again.anomaly!.id)).deletedAt).toBeNull();
  });
});
