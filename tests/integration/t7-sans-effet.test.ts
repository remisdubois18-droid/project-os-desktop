/**
 * T7a, étape 6 (D-66, D-69) : cocher toutes les cases, ajouter, renommer, déplacer et retirer des listes ne change **aucun nombre du
 * projet** : ni l'étape d'une carte, ni la marque « Terminé », ni le cockpit, le tableau de bord, le portefeuille, la charge, la clôture, les
 * rappels du projet, ni le groupe « Cartes du tableau » des rappels. Relevé avant et après, égalité profonde, hors Journal. Une carte
 * archivée garde ses listes et les retrouve à la restauration. Horloge injectée (`TODAY`), aucun essai ne dépend du jour.
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { computeCockpit } from '../../src/core/domain/cockpit';
import { computeBoardCardReminders } from '../../src/core/reminders/board-cards';
import { computeReminders } from '../../src/core/reminders/compute';
import { runCaseConvert } from '../../src/renderer/features/projects/views/case-convert-run';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => env?.cleanup());
const TODAY = '2026-10-29';
const VIEW = 'kanban';

/** Supprime récursivement les clés qui portent le Journal (dernière activité) : seul le Journal a le droit de bouger. */
function withoutActivity(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(withoutActivity);
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).filter(([k]) => k !== 'lastActivity').map(([k, x]) => [k, withoutActivity(x)]));
  return v;
}

async function world() {
  env = testEnv();
  const app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
  const draft = await app.call('methods.createDraft', { from: { key: 'builtin.blank', version: '1.0.0' }, key: 'essai.libre', name: 'Essai libre' });
  const def = structuredClone(draft.definition) as MethodDefinition;
  delete (def.objectTypes[0] as { workflow?: string }).workflow;
  def.workflows = [];
  await app.call('methods.updateDraft', { key: 'essai.libre', version: draft.version, definition: def });
  await app.call('methods.publish', { key: 'essai.libre', version: draft.version });
  const libre = await app.call('projects.create', { name: 'Libre', methodKey: 'essai.libre' });
  const fixe = await app.call('projects.create', { name: 'À étapes', methodKey: 'builtin.simple' });
  const tab = await app.call('projects.create', { name: 'Tableau fourni', methodKey: 'builtin.board' });
  const late = (await app.call('items.create', { projectId: libre.id, typeKey: 'action', title: 'En retard', fields: { echeance: '2026-10-01' } }))!;
  const done = (await app.call('items.create', { projectId: libre.id, typeKey: 'action', title: 'Terminée', fields: { echeance: '2026-09-01' } }))!;
  const step = (await app.call('items.create', { projectId: fixe.id, typeKey: 'action', title: 'Étape en retard', fields: { echeance: '2026-10-02' } }))!;
  const card = (await app.call('items.create', { projectId: tab.id, typeKey: 'carte', title: 'Carte datée', fields: { echeance: '2026-10-01' } }))!;
  await app.call('board.setDone', { itemId: done.id, done: true });
  const cols = (await app.call('board.createColumns', { projectId: libre.id, viewKey: VIEW, columns: [{ label: 'À faire', rank: '00000001V' }] })).columns;
  for (const [i, c] of [late, done].entries()) await app.call('board.placeCard', { itemId: c.id, viewKey: VIEW, columnId: cols[0]!.id, rank: `a${i}` });
  return { app, libre, fixe, tab, late, done, step, card };
}

async function survey(app: BackendApp, ids: string[]) {
  const out: Record<string, unknown> = {};
  out.projects = withoutActivity(await app.call('projects.list', {}));
  out.overview = withoutActivity(await app.call('portfolio.overview', { today: TODAY }));
  out.dependencies = await app.call('portfolio.dependencies', { today: TODAY });
  out.sharedWorkload = await app.call('portfolio.workload', { period: 'week' });
  const reminderProjects = [];
  const boardProjects = [];
  for (const id of ids) {
    const detail = await app.call('projects.get', { id });
    const items = await app.call('items.list', { projectId: id, includeDeleted: true });
    const definition = detail.method.definition;
    out[`project:${id}`] = detail.project;
    out[`items:${id}`] = items;
    out[`cockpit:${id}`] = computeCockpit(definition, items, TODAY);
    out[`workload:${id}`] = await app.call('finance.workload', { projectId: id });
    out[`closure:${id}`] = await app.call('projects.closureOverview', { id });
    const doneIds = (await app.call('board.getDone', { projectId: id })).done.map((d) => d.itemId);
    out[`done:${id}`] = doneIds;
    out[`board:${id}`] = await app.call('board.get', { projectId: id, viewKey: VIEW }).catch(() => null);
    reminderProjects.push({ id, name: detail.project.name, definition, items });
    boardProjects.push({ id, name: detail.project.name, definition, items: await app.call('items.list', { projectId: id }), doneIds: new Set(doneIds) as ReadonlySet<string> });
  }
  out.reminders = computeReminders(reminderProjects, TODAY);
  out.boardReminders = computeBoardCardReminders(boardProjects, TODAY, 3);
  return JSON.stringify(out);
}

