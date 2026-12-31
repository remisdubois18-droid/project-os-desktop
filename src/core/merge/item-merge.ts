/**
 * Fusionner deux éléments en double (D-681 ; UC-16) : **règles pures**. L'un est gardé, l'autre part à la corbeille ; ce que l'élément gardé n'a pas
 * lui vient de l'autre. Deux valeurs différentes : la personne choisit. Rien n'est deviné, et ce qui ne suit pas est rendu pour être dit **avant** le
 * clic. Le statut, l'avancement et l'historique de l'élément gardé ne changent pas.
 */
import { moneyPlans, vatMarks } from '../vat';
import type { AssignmentPart } from '../contracts/api/resources';
import type { CardFile } from '../contracts/api/cardfiles';
import type { ChecklistEntry, ChecklistList } from '../contracts/api/checklists';
import type { CommentRecord } from '../contracts/api/comments';
import type { FieldValue, FieldValues, Item, Link } from '../contracts/entities';
import type { FieldDef, MethodDefinition } from '../contracts/method';
import { cardHasDoneBox } from '../domain/board-done';
import { characterCount, COMMENT_TEXT_MAX, commentGroups } from '../domain/card-notes';
import { formatDateFr } from '../domain/dates';
import { isEmpty } from '../domain/empty';
import { clearDependents, dependentIssues } from '../domain/field-rules';
import { displayValue, type ItemNames } from '../domain/fields';
import { findType } from '../domain/method-model';
import { dueKeyOf, startKeyOf } from '../domain/automation-dates';
import { sameHalves } from '../domain/day-halves';
import { schedulingOf, type TaskScheduling } from '../domain/task-constraint';
import { samePauses } from '../domain/task-pauses';
import { foldText } from '../domain/text';
import { FILES_IN_FIELD_MAX, isLinkField, linkedIds, mapLinked, REFERENCES_MAX } from '../domain/link-fields';
import { marksToGive, NO_MARKS, type PersonalMarks } from '../transfer/personal-marks';
import { sharesToWrite, withDescendants, type Share } from '../transfer/project-transfer';

/** Un des deux éléments, avec ce que les autres rubriques gardent pour lui. */
export interface MergeSide {
  item: Item;
  labelIds: readonly string[];
  lists: readonly ChecklistList[];
  comments: readonly CommentRecord[];
  files: readonly CardFile[];
  /** Éléments désignés qui ne peuvent plus l'être : à la corbeille, ou introuvables. L'élément gardé garde les siens ; il n'en reçoit pas. */
  gone?: ReadonlySet<string>;
  parts: readonly AssignmentPart[];
  /** Du temps passé est saisi sur cet élément. */
  hasTime: boolean;
  /** Déroulés heure par heure qui citent cet élément (D-861). */
  runsheetIds: readonly string[];
  /** Réservations de salles et de matériel pour cet élément ; `movable` : la personne peut les changer. */
  bookings: readonly { id: string; movable: boolean }[];
  /** Ce que la personne y a posé pour elle-même : suivi, plan du jour, rappels. */
  marks?: PersonalMarks;
}

export type MergePick = 'keep' | 'drop' | 'both';
export const TITLE_KEY = '$title';
export const PHASE_KEY = '$phase';
const LINK_DEPENDS = 'depends_on';

/** Une action, un risque ou une carte de tableau libre : le reste (réunion, document, décision, budget…) porte un contenu qui ne se réunit pas. */
export function mergeableType(def: MethodDefinition, typeKey: string): boolean {
  const type = findType(def, typeKey);
  if (!type || type.traits.includes('meeting') || type.traits.includes('document')) return false;
  return type.traits.includes('action') || type.traits.includes('risk') || cardHasDoneBox(def, typeKey);
}

export const MERGE_OTHER_TYPE = 'Seuls deux éléments du même type se fusionnent.';
export const MERGE_TYPE = 'Seuls des actions, des risques ou des cartes d’un tableau se fusionnent.';
export const MERGE_BOTH_TIME = 'Les deux éléments ont du temps passé, qui ne change pas d’élément. Corrigez d’abord les temps de l’un des deux.';
export const MERGE_BOTH_EXPECTED = 'Chacun des deux répond à un document attendu de la méthode : ils ne se fusionnent pas.';

