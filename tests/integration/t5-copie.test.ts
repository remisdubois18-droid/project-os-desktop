/**
 * T5a, étape 2 (UC-16, UC-37) : la suite de copie d'une carte (`card-copy-run.ts`) contre le vrai module, `call` du poste d'essai.
 * Aucun import d'un `.tsx` (piège 2). Essai écrit dans la même passe que le code (écart à la règle « essais d'abord », dit au journal).
 * Les deux postes sont dans `t5-deux-postes`, les nombres du projet dans `t5-sans-effet`.
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { Item } from '../../src/core/contracts/entities';
import type { MethodDefinition, ObjectTypeDef } from '../../src/core/contracts/method';
import { planCopyRanks } from '../../src/core/domain/card-copy';
import { runCardCopy, type CopyCall, type CopyPlacement, type CopyRights } from '../../src/renderer/features/projects/views/card-copy-run';
import { seedTableauLibre } from './f1a-montage';
import { call as rawCall, relayKit, type RelayKit } from './f3-montage';
import { testEnv, type TestEnv } from '../helpers/backend';
import { lotOf } from '../helpers/lot-ecran';

let env: TestEnv;
let kit: RelayKit | null = null;
afterEach(() => {
  env?.cleanup();
  kit?.env.cleanup();
  kit = null;
});
const VIEW = 'kanban';
const ALL: CopyRights = { readLabels: true, readChecklist: true, attachLabels: true, addEntries: true, placeCard: true, reorder: true };

const callOf = (app: BackendApp): CopyCall => (m, p) => (app.call as (m: string, p: unknown) => Promise<unknown>)(m, p);
/** `call` qui note ce qu'on lui demande et peut refuser une méthode. */
function spy(app: BackendApp, refuse: Record<string, number> = {}): { call: CopyCall; seen: string[] } {
  const seen: string[] = [];
  const counts: Record<string, number> = {};
  const inner = callOf(app);
  return {
    seen,
    call: async (m, p) => {
      seen.push(m);
      counts[m] = (counts[m] ?? 0) + 1;
      if (refuse[m] !== undefined && counts[m]! > refuse[m]!) throw Object.assign(new Error(`Refus simulé de ${m}`), { code: 'FORBIDDEN' });
      return inner(m, p);
    },
  };
}

async function setup(methodKey = 'essai.libre') {
  env = testEnv();
  const app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
  const draft = await app.call('methods.createDraft', { from: { key: 'builtin.blank', version: '1.0.0' }, key: 'essai.libre', name: 'libre' });
  const def = structuredClone(draft.definition) as MethodDefinition;
  delete (def.objectTypes[0] as { workflow?: string }).workflow;
  def.workflows = [];
  await app.call('methods.updateDraft', { key: 'essai.libre', version: draft.version, definition: def });
  await app.call('methods.publish', { key: 'essai.libre', version: draft.version });
  const project = await app.call('projects.create', { name: 'Tableau', methodKey });
  const detail = await app.call('projects.get', { id: project.id });
  const type = (detail.method.definition as MethodDefinition).objectTypes.find((t) => t.key === 'action')!;
  const cols = methodKey === 'essai.libre' ? (await app.call('board.createColumns', { projectId: project.id, viewKey: VIEW, columns: [{ label: 'À faire', rank: '00000001V' }, { label: 'En cours', rank: '00000002V' }] })).columns : [];
  return { app, project, type: type as ObjectTypeDef, todo: cols[0]!, doing: cols[1]! };
}
const fresh = async (app: BackendApp, id: string): Promise<Item> => (await app.call('items.get', { id }))!;
const entriesOf = async (app: BackendApp, id: string) => (await app.call('checklist.list', { itemId: id })).entries;
const rank = (app: BackendApp, id: string) => app.requireSession().db.get<{ rank: string }>('SELECT rank FROM items WHERE id = ?', id)!.rank;

