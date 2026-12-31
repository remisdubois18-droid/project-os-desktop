/**
 * Fusionner deux éléments en double (D-681 ; UC-16), sans React : lire les deux éléments, dresser le plan (`core/merge`), l'écrire dans un seul lot,
 * en entier ou pas du tout. Chaque écriture note ce qui la défait ; « Annuler » les rejoue à l'envers, si rien n'a changé depuis.
 *
 * Les pièces jointes se copient **avant** le lot, une à une : un fichier ne se défait pas avec la base, et son dossier peut être un partage réseau.
 * Le lot refusé, les copies sont retirées. Une coupure entre les deux laisse au pire une pièce en double ; rien n'est perdu.
 */
import type { CardFileList } from '../../../../core/contracts/api/cardfiles';
import type { Checklist } from '../../../../core/contracts/api/checklists';
import type { CommentThread } from '../../../../core/contracts/api/comments';
import type { LabelState } from '../../../../core/contracts/api/labels';
import type { ProjectResources } from '../../../../core/contracts/api/resources';
import type { TimesheetSummary } from '../../../../core/contracts/api/timesheets';
import type { FieldValues, HistoryEvent, Item, Link, ProjectDetail } from '../../../../core/contracts/entities';
import type { MethodDefinition } from '../../../../core/contracts/method';
import { localDay } from '../../../../core/domain/day-plan';
import { hasTeamRight, itemRightNote, itemWritable, projectReadOnlyReason } from '../../../../core/domain/project-writable';
import { fileLink, fileLinkId, isLinkField, linkedIds, mapLinked } from '../../../../core/domain/link-fields';
import { halvesOf, WHOLE_DAYS } from '../../../../core/domain/day-halves';
import { schedulingOf } from '../../../../core/domain/task-constraint';
import { planMerge, type MergePick, type MergePlan, type MergeSide } from '../../../../core/merge/item-merge';
import type { Runsheet } from '../../../../core/runsheets/model';
import type { Atomic } from '../../../api/atomic';
import type { CopyCall } from '../project-copy/project-copy-run';
import { moveBooking, readMovableBookings } from '../transfer/booking-move';
import { giveMarks, isMarkStep, readMarks, takeMark } from '../transfer/carry-over';
import { changedSince } from '../transfer/transfer-run';
import { refusalOf } from '../views/card-copy-run';

export interface MergeSource {
  detail: ProjectDetail;
  def: MethodDefinition;
  items: Item[];
  links: Link[];
  sides: [MergeSide, MergeSide];
}

/** Lit les deux éléments et tout ce qui les entoure. Une lecture en échec arrête le geste : fusionner à l'aveugle perdrait quelque chose. */
export async function readMergeSource(call: CopyCall, projectId: string, ids: readonly [string, string]): Promise<MergeSource> {
  const detail = (await call('projects.get', { id: projectId })) as ProjectDetail;
  const def = detail.method.definition;
  const items = (await call('items.list', { projectId })) as Item[];
  const links = (await call('links.list', { projectId, includeIncoming: true })) as Link[];
  const labels = (await call('label.get', { projectId })) as LabelState;
  const times = (await call('timesheets.summary', { projectId })) as TimesheetSummary;
  const resources = (await call('resources.project', { projectId, cancelled: true })) as ProjectResources;
  const sheets = (await call('runsheet.list', { projectId })) as Runsheet[];
  const bookings = await readMovableBookings(call, projectId);
  const marks = await readMarks(call);
  const live = new Set(items.filter((i) => !i.deletedAt).map((i) => i.id));
  const side = async (id: string): Promise<MergeSide> => {
    const item = items.find((i) => i.id === id && !i.deletedAt);
    if (!item) throw new Error('L’un des deux éléments n’est plus dans ce projet.');
    const action = def.objectTypes.find((t) => t.key === item.typeKey)?.traits.includes('action') === true;
    const time = times.rows.find((r) => r.itemId === id);
    return {
      item,
      labelIds: labels.assignments.filter((a) => a.itemId === id).map((a) => a.labelId),
      lists: action ? ((await call('checklist.list', { itemId: id })) as Checklist).lists : [],
      comments: ((await call('comment.list', { itemId: id })) as CommentThread).comments,
      files: ((await call('cardfile.list', { itemId: id })) as CardFileList).files,
      parts: resources.items.find((r) => r.itemId === id)?.parts ?? [],
      gone: new Set((def.objectTypes.find((t) => t.key === item.typeKey)?.fields ?? []).filter(isLinkField).flatMap((f) => linkedIds(item.fields[f.key])).filter((x) => !live.has(x))),
      hasTime: time !== undefined && (time.actual > 0 || time.otherUnitEntries > 0),
      runsheetIds: sheets.filter((r) => r.itemId === id).map((r) => r.id),
      bookings: bookings.filter((b) => b.itemId === id),
      marks: marks(id),
    };
  };
  return { detail, def, items, links, sides: [await side(ids[0]), await side(ids[1])] };
}

