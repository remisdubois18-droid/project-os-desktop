/**
 * Copier ou déplacer des éléments vers un autre projet (D-637 ; UC-04, UC-16), sans React : lire les deux projets, dresser le plan
 * (`core/transfer`), écrire par la suite de la duplication (`runProjectCopy`) dans un seul lot, en entier ou pas du tout. Un déplacement remet
 * ensuite le statut, puis met les éléments d'ici à la corbeille ; « Annuler » fait l'inverse, si rien n'a changé là-bas depuis.
 */
import type { AssignmentPart } from '../../../../core/contracts/api/resources';
import type { MethodDefinition } from '../../../../core/contracts/method';
import { isEmpty } from '../../../../core/domain/empty';
import { happenedFields } from '../../../../core/domain/happened-fields';
import { typesWithTools } from '../../../../core/domain/tool-fields';
import { parentsIn, withOwnVat } from '../../../../core/vat';
import type { BoardDoneState } from '../../../../core/contracts/api/boards';
import type { LabelState } from '../../../../core/contracts/api/labels';
import type { HistoryEvent, Item, ProjectDetail } from '../../../../core/contracts/entities';
import { hasTeamRight, itemRightNote, itemWritable, projectReadOnlyReason } from '../../../../core/domain/project-writable';
import { planTransfer, withDescendants, type MovableBooking, type TransferMode, type TransferPlan } from '../../../../core/transfer/project-transfer';
import type { Atomic } from '../../../api/atomic';
import { readLentHere, readProjectSource, runProjectCopy, writePlannedRunsheet, type CopyCall, type SourceRead } from '../project-copy/project-copy-run';
import type { PersonLeftOut } from '../project-copy/project-copy-people';
import { refusalOf } from '../views/card-copy-run';
import { moveBooking, readMovableBookings } from './booking-move';
import { giveMarks, readMarks, readShares, sharedTypes } from './carry-over';

export interface TransferSource extends SourceRead {
  /** Le projet n'est que prêté à ce poste : rien n'en sort. */
  lentHere: boolean;
  /** Cartes dont la case « Terminé » est cochée. */
  done: ReadonlySet<string>;
  bookings: MovableBooking[];
  /** Partage du travail entre les personnes, par élément. */
  shares: ReadonlyMap<string, readonly AssignmentPart[]>;
}

export async function readTransferSource(call: CopyCall, projectId: string): Promise<TransferSource> {
  const lentHere = await readLentHere(call, projectId);
  const source = await readProjectSource(call, projectId);
  // Une copie partielle refuse cette lecture ; rien n'en sort de toute façon.
  const done = source.detail.project.copy === true ? [] : ((await call('board.getDone', { projectId })) as BoardDoneState).done.map((d) => d.itemId);
  const shares = source.detail.project.copy === true ? new Map() : await readShares(call, projectId, source.detail.method.definition);
  return { ...source, lentHere, done: new Set(done), bookings: await readMovableBookings(call, projectId), shares };
}

export interface TransferRequest {
  mode: TransferMode;
  itemIds: readonly string[];
  types: Readonly<Record<string, string | null>>;
}

export const SOURCE_PARTIAL = 'Ce projet est une copie partielle : son contenu est incomplet, il ne part pas ailleurs.';
export const SOURCE_LENT = 'Ce projet vous est prêté : son contenu n’en sort pas.';
/** Pourquoi rien ne peut sortir de ce projet ; `null` : la copie est possible. */
export function sourceTransferRefusal(source: TransferSource): string | null {
  const { project } = source.detail;
  if (project.copy) return SOURCE_PARTIAL;
  return source.lentHere ? SOURCE_LENT : null;
}

/** Pourquoi ces éléments ne peuvent pas être déplacés (seulement copiés) ; `null` : ils le peuvent. */
export function moveRefusal(source: TransferSource, itemIds: readonly string[]): string | null {
  const { project, method } = source.detail;
  const ids = withDescendants(source.items, itemIds);
  const blocked = source.items.find((i) => ids.has(i.id) && !itemWritable(project, method.definition, i.typeKey, 'delete'));
  if (!blocked) return null;
  return projectReadOnlyReason(project) ?? itemRightNote(project, method.definition, blocked.typeKey, 'delete') ?? 'Ces éléments ne peuvent pas quitter leur projet.';
}

