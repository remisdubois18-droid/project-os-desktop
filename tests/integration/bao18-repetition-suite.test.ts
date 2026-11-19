/**
 * BAO-18, étape A (UC-16, UC-36) — la suite de l'écran (`status-repeat-run.ts`) rejouée contre le vrai module. Preuves : l'action terminée garde son statut,
 * ses commentaires, ses cases et son historique (empreinte avant et après égale) ; l'action suivante est une action neuve au statut de départ, avec l'échéance
 * suivante, les étiquettes et les cases décochées ; l'avancement du projet (`portfolio.overview`) compte +1 élément et +1 terminé ; la série passe à
 * l'action neuve ; « Annuler » met l'action suivante à la corbeille seulement si elle n'a pas changé. Dates fixes.
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { Item } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { readButtonContext, type RunCall } from '../../src/renderer/features/projects/views/automation-run';
import { runStatusRepeat, undoStatusRepeat, type StatusRepeatRights } from '../../src/renderer/features/projects/status-repeat/status-repeat-run';
import { testEnv, type TestEnv } from '../helpers/backend';

const RULE = { unit: 'month', every: 1, anchorDay: 10 } as const;
const RIGHTS: StatusRepeatRights = { readLabels: true, readChecklist: true, attachLabels: true, addEntries: true, addLists: true, placeCard: true, reorder: true, create: true, press: true };
const READ = { labels: true, done: true, templates: false };
let env: TestEnv;
afterEach(() => env?.cleanup());
const callOf = (app: BackendApp): RunCall => (m, p) => (app.call as (m: string, p: unknown) => Promise<unknown>)(m, p);

async function setup() {
  env = testEnv();
  const app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
  const project = await app.call('projects.create', { name: 'Actions', methodKey: 'builtin.blank' });
  const projectId = project.id;
  const action = await app.call('items.create', { projectId, typeKey: 'action', title: 'Relevé mensuel', fields: { echeance: '2026-03-10' } });
  const label = (await app.call('label.create', { projectId, name: 'Mensuel', color: 'bleu' })).labels.find((l) => l.name === 'Mensuel')!;
  await app.call('label.attach', { itemId: action.id, labelId: label.id });
  const list = await app.call('checklist.add', { itemId: action.id, text: 'Relever les compteurs' });
  await app.call('checklist.toggle', { id: list.lists[0]!.entries[0]!.id, done: true });
  await app.call('comment.add', { itemId: action.id, text: 'Fait le 10.' });
  const series = (await app.call('automation.setDueRepeat', { projectId, itemId: action.id, rule: RULE })).dueRepeats[0]!.series;
  const def = (await app.call('projects.get', { id: projectId })).method.definition as MethodDefinition;
  return { app, projectId, action, series, def };
}

const progressOf = async (app: BackendApp, projectId: string) => {
  const row = (await app.call('portfolio.overview', { today: '2026-03-10' })).rows.find((r) => r.projectId === projectId)!;
  if (!row.progress.applicable) throw new Error('avancement non applicable');
  return { done: row.progress.value.done, counted: row.progress.value.counted };
};

/** Empreinte de l'action terminée : ligne, commentaires, cases, étiquettes, historique, archive. */
const footprint = async (app: BackendApp, projectId: string, id: string) => ({
  item: await app.call('items.get', { id }),
  comments: await app.call('comment.list', { itemId: id }),
  checklist: await app.call('checklist.list', { itemId: id }),
  labels: (await app.call('label.get', { projectId })).assignments.filter((a) => a.itemId === id),
  // L'historique de l'action garde tout ; le bilan de la répétition s'y ajoute sous le genre « board » (comme pour une carte), jamais un événement de l'action.
  history: (await app.call('history.list', { entityId: id })).filter((e) => e.entityKind === 'item'),
  archived: (await app.call('board.getArchive', { projectId, viewKey: 'kanban' })).cards.some((c) => c.itemId === id),
});

const toDone = async (app: BackendApp, id: string) => {
  const it = await app.call('items.get', { id });
  return app.call('items.transition', { id, rev: it.rev, to: 'fait' });
};

const advance = async (app: BackendApp, projectId: string, def: MethodDefinition, item: Item, series: string, station = 'poste-A') =>
  runStatusRepeat(callOf(app), { ctx: await readButtonContext(callOf(app), { projectId, viewKey: 'kanban', def, me: 'Moi', read: READ }), item: await app.call('items.get', { id: item.id }), series, rule: RULE, today: '2026-03-10', station, rights: RIGHTS });

