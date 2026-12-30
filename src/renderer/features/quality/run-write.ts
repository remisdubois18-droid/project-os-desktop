/**
 * Écritures de « Dérouler les tests » (D-950, D-951), par les méthodes existantes : ce qui a été saisi (`items.update`), le résultat choisi par la
 * personne (`items.transition`), le cas de test qui porte lui-même ce résultat (D-1232) et, si elle le demande, l'anomalie (`items.create`). L'écran
 * les fait dans un seul lot : tout est écrit, ou rien.
 */
import type { FieldValues, Item } from '../../../core/contracts/entities';
import type { CaseFollow } from '../../../core/quality/case-follow';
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
  /** Cas de test qui a suivi le résultat, avant et après ; `steps` : passages faits ; `wrote` : champs repris de l'exécution. */
  followed?: { before: Item; after: Item; steps: number; wrote: string[] };
  /** Cas de test qui n'a pas pu suivre, et pourquoi. */
  notFollowed?: { kept: Item; why: string };
}

/** Le cas de test du test joué, et ce qu'il devient une fois le résultat noté. */
export interface CaseToFollow {
  id: string;
  decide: (execution: Item, test: Item) => CaseFollow | null;
}

/** Ce que la fiche du cas de test a d'invalide ; toute autre panne arrête le geste entier. */
function sheetDefect(e: unknown): string {
  if (e instanceof ApiError && e.code === 'VALIDATION') return e.issues[0]?.message ?? e.message;
  throw e;
}

async function followCase(call: QualityCall, a: CaseToFollow, execution: Item): Promise<Pick<Written, 'followed' | 'notFollowed'>> {
  const before = await call('items.get', { id: a.id });
  const next = a.decide(execution, before);
  if (!next) return {};
  if ('kept' in next) return { notFollowed: next };
  const { fields, path } = next.move;
  let after = before;
  if (Object.keys(fields).length > 0) {
    // Sa fiche peut avoir un défaut sans rapport (exigence à la corbeille, champ demandé depuis) : le résultat du test se note quand même.
    try {
      after = await call('items.update', { id: after.id, rev: after.rev, fields });
    } catch (e) {
      return { notFollowed: { kept: before, why: sheetDefect(e) } };
    }
  }
  for (const to of path) after = await call('items.transition', { id: after.id, rev: after.rev, to });
  return { followed: { before, after, steps: path.length, wrote: Object.keys(fields) } };
}

/** `to: null` : le résultat ne change pas, seule l'anomalie est créée (échec déjà noté). */
export async function writeVerdict(call: QualityCall, a: { execution: Item; changed: FieldValues; to: string | null; comment: string; anomaly: NewAnomaly | null; test?: CaseToFollow | undefined }): Promise<Written> {
  let item = a.execution;
  if (Object.keys(a.changed).length > 0) item = await call('items.update', { id: item.id, rev: item.rev, fields: a.changed });
  if (a.to !== null) item = await call('items.transition', { id: item.id, rev: item.rev, to: a.to, ...(a.comment.trim() ? { comment: a.comment.trim() } : {}) });
  const test = a.to !== null && a.test ? await followCase(call, a.test, item) : {};
  const anomaly = a.anomaly ? await call('items.create', { projectId: item.projectId, typeKey: a.anomaly.typeKey, title: a.anomaly.title.trim(), fields: a.anomaly.fields }) : null;
  return { execution: item, anomaly, before: a.execution.state, ...test };
}

/** Le cas de test après « Annuler » ; `kept` : modifié depuis, il n'a pas bougé ; `left` : son texte repris est resté, et pourquoi. */
export interface UndoneCase {
  item: Item;
  kept: boolean;
  left?: string;
}

export const VERDICT_CHANGED = 'Le résultat a changé depuis : rien n’est annulé.';

/**
 * « Annuler » : le résultat d'avant revient (`items.undoTransition`), aussi dans le cas de test qui l'avait suivi ; l'anomalie créée avec lui va à la
 * corbeille. Une anomalie ou un cas de test modifiés depuis sont gardés (`kept`, `test.kept`). Le texte saisi reste dans l'exécution. Le résultat a
 * changé depuis : refusé, rien n'est écrit. `wayBack` : chemin du cas de test vers son statut d'avant, quand il a fait deux passages.
 */
export async function undoVerdict(call: QualityCall, w: Written, noted: boolean, wayBack: (test: Item, before: string) => string[] | null = () => null): Promise<{ execution: Item; kept: Item | null; test?: UndoneCase }> {
  const { execution, kept } = await undoResult(call, w, noted);
  return { execution, kept, ...(w.followed ? { test: await undoCase(call, w.followed, wayBack) } : {}) };
}

async function undoCase(call: QualityCall, { before, after, steps, wrote }: NonNullable<Written['followed']>, wayBack: (test: Item, before: string) => string[] | null): Promise<UndoneCase> {
  let item = await call('items.get', { id: after.id });
  const path = steps > 1 && before.state !== null ? wayBack(item, before.state) : [];
  if (item.deletedAt || item.rev !== after.rev || path === null) return { item, kept: true };
  if (steps === 1) item = await call('items.undoTransition', { id: item.id, rev: item.rev, ...(before.state === null ? {} : { to: before.state }) });
  for (const to of path) item = await call('items.transition', { id: item.id, rev: item.rev, to });
  if (wrote.length === 0) return { item, kept: false };
  try {
    return { item: await call('items.update', { id: item.id, rev: item.rev, fields: Object.fromEntries(wrote.map((k) => [k, before.fields[k] ?? null])) }), kept: false };
  } catch (e) {
    return { item, kept: false, left: sheetDefect(e) };
  }
}

async function undoResult(call: QualityCall, w: Written, noted: boolean): Promise<{ execution: Item; kept: Item | null }> {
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