export function transferPlan(source: TransferSource, target: ProjectDetail, r: TransferRequest): ReturnType<typeof planTransfer> {
  const refusal = sourceTransferRefusal(source) ?? (r.mode === 'move' ? moveRefusal(source, r.itemIds) : null);
  if (refusal) return { ok: false, message: refusal };
  return planTransfer({
    mode: r.mode,
    // La saisie HT ou TTC part avec l'élément : l'autre projet peut avoir un autre réglage (D-1152).
    // Un déplacement emporte aussi ce qui est arrivé : paiements partiels, dépassement expliqué (D-1217). Une copie en repart sans (D-860).
    source: { ...source.input, ...(r.mode === 'move' ? { types: typesWithTools(source.detail.method.definition) } : {}), items: source.input.items.map((i) => withOwnVat(source.detail.method.definition, source.detail.project.fields, i, parentsIn(source.items))) },
    done: source.done,
    bookings: source.bookings,
    shares: source.shares,
    sharedTypes: hasTeamRight(target.project, 'temps') ? sharedTypes(target.method.definition) : new Set(),
    canPilot: hasTeamRight(target.project, 'pilotage'),
    states: new Map(source.items.map((i) => [i.id, i.state])),
    from: carrying(source.detail.method.definition),
    to: carrying(target.method.definition),
    itemIds: r.itemIds,
    types: r.types,
  });
}

/** Les données de l'outil passent comme des champs de la méthode ; celle qui n'a pas de place là-bas est dite avant le clic, par son nom. */
const carrying = (def: MethodDefinition): MethodDefinition => ({ ...def, objectTypes: typesWithTools(def) });

export interface TransferDone {
  mode: TransferMode;
  plan: TransferPlan;
  /** Éléments créés là-bas, dans l'ordre du plan (parents d'abord), tels qu'ils sont à la fin du geste. */
  made: Item[];
  /** Éléments d'ici, dans le même ordre. */
  sourceIds: string[];
  /** Statut que l'autre projet a refusé (champ ou motif demandé) : l'élément y est resté à un statut d'avant. */
  statusLeft: number;
  peopleLeftOut: PersonLeftOut[];
  /** Déroulés écrits là-bas. */
  runsheetIds: string[];
  /** Réservations passées là-bas, avec leur élément d'ici ; `bookingsLeft` : celles que l'autre projet a refusées. */
  bookings: { id: string; sourceId: string; madeId: string }[];
  bookingsLeft: number;
  /** « Suivre », place dans le plan du jour ou rappels qui n'ont pas pu suivre. */
  marksLeft: number;
  /** Projet de départ. */
  projectId: string;
  /** Projet d'arrivée, et le dernier événement de son Journal à la fin du geste : « Annuler » refuse tout ajout venu après. */
  targetId: string;
  lastSeq: number;
}

/** Refus propre à un élément : le lot continue sans ce passage. Tout autre échec annule le geste. */
const ITEM_REFUSALS = new Set(['VALIDATION', 'FORBIDDEN', 'TRANSITION_BLOCKED']);
const isItemRefusal = (e: unknown): boolean => {
  const { code, details } = (e ?? {}) as { code?: string; details?: { batch?: unknown } | null };
  return code !== undefined && ITEM_REFUSALS.has(code) && !(details && !Array.isArray(details) && details.batch);
};

/**
 * Un statut repris de l'autre projet n'est pas passé aujourd'hui (D-1497) : ce que les passages viennent d'écrire dans un champ vide de l'original
 * (« Fin », « Levée le », « validé par ») repart vide. Refusé par une règle de la méthode : la valeur reste, l'élément ne tiendrait pas sans elle.
 */
