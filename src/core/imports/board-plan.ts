/**
 * Reprise d'un tableau entier (D-1530 à D-1532) : ce que chaque carte lue devient dans la méthode du projet. Fonctions pures, sans écriture.
 * Rien n'est perdu sans être dit : ce qui n'a pas de champ part dans un commentaire de l'élément (`leftovers`), ce qui dépasse une borne
 * est coupé et signalé.
 */
import type { FieldValues } from '../contracts/entities';
import type { FieldDef, MethodDefinition, ObjectTypeDef, WorkflowDef } from '../contracts/method';
import { CHECKLIST_MAX_ENTRIES, CHECKLIST_TEXT_MAX } from '../contracts/api/checklists';
import { CASE_ASSIGNEE_MAX } from '../domain/checklist-cases';
import { CHECKLIST_LIST_TITLE_MAX, CHECKLIST_MAX_LISTS } from '../domain/checklist-lists';
import { characterCount, COMMENT_MAX_PER_ITEM, COMMENT_TEXT_MAX } from '../domain/card-notes';
import { formatDateFr, isIsoDate } from '../domain/dates';
import { LONGTEXT_MAX } from '../domain/fields';
import { LABEL_NAME_MAX, LABELS_PER_CARD_MAX } from '../domain/labels';
import { boardTypes } from '../domain/project-boards';
import { cutText, foldText } from '../domain/text';
import { dueKey } from '../domain/work-due';
import { BOARD_TOOLS, type SourceBoard, type SourceCard, type SourceChecklist, type SourceComment } from './board-source';
import { autoMatch, normalizeLabel } from './convert';

export const BOARD_TITLE_MAX = 500;
/** Statut d'une carte sans correspondance : celui que la méthode donne à un élément neuf. */
export const START_STATE = '';

/* -------------------------------------------------------------------------------------------- Type et statuts */

/** Types où ranger des cartes : ceux qui vont dans un tableau et se suivent comme une tâche ; à défaut, tous ceux qui vont dans un tableau. */
export function boardCardTypes(def: MethodDefinition): ObjectTypeDef[] {
  const all = boardTypes(def).filter((t) => !t.traits.includes('document') && !t.traits.includes('meeting'));
  const tasks = all.filter((t) => t.traits.includes('action'));
  return tasks.length ? tasks : all;
}

const TODO = new Set(['a faire', 'to do', 'todo', 'backlog', 'idees', 'ideas', 'nouveau', 'new', 'a venir', 'a planifier', 'not started', 'non demarree', 'non commencee', 'open', 'ouvert']);
const DOING = new Set(['en cours', 'doing', 'in progress', 'wip', 'cette semaine', 'aujourd hui', 'this week', 'today', 'started']);
const DONE = new Set(['fait', 'faite', 'faits', 'done', 'termine', 'terminee', 'termines', 'terminees', 'fini', 'finie', 'finis', 'completed', 'complete', 'closed', 'clos', 'cloture', 'livre', 'livree', 'valide', 'validee']);
const WAITING = new Set(['en attente', 'bloque', 'bloquee', 'bloques', 'blocked', 'waiting', 'on hold', 'suspendu', 'suspendue', 'a debloquer']);

/** Statut proposé pour une colonne ou un avancement ; `START_STATE` : aucun nom proche dans la méthode. */
export function suggestState(workflow: WorkflowDef | undefined, name: string): string {
  if (!workflow) return START_STATE;
  const direct = autoMatch(workflow.states.map((s) => ({ key: s.key, label: s.label })), name);
  if (direct) return direct;
  const word = normalizeLabel(name);
  const active = workflow.states.filter((s) => s.category === 'active');
  const waiting = active.find((s) => s.blocked === true || /attente|bloque|suspen/.test(normalizeLabel(s.label)));
  if (TODO.has(word)) return workflow.states.find((s) => s.category === 'todo')?.key ?? START_STATE;
  if (DOING.has(word)) return active.find((s) => s !== waiting)?.key ?? START_STATE;
  if (WAITING.has(word)) return waiting?.key ?? START_STATE;
  if (DONE.has(word)) return doneState(workflow) ?? START_STATE;
  return START_STATE;
}