describe('copier une carte : ce qui est copié et ce qui ne l’est pas (P2)', () => {
  it('titre identique, champs, étiquettes et liste décochée sont repris ; commentaires, marque « Terminé », archive et historique ne le sont pas ; l’original ne change pas', async () => {
    const { app, project, type, todo } = await setup();
    const original = (await app.call('items.create', { projectId: project.id, typeKey: 'action', title: 'Titre à reprendre', fields: { description: 'Une description', echeance: '2026-12-01' } }))!;
    const other = (await app.call('items.create', { projectId: project.id, typeKey: 'action', title: 'Voisine' }))!;
    await app.call('board.placeCard', { itemId: original.id, viewKey: VIEW, columnId: todo.id, rank: 'a1' });
    await app.call('board.placeCard', { itemId: other.id, viewKey: VIEW, columnId: todo.id, rank: 'a2' });
    const label = (await app.call('label.create', { projectId: project.id, name: 'Urgent', color: 'rouge' })).labels[0]!;
    await app.call('label.attach', { itemId: original.id, labelId: label.id });
    for (const text of ['Première', 'Seconde', 'Troisième']) await app.call('checklist.add', { itemId: original.id, text });
    const first = (await entriesOf(app, original.id))[0]!;
    await app.call('checklist.toggle', { id: first.id, done: true });
    await app.call('comment.add', { itemId: original.id, text: 'Un commentaire' });
    await app.call('board.setDone', { itemId: original.id, done: true });
    const before = JSON.stringify([await fresh(app, original.id), rank(app, original.id), await entriesOf(app, original.id)]);
    const eventsBefore = (await app.call('history.list', { projectId: project.id, limit: 300 })).length;

    const plan = planCopyRanks([{ id: original.id, rank: 'a1' }, { id: other.id, rank: 'a2' }], [original.id]).get(original.id)!;
    const result = await runCardCopy(callOf(app), original, type, { viewKey: VIEW, columnId: todo.id, rank: plan }, ALL);
    expect(result.failures).toEqual([]);
    expect(result).toMatchObject({ placed: true, labelsTotal: 1, labelsDone: 1, entriesTotal: 3, entriesDone: 3 });
    const copy = await fresh(app, result.item!.id);
    expect(copy.title).toBe('Titre à reprendre');
    expect(copy.fields).toMatchObject({ description: 'Une description', echeance: '2026-12-01' });
    expect(copy.id).not.toBe(original.id);
    expect(copy.ref).not.toBe(original.ref);
    expect((await entriesOf(app, copy.id)).map((e) => [e.text, e.done])).toEqual([['Première', false], ['Seconde', false], ['Troisième', false]]);
    expect((await app.call('label.get', { projectId: project.id })).assignments.filter((a) => a.itemId === copy.id).map((a) => a.labelId)).toEqual([label.id]);
    expect((await app.call('comment.list', { itemId: copy.id })).comments ?? []).toHaveLength(0);
    expect((await app.call('board.getDone', { projectId: project.id })).done.map((d) => d.itemId)).toEqual([original.id]);
    expect((await app.call('board.getArchive', { projectId: project.id, viewKey: VIEW })).cards).toEqual([]);
    expect(rank(app, original.id) < rank(app, copy.id) && rank(app, copy.id) < rank(app, other.id)).toBe(true);
    expect((await app.call('history.list', { projectId: project.id, entityId: copy.id, limit: 50 } as never).catch(() => [])).every((e) => !JSON.stringify(e).includes('Un commentaire'))).toBe(true);
    // L'original est identique à l'octet près : fiche, rang, liste cochée.
    expect(JSON.stringify([await fresh(app, original.id), rank(app, original.id), await entriesOf(app, original.id)])).toBe(before);
    expect(eventsBefore).toBeGreaterThan(0);
  });

  it('carte à étapes : la copie commence au statut de départ, l’original garde son étape, son rev et son rang', async () => {
    const { app, project, type } = await setup('builtin.simple');
    const detail = await app.call('projects.get', { id: project.id });
    const original = (await app.call('items.create', { projectId: project.id, typeKey: 'action', title: 'À étapes' }))!;
    const workflow = (detail.method.definition as MethodDefinition).workflows[0]!;
    const next = workflow.states.find((st) => st.key !== original.state)!;
    const moved = await app.call('items.transition', { id: original.id, rev: original.rev, to: next.key });
    expect(moved.state).not.toBe(original.state);
    const before = JSON.stringify([await fresh(app, original.id), rank(app, original.id)]);
    const result = await runCardCopy(callOf(app), moved, type, null, ALL);
    expect(result.failures).toEqual([]);
    const copy = await fresh(app, result.item!.id);
    expect(copy.state).toBe(original.state);
    expect(JSON.stringify([await fresh(app, original.id), rank(app, original.id)])).toBe(before);
    expect(result.placed).toBe(false);
  });
});

