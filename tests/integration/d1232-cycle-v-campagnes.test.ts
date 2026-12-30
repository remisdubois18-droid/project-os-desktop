/** D-1232 (MC-05) — dérouler les tests d'un projet « Cycle en V » sur une application réelle : le cas de test suit, la fin d'étape passe, « Annuler » rend tout. */
import { join } from 'node:path';
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { InvokeOptions, ProjectOsBridge } from '../../src/core/contracts/bridge';
import type { Item } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { METHOD_LIBRARY } from '../../src/core/methods/library';
import { caseFollow, caseKeptWords, caseMovedWords, caseWayBack, type CaseFollow } from '../../src/core/quality/case-follow';
import { resolveQualityConfig } from '../../src/core/quality/config';
import { testEnv, type TestEnv } from '../helpers/backend';

/* Code de l'interface chargé à l'exécution : `tsconfig.node.json` n'a pas les types du DOM. */
const RUNTIME = { client: '../../src/renderer/api/client', write: '../../src/renderer/features/quality/run-write' };
type Written = { execution: Item; followed?: { before: Item; after: Item; steps: number }; notFollowed?: { kept: Item; why: string } };
type Batch = <T>(fn: (call: unknown) => Promise<T>) => Promise<T>;
let current: BackendApp | null = null;
const bridge = { platform: process.platform, invoke: (m: string, p: unknown, o?: InvokeOptions) => current!.invoke(m, p, o), on: () => () => undefined } as unknown as ProjectOsBridge;
(globalThis as unknown as { window: { projectOs: ProjectOsBridge } }).window = { projectOs: bridge };

const DAY = '2027-03-01';
const cycleV = METHOD_LIBRARY.filter((e) => e.definition.key === 'pret.cycle_v').at(-1)!.definition as MethodDefinition;

