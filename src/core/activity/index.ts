/**
 * « Pour vous » (BAO-21 ; UC-16, UC-37, UC-42) : calcul pur, pour la personne de l'écran, à partir d'événements déjà lus
 * (`history.list`). « Moi » est l'acteur du poste pour l'auteur d'un geste, le nom de la personne pour une mention ou une
 * désignation. Rien n'est deviné : une désignation ou un circuit dont le début n'est pas lu ne fait aucune ligne.
 */
import { UUID_PATTERN } from '../domain/ids';
import { withProjectCode } from '../domain/qualified-ref';
import { designatedOn, designationFieldsOf } from '../people/designation';
import type { FieldValues, HistoryEvent } from '../contracts/entities';
import type { MethodDefinition } from '../contracts/method';
import { VISA_VERDICTS, type VisaVerdict } from '../doc-reviews';
import { sameName } from '../domain/workcal-resolve';
import { findMentions, type MentionPerson } from '../mentions';
import { isPersonField } from '../domain/fields';

/** La personne de l'écran. */
export interface ActivityMe {
  /** Acteur du poste (identifiant du profil). */
  actorId: string;
  /** Nom de la personne : comparé à l'égalité stricte aux champs « personne ». */
  name: string;
  /** Autres écritures de sa fiche : une personne renommée ou fusionnée était déjà désignée sous son ancien nom. */
  otherNames?: readonly string[];
  /** Fin des identifiants faits par ses ordinateurs, dans une équipe (D-540) : ses gestes faits ailleurs sont aussi les siens. */
  ownMarks?: readonly string[];
}

export interface ActivityProjectInput {
  id: string;
  name: string;
  code?: string | null;
  definition: MethodDefinition;
  /** Événements de `history.list` pour ce projet (n'importe quel ordre). */
  events: readonly HistoryEvent[];
}

export type ActivityKind = 'mention' | 'assigned' | 'comment' | 'reply' | 'visa_given' | 'visa_changed';

export interface ActivityLine {
  /** Clé stable : `mention:<commentaire>`, `comment:<commentaire>`, `reply:<réponse>`, `assigned:<élément>` ou `visa:<circuit>:<relecteur>`. */
  key: string;
  kind: ActivityKind;
  projectId: string;
  projectName: string;
  /** Code du projet, absent s'il n'en a pas (RCD-19). */
  projectCode?: string;
  itemId: string;
  ref: string | null;
  title: string | null;
  /** Date et numéro d'ordre de l'événement qui fait la ligne. */
  at: string;
  seq: number;
  /** Nom de l'auteur du geste, tel que l'historique le garde. */
  by: string | null;
  /** Lignes d'un circuit de visa : version numérotée visée. */
  version?: number;
  /** Visa reçu et inscrit par `by` : le relecteur qui l'a donné. Absent : `by` a donné le sien. */
  receivedFrom?: string;
  /** Réponse au commentaire d'une autre personne, auquel j'ai répondu aussi. Absent : le commentaire est de moi. */
  alsoReplied?: true;
  /** Lignes « visa posé » et « visa changé » : le visa en place. */
  verdict?: VisaVerdict;
}

export interface ActivityResult {
  /** Du plus récent au plus ancien. */
  lines: ActivityLine[];
  /** Liste des personnes non lue : aucune mention n'a été comptée (l'écran le dit). */
  mentionsUnread: boolean;
}

interface ItemState {
  typeKey: string | null;
  fields: Record<string, unknown>;
  ref: string | null;
  title: string | null;
  deleted: boolean;
  assigned: HistoryEvent | null;
}

interface CommentState {
  itemId: string;
  text: string | null;
  mine: boolean;
  mentionSince: HistoryEvent | null;
  onMine: HistoryEvent | null;
  /** Réponse d'une autre personne à l'un de mes commentaires, ou à un commentaire auquel j'ai répondu (D-1390). */
  replied: HistoryEvent | null;
  toMine: boolean;
}

/** Circuit de visa tel que les événements lus le décrivent. */
interface CircuitState {
  itemId: string;
  openedByMe: boolean;
  version: number | null;
  ended: 'closed' | 'withdrawn' | null;
  /** Dernier visa d'un autre, par relecteur (identifiant écrit par une ancienne version, sinon nom). */
  visas: Map<string, { event: HistoryEvent; kind: 'visa_given' | 'visa_changed'; verdict: VisaVerdict; receivedFrom?: string }>;
}

const REVIEW_KIND = 'document_review';
const verdictOf = (v: unknown): VisaVerdict | null => ((VISA_VERDICTS as readonly unknown[]).includes(v) ? (v as VisaVerdict) : null);

const TEXT_AFTER = 'Texte après';
const record = (v: unknown): Record<string, unknown> | null => (v !== null && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null);
const str = (v: unknown): string | null => (typeof v === 'string' ? v : null);