export const doneState = (workflow: WorkflowDef | undefined): string | null => workflow?.states.find((s) => s.category === 'done')?.key ?? null;

/* ---------------------------------------------------------------------------------------------------- Champs */

export interface CardFields {
  due: FieldDef | null;
  start: FieldDef | null;
  assignee: FieldDef | null;
  /** Champ à plusieurs personnes, autre que le responsable, qui accueille les autres membres. */
  others: FieldDef | null;
  description: FieldDef | null;
  priority: FieldDef | null;
}
export function cardFields(def: MethodDefinition, type: ObjectTypeDef): CardFields {
  const field = (key: string | undefined, kinds: readonly string[]): FieldDef | null => type.fields.find((f) => f.key === key && kinds.includes(f.type) && !f.formula) ?? null;
  const assignee = field(type.roles?.assignee, ['person', 'people']);
  const others = type.fields.find((f) => f.type === 'people' && f !== assignee && !f.formula && /particip|membre|contribu|interven|equipe/.test(foldText(f.label))) ?? null;
  return { due: field(dueKey(def, type.key), ['date']), start: field(type.roles?.start, ['date']), assignee, others, description: field(type.roles?.description, ['longtext']), priority: field(type.roles?.priority, ['enum']) };
}

/** Du plus proche au plus lointain ; le premier nom trouvé parmi les options l'emporte. */
const PRIORITY_NAMES: Record<string, readonly string[]> = {
  urgente: ['urgente', 'urgent', 'critique', 'tres haute', 'haute', 'elevee', 'forte'],
  importante: ['importante', 'important', 'haute', 'elevee', 'forte'],
  moyenne: ['moyenne', 'normale', 'standard'],
  faible: ['faible', 'basse', 'de fond'],
};
/** Option de priorité, et si elle dit la même chose que l'outil. */
export function matchPriority(field: FieldDef | null, raw: string): { key: string; same: boolean } | null {
  const options = (field?.options ?? []).map((o) => ({ key: o.key, label: o.label }));
  const direct = autoMatch(options, raw);
  if (direct) return { key: direct, same: true };
  const word = normalizeLabel(raw);
  const names = Object.hasOwn(PRIORITY_NAMES, word) ? PRIORITY_NAMES[word]! : [];
  for (const name of names) {
    const option = options.find((o) => normalizeLabel(o.label) === name);
    if (option) return { key: option.key, same: normalizeLabel(raw) !== 'urgente' || !['haute', 'elevee', 'forte'].includes(name) };
  }
  return null;
}

/* ------------------------------------------------------------------------------------------------- Une carte */

export interface CardPlan {
  title: string;
  fields: FieldValues;
  /** Clés des étiquettes à poser, dans la limite d'une carte. */
  labels: string[];
  checklists: SourceChecklist[];
  comments: string[];
}

export interface PlanCardInput {
  board: SourceBoard;
  fields: CardFields;
  /** Nom à enregistrer pour chaque personne du fichier ; absent ou vide : pas reprise dans un champ. */
  people: ReadonlyMap<string, string>;
  /** Étiquettes que la carte peut encore porter. */
  labelRoom: number;
  /** Étiquettes reprises (les autres dépassent la borne du projet). */
  labels: ReadonlySet<string>;
  timeZone: string;
}

/** Commentaires réservés à ce qui n'a pas de champ. */
const LEFTOVER_COMMENTS = 50;

