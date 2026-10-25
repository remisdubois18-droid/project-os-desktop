/**
 * Service des listes à cocher libres (UC-31, RC-15). Toute écriture : transaction, trace au Journal, identifiants créés
 * par `session.newEntityId()` (imposés au rejeu). Le droit d'écriture sur l'action est contrôlé avant l'appel (catalogue
 * d'accès + `access.ts`) ; le service garde les règles propres : trait `action`, élément non supprimé, projet modifiable.
 */
import { PosError } from '../../../core/contracts/errors';
import type { Item, Project } from '../../../core/contracts/entities';
import { CHECKLIST_MAX_ENTRIES, type Checklist, type ChecklistEntry } from '../../../core/contracts/api/checklists';
import { findType } from '../../../core/domain/method-model';
import type { WorkspaceSession } from '../../workspace/session';

/**
 * Position d'une case ajoutée : une constante, jamais calculée sur l'état du poste. Deux ajouts simultanés sur deux
 * postes sont rejoués dans des ordres différents ; avec `MAX(position) + 1` leurs positions échangeraient, la table
 * divergerait. À position égale l'ordre est celui de l'identifiant (créé par l'origine, imposé au rejeu, ordonné par
 * le temps) : tous les postes rangent les ajouts de la même façon. Un déplacement numérote d'abord toute la liste
 * (1..n) puis échange deux cases ; les ajouts suivants restent après.
 */
const APPEND_POSITION = 1_000_000;

interface Row {
  id: string;
  item_id: string;
  project_id: string;
  position: number;
  text: string;
  done: number;
  done_at: string | null;
  done_by: string | null;
  updated_at: string;
  updated_by: string;
}

const toEntry = (r: Row): ChecklistEntry => ({
  id: r.id,
  itemId: r.item_id,
  position: Number(r.position),
  text: r.text,
  done: Number(r.done) === 1,
  doneAt: r.done_at,
  doneBy: r.done_by,
  updatedAt: r.updated_at,
  updatedBy: r.updated_by,
});

export class ChecklistService {
  constructor(private readonly s: WorkspaceSession) {}

  private rows(itemId: string): Row[] {
    return this.s.db.all<Row>('SELECT * FROM checklist_items WHERE item_id = ? ORDER BY position, id', itemId);
  }

  private row(id: string): Row {
    const row = this.s.db.get<Row>('SELECT * FROM checklist_items WHERE id = ?', id);
    if (!row) throw new PosError('NOT_FOUND', 'Case de la liste à cocher introuvable.', { id });
    return row;
  }

  private build(itemId: string): Checklist {
    // `position` rendue = rang d'affichage (1..n), indépendant des valeurs stockées.
    const entries = this.rows(itemId).map((r, i) => toEntry({ ...r, position: i + 1 }));
    return { itemId, entries, done: entries.filter((e) => e.done).length, total: entries.length };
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

  private record(a: { item: Item; project: Project }, action: string, summary: string, checklistId: string): void {
    this.s.record({
      projectId: a.project.id,
      entityKind: 'checklist',
      entityId: a.item.id,
      action: `checklist.${action}`,
      data: { ref: a.item.ref, title: a.item.title, summary, checklistId },
    });
  }

  list(itemId: string): Checklist {
    this.action(itemId);
    return this.build(itemId);
  }

  add(itemId: string, text: string): Checklist {
    return this.s.tx(() => {
      const a = this.writable(itemId);
      const label = text.trim();
      if (!label) throw new PosError('VALIDATION', 'Le texte de la case est obligatoire.', [{ path: 'text', message: 'Le texte de la case est obligatoire.' }]);
      const count = Number(this.s.db.get<{ n: number }>('SELECT COUNT(*) AS n FROM checklist_items WHERE item_id = ?', itemId)?.n ?? 0);
      if (count >= CHECKLIST_MAX_ENTRIES) throw new PosError('VALIDATION', `Une action porte au plus ${CHECKLIST_MAX_ENTRIES} cases.`);
      const id = this.s.newEntityId();
      const now = this.s.now();
      const who = this.s.actor.name;
      this.s.db.run(
        `INSERT INTO checklist_items (id, item_id, project_id, position, text, done, done_at, done_by, created_at, created_by, updated_at, updated_by)
         VALUES (?, ?, ?, ?, ?, 0, NULL, NULL, ?, ?, ?, ?)`,
        id, itemId, a.project.id, APPEND_POSITION, label, now, who, now, who,
      );
      this.record(a, 'added', `Case ajoutée : ${label}`, id);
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
      this.record(a, done ? 'checked' : 'unchecked', `Case ${done ? 'cochée' : 'décochée'} : ${row.text}`, id);
      return this.build(row.item_id);
    });
  }

  rename(id: string, text: string): Checklist {
    return this.s.tx(() => {
      const row = this.row(id);
      const a = this.writable(row.item_id);
      const label = text.trim();
      if (!label) throw new PosError('VALIDATION', 'Le texte de la case est obligatoire.', [{ path: 'text', message: 'Le texte de la case est obligatoire.' }]);
      if (label === row.text) return this.build(row.item_id);
      this.s.db.run('UPDATE checklist_items SET text = ?, updated_at = ?, updated_by = ? WHERE id = ?', label, this.s.now(), this.s.actor.name, id);
      this.record(a, 'renamed', `Case renommée : « ${row.text} » → « ${label} »`, id);
      return this.build(row.item_id);
    });
  }

  remove(id: string): Checklist {
    return this.s.tx(() => {
      const row = this.row(id);
      const a = this.writable(row.item_id);
      this.s.db.run('DELETE FROM checklist_items WHERE id = ?', id);
      this.record(a, 'removed', `Case retirée : ${row.text}`, id);
      return this.build(row.item_id);
    });
  }

  move(id: string, direction: 'up' | 'down'): Checklist {
    return this.s.tx(() => {
      const row = this.row(id);
      const a = this.writable(row.item_id);
      const rows = this.rows(row.item_id);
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
      this.record(a, 'moved', `Case « ${x.text} » déplacée vers le ${direction === 'up' ? 'haut' : 'bas'}`, id);
      return this.build(row.item_id);
    });
  }
}
