/** D-779 à D-781 — déploiement avec la vraie application : méthode acceptée, gestes sur plusieurs lignes, « Annuler », export, parent à terminer. */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { Item } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { simpleMethod } from '../../src/core/methods/builtin';
import { resolveRolloutConfig, rolloutRow, withRecommendedRollout, type RolloutGrid } from '../../src/core/rollout';
import type { Atomic, CallFn } from '../../src/renderer/api/atomic';
import { finishParent, parentsReady } from '../../src/renderer/features/projects/parent-done/parent-done';
import { addRows, blockRows, finishItems, noteStep, readRows, setWave, unblockRows, undoRollout } from '../../src/renderer/features/rollout/rollout-run';
import { testEnv, type TestEnv } from '../helpers/backend';
import { lotOf } from '../helpers/lot-ecran';
import { zipEntries } from '../fixtures/formats/odf-builder';

const TODAY = '2031-03-10';
let env: TestEnv;
let app: BackendApp;
let atomic: Atomic<CallFn>;
let projectId: string;
let def: MethodDefinition;
let grid: RolloutGrid;
let rows: Item[];
const call = ((method: string, params: unknown) => app.call(method as never, params as never)) as CallFn;
const get = (i: { id: string }) => app.call('items.get', { id: i.id });
const states = async () => Promise.all(rows.map(async (r) => (await get(r)).state));
const step = (n: number) => grid.steps[n]!;

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Vagues' });
  def = { ...withRecommendedRollout(simpleMethod), key: 'test.vagues', name: 'Avec déploiement', version: '1.0.0' };
  await app.call('methods.importDefinition', { definition: def });
  projectId = (await app.call('projects.create', { name: 'Essai', methodKey: 'test.vagues' })).id;
  grid = resolveRolloutConfig(def).config!.grids[0]!;
  atomic = (await lotOf<CallFn>(app)) as never;
  rows = await addRows(atomic, projectId, grid, readRows('Site A\tNord\nSite B\tSud\nSite C', [], true).rows, {});
});
afterEach(() => env.cleanup());