export interface MergeRequest {
  keepId: string;
  picks: Readonly<Record<string, MergePick>>;
}

export function mergePlan(source: MergeSource, r: MergeRequest): ReturnType<typeof planMerge> {
  const [a, b] = source.sides;
  const [keep, drop] = a.item.id === r.keepId ? [a, b] : [b, a];
  const { project } = source.detail;
  for (const right of ['edit', 'delete'] as const)
    if (!itemWritable(project, source.def, keep.item.typeKey, right)) return { ok: false, message: projectReadOnlyReason(project) ?? itemRightNote(project, source.def, keep.item.typeKey, right) ?? 'Vous ne pouvez pas modifier ces éléments.' };
  return planMerge({ def: source.def, items: source.items, links: source.links, keep, drop, picks: r.picks, canPilot: hasTeamRight(project, 'pilotage'), canShare: hasTeamRight(project, 'temps'), dayOf: localDay });
}

/** Écriture qui en défait une autre ; `rev` : la version de l'élément se lit au moment d'écrire, et les automatismes réveillés sont défaits avec elle (D-603). */
interface UndoStep {
  method: string;
  params: Record<string, unknown>;
  rev?: true;
}

export interface MergeDone {
  plan: MergePlan;
  keep: Item;
  drop: Item;
  /** Liens refusés par une règle du projet au moment d'écrire. */
  linksRefused: number;
  undo: UndoStep[];
  /** Pièces jointes copiées sur l'élément gardé. */
  fileIds: string[];
  /** Pièces qui avaient changé hors de l'application, donc laissées avec l'élément retiré. */
  filesLeft: string[];
  /** Suivi, place dans le plan du jour ou rappels qui n'ont pas pu suivre. */
  marksLeft: number;
  /** Éléments touchés, tels qu'ils sont à la fin du geste. */
  touched: Item[];
  projectId: string;
  lastSeq: number;
}

const message = (e: unknown): string => (e instanceof Error && !('code' in e) ? e.message : refusalOf(e));
const readable = (e: unknown): never => {
  throw e instanceof Error && !('code' in e) ? e : new Error(refusalOf(e));
};
const getItem = (call: CopyCall, id: string): Promise<Item> => call('items.get', { id }) as Promise<Item>;

