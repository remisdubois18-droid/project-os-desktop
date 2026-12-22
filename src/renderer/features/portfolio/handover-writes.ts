/**
 * Relève d'une personne : écritures, « Annuler » et copie du message (mandat D-288, tranche l4-5 ; S12-b, S12-c). Sans React, `call` et `decide`
 * injectés, ne lève jamais : chaque refus revient en phrase.
 *
 * Avant toute écriture, pour **chaque projet** touché : `projects.get` (un projet qui ne se lit plus n'est pas nommé), projet modifiable
 * (`projectWritable`), puis droit `items.update` lu sans trace (`decide`, comme l4-3) : seul « yes » vaut oui (« partial » vaut non). Un seul refus
 * et rien n'est écrit, dans aucun projet.
 *
 * Écriture, élément par élément, **sans arrêt au premier refus** : `writeShift` (gantt-write : `items.update {id, rev, fields}` avec la révision
 * lue) pour chaque action, le seul champ « responsable » réécrit (`handoverFields`). Chaque refus est gardé avec sa raison (`refusalWhy`, d'après
 * l'élément relu : révision dépassée, élément supprimé, droit, projet devenu non modifiable).
 *
 * « Annuler » : un seul, pour toute la relève, par `undoScenario` (scenario-writes), qui passe par `undoChange` (gantt-write) : chaque élément relu n'est remis que s'il porte encore la valeur
 * écrite ; un élément changé depuis est gardé, et c'est dit. Aucune autre copie de cette garde.
 *
 * Copie : `communications.copy` avec l'identifiant du projet du message (une lecture au sens des droits) ; rien n'est envoyé (Q7).
 */
import { codedRef } from '../../../core/domain/qualified-ref';
import type { HandoverMessage } from '../../../core/communications/handover-message';
import type { ProjectDetail } from '../../../core/contracts/entities';
import { projectWritable } from '../../../core/domain/project-writable';
import { handoverBefore, handoverFields, refusalWhy, resultText, type HandoverCandidate } from '../../../core/resources/handover';
import { atomicWhy, notSavedSentence, type Atomic } from '../../api/atomic';
import { writeShift, type DatesUndo, type GanttCall } from '../projects/gantt/gantt-write';
import { projectRefused, undoScenario, undoText, WHY_ITEMS, WHY_NOT_WRITABLE, type ScenarioCall, type ScenarioDecide, type ScenarioUndoReport } from './scenario-writes';

/** Sous-ensemble de `call` employé ici (essais : un faux). */
export type HandoverCall = GanttCall & {
  (method: 'projects.get', params: { id: string }): Promise<ProjectDetail>;
  (method: 'communications.copy', params: { projectId: string; text: string }): Promise<{ copied: true; withHtml: boolean }>;
};
/** Droit d'une écriture : « yes », « partial » ou « no » (voir `ScenarioDecide`). */
export type HandoverDecide = ScenarioDecide;

export const NOTHING_CHECKED = 'Cochez au moins une action à réaffecter.';
export const NO_REPLACEMENT = 'Indiquez la personne qui reprend.';
export const SAME_PERSON = 'La personne qui reprend est la personne indisponible : rien n’est écrit.';
export const PROJECT_UNREAD = 'Rien n’est écrit : un projet de la relève ne se lit plus. Rouvrez la relève.';

/** Un seul « Annuler » pour toute la relève : écritures dans l'ordre, libellés des éléments. */
export interface HandoverUndo {
  steps: DatesUndo[];
  labels: Record<string, string>;
}

export type HandoverOutcome =
  | { ok: true; text: string; written: HandoverCandidate[]; refused: { candidate: HandoverCandidate; why: string }[]; undo: HandoverUndo | null }
  /** Refus avant toute écriture. */
  | { ok: false; text: string };

const label = (c: Pick<HandoverCandidate, 'ref' | 'projectName' | 'projectCode'>): string => `${codedRef(c, c.ref)} (${c.projectName})`;
const why = (e: unknown): string => (typeof (e as { message?: unknown })?.message === 'string' ? (e as { message: string }).message : 'échec inattendu.');

/** Raison d'un refus d'écriture, d'après l'élément et son projet relus. Ne lève jamais. */
async function refusalOf(call: HandoverCall, c: HandoverCandidate, message: string): Promise<string> {
  let deleted = false;
  let stale = false;
  let closed = false;
  try {
    const fresh = await call('items.get', { id: c.itemId });
    deleted = !!fresh.deletedAt;
    stale = fresh.rev !== c.rev;
  } catch {
    // Élément qui ne se relit plus : la raison du noyau est dite telle quelle.
  }
  if (!deleted && !stale) {
    try {
      closed = !projectWritable((await call('projects.get', { id: c.projectId })).project);
    } catch {
      // Idem.
    }
  }
  return refusalWhy({ deleted, stale, closed, message });
}