/** Pourquoi ces deux éléments ne se fusionnent pas, quel que soit celui qui reste ; `null` : ils le peuvent. */
export function pairRefusal(def: MethodDefinition, a: MergeSide, b: MergeSide): string | null {
  if (a.item.typeKey !== b.item.typeKey) return MERGE_OTHER_TYPE;
  if (!mergeableType(def, a.item.typeKey)) return MERGE_TYPE;
  if (a.hasTime && b.hasTime) return MERGE_BOTH_TIME;
  return a.item.methodElement && b.item.methodElement ? MERGE_BOTH_EXPECTED : null;
}

/** Pourquoi `drop` ne peut pas être celui qui part ; `null` : il le peut. */
export function dropRefusal(items: readonly Item[], keep: MergeSide, drop: MergeSide): string | null {
  if (drop.hasTime) return `${drop.item.ref} a du temps passé, qui ne change pas d’élément : gardez plutôt ${drop.item.ref}.`;
  if (drop.item.methodElement) return `${drop.item.ref} répond à un document attendu de la méthode : gardez plutôt ${drop.item.ref}.`;
  if (withDescendants(items, [drop.item.id]).has(keep.item.id)) return `${keep.item.ref} est rangé sous ${drop.item.ref} : gardez plutôt ${drop.item.ref}.`;
  return null;
}

/** Celui qui reste par défaut : le seul qui le peut, sinon le plus ancien. */
export function defaultKeep(items: readonly Item[], a: MergeSide, b: MergeSide): string {
  const older = a.item.createdAt <= b.item.createdAt ? a : b;
  const other = older === a ? b : a;
  return (dropRefusal(items, older, other) && !dropRefusal(items, other, older) ? other : older).item.id;
}

export interface MergeDifference {
  key: string;
  label: string;
  keep: string;
  drop: string;
  /** Texte long ou liste de choix : les deux valeurs peuvent être gardées ensemble. */
  both: boolean;
}

const sameValue = (a: FieldValue | undefined, b: FieldValue | undefined): boolean =>
  Array.isArray(a) && Array.isArray(b) ? a.length === b.length && [...a].sort().join('\n') === [...b].sort().join('\n') : typeof a === 'string' && typeof b === 'string' ? a.trim() === b.trim() : a === b;
const canJoin = (f: FieldDef): boolean => f.type === 'longtext' || f.type === 'multienum' || f.type === 'people' || f.type === 'references' || f.type === 'file';

/** « Les deux » ne se propose pas au-delà de ce que le champ peut tenir. */
const fits = (f: FieldDef, a: FieldValue, b: FieldValue): boolean =>
  (f.type !== 'references' && f.type !== 'file') || new Set([...linkedIds(a), ...linkedIds(b)]).size <= (f.type === 'file' ? FILES_IN_FIELD_MAX : REFERENCES_MAX);

/** Valeur d'un champ, vide si elle désigne l'un des deux éléments fusionnés : un élément ne se désigne pas lui-même. `gone` : ceux à ne pas reprendre. */
function valueOf(f: FieldDef, side: MergeSide, pair: ReadonlySet<string>, gone?: ReadonlySet<string>): FieldValue {
  const value = side.item.fields[f.key] ?? null;
  return isEmpty(value) ? null : isLinkField(f) ? mapLinked(value, (id) => (pair.has(id) || gone?.has(id) ? null : id)) : value;
}
const ownFields = (def: MethodDefinition, item: Item): FieldDef[] => (findType(def, item.typeKey)?.fields ?? []).filter((f) => !f.formula);
const pairOf = (keep: MergeSide, drop: MergeSide): Set<string> => new Set([keep.item.id, drop.item.id]);

/** Ce que les deux éléments disent différemment, dans l'ordre de la fiche : à la personne de choisir. */
export function mergeDifferences(def: MethodDefinition, keep: MergeSide, drop: MergeSide, names?: ItemNames): MergeDifference[] {
  const pair = pairOf(keep, drop);
  const phase = (key: string | null): string => def.phases.find((p) => p.key === key)?.label ?? key ?? '';
  const out: MergeDifference[] = [];
  if (keep.item.title.trim() !== drop.item.title.trim()) out.push({ key: TITLE_KEY, label: 'Titre', keep: keep.item.title, drop: drop.item.title, both: false });
  for (const f of ownFields(def, keep.item)) {
    const [a, b] = [valueOf(f, keep, pair), valueOf(f, drop, pair, drop.gone)];
    if (a === null || b === null || sameValue(a, b)) continue;
    out.push({ key: f.key, label: f.label, keep: displayValue(f, a, names), drop: displayValue(f, b, names), both: canJoin(f) && fits(f, a, b) });
  }
  if (keep.item.phase !== null && drop.item.phase !== null && keep.item.phase !== drop.item.phase) out.push({ key: PHASE_KEY, label: 'Étape', keep: phase(keep.item.phase), drop: phase(drop.item.phase), both: false });
  return out;
}