describe('gestes sur les lignes', () => {
  it('ajout collé : un nom par ligne, le lieu en seconde colonne ; tout ou rien', async () => {
    expect(rows.map((r) => [r.title, r.fields[grid.placeField!] ?? null])).toEqual([['Site A', 'Nord'], ['Site B', 'Sud'], ['Site C', null]]);
    const before = (await app.call('items.list', { projectId })).length;
    await expect(addRows(atomic, projectId, grid, [{ title: 'Site D', place: null }, { title: '', place: null }], {})).rejects.toBeTruthy();
    expect((await app.call('items.list', { projectId })).length).toBe(before);
  });

  it('une étape faite sur trois lignes : dates et statuts, puis « Annuler » remet tout', async () => {
    const before = await states();
    const r = await noteStep(atomic, def, grid, rows, step(0).key, { kind: 'done', date: '2031-03-07' }, true, TODAY);
    expect([r.changed.length, r.moved.length, r.skipped, r.kept]).toEqual([3, 3, [], []]);
    expect(await states()).toEqual(['en_cours', 'en_cours', 'en_cours']);
    expect((await get(rows[0]!)).fields[step(0).doneField]).toBe('2031-03-07');
    const back = await atomic((c) => undoRollout(c, r.undo));
    expect(back.skipped).toEqual([]);
    expect(await states()).toEqual(before);
    expect((await get(rows[0]!)).fields[step(0).doneField] ?? null).toBeNull();
  });

  it('dernière étape faite : la ligne se termine ; sans mise à jour du statut, elle est seulement prête à l’être', async () => {
    const [a, b] = rows as [Item, Item, Item];
    for (const s of grid.steps) await noteStep(atomic, def, grid, [a], s.key, { kind: 'done', date: '2031-03-07' }, true, TODAY);
    expect(rolloutRow(def, grid, await get(a), TODAY)).toMatchObject({ category: 'done', finished: true });
    for (const s of grid.steps) await noteStep(atomic, def, grid, [b], s.key, { kind: 'done', date: '2031-03-07' }, false, TODAY);
    expect(rolloutRow(def, grid, await get(b), TODAY)).toMatchObject({ category: 'todo', stepsDone: true });
    const r = await finishItems(atomic, def, [await get(b)]);
    expect(r.changed).toHaveLength(1);
    expect(rolloutRow(def, grid, await get(b), TODAY).category).toBe('done');
  });

  it('blocage : même raison sur deux lignes, une ligne terminée laissée de côté ; levé, chacune reprend son statut', async () => {
    const [a, b, c] = rows as [Item, Item, Item];
    await noteStep(atomic, def, grid, [a], step(0).key, { kind: 'done', date: '2031-03-07' }, true, TODAY);
    for (const s of grid.steps) await noteStep(atomic, def, grid, [c], s.key, { kind: 'done', date: '2031-03-07' }, true, TODAY);
    const r = await blockRows(atomic, def, grid, rows, 'Matériel non reçu');
    expect(r.changed.map((i) => i.title)).toEqual(['Site A', 'Site B']);
    expect(r.skipped).toEqual([{ ref: c.ref, why: 'est déjà terminée ou annulée' }]);
    expect(rolloutRow(def, grid, await get(b), TODAY)).toMatchObject({ blocked: true, reason: 'Matériel non reçu' });
    // Une seconde raison sur une ligne déjà bloquée la remplace.
    await blockRows(atomic, def, grid, [b], 'Local fermé');
    expect((await get(b)).fields[grid.reasonField!]).toBe('Local fermé');
    const u = await unblockRows(atomic, def, grid, [a, b], TODAY);
    expect(u.skipped).toEqual([]);
    expect([(await get(a)).state, (await get(b)).state]).toEqual(['en_cours', 'a_faire']);
    await atomic((k) => undoRollout(k, u.undo));
    expect(rolloutRow(def, grid, await get(b), TODAY).blocked).toBe(true);
  });

  it('vague : rangée, retirée, annulée', async () => {
    const wave = await app.call('items.create', { projectId, typeKey: resolveRolloutConfig(def).config!.waveType!, title: 'Vague 1', fields: {} });
    const r = await setWave(atomic, def, grid, rows, wave.id);
    expect(r.changed).toHaveLength(3);
    expect((await get(rows[2]!)).fields[grid.waveField!]).toBe(wave.id);
    await atomic((c) => undoRollout(c, r.undo));
    expect((await get(rows[2]!)).fields[grid.waveField!] ?? null).toBeNull();
  });

  it('étape sans objet : elle ne compte plus ; refusée si elle est déjà faite', async () => {
    const [a] = rows as [Item];
    await noteStep(atomic, def, grid, [a], step(1).key, { kind: 'skipped' }, true, TODAY);
    expect(rolloutRow(def, grid, await get(a), TODAY).cells[1]!.state).toBe('skipped');
    await noteStep(atomic, def, grid, [a], step(0).key, { kind: 'done', date: '2031-03-07' }, true, TODAY);
    expect((await noteStep(atomic, def, grid, [a], step(0).key, { kind: 'skipped' }, true, TODAY)).skipped).toEqual([{ ref: a.ref, why: 'l’étape est déjà faite' }]);
  });
});

