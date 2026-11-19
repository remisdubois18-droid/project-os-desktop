/**
 * « Pour vous » (BAO-21, étape 2 ; UC-16, UC-37, UC-42) : calcul pur, pour la personne de l'écran, à partir des événements
 * d'historique **déjà lus et filtrés par les droits** (`history.list`, genres `item` et `comment`). Rien n'est gardé ni envoyé :
 * seule la marque « vu jusqu'ici » est gardée ailleurs (module `activity`, propre au poste et au compte).
 *
 * Une ligne par :
 * - **mention de moi par un autre** (`core/mentions` : nom exact ou alias confirmé) dans le **dernier état** d'un commentaire : une
 *   mention retirée par modification, ou un commentaire supprimé, ne notifie plus ; la ligne garde l'événement où la mention est
 *   apparue ;
 * - **assignation à moi par un autre** : création d'une action, ou changement d'un de ses champs « personne », vers mon nom
 *   (`designatedOn` : égalité stricte, champs des types qui portent le trait `action`) ; un changement ultérieur vers un autre nom
 *   retire la ligne ;
 * - **commentaire d'un autre sur un élément qui me désigne** au moment du commentaire (même règle).
 * Mes propres gestes sont exclus. « Moi » se reconnaît, pour l'auteur d'un événement, par l'identifiant du compte en équipe et par
 * l'acteur du poste hors équipe (jamais par le seul nom) ; pour une mention, par le compte de la personne mentionnée en équipe et par
 * le nom du profil hors équipe.
 *
 * Rien n'est deviné : une désignation inconnue (création hors de l'horizon lu, aucun changement lu) ne fait pas de ligne ; le type
 * d'un élément dont la création n'est pas lue se déduit de la méthode seulement si **tous** les types qui ont ce champ « personne »
 * portent le trait `action`. Un élément supprimé n'a plus de ligne. Le titre et la référence viennent des événements (dernier titre
 * lu), jamais d'une autre lecture.
 */
import { designatedOn, designationFieldsOf } from '../access/designation';
import type { FieldValues, HistoryEvent } from '../contracts/entities';
import type { MethodDefinition } from '../contracts/method';
import { sameName } from '../domain/workcal-resolve';
import { findMentions, type MentionPerson } from '../mentions';

/** Personne connue de l'écran : nom, alias confirmés, compte de l'équipe (`null` : sans compte, ou hors équipe). */
export interface ActivityPerson extends MentionPerson {
  accountId: string | null;
}

/** La personne de l'écran. */
export interface ActivityMe {
  team: boolean;
  /** Compte courant en équipe ; `null` hors équipe ou sans compte choisi. */
  accountId: string | null;
  /** Acteur du poste hors équipe (identifiant du profil) ; ignoré en équipe. */
  actorId: string | null;
  /** Nom de la personne (compte en équipe, profil hors équipe) : comparé à l'égalité stricte aux champs « personne ». */
  name: string;
}

export interface ActivityProjectInput {
  id: string;
  name: string;
  definition: MethodDefinition;
  /** Événements de `history.list` pour ce projet (n'importe quel ordre). */
  events: readonly HistoryEvent[];
}

export type ActivityKind = 'mention' | 'assigned' | 'comment';

export interface ActivityLine {
  /** Clé stable : `mention:<commentaire>`, `comment:<commentaire>` ou `assigned:<élément>`. */
  key: string;
  kind: ActivityKind;
  projectId: string;
  projectName: string;
  itemId: string;
  ref: string | null;
  title: string | null;
  /** Date et numéro d'ordre de l'événement qui fait la ligne. */
  at: string;
  seq: number;
  /** Nom de l'auteur du geste, tel que l'historique le garde. */
  by: string | null;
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
}

const TEXT_AFTER = 'Texte après';
const record = (v: unknown): Record<string, unknown> | null => (v !== null && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null);
const str = (v: unknown): string | null => (typeof v === 'string' ? v : null);

/** Champs « personne » qui désignent quel que soit le type : portés par au moins un type, et seulement par des types `action`. */
function actionOnlyPersonFields(definition: MethodDefinition): Set<string> {
  const action = new Set<string>();
  const other = new Set<string>();
  for (const type of definition.objectTypes) {
    for (const f of type.fields) {
      if (f.type !== 'person') continue;
      (type.traits.includes('action') ? action : other).add(f.key);
    }
  }
  return new Set([...action].filter((k) => !other.has(k)));
}

