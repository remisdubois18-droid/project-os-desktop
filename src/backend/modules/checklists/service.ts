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
import { normalizeAssignee, normalizeDueOn } from '../../../core/domain/checklist-cases';
import {
  CHECKLIST_MAX_LISTS,
  DEFAULT_LIST_ACTOR,
  DEFAULT_LIST_TITLE,
  defaultListId,
  groupEntriesByList,
  normalizeListTitle,
} from '../../../core/domain/checklist-lists';
import { newId } from '../../../core/domain/ids';
import { isBlankText } from '../../../core/domain/text';
import { findType } from '../../../core/domain/method-model';
import { checklistTemplateOf } from '../../../core/domain/checklist-templates';
import type { WorkspaceSession } from '../../workspace/session';
import { NO_PEOPLE_REGISTRY, PEOPLE_REGISTRY_SERVICE, settlePersonName, type PeopleRegistry, type PersonNameHolder } from '../../../core/people/fields';
import { sameName } from '../../../core/domain/workcal-resolve';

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
  assignee: string | null;
  due_on: string | null;
  converted_item_id: string | null;
  /** Heure de la dernière écriture du responsable et de l'échéance (garde « le dernier écrit l'emporte »). */
  details_at: string | null;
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

const toEntry = (r: Row, position: number, listId: string, convertedItemId: string | null): ChecklistEntry => ({
  id: r.id,
  itemId: r.item_id,
  listId,
  position,
  text: r.text,
  assignee: r.assignee ?? null,
  dueOn: r.due_on ?? null,
  converted: (r.converted_item_id ?? null) !== null,
  convertedItemId,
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
      const entries = all.filter((r) => r.list_id === l.id).map((r, k) => toEntry(r, k + 1, l.id, this.visibleConverted(r.converted_item_id)));
      return { id: l.id, itemId, position: i + 1, title: l.title, entries, done: entries.filter((e) => e.done).length, total: entries.length };
    });
    const entries = groupEntriesByList(lists, lists.flatMap((l) => l.entries)).flatMap((g) => g.entries);
    return { itemId, lists, entries, done: entries.filter((e) => e.done).length, total: entries.length };
  }

  /**
   * Élément concerné : existant, de trait `action`, ou d'un type qui a un modèle de listes dans la méthode (`modules.checklists`, audit
   * US-037), ou qui porte déjà une liste (le modèle retiré d'une version suivante de la méthode ne rend pas ses cases illisibles).
   * La lecture accepte un élément supprimé (consultation).
   */
  private action(itemId: string): { item: Item; project: Project } {
    const item = this.s.items.get(itemId);
    const project = this.s.projects.get(item.projectId);
    const def = this.s.projects.methodOf(project);
    const type = findType(def, item.typeKey);
    const hasLists = () => this.s.db.get<{ n: number }>('SELECT 1 AS n FROM checklist_lists WHERE item_id = ? UNION SELECT 1 FROM checklist_items WHERE item_id = ? LIMIT 1', itemId, itemId) !== undefined;
    if (!type?.traits.includes('action') && !checklistTemplateOf(def, item.typeKey) && !hasLists()) {
      throw new PosError('VALIDATION', 'Une liste à cocher se pose sur une action, ou sur un élément dont la méthode prévoit des listes : cet élément n’en est pas un.');
    }
    return { item, project };
  }

  private writable(itemId: string): { item: Item; project: Project } {
    const a = this.action(itemId);
    if (a.item.deletedAt) throw new PosError('IMMUTABLE', 'Cet élément a été supprimé : restaurez-le avant de modifier sa liste à cocher.');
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
   * celle déjà en place **pour le même champ** ne l'écrase pas. Sans cette garde, deux postes qui posent deux valeurs sur le même champ
   * en même temps les appliqueraient dans des ordres différents (le poste applique les opérations reçues après les siennes) et
   * divergeraient. L'heure comparée est celle de la dernière écriture **de ce champ** (`updated_at` d'une liste, `details_at` d'une case :
   * jamais l'heure d'une autre écriture de la ligne, qui ferait sauter à tort un rejeu sur un autre champ) ; à égalité exacte l'ordre
   * d'arrivée décide (limite écrite). Ne vaut que pour `renameList` et `setDetails` ; cocher et renommer une case gardent leur comportement.
   */
  private olderThanHere(writtenAt: string | null): boolean {
    return writtenAt !== null && this.s.callInfo().replayed && writtenAt > this.s.now();
  }

  /** Titre jugé (`normalizeListTitle`) : `kept`, le titre déjà gardé (renommer) ; au rejeu, aucun refus nouveau (B2, B3 de D-274). */
  private checkedTitle(raw: string, kept: string | null = null): string {
    const r = normalizeListTitle(raw, { replayed: this.s.callInfo().replayed, kept });
    if (!r.ok) throw new PosError('VALIDATION', r.message, [{ path: 'title', message: r.message }]);
    return r.title;
  }

  /**
   * L'appelant lit-il cette carte ? Décision de lecture d'`items.get` **à blanc** (sans trace au Journal, comme le filtre de
   * `checklist.counts`) ; carte absente ou décision qui échoue : non. Jamais d'exception ni de message transmis.
   */
  private canRead(itemId: string, projectId: string): boolean {
    const card = this.s.db.get<{ type_key: string; title: string; state: string | null; fields: string | null }>('SELECT type_key, title, state, fields FROM items WHERE id = ?', itemId);
    if (!card) return false;
    try {
      let fields: unknown = {};
      try {
        fields = card.fields === null ? {} : JSON.parse(card.fields);
      } catch {
        fields = {};
      }
      const operation = { kind: 'checklist' as never, operationId: this.s.callInfo().operationId ?? newId(), accountId: this.s.actor.id, accountName: this.s.actor.name };
      return this.s.checkServiceWrite({
        operation,
        action: 'update',
        method: 'items.get',
        target: { projectId, typeKey: card.type_key, objectId: itemId, subject: { title: card.title, state: card.state, fields: fields as never } },
      }).allowed;
    } catch {
      return false;
    }
  }

  /** Identifiant de la carte créée depuis une case, **seulement** si elle existe, n'est pas supprimée et que l'appelant la lit. */
  private visibleConverted(itemId: string | null): string | null {
    if (itemId === null || itemId === undefined) return null;
    const card = this.s.db.get<{ project_id: string; deleted_at: string | null }>('SELECT project_id, deleted_at FROM items WHERE id = ?', itemId);
    if (!card || card.deleted_at) return null;
    return this.canRead(itemId, card.project_id) ? itemId : null;
  }

  list(itemId: string): Checklist {
    this.action(itemId);
    return this.build(itemId);
  }

  /**
   * Progression des cartes d'un projet qui ont au moins une case, **limitée aux cartes que l'appelant peut lire** (décision de
   * lecture d'`items.get` à blanc, sans trace) : ni identifiant ni nombre ni échéance d'une carte non lisible.
   */
  counts(projectId: string): ChecklistCounts {
    this.s.projects.get(projectId);
    const rows = this.s.db.all<{ item_id: string; done: number; total: number }>(
      'SELECT item_id, SUM(done) AS done, COUNT(*) AS total FROM checklist_items WHERE project_id = ? GROUP BY item_id',
      projectId,
    );
    const counts: ChecklistCounts['counts'] = {};
    for (const r of rows) {
      if (!this.canRead(r.item_id, projectId)) continue;
      const dues = this.s.db
        .all<{ due_on: string }>('SELECT due_on FROM checklist_items WHERE item_id = ? AND done = 0 AND due_on IS NOT NULL ORDER BY due_on LIMIT ?', r.item_id, CHECKLIST_MAX_ENTRIES)
        .map((d) => d.due_on);
      counts[r.item_id] = { done: Number(r.done), total: Number(r.total), nextDue: dues[0] ?? null, dues };
    }
    return { projectId, counts };
  }

  add(itemId: string, text: string, listId?: string): Checklist {
    return this.s.tx(() => {
      const a = this.writable(itemId);
      const label = text.trim();
      if (isBlankText(label)) throw new PosError('VALIDATION', 'Le texte de la case est obligatoire.', [{ path: 'text', message: 'Le texte de la case est obligatoire.' }]);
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
      if ((Number(row.done) === 1) === done) return this.build(row.item_id);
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
      if (isBlankText(label)) throw new PosError('VALIDATION', 'Le texte de la case est obligatoire.', [{ path: 'text', message: 'Le texte de la case est obligatoire.' }]);
      if (label === row.text) return this.build(row.item_id);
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
      const title = this.checkedTitle(rawTitle, list.title);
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

  /** Responsable et échéance d'une case : **valeurs absolues** (jamais « basculer »), `null` pour effacer. */
  setDetails(id: string, rawAssignee: string | null, rawDue: string | null): Checklist {
    return this.s.tx(() => {
      const row = this.row(id);
      const a = this.writable(row.item_id);
      const checked = normalizeAssignee(rawAssignee, { replayed: this.s.callInfo().replayed, kept: row.assignee ?? null });
      if (!checked.ok) throw new PosError('VALIDATION', checked.message, [{ path: 'assignee', message: checked.message }]);
      // D-328 : le responsable d'une case est une fiche de la liste des personnes (comme un champ « personne », D-319) ; une valeur inchangée ne bloque rien.
      let who = checked;
      if (checked.value !== null && checked.value !== (row.assignee ?? null)) {
        const settled = settlePersonName(this.s.service<PeopleRegistry>(PEOPLE_REGISTRY_SERVICE, () => NO_PEOPLE_REGISTRY), checked.value, 'Responsable de la case', { lenient: this.s.callInfo().replayed });
        if (!settled.ok) throw new PosError('VALIDATION', settled.message, [{ path: 'assignee', message: settled.message }]);
        who = { ok: true, value: settled.name };
      }
      const due = normalizeDueOn(rawDue);
      if (!due.ok) throw new PosError('VALIDATION', due.message, [{ path: 'dueOn', message: due.message }]);
      const assigneeChanged = who.value !== (row.assignee ?? null);
      const dueChanged = due.value !== (row.due_on ?? null);
      if ((!assigneeChanged && !dueChanged) || this.olderThanHere(row.details_at ?? null)) return this.build(row.item_id);
      const at = this.s.now();
      this.s.db.run('UPDATE checklist_items SET assignee = ?, due_on = ?, details_at = ?, updated_at = ?, updated_by = ? WHERE id = ?', who.value, due.value, at, at, this.s.actor.name, id);
      const summary =
        assigneeChanged && dueChanged
          ? `Responsable et échéance de case changés sur ${a.item.ref}`
          : assigneeChanged
            ? `Responsable de case changé sur ${a.item.ref}`
            : `Échéance de case changée sur ${a.item.ref}`;
      this.record(a, 'detailsSet', summary, id, {
        ...(assigneeChanged ? { 'Responsable avant': row.assignee ?? '', 'Responsable après': who.value ?? '' } : {}),
        ...(dueChanged ? { 'Échéance avant': row.due_on ?? '', 'Échéance après': due.value ?? '' } : {}),
      });
      return this.build(row.item_id);
    });
  }

  /**
   * Note la carte créée depuis une case. La création elle-même passe par `items.create` (un seul chemin de création). Gardes :
   * la case n'est pas déjà convertie ; la carte désignée est **lue par l'appelant**, du même projet, non supprimée — **un seul refus
   * neutre** pour « absente », « non lisible », « d'un autre projet » et « supprimée » (aucun oracle d'existence).
   */
  markConverted(id: string, itemId: string): Checklist {
    return this.s.tx(() => {
      const row = this.row(id);
      const a = this.writable(row.item_id);
      const existing = row.converted_item_id ?? null;
      // À l'origine : une seule carte par case, refus clair. Au rejeu (deux postes qui convertissent la même case en même temps, chacun
      // ayant écrit sa référence avant de recevoir l'autre) : fusion **déterministe**, la plus petite référence est gardée partout, sans quoi
      // les postes garderaient chacun la leur (une opération refusée par le point ne défait pas l'écriture de son poste d'origine).
      if (existing !== null && !this.s.callInfo().replayed) throw new PosError('CONFLICT', 'Cette case a déjà une carte.');
      const target = this.s.db.get<{ project_id: string; deleted_at: string | null }>('SELECT project_id, deleted_at FROM items WHERE id = ?', itemId);
      if (!target || target.project_id !== row.project_id || target.deleted_at || !this.canRead(itemId, target.project_id)) {
        throw new PosError('VALIDATION', 'Cette carte ne peut pas être liée à la case.');
      }
      if (existing !== null && itemId >= existing) return this.build(row.item_id);
      this.s.db.run('UPDATE checklist_items SET converted_item_id = ?, updated_at = ?, updated_by = ? WHERE id = ?', itemId, this.s.now(), this.s.actor.name, id);
      this.record(a, 'converted', `Carte créée depuis une case de ${a.item.ref}`, id, { 'Case': row.text });
      return this.build(row.item_id);
    });
  }
}

/**
 * D-328 : responsables des cases de liste de contrôle — comptés avant le retrait d'une fiche, réécrits au renommage et à la fusion (un
 * événement par carte touchée ; une copie rendue, en lecture seule, garde le nom de l'époque).
 */
export class ChecklistAssigneeNames implements PersonNameHolder {
  readonly what = ['case de liste de contrôle', 'cases de liste de contrôle'] as const;
  constructor(private readonly s: WorkspaceSession) {}

  private rows(name: string): { id: string; item_id: string; project_id: string; assignee: string }[] {
    return this.s.db
      .all<{ id: string; item_id: string; project_id: string; assignee: string }>('SELECT id, item_id, project_id, assignee FROM checklist_items WHERE assignee IS NOT NULL ORDER BY item_id, position')
      .filter((r) => sameName(r.assignee, name));
  }

  usage(name: string): number {
    return this.rows(name).length;
  }

  replace(from: string, to: string, correlationId: string): number {
    let n = 0;
    const byItem = new Map<string, { project: string; ids: string[] }>();
    for (const r of this.rows(from)) {
      if (r.assignee === to || this.s.handedBack(r.project_id)) continue;
      const entry = byItem.get(r.item_id) ?? { project: r.project_id, ids: [] };
      entry.ids.push(r.id);
      byItem.set(r.item_id, entry);
    }
    const at = this.s.now();
    for (const [itemId, { project, ids }] of byItem) {
      this.s.projects.assertLentConfirmed({ id: project });
      for (const id of ids) this.s.db.run('UPDATE checklist_items SET assignee = ?, updated_at = ?, updated_by = ? WHERE id = ?', to, at, this.s.actor.name, id);
      const ref = this.s.db.get<{ ref: string; title: string }>('SELECT ref, title FROM items WHERE id = ?', itemId);
      this.s.record({
        projectId: project,
        entityKind: 'checklist',
        entityId: itemId,
        action: 'checklist.detailsSet',
        data: { ref: ref?.ref ?? '', title: ref?.title ?? '', summary: `Responsable de case : « ${from} » renommée « ${to} »`, 'Responsable avant': from, 'Responsable après': to },
        correlationId,
      });
      n += ids.length;
    }
    return n;
  }
}