describe('T7a : les listes à cocher ne font jamais avancer le projet (D-66, D-69)', () => {
  it('cocher toutes les cases, ajouter, renommer, déplacer et retirer des listes : relevé identique hors Journal', async () => {
    const { app, libre, fixe, tab, late, done, step, card } = await world();
    const ids = [libre.id, fixe.id, tab.id];
    const was = await survey(app, ids);
    for (const item of [late, done, step, card]) {
      const type = item.typeKey;
      if (type === 'carte') continue; // le type « carte » du tableau fourni n'a pas de liste (pas le trait « action »)
      const a = (await app.call('checklist.addList', { itemId: item.id, title: 'Avant' })).lists[0]!;
      const b = (await app.call('checklist.addList', { itemId: item.id, title: 'Après' })).lists[1]!;
      await app.call('checklist.add', { itemId: item.id, text: 'Un', listId: a.id });
      const two = await app.call('checklist.add', { itemId: item.id, text: 'Deux', listId: b.id });
      for (const e of two.entries) await app.call('checklist.toggle', { id: e.id, done: true });
      expect((await app.call('checklist.list', { itemId: item.id })).done).toBe(2); // toutes cochées : la carte n'est pas terminée pour autant
      await app.call('checklist.renameList', { id: a.id, title: 'Avant la réunion' });
      await app.call('checklist.moveList', { id: b.id, direction: 'up' });
      await app.call('checklist.move', { id: two.entries[0]!.id, direction: 'down' });
      await app.call('checklist.removeList', { id: a.id });
      await app.call('checklist.add', { itemId: item.id, text: 'Ancienne forme' });
    }
    expect(await survey(app, ids)).toBe(was);
    // Une carte « Terminé » le reste, une carte non terminée ne le devient pas.
    expect((await app.call('board.getDone', { projectId: libre.id })).done.map((d) => d.itemId)).toEqual([done.id]);
  }, 120_000);

  it('carte archivée : ses listes restent, se retrouvent à la restauration ; carte supprimée : lecture seule', async () => {
    const { app, libre, late } = await world();
    const l = (await app.call('checklist.addList', { itemId: late.id, title: 'Gardée' })).lists[0]!;
    await app.call('checklist.add', { itemId: late.id, text: 'Case', listId: l.id });
    const before = await app.call('checklist.list', { itemId: late.id });
    await app.call('board.archiveCards', { projectId: libre.id, viewKey: VIEW, itemIds: [late.id] });
    expect(await app.call('checklist.list', { itemId: late.id })).toEqual(before);
    await app.call('board.restoreCards', { projectId: libre.id, viewKey: VIEW, cards: [{ itemId: late.id, columnId: null }] });
    expect(await app.call('checklist.list', { itemId: late.id })).toEqual(before);
    const current = await app.call('items.get', { id: late.id });
    await app.call('items.delete', { id: late.id, rev: current.rev });
    await expect(app.call('checklist.addList', { itemId: late.id, title: 'Après suppression' })).rejects.toMatchObject({ code: 'IMMUTABLE' });
    expect(await app.call('checklist.list', { itemId: late.id })).toEqual(before);
  });
});

describe('T7b : responsable, échéance et conversion ne changent aucun nombre hors le +1 carte dit', () => {
  it('responsable et échéance de case (même passée) : relevé identique hors Journal ; conversion : +1 carte, rien d’autre ne bouge ailleurs', async () => {
    const { app, libre, fixe, tab, late } = await world();
    const ids = [libre.id, fixe.id, tab.id];
    const entry = (await app.call('checklist.add', { itemId: late.id, text: 'Une case' })).entries[0]!;
    const was = await survey(app, ids);
    // Responsable et échéance, dans le passé comme dans l'avenir : aucun nombre du projet ne bouge (une case en retard n'est pas une carte en retard).
    await app.call('checklist.setDetails', { id: entry.id, assignee: 'Camille', dueOn: '2020-01-01' });
    await app.call('checklist.setDetails', { id: entry.id, assignee: 'Nina', dueOn: '2099-01-01' });
    expect(await survey(app, ids)).toBe(was);
    // Conversion : +1 carte (échéance à venir : aucun retard), tout le reste égal hors les clés qui comptent les cartes du projet.
    const type = ((await app.call('projects.get', { id: libre.id })).method.definition as MethodDefinition).objectTypes.find((t) => t.key === 'action')!;
    const r = await runCaseConvert((m, p) => (app.call as (m: string, p: unknown) => Promise<unknown>)(m, p), late, type, { id: entry.id, text: 'Une case', assignee: 'Nina', dueOn: '2099-01-01' }, null, { create: true, placeCard: true, reorder: true, markConverted: true });
    expect(r.failures).toEqual([]);
    const before = JSON.parse(was) as Record<string, unknown>;
    const after = JSON.parse(await survey(app, ids)) as Record<string, unknown>;
    const changed = Object.keys(after).filter((k) => JSON.stringify(after[k]) !== JSON.stringify(before[k]));
    const COUNTS = new Set([`items:${libre.id}`, `cockpit:${libre.id}`, 'overview', 'projects', `board:${libre.id}`]);
    expect(changed.filter((k) => !COUNTS.has(k))).toEqual([]);
    expect((after[`items:${libre.id}`] as unknown[]).length).toBe((before[`items:${libre.id}`] as unknown[]).length + 1);
    expect(after[`done:${libre.id}`]).toEqual(before[`done:${libre.id}`]);
    expect(after[`closure:${libre.id}`]).toEqual(before[`closure:${libre.id}`]);
    expect(after.reminders).toEqual(before.reminders);
    expect(after.boardReminders).toEqual(before.boardReminders);
  }, 120_000);
});

