/**
 * Ce qui suit un élément qui change d'identité, sans être dans sa fiche (D-1230 ; UC-16, UC-22), sans React : le partage du travail entre les
 * personnes, et ce que la personne y a posé pour elle-même. Déplacer, fusionner et répéter passent par ici.
 */
import type { MyDay } from '../../../../core/contracts/api/myday';
import type { PersonalReminder } from '../../../../core/contracts/api/reminders';
import type { AssignmentPart, ProjectResources } from '../../../../core/contracts/api/resources';
import type { Item, ProjectDetail } from '../../../../core/contracts/entities';
import type { MethodDefinition } from '../../../../core/contracts/method';
import { hasTeamRight } from '../../../../core/domain/project-writable';
import { resolveFinanceConfig } from '../../../../core/finance/config';
import { marksOf, type PersonalMarks } from '../../../../core/transfer/personal-marks';
import { sharesToWrite } from '../../../../core/transfer/project-transfer';
import type { CopyCall } from '../views/card-copy-run';

/** Types dont le travail se partage entre des personnes. */
export const sharedTypes = (def: MethodDefinition): Set<string> => new Set(resolveFinanceConfig(def).config?.workload?.types.map((t) => t.typeKey) ?? []);

/** Partage de chaque élément du projet ; vide quand la méthode ne suit pas la charge. */
export async function readShares(call: CopyCall, projectId: string, def: MethodDefinition): Promise<Map<string, AssignmentPart[]>> {
  if (sharedTypes(def).size === 0) return new Map();
  const { items } = (await call('resources.project', { projectId, cancelled: true })) as ProjectResources;
  return new Map(items.filter((i) => i.parts.length > 0).map((i) => [i.itemId, i.parts]));
}

export const SHARE_NOT_CARRIED = 'le partage du travail entre les personnes n’est pas repris : dans ce projet partagé, vous ne pouvez pas le changer';

/** Répétition : l'élément suivant se partage comme celui qui est terminé. Rend pourquoi il ne l'est pas, sinon `null`. */
export async function repeatShare(call: CopyCall, def: MethodDefinition, from: Item, to: Item): Promise<string | null> {
  if (!sharedTypes(def).has(from.typeKey)) return null;
  const parts = sharesToWrite((await readShares(call, from.projectId, def)).get(from.id) ?? []);
  if (parts.length === 0) return null;
  // Jugé avant d'écrire : dans un lot, un droit qui manque annulerait toute la répétition.
  if (!hasTeamRight(((await call('projects.get', { id: from.projectId })) as ProjectDetail).project, 'temps')) return SHARE_NOT_CARRIED;
  await call('resources.assign', { projectId: from.projectId, itemId: to.id, parts });
  return null;
}

/** Répétition et son annulation : « Suivre » passe d'un élément à l'autre, sans s'accumuler sur les anciens. Un refus n'arrête rien. */
export async function passFollow(call: CopyCall, fromId: string, toId: string): Promise<void> {
  try {
    // Lu ici et non dans « Ma journée », qui ne montre pas un élément à la corbeille : l'action suivante peut y être déjà.
    const { was } = (await call('myday.follow', { itemId: fromId, on: false })) as { was: boolean };
    if (was) await call('myday.follow', { itemId: toId, on: true });
  } catch {
    // Un repère personnel ne fait jamais échouer le geste.
  }
}

export async function readMarks(call: CopyCall): Promise<(itemId: string) => PersonalMarks> {
  const day = (await call('myday.get', undefined)) as MyDay;
  const reminders = (await call('reminder.list', {})) as PersonalReminder[];
  return (itemId) => marksOf(day, reminders, itemId);
}

export const MARKS_LEFT = 'Un repère personnel n’a pas suivi (suivi, plan du jour ou rappel) : posez-le de nouveau.';

/** Écriture d'un repère, et ce qui la défait. */
export interface MarkStep {
  method: string;
  params: Record<string, unknown>;
}

/**
 * Pose sur `toId` les repères de `fromId`, une fois celui-ci à la corbeille : il ne compte plus dans les fiches suivies. Un refus (trop de rappels ou de
 * fiches suivies) n'arrête pas le geste. `left` : repères qui n'ont pas suivi ; `undo` : ce qui les retire, dans l'ordre à rejouer.
 */
export async function giveMarks(call: CopyCall, marks: PersonalMarks, fromId: string, toId: string): Promise<{ left: number; undo: MarkStep[] }> {
  const undo: MarkStep[] = [];
  let left = 0;
  const give = async (write: () => Promise<void>): Promise<void> => {
    try {
      await write();
    } catch (e) {
      if (!['VALIDATION', 'NOT_FOUND', 'CONFLICT'].includes((e as { code?: string }).code ?? '')) throw e;
      left += 1;
    }
  };
  const target = { kind: 'item', id: toId };
  if (marks.followed)
    await give(async () => {
      await call('myday.follow', { itemId: toId, on: true });
      undo.unshift({ method: 'myday.follow', params: { itemId: toId, on: false } });
    });
  const { planned } = marks;
  if (planned)
    await give(async () => {
      await call('myday.plan', { day: planned.day, targets: [target] });
      undo.unshift({ method: 'myday.unplan', params: target });
      if (planned.start !== null) await call('myday.setTime', { ...target, day: planned.day, start: planned.start });
      if (planned.minutes !== null) {
        const { was } = (await call('myday.setMinutes', { ...target, minutes: planned.minutes })) as { was: number | null };
        undo.unshift({ method: 'myday.setMinutes', params: { ...target, minutes: was } });
      }
      await call('myday.order', { targets: planned.line.map((t) => (t.id === fromId ? target : t)) });
    });
  for (const r of marks.reminders)
    await give(async () => {
      const { notified, ...reminder } = r;
      const made = (await call('reminder.restore', { itemId: toId, ...reminder, notified: false })) as PersonalReminder;
      // Déjà signalé, il ne l'est de nouveau que si l'échéance d'ici est encore à venir : la partie locale ne marque que ce qui est passé.
      if (notified) await call('reminder.markNotified', { ids: [made.id] });
      undo.unshift({ method: 'reminder.remove', params: { id: made.id, itemId: toId } });
    });
  return { left, undo };
}

/** Rejoue une annulation ; un rappel déjà fait ou retiré depuis n'est plus là, et c'est tout. */
export async function takeMark(call: CopyCall, step: MarkStep): Promise<void> {
  if (step.method !== 'reminder.remove') return void (await call(step.method, step.params));
  const found = ((await call('reminder.list', { itemId: step.params.itemId })) as PersonalReminder[]).find((r) => r.id === step.params.id);
  if (found) await call('reminder.remove', { id: found.id, rev: found.rev });
}
export const isMarkStep = (method: string): boolean => method.startsWith('myday.') || method.startsWith('reminder.');
