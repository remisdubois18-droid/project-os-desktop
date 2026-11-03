/**
 * Montage commun des essais de T12a/T12b (règles automatiques) : un espace, un projet libre (type « action »), un tableau À faire / En cours / Fait,
 * deux étiquettes, des cartes, une horloge fixe et réglable, et le calcul que fait l'écran (`readButtonContext`, `runRulesForEvent`).
 * Aucun jour courant, aucun jour de la semaine : l'horloge est injectée.
 */
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { RulesState } from '../../src/core/contracts/api/rules';
import type { RuleSpec } from '../../src/core/domain/automation-rules';
import { readButtonContext } from '../../src/renderer/features/projects/views/automation-run';
import { runRulesForEvent, type RuleEventInput, type RuleRights, type RulesRunResult, type RunCall } from '../../src/renderer/features/projects/views/rules-run';
import { callOf, defOf, READ, setup as baseSetup, spy, VIEW } from './t11-exec-montage';

export { callOf, spy, VIEW };
export const T0 = Date.parse('2026-03-10T12:00:00.000Z');
export const ALL_RULE_RIGHTS: RuleRights = { place: true, setDone: true, labels: true, archive: true, comment: true, trace: true };

export interface Clock {
  t: number;
}

export async function setup(cards = 3) {
  const clock: Clock = { t: T0 };
  const w = await baseSetup(cards, () => new Date(clock.t));
  const labels = (await w.app.call('label.get', { projectId: w.projectId })).labels;
  const urgent = (await w.app.call('label.create', { projectId: w.projectId, name: 'Urgent', color: 'rouge' })).labels.find((l) => l.name === 'Urgent')!;
  return { ...w, clock, semaine: labels.find((l) => l.name === 'Semaine close')!.id, urgent: urgent.id };
}
export type RulesWorld = Awaited<ReturnType<typeof setup>>;

export async function addRule(app: BackendApp, projectId: string, name: string, spec: RuleSpec, enabled = true): Promise<string> {
  const st = await app.call('rule.create', { projectId, viewKey: VIEW, name, spec: spec as never, enabled });
  return [...st.rules].sort((a, b) => b.position - a.position)[0]!.id; // la règle qui vient d'être créée : le plus grand rang
}

export async function fire(
  w: { app: BackendApp; projectId: string },
  event: RuleEventInput,
  o: { rights?: Partial<RuleRights>; call?: RunCall; state?: Partial<RulesState>; mutate?: (ctx: Awaited<ReturnType<typeof readButtonContext>>) => void } = {},
): Promise<RulesRunResult> {
  const call = o.call ?? callOf(w.app);
  const ctx = await readButtonContext(call, { projectId: w.projectId, viewKey: VIEW, def: await defOf(w.app, w.projectId), me: 'Moi', read: READ });
  o.mutate?.(ctx);
  const state = { ...(await w.app.call('rule.list', { projectId: w.projectId })), ...(o.state ?? {}) };
  return runRulesForEvent(call, ctx, { state, event, rights: { ...ALL_RULE_RIGHTS, ...(o.rights ?? {}) }, station: 'poste-essai' });
}

export const runsOf = (app: BackendApp) => app.requireSession().db.all<{ id: string; rule: string; card: string; status: string; reason: string }>('SELECT id, rule, card, status, reason FROM rule_runs ORDER BY started_at, rowid');
export const eventsOf = (app: BackendApp, like = 'rules.%') => app.requireSession().db.all<{ action: string; entity_id: string; data: string }>(`SELECT action, entity_id, data FROM events WHERE action LIKE ? ORDER BY seq`, like);
export const columnOfCard = async (w: { app: BackendApp; projectId: string }, itemId: string) => (await w.app.call('board.get', { projectId: w.projectId, viewKey: VIEW })).placements.find((p) => p.itemId === itemId)?.columnId ?? null;
export const doneIds = async (w: { app: BackendApp; projectId: string }) => (await w.app.call('board.getDone', { projectId: w.projectId })).done.map((d) => d.itemId);