/** Relit, contrôle que la personne a choisi sur ce qui est encore vrai, puis écrit. Lève un `Error` au message lisible si rien n'a été écrit. */
export async function performMerge(call: CopyCall, atomic: Atomic<CopyCall>, seen: MergeSource, request: MergeRequest): Promise<MergeDone> {
  const projectId = seen.detail.project.id;
  const ids = seen.sides.map((s) => s.item.id) as [string, string];
  const source = await readMergeSource(call, projectId, ids).catch(readable);
  const stale = source.sides.find((s, n) => s.item.rev !== seen.sides[n]!.item.rev);
  if (stale) throw new Error(`${stale.item.ref} vient de changer : rien n’a été fusionné. Fermez cette fenêtre et recommencez.`);
  const planned = mergePlan(source, request);
  if (!planned.ok) throw new Error(planned.message);
  const { plan } = planned;
  const [keep, drop] = (source.sides[0].item.id === request.keepId ? source.sides : [source.sides[1], source.sides[0]]) as [MergeSide, MergeSide];
  const itemId = keep.item.id;
  const fileIds: string[] = [];
  const filesLeft: string[] = [];
  /** Pièce de l'élément retiré → sa copie, telle qu'un champ « Fichier ou image » la désigne (D-731). */
  const copies = new Map<string, string>();
  try {
    const known = new Set(keep.files.map((f) => f.id));
    for (const file of plan.files) {
      const list = (await call('cardfile.add', { itemId, copyOf: file.id }).catch((e: unknown) => {
        if ((e as { code?: string }).code !== 'CONFLICT') throw e;
        filesLeft.push(file.name);
        return null;
      })) as CardFileList | null;
      for (const f of (list?.files ?? []).filter((x) => !known.has(x.id))) {
        known.add(f.id);
        fileIds.push(f.id);
        copies.set(file.id, fileLink(f.id, f.fileName));
      }
    }
    const own = new Set(keep.files.map((f) => f.id));
    for (const f of source.def.objectTypes.find((t) => t.key === keep.item.typeKey)?.fields ?? []) {
      const value = f.type === 'file' ? plan.fields[f.key] : undefined;
      if (value) plan.fields[f.key] = mapLinked(value, (link) => (own.has(fileLinkId(link)) ? link : (copies.get(fileLinkId(link)) ?? null)));
    }
    return await writeMerge(atomic, { projectId, plan, keep, drop, fileIds, filesLeft });
  } catch (e) {
    const stuck = await removeFiles(call, fileIds);
    if (stuck > 0) throw new Error(`${message(e)} ${stuck > 1 ? 'Des pièces jointes déjà copiées restent' : 'Une pièce jointe déjà copiée reste'} sur ${keep.item.ref} : retirez-${stuck > 1 ? 'les' : 'la'} à la main.`, { cause: e });
    return readable(e);
  }
}

/** Retire des pièces copiées par la fusion ; rend le nombre de celles qui restent : une pièce modifiée depuis ne s'efface pas. */
async function removeFiles(call: CopyCall, ids: readonly string[]): Promise<number> {
  let stuck = 0;
  for (const id of ids) await call('cardfile.remove', { id, unchanged: true }).catch(() => (stuck += 1));
  return stuck;
}

