/**
 * CAL-h, F3 de CAL-f (D-136 Q4 (a), D-164, D-175) — contre le vrai module : la phrase « tombe un jour non travaillé » dit les jours de la personne responsable de la
 * **carte créée** (valeur par défaut du champ comprise : `card-copy.ts:44` omet un champ nul, `fields.ts:95,101-108` pose la valeur par défaut), sinon de l'équipe.
 * Horloge figée (today passé), dates écrites en dur, calendrier posé par `workcal.setTeam` / `workcal.setPerson`.
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { calendarsOf } from '../../src/core/domain/workcal-resolve';
import { runDueRepeat, type DueRights } from '../../src/renderer/features/projects/views/automation-due';
import { dueDaysFrom, readButtonContext } from '../../src/renderer/features/projects/views/automation-run';
import { dueOffNote } from '../../src/renderer/features/projects/views/automation-due-messages';
import { callOf, READ, VIEW } from './t11-exec-montage';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv | undefined;
afterEach(() => {
  env?.cleanup();
  env = undefined;
});
const RIGHTS: DueRights = { readLabels: true, readChecklist: true, attachLabels: true, addEntries: true, addLists: true, placeCard: true, reorder: true, create: true, archive: true, press: true };
const span = (from: string, to: string = from) => ({ from, to, part: 'day' as const });

async function publish(app: BackendApp, key: string, defaultAssignee: string | null): Promise<void> {
  const draft = await app.call('methods.createDraft', { from: { key: 'builtin.blank', version: '1.0.0' }, key, name: key });
  const def = structuredClone(draft.definition) as MethodDefinition;
  delete (def.objectTypes[0] as { workflow?: string }).workflow;
  def.workflows = [];
  const action = def.objectTypes.find((t) => t.key === 'action')!;
  action.fields.push({ key: 'responsable', label: 'Responsable', type: 'person', ...(defaultAssignee ? { defaultValue: defaultAssignee } : {}) } as never);
  action.roles = { ...(action.roles ?? {}), assignee: 'responsable' };
  await app.call('methods.updateDraft', { key, version: draft.version, definition: def });
  await app.call('methods.publish', { key, version: draft.version });
}

/** Une carte due le lundi 2026-08-10, qui se répète chaque semaine : la suivante tombe le lundi 17. Le responsable de l'ancienne carte est vidé. */
async function world(defaultAssignee: string | null) {
  env = testEnv();
  const app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
  await publish(app, 'essai.defaut', defaultAssignee);
  const project = await app.call('projects.create', { name: 'Libre', methodKey: 'essai.defaut' });
  const [doing] = (await app.call('board.createColumns', { projectId: project.id, viewKey: VIEW, columns: [{ label: 'En cours', rank: '00000001V' }] })).columns;
  const card = await app.call('items.create', { projectId: project.id, typeKey: 'action', title: 'Point hebdo', fields: { echeance: '2026-08-10' } });
  await app.call('board.placeCard', { itemId: card.id, viewKey: VIEW, columnId: doing!.id });
  const st = await app.call('automation.setDueRepeat', { projectId: project.id, itemId: card.id, rule: { unit: 'week', every: 1, anchorDay: 1 } });
  return { app, projectId: project.id, card, series: st.dueRepeats[0]!.series };
}
type World = Awaited<ReturnType<typeof world>>;

/** Ce que fait l'écran : les jours lus du vrai module AVANT l'avance, puis l'avance, puis la phrase. */
async function advance(w: World, today: string) {
  const state = await w.app.call('workcal.get');
  const dueDays = dueDaysFrom({ calendars: calendarsOf(state), readsPeople: true, me: 'Moi' }, today);
  const def = (await w.app.call('projects.get', { id: w.projectId })).method.definition as MethodDefinition;
  const ctx = await readButtonContext(callOf(w.app), { projectId: w.projectId, viewKey: VIEW, def, me: 'Moi', read: READ, dueDays });
  await w.app.call('board.setDone', { itemId: w.card.id, done: true });
  const repeat = (await w.app.call('automation.list', { projectId: w.projectId })).dueRepeats[0]!;
  const item = await w.app.call('items.get', { id: w.card.id });
  const out = await runDueRepeat(callOf(w.app), { ctx, item, series: w.series, rule: { unit: repeat.unit, every: repeat.every, anchorDay: repeat.anchorDay }, today, station: 'poste-essai', rights: RIGHTS });
  return { out, note: dueOffNote(ctx, out.next, out.nextDue) };
}

describe('CAL-h, F3 — contre le vrai module', () => {
  it('type dont le responsable vaut Claire par défaut : la carte créée a Claire ; Claire absente le lundi 17 → « jours de Claire »', async () => {
    const w = await world('Claire');
    await w.app.call('workcal.setTeam', { rhythm: null, closed: [], worked: [], alsaceMoselle: false, holidaysOff: [] });
    await w.app.call('workcal.setPerson', { account: null, name: 'Claire', rhythms: [], off: [span('2026-08-17')], worked: [] });
    const { out, note } = await advance(w, '2026-08-10');
    expect(out.status).toBe('done');
    expect(out.nextDue).toBe('2026-08-17');
    expect(out.next!.fields.responsable).toBe('Claire');
    expect(note).toBe('Cette date tombe un jour non travaillé (jours de Claire) : elle n’est pas déplacée.');
    // La date n'est jamais déplacée.
    expect((await w.app.call('items.get', { id: out.next!.id })).fields.echeance).toBe('2026-08-17');
  });
  it('sans valeur par défaut : la carte créée n’a pas de responsable → « jours de l’équipe » (équipe fermée le lundi 17)', async () => {
    const w = await world(null);
    await w.app.call('workcal.setTeam', { rhythm: null, closed: [span('2026-08-17')], worked: [], alsaceMoselle: false, holidaysOff: [] });
    await w.app.call('workcal.setPerson', { account: null, name: 'Claire', rhythms: [], off: [span('2026-08-18')], worked: [] });
    const { out, note } = await advance(w, '2026-08-10');
    expect(out.next!.fields.responsable ?? null).toBeNull();
    expect(note).toBe('Cette date tombe un jour non travaillé (jours de l’équipe) : elle n’est pas déplacée.');
  });
  it('la date suivante tombe un jour travaillé : rien n’est ajouté', async () => {
    const w = await world('Claire');
    await w.app.call('workcal.setPerson', { account: null, name: 'Claire', rhythms: [], off: [span('2026-08-18')], worked: [] });
    const { out, note } = await advance(w, '2026-08-10');
    expect(out.nextDue).toBe('2026-08-17');
    expect(note).toBe('');
  });
});