/** Ce qu'une carte écrit. `leftovers` finit dans un seul commentaire, « Repris de Trello » ou « Repris de Planner ». */
export function planCard(read: SourceCard, p: PlanCardInput): CardPlan {
  const tool = BOARD_TOOLS[p.board.tool].label;
  const left: string[] = [];
  // Une date hors du calendrier ferait refuser la carte entière.
  const day = (raw: string | null, what: string): string | null => {
    if (raw === null || isIsoDate(raw)) return raw;
    left.push(`${what} hors du calendrier : ${raw}`);
    return null;
  };
  const card = { ...read, start: day(read.start, 'Début'), due: day(read.due, 'Échéance') };
  const fields: FieldValues = {};

  const title = card.title === '' ? 'Sans titre' : cutText(card.title, BOARD_TITLE_MAX);
  if (card.title.length > BOARD_TITLE_MAX) left.push(`Titre entier : ${card.title}`);

  if (card.description) {
    if (p.fields.description) {
      fields[p.fields.description.key] = cutText(card.description, LONGTEXT_MAX);
      if (card.description.length > LONGTEXT_MAX) left.push(`Suite de la description : ${card.description.slice(LONGTEXT_MAX - 1)}`);
    } else left.push(`Description : ${card.description}`);
  }
  // Un début après l'échéance serait refusé par la méthode : l'échéance l'emporte.
  const swapped = card.start !== null && card.due !== null && card.start > card.due;
  if (card.due) {
    if (p.fields.due) fields[p.fields.due.key] = card.due;
    else left.push(`Échéance : ${formatDateFr(card.due)}`);
  }
  if (card.start) {
    if (p.fields.start && !swapped) fields[p.fields.start.key] = card.start;
    else left.push(`Début : ${formatDateFr(card.start)}${swapped ? ', après l’échéance' : ''}`);
  }
  if (card.priority) {
    const match = matchPriority(p.fields.priority, card.priority);
    if (match) fields[p.fields.priority!.key] = match.key;
    if (!match?.same) left.push(`Priorité : ${card.priority}`);
  }

  // Une personne écartée ou sans champ reste écrite sous le nom du fichier.
  const known = card.people.flatMap((raw) => {
    const name = p.people.get(raw);
    return name ? [{ raw, name }] : [];
  });
  const placed = new Set<string>();
  const { assignee, others } = p.fields;
  if (assignee?.type === 'people') {
    const all = listable(known);
    if (all.length) fields[assignee.key] = [...new Set(all.map((x) => x.name))];
    for (const x of all) placed.add(x.raw);
  } else if (assignee && known[0]) {
    fields[assignee.key] = known[0].name;
    placed.add(known[0].raw);
  }
  if (others) {
    const rest = listable(known.filter((x) => !placed.has(x.raw)));
    if (rest.length) fields[others.key] = [...new Set(rest.map((x) => x.name))];
    for (const x of rest) placed.add(x.raw);
  }
  const unplaced = card.people.filter((raw) => !placed.has(raw));
  if (unplaced.length) left.push(`${placed.size ? 'Aussi sur cette carte' : 'Sur cette carte'} : ${unplaced.join(', ')}`);

  const wanted = card.labels.filter((k) => p.labels.has(k));
  const labels = wanted.slice(0, Math.max(0, Math.min(p.labelRoom, LABELS_PER_CARD_MAX)));
  const dropped = card.labels.filter((k) => !labels.includes(k)).map((k) => p.board.labels.find((l) => l.key === k)?.name ?? '').filter(Boolean);
  if (dropped.length) left.push(`Autres étiquettes : ${dropped.join(', ')}`);

  const checklists = planChecklists(card.checklists, p.people, left);
  const comments = card.comments.flatMap((c) => commentTexts(c, tool, p.timeZone));
  const kept = comments.slice(Math.max(0, comments.length - (COMMENT_MAX_PER_ITEM - LEFTOVER_COMMENTS)));
  if (kept.length < comments.length) left.push(`${comments.length - kept.length} commentaires plus anciens ne tiennent pas ici : un élément en porte ${COMMENT_MAX_PER_ITEM} au plus`);
  left.push(...card.extras);
  const last = left.length ? pieces(left.map((l) => `- ${l}`).join('\n'), `Repris de ${tool} :\n`) : [];
  if (last.length > LEFTOVER_COMMENTS) last.splice(LEFTOVER_COMMENTS - 1, last.length, `Repris de ${tool} : la suite, trop longue, est restée dans le fichier d’origine.`);
  return { title, fields, labels, checklists, comments: [...kept, ...last] };
}

