/** D-637 : copier ou déplacer des éléments vers un autre projet, puis « Annuler ». */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { Item } from '../../src/core/contracts/entities';
import { phasesMethod, simpleMethod } from '../../src/core/methods/builtin';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { fieldPlaces, suggestedType } from '../../src/core/transfer/project-transfer';
import type { Atomic } from '../../src/renderer/api/atomic';
import type { CopyCall } from '../../src/renderer/features/projects/project-copy/project-copy-run';
import { performTransfer, readTransferSource, transferPlan, undoTransfer, type TransferRequest } from '../../src/renderer/features/projects/transfer/transfer-run';
import { testEnv, type TestEnv } from '../helpers/backend';
import { lotOf } from '../helpers/lot-ecran';

let env: TestEnv;
let app: BackendApp;
let call: CopyCall;
let atomic: Atomic<CopyCall>;
let here: string;
let there: string;
const FREE = 'builtin.board';
const ACTIONS = { action: 'action' };
const make = (title: string, fields: Record<string, string> = {}, more: { parentId?: string } = {}) => app.call('items.create', { projectId: here, typeKey: 'action', title, fields, ...more });
const live = async (projectId: string) => (await app.call('items.list', { projectId })).filter((i) => !i.deletedAt);
const get = (i: Item) => app.call('items.get', { id: i.id });
const go = (itemIds: string[], mode: TransferRequest['mode'] = 'move', types: TransferRequest['types'] = ACTIONS) => performTransfer(call, atomic, here, there, { mode, itemIds, types });

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Transfert' });
  here = (await app.call('projects.create', { name: 'Ici', methodKey: 'builtin.simple' })).id;
  there = (await app.call('projects.create', { name: 'Là-bas', methodKey: 'builtin.phases' })).id;
  call = app.call.bind(app) as unknown as CopyCall;
  atomic = await lotOf<CopyCall>(app);
});
afterEach(() => env.cleanup());

describe('règles', () => {
  it('le type et chaque information gardent leur place d’une méthode à l’autre', () => {
    const from = (simpleMethod as MethodDefinition).objectTypes.find((t) => t.key === 'action')!;
    const to = phasesMethod as MethodDefinition;
    expect(suggestedType(from, to)).toBe('action');
    const target = to.objectTypes.find((t) => t.key === 'action')!;
    const places = fieldPlaces(from, target);
    expect(places.get(from.roles!.due!)?.key).toBe(target.roles!.due);
    expect(places.get(from.roles!.assignee!)?.key).toBe(target.roles!.assignee);
  });
  it('un type sans équivalent se choisit', () => {
    const risk = (simpleMethod as MethodDefinition).objectTypes.find((t) => t.traits.includes('risk'))!;
    const only = { ...(phasesMethod as MethodDefinition), objectTypes: (phasesMethod as MethodDefinition).objectTypes.filter((t) => t.traits.includes('action')) };
    expect(suggestedType(risk, only)).toBeNull();
  });
});

describe('déplacer', () => {
  it('emmène les sous-éléments, l’échéance, l’étiquette, les cases cochées, le lien et le statut ; « Annuler » remet tout', async () => {
    const parent = await make('Préparer', { echeance: '2027-02-01', responsable: 'Jeanne Martin' });
    const child = await make('Réserver', { echeance: '2027-01-20' }, { parentId: parent.id });
    const other = await make('Autre');
    await app.call('links.create', { projectId: here, fromId: child.id, toId: other.id, kind: 'depends_on' });
    const labels = await app.call('label.create', { projectId: here, name: 'Urgent', color: 'rouge' as never });
    await app.call('label.attach', { itemId: child.id, labelId: labels.labels[0]!.id });
    const list = await app.call('checklist.add', { itemId: child.id, text: 'Appeler' });
    await app.call('checklist.add', { itemId: child.id, text: 'Confirmer' });
    await app.call('checklist.toggle', { id: list.lists[0]!.entries[0]!.id, done: true });
    const option = (await app.call('items.availableTransitions', { id: parent.id })).find((o) => o.allowed && /cours/i.test(o.label + o.to))!;
    await app.call('items.transition', { id: parent.id, rev: (await get(parent)).rev, to: option.to });

    const done = await go([parent.id]);
    expect(done.made.map((i) => i.title)).toEqual(['Préparer', 'Réserver']);
    expect((await live(here)).map((i) => i.title)).toEqual(['Autre']);
    const [p, c] = done.made as [Item, Item];
    expect([p.projectId, c.parentId, p.fields.echeance, p.fields.responsable, c.fields.echeance]).toEqual([there, p.id, '2027-02-01', 'Jeanne Martin', '2027-01-20']);
    expect(p.state).toBe((await get(parent)).state);
    expect(done.plan.plan.skipped.linksOutside).toBe(1);
    const there_ = await app.call('label.get', { projectId: there });
    expect(there_.assignments.map((a) => a.itemId)).toEqual([c.id]);
    expect((await app.call('checklist.list', { itemId: c.id })).lists.flatMap((l) => l.entries.map((e) => [e.text, e.done]))).toEqual([['Appeler', true], ['Confirmer', false]]);

    await undoTransfer(atomic, done);
    expect(await live(there)).toEqual([]);
    expect((await live(here)).map((i) => i.title).sort()).toEqual(['Autre', 'Préparer', 'Réserver']);
    expect((await get(child)).parentId).toBe(parent.id);
  });

  it('une étiquette du même nom là-bas sert, sans doublon', async () => {
    const color = (await app.call('label.create', { projectId: there, name: 'Urgent', color: 'rouge' as never })).labels[0]!;
    const mine = (await app.call('label.create', { projectId: here, name: 'Urgent', color: 'rouge' as never })).labels[0]!;
    const a = await make('A');
    await app.call('label.attach', { itemId: a.id, labelId: mine.id });
    await go([a.id]);
    const state = await app.call('label.get', { projectId: there });
    expect(state.labels).toHaveLength(1);
    expect(state.assignments[0]!.labelId).toBe(color.id);
  });

  it('changé là-bas depuis : « Annuler » est refusé, rien ne bouge', async () => {
    const a = await make('A');
    const done = await go([a.id]);
    await app.call('items.update', { id: done.made[0]!.id, rev: done.made[0]!.rev, title: 'A bis' });
    await expect(undoTransfer(atomic, done)).rejects.toThrow('a changé depuis');
    expect(await live(here)).toEqual([]);
    expect((await live(there)).map((i) => i.title)).toEqual(['A bis']);
  });

  it('en entier ou pas du tout : un refus au milieu n’écrit rien', async () => {
    const [a, b] = [await make('A'), await make('B')];
    let n = 0;
    const failing = await lotOf<CopyCall>(app, { fail: (m) => m === 'items.delete' && (n += 1) === 2 });
    await expect(performTransfer(call, failing, here, there, { mode: 'move', itemIds: [a.id, b.id], types: ACTIONS })).rejects.toThrow();
    expect((await live(here)).map((i) => i.title)).toEqual(['A', 'B']);
    expect(await live(there)).toEqual([]);
  });
});