describe('BAO-18 A : action suivante d’une action à statuts', () => {
  it('l’action terminée reste telle quelle ; l’action suivante est neuve, au statut de départ ; l’avancement compte +1 élément et +1 terminé', async () => {
    const { app, projectId, action, series, def } = await setup();
    expect(await progressOf(app, projectId)).toEqual({ done: 0, counted: 1 });
    await toDone(app, action.id);
    const before = await footprint(app, projectId, action.id);
    const r = await advance(app, projectId, def, action, series);
    expect(r).toMatchObject({ started: true, status: 'done', nextDue: '2026-04-10', failures: [] });
    expect(await footprint(app, projectId, action.id)).toEqual(before);
    expect(before.item.state).toBe('fait');
    expect(before.archived).toBe(false);
    const next = await app.call('items.get', { id: r.next!.id });
    expect(next).toMatchObject({ title: 'Relevé mensuel', state: 'a_faire', typeKey: 'action', deletedAt: null });
    expect(next.fields.echeance).toBe('2026-04-10');
    expect((await app.call('label.get', { projectId })).assignments.filter((a) => a.itemId === next.id)).toHaveLength(1);
    const entries = (await app.call('checklist.list', { itemId: next.id })).lists.flatMap((l) => l.entries);
    expect(entries.map((e) => [e.text, e.done])).toEqual([['Relever les compteurs', false]]);
    expect((await app.call('comment.list', { itemId: next.id })).count).toBe(0);
    expect(await progressOf(app, projectId)).toEqual({ done: 1, counted: 2 });
    const st = await app.call('automation.list', { projectId });
    expect(st.dueRepeats[0]!.cardId).toBe(next.id);
    expect(st.dueOccurrences).toMatchObject([{ series, cardId: action.id, nextCardId: next.id, dueOn: '2026-03-10', undone: false }]);
    // Aucun autre élément n'a changé de statut.
    expect((await app.call('items.list', { projectId })).map((i) => [i.id, i.state]).sort()).toEqual([[action.id, 'fait'], [next.id, 'a_faire']].sort());
  });

  it('une action qui n’est pas terminée : rien n’est écrit', async () => {
    const { app, projectId, action, series, def } = await setup();
    const count = (await app.call('items.list', { projectId })).length;
    const r = await advance(app, projectId, def, action, series);
    expect(r).toMatchObject({ started: false, refusal: 'L’action n’est pas à un statut terminé : l’échéance n’avance pas.' });
    expect((await app.call('items.list', { projectId })).length).toBe(count);
    expect((await app.call('automation.list', { projectId })).runs).toEqual([]);
  });

  it('deux gestes sur la même échéance : une seule action suivante', async () => {
    const { app, projectId, action, series, def } = await setup();
    await toDone(app, action.id);
    const one = await advance(app, projectId, def, action, series);
    const two = await advance(app, projectId, def, action, series);
    expect(one.started).toBe(true);
    expect(two).toMatchObject({ started: false, refusal: 'Cette action ne porte plus la répétition : rien n’a avancé.' });
    expect((await app.call('items.list', { projectId })).length).toBe(2);
  });

  it('« Annuler » : l’action suivante va à la corbeille, la série revient ; refusé si l’action suivante a changé', async () => {
    const { app, projectId, action, series, def } = await setup();
    await toDone(app, action.id);
    const r = await advance(app, projectId, def, action, series);
    const undo = async () => undoStatusRepeat(callOf(app), { projectId, run: r.run!, nextId: r.next!.id, nextRev: r.nextRev, state: await app.call('automation.list', { projectId }), rights: { trash: true, press: true } });
    // L'action suivante change : « Annuler » la laisse en place et ne touche pas la série.
    const n = await app.call('items.get', { id: r.next!.id });
    await app.call('items.update', { id: n.id, rev: n.rev, title: 'Relevé de mars' });
    expect(await undo()).toMatchObject({ ok: false, trashed: false, why: 'L’action suivante a été modifiée depuis sa création (titre, informations ou statut) : elle reste en place. Supprimez-la vous-même si vous n’en voulez pas.' });
    expect((await app.call('items.get', { id: n.id })).deletedAt).toBeNull();
    expect((await app.call('automation.list', { projectId })).dueRepeats[0]!.cardId).toBe(n.id);
    const fresh = await app.call('items.get', { id: n.id });
    // Avec la version actuelle (comme juste après la création, sans changement depuis) : l'action va à la corbeille.
    expect((await undoStatusRepeat(callOf(app), { projectId, run: r.run!, nextId: n.id, nextRev: fresh.rev, state: await app.call('automation.list', { projectId }), rights: { trash: true, press: true } })).ok).toBe(true);
    expect((await app.call('items.get', { id: n.id })).deletedAt).not.toBeNull();
    const st = await app.call('automation.list', { projectId });
    expect(st.dueRepeats[0]!.cardId).toBe(action.id);
    expect(st.runs[0]!.status).toBe('undone');
    expect((await app.call('items.get', { id: action.id })).state).toBe('fait');
  });

  it('« Annuler » sans le droit de mettre à la corbeille : rien n’est écrit', async () => {
    const { app, projectId, action, series, def } = await setup();
    await toDone(app, action.id);
    const r = await advance(app, projectId, def, action, series);
    const out = await undoStatusRepeat(callOf(app), { projectId, run: r.run!, nextId: r.next!.id, nextRev: r.nextRev, state: await app.call('automation.list', { projectId }), rights: { trash: false, press: true } });
    expect(out.ok).toBe(false);
    expect((await app.call('items.get', { id: r.next!.id })).deletedAt).toBeNull();
    expect((await app.call('automation.list', { projectId })).runs[0]!.status).toBe('done');
  });
});