describe('D-1232 — campagnes d’un Cycle en V', () => {
  let env: TestEnv;
  let app: BackendApp;
  let projectId: string;
  let withBatch: Batch;
  let writeVerdict: (call: unknown, a: object) => Promise<Written>;
  let undoVerdict: (call: unknown, w: Written, noted: boolean, back: (t: Item, before: string) => string[] | null) => Promise<{ execution: Item; test?: { item: Item; kept: boolean; left?: string } }>;
  const mk = (typeKey: string, title: string, fields = {}) => app.call('items.create', { projectId, typeKey, title, fields }) as Promise<Item>;
  const get = (i: Item) => app.call('items.get', { id: i.id }) as Promise<Item>;
  const config = resolveQualityConfig(cycleV).config!;
  const run = async (e: Item, to: string, text: string | null) => {
    const items = (await app.call('items.list', { projectId })) as Item[];
    const execution = await get(e);
    const decide = (after: Item, t: Item): CaseFollow | null => caseFollow(cycleV, config, items, after, t, DAY);
    return withBatch((c) => writeVerdict(c, { execution, changed: text === null ? {} : { resultat_obtenu: text }, to, comment: '', anomaly: null, test: { id: e.fields.cas_test, decide } }));
  };
  const undo = (w: Written) => withBatch((c) => undoVerdict(c, w, true, (t, before) => caseWayBack(cycleV, config, t, before, DAY)));

  beforeAll(async () => {
    ({ withBatch } = (await import(RUNTIME.client)) as { withBatch: Batch });
    ({ writeVerdict, undoVerdict } = (await import(RUNTIME.write)) as never);
  });
  beforeEach(async () => {
    env = testEnv();
    app = env.makeApp();
    current = app;
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Essai' });
    await app.call('methods.importDefinition', { definition: cycleV });
    projectId = ((await app.call('projects.create', { name: 'Portail', methodKey: 'pret.cycle_v' })) as { id: string }).id;
  });
  afterEach(() => env.cleanup());

  const unit = (title: string) => mk('cas_test', title, { niveau: 'unitaire' });
  const campaign = (title: string, fin: string) => mk('campagne', title, { fin });
  const passage = (t: Item, c: Item) => mk('execution', t.title, { cas_test: t.id, campagne: c.id });

  it('un test réussi met son cas de test à « Réussi » avec le résultat obtenu, et la fin d’étape le voit', async () => {
    const t = await unit('Calcul du total');
    const w = await run(await passage(t, await campaign('Lot 1', '2027-02-01')), 'reussie', 'Total juste');
    expect([w.execution.state, w.followed!.steps]).toEqual(['reussie', 1]);
    expect(await get(t)).toMatchObject({ state: 'reussi', fields: { resultat_obtenu: 'Total juste' } });
    const gate = cycleV.phases.find((p) => p.key === 'realisation')!.exit!.checks.map((c) => c.message);
    expect(gate).toContain('Au moins un test unitaire est réussi.');
    await undo(w);
    expect(await get(t)).toMatchObject({ state: 'a_executer' });
    expect((await get(t)).fields.resultat_obtenu ?? null).toBeNull();
  });

  it('rejoué dans une campagne plus récente et en échec : le cas de test repasse en échec ; « Annuler » lui rend son résultat d’avant', async () => {
    const t = await unit('Calcul du total');
    await run(await passage(t, await campaign('Lot 1', '2027-02-01')), 'reussie', 'Total juste');
    const w = await run(await passage(t, await campaign('Lot 2', '2027-03-01')), 'en_echec', 'Total faux');
    expect(w.followed!.steps).toBe(2);
    expect(await get(t)).toMatchObject({ state: 'en_echec', fields: { resultat_obtenu: 'Total faux' } });
    const back = (await undo(w)).test!;
    expect([back.kept, caseMovedWords(cycleV, back.item, true)]).toEqual([false, 'Le cas de test CT-1 revient à « Réussi ».']);
    expect(await get(t)).toMatchObject({ state: 'reussi', fields: { resultat_obtenu: 'Total juste' } });
  });

  it('une campagne plus ancienne ne remplace pas le dernier résultat, et c’est dit ; un cas abandonné ne bouge pas', async () => {
    const t = await unit('Calcul du total');
    const [old, recent] = [await passage(t, await campaign('Lot 1', '2027-02-01')), await passage(t, await campaign('Lot 2', '2027-03-01'))];
    await run(recent, 'reussie', 'Total juste');
    const w = await run(old, 'en_echec', 'Total faux');
    expect(caseKeptWords(cycleV, w.notFollowed!)).toBe('Le cas de test CT-1 garde le statut « Réussi » : il suit une campagne plus récente.');
    expect(await get(t)).toMatchObject({ state: 'reussi' });
    const off = await unit('Hors sujet');
    const kept = await app.call('items.transition', { id: off.id, rev: off.rev, to: 'abandonne', comment: 'Hors périmètre' });
    const quiet = await run(await passage(off, await campaign('Lot 3', '2027-04-01')), 'reussie', 'Oui');
    expect([quiet.followed, quiet.notFollowed, (await get(off)).rev]).toEqual([undefined, undefined, kept.rev]);
  });

  it('cas de test modifié depuis : « Annuler » le garde et le dit ; le résultat, lui, est annulé', async () => {
    const t = await unit('Calcul du total');
    const e = await passage(t, await campaign('Lot 1', '2027-02-01'));
    const w = await run(e, 'reussie', 'Total juste');
    const now = await get(t);
    await app.call('items.update', { id: t.id, rev: now.rev, title: 'Calcul du total TTC' });
    expect((await undo(w)).test).toMatchObject({ kept: true, item: { state: 'reussi' } });
    expect((await get(e)).state).toBe('a_executer');
  });

  it('la fiche du cas de test a un défaut sans rapport : le résultat se note, le cas de test reste, et c’est dit', async () => {
    const need = await mk('exigence', 'Le total est juste');
    const t = await mk('cas_test', 'Calcul du total', { niveau: 'unitaire', exigence: need.id });
    const c = await campaign('Lot 1', '2027-02-01');
    const first = await run(await passage(t, c), 'reussie', 'Total juste');
    const e = await passage(t, await campaign('Lot 2', '2027-03-01'));
    const now = await get(need);
    await app.call('items.delete', { id: need.id, rev: now.rev });
    const w = await run(e, 'en_echec', 'Total faux');
    expect([w.execution.state, w.followed]).toEqual(['en_echec', undefined]);
    expect(caseKeptWords(cycleV, w.notFollowed!)).toMatch(/^Le cas de test CT-1 garde le statut « Réussi » : « .+ » référence un élément introuvable\.$/);
    expect(await get(t)).toMatchObject({ state: 'reussi', fields: { resultat_obtenu: 'Total juste' } });
    // « Annuler » n'est pas bloqué non plus : le statut revient, et le texte qui ne peut pas être retiré est dit.
    const back = await undo(first);
    expect(back.execution.state).toBe('a_executer');
    expect(back.test).toMatchObject({ kept: false, item: { state: 'a_executer' }, left: expect.stringContaining('introuvable') });
  });

  it('la méthode demande le résultat obtenu aussi quand le test réussit : rien n’est écrit sans lui', async () => {
    const t = await unit('Calcul du total');
    const e = await passage(t, await campaign('Lot 1', '2027-02-01'));
    await expect(run(e, 'reussie', null)).rejects.toThrow('Notez le résultat obtenu.');
    expect([(await get(e)).rev, (await get(t)).rev]).toEqual([e.rev, t.rev]);
  });
});
