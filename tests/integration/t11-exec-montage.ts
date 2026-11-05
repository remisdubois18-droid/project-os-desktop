/**
 * Montage commun des essais d'exécution et d'annulation de T11a : un espace, un projet libre dont le type « action » a un responsable,
 * un tableau À faire / En cours / Fait, des cartes, et le calcul que fait l'écran (`readButtonContext`, `runButton`, `undoRun`).
 * Aucun jour courant : `TODAY` est fixe et passé en paramètre.
 */
import { join } from 'node:path';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { Item } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { newId } from '../../src/core/domain/ids';
import type { ButtonSpec } from '../../src/core/domain/automation-steps';
import { dueDaysFrom } from '../../src/renderer/features/projects/views/use-automations';
import { readButtonContext, runButton, type ButtonContext, type ButtonRunResult, type RunCall, type RunRights } from '../../src/renderer/features/projects/views/automation-run';
import { testEnv, type TestEnv } from '../helpers/backend';

export const VIEW = 'kanban';
export const TODAY = '2026-03-10';
export const ALL: RunRights = { place: true, setDone: true, labels: true, edit: true, archive: true, comment: true, create: true, press: true, restore: true, readLabels: true, readDone: true };
export const READ = { labels: true, done: true, templates: true };
export const callOf = (app: BackendApp): RunCall => (m, p) => (app.call as (m: string, p: unknown) => Promise<unknown>)(m, p);

export async function publishWithOwner(app: BackendApp, key: string): Promise<void> {
  const draft = await app.call('methods.createDraft', { from: { key: 'builtin.blank', version: '1.0.0' }, key, name: key });
  const def = structuredClone(draft.definition) as MethodDefinition;
  delete (def.objectTypes[0] as { workflow?: string }).workflow;
  def.workflows = [];
  const action = def.objectTypes.find((t) => t.key === 'action')!;
  action.fields.push({ key: 'responsable', label: 'Responsable', type: 'person' } as never);
  action.roles = { ...(action.roles ?? {}), assignee: 'responsable' };
  await app.call('methods.updateDraft', { key, version: draft.version, definition: def });
  await app.call('methods.publish', { key, version: draft.version });
}

export async function setup(cards = 7, clock?: () => Date): Promise<{ env: TestEnv; app: BackendApp; projectId: string; todo: string; doing: string; fait: string; items: Item[]; me: string }> {
  const env = testEnv();
  // `clock` : horloge du poste injectée (T11c) ; sans elle, l'horloge réelle (les essais n'en dépendent pas).
  const app = env.makeApp(clock ? { clock } : {});
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
  await publishWithOwner(app, 'essai.libre');
  const project = await app.call('projects.create', { name: 'Libre', methodKey: 'essai.libre' });
  const [todo, doing, fait] = (await app.call('board.createColumns', { projectId: project.id, viewKey: VIEW, columns: [{ label: 'À faire', rank: '00000001V' }, { label: 'En cours', rank: '00000002V' }, { label: 'Fait', rank: '00000003V' }] })).columns;
  await app.call('label.create', { projectId: project.id, name: 'Semaine close', color: 'bleu' });
  const items: Item[] = [];
  for (let i = 1; i <= cards; i++) items.push((await app.call('items.create', { projectId: project.id, typeKey: 'action', title: `Carte ${i}`, fields: {} }))!);
  return { env, app, projectId: project.id, todo: todo!.id, doing: doing!.id, fait: fait!.id, items, me: 'Moi' };
}

export const defOf = async (app: BackendApp, projectId: string): Promise<MethodDefinition> => (await app.call('projects.get', { id: projectId })).method.definition as MethodDefinition;

/** Jours de travail de départ (lundi à vendredi, fériés de métropole), comme le lit l'écran quand rien n'est réglé (CAL-f). */
export const DAYS = dueDaysFrom({ calendars: { team: null, people: [], project: null }, readsPeople: true, me: 'Moi' }, TODAY);

export async function context(app: BackendApp, projectId: string, me = 'Moi'): Promise<ButtonContext> {
  return readButtonContext(callOf(app), { projectId, viewKey: VIEW, def: await defOf(app, projectId), me, read: READ, dueDays: DAYS });
}

export async function saveButton(app: BackendApp, projectId: string, scope: 'card' | 'board', title: string, spec: ButtonSpec) {
  const st = await app.call('automation.saveButton', { projectId, viewKey: VIEW, scope, title, spec: spec as never });
  return st.buttons.find((b) => b.title === title)!;
}

export async function press(app: BackendApp, projectId: string, button: { id: string; scope: 'card' | 'board' }, spec: ButtonSpec, pressedId: string | null, rights: RunRights = ALL, call: RunCall = callOf(app)): Promise<ButtonRunResult> {
  const ctx = await readButtonContext(call, { projectId, viewKey: VIEW, def: await defOf(app, projectId), me: 'Moi', read: READ, dueDays: DAYS });
  return runButton(call, ctx, { buttonId: button.id, scope: button.scope, spec, pressedId, today: TODAY, station: 'poste-essai', pressId: newId(), rights });
}

/** Appels comptés d'un `call` : sert à prouver « aucun appel refusé » et « aucune exécution en silence ». */
export function spy(app: BackendApp, fail: (m: string, p: unknown, n: number) => boolean = () => false) {
  const calls: string[] = [];
  const counts = new Map<string, number>();
  const call: RunCall = async (m, p) => {
    calls.push(m);
    const n = (counts.get(m) ?? 0) + 1;
    counts.set(m, n);
    if (fail(m, p, n)) throw Object.assign(new Error('Échec simulé.'), { code: 'INTERNAL' });
    return callOf(app)(m, p);
  };
  return { call, calls, count: (m: string) => counts.get(m) ?? 0 };
}
