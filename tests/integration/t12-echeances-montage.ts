/**
 * Montage commun des essais des règles d'échéance (T12c) : le montage de T12a (un projet libre, À faire / En cours / Fait, deux étiquettes, horloge fixe) et le
 * tour que fait l'écran (`runDueTour`). Le jour passé au tour est **toujours explicite** (jamais « aujourd'hui », jamais le jour de la semaine).
 */
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { MethodDefinition } from '../../src/core/contracts/method';
import type { RuleSpec } from '../../src/core/domain/automation-rules';
import { runDueTour, type DueTourResult } from '../../src/renderer/features/projects/views/rules-due';
import type { RunCall } from '../../src/renderer/features/projects/views/rules-run';
import { addRule, setup as baseSetup, type RulesWorld } from './t12-montage';
import { callOf, defOf, VIEW } from './t11-exec-montage';

export { addRule, VIEW };
export const TODAY = '2026-03-10';
export type { RulesWorld };

export async function setup(cards = 4): Promise<RulesWorld> {
  return baseSetup(cards);
}

/** Pose l'échéance d'une carte (champ `echeance` du type « action »). */
export async function setDue(app: BackendApp, itemId: string, due: string | null): Promise<void> {
  const rev = (await app.call('items.get', { id: itemId })).rev;
  await app.call('items.update', { id: itemId, rev, fields: { echeance: due } });
}

export const dueRule = (when: RuleSpec['when'], then: RuleSpec['then'], only: RuleSpec['only'] = []): RuleSpec => ({ when, only, then });

export async function tour(
  w: { app: BackendApp; projectId: string },
  o: { today?: string; def?: MethodDefinition; call?: RunCall; ok?: (m: string) => boolean; writable?: boolean; lent?: boolean; solo?: boolean } = {},
): Promise<DueTourResult> {
  const call = o.call ?? callOf(w.app);
  return runDueTour({
    call,
    ok: o.ok ?? (() => true),
    solo: o.solo ?? true,
    isLent: async () => o.lent ?? false,
    projectId: w.projectId,
    viewKey: VIEW,
    def: o.def ?? (await defOf(w.app, w.projectId)),
    writable: o.writable ?? true,
    today: o.today ?? TODAY,
    station: 'poste-essai',
  });
}

export const firedOf = (app: BackendApp) => app.requireSession().db.all<{ rule: string; card: string; fire_key: string }>('SELECT rule, card, fire_key FROM rule_fired ORDER BY rowid');