export function computeForYou(
  projects: readonly ActivityProjectInput[],
  me: ActivityMe,
  people: readonly ActivityPerson[] | null,
  opts: { since?: string } = {},
): ActivityResult {
  const mentionsUnread = people === null;
  const known = me.team ? me.accountId !== null : me.actorId !== null;
  if (!known) return { lines: [], mentionsUnread };
  const selfId = me.team ? me.accountId : me.actorId;
  const mine = (e: HistoryEvent) => e.actorId !== null && e.actorId === selfId;
  const meIndexes = new Set<number>();
  (people ?? []).forEach((p, i) => {
    if (me.team ? p.accountId !== null && p.accountId === me.accountId : sameName(p.name, me.name)) meIndexes.add(i);
  });
  const mentionsMe = (text: string | null) => text !== null && people !== null && findMentions(text, people).some((m) => meIndexes.has(m.person));

  const lines: ActivityLine[] = [];
  for (const project of projects) {
    const designation = designationFieldsOf(project.definition);
    const fallback = actionOnlyPersonFields(project.definition);
    const items = new Map<string, ItemState>();
    const comments = new Map<string, CommentState>();
    const item = (id: string): ItemState => {
      let s = items.get(id);
      if (!s) items.set(id, (s = { typeKey: null, fields: {}, ref: null, title: null, deleted: false, assigned: null }));
      return s;
    };
    /** L'élément me désigne-t-il ? `null` : inconnu (aucune valeur lue d'un champ qui désigne). */
    const designates = (s: ItemState): boolean | null => {
      if (me.name === '') return false;
      if (s.typeKey !== null) {
        const keys = designation.get(s.typeKey);
        if (!keys) return false;
        if (!keys.some((k) => Object.prototype.hasOwnProperty.call(s.fields, k))) return null;
        return designatedOn({ typeKey: s.typeKey, subject: { fields: s.fields as FieldValues } }, me.name, project.definition);
      }
      const keys = Object.keys(s.fields).filter((k) => fallback.has(k));
      if (keys.length === 0) return null;
      return keys.some((k) => {
        const v = s.fields[k];
        return Array.isArray(v) ? v.includes(me.name) : v === me.name;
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
        } else if (e.action === 'updated') {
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
      if (e.entityKind !== 'comment' || !data) continue;
      const commentId = str(data.commentId);
      if (!commentId) continue;
      const s = item(e.entityId);
      s.ref = str(data.ref) ?? s.ref;
      s.title = str(data.title) ?? s.title;
      let c = comments.get(commentId);
      if (e.action === 'comment.added') {
        c = { itemId: e.entityId, text: str(data[TEXT_AFTER]), mine: mine(e), mentionSince: null, onMine: null };
        comments.set(commentId, c);
        if (!c.mine && designates(s) === true) c.onMine = e;
      } else if (!c) {
        // Ajout hors de l'horizon lu : l'auteur est celui de la modification (seul l'auteur modifie ou supprime).
        c = { itemId: e.entityId, text: null, mine: mine(e), mentionSince: null, onMine: null };
        comments.set(commentId, c);
      }
      if (e.action === 'comment.edited') c.text = str(data[TEXT_AFTER]);
      else if (e.action === 'comment.removed') c.text = null;
      if (c.mine) continue;
      if (mentionsMe(c.text)) c.mentionSince ??= e;
      else c.mentionSince = null;
    }

    const since = opts.since;
    const push = (kind: ActivityKind, key: string, itemId: string, e: HistoryEvent) => {
      if (since !== undefined && e.at < since) return;
      const s = items.get(itemId)!;
      lines.push({ key, kind, projectId: project.id, projectName: project.name, itemId, ref: s.ref, title: s.title, at: e.at, seq: e.seq, by: e.actorName });
    };
    for (const [id, s] of items) if (!s.deleted && s.assigned) push('assigned', `assigned:${id}`, id, s.assigned);
    for (const [id, c] of comments) {
      if (c.mine || c.text === null || items.get(c.itemId)!.deleted) continue;
      if (c.mentionSince) push('mention', `mention:${id}`, c.itemId, c.mentionSince);
      else if (c.onMine) push('comment', `comment:${id}`, c.itemId, c.onMine);
    }
  }
  lines.sort((a, b) => b.seq - a.seq || a.key.localeCompare(b.key));
  return { lines, mentionsUnread };
}

/** Lignes au-delà de la marque « vu jusqu'ici » (`null` : rien n'a jamais été marqué vu). */
export function unseenCount(lines: readonly ActivityLine[], mark: number | null): number {
  return mark === null ? lines.length : lines.filter((l) => l.seq > mark).length;
}