function writeMerge(atomic: Atomic<CopyCall>, { projectId, plan, keep, drop, fileIds, filesLeft }: { projectId: string; plan: MergePlan; keep: MergeSide; drop: MergeSide; fileIds: string[]; filesLeft: string[] }): Promise<MergeDone> {
  const itemId = keep.item.id;
  return atomic(async (inBatch) => {
    const undo: UndoStep[] = [];
    const did = (method: string, params: Record<string, unknown>, rev?: true) => void undo.push({ method, params, ...(rev ? { rev } : {}) });
    if (plan.title !== null || plan.phase !== null || Object.keys(plan.fields).length > 0) {
      const before: FieldValues = Object.fromEntries(Object.keys(plan.fields).map((k) => [k, keep.item.fields[k] ?? null]));
      await inBatch('items.update', { id: itemId, rev: keep.item.rev, fields: plan.fields, ...(plan.title !== null ? { title: plan.title } : {}), ...(plan.phase !== null ? { phase: plan.phase } : {}) });
      did('items.update', { id: itemId, fields: before, ...(plan.title !== null ? { title: keep.item.title } : {}), ...(plan.phase !== null ? { phase: keep.item.phase } : {}) }, true);
    }
    if (plan.scheduling) {
      await inBatch('items.setScheduling', { id: itemId, ...plan.scheduling });
      did('items.setScheduling', { id: itemId, ...schedulingOf(keep.item), ...(plan.scheduling.halves ? { halves: halvesOf(keep.item) ?? WHOLE_DAYS } : {}), ...(plan.scheduling.pauses ? { pauses: keep.item.pauses ?? [] } : {}) });
    }
    for (const labelId of plan.labelIds) {
      await inBatch('label.attach', { itemId, labelId });
      did('label.detach', { itemId, labelId });
    }
    await writeLists(inBatch, itemId, plan, did);
    if (plan.parts.length > 0) {
      await inBatch('resources.assign', { projectId, itemId, parts: plan.parts });
      did('resources.assign', { projectId, itemId, parts: [] });
    }
    const known = new Set(keep.comments.map((c) => c.id));
    for (const { texts, settled } of plan.comments) {
      let first: string | undefined;
      for (const text of texts) {
        const thread = (await inBatch('comment.add', { itemId, text, ...(first === undefined ? {} : { replyTo: first }) })) as CommentThread;
        for (const c of thread.comments.filter((x) => !known.has(x.id))) {
          known.add(c.id);
          first ??= c.id;
          did('comment.remove', { id: c.id });
        }
      }
      if (settled && first !== undefined) await inBatch('comment.settle', { id: first, settled });
    }
    let linksRefused = 0;
    for (const link of plan.links) {
      try {
        did('links.delete', { id: ((await inBatch('links.create', link)) as Link).id });
      } catch (e) {
        // Seul un refus de ce lien se passe : tout autre échec annule la fusion.
        if ((e as { code?: string }).code !== 'VALIDATION') throw e;
        linksRefused += 1;
      }
    }
    for (const { itemId: id, key } of plan.refs) {
      const now = await getItem(inBatch, id);
      const before = now.fields[key] ?? null;
      await inBatch('items.update', { id, rev: now.rev, fields: { [key]: mapLinked(before, (x) => (x === drop.item.id ? itemId : x)) } });
      did('items.update', { id, fields: { [key]: before } }, true);
    }
    for (const id of plan.children) {
      await inBatch('items.setParent', { id, parentId: itemId });
      did('items.setParent', { id, parentId: drop.item.id });
    }
    for (const id of plan.runsheets) {
      await attachRunsheet(inBatch, projectId, id, drop.item.id, itemId);
      undo.push({ method: 'runsheet.update', params: { id } });
    }
    for (const id of plan.bookings) if (await moveBooking(inBatch, id, { projectId, itemId: drop.item.id }, { projectId, itemId })) undo.push({ method: 'bookings.save', params: { id } });
    const last = await getItem(inBatch, drop.item.id);
    await inBatch('items.delete', { id: last.id, rev: last.rev });
    did('items.restore', { id: last.id }, true);
    const given = await giveMarks(inBatch, plan.marks, last.id, itemId);
    for (const step of [...given.undo].reverse()) did(step.method, step.params);
    const touched: Item[] = [];
    for (const id of new Set([itemId, last.id, ...plan.children, ...plan.refs.map((r) => r.itemId)])) touched.push(await getItem(inBatch, id));
    const [latest] = (await inBatch('history.list', { projectId, limit: 1 })) as HistoryEvent[];
    return { plan, keep: touched[0]!, drop: drop.item, linksRefused, undo: undo.reverse(), fileIds, filesLeft, marksLeft: given.left, touched, projectId, lastSeq: latest?.seq ?? 0 };
  });
}

/** Le déroulé passe d'un élément à l'autre ; changé ailleurs entre-temps, il garde le reste. S'il ne cite plus `from`, il n'y a rien à faire. */
async function attachRunsheet(call: CopyCall, projectId: string, id: string, from: string, to: string): Promise<void> {
  const sheet = ((await call('runsheet.list', { projectId, itemId: from })) as Runsheet[]).find((r) => r.id === id);
  if (sheet) await call('runsheet.update', { id, rev: sheet.rev, title: sheet.title, startAt: sheet.startAt, notes: sheet.notes, itemId: to });
}