/**
 * Réaffecte les actions cochées de `from` à `to`, après les contrôles de chaque projet. Ne lève jamais. `atomic` (l'écran : `withBatch`,
 * DATA-01, D-351) : contrôles et droits lus avant le lot, écritures dans un seul lot ; un refus d'élément reste dit et n'arrête pas les autres,
 * mais une coupure ou une validation impossible n'écrit rien.
 */
export async function reassignActions(
  call: HandoverCall,
  decide: HandoverDecide,
  a: { from: string; to: string; candidates: readonly HandoverCandidate[] },
  atomic?: Atomic<HandoverCall>,
): Promise<HandoverOutcome> {
  const to = a.to.trim();
  if (a.candidates.length === 0) return { ok: false, text: NOTHING_CHECKED };
  if (to === '') return { ok: false, text: NO_REPLACEMENT };
  if (to === a.from) return { ok: false, text: SAME_PERSON };
  // 1. Chaque projet : lisible, modifiable, droit entier d'écrire les éléments. Un refus : rien n'est écrit.
  const projects = [...new Map(a.candidates.map((c) => [c.projectId, c.projectName])).entries()];
  for (const [projectId, name] of projects) {
    let detail: ProjectDetail;
    try {
      detail = await call('projects.get', { id: projectId });
    } catch {
      return { ok: false, text: PROJECT_UNREAD };
    }
    if (!projectWritable(detail.project)) return { ok: false, text: projectRefused(name, WHY_NOT_WRITABLE) };
    let permission: string;
    try {
      permission = (await decide('items.update', projectId)).permission;
    } catch {
      permission = 'no';
    }
    if (permission !== 'yes') return { ok: false, text: projectRefused(name, WHY_ITEMS) };
  }
  // 2. Écritures, élément par élément ; un refus n'arrête pas les suivantes.
  const undo: HandoverUndo = { steps: [], labels: Object.fromEntries(a.candidates.map((c) => [c.itemId, label(c)])) };
  const written: HandoverCandidate[] = [];
  const refused: { candidate: HandoverCandidate; why: string }[] = [];
  const write = async (c0: HandoverCall): Promise<true> => {
    for (const c of a.candidates) {
      const r = await writeShift(c0, [{ item: { id: c.itemId, rev: c.rev }, fields: handoverFields(c, to), before: handoverBefore(c, a.from) }]);
      if (r.failed) refused.push({ candidate: c, why: await refusalOf(c0, c, r.failed.why) });
      else {
        undo.steps.push(...r.steps);
        written.push(c);
      }
    }
    return true;
  };
  if (atomic) {
    try {
      await atomic(write);
    } catch (e) {
      return { ok: false, text: notSavedSentence(atomicWhy(e)) };
    }
  } else await write(call);
  const text = resultText({ to, written: written.map((c) => ({ ref: c.ref, projectName: c.projectName, projectCode: c.projectCode })), refused: refused.map((x) => ({ ref: x.candidate.ref, projectName: x.candidate.projectName, projectCode: x.candidate.projectCode, why: x.why })) });
  return { ok: true, text, written, refused, undo: undo.steps.length > 0 ? undo : null };
}

/**
 * Défait la relève par `undoScenario` (scenario-writes, sans parts : seulement `undoChange` du Gantt) : à rebours, chaque élément relu ; un élément
 * changé depuis est gardé, et c'est dit. Ne lève jamais.
 */
export async function undoHandover(call: HandoverCall, undo: HandoverUndo): Promise<ScenarioUndoReport & { text: string }> {
  // Sans parts, `undoScenario` n'appelle que `items.get` et `items.update` (sous-ensemble de `HandoverCall`).
  const report = await undoScenario(call as unknown as ScenarioCall, { steps: undo.steps, assigns: [], labels: undo.labels });
  return { ...report, text: undoText(report) };
}

/** Copie le message d'un projet dans le presse-papiers (`communications.copy` avec ce projet). Rien n'est envoyé. Ne lève jamais. */
export async function copyHandoverMessage(call: HandoverCall, m: HandoverMessage): Promise<{ ok: boolean; text: string }> {
  try {
    await call('communications.copy', { projectId: m.projectId, text: m.text });
    return { ok: true, text: `Message pour « ${m.projectName} » copié : collez-le dans votre messagerie. Rien n’a été envoyé.` };
  } catch (e) {
    return { ok: false, text: `Message pour « ${m.projectName} » non copié (${why(e)}). Sélectionnez le texte et copiez-le à la main ; rien n’a été envoyé.` };
  }
}