export interface MergeList {
  title: string;
  /** Liste de l'élément gardé qui reçoit les cases ; `null` : une liste neuve. */
  into: string | null;
  add: { text: string; done: boolean; assignee: string | null; dueOn: string | null; convertedItemId: string | null }[];
  /** Cases de l'élément gardé à cocher : la même case était cochée sur l'autre. */
  tick: string[];
  /** Cases de l'élément gardé dont le responsable ou l'échéance, vides, se remplissent ; `was` : ce qu'elles portaient. */
  fill: { id: string; assignee: string | null; dueOn: string | null; was: { assignee: string | null; dueOn: string | null } }[];
}

export interface MergeLink {
  projectId: string;
  fromId: string;
  toId: string;
  kind: string;
  dependencyType?: string;
  lagDays?: number;
}

export interface MergePlan {
  title: string | null;
  /** Champs à écrire sur l'élément gardé. */
  fields: FieldValues;
  phase: string | null;
  scheduling: TaskScheduling | null;
  labelIds: string[];
  lists: MergeList[];
  comments: CopiedThread[];
  files: { id: string; name: string }[];
  parts: Share[];
  /** Repères personnels que l'élément gardé reçoit. */
  marks: PersonalMarks;
  links: MergeLink[];
  /** Autres éléments qui désignaient celui qui part, et le champ qui le fait. */
  refs: { itemId: string; key: string }[];
  children: string[];
  /** Déroulés à rattacher à l'élément gardé. */
  runsheets: string[];
  /** Réservations à rattacher à l'élément gardé. */
  bookings: string[];
  /** Ce qui ne suivra pas, compté ou nommé. */
  left: { files: string[]; links: number; fields: string[]; other: string[]; runsheets: number; bookings: number };
}

/** Cases de `drop` qui manquent à `keep`. Une liste du même nom se complète ; une case déjà là ne se double pas, et reste cochée si l'une l'était. */
export function mergeLists(keep: readonly ChecklistList[], drop: readonly ChecklistList[], left: string[] = []): MergeList[] {
  const free = [...keep];
  return drop.flatMap((list) => {
    const at = free.findIndex((l) => foldText(l.title) === foldText(list.title));
    const target = at < 0 ? null : free.splice(at, 1)[0]!;
    const known: ChecklistEntry[] = [...(target?.entries ?? [])];
    const tick: string[] = [];
    const fill: MergeList['fill'] = [];
    const add: MergeList['add'] = [];
    for (const e of [...list.entries].sort((a, b) => a.position - b.position)) {
      const n = known.findIndex((k) => foldText(k.text) === foldText(e.text));
      const same = n < 0 ? null : known.splice(n, 1)[0]!;
      if (!same) add.push({ text: e.text, done: e.done, assignee: e.assignee, dueOn: e.dueOn, convertedItemId: e.convertedItemId });
      else {
        if (e.done && !same.done) tick.push(same.id);
        const next = { assignee: same.assignee ?? e.assignee, dueOn: same.dueOn ?? e.dueOn };
        if (next.assignee !== same.assignee || next.dueOn !== same.dueOn) fill.push({ id: same.id, ...next, was: { assignee: same.assignee, dueOn: same.dueOn } });
        const lost = [
          ...(e.assignee !== null && e.assignee !== next.assignee ? [`responsable ${e.assignee}`] : []),
          ...(e.dueOn !== null && e.dueOn !== next.dueOn ? [`échéance ${formatDateFr(e.dueOn)}`] : []),
          ...(e.converted && e.convertedItemId !== same.convertedItemId ? ['la carte créée depuis cette case'] : []),
        ];
        if (lost.length > 0) left.push(`case « ${e.text} » : ${lost.join(', ')}`);
      }
    }
    return target && add.length === 0 && tick.length === 0 && fill.length === 0 ? [] : [{ title: list.title, into: target?.id ?? null, add, tick, fill }];
  });
}

