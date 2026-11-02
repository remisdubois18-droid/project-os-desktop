/**
 * T7a, étape 2 (UC-16 partiel, UC-37) : plusieurs listes à cocher par carte sur l'API réelle. Parcours complet, ancienne forme
 * de `checklist.add` (sans `listId`), bornes, carte supprimée en lecture seule, droits, trace au Journal sans texte dans le résumé,
 * sauvegarde. Aucune date du jour : seules des valeurs relatives à l'espace d'essai.
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import { CHECKLIST_MAX_ENTRIES, CHECKLIST_MAX_LISTS } from '../../src/core/contracts/api/checklists';
import { PosError } from '../../src/core/contracts/errors';
import { defaultListId } from '../../src/core/domain/checklist-lists';
import { journalActionText } from '../../src/core/journal/action-labels';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => env?.cleanup());

async function setup() {
  env = testEnv();
  const app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
  const alpha = await app.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
  const beta = await app.call('projects.create', { name: 'Bêta', methodKey: 'builtin.simple' });
  const card = await app.call('items.create', { projectId: alpha.id, typeKey: 'action', title: 'Préparer la réunion' });
  const other = await app.call('items.create', { projectId: alpha.id, typeKey: 'action', title: 'Autre carte' });
  const betaCard = await app.call('items.create', { projectId: beta.id, typeKey: 'action', title: 'Carte de Bêta' });
  return { app, alpha, beta, card, other, betaCard };
}

async function rejected(p: Promise<unknown>, code: string): Promise<PosError> {
  try {
    await p;
  } catch (e) {
    expect((e as PosError).code, (e as PosError).message).toBe(code);
    return e as PosError;
  }
  throw new Error(`Refus ${code} attendu`);
}

describe('T7a : plusieurs listes sur une carte', () => {
  it('une carte à trois listes : ajouter, renommer, déplacer, retirer ; cases rangées par liste ; progression par liste et totale', async () => {
    const { app, card } = await setup();
    expect(await app.call('checklist.list', { itemId: card.id })).toMatchObject({ lists: [], entries: [], total: 0, done: 0 });
    await app.call('checklist.addList', { itemId: card.id, title: '  Avant la réunion  ' });
    await app.call('checklist.addList', { itemId: card.id, title: 'Pendant' });
    const three = await app.call('checklist.addList', { itemId: card.id, title: 'Après' });
    expect(three.lists.map((l) => [l.position, l.title])).toEqual([[1, 'Avant la réunion'], [2, 'Pendant'], [3, 'Après']]);
    const [avant, pendant, apres] = three.lists;
    await app.call('checklist.add', { itemId: card.id, text: 'Réserver la salle', listId: avant!.id });
    await app.call('checklist.add', { itemId: card.id, text: 'Envoyer l’ordre du jour', listId: avant!.id });
    await app.call('checklist.add', { itemId: card.id, text: 'Prendre des notes', listId: pendant!.id });
    const filled = await app.call('checklist.add', { itemId: card.id, text: 'Envoyer le compte rendu', listId: apres!.id });
    expect(filled.lists.map((l) => l.entries.map((e) => e.text))).toEqual([['Réserver la salle', 'Envoyer l’ordre du jour'], ['Prendre des notes'], ['Envoyer le compte rendu']]);
    expect(filled.entries.map((e) => e.text)).toEqual(['Réserver la salle', 'Envoyer l’ordre du jour', 'Prendre des notes', 'Envoyer le compte rendu']);
    expect(filled.entries.every((e) => e.listId !== undefined)).toBe(true);
    const checked = await app.call('checklist.toggle', { id: filled.lists[0]!.entries[0]!.id, done: true });
    expect(checked).toMatchObject({ done: 1, total: 4 });
    expect(checked.lists.map((l) => [l.done, l.total])).toEqual([[1, 2], [0, 1], [0, 1]]);

    const renamed = await app.call('checklist.renameList', { id: pendant!.id, title: 'Pendant la réunion' });
    expect(renamed.lists[1]!.title).toBe('Pendant la réunion');
    const moved = await app.call('checklist.moveList', { id: apres!.id, direction: 'up' });
    expect(moved.lists.map((l) => l.title)).toEqual(['Avant la réunion', 'Après', 'Pendant la réunion']);
    expect((await app.call('checklist.moveList', { id: moved.lists[0]!.id, direction: 'up' })).lists[0]!.title).toBe('Avant la réunion');
    // Une case se déplace dans sa liste, jamais d'une liste à l'autre.
    const inList = await app.call('checklist.move', { id: moved.lists[0]!.entries[1]!.id, direction: 'up' });
    expect(inList.lists[0]!.entries.map((e) => e.text)).toEqual(['Envoyer l’ordre du jour', 'Réserver la salle']);
    expect(inList.lists[1]!.entries.map((e) => e.text)).toEqual(['Envoyer le compte rendu']);

    const removed = await app.call('checklist.removeList', { id: pendant!.id });
    expect(removed.lists.map((l) => l.title)).toEqual(['Avant la réunion', 'Après']);
    expect(removed.entries.map((e) => e.text)).not.toContain('Prendre des notes');
    await rejected(app.call('checklist.renameList', { id: pendant!.id, title: 'Fantôme' }), 'NOT_FOUND');
  });

  it('ancienne forme : `checklist.add` sans `listId` crée la liste « Liste à cocher » (identifiant dérivé de la carte), puis range dans la première liste', async () => {
    const { app, card } = await setup();
    const one = await app.call('checklist.add', { itemId: card.id, text: 'Première' });
    expect(one.lists).toHaveLength(1);
    expect(one.lists[0]).toMatchObject({ id: defaultListId(card.id), title: 'Liste à cocher', total: 1 });
    const second = await app.call('checklist.addList', { itemId: card.id, title: 'Une autre' });
    expect(second.lists.map((l) => l.title)).toEqual(['Liste à cocher', 'Une autre']);
    const two = await app.call('checklist.add', { itemId: card.id, text: 'Seconde, sans liste dite' });
    expect(two.lists[0]!.entries.map((e) => e.text)).toEqual(['Première', 'Seconde, sans liste dite']);
    // La liste par défaut peut être renommée et retirée ; la retirer retire ses cases.
    const gone = await app.call('checklist.removeList', { id: defaultListId(card.id) });
    expect(gone.lists.map((l) => l.title)).toEqual(['Une autre']);
    expect(gone.total).toBe(0);
    // Il reste une liste : l'ancienne forme y range la case. Sans aucune liste, la liste par défaut est recréée à l'identique.
    const into = await app.call('checklist.add', { itemId: card.id, text: 'Dans la première' });
    expect(into.lists.map((l) => [l.title, l.total])).toEqual([['Une autre', 1]]);
    await app.call('checklist.removeList', { id: into.lists[0]!.id });
    const back = await app.call('checklist.add', { itemId: card.id, text: 'De retour' });
    expect(back.lists.map((l) => l.id)).toEqual([defaultListId(card.id)]);
  });

  it('refus clairs : titre vide, trop long (jamais coupé), caractère de contrôle, 21ᵉ liste, liste d’une autre carte ou inconnue (même phrase)', async () => {
    const { app, card, other } = await setup();
    await rejected(app.call('checklist.addList', { itemId: card.id, title: '   ' }), 'VALIDATION');
    const long = await rejected(app.call('checklist.addList', { itemId: card.id, title: 'x'.repeat(101) }), 'VALIDATION');
    expect(long.message).toMatch(/100/);
    await app.call('checklist.addList', { itemId: card.id, title: 'y'.repeat(100) });
    await rejected(app.call('checklist.addList', { itemId: card.id, title: 'a\u0000b' }), 'VALIDATION');
    for (let i = 1; i < CHECKLIST_MAX_LISTS; i++) await app.call('checklist.addList', { itemId: card.id, title: `Liste ${i}` });
    const tooMany = await rejected(app.call('checklist.addList', { itemId: card.id, title: 'La 21ᵉ' }), 'VALIDATION');
    expect(tooMany.message).toMatch(/20/);
    const foreign = (await app.call('checklist.addList', { itemId: other.id, title: 'Autre' })).lists[0]!;
    const e1 = await rejected(app.call('checklist.add', { itemId: card.id, text: 'Case', listId: foreign.id }), 'NOT_FOUND');
    const e2 = await rejected(app.call('checklist.add', { itemId: card.id, text: 'Case', listId: '01990000-0000-7000-8000-00000000000c' }), 'NOT_FOUND');
    expect(e1.message).toBe(e2.message);
    await rejected(app.call('checklist.add', { itemId: card.id, text: 'Case', listId: 'pas-un-identifiant' }), 'NOT_FOUND');
  }, 60_000);

  it('200 cases en tout par carte, toutes listes confondues', async () => {
    const { app, card } = await setup();
    const a = (await app.call('checklist.addList', { itemId: card.id, title: 'A' })).lists[0]!;
    const b = (await app.call('checklist.addList', { itemId: card.id, title: 'B' })).lists[1]!;
    for (let i = 0; i < CHECKLIST_MAX_ENTRIES / 2; i++) await app.call('checklist.add', { itemId: card.id, text: `a${i}`, listId: a.id });
    for (let i = 0; i < CHECKLIST_MAX_ENTRIES / 2; i++) await app.call('checklist.add', { itemId: card.id, text: `b${i}`, listId: b.id });
    await rejected(app.call('checklist.add', { itemId: card.id, text: 'de trop', listId: a.id }), 'VALIDATION');
  }, 120_000);

  it('carte qui n’est pas une action : refus ; carte supprimée : lecture seule, restaurée elle retrouve ses listes', async () => {
    const { app, alpha, card } = await setup();
    const decision = await app.call('items.create', { projectId: alpha.id, typeKey: 'decision', title: 'Une décision' });
    await rejected(app.call('checklist.addList', { itemId: decision.id, title: 'Liste' }), 'VALIDATION');
    const l = (await app.call('checklist.addList', { itemId: card.id, title: 'Gardée' })).lists[0]!;
    await app.call('checklist.add', { itemId: card.id, text: 'Case gardée', listId: l.id });
    const current = await app.call('items.get', { id: card.id });
    const deleted = await app.call('items.delete', { id: card.id, rev: current.rev });
    expect((await app.call('checklist.list', { itemId: card.id })).lists[0]).toMatchObject({ title: 'Gardée', total: 1 });
    await rejected(app.call('checklist.addList', { itemId: card.id, title: 'Après suppression' }), 'IMMUTABLE');
    await rejected(app.call('checklist.renameList', { id: l.id, title: 'Autre' }), 'IMMUTABLE');
    await rejected(app.call('checklist.removeList', { id: l.id }), 'IMMUTABLE');
    await rejected(app.call('checklist.moveList', { id: l.id, direction: 'down' }), 'IMMUTABLE');
    await app.call('items.restore', { id: card.id, rev: deleted.rev });
    expect((await app.call('checklist.list', { itemId: card.id })).lists[0]).toMatchObject({ title: 'Gardée', total: 1 });
  });

  it('counts : progression par carte du projet, rien pour une carte sans case, jamais de texte', async () => {
    const { app, alpha, beta, card, other, betaCard } = await setup();
    const l = (await app.call('checklist.addList', { itemId: card.id, title: 'Secret de liste' })).lists[0]!;
    await app.call('checklist.addList', { itemId: card.id, title: 'Vide' });
    const c1 = await app.call('checklist.add', { itemId: card.id, text: 'Texte secret', listId: l.id });
    await app.call('checklist.add', { itemId: card.id, text: 'Autre', listId: l.id });
    await app.call('checklist.toggle', { id: c1.entries[0]!.id, done: true });
    await app.call('checklist.addList', { itemId: other.id, title: 'Liste sans case' });
    await app.call('checklist.add', { itemId: betaCard.id, text: 'Ailleurs' });
    const counts = await app.call('checklist.counts', { projectId: alpha.id });
    expect(counts).toEqual({ projectId: alpha.id, counts: { [card.id]: { done: 1, total: 2, nextDue: null, dues: [] } } });
    expect(JSON.stringify(counts)).not.toMatch(/secret/i);
    expect((await app.call('checklist.counts', { projectId: beta.id })).counts).toEqual({ [betaCard.id]: { done: 0, total: 1, nextDue: null, dues: [] } });
  });

  it('Journal : un libellé par action, résumé sans texte ni titre, détail dans « Texte avant / après » ; noms d’action distincts', async () => {
    const { app, alpha, card } = await setup();
    const l = (await app.call('checklist.addList', { itemId: card.id, title: 'TITRE-DE-LISTE' })).lists[0]!;
    const c = await app.call('checklist.add', { itemId: card.id, text: 'TEXTE-DE-CASE', listId: l.id });
    const id = c.entries[0]!.id;
    await app.call('checklist.toggle', { id, done: true });
    await app.call('checklist.toggle', { id, done: false });
    await app.call('checklist.rename', { id, text: 'TEXTE-RENOMME' });
    await app.call('checklist.add', { itemId: card.id, text: 'SECONDE-CASE', listId: l.id });
    await app.call('checklist.move', { id, direction: 'down' });
    await app.call('checklist.renameList', { id: l.id, title: 'TITRE-RENOMME' });
    await app.call('checklist.addList', { itemId: card.id, title: 'SECONDE-LISTE' });
    await app.call('checklist.moveList', { id: l.id, direction: 'down' });
    await app.call('checklist.remove', { id });
    await app.call('checklist.removeList', { id: l.id });
    const events = (await app.call('history.list', { projectId: alpha.id, limit: 200 })).filter((e) => e.entityKind === 'checklist');
    const actions = events.map((e) => e.action).sort();
    expect(actions).toEqual([
      'checklist.added', 'checklist.added', 'checklist.checked', 'checklist.listAdded', 'checklist.listAdded', 'checklist.listMoved', 'checklist.listRemoved', 'checklist.listRenamed',
      'checklist.moved', 'checklist.removed', 'checklist.renamed', 'checklist.unchecked',
    ].sort());
    for (const e of events) {
      expect(journalActionText(e.action, e.entityKind), e.action).not.toBe('Liste à cocher');
      const summary = String((e.data as { summary?: string }).summary);
      expect(summary, e.action).toContain(card.ref);
      expect(summary, e.action).not.toMatch(/TEXTE|TITRE|Préparer/);
    }
    const labels = [...new Set(actions)].map((a) => journalActionText(a, 'checklist'));
    expect(new Set(labels).size).toBe(labels.length);
    const renamed = events.find((e) => e.action === 'checklist.renamed')!;
    expect(renamed.data).toMatchObject({ 'Texte avant': 'TEXTE-DE-CASE', 'Texte après': 'TEXTE-RENOMME' });
    const removedList = events.find((e) => e.action === 'checklist.listRemoved')!;
    expect(removedList.data).toMatchObject({ 'Titre avant': 'TITRE-RENOMME' });
  });

  it('droits : écrivain sur la carte accepté, lecteur seul refusé ; liste d’un autre projet refusée sans effet', async () => {
    const { app, alpha, card, betaCard } = await setup();
    const mine = (await app.call('checklist.addList', { itemId: card.id, title: 'Alpha' })).lists[0]!;
    const theirs = (await app.call('checklist.addList', { itemId: betaCard.id, title: 'Bêta' })).lists[0]!;
    const owner = (await app.call('access.enableTeam', { confirm: true })).currentAccount!;
    const ana = await app.call('access.createAccount', { name: 'Ana' });
    const lea = await app.call('access.createAccount', { name: 'Léa' });
    const ws = { kind: 'workspace' } as const;
    const readItem: AccessPermission = { grant: { kind: 'capability', method: 'items.get' }, scope: ws };
    const writerRole = await app.call('access.createRole', { name: 'Listes', permissions: [readItem, { grant: { kind: 'group', group: 'checklist' }, scope: ws }] });
    const readerRole = await app.call('access.createRole', { name: 'Lecture des listes', permissions: [readItem, { grant: { kind: 'capability', method: 'checklist.list' }, scope: ws }] });
    await app.call('access.assign', { accountId: ana.id, roleId: writerRole.id, scope: { kind: 'project', projectId: alpha.id } });
    await app.call('access.assign', { accountId: lea.id, roleId: readerRole.id, scope: { kind: 'project', projectId: alpha.id } });
    await app.call('access.selectAccount', { accountId: ana.id });
    await app.call('checklist.renameList', { id: mine.id, title: 'Renommée par Ana' });
    await app.call('checklist.moveList', { id: mine.id, direction: 'down' });
    await rejected(app.call('checklist.renameList', { id: theirs.id, title: 'Piratée' }), 'FORBIDDEN');
    await rejected(app.call('checklist.removeList', { id: theirs.id }), 'FORBIDDEN');
    await rejected(app.call('checklist.addList', { itemId: betaCard.id, title: 'Piratée' }), 'FORBIDDEN');
    await rejected(app.call('checklist.removeList', { id: '01990000-0000-7000-8000-00000000000c' }), 'FORBIDDEN');
    await app.call('access.selectAccount', { accountId: lea.id });
    expect((await app.call('checklist.list', { itemId: card.id })).lists[0]!.title).toBe('Renommée par Ana');
    await rejected(app.call('checklist.addList', { itemId: card.id, title: 'Lecture seule' }), 'FORBIDDEN');
    await rejected(app.call('checklist.renameList', { id: mine.id, title: 'Lecture seule' }), 'FORBIDDEN');
    await rejected(app.call('checklist.removeList', { id: mine.id }), 'FORBIDDEN');
    await app.call('access.selectAccount', { accountId: owner.id });
    expect((await app.call('checklist.list', { itemId: betaCard.id })).lists[0]!.title).toBe('Bêta');
  });

  it('sauvegarde puis restauration comme copie : listes et cases relues à l’identique', async () => {
    const { app, card } = await setup();
    const l = (await app.call('checklist.addList', { itemId: card.id, title: 'Une' })).lists[0]!;
    await app.call('checklist.add', { itemId: card.id, text: 'Case', listId: l.id });
    await app.call('checklist.addList', { itemId: card.id, title: 'Deux' });
    const expected = await app.call('checklist.list', { itemId: card.id });
    const archive = join(env.root, 'listes.zip');
    await app.call('backup.create', { destination: archive });
    const restored = join(env.root, 'copie');
    await app.call('backup.restore', { path: archive, directory: restored });
    await app.call('workspace.close');
    await app.call('workspace.open', { directory: restored });
    expect(await app.call('checklist.list', { itemId: card.id })).toEqual(expected);
  });
});