/** Un nom où un signe sépare deux personnes ne va pas dans une liste de personnes (D-613). */
const listable = <T extends { name: string }>(people: readonly T[]): T[] => people.filter((x) => !/[,;|]|\s\/\s/.test(x.name));

function planChecklists(lists: readonly SourceChecklist[], people: ReadonlyMap<string, string>, left: string[]): SourceChecklist[] {
  const out: SourceChecklist[] = [];
  let room = CHECKLIST_MAX_ENTRIES;
  for (const l of lists) {
    const entries = l.entries.slice(0, out.length < CHECKLIST_MAX_LISTS ? room : 0);
    const over = l.entries.slice(entries.length);
    if (over.length) left.push(`Cases qui ne tenaient pas dans « ${l.title} » : ${over.map((e) => `${e.done ? '[x]' : '[ ]'} ${e.text}`).join(' ; ')}`);
    if (out.length >= CHECKLIST_MAX_LISTS) continue;
    room -= entries.length;
    if (l.title.length > CHECKLIST_LIST_TITLE_MAX) left.push(`Titre entier de la liste : ${l.title}`);
    out.push({
      title: cutText(l.title, CHECKLIST_LIST_TITLE_MAX),
      entries: entries.map((e) => {
        if (e.text.length > CHECKLIST_TEXT_MAX) left.push(`Texte entier de la case : ${e.text}`);
        const name = e.assignee === null ? undefined : people.get(e.assignee);
        if (e.assignee !== null && !name) left.push(`Case « ${cutText(e.text, 80)} » confiée à ${e.assignee}`);
        if (e.due !== null && !isIsoDate(e.due)) left.push(`Échéance hors du calendrier pour la case « ${cutText(e.text, 80)} » : ${e.due}`);
        return { ...e, due: isIsoDate(e.due) ? e.due : null, text: cutText(e.text, CHECKLIST_TEXT_MAX), assignee: name && name.length <= CASE_ASSIGNEE_MAX ? name : null };
      }),
    });
  }
  return out;
}

/** « Camille Martin, le 12/03/2026 à 14:05, dans Trello : » : l'auteur et l'heure d'origine restent lisibles, le commentaire étant écrit ici par une autre personne. */
function commentTexts(c: SourceComment, tool: string, timeZone: string): string[] {
  return pieces(c.text, `${cutText(c.author, 200)}${c.at ? `, le ${moment(c.at, timeZone)}` : ''}, dans ${tool} :\n`);
}

function moment(at: string, timeZone: string): string {
  const parts = new Intl.DateTimeFormat('fr-FR', { timeZone, day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(at));
  const get = (k: string): string => parts.find((p) => p.type === k)?.value ?? '';
  return `${get('day')}/${get('month')}/${get('year')} à ${get('hour')}:${get('minute')}`;
}

/** Texte trop long pour un commentaire : coupé en plusieurs, chacun sous le même en-tête. */
function pieces(text: string, head: string): string[] {
  const max = COMMENT_TEXT_MAX - characterCount(head);
  const chars = Array.from(text);
  if (chars.length <= max) return [head + text];
  const out: string[] = [];
  for (let at = 0; at < chars.length; ) {
    let end = Math.min(at + max, chars.length);
    if (end < chars.length) {
      const cut = Math.max(chars.lastIndexOf('\n', end), chars.lastIndexOf(' ', end));
      if (cut > at + max / 2) end = cut;
    }
    const part = chars.slice(at, end).join('').trim();
    if (part) out.push(head + part);
    at = end;
  }
  return out;
}

/** Nom d'étiquette dans la borne du projet. */
export const boardLabelName = (name: string): string => Array.from(name).slice(0, LABEL_NAME_MAX).join('').trim();
