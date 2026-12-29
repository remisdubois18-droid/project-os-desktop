/**
 * Écritures de « Dérouler les tests » (D-950, D-951), par les méthodes existantes : ce qui a été saisi (`items.update`), le résultat choisi par la
 * personne (`items.transition`) et, si elle le demande, l'anomalie (`items.create`). L'écran les fait dans un seul lot : tout est écrit, ou rien.
 */
import type { FieldValues, Item } from '../../../core/contracts/entities';
import { ApiError } from '../../api/client';
import type { QualityCall } from './prepare';

export interface NewAnomaly {
  typeKey: string;
  title: string;
  fields: FieldValues;
}
export interface Written {
  /** L'exécution après l'écriture. */
  execution: Item;
  anomaly: Item | null;
  /** État d'avant, pour « Annuler ». */
  before: string | null;
}

/** `to: null` : le résultat ne change pas, seule l'anomalie est créée (échec déjà noté). */
export async function writeVerdict(call: QualityCall, a: { execution: Item; changed: FieldValues; to: string | null; comment: string; anomaly: NewAnomaly | null }): Promise<Written> {
  let item = a.execution;
  if (Object.keys(a.changed).length > 0) item = await call('items.update', { id: item.id, rev: item.rev, fields: a.changed });
  if (a.to !== null) item = await call('items.transition', { id: item.id, rev: item.rev, to: a.to, ...(a.comment.trim() ? { comment: a.comment.trim() } : {}) });
  const anomaly = a.anomaly ? await call('items.create', { projectId: item.projectId, typeKey: a.anomaly.typeKey, title: a.anomaly.title.trim(), fields: a.anomaly.fields }) : null;
  return { execution: item, anomaly, before: a.execution.state };
}

export const VERDICT_CHANGED = 'Le résultat a changé depuis : rien n’est annulé.';

/**
 * « Annuler » : le résultat d'avant revient (`items.undoTransition`), l'anomalie créée avec lui va à la corbeille. Une anomalie modifiée depuis est
 * gardée (`kept`). Le texte saisi reste dans l'exécution. Le résultat a changé depuis : refusé, rien n'est écrit.
 */
export async function undoVerdict(call: QualityCall, w: Written, noted: boolean): Promise<{ execution: Item; kept: Item | null }> {
  let execution = await call('items.get', { id: w.execution.id });
  if (noted) {
    if (execution.deletedAt || execution.state !== w.execution.state) throw new ApiError('CONFLICT', VERDICT_CHANGED);
    execution = await call('items.undoTransition', { id: execution.id, rev: execution.rev, ...(w.before === null ? {} : { to: w.before }) });
  }
  if (!w.anomaly) return { execution, kept: null };
  const now = await call('items.get', { id: w.anomaly.id });
  if (now.deletedAt) return { execution, kept: null };
  if (now.rev !== w.anomaly.rev) return { execution, kept: now };
  await call('items.delete', { id: now.id, rev: now.rev });
  return { execution, kept: null };
}

/** Refus dit avant d'écrire, montré comme ceux de la partie locale. */
export const refused = (reasons: string[]): ApiError => new ApiError('TRANSITION_BLOCKED', reasons[0]!, { reasons: reasons.slice(1) });
