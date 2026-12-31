/**
 * Prédécesseurs tapés dans le tableau du planning (D-1392, UC-16), sans React : ce que la case montre, puis la saisie écrite en un seul lot (liens retirés,
 * changés, ajoutés, et suivantes repoussées), par les appels que la vue donne : dans une variante, rien ne part vers le projet.
 */
import type { Item } from '../../../../core/contracts/entities';
import type { DayHalves } from '../../../../core/domain/day-halves';
import { effectiveTiming } from '../../../../core/domain/link-timing';
import { stateCategory } from '../../../../core/domain/method-model';
import * as M from '../gantt/gantt-messages';
import type { GanttLinkView, GanttModel } from '../gantt/gantt-model';
import { shiftText, successorWrites, withLink, type ShiftContext, type SuccessorWrites } from '../gantt/gantt-shift';
import { createLink, deleteLink, updateLink, writeDates, type Atomic, type DatesUndo, type GanttCall, type GanttUndo, type LinkUndo, type Outcome, type ShiftWrite } from '../gantt/gantt-write';
import { isUnchanged, keptSentence, loopingByParent, loopingPred, parsePreds, predNotation, predsChange, predsErrors, predsSentence, relatedPred, type PredsChange, type WrittenPred } from './plan-preds';

/** Case « Prédécesseurs » d'une ligne. */
export interface PredsCellText {
  /** Liens que la case change : « A-12;A-14FD+3 ». */
  text: string;
  /** Liens vers ce qui n'est pas montré ici, ou que la personne ne peut pas changer : lus, jamais retirés. */
  rest: string;
  editable: boolean;
}

export interface PlanPredsInput {
  projectId: string;
  items: readonly Item[];
  typeKeys: readonly string[];
  /** Lignes montrées. */
  shown: ReadonlySet<string>;
  links: readonly GanttLinkView[];
  writtenOf: (id: string) => readonly GanttLinkView[];
  unseenOf: (id: string) => Readonly<GanttModel['unseen']>;
  externalOf: (id: string) => Readonly<GanttModel['external']>;
  refOf: (id: string) => string;
  canEditRow: (id: string) => boolean;
  rightNote: (id: string) => string | null;
  freshSpan: (id: string) => { start: string; end: string; halves?: DayHalves | undefined } | null;
  shiftCtx: () => ShiftContext;
}

const writtenPred = (l: GanttLinkView): WrittenPred => ({ id: l.id, pred: l.pred, ...effectiveTiming(l) });
/** Lien que la case change : la tâche attendue a sa ligne ici, et la personne peut la changer. */
const isMine = (a: PlanPredsInput, l: { pred: string }): boolean => a.shown.has(l.pred) && a.canEditRow(l.pred);

export function predsCell(a: PlanPredsInput, id: string): PredsCellText {
  const mine: string[] = [];
  const rest: string[] = [];
  for (const l of a.writtenOf(id)) {
    const text = predNotation(a.refOf(l.pred), l);
    const away = a.externalOf(id).find((x) => x.id === l.id);
    if (isMine(a, l)) mine.push(text);
    else if (away) rest.push(M.externalText(away));
    else rest.push(a.shown.has(l.pred) ? text : M.unseenPred(text, { why: a.unseenOf(id).find((x) => x.id === l.id)?.why ?? 'hidden' }));
  }
  return { text: mine.join(';'), rest: rest.join(' ; '), editable: a.canEditRow(id) };
}

export interface PredsGesture {
  change: PredsChange;
  shift: SuccessorWrites;
  /** Phrase du geste, sans les suivantes repoussées. */
  said: string;
}