/** « @Nom » recopié ne prévient pas la personne une seconde fois : une espace défait la mention. Une adresse de courriel n'en est pas une. */
const withoutMentions = (text: string): string => text.replace(/(^|[^\p{L}\p{N}_.+-])@(?=\S)/gu, '$1@ ');

/** Un commentaire recopié dit qui l'avait écrit, quand et sur quel élément ; trop long avec cette ligne, il se coupe en deux. */
export function copiedComment(c: Pick<CommentRecord, 'authorName' | 'createdAt' | 'text'>, ref: string, dayOf: (at: string) => string): string[] {
  const head = `${c.authorName}, le ${formatDateFr(dayOf(c.createdAt))}, sur ${ref} :\n`;
  const room = COMMENT_TEXT_MAX - characterCount(head);
  const chars = Array.from(withoutMentions(c.text));
  const out: string[] = [];
  for (let i = 0; i < chars.length; i += room) out.push(head + chars.slice(i, i + room).join('').trim());
  return out;
}

/** Un fil recopié : le premier texte commence le fil, les autres s'y rangent en réponses ; réglé, il le reste (D-1390). */
export interface CopiedThread {
  texts: string[];
  settled: boolean;
}
export function copiedThreads(comments: readonly CommentRecord[], ref: string, dayOf: (at: string) => string): CopiedThread[] {
  return commentGroups(comments)
    .map(({ root, replies }) => ({ texts: [root, ...replies].filter((c) => !c.deletedAt).flatMap((c) => copiedComment(c, ref, dayOf)), settled: root.settled !== undefined }))
    .filter((t) => t.texts.length > 0);
}

/** Liens de `drop` refaits sur `keep` : ni vers lui-même, ni en double, ni en boucle. Le lien d'un autre projet lui appartient : il ne suit pas. */
function mergeLinks(links: readonly Link[], keep: Item, drop: Item): { links: MergeLink[]; left: number; retimed: number } {
  const swap = (id: string): string => (id === drop.id ? keep.id : id);
  const pair = (l: { fromId: string; toId: string; kind: string }): string => [l.fromId, l.toId, l.kind].join('|');
  const timing = (l: Link): string => `${l.dependencyType ?? 'fs'}|${l.lagDays ?? 0}`;
  const known = new Map(links.map((l) => [pair(l), timing(l)]));
  const next = new Map<string, Set<string>>();
  const edge = (from: string, to: string) => next.set(from, (next.get(from) ?? new Set()).add(to));
  for (const l of links) if (l.kind === LINK_DEPENDS && l.fromId !== drop.id && l.toId !== drop.id) edge(l.fromId, l.toId);
  const reaches = (from: string, to: string): boolean => {
    const seen = new Set<string>();
    const stack = [from];
    while (stack.length > 0) {
      const id = stack.pop()!;
      if (id === to) return true;
      if (seen.has(id)) continue;
      seen.add(id);
      stack.push(...(next.get(id) ?? []));
    }
    return false;
  };
  const out: MergeLink[] = [];
  let left = 0;
  let retimed = 0;
  for (const l of links) {
    if (l.fromId !== drop.id && l.toId !== drop.id) continue;
    const made = { fromId: swap(l.fromId), toId: swap(l.toId), kind: l.kind };
    if (made.fromId === made.toId) continue;
    const there = known.get(pair(made));
    if (there !== undefined) {
      if (there !== timing(l)) retimed += 1;
      continue;
    }
    if (l.projectId !== keep.projectId || (l.kind === LINK_DEPENDS && reaches(made.toId, made.fromId))) {
      left += 1;
      continue;
    }
    known.set(pair(made), timing(l));
    if (l.kind === LINK_DEPENDS) edge(made.fromId, made.toId);
    out.push({ projectId: l.projectId, ...made, ...(l.dependencyType ? { dependencyType: l.dependencyType } : {}), ...(l.lagDays ? { lagDays: l.lagDays } : {}) });
  }
  return { links: out, left, retimed };
}