/** Champs « personne » qui désignent quel que soit le type : portés par au moins un type, et seulement par des types `action`. */
function actionOnlyPersonFields(definition: MethodDefinition): Set<string> {
  const action = new Set<string>();
  const other = new Set<string>();
  for (const type of definition.objectTypes) {
    for (const f of type.fields) {
      if (!isPersonField(f)) continue;
      (type.traits.includes('action') ? action : other).add(f.key);
    }
  }
  return new Set([...action].filter((k) => !other.has(k)));
}

export function computeForYou(
  projects: readonly ActivityProjectInput[],
  me: ActivityMe,
  people: readonly MentionPerson[] | null,
  opts: { since?: string } = {},
): ActivityResult {
  const mentionsUnread = people === null;
  // Un profil qui a fait un geste sur un de ses ordinateurs est le sien : ses gestes d'avant l'équipe, sans marque, sont reconnus aussi.
  const marks = me.ownMarks ?? [];
  const actors = new Set<string | null>([me.actorId]);
  if (marks.length > 0) for (const { events } of projects) for (const e of events) if (e.actorId !== null && UUID_PATTERN.test(e.actorId) && marks.some((mark) => e.id.endsWith(mark))) actors.add(e.actorId);
  const mine = (e: HistoryEvent) => actors.has(e.actorId);
  const myNames = [me.name, ...(me.otherNames ?? [])].filter((n) => n !== '');
  const meIndexes = new Set<number>();
  (people ?? []).forEach((p, i) => {
    if (sameName(p.name, me.name)) meIndexes.add(i);
  });
  const mentionsMe = (text: string | null) => text !== null && people !== null && findMentions(text, people).some((m) => meIndexes.has(m.person));

  const lines: ActivityLine[] = [];
  for (const project of projects) {
    const designation = designationFieldsOf(project.definition);
    const fallback = actionOnlyPersonFields(project.definition);
    const items = new Map<string, ItemState>();
    const comments = new Map<string, CommentState>();
    const circuits = new Map<string, CircuitState>();
    const item = (id: string): ItemState => {
      let s = items.get(id);
      if (!s) items.set(id, (s = { typeKey: null, fields: {}, ref: null, title: null, deleted: false, assigned: null }));
      return s;
    };
    /** L'élément me désigne-t-il ? `null` : inconnu (aucune valeur lue d'un champ qui désigne). */
    const designates = (s: ItemState): boolean | null => {
      if (s.typeKey !== null) {
        const keys = designation.get(s.typeKey);
        if (!keys) return false;
        if (!keys.some((k) => Object.prototype.hasOwnProperty.call(s.fields, k))) return null;
        return myNames.some((name) => designatedOn({ typeKey: s.typeKey!, subject: { fields: s.fields as FieldValues } }, name, project.definition));
      }
      const keys = Object.keys(s.fields).filter((k) => fallback.has(k));
      if (keys.length === 0) return null;
      return keys.some((k) => {
        const v = s.fields[k];
        return myNames.some((name) => (Array.isArray(v) ? v.includes(name) : v === name));
      });
    };

    const events = [...project.events].sort((a, b) => a.seq - b.seq);
    for (const e of events) {
      const data = record(e.data);
      if (e.entityKind === 'item') {
        const s = item(e.entityId);
        if (data) {
          s.ref = str(data.ref) ?? s.ref;
          s.title = str(data.title) ?? s.title;
        }
        if (e.action === 'created' && data) {
          s.typeKey = str(data.typeKey);
          s.fields = { ...(record(data.fields) ?? {}) };
          s.assigned = designates(s) === true && !mine(e) ? e : null;
        } else if (e.action === 'updated' || e.action === 'transitioned') {
          // Un changement de statut peut aussi remplir des champs, dont le responsable (D-596).
          let touched = false;
          for (const c of e.changes) {
            if (c.field === 'title' && typeof c.after === 'string') s.title = c.after;
            if (!c.field.startsWith('fields.')) continue;
            const k = c.field.slice('fields.'.length);
            if (!Object.prototype.hasOwnProperty.call(s.fields, k)) s.fields[k] = c.before;
            touched = true;
          }
          if (!touched) continue;
          const was = designates(s);
          for (const c of e.changes) if (c.field.startsWith('fields.')) s.fields[c.field.slice('fields.'.length)] = c.after;
          const now = designates(s);
          if (now !== true) s.assigned = null;
          else if (was !== true) s.assigned = mine(e) ? null : e;
        } else if (e.action === 'deleted') s.deleted = true;
        else if (e.action === 'restored') s.deleted = false;
        continue;
      }
      if (e.entityKind === REVIEW_KIND) {
        const circuitId = data ? str(data.circuitId) : null;
        if (!data || !circuitId) continue;
        const s = item(e.entityId);
        s.ref = str(data.ref) ?? s.ref;
        s.title = str(data.title) ?? s.title;
        if (e.action === 'docReview.opened') {
          circuits.set(circuitId, { itemId: e.entityId, openedByMe: mine(e), version: typeof data.version === 'number' ? data.version : null, ended: null, visas: new Map() });
          continue;
        }
        const c = circuits.get(circuitId);
        if (!c) continue;
        if (e.action === 'docReview.closed') c.ended = 'closed';
        else if (e.action === 'docReview.withdrawn') c.ended = 'withdrawn';
        else if (e.action === 'docReview.visaGiven' || e.action === 'docReview.visaChanged' || e.action === 'docReview.visaInscribed') {
          const reviewer = record(data.reviewer);
          const verdict = verdictOf(data.verdict);
          if (!reviewer || !verdict) continue;
          if (c.openedByMe && !mine(e)) c.visas.set(str(reviewer.accountId) ?? `nom:${str(reviewer.name) ?? ''}`, { event: e, kind: e.action === 'docReview.visaChanged' ? 'visa_changed' : 'visa_given', verdict, ...(data.inscribed === true ? { receivedFrom: str(reviewer.name) ?? 'une personne' } : {}) });
        }
        continue;
      }
      if (e.entityKind !== 'comment' || !data) continue;
      const commentId = str(data.commentId);
      if (!commentId) continue;
      const s = item(e.entityId);
      s.ref = str(data.ref) ?? s.ref;
      s.title = str(data.title) ?? s.title;
      // Régler ou rouvrir un fil n'est pas toujours le geste de l'auteur, et ne dit rien de nouveau à lire.
      if (e.action === 'comment.settled' || e.action === 'comment.reopened') continue;
      let c = comments.get(commentId);
      if (e.action === 'comment.added') {
        c = { itemId: e.entityId, text: str(data[TEXT_AFTER]), mine: mine(e), mentionSince: null, onMine: null, replied: null, toMine: false };
        comments.set(commentId, c);
        if (!c.mine && designates(s) === true) c.onMine = e;
        const replyTo = str(data.replyTo);
        if (!c.mine && replyTo !== null) {
          c.toMine = comments.get(replyTo)?.mine === true || actors.has(str(data.replyToAuthor)) || marks.some((mark) => replyTo.endsWith(mark));
          if (c.toMine || (Array.isArray(data.alsoReplied) && data.alsoReplied.some((id) => actors.has(str(id))))) c.replied = e;
        }
      } else if (!c) {
        // Ajout hors de l'horizon lu : l'auteur est celui de la modification (seul l'auteur modifie ou supprime).
        c = { itemId: e.entityId, text: null, mine: mine(e), mentionSince: null, onMine: null, replied: null, toMine: false };
        comments.set(commentId, c);
      }
      if (e.action === 'comment.edited') c.text = str(data[TEXT_AFTER]);
      else if (e.action === 'comment.removed') c.text = null;
      if (c.mine) continue;
      if (mentionsMe(c.text)) c.mentionSince ??= e;
      else c.mentionSince = null;
    }

    const since = opts.since;
    const push = (kind: ActivityKind, key: string, itemId: string, e: HistoryEvent, more: Pick<ActivityLine, 'version' | 'verdict' | 'receivedFrom' | 'alsoReplied'> = {}) => {
      if (since !== undefined && e.at < since) return;
      const s = items.get(itemId)!;
      lines.push({ key, kind, projectId: project.id, projectName: project.name, ...withProjectCode(project), itemId, ref: s.ref, title: s.title, at: e.at, seq: e.seq, by: e.actorName, ...more });
    };
    for (const [id, s] of items) if (!s.deleted && s.assigned) push('assigned', `assigned:${id}`, id, s.assigned);
    for (const [id, c] of comments) {
      if (c.mine || c.text === null || items.get(c.itemId)!.deleted) continue;
      if (c.mentionSince) push('mention', `mention:${id}`, c.itemId, c.mentionSince);
      else if (c.replied) push('reply', `reply:${id}`, c.itemId, c.replied, c.toMine ? {} : { alsoReplied: true });
      else if (c.onMine) push('comment', `comment:${id}`, c.itemId, c.onMine);
    }
    for (const [id, c] of circuits) {
      if (items.get(c.itemId)!.deleted) continue;
      const version = c.version === null ? {} : { version: c.version };
      // Visas posés par d'autres sur ma demande ; un circuit retiré ne dit plus rien.
      if (c.openedByMe && c.ended !== 'withdrawn') for (const [who, v] of c.visas) push(v.kind, `visa:${id}:${who}`, c.itemId, v.event, { ...version, verdict: v.verdict, ...(v.receivedFrom === undefined ? {} : { receivedFrom: v.receivedFrom }) });
    }
  }
  lines.sort((a, b) => b.seq - a.seq || a.key.localeCompare(b.key));
  return { lines, mentionsUnread };
}

/** Lignes au-delà de la marque « vu jusqu'ici » (`null` : rien n'a jamais été marqué vu). */
export function unseenCount(lines: readonly ActivityLine[], mark: number | null): number {
  return mark === null ? lines.length : lines.filter((l) => l.seq > mark).length;
}
