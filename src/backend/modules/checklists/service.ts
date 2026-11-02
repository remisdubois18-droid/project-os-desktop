/**
 * Service des listes à cocher d'une carte (T7a ; P3b pour la liste unique d'origine). Toute écriture : transaction, trace au
 * Journal, identifiants créés par `session.newEntityId()` (imposés au rejeu), **sauf** la liste « par défaut » d'une carte,
 * dont l'identifiant est calculé de la carte (`defaultListId`) : deux postes qui ajoutent la première case en même temps créent
 * la même ligne. Le droit d'écriture sur l'action est contrôlé avant l'appel (catalogue d'accès + `access.ts`) ; le service
 * garde les règles propres : trait `action`, élément non supprimé, projet modifiable.
 *
 * Résumés du Journal (leçon L1) : la référence de la carte seulement, jamais le texte d'une case ni le titre d'une liste ; ces
 * textes sont dans des clés lisibles de `data` (modèle `comments/service.ts`).
 */
import { PosError } from '../../../core/contracts/errors';
import type { Item, Project } from '../../../core/contracts/entities';
import {
  CHECKLIST_MAX_ENTRIES,
  type Checklist,
  type ChecklistCounts,
  type ChecklistEntry,
  type ChecklistList,
} from '../../../core/contracts/api/checklists';
import {
  CHECKLIST_MAX_LISTS,
  DEFAULT_LIST_ACTOR,
  DEFAULT_LIST_TITLE,
  defaultListId,
  groupEntriesByList,
  normalizeListTitle,
} from '../../../core/domain/checklist-lists';
import { newId } from '../../../core/domain/ids';
import { findType } from '../../../core/domain/method-model';
import type { WorkspaceSession } from '../../workspace/session';

/**
 * Position d'une case ou d'une liste ajoutée : une constante, jamais calculée sur l'état du poste. Deux ajouts simultanés sur
 * deux postes sont rejoués dans des ordres différents ; avec `MAX(position) + 1` leurs positions échangeraient, la table
 * divergerait. À position égale l'ordre est celui de l'identifiant (créé par l'origine, imposé au rejeu, ordonné par le
 * temps) : tous les postes rangent les ajouts de la même façon. Un déplacement numérote d'abord toute la liste (1..n) puis
 * échange deux éléments ; les ajouts suivants restent après. La liste par défaut a la position 0 (toujours la première).
 */
const APPEND_POSITION = 1_000_000;
const DEFAULT_LIST_POSITION = 0;

/** Clés lisibles de `data` (la page Journal imprime `data` telle quelle : aucun nom technique). */
const TEXT_BEFORE = 'Texte avant';
const TEXT_AFTER = 'Texte après';
const TITLE_BEFORE = 'Titre avant';
const TITLE_AFTER = 'Titre après';
const CASES_REMOVED = 'Cases retirées';

interface Row {
  id: string;
  item_id: string;
  project_id: string;
  list_id: string | null;
  position: number;
  text: string;
  done: number;
  done_at: string | null;
  done_by: string | null;
  updated_at: string;
  updated_by: string;
}

interface ListRow {
  id: string;
  item_id: string;
  project_id: string;
  position: number;
  title: string;
  updated_at: string;
}

const toEntry = (r: Row, position: number, listId: string): ChecklistEntry => ({
  id: r.id,
  itemId: r.item_id,
  listId,
  position,
  text: r.text,
  done: Number(r.done) === 1,
  doneAt: r.done_at,
  doneBy: r.done_by,
  updatedAt: r.updated_at,
  updatedBy: r.updated_by,
});

export class ChecklistService {
  constructor(private readonly s: WorkspaceSession) {}

  private listRows(itemId: string): ListRow[] {
    return this.s.db.all<ListRow>('SELECT * FROM checklist_lists WHERE item_id = ? ORDER BY position, id', itemId);
  }

  private listRow(id: string): ListRow {
    const row = this.s.db.get<ListRow>('SELECT * FROM checklist_lists WHERE id = ?', id);
    if (!row) throw new PosError('NOT_FOUND', 'Liste introuvable : rouvrez la carte et recommencez.', { id });
    return row;
  }

  private rows(itemId: string): Row[] {
    return this.s.db.all<Row>('SELECT * FROM checklist_items WHERE item_id = ? ORDER BY position, id', itemId);
  }

  private rowsOfList(listId: string): Row[] {
    return this.s.db.all<Row>('SELECT * FROM checklist_items WHERE list_id = ? ORDER BY position, id', listId);
  }

  private row(id: string): Row {
    const row = this.s.db.get<Row>('SELECT * FROM checklist_items WHERE id = ?', id);
    if (!row) throw new PosError('NOT_FOUND', 'Case de la liste à cocher introuvable.', { id });
    return row;
  }