/** Éléments dont les suivantes ont pu devenir trop tôt : l'élément gardé si une de ses dates change, et les deux bouts d'une dépendance reprise (D-635). */
export function replannedBy(def: MethodDefinition, keep: Item, plan: MergePlan): string[] {
  const dates = new Set(ownFields(def, keep).filter((f) => f.type === 'date').map((f) => f.key));
  const moved = Object.keys(plan.fields).some((k) => dates.has(k));
  const links = plan.links.filter((l) => l.kind === LINK_DEPENDS);
  return moved || links.length > 0 ? [...new Set([keep.id, ...links.map((l) => l.toId)])] : [];
}

export interface MergeInput {
  def: MethodDefinition;
  /** Éléments du projet. */
  items: readonly Item[];
  /** Liens du projet, et ceux d'autres projets qui visent les siens. */
  links: readonly Link[];
  keep: MergeSide;
  drop: MergeSide;
  /** Choix de la personne par différence ; absent : la valeur de l'élément gardé. */
  picks: Readonly<Record<string, MergePick>>;
  /** La personne peut écrire les déroulés du projet ; sinon ils restent avec l'élément qui part. */
  canPilot: boolean;
  /** Elle peut partager le travail entre des personnes ; absent : oui. */
  canShare?: boolean;
  /** Jour local d'un instant. */
  dayOf: (at: string) => string;
}