async function leaveUndated(call: CopyCall, def: MethodDefinition, placed: Item): Promise<void> {
  const now = (await call('items.get', { id: placed.id })) as Item;
  const filled = [...happenedFields(def, now.typeKey)].filter((k) => isEmpty(placed.fields[k]) && !isEmpty(now.fields[k]));
  if (filled.length === 0) return;
  try {
    await call('items.update', { id: now.id, rev: now.rev, fields: Object.fromEntries(filled.map((k) => [k, null])) });
  } catch (e) {
    if (!isItemRefusal(e)) throw e;
  }
}

/** Relit les deux projets, puis écrit. Lève un `Error` au message lisible si rien n'a été écrit. */
export async function performTransfer(call: CopyCall, atomic: Atomic<CopyCall>, projectId: string, targetId: string, request: TransferRequest): Promise<TransferDone> {
  const source = await readTransferSource(call, projectId);
  const target = (await call('projects.get', { id: targetId })) as ProjectDetail;
  const labels = ((await call('label.get', { projectId: targetId })) as LabelState).labels;
  const planned = transferPlan(source, target, request);
  if (!planned.ok) throw new Error(planned.message);
  const { transfer } = planned;
  const revOf = new Map(source.items.map((i) => [i.id, i.rev]));
  const marks = request.mode === 'move' ? await readMarks(call) : null;
  return atomic(async (inBatch) => {
    const newIds = new Map<string, string>();
    const runsheetIds: string[] = [];
    const def = target.method.definition;
    const written = await runProjectCopy(
      inBatch,
      { name: target.project.name, methodKey: target.project.methodKey, methodVersion: target.project.methodVersion, types: typesWithTools(def), projectFields: [], into: { project: target.project, labels }, onMade: (sourceId, made) => newIds.set(sourceId, made.id) },
      // Les déroulés après les statuts : un passage qui pose une date emmènerait celui qu'on vient d'écrire.
      { ...transfer.plan, runsheets: [] },
    );
    if (!written.complete) throw new Error(written.failure?.message ?? 'Le geste s’est arrêté.');
    const sourceIds = transfer.plan.items.map((i) => i.sourceId);
    const last = [...sourceIds].reverse();
    let statusLeft = 0;
    const bookings: TransferDone['bookings'] = [];
    let marksLeft = 0;
    for (const [id, parts] of transfer.shares) await inBatch('resources.assign', { projectId: targetId, itemId: newIds.get(id)!, parts });
    if (request.mode === 'move') {
      // Les sous-éléments d'abord : un parent se termine souvent après eux.
      for (const id of last) {
        const path = transfer.paths.get(id) ?? [];
        const placed = path.length ? ((await inBatch('items.get', { id: newIds.get(id)! })) as Item) : null;
        for (const to of path) {
          const now = (await inBatch('items.get', { id: newIds.get(id)! })) as Item;
          if (now.state === to) continue;
          try {
            await inBatch('items.transition', { id: now.id, rev: now.rev, to });
          } catch (e) {
            if (!isItemRefusal(e)) throw e;
            statusLeft += 1;
            break;
          }
        }
        if (placed) await leaveUndated(inBatch, def, placed);
      }
      for (const id of transfer.ticked) await inBatch('board.setDone', { itemId: newIds.get(id)!, done: true });
      for (const [viewKey, ids] of transfer.archived) await inBatch('board.archiveCards', { projectId: targetId, viewKey, itemIds: ids.map((id) => newIds.get(id)!) });
      for (const b of transfer.bookings) {
        const madeId = newIds.get(b.itemId)!;
        if (await moveBooking(inBatch, b.id, { projectId, itemId: b.itemId }, { projectId: targetId, itemId: madeId })) bookings.push({ id: b.id, sourceId: b.itemId, madeId });
      }
      for (const id of last) {
        const now = (await inBatch('items.get', { id })) as Item;
        // Changé pendant le geste : la copie serait déjà en retard.
        if (now.rev !== revOf.get(id)) throw new Error(`${now.ref} vient de changer : rien n’a été déplacé. Recommencez.`);
        await inBatch('items.delete', { id, rev: now.rev });
      }
      // L'élément d'ici garde ses repères dans la corbeille, où ils ne se voient pas : « Annuler » les retrouve.
      if (marks) for (const id of sourceIds) marksLeft += (await giveMarks(inBatch, marks(id), id, newIds.get(id)!)).left;
    }
    for (const sheet of transfer.plan.runsheets) runsheetIds.push((await writePlannedRunsheet(inBatch, targetId, sheet, (id) => newIds.get(id)!, written.peopleLeftOut)).id);
    const made: Item[] = [];
    for (const id of sourceIds) made.push((await inBatch('items.get', { id: newIds.get(id)! })) as Item);
    const [latest] = (await inBatch('history.list', { projectId: targetId, limit: 1 })) as HistoryEvent[];
    return { mode: request.mode, plan: transfer, made, sourceIds, statusLeft, peopleLeftOut: written.peopleLeftOut, runsheetIds, bookings, bookingsLeft: transfer.bookings.length - bookings.length, marksLeft, projectId, targetId, lastSeq: latest?.seq ?? 0 };
  }).catch((e: unknown) => {
    throw e instanceof Error && !('code' in e) ? e : new Error(refusalOf(e));
  });
}