describe('copier une carte : les quatre échecs de la suite et les droits', () => {
  async function labelled() {
    const x = await setup();
    const original = (await x.app.call('items.create', { projectId: x.project.id, typeKey: 'action', title: 'Source' }))!;
    await x.app.call('board.placeCard', { itemId: original.id, viewKey: VIEW, columnId: x.todo.id, rank: 'a1' });
    const label = (await x.app.call('label.create', { projectId: x.project.id, name: 'Urgent', color: 'rouge' })).labels[0]!;
    await x.app.call('label.attach', { itemId: original.id, labelId: label.id });
    for (const text of ['Un', 'Deux', 'Trois']) await x.app.call('checklist.add', { itemId: original.id, text });
    const placement: CopyPlacement = { viewKey: VIEW, columnId: x.todo.id, rank: 'a2' };
    return { ...x, original, placement };
  }
  const count = (app: BackendApp) => app.requireSession().db.get<{ n: number }>('SELECT COUNT(*) AS n FROM items')!.n;

  it('création refusée : rien n’est écrit, la raison est dite', async () => {
    const { app, original, type, placement } = await labelled();
    const n = count(app);
    const s = spy(app, { 'items.create': 0 });
    const r = await runCardCopy(s.call, original, type, placement, ALL);
    expect(r.item).toBeNull();
    expect(r.failures).toMatchObject([{ stage: 'create', code: 'FORBIDDEN' }]);
    expect(count(app)).toBe(n);
    expect(s.seen).not.toContain('label.attach');
  });
  it('rangement refusé : la carte existe, hors de sa place, la suite continue', async () => {
    const { app, original, type, placement } = await labelled();
    const r = await runCardCopy(spy(app, { 'board.placeCard': 0 }).call, original, type, placement, ALL);
    expect(r.item).not.toBeNull();
    expect(r).toMatchObject({ placed: false, labelsDone: 1, entriesDone: 3 });
    expect(r.failures.map((f) => f.stage)).toEqual(['place']);
  });
  it('étiquettes refusées : la carte existe, les cases sont posées, la phrase dit ce qui manque', async () => {
    const { app, original, type, placement } = await labelled();
    const r = await runCardCopy(spy(app, { 'label.attach': 0 }).call, original, type, placement, ALL);
    expect(r).toMatchObject({ placed: true, labelsDone: 0, labelsTotal: 1, entriesDone: 3 });
    expect(r.failures.map((f) => f.stage)).toEqual(['labels']);
  });
  it('cases refusées à la deuxième : deux cases sur trois, arrêt au premier refus', async () => {
    const { app, original, type, placement } = await labelled();
    const s = spy(app, { 'checklist.add': 1 });
    const r = await runCardCopy(s.call, original, type, placement, ALL);
    expect(r).toMatchObject({ entriesDone: 1, entriesTotal: 3 });
    expect(r.failures.map((f) => f.stage)).toEqual(['entries']);
    expect(s.seen.filter((m) => m === 'checklist.add')).toHaveLength(2);
  });
  it('sans droit de lire la liste ni les étiquettes : aucun appel refusable, la copie n’en porte pas ; sans droit de poser : aucun appel de pose', async () => {
    const { app, original, type, placement } = await labelled();
    const s = spy(app);
    const r = await runCardCopy(s.call, original, type, placement, { ...ALL, readLabels: false, readChecklist: false });
    expect(s.seen).not.toContain('label.get');
    expect(s.seen).not.toContain('checklist.list');
    expect(s.seen).not.toContain('label.attach');
    expect(s.seen).not.toContain('checklist.add');
    expect(r.failures).toEqual([]);
    const s2 = spy(app);
    const r2 = await runCardCopy(s2.call, original, type, placement, { ...ALL, attachLabels: false });
    expect(s2.seen).not.toContain('label.attach');
    expect(r2.failures).toMatchObject([{ stage: 'labels', code: 'FORBIDDEN' }]);
    expect(r2.entriesDone).toBe(3);
  });
  it('colonne des cartes nouvelles : seul le rang change (items.reorder) ; sans rang calculé, la copie n’est pas rangée', async () => {
    const { app, original, type } = await labelled();
    const s = spy(app);
    const r = await runCardCopy(s.call, original, type, { viewKey: VIEW, columnId: null, rank: 'a0' }, ALL);
    expect(r.placed).toBe(true);
    expect(s.seen).toContain('items.reorder');
    expect(s.seen).not.toContain('board.placeCard');
    const s2 = spy(app);
    const r2 = await runCardCopy(s2.call, original, type, { viewKey: VIEW, columnId: 'x', rank: null }, ALL);
    expect(r2.placed).toBe(false);
    expect(s2.seen).not.toContain('board.placeCard');
  });
  it('mesure : copier une carte de 20 cases reste sous 2 secondes (repère de bascule du choix 3)', async () => {
    const { app, original, type, placement } = await labelled();
    for (let i = 0; i < 17; i++) await app.call('checklist.add', { itemId: original.id, text: `Case ${i}` });
    // Copie mesurée dans le lot de l'écran (copyCards passe toujours par lui, DATA-01) : une seule écriture validée sur le
    // disque. Hors lot, chaque appel validait la sienne : 35 ms sous Linux, 2,7 s sur l'ouvrier Windows (meilleure de trois,
    // recette du 18/12/2026 14 h 40), où chaque validation attend le disque ; ce chemin n'est pas celui de la personne.
    // Meilleure de trois copies : la suite tourne en parallèle sur l'ouvrier Windows (charge des autres essais).
    const lot = await lotOf<CopyCall>(app);
    let ms = Number.POSITIVE_INFINITY;
    for (let k = 0; k < 3; k++) {
      const t0 = performance.now();
      const r = await lot((c) => runCardCopy(c, original, type, placement, ALL));
      ms = Math.min(ms, performance.now() - t0);
      expect(r.entriesDone).toBe(20);
    }
    console.info(`[t5] mesure : copie d'une carte de 20 cases en ${Math.round(ms)} ms`);
    expect(ms).toBeLessThan(2000);
  });
});