describe('ce que la relecture a relevé', () => {
  it('une étiquette qui ne diffère que par la casse ou l’accent sert aussi', async () => {
    await app.call('label.create', { projectId: there, name: 'A revoir', color: 'rouge' as never });
    const mine = (await app.call('label.create', { projectId: here, name: 'à Revoir', color: 'rouge' as never })).labels[0]!;
    const a = await make('A');
    await app.call('label.attach', { itemId: a.id, labelId: mine.id });
    const done = await go([a.id]);
    const state = await app.call('label.get', { projectId: there });
    expect([state.labels.length, state.assignments.map((x) => x.itemId)]).toEqual([1, [done.made[0]!.id]]);
  });

  it.each([
    ['un commentaire', async (id: string) => void (await app.call('comment.add', { itemId: id, text: 'Vu' }))],
    ['une case', async (id: string) => void (await app.call('checklist.add', { itemId: id, text: 'Appeler' }))],
    ['un sous-élément', async (id: string) => void (await app.call('items.create', { projectId: there, typeKey: 'action', title: 'Dessous', parentId: id }))],
  ])('%s ajouté là-bas depuis : « Annuler » est refusé', async (_, touch) => {
    const a = await make('A');
    const done = await go([a.id]);
    await touch(done.made[0]!.id);
    await expect(undoTransfer(atomic, done)).rejects.toThrow('a changé depuis');
    expect((await live(there)).some((i) => i.id === done.made[0]!.id)).toBe(true);
  });

  it('un changement ailleurs dans l’autre projet n’empêche pas d’annuler', async () => {
    const a = await make('A');
    const done = await go([a.id]);
    await app.call('items.create', { projectId: there, typeKey: 'action', title: 'Sans rapport' });
    await undoTransfer(atomic, done);
    expect((await live(here)).map((i) => i.title)).toEqual(['A']);
  });

  it('la case « Terminé » d’un tableau libre et le statut « fait » se répondent', async () => {
    const free = (await app.call('projects.create', { name: 'Libre', methodKey: FREE })).id;
    const [cardType] = (await app.call('projects.get', { id: free })).method.definition.objectTypes;
    const card = await app.call('items.create', { projectId: free, typeKey: cardType!.key, title: 'Faite' });
    await app.call('board.setDone', { itemId: card.id, done: true });
    const toTask = await performTransfer(call, atomic, free, here, { mode: 'move', itemIds: [card.id], types: { [cardType!.key]: 'action' } });
    const flow = (simpleMethod as MethodDefinition).workflows.find((w) => w.states.some((s) => s.key === toTask.made[0]!.state))!;
    expect(flow.states.find((s) => s.key === toTask.made[0]!.state)!.category).toBe('done');
    const back = await performTransfer(call, atomic, here, free, { mode: 'move', itemIds: [toTask.made[0]!.id], types: { action: cardType!.key } });
    expect((await app.call('board.getDone', { projectId: free })).done.map((d) => d.itemId)).toContain(back.made[0]!.id);
    expect([toTask.plan.statusReset, back.plan.statusReset]).toEqual([0, 0]);
  });

  it('une carte archivée le reste en partant ; une copie laisse les sous-éléments archivés et le dit', async () => {
    const parent = await make('Parent');
    const child = await make('Rangé', {}, { parentId: parent.id });
    const board = (simpleMethod as MethodDefinition).views.find((v) => v.kind === 'kanban' && v.typeKeys.includes('action'))!.key;
    await app.call('board.archiveCards', { projectId: here, viewKey: board, itemIds: [child.id] });
    const copy = await go([parent.id], 'copy');
    expect([copy.made.map((i) => i.title), copy.plan.archivedLeft]).toEqual([['Parent'], 1]);
    const moved = await go([parent.id]);
    expect((await app.call('board.getArchive', { projectId: there })).cards.map((c) => c.itemId)).toEqual([moved.made[1]!.id]);
  });

  it('une unité différente ne passe pas ; un élément resté qui désigne celui qui part est compté', () => {
    const type = (unit: string) => ({ key: 't', label: 'T', pluralLabel: 'T', traits: ['action'], fields: [{ key: 'duree', label: 'Durée', type: 'number', unit }] }) as unknown as MethodDefinition['objectTypes'][number];
    expect(fieldPlaces(type('jours'), type('jours')).size).toBe(1);
    expect(fieldPlaces(type('jours'), type('heures')).size).toBe(0);
  });

  it('un avenant qui reste et désigne le marché déplacé est annoncé', async () => {
    const def = simpleMethod as MethodDefinition;
    const from = def.objectTypes.flatMap((t) => t.fields.filter((f) => f.type === 'reference' && !t.fields.some((x) => x.required && x.key !== f.key)).map((f) => ({ t, f })))[0]!;
    const targetType = from.f.refType ?? 'action';
    const target = await app.call('items.create', { projectId: here, typeKey: targetType, title: 'Désigné' });
    await app.call('items.create', { projectId: here, typeKey: from.t.key, title: 'Reste', fields: { [from.f.key]: target.id } });
    const [source, detail] = [await readTransferSource(call, here), await app.call('projects.get', { id: there })];
    const to = suggestedType(def.objectTypes.find((t) => t.key === targetType)!, detail.method.definition);
    const planned = transferPlan(source, detail, { mode: 'move', itemIds: [target.id], types: { [targetType]: to } });
    expect(planned.ok ? planned.transfer.pointing : planned.message).toBe(1);
  });
});