const UNDO_HISTORY = 1000;
/**
 * Premier de ces éléments touché depuis l'événement `lastSeq` du Journal, `null` si aucun. Commentaire, pièce jointe, case ou étiquette : ils ne
 * changent pas la version de l'élément, mais un « Annuler » les emporterait. `others` : déroulés et réservations écrits par le geste ; l'un d'eux changé, le premier élément est rendu.
 */
export async function changedSince(call: CopyCall, p: { projectId: string; lastSeq: number; items: readonly Item[]; others?: readonly string[] }): Promise<Item | null> {
  const since = ((await call('history.list', { projectId: p.projectId, limit: UNDO_HISTORY })) as HistoryEvent[]).filter((e) => e.seq > p.lastSeq);
  // Trop de changements pour tout relire, ou des temps saisis (l'événement ne dit pas sur quel élément) : on ne défait pas à l'aveugle.
  if (since.length >= UNDO_HISTORY || since.some((e) => e.action === 'timesheets.entries_set' || p.others?.includes(e.entityId ?? ''))) return p.items[0]!;
  return p.items.find((i) => since.some((e) => e.entityId === i.id || JSON.stringify([e.data, e.changes]).includes(i.id))) ?? null;
}

/** Défait un déplacement : les éléments d'ici reviennent, ceux de là-bas vont à la corbeille. Refusé dès que l'un d'eux a changé depuis. */
export async function undoTransfer(atomic: Atomic<CopyCall>, done: TransferDone): Promise<void> {
  const changed = (item: Item): Error => new Error(`${item.ref} a changé depuis dans l’autre projet : ${done.mode === 'move' ? 'le déplacement' : 'la copie'} ne s’annule plus.`);
  await atomic(async (inBatch) => {
    const touched = await changedSince(inBatch, { projectId: done.targetId, lastSeq: done.lastSeq, items: done.made, others: [...done.runsheetIds, ...done.bookings.map((b) => b.id)] });
    if (touched) throw changed(touched);
    for (const id of done.runsheetIds) await inBatch('runsheet.remove', { id });
    for (const item of [...done.made].reverse()) {
      const now = (await inBatch('items.get', { id: item.id })) as Item;
      if (now.rev !== item.rev || now.deletedAt) throw changed(item);
      await inBatch('items.delete', { id: now.id, rev: now.rev });
    }
    if (done.mode === 'copy') return;
    for (const id of done.sourceIds) {
      const now = (await inBatch('items.get', { id })) as Item;
      if (now.deletedAt) await inBatch('items.restore', { id, rev: now.rev });
    }
    for (const b of done.bookings) await moveBooking(inBatch, b.id, { projectId: done.targetId, itemId: b.madeId }, { projectId: done.projectId, itemId: b.sourceId });
  }).catch((e: unknown) => {
    throw e instanceof Error && !('code' in e) ? e : new Error(refusalOf(e));
  });
}