/** Ce que la saisie `text` demande pour la ligne `id` ; `null` : rien ne change ; un texte : pourquoi elle est refusée. */
export function planPreds(a: PlanPredsInput, id: string, text: string): PredsGesture | string | null {
  const ref = a.refOf(id);
  const planned = new Set(a.typeKeys);
  const parsed = parsePreds(text, { id, ref }, a.items.filter((i) => !i.deletedAt).map((i) => ({ id: i.id, ref: i.ref, planned: planned.has(i.typeKey) })));
  if (!parsed.ok) return parsed.why;
  const written = a.writtenOf(id).map(writtenPred);
  const change = predsChange(parsed.links, written.filter((l) => isMine(a, l)), written);
  if (isUnchanged(change)) return null;
  const touched = [...change.remove, ...change.change.map((c) => ({ pred: c.link.pred, ...c.after })), ...change.add];
  const denied = [id, ...touched.map((l) => l.pred)].map(a.rightNote).find((n) => n !== null);
  if (denied) return denied;
  const ctx = a.shiftCtx();
  const said = (pred: string, why: (token: string, pred: string, succ: string) => string) => why(parsed.links.find((l) => l.pred === pred)!.token, a.refOf(pred), ref);
  const live = a.items.filter((i) => !i.deletedAt).map((i) => ctx.currentItem(i.id) ?? i);
  const parentOf = new Map(live.map((i) => [i.id, i.parentId ?? null]));
  const related = relatedPred(id, change, parentOf);
  if (related) return said(related.pred, predsErrors[related.is]);
  const looping = loopingPred(id, change, a.links);
  if (looping) return said(looping, predsErrors.loop);
  const byParent = loopingByParent(id, change, a.links, parentOf, new Set(live.filter((i) => stateCategory(ctx.def, i.typeKey, i.state) !== 'cancelled').map((i) => i.id)));
  if (byParent) return said(byParent, predsErrors.loopByParent);

  // Seuls les liens ajoutés ou changés repoussent la ligne et ses suivantes ; un lien retiré n'avance rien.
  const pushing = touched.slice(change.remove.length);
  const gone = new Set(change.remove.map((l) => l.pred));
  const links = pushing.reduce((all, l) => withLink(all, l.pred, id, l), ctx.model.cpmLinks.filter((l) => l.succ !== id || l.external || !gone.has(l.pred)));
  const moved = pushing.flatMap(({ pred }) => {
    const span = a.freshSpan(pred);
    return span ? [{ id: pred, ...span }] : [];
  });
  const via = { pred: moved[0]?.id ?? id, succ: id };
  const shift: SuccessorWrites = moved.length === 0 ? { ok: true, writes: [], kept: [], note: null } : successorWrites(ctx, moved, links, via);

  const only = touched.length === 1 ? touched[0]! : null;
  const { rest } = predsCell(a, id);
  const done = !only
    ? predsSentence(ref, parsed.links.map((l) => predNotation(a.refOf(l.pred), l)))
    : change.remove.length > 0
      ? M.announceUnlinked(ref, a.refOf(only.pred))
      : (change.add.length > 0 ? M.announceLinkedTimed : M.announceLinkChanged)(ref, a.refOf(only.pred), only.type, only.lag);
  return { change, shift, said: parsed.links.length === 0 && rest ? `${done} ${keptSentence(rest)}` : done };
}

/** Tâches que la saisie repousse : au-delà d'un grand geste, la personne le confirme (D-1366). */
export const pushedBy = (g: PredsGesture): number => (g.shift.ok ? g.shift.writes.length : 0);

/** Écrit le tout, ou rien : un lien que le service refuse (une boucle posée d'ailleurs) laisse la ligne comme elle était. Un seul « Annuler ». */
export async function writePreds(atomic: Atomic<GanttCall>, a: { projectId: string; succ: string; gesture: PredsGesture; onSaved: (item: Item) => void }): Promise<Outcome<{ text: string; undo: GanttUndo }>> {
  const { projectId, succ } = a;
  const { change, shift, said } = a.gesture;
  const writes: readonly ShiftWrite[] = shift.ok ? shift.writes : [];
  const saved: Item[] = [];
  const must = <T,>(r: Outcome<T>): T => {
    if (!r.ok) throw new Error(r.why);
    return r.value;
  };
  try {
    const { links, steps } = await atomic(async (call) => {
      const links: LinkUndo[] = [];
      // Les retraits d'abord : un lien remplacé ne compte plus dans le contrôle des boucles.
      for (const { id, pred, type, lag } of change.remove) links.push({ ...must(await deleteLink(call, { projectId, linkId: id, pred, succ, timing: { type, lag } })), linkId: id });
      for (const { link, after } of change.change) {
        const before = { type: link.type, lag: link.lag };
        must(await updateLink(call, { projectId, linkId: link.id, before, after }));
        links.push({ kind: 'link-updated', projectId, linkId: link.id, before, after });
      }
      for (const { pred, type, lag } of change.add) {
        const { linkId } = must(await createLink(call, { projectId, pred, succ, existing: [], timing: { type, lag } }));
        links.push({ kind: 'link-created', linkId, pair: { projectId, pred, succ } });
      }
      const steps: DatesUndo[] = [];
      for (const w of writes) steps.push(must(await writeDates(call, w.item, w.fields, w.before, (i) => saved.push(i), w.halves)));
      return { links, steps };
    });
    for (const i of saved) a.onSaved(i);
    const text = shift.ok ? shiftText(said, shift, shift.writes) : `${said} ${shift.why}`;
    return { ok: true, value: { text, undo: links.length === 1 && steps.length === 0 ? links[0]! : { kind: 'shift', links, steps } } };
  } catch (e) {
    return { ok: false, why: (e as { message?: string }).message ?? 'échec inattendu.' };
  }
}