export function planMerge(input: MergeInput): { ok: true; plan: MergePlan } | { ok: false; message: string } {
  const { def, keep, drop, picks } = input;
  const refusal = pairRefusal(def, keep, drop) ?? dropRefusal(input.items, keep, drop);
  if (refusal) return { ok: false, message: refusal };
  const pair = pairOf(keep, drop);
  const defs = ownFields(def, keep.item);
  const fields: FieldValues = {};
  for (const f of defs) {
    const [a, b] = [valueOf(f, keep, pair), valueOf(f, drop, pair, drop.gone)];
    const pick = a === null ? 'drop' : b === null || sameValue(a, b) ? 'keep' : (picks[f.key] ?? 'keep');
    if (pick === 'drop' && b !== null) fields[f.key] = b;
    else if (pick === 'both' && canJoin(f)) fields[f.key] = f.type === 'longtext' ? `${a as string}\n\n${b as string}` : [...new Set([...(a as string[]), ...(b as string[])])];
    // L'élément gardé désignait celui qui part : il ne le désigne plus.
    else if (isLinkField(f) && linkedIds(keep.item.fields[f.key]).some((id) => pair.has(id))) fields[f.key] = a;
  }
  // Des montants repris emportent leur TVA, si aucun montant gardé n'en change de sens (D-1152).
  const money = [...(moneyPlans(def).get(keep.item.typeKey)?.amounts ?? []), ...(moneyPlans(def).get(keep.item.typeKey)?.prices ?? [])];
  if (money.some((k) => k in fields) && money.every((k) => k in fields || isEmpty(keep.item.fields[k]))) Object.assign(fields, vatMarks(drop.item.fields));
  // Une liste qui dépend d'une autre : la valeur venue de l'autre élément ne va pas toujours avec celle qui reste.
  const left: string[] = [];
  const labelOf = (key: string): string => defs.find((f) => f.key === key)?.label ?? key;
  const merged = (): FieldValues => Object.fromEntries(Object.entries({ ...keep.item.fields, ...fields }).filter(([, v]) => !isEmpty(v)));
  // Retirer un choix peut en gêner un autre qui en dépend : de proche en proche.
  for (let issues = dependentIssues(defs, merged(), Object.keys(fields)); issues.length > 0; issues = dependentIssues(defs, merged(), Object.keys(fields)))
    for (const issue of issues) {
      const key = issue.path!.slice('fields.'.length);
      delete fields[key];
      left.push(labelOf(key));
    }
  // Un choix de l'élément gardé qui ne va plus avec la valeur reprise s'efface à l'enregistrement : il est écrit ici, donc dit et remis par « Annuler ».
  const fitted = clearDependents(defs, keep.item.fields, merged(), new Set(Object.keys(fields)));
  for (const [key, value] of Object.entries(merged())) {
    if (key in fields || sameValue(value, fitted[key])) continue;
    fields[key] = fitted[key] ?? null;
    left.push(labelOf(key));
  }
  const other: string[] = [];
  const [mine, theirs] = [schedulingOf(keep.item), schedulingOf(drop.item)];
  // Chaque demi-journée suit la date retenue.
  const datedBy = (key: string | null) => (key !== null && key in fields ? theirs : mine).halves;
  const halves = { start: !!datedBy(startKeyOf(findType(def, keep.item.typeKey)))?.start, end: !!datedBy(dueKeyOf(findType(def, keep.item.typeKey)))?.end };
  const halved = !sameHalves(halves, mine.halves);
  // Les interruptions suivent la fin retenue, qui les compte ; un parent n'en reçoit pas.
  const parent = input.items.some((i) => i.parentId === keep.item.id && !i.deletedAt);
  const dueKey = dueKeyOf(findType(def, keep.item.typeKey));
  const pauses = !parent && dueKey !== null && dueKey in fields ? theirs.pauses : mine.pauses;
  const repaused = !samePauses(pauses, mine.pauses);
  const scheduling: TaskScheduling = { constraint: mine.constraint ?? theirs.constraint, deadline: mine.deadline ?? theirs.deadline, ...(halved ? { halves } : {}), ...(repaused ? { pauses: pauses ?? [] } : {}) };
  if (theirs.constraint && (theirs.constraint.type !== scheduling.constraint!.type || theirs.constraint.date !== scheduling.constraint!.date)) other.push('contrainte de date');
  if (theirs.deadline && theirs.deadline !== scheduling.deadline) other.push(`date limite du ${formatDateFr(theirs.deadline)}`);
  if (theirs.halves && !sameHalves(theirs.halves, halves)) other.push('demi-journée de début ou de fin');
  if ([mine, theirs].some((s) => s.pauses && !samePauses(s.pauses, pauses))) other.push('interruptions de la tâche');
  // Le contenu recopié est celui qui a été enregistré : un fichier modifié à la main ne se recopie pas sans le dire.
  const usable = drop.files.filter((f) => f.contentHere && !f.program && f.state === 'available');
  const links = mergeLinks(input.links, keep.item, drop.item);
  const refKeys = new Map(def.objectTypes.map((t) => [t.key, t.fields.filter(isLinkField).map((f) => f.key)]));
  const live = input.items.filter((i) => !i.deletedAt && !pair.has(i.id));
  const lists = mergeLists(keep.lists, drop.lists, other);
  if (links.retimed > 0) other.push('délai ou type d’une dépendance déjà présente');
  const sameParts = JSON.stringify(keep.parts) === JSON.stringify(drop.parts);
  const parts = keep.parts.length === 0 && input.canShare !== false && drop.parts.every((p) => p.personId !== null) ? sharesToWrite(drop.parts) : [];
  if (drop.parts.length > 0 && parts.length === 0 && !sameParts) other.push('personnes affectées');
  return {
    ok: true,
    plan: {
      title: picks[TITLE_KEY] === 'drop' && drop.item.title !== keep.item.title ? drop.item.title : null,
      fields,
      phase: drop.item.phase !== null && drop.item.phase !== keep.item.phase && (keep.item.phase === null || picks[PHASE_KEY] === 'drop') ? drop.item.phase : null,
      scheduling: halved || repaused || scheduling.constraint !== mine.constraint || scheduling.deadline !== mine.deadline ? scheduling : null,
      labelIds: drop.labelIds.filter((id) => !keep.labelIds.includes(id)),
      lists,
      comments: copiedThreads(drop.comments, drop.item.ref, input.dayOf),
      files: usable.map((f) => ({ id: f.id, name: f.fileName })),
      parts,
      marks: marksToGive(keep.marks ?? NO_MARKS, drop.marks ?? NO_MARKS),
      links: links.links,
      refs: live.flatMap((i) => (refKeys.get(i.typeKey) ?? []).filter((k) => linkedIds(i.fields[k]).includes(drop.item.id)).map((key) => ({ itemId: i.id, key }))),
      runsheets: input.canPilot ? [...drop.runsheetIds] : [],
      bookings: drop.bookings.filter((b) => b.movable).map((b) => b.id),
      children: live.filter((i) => i.parentId === drop.item.id).map((i) => i.id),
      left: { files: drop.files.filter((f) => !usable.includes(f)).map((f) => f.fileName), links: links.left, fields: left, other, runsheets: input.canPilot ? 0 : drop.runsheetIds.length, bookings: drop.bookings.filter((b) => !b.movable).length },
    },
  };
}
