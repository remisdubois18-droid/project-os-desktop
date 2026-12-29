/** Ajout d'une phrase lue (D-563), le même depuis « Ma journée » et depuis la petite fenêtre d'ajout (D-747). */
import type { ApiParams } from '../../../core/contracts/api';
import type { FieldValue, Item } from '../../../core/contracts/entities';
import type { MethodDefinition, ObjectTypeDef } from '../../../core/contracts/method';
import type { RepeatRule } from '../../../core/domain/automation-dates';
import { highPriority, quickType } from '../../../core/domain/day-plan';
import type { QuickAdd } from '../../../core/domain/quick-add';
import { dueKey } from '../../../core/domain/work-due';
import { callQuietly, toApiError } from '../../api/client';
import { writeMyDay } from '../projects/time/my-day-store';
import { publishCardCreated } from '../projects/views/rules-events';
import { NEEDS_PROJECT, needsProject, partOf } from './phrase';

export { NEEDS_PROJECT, needsProject, partOf };

/** Champs de l'élément créé d'une phrase ; `missed` : ce que son type ne sait pas noter. Sans personne écrite, il est à `me`. */
export function quickFields(def: MethodDefinition, type: ObjectTypeDef, read: { date: string | null; person: string | null; high: boolean }, me: string | undefined): { fields: Record<string, FieldValue>; missed: string[] } {
  const fields: Record<string, FieldValue> = {};
  const missed: string[] = [];
  const put = (key: string | undefined, value: FieldValue, what: string) => (key ? void (fields[key] = value) : void missed.push(what));
  if (read.date) put(dueKey(def, type.key), read.date, 'l’échéance');
  if (read.person) put(type.roles?.assignee, read.person, 'le responsable');
  else if (type.roles?.assignee && me) fields[type.roles.assignee] = me;
  if (read.high) {
    const high = highPriority(type);
    put(high?.key, high?.value ?? null, 'la priorité');
  }
  return { fields, missed };
}

/** Jour de la tâche : la première date de la répétition, sinon l'échéance écrite. */
export const dateOf = (read: QuickAdd): string | null => partOf(read, 'repeat')?.first ?? partOf(read, 'date')?.date ?? null;

/** Répétition d'un élément de projet (D-1107), par les automatismes de son tableau ; faux si son type ou les droits ne le permettent pas. */
async function setRepeat(def: MethodDefinition, item: Item, rule: RepeatRule): Promise<boolean> {
  if (!item.fields[dueKey(def, item.typeKey) ?? '']) return false;
  try {
    await callQuietly('automation.setDueRepeat', { projectId: item.projectId, itemId: item.id, rule });
    return true;
  } catch {
    return false;
  }
}

export interface AddPhraseContext {
  today: string;
  me: string | undefined;
  /** Méthode du projet nommé ; `null` : projet non lu. */
  methodOf: (projectId: string) => Promise<MethodDefinition | null>;
  create: (params: ApiParams<'items.create'>) => Promise<Item>;
}
export type AddedPhrase =
  | { ok: false; why: string }
  /** `item` : élément créé dans un projet ; `null` : tâche personnelle. `missed` : ce qui n'a pas pu être noté. */
  | { ok: true; item: { id: string; ref: string; projectId: string; projectName: string } | null; missed: string[] };

export async function addPhrase(read: QuickAdd, ctx: AddPhraseContext): Promise<AddedPhrase> {
  if (needsProject(read)) return { ok: false, why: NEEDS_PROJECT };
  const { today, me } = ctx;
  const repeat = partOf(read, 'repeat') ?? null;
  const date = dateOf(read);
  const minutes = partOf(read, 'minutes')?.minutes ?? null;
  const person = partOf(read, 'person')?.name ?? null;
  const high = !!partOf(read, 'priority');
  const target = partOf(read, 'project');
  // Pour aujourd'hui, ou sans date : la tâche entre dans le plan du jour. Pour plus tard, elle attend son jour.
  const day = date === null || date <= today ? today : null;
  if (!target) {
    await writeMyDay('myday.addTask', { title: read.title, dueOn: date, high, minutes, day, repeat: repeat?.rule ?? null });
    return { ok: true, item: null, missed: [] };
  }
  const def = await ctx.methodOf(target.id);
  const type = def ? quickType(def) : null;
  if (!def || !type) return { ok: false, why: `Une tâche de « ${target.name} » demande d’autres informations : créez-la dans le projet.` };
  const { fields, missed } = quickFields(def, type, { date, person, high }, me);
  const item = await ctx.create({ projectId: target.id, typeKey: type.key, title: read.title, fields });
  publishCardCreated(target.id, item.id);
  if (repeat && !(await setRepeat(def, item, repeat.rule))) missed.push('la répétition');
  const mine = person === null || person === me;
  // La tâche existe : un refus du plan ne doit pas la faire créer deux fois.
  try {
    if (minutes !== null) await writeMyDay('myday.setMinutes', { kind: 'item', id: item.id, minutes });
    if (day && mine) await writeMyDay('myday.plan', { day, targets: [{ kind: 'item', id: item.id }] });
  } catch (e) {
    missed.push(`votre plan du jour (${toApiError(e).message.replace(/\.$/, '')})`);
  }
  return { ok: true, item: { id: item.id, ref: item.ref, projectId: target.id, projectName: target.name }, missed };
}