  private build(itemId: string): Checklist {
    const listRows = this.listRows(itemId);
    const all = this.rows(itemId);
    const lists: ChecklistList[] = listRows.map((l, i) => {
      const entries = all.filter((r) => r.list_id === l.id).map((r, k) => toEntry(r, k + 1, l.id));
      return { id: l.id, itemId, position: i + 1, title: l.title, entries, done: entries.filter((e) => e.done).length, total: entries.length };
    });
    const entries = groupEntriesByList(lists, lists.flatMap((l) => l.entries)).flatMap((g) => g.entries);
    return { itemId, lists, entries, done: entries.filter((e) => e.done).length, total: entries.length };
  }

  /** Action concernée : élément existant de trait `action`. La lecture accepte un élément supprimé (consultation). */
  private action(itemId: string): { item: Item; project: Project } {
    const item = this.s.items.get(itemId);
    const project = this.s.projects.get(item.projectId);
    const type = findType(this.s.projects.methodOf(project), item.typeKey);
    if (!type?.traits.includes('action')) throw new PosError('VALIDATION', 'Une liste à cocher se pose sur une action : cet élément n’en est pas une.');
    return { item, project };
  }

  private writable(itemId: string): { item: Item; project: Project } {
    const a = this.action(itemId);
    if (a.item.deletedAt) throw new PosError('IMMUTABLE', 'Cette action a été supprimée : restaurez-la avant de modifier sa liste à cocher.');
    this.s.projects.assertWritable(a.project);
    return a;
  }

  private record(a: { item: Item; project: Project }, action: string, summary: string, checklistId: string, extra: Record<string, unknown> = {}): void {
    this.s.record({
      projectId: a.project.id,
      entityKind: 'checklist',
      entityId: a.item.id,
      action: `checklist.${action}`,
      data: { ref: a.item.ref, title: a.item.title, summary, checklistId, ...extra },
    });
  }