describe('après la relecture', () => {
  const all = async (i: Item) => {
    for (const s of grid.steps) await noteStep(atomic, def, grid, [i], s.key, { kind: 'done', date: '2031-03-07' }, true, TODAY);
  };
  it('une étape remise à faire rouvre la ligne terminée ; pas quand la case est décochée, ni pour une date prévue', async () => {
    const [a, b] = rows as [Item, Item];
    await all(a);
    await all(b);
    const r = await noteStep(atomic, def, grid, [a], step(3).key, { kind: 'undone' }, true, TODAY);
    expect([(await get(a)).state, r.moved.length]).toEqual(['en_cours', 1]);
    await atomic((c) => undoRollout(c, r.undo));
    expect([(await get(a)).state, (await get(a)).fields[step(3).doneField]]).toEqual(['termine', '2031-03-07']);
    await noteStep(atomic, def, grid, [b], step(3).key, { kind: 'undone' }, false, TODAY);
    await noteStep(atomic, def, grid, [b], step(3).key, { kind: 'planned', date: '2031-04-01' }, true, TODAY);
    expect((await get(b)).state).toBe('termine');
  });
  it('sans champ pour la raison, ou quand la méthode demande un motif, la raison part comme motif', async () => {
    const { reasonField: _r, ...bare } = grid;
    const other = structuredClone(def);
    const flow = other.workflows.find((w) => w.key === other.objectTypes.find((t) => t.key === grid.typeKey)!.workflow)!;
    flow.transitions = flow.transitions!.map((t) => (t.to === 'bloque' ? { from: '*', to: 'bloque', commentRequired: true } : t));
    await app.call('methods.importDefinition', { definition: { ...other, key: 'test.motif' } });
    const p = (await app.call('projects.create', { name: 'Motif', methodKey: 'test.motif' })).id;
    const [x] = (await addRows(atomic, p, grid, [{ title: 'Site X', place: null }], {})) as [Item];
    const r = await blockRows(atomic, other, bare, [x], 'Local fermé');
    expect(r.skipped).toEqual([]);
    expect((await get(x)).state).toBe('bloque');
    expect(JSON.stringify(await app.call('history.list', { projectId: p, kinds: ['item'], limit: 100 }))).toContain('Local fermé');
  });
  it('fin relue au moment du geste : ce qui n’est plus prêt est laissé de côté', async () => {
    const r = await finishItems(atomic, def, [rows[0]!], { projectId, ids: () => new Set() });
    expect([r.changed, r.skipped]).toEqual([[], [{ ref: rows[0]!.ref, why: 'tout n’y est plus fini' }]]);
  });
});

describe('grille exportée', () => {
  it('une ligne par cible, une colonne par étape, dans un classeur', async () => {
    await noteStep(atomic, def, grid, rows, step(0).key, { kind: 'done', date: '2031-03-07' }, true, TODAY);
    const out = await app.call('documents.exportRegister', { projectId, register: 'rollout', today: TODAY, format: 'xlsx', targetPath: join(env.root, 'grille.xlsx') });
    const xml = zipEntries(out.path).filter((e) => e.name.startsWith('xl/')).map((e) => e.data.toString('utf8')).join('');
    for (const word of ['Site A', 'Site C', 'Nord', ...grid.steps.map((s) => s.label)]) expect(xml).toContain(word);
  });
});

describe('parent dont tout est fini (D-781)', () => {
  const action = (title: string, parentId?: string) => app.call('items.create', { projectId, typeKey: 'action', title, fields: {}, ...(parentId ? { parentId } : {}) });
  const finish = (i: Item) => finishItems(atomic, def, [i]);

  it('proposé après le dernier sous-élément seulement ; terminé à la demande', async () => {
    const parent = await action('Préparer la salle');
    const one = await action('Chaises', parent.id);
    const two = await action('Écran', parent.id);
    await finish(one);
    expect(await parentsReady(call, def, projectId, new Set([one.id]))).toEqual([]);
    await finish(two);
    expect((await parentsReady(call, def, projectId, new Set([two.id]))).map((p) => p.id)).toEqual([parent.id]);
    // Un sous-élément ajouté entre-temps : plus rien à terminer.
    const late = await action('Micro', parent.id);
    expect(await finishParent(atomic, def, projectId, parent.id)).toBeNull();
    await finish(late);
    expect(await finishParent(atomic, def, projectId, parent.id)).toMatchObject({ changed: [{ id: parent.id }] });
    expect(await parentsReady(call, def, projectId, new Set([two.id]))).toEqual([]);
  });
});