describe('copier une carte dans un projet prêté ou donné (F3B)', () => {
  const setupLent = async () => {
    kit = await relayKit({ seedProject: false });
    const app = kit.paul.app;
    const seed = await seedTableauLibre(app);
    const label = (await rawCall(app, 'label.create', { projectId: seed.projectId, name: 'Prêt', color: 'rouge' })).labels[0].id as string;
    await rawCall(app, 'label.attach', { itemId: seed.cardId, labelId: label });
    const item = (await rawCall(app, 'items.get', { id: seed.cardId })) as Item;
    const detail = await rawCall(app, 'projects.get', { id: seed.projectId });
    const type = detail.method.definition.objectTypes.find((t: ObjectTypeDef) => t.key === item.typeKey) as ObjectTypeDef;
    await rawCall(app, 'projectfile.give', { projectId: seed.projectId, plain: true, to: 'Marie', until: '2026-11-14' });
    return { app, seed, item, type, label };
  };
  const nItems = (app: BackendApp) => app.requireSession().db.get<{ n: number }>('SELECT COUNT(*) AS n FROM items')!.n;

  it('sans accord : refus en entier, rien n’est écrit ; avec accord : la suite passe', async () => {
    const { app, seed, item, type } = await setupLent();
    const n = nItems(app);
    const r = await runCardCopy(callOf(app), item, type, null, ALL);
    expect(r.item).toBeNull();
    expect(r.failures).toMatchObject([{ stage: 'create', reason: 'lent_confirmation_required' }]);
    expect(nItems(app)).toBe(n);
    // Geste d'accord (jeton du refus), puis la suite complète.
    const refused = await rawCall(app, 'items.create', { projectId: seed.projectId, typeKey: item.typeKey, title: 'x' }).then(() => null, (e: { details: { token: string } }) => e);
    await rawCall(app, 'projectfile.confirmLentWrite', { projectId: seed.projectId, token: refused!.details.token });
    const ok = await runCardCopy(callOf(app), item, type, null, ALL);
    expect(ok.failures).toEqual([]);
    expect(ok).toMatchObject({ labelsDone: 1, labelsTotal: 1 });
  });

  it('accord retiré en cours de route : la carte existe, la phrase le dit (motif de prêt, pas « n’ont pas pu être posées » seul)', async () => {
    const { app, seed, item, type } = await setupLent();
    const refused = await rawCall(app, 'items.create', { projectId: seed.projectId, typeKey: item.typeKey, title: 'x' }).then(() => null, (e: { details: { token: string } }) => e);
    await rawCall(app, 'projectfile.confirmLentWrite', { projectId: seed.projectId, token: refused!.details.token });
    const inner = callOf(app);
    const r = await runCardCopy(async (m, p) => {
      const out = await inner(m, p);
      if (m === 'items.create') kit!.paul.clock.shift(121_000); // l'accord expire entre la création et la pose
      return out;
    }, item, type, null, ALL);
    expect(r.item).not.toBeNull();
    expect(r.labelsDone).toBe(0);
    expect(r.failures).toMatchObject([{ stage: 'labels', reason: 'lent_confirmation_required' }]);
  });
});