async function writeLists(call: CopyCall, itemId: string, plan: MergePlan, did: (method: string, params: Record<string, unknown>) => void): Promise<void> {
  for (const list of plan.lists) {
    for (const id of list.tick) {
      await call('checklist.toggle', { id, done: true });
      did('checklist.toggle', { id, done: false });
    }
    for (const { id, assignee, dueOn, was } of list.fill) {
      await call('checklist.setDetails', { id, assignee, dueOn });
      did('checklist.setDetails', { id, ...was });
    }
    let listId = list.into;
    if (listId === null) {
      const before = new Set(((await call('checklist.list', { itemId })) as Checklist).lists.map((l) => l.id));
      const made = ((await call('checklist.addList', { itemId, title: list.title })) as Checklist).lists.find((l) => !before.has(l.id));
      if (!made) throw new Error('La liste à cocher n’a pas pu être reprise.');
      listId = made.id;
      did('checklist.removeList', { id: listId });
    }
    for (const entry of list.add) {
      const before = new Set(((await call('checklist.list', { itemId })) as Checklist).entries.map((e) => e.id));
      const made = ((await call('checklist.add', { itemId, text: entry.text, listId })) as Checklist).entries.find((e) => !before.has(e.id));
      if (!made) throw new Error('Une case à cocher n’a pas pu être reprise.');
      if (list.into !== null) did('checklist.remove', { id: made.id });
      if (entry.assignee !== null || entry.dueOn !== null) await call('checklist.setDetails', { id: made.id, assignee: entry.assignee, dueOn: entry.dueOn });
      if (entry.convertedItemId !== null) await call('checklist.markConverted', { id: made.id, itemId: entry.convertedItemId });
      if (entry.done) await call('checklist.toggle', { id: made.id, done: true });
    }
  }
}

/**
 * Défait une fusion. Refusé dès que l'un des éléments touchés a changé depuis, ou qu'un fichier repris a été modifié. Les copies de pièces partent en
 * dernier, une fois l'autre élément revenu avec les siennes ; rend le nombre de celles qui n'ont pas pu être retirées.
 */
export async function undoMerge(call: CopyCall, atomic: Atomic<CopyCall>, done: MergeDone): Promise<number> {
  await atomic(async (inBatch) => {
    const changed = await changedSince(inBatch, { projectId: done.projectId, lastSeq: done.lastSeq, items: done.touched });
    if (changed) throw new Error(`${changed.ref} a changé depuis : la fusion ne s’annule plus. ${done.drop.ref} reste dans la corbeille.`);
    if (done.fileIds.length > 0) {
      const { files } = (await inBatch('cardfile.list', { itemId: done.keep.id })) as CardFileList;
      const edited = files.find((f) => done.fileIds.includes(f.id) && f.state !== 'available');
      if (edited) throw new Error(`La pièce jointe « ${edited.fileName} » a changé depuis : la fusion ne s’annule plus. ${done.drop.ref} reste dans la corbeille.`);
    }
    for (const step of done.undo) {
      if (step.method === 'runsheet.update') await attachRunsheet(inBatch, done.projectId, step.params.id as string, done.keep.id, done.drop.id);
      else if (step.method === 'bookings.save') await moveBooking(inBatch, step.params.id as string, { projectId: done.projectId, itemId: done.keep.id }, { projectId: done.projectId, itemId: done.drop.id });
      else if (isMarkStep(step.method)) await takeMark(inBatch, step);
      else await inBatch(step.method, step.rev ? { ...step.params, rev: (await getItem(inBatch, step.params.id as string)).rev, ...(step.method === 'items.update' ? { undo: true } : {}) } : step.params);
    }
  }).catch(readable);
  return removeFiles(call, done.fileIds);
}
