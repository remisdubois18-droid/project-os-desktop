/** D-1001 — un bloc collé s'écrit dans un seul lot : informations et statut, listes liées, refus par ligne, un seul « Annuler ». */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { Item } from '../../src/core/contracts/entities';
import { itemNames } from '../../src/core/domain/fields';
import { exactCellText } from '../../src/core/domain/view-table';
import { MethodDefinitionSchema, type MethodDefinition } from '../../src/core/contracts/method';
import type { Atomic, CallFn } from '../../src/renderer/api/atomic';
import { planBlock, type BlockPlan } from '../../src/renderer/features/projects/tasks/block-edit';
import { changeBlock, undoGestures } from '../../src/renderer/features/projects/tasks/block-run';
import { methodeIncident } from '../fixtures/champs-sous-condition';
import { testEnv, type TestEnv } from '../helpers/backend';
import { lotOf } from '../helpers/lot-ecran';

const def: MethodDefinition = MethodDefinitionSchema.parse(methodeIncident());
let env: TestEnv;
let app: BackendApp;
let atomic: Atomic<CallFn>;
let projectId: string;
const create = (fields: Record<string, string | number | boolean> = {}) => app.call('items.create', { projectId, typeKey: 'incident', title: 'Écran noir', fields });
const get = (i: Item) => app.call('items.get', { id: i.id });
const plan = (...lines: [Item, Record<string, string>][]): BlockPlan =>
  planBlock({ def, items: [], people: null, textOf: (i, c) => exactCellText(def, i, c, null, itemNames([])), canWrite: () => true }, lines.flatMap(([item, values]) => Object.entries(values).map(([column, text]) => ({ item, column, text }))));

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Bloc' });
  await app.call('methods.importDefinition', { definition: methodeIncident() });
  projectId = (await app.call('projects.create', { name: 'P', methodKey: 'essai.incidents' })).id;
  atomic = (await lotOf<CallFn>(app)) as never;
});
afterEach(() => env.cleanup());

describe('écrire un bloc', () => {
  it('listes liées et information sous condition collées ensemble, quel que soit l’ordre des colonnes', async () => {
    const a = await create();
    const p = plan([a, { cause: 'Panne', motif_urgence: 'Accueil fermé', domaine: 'Matériel', urgent: 'oui' }]);
    expect(p.problems).toEqual([]);
    const r = await changeBlock(atomic, def, p.rows);
    expect(r.changed[0]!.fields).toEqual({ domaine: 'materiel', cause: 'panne', urgent: true, motif_urgence: 'Accueil fermé' });
    // Sans l'urgence, le motif n'est pas demandé ; une cause d'un autre domaine n'est pas prise.
    const b = await create({ domaine: 'logiciel' });
    expect(plan([b, { cause: 'Panne', motif_urgence: 'x' }]).problems.map((x) => x.column)).toEqual(['cause', 'motif_urgence']);
  });

  it('un choix qui ne va plus avec le nouveau est dit avant d’être vidé, et « Annuler » le remet', async () => {
    const a = await create({ domaine: 'materiel', cause: 'panne' });
    for (const cause of ['Panne', 'zzz']) {
      expect(plan([a, { domaine: 'Logiciel', cause }])).toMatchObject({ cells: 1, problems: [{ column: 'cause', why: '« Panne » ne va plus avec le nouveau choix', emptied: true }] });
    }
    expect(plan([a, { domaine: 'Logiciel', cause: 'Bogue' }])).toMatchObject({ cells: 2, problems: [] });
    const r = await changeBlock(atomic, def, plan([a, { domaine: 'Logiciel' }]).rows);
    expect((await get(a)).fields).toEqual({ domaine: 'logiciel' });
    await undoGestures(atomic, r.undo);
    expect((await get(a)).fields).toEqual({ domaine: 'materiel', cause: 'panne' });
  });

  it('informations et statut : un seul « Annuler » remet tout ; un statut qui demande une réponse est laissé de côté', async () => {
    const [a, b] = [await create({ cout: 1 }), await create({ solution: 'faite', cout: 2 })];
    const done = await app.call('items.transition', { id: b.id, rev: b.rev, to: 'resolu' });
    const p = plan([a, { cout: '10', state: 'Résolu' }], [done, { cout: '20', state: 'Ouvert' }]);
    const r = await changeBlock(atomic, def, p.rows);
    expect(r.changed.map((i) => i.id).sort()).toEqual([a.id, b.id].sort());
    expect(r.skipped).toEqual([{ ref: a.ref, why: expect.any(String) }]);
    expect(r.moved.map((i) => i.id)).toEqual([b.id]);
    expect(await get(a)).toMatchObject({ state: 'ouvert', fields: { cout: 10 } });
    expect(await get(b)).toMatchObject({ state: 'ouvert', fields: { cout: 20 } });

    const back = await undoGestures(atomic, r.undo);
    expect(back).toMatchObject({ restored: 2, skipped: [], statusIds: [b.id] });
    expect((await get(a)).fields).toEqual(a.fields);
    expect(await get(b)).toMatchObject({ state: 'resolu', fields: done.fields });
  });

  it('une ligne que la méthode refuse n’empêche pas les autres', async () => {
    const [a, b] = [await create({ urgent: true, motif_urgence: 'x' }), await create()];
    const r = await changeBlock(atomic, def, plan([a, { domaine: 'Matériel', motif_urgence: '' }], [b, { domaine: 'Logiciel' }]).rows);
    expect(r.changed.map((i) => i.id)).toEqual([b.id]);
    expect(r.skipped.map((s) => s.ref)).toEqual([a.ref]);
    expect(await get(a)).toMatchObject({ rev: a.rev });
  });
});
