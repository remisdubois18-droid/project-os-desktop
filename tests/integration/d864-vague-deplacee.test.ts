/** D-864 : une vague qui change de date, ses lignes restées en arrière, et une vague terminée avec des lignes ouvertes, par l'API réelle. */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { FieldValues, Item } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { stateCategory } from '../../src/core/domain/method-model';
import { simpleMethod } from '../../src/core/methods/builtin';
import { resolveRolloutConfig, withRecommendedRollout, type RolloutGrid } from '../../src/core/rollout';
import type { Atomic, CallFn } from '../../src/renderer/api/atomic';
import { changeStatus } from '../../src/renderer/features/projects/tasks/task-gestures';
import { addRows, shiftRows, undoRollout } from '../../src/renderer/features/rollout/rollout-run';
import { testEnv, type TestEnv } from '../helpers/backend';
import { lotOf } from '../helpers/lot-ecran';

let env: TestEnv;
let app: BackendApp;
let atomic: Atomic<CallFn>;
let projectId: string;
let def: MethodDefinition;
let grid: RolloutGrid;
let vague: Item;
let lignes: Item[];
const prevue = () => grid.steps[0]!.plannedField;

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Vagues' });
  def = { ...withRecommendedRollout(simpleMethod), key: 'test.vagues', name: 'Avec déploiement', version: '1.0.0' };
  await app.call('methods.importDefinition', { definition: def });
  projectId = (await app.call('projects.create', { name: 'Essai', methodKey: 'test.vagues' })).id;
  const config = resolveRolloutConfig(def).config!;
  grid = config.grids[0]!;
  atomic = (await lotOf<CallFn>(app)) as never;
  vague = await app.call('items.create', { projectId, typeKey: config.waveType!, title: 'Vague 1', fields: { debut: '2031-03-10', fin: '2031-03-14' } });
  const noms = [{ title: 'Site A', place: null }, { title: 'Site B', place: null }];
  lignes = await addRows(atomic, projectId, grid, noms, { [grid.waveField!]: vague.id, [prevue()]: '2031-03-11' });
});
afterEach(() => env.cleanup());

const lu = (i: { id: string }) => app.call('items.get', { id: i.id });
const ecrire = async (i: { id: string }, fields: FieldValues) => app.call('items.update', { id: i.id, rev: (await lu(i)).rev, fields });
const deplacer = (debut: string, fin: string) => ecrire(vague, { debut, fin });
const rendu = async () => (await app.call('rollout.takeMoved', {})).map((w) => [w.title, w.days, w.day, w.rowIds.length]);

describe('vague déplacée', () => {
  it('ses lignes gardent leurs dates, et le décalage se propose une seule fois', async () => {
    expect(await rendu()).toEqual([]);
    await deplacer('2031-03-17', '2031-03-21');
    expect((await lu(lignes[0]!)).fields[prevue()]).toBe('2031-03-11');
    expect(await rendu()).toEqual([['Vague 1', 7, '2031-03-17', 2]]);
    expect(await rendu()).toEqual([]);
  });

  it('déplacée deux fois sans que les lignes suivent : un seul décalage ; revenue à sa date : rien', async () => {
    await deplacer('2031-03-17', '2031-03-21');
    await rendu();
    await deplacer('2031-03-24', '2031-03-28');
    expect(await rendu()).toEqual([['Vague 1', 14, '2031-03-24', 2]]);
    await deplacer('2031-03-10', '2031-03-14');
    expect(await rendu()).toEqual([]);
  });

  it('lignes décalées, puis vague déplacée encore : seulement le nouveau décalage', async () => {
    await deplacer('2031-03-17', '2031-03-21');
    await rendu();
    const r = await shiftRows(atomic, def, lignes, 7, null);
    expect(r.changed).toHaveLength(2);
    await deplacer('2031-03-24', '2031-03-28');
    expect(await rendu()).toEqual([['Vague 1', 7, '2031-03-24', 2]]);
    await atomic((c) => undoRollout(c, r.undo));
    expect((await lu(lignes[0]!)).fields[prevue()]).toBe('2031-03-11');
  });

  it('une seule ligne avait suivi : chacune se décale de ce qui lui manque', async () => {
    await ecrire(vague, { fin: '2031-03-21' });
    await deplacer('2031-03-17', '2031-03-28');
    await rendu();
    await shiftRows(atomic, def, [lignes[0]!], 7, null);
    await deplacer('2031-03-24', '2031-04-04');
    const moved = await app.call('rollout.takeMoved', {});
    expect(moved.map((w) => [w.days, w.rowIds]).sort()).toEqual([[14, [lignes[1]!.id]], [7, [lignes[0]!.id]]]);
  });

  it('rien à dire : dates encore dans la vague, ligne déjà en dehors avant, fin seule changée', async () => {
    await ecrire(lignes[0]!, { [prevue()]: '2031-03-14' });
    await ecrire(lignes[1]!, { [prevue()]: '2031-05-02' });
    await deplacer('2031-03-12', '2031-03-18');
    expect(await rendu()).toEqual([]);
    await ecrire(vague, { fin: '2031-03-13' });
    expect(await rendu()).toEqual([]);
  });
});

describe('vague terminée avec des lignes ouvertes', () => {
  const fin = async () => (await app.call('items.availableTransitions', { id: vague.id })).filter((o) => stateCategory(def, vague.typeKey, o.to) === 'done');
  it('l’avertissement se compte, et ne dit rien quand tout est fini', async () => {
    expect((await fin()).map((o) => o.warning)).toEqual(['2 lignes de cette vague ne sont pas finies.']);
    for (const l of lignes) await ecrire(l, Object.fromEntries(grid.steps.map((s) => [s.doneField, '2031-03-12'])));
    expect((await fin()).map((o) => o.warning)).toEqual([undefined]);
  });
  it('depuis une liste : demandé avant d’écrire, puis écrit ; à plusieurs, laissée de côté', async () => {
    const to = (await fin())[0]!.to;
    const demande = await changeStatus(atomic, def, [vague], () => to);
    expect('waiting' in demande && demande.one?.option.warning).toContain('2 lignes');
    expect((await lu(vague)).state).toBe(vague.state);
    const seconde = await app.call('items.create', { projectId, typeKey: vague.typeKey, title: 'Vague 2', fields: {} });
    const lot = await changeStatus(atomic, def, [vague, seconde], () => to);
    expect('changed' in lot && [lot.changed.map((i) => i.title), lot.skipped]).toEqual([['Vague 2'], [{ ref: vague.ref, why: '2 lignes de cette vague ne sont pas finies : changez-le seul' }]]);
    const oui = await changeStatus(atomic, def, [vague], () => to, {});
    expect('changed' in oui && oui.changed).toHaveLength(1);
  });
});
