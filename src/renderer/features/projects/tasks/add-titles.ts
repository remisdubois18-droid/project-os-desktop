/**
 * Ajouter plusieurs titres d'un collage (D-560, UC-16) : sous-éléments, lignes d'une liste, cases. Rien n'est coupé ni laissé de côté sans être
 * dit : au-delà des bornes, tout est refusé avec la raison, et le texte reste dans le presse-papiers. « Annuler » retire ce qui vient d'être créé.
 */
import type { Item } from '../../../../core/contracts/entities';
import { isMultiLinePaste, PASTE_LINE_MAX, PASTE_TITLES_MAX, pasteTitles, type PasteRefusal } from '../../../../core/domain/board-paste';
import type { Atomic, CallFn } from '../../../api/atomic';
import { CHANGED_SINCE, deleteItems, type Skipped } from './task-gestures';

export const NOTHING_ADDED = 'Rien n’a été ajouté';

const n = (value: number): string => value.toLocaleString('fr-FR');

function refusalText(refusal: PasteRefusal, max: number): string {
  if (refusal.kind === 'tooManyLines') return `Le texte collé compte ${n(refusal.count)} lignes : ${max < PASTE_TITLES_MAX ? `il reste de la place pour ${n(max)}` : `${n(max)} au plus à la fois`}.`;
  if (refusal.kind === 'lineTooLong') return `La ligne ${n(refusal.line)} compte ${n(refusal.length)} signes : ${n(PASTE_LINE_MAX)} au plus.`;
  if (refusal.kind === 'tooLong') return `Le texte collé est trop long : ${n(refusal.length)} signes.`;
  return 'Le texte collé ne contient aucun titre.';
}

/** Le champ et le texte collé, tels que le navigateur les donne. */
export interface PasteEvent {
  currentTarget: { value: string; selectionStart: number | null; selectionEnd: number | null };
  clipboardData: { getData(format: string): string };
}

/** Une ligne trop longue pour le champ : le navigateur la couperait sans le dire. `null` : elle tient. */
export function tooLongPaste({ currentTarget: { value, selectionStart, selectionEnd }, clipboardData }: PasteEvent): string | null {
  const length = value.length - ((selectionEnd ?? value.length) - (selectionStart ?? value.length)) + clipboardData.getData('text').trim().length;
  return length > PASTE_LINE_MAX ? `Le texte compterait ${n(length)} signes : ${n(PASTE_LINE_MAX)} au plus.` : null;
}

/**
 * Titres d'un collage de plusieurs lignes, texte déjà saisi compris (il commence la première ligne, il termine la dernière) ; ou la raison du refus.
 * `null` : une seule ligne, le champ la reçoit comme d'habitude.
 */
export function titlesPaste(e: PasteEvent, max = PASTE_TITLES_MAX): { lines: string[] } | { why: string } | null {
  const pasted = e.clipboardData.getData('text');
  if (!isMultiLinePaste(pasted)) {
    const why = tooLongPaste(e);
    return why ? { why } : null;
  }
  const { value, selectionStart, selectionEnd } = e.currentTarget;
  const read = pasteTitles(value.slice(0, selectionStart ?? value.length) + pasted + value.slice(selectionEnd ?? value.length), max);
  return read.ok ? { lines: read.lines } : { why: refusalText(read.refusal, max) };
}

/** Raisons d'un refus, les plus précises d'abord : champ exigé, règle de la méthode, sinon le message. */
export const refusalReasons = (e: { issues: readonly { message: string }[]; reasons: readonly string[]; message: string }): readonly string[] => (e.issues.length > 0 ? e.issues.map((i) => i.message) : e.reasons.length > 0 ? e.reasons : [e.message]);

/** Un sous-élément par titre, dans l'ordre, tous ou aucun. Même étape que le parent : découper une tâche ne la fait pas changer d'étape. */
export const addChildren = (atomic: Atomic<CallFn>, parent: Item, titles: readonly string[]): Promise<Item[]> =>
  atomic(async (call) => {
    const made: Item[] = [];
    for (const title of titles) made.push(await call('items.create', { projectId: parent.projectId, typeKey: parent.typeKey, title, parentId: parent.id, phase: parent.phase ?? null }));
    return made;
  });

/** Retire ce qu'un ajout vient de créer (vers la corbeille), en un lot ; ce qui a changé depuis reste, et c'est dit. */
export const undoAdded = (atomic: Atomic<CallFn>, made: readonly Item[]): Promise<{ removed: number; skipped: Skipped[] }> =>
  atomic(async (call) => {
    const intact: Item[] = [];
    const skipped: Skipped[] = [];
    for (const { id, ref, rev } of made) {
      const item = await call('items.get', { id });
      if (item.deletedAt || item.rev === rev) intact.push(item);
      else skipped.push({ ref, why: CHANGED_SINCE });
    }
    const r = await deleteItems((fn) => fn(call), intact);
    return { removed: r.changed.length, skipped: [...skipped, ...r.skipped] };
  });