describe('copier et refuser', () => {
  it('une copie laisse l’original et décoche les cases', async () => {
    const a = await make('A', { echeance: '2027-02-01' });
    const list = await app.call('checklist.add', { itemId: a.id, text: 'Appeler' });
    await app.call('checklist.toggle', { id: list.lists[0]!.entries[0]!.id, done: true });
    const done = await go([a.id], 'copy');
    expect((await live(here)).map((i) => i.title)).toEqual(['A']);
    expect((await app.call('checklist.list', { itemId: done.made[0]!.id })).lists[0]!.entries[0]!.done).toBe(false);
    await undoTransfer(atomic, done);
    expect(await live(there)).toEqual([]);
    expect(await live(here)).toHaveLength(1);
  });
  it('un type sans réponse, un projet clôturé : rien n’est écrit', async () => {
    const a = await make('A');
    await expect(go([a.id], 'copy', {})).rejects.toThrow('Choisissez ce que deviennent');
    const project = (await app.call('projects.get', { id: here })).project;
    expect(project.status).toBe('active');
    expect(await live(there)).toEqual([]);
  });
});

describe('champ obligatoire là-bas (VIT-10)', () => {
  it('vide, l’envoi est refusé et rien ne bouge ; avec une valeur par défaut, il passe', async () => {
    const latest = (await app.call('methods.list', {})).filter((m) => m.key === 'builtin.simple').at(-1)!;
    const base = await app.call('methods.get', { key: latest.key, version: latest.version });
    const strict = async (key: string, more: object) => {
      const definition = structuredClone(base.definition);
      definition.key = key;
      definition.version = '1.0.0';
      definition.objectTypes.find((t) => t.key === 'action')!.fields.push({ key: 'lieu_essai', label: 'Lieu', type: 'text', required: true, ...more } as never);
      await app.call('methods.importDefinition', { definition });
      return (await app.call('projects.create', { name: key, methodKey: key })).id;
    };
    const a = await app.call('items.create', { projectId: here, typeKey: 'action', title: 'Câbler' });
    const to = (project: string) => performTransfer(call, atomic, here, project, { mode: 'move', itemIds: [a.id], types: { action: 'action' } });
    const without = await strict('essai.sans_defaut', {});
    await expect(to(without)).rejects.toMatchObject({ message: expect.stringContaining('Lieu') });
    expect(await live(without)).toEqual([]);
    expect((await get(a)).deletedAt).toBeNull();
    const filled = await strict('essai.avec_defaut', { defaultValue: 'Atelier' });
    await to(filled);
    expect((await live(filled)).map((i) => [i.title, i.fields.lieu_essai])).toEqual([['Câbler', 'Atelier']]);
  });
});