  /** Liste « par défaut » d'une carte sans liste : ligne entièrement déterministe (voir `defaultListId`). */
  private ensureDefaultList(a: { item: Item; project: Project }): ListRow {
    const id = defaultListId(a.item.id);
    const known = this.s.db.get<ListRow>('SELECT * FROM checklist_lists WHERE id = ?', id);
    if (known) return known;
    const at = a.item.createdAt;
    this.s.db.run(
      `INSERT INTO checklist_lists (id, item_id, project_id, position, title, created_at, created_by, updated_at, updated_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      id, a.item.id, a.project.id, DEFAULT_LIST_POSITION, DEFAULT_LIST_TITLE, at, DEFAULT_LIST_ACTOR, at, DEFAULT_LIST_ACTOR,
    );
    return { id, item_id: a.item.id, project_id: a.project.id, position: DEFAULT_LIST_POSITION, title: DEFAULT_LIST_TITLE, updated_at: at };
  }

  /**
   * « Le dernier qui écrit l'emporte » : un rejeu (au point ou chez un autre poste) d'une écriture **absolue** plus ancienne que
   * celle déjà en place ne l'écrase pas. Sans cette garde, deux postes qui posent deux valeurs sur la même ligne en même temps
   * les appliqueraient dans des ordres différents (le poste applique les opérations reçues après les siennes) et divergeraient.
   * L'heure comparée est celle de l'opération d'origine ; à égalité exacte l'ordre d'arrivée décide (limite écrite).
   */
  private olderThanHere(updatedAt: string): boolean {
    return this.s.callInfo().replayed && updatedAt > this.s.now();
  }

  private checkedTitle(raw: string): string {
    const r = normalizeListTitle(raw);
    if (!r.ok) throw new PosError('VALIDATION', r.message, [{ path: 'title', message: r.message }]);
    return r.title;
  }

  list(itemId: string): Checklist {
    this.action(itemId);
    return this.build(itemId);
  }

  /**
   * Progression des cartes d'un projet qui ont au moins une case, **limitée aux cartes que l'appelant peut lire** (décision de
   * lecture d'`items.get` à blanc, sans trace) : ni identifiant ni nombre d'une carte non lisible. Aucune échéance en T7a.
   */
  counts(projectId: string): ChecklistCounts {
    this.s.projects.get(projectId);
    const rows = this.s.db.all<{ item_id: string; done: number; total: number }>(
      'SELECT item_id, SUM(done) AS done, COUNT(*) AS total FROM checklist_items WHERE project_id = ? GROUP BY item_id',
      projectId,
    );
    const operation = { kind: 'checklist' as never, operationId: this.s.callInfo().operationId ?? newId(), accountId: this.s.actor.id, accountName: this.s.actor.name };
    const counts: ChecklistCounts['counts'] = {};
    for (const r of rows) {
      const card = this.s.db.get<{ type_key: string; title: string; state: string | null; fields: string | null }>('SELECT type_key, title, state, fields FROM items WHERE id = ?', r.item_id);
      if (!card) continue;
      let readable = false;
      try {
        let fields: unknown = {};
        try {
          fields = card.fields === null ? {} : JSON.parse(card.fields);
        } catch {
          fields = {};
        }
        readable = this.s.checkServiceWrite({
          operation,
          action: 'update',
          method: 'items.get',
          target: { projectId, typeKey: card.type_key, objectId: r.item_id, subject: { title: card.title, state: card.state, fields: fields as never } },
        }).allowed;
      } catch {
        readable = false;
      }
      if (readable) counts[r.item_id] = { done: Number(r.done), total: Number(r.total), nextDue: null };
    }
    return { projectId, counts };
  }

  add(itemId: string, text: string, listId?: string): Checklist {
    return this.s.tx(() => {
      const a = this.writable(itemId);
      const label = text.trim();
      if (!label) throw new PosError('VALIDATION', 'Le texte de la case est obligatoire.', [{ path: 'text', message: 'Le texte de la case est obligatoire.' }]);
      const count = Number(this.s.db.get<{ n: number }>('SELECT COUNT(*) AS n FROM checklist_items WHERE item_id = ?', itemId)?.n ?? 0);
      if (count >= CHECKLIST_MAX_ENTRIES) throw new PosError('VALIDATION', `Une action porte au plus ${CHECKLIST_MAX_ENTRIES} cases.`);
      let list: ListRow;
      if (listId !== undefined) {
        // Refus neutre : liste inconnue ou d'une autre carte, même phrase (aucun oracle d'existence).
        const found = this.s.db.get<ListRow>('SELECT * FROM checklist_lists WHERE id = ? AND item_id = ?', listId, itemId);
        if (!found) throw new PosError('NOT_FOUND', 'Liste introuvable : rouvrez la carte et recommencez.');
        list = found;
      } else {
        // Ancienne forme (sans liste) : la première liste de la carte ; sinon la liste par défaut, créée ici.
        list = this.listRows(itemId)[0] ?? this.ensureDefaultList(a);
      }
      const id = this.s.newEntityId();
      const now = this.s.now();
      const who = this.s.actor.name;
      this.s.db.run(
        `INSERT INTO checklist_items (id, item_id, project_id, list_id, position, text, done, done_at, done_by, created_at, created_by, updated_at, updated_by)
         VALUES (?, ?, ?, ?, ?, ?, 0, NULL, NULL, ?, ?, ?, ?)`,
        id, itemId, a.project.id, list.id, APPEND_POSITION, label, now, who, now, who,
      );
      this.record(a, 'added', `Case ajoutée sur ${a.item.ref}`, id, { [TEXT_AFTER]: label, 'Liste': list.title });
      return this.build(itemId);
    });
  }

  toggle(id: string, done: boolean): Checklist {
    return this.s.tx(() => {
      const row = this.row(id);
      const a = this.writable(row.item_id);
      if ((Number(row.done) === 1) === done || this.olderThanHere(row.updated_at)) return this.build(row.item_id);
      const now = this.s.now();
      const who = this.s.actor.name;
      this.s.db.run(
        'UPDATE checklist_items SET done = ?, done_at = ?, done_by = ?, updated_at = ?, updated_by = ? WHERE id = ?',
        done ? 1 : 0, done ? now : null, done ? who : null, now, who, id,
      );
      this.record(a, done ? 'checked' : 'unchecked', `Case ${done ? 'cochée' : 'décochée'} sur ${a.item.ref}`, id, { 'Case': row.text });
      return this.build(row.item_id);
    });
  }

  rename(id: string, text: string): Checklist {
    return this.s.tx(() => {
      const row = this.row(id);
      const a = this.writable(row.item_id);
      const label = text.trim();
      if (!label) throw new PosError('VALIDATION', 'Le texte de la case est obligatoire.', [{ path: 'text', message: 'Le texte de la case est obligatoire.' }]);
      if (label === row.text || this.olderThanHere(row.updated_at)) return this.build(row.item_id);
      this.s.db.run('UPDATE checklist_items SET text = ?, updated_at = ?, updated_by = ? WHERE id = ?', label, this.s.now(), this.s.actor.name, id);
      this.record(a, 'renamed', `Case renommée sur ${a.item.ref}`, id, { [TEXT_BEFORE]: row.text, [TEXT_AFTER]: label });
      return this.build(row.item_id);
    });
  }

  remove(id: string): Checklist {
    return this.s.tx(() => {
      const row = this.row(id);
      const a = this.writable(row.item_id);
      this.s.db.run('DELETE FROM checklist_items WHERE id = ?', id);
      this.record(a, 'removed', `Case retirée sur ${a.item.ref}`, id, { [TEXT_BEFORE]: row.text });
      return this.build(row.item_id);
    });
  }

  move(id: string, direction: 'up' | 'down'): Checklist {
    return this.s.tx(() => {
      const row = this.row(id);
      const a = this.writable(row.item_id);
      // Une case se déplace dans sa liste (jamais d'une liste à l'autre).
      const rows = row.list_id ? this.rowsOfList(row.list_id) : this.rows(row.item_id);
      const i = rows.findIndex((r) => r.id === id);
      const j = direction === 'up' ? i - 1 : i + 1;
      if (j < 0 || j >= rows.length) return this.build(row.item_id);
      const x = rows[i]!;
      const y = rows[j]!;
      // Numérotation dense dans l'ordre actuel, puis échange des deux cases.
      const order = rows.map((r) => r.id);
      order[i] = y.id;
      order[j] = x.id;
      order.forEach((rowId, k) => this.s.db.run('UPDATE checklist_items SET position = ? WHERE id = ? AND position <> ?', k + 1, rowId, k + 1));
      this.record(a, 'moved', `Case déplacée vers le ${direction === 'up' ? 'haut' : 'bas'} sur ${a.item.ref}`, id, { 'Case': x.text });
      return this.build(row.item_id);
    });
  }

  addList(itemId: string, rawTitle: string): Checklist {
    return this.s.tx(() => {
      const a = this.writable(itemId);
      const title = this.checkedTitle(rawTitle);
      const n = Number(this.s.db.get<{ n: number }>('SELECT COUNT(*) AS n FROM checklist_lists WHERE item_id = ?', itemId)?.n ?? 0);
      if (n >= CHECKLIST_MAX_LISTS) throw new PosError('VALIDATION', `Une carte porte au plus ${CHECKLIST_MAX_LISTS} listes.`);
      const id = this.s.newEntityId();
      const now = this.s.now();
      const who = this.s.actor.name;
      this.s.db.run(
        `INSERT INTO checklist_lists (id, item_id, project_id, position, title, created_at, created_by, updated_at, updated_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        id, itemId, a.project.id, APPEND_POSITION, title, now, who, now, who,
      );
      this.record(a, 'listAdded', `Liste ajoutée sur ${a.item.ref}`, id, { [TITLE_AFTER]: title });
      return this.build(itemId);
    });
  }

  renameList(id: string, rawTitle: string): Checklist {
    return this.s.tx(() => {
      const list = this.listRow(id);
      const a = this.writable(list.item_id);
      const title = this.checkedTitle(rawTitle);
      if (title === list.title || this.olderThanHere(list.updated_at)) return this.build(list.item_id);
      this.s.db.run('UPDATE checklist_lists SET title = ?, updated_at = ?, updated_by = ? WHERE id = ?', title, this.s.now(), this.s.actor.name, id);
      this.record(a, 'listRenamed', `Liste renommée sur ${a.item.ref}`, id, { [TITLE_BEFORE]: list.title, [TITLE_AFTER]: title });
      return this.build(list.item_id);
    });
  }

  /** Retire la liste **et ses cases** (leur texte est gardé dans `data` de l'événement : rien n'est jamais purgé). */
  removeList(id: string): Checklist {
    return this.s.tx(() => {
      const list = this.listRow(id);
      const a = this.writable(list.item_id);
      const cases = this.rowsOfList(id);
      this.s.db.run('DELETE FROM checklist_items WHERE list_id = ?', id);
      this.s.db.run('DELETE FROM checklist_lists WHERE id = ?', id);
      this.record(a, 'listRemoved', `Liste retirée sur ${a.item.ref}`, id, { [TITLE_BEFORE]: list.title, [CASES_REMOVED]: cases.map((c) => c.text).join(' ; ') });
      return this.build(list.item_id);
    });
  }

  moveList(id: string, direction: 'up' | 'down'): Checklist {
    return this.s.tx(() => {
      const list = this.listRow(id);
      const a = this.writable(list.item_id);
      const rows = this.listRows(list.item_id);
      const i = rows.findIndex((r) => r.id === id);
      const j = direction === 'up' ? i - 1 : i + 1;
      if (j < 0 || j >= rows.length) return this.build(list.item_id);
      const order = rows.map((r) => r.id);
      order[i] = rows[j]!.id;
      order[j] = rows[i]!.id;
      order.forEach((rowId, k) => this.s.db.run('UPDATE checklist_lists SET position = ? WHERE id = ? AND position <> ?', k + 1, rowId, k + 1));
      this.record(a, 'listMoved', `Liste déplacée vers le ${direction === 'up' ? 'haut' : 'bas'} sur ${a.item.ref}`, id, { 'Liste': list.title });
      return this.build(list.item_id);
    });
  }
}
