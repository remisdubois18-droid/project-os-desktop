/**
 * Liste à cocher libre sur une action (P3b, UC-31, RC-15) : parcours complet, trace au Journal, règles (trait `action`,
 * élément supprimé puis restauré), droits (cible d'une case = son action), sauvegarde et restauration.
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import { CHECKLIST_MAX_ENTRIES } from '../../src/core/contracts/api/checklists';
import { PosError } from '../../src/core/contracts/errors';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => env?.cleanup());

async function setup() {
  env = testEnv();
  const app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
  const alpha = await app.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
  const beta = await app.call('projects.create', { name: 'Bêta', methodKey: 'builtin.simple' });
  const action = await app.call('items.create', { projectId: alpha.id, typeKey: 'action', title: 'Préparer la recette' });
  const otherAction = await app.call('items.create', { projectId: beta.id, typeKey: 'action', title: 'Autre action' });
  return { app, alpha, beta, action, otherAction };
}

async function rejected(p: Promise<unknown>, code: string): Promise<PosError> {
  try {
    await p;
  } catch (e) {
    expect((e as PosError).code).toBe(code);
    return e as PosError;
  }
  throw new Error(`Refus ${code} attendu`);
}

describe('liste à cocher libre (P3b)', () => {
  it('ajouter, cocher, renommer, déplacer, retirer : compteur et ordre cohérents', async () => {
    const { app, action } = await setup();
    expect(await app.call('checklist.list', { itemId: action.id })).toMatchObject({ total: 0, done: 0, entries: [] });
    await app.call('checklist.add', { itemId: action.id, text: '  Écrire le scénario  ' });
    await app.call('checklist.add', { itemId: action.id, text: 'Faire valider' });
    const three = await app.call('checklist.add', { itemId: action.id, text: 'Archiver' });
    expect(three.entries.map((e) => [e.position, e.text])).toEqual([[1, 'Écrire le scénario'], [2, 'Faire valider'], [3, 'Archiver']]);

    const [first, second, third] = three.entries;
    const afterCheck = await app.call('checklist.toggle', { id: first!.id, done: true });
    expect(afterCheck).toMatchObject({ done: 1, total: 3 });
    expect(afterCheck.entries[0]).toMatchObject({ done: true, doneBy: expect.any(String), doneAt: expect.any(String) });
    // Poser l'état déjà en place est sans effet (idempotent) et n'écrit rien au Journal.
    const before = (await app.call('history.list', { projectId: action.projectId })).length;
    await app.call('checklist.toggle', { id: first!.id, done: true });
    expect((await app.call('history.list', { projectId: action.projectId })).length).toBe(before);
    expect((await app.call('checklist.toggle', { id: first!.id, done: false })).entries[0]).toMatchObject({ done: false, doneAt: null, doneBy: null });

    await app.call('checklist.rename', { id: second!.id, text: 'Faire valider par le métier' });
    const moved = await app.call('checklist.move', { id: third!.id, direction: 'up' });
    expect(moved.entries.map((e) => e.text)).toEqual(['Écrire le scénario', 'Archiver', 'Faire valider par le métier']);
    // Aux extrémités, déplacer ne change rien.
    expect((await app.call('checklist.move', { id: first!.id, direction: 'up' })).entries.map((e) => e.text)[0]).toBe('Écrire le scénario');

    const removed = await app.call('checklist.remove', { id: second!.id });
    expect(removed.entries.map((e) => e.text)).toEqual(['Écrire le scénario', 'Archiver']);
    await rejected(app.call('checklist.toggle', { id: second!.id, done: true }), 'NOT_FOUND');
  });

  it('chaque écriture laisse une trace au Journal, rattachée à l’action', async () => {
    const { app, action } = await setup();
    const c = await app.call('checklist.add', { itemId: action.id, text: 'Étape' });
    const id = c.entries[0]!.id;
    await app.call('checklist.toggle', { id, done: true });
    await app.call('checklist.rename', { id, text: 'Étape 1' });
    await app.call('checklist.remove', { id });
    const events = (await app.call('history.list', { projectId: action.projectId })).filter((e) => e.action.startsWith('checklist.'));
    expect(events.map((e) => e.action).sort()).toEqual(['checklist.added', 'checklist.checked', 'checklist.removed', 'checklist.renamed']);
    expect(events.every((e) => e.entityId === action.id)).toBe(true);
  });

  it('refus clairs : texte vide, élément qui n’est pas une action, borne du nombre de cases', async () => {
    const { app, alpha, action } = await setup();
    await rejected(app.call('checklist.add', { itemId: action.id, text: '   ' }), 'VALIDATION');
    const decision = await app.call('items.create', { projectId: alpha.id, typeKey: 'decision', title: 'Une décision' });
    const e = await rejected(app.call('checklist.add', { itemId: decision.id, text: 'Case' }), 'VALIDATION');
    expect(e.message).toMatch(/n’en est pas une/);
    await rejected(app.call('checklist.list', { itemId: '01990000-0000-7000-8000-00000000000c' }), 'NOT_FOUND');
    for (let i = 0; i < CHECKLIST_MAX_ENTRIES; i++) await app.call('checklist.add', { itemId: action.id, text: `Case ${i}` });
    await rejected(app.call('checklist.add', { itemId: action.id, text: 'Une de trop' }), 'VALIDATION');
  }, 60_000);

  it('action supprimée : liste lisible, non modifiable ; restaurée, ses cases reviennent telles quelles', async () => {
    const { app, action } = await setup();
    const c = await app.call('checklist.add', { itemId: action.id, text: 'Case gardée' });
    await app.call('checklist.toggle', { id: c.entries[0]!.id, done: true });
    const current = await app.call('items.get', { id: action.id });
    const deleted = await app.call('items.delete', { id: action.id, rev: current.rev });
    expect(await app.call('checklist.list', { itemId: action.id })).toMatchObject({ done: 1, total: 1 });
    await rejected(app.call('checklist.add', { itemId: action.id, text: 'Après suppression' }), 'IMMUTABLE');
    await rejected(app.call('checklist.toggle', { id: c.entries[0]!.id, done: false }), 'IMMUTABLE');
    await app.call('items.restore', { id: action.id, rev: deleted.rev });
    const back = await app.call('checklist.list', { itemId: action.id });
    expect(back.entries).toHaveLength(1);
    expect(back.entries[0]).toMatchObject({ text: 'Case gardée', done: true });
    await app.call('checklist.add', { itemId: action.id, text: 'Après restauration' });
  });

  it('sauvegarde puis restauration comme copie : la liste est relue à l’identique', async () => {
    const { app, action } = await setup();
    const c = await app.call('checklist.add', { itemId: action.id, text: 'Première' });
    await app.call('checklist.add', { itemId: action.id, text: 'Seconde' });
    await app.call('checklist.toggle', { id: c.entries[0]!.id, done: true });
    const expected = await app.call('checklist.list', { itemId: action.id });
    const archive = join(env.root, 'liste.zip');
    await app.call('backup.create', { destination: archive });
    const restored = join(env.root, 'copie');
    await app.call('backup.restore', { path: archive, directory: restored });
    await app.call('workspace.close');
    await app.call('workspace.open', { directory: restored });
    expect(await app.call('checklist.list', { itemId: action.id })).toEqual(expected);
  });

  it('droits : le droit d’écriture de l’action s’applique aux cases (par action et par case), la lecture seule ne modifie pas', async () => {
    const { app, alpha, action, otherAction } = await setup();
    const mine = await app.call('checklist.add', { itemId: action.id, text: 'Case d’Alpha' });
    const theirs = await app.call('checklist.add', { itemId: otherAction.id, text: 'Case de Bêta' });
    await app.call('access.enableTeam', { confirm: true });
    const ana = await app.call('access.createAccount', { name: 'Ana' });
    const lea = await app.call('access.createAccount', { name: 'Léa' });
    const ws = { kind: 'workspace' } as const;
    // Modifier exige de lire l'élément (règle du noyau) : « Lire un objet » accompagne le droit sur les listes.
    const readItem: AccessPermission = { grant: { kind: 'capability', method: 'items.get' }, scope: ws };
    const writer: AccessPermission[] = [readItem, { grant: { kind: 'group', group: 'checklist' }, scope: ws }];
    const reader: AccessPermission[] = [readItem, { grant: { kind: 'capability', method: 'checklist.list' }, scope: ws }];
    const writerRole = await app.call('access.createRole', { name: 'Listes', permissions: writer });
    const readerRole = await app.call('access.createRole', { name: 'Lecture des listes', permissions: reader });
    await app.call('access.assign', { accountId: ana.id, roleId: writerRole.id, scope: { kind: 'project', projectId: alpha.id } });
    await app.call('access.assign', { accountId: lea.id, roleId: readerRole.id, scope: { kind: 'project', projectId: alpha.id } });

    await app.call('access.selectAccount', { accountId: ana.id });
    await app.call('checklist.add', { itemId: action.id, text: 'Ajoutée par Ana' });
    await app.call('checklist.toggle', { id: mine.entries[0]!.id, done: true });
    await rejected(app.call('checklist.add', { itemId: otherAction.id, text: 'Refusée' }), 'FORBIDDEN');
    await rejected(app.call('checklist.toggle', { id: theirs.entries[0]!.id, done: true }), 'FORBIDDEN');
    await rejected(app.call('checklist.remove', { id: theirs.entries[0]!.id }), 'FORBIDDEN');

    await app.call('access.selectAccount', { accountId: lea.id });
    expect((await app.call('checklist.list', { itemId: action.id })).total).toBe(2);
    await rejected(app.call('checklist.add', { itemId: action.id, text: 'Lecture seule' }), 'FORBIDDEN');
    await rejected(app.call('checklist.toggle', { id: mine.entries[0]!.id, done: false }), 'FORBIDDEN');
    await rejected(app.call('checklist.list', { itemId: otherAction.id }), 'FORBIDDEN');
  });
});
