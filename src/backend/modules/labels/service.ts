/**
 * Service des étiquettes d'un projet (D2a, UC-37, UC-42). Toute écriture : transaction, une ligne au Journal par geste (genre
 * `label`, résumé en français dans `data.summary`, aucun champ technique), identifiants d'étiquette créés par
 * `session.newEntityId()` (imposés au rejeu).
 *
 * Règles de rejeu : les gardes de **règle** (bornes, doublon de nom, couleur de la palette, projet modifiable, carte supprimée)
 * ne s'appliquent qu'à l'origine ; une opération reçue déjà acceptée n'est jamais refusée pour une règle. Au rejeu ne restent que
 * les gardes d'existence qui protègent les données : étiquette ou carte introuvable pour une pose, et étiquette et carte du même
 * projet. Rien n'est calculé d'après l'état du poste qui rejoue : nom et couleur sont des valeurs absolues reçues ; le retrait
 * supprime l'étiquette et toutes ses poses par `label_id`.
 *
 * Poser une étiquette ne change ni `rev`, ni `updated_at`, ni `updated_by` de la carte (comme le rang de D1A).
 */
import { PosError } from '../../../core/contracts/errors';
import type { LabelAssignmentRecord, LabelRecord, LabelState } from '../../../core/contracts/api/labels';
import type { Project } from '../../../core/contracts/entities';
import {
  attachedSummary,
  cardsWithLabel,
  createdSummary,
  detachedSummary,
  isLabelColor,
  removedSummary,
  sortLabels,
  updatedSummary,
  validateAttachCount,
  validateLabelName,
  validateNewLabelCount,
} from '../../../core/domain/labels';
import { validateSelection } from '../../../core/domain/board-selection';
import type { WorkspaceSession } from '../../workspace/session';
import { decidedForCaller, designatedObject } from '../core/proposals';

interface LabelRow {
  id: string;
  project_id: string;
  name: string;
  color: string;
}
interface AssignmentRow {
  item_id: string;
  label_id: string;
}

const UNKNOWN_LABEL = 'Cette étiquette n’existe plus : rouvrez la fenêtre et recommencez.';
const OTHER_PROJECT = 'Cette étiquette et cette carte ne sont pas du même projet.';
const UNKNOWN_CARD = 'Une carte de la liste n’existe pas dans ce projet : rouvrez le tableau et recommencez.';
const DELETED_CARD = 'Une carte de la liste est supprimée : restaurez-la d’abord depuis les éléments supprimés.';
const NOT_WRITABLE_POSE = 'Vous ne pouvez pas modifier toutes les cartes de la liste : aucune étiquette n’a été posée.';
const NOT_WRITABLE_REMOVE = 'Vous ne pouvez pas modifier toutes les cartes de la liste : aucune étiquette n’a été enlevée.';
const BAD_COLOR = 'Choisissez une couleur de la palette.';

const toRecord = (r: LabelRow): LabelRecord => ({ id: r.id, name: r.name, color: r.color });

export class LabelService {
  constructor(private readonly s: WorkspaceSession) {}

  private get replayed(): boolean {
    return this.s.callInfo().replayed;
  }

  /** Projet connu ; copie partielle : consultation seulement. `write` : projet modifiable (à l'origine). */
  private project(projectId: string, write: boolean): Project {
    const project = this.s.projects.get(projectId);
    if (project.copy) throw new PosError('FORBIDDEN', 'Une copie partielle se consulte seulement : ses étiquettes ne se modifient pas.');
    if (write && !this.replayed) this.s.projects.assertWritable(project);
    return project;
  }

  private rows(projectId: string): LabelRow[] {
    return this.s.db.all<LabelRow>('SELECT id, project_id, name, color FROM labels WHERE project_id = ?', projectId);
  }

  /** Étiquette du projet annoncé : un identifiant d'un autre projet est introuvable (rien n'est écrit). */
  private label(projectId: string, id: string): LabelRow {
    const row = this.s.db.get<LabelRow>('SELECT id, project_id, name, color FROM labels WHERE id = ? AND project_id = ?', id, projectId);
    if (!row) throw new PosError('NOT_FOUND', UNKNOWN_LABEL, { id });
    return row;
  }

  private state(projectId: string): LabelState {
    const labels = sortLabels(this.rows(projectId).map(toRecord));
    const assignments: LabelAssignmentRecord[] = this.s.db
      .all<AssignmentRow>('SELECT item_id, label_id FROM label_assignments WHERE project_id = ? ORDER BY item_id, label_id', projectId)
      .map((r) => ({ itemId: r.item_id, labelId: r.label_id }));
    return { projectId, labels, assignments };
  }

  private record(project: Project, entityId: string, action: string, summary: string, extra: Record<string, unknown> = {}): void {
    this.s.record({ projectId: project.id, entityKind: 'label', entityId, action: `label.${action}`, data: { summary, ...extra } });
  }

  get(projectId: string): LabelState {
    this.project(projectId, false);
    return this.state(projectId);
  }

  create(p: { projectId: string; name: string; color: string }): LabelState {
    return this.s.tx(() => {
      const project = this.project(p.projectId, true);
      let name = p.name.trim();
      if (!this.replayed) {
        const others = this.rows(project.id);
        const check = validateLabelName(p.name, others);
        if (!check.ok) throw new PosError('VALIDATION', check.message);
        name = check.name;
        const full = validateNewLabelCount(others.length);
        if (full) throw new PosError('VALIDATION', full);
        if (!isLabelColor(p.color)) throw new PosError('VALIDATION', BAD_COLOR, [{ path: 'color', message: BAD_COLOR }]);
      }
      const id = this.s.newEntityId();
      const now = this.s.now();
      const who = this.s.actor.name;
      this.s.db.run(
        `INSERT INTO labels (id, project_id, name, color, created_at, created_by, updated_at, updated_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        id, project.id, name, p.color, now, who, now, who,
      );
      this.record(project, project.id, 'created', createdSummary(name, p.color));
      return this.state(project.id);
    });
  }

  update(p: { projectId: string; id: string; name?: string | undefined; color?: string | undefined }): LabelState {
    return this.s.tx(() => {
      const project = this.project(p.projectId, true);
      const row = this.label(project.id, p.id);
      let name = row.name;
      if (p.name !== undefined) {
        if (this.replayed) name = p.name.trim();
        else {
          const check = validateLabelName(p.name, this.rows(project.id).filter((o) => o.id !== row.id));
          if (!check.ok) throw new PosError('VALIDATION', check.message);
          name = check.name;
        }
      }
      const color = p.color ?? row.color;
      if (p.color !== undefined && !this.replayed && !isLabelColor(p.color)) throw new PosError('VALIDATION', BAD_COLOR, [{ path: 'color', message: BAD_COLOR }]);
      const summary = updatedSummary({ name: row.name, color: row.color }, { name, color });
      if (summary === null) return this.state(project.id);
      this.s.db.run('UPDATE labels SET name = ?, color = ?, updated_at = ?, updated_by = ? WHERE id = ?', name, color, this.s.now(), this.s.actor.name, row.id);
      this.record(project, project.id, 'updated', summary);
      return this.state(project.id);
    });
  }

  /**
   * Retire l'étiquette **et toutes ses poses** (cartes supprimées comprises), par l'identifiant de l'étiquette. Au rejeu,
   * une étiquette déjà retirée n'est jamais un échec : ses poses éventuelles sont supprimées quand même.
   */
  remove(p: { projectId: string; id: string }): LabelState {
    return this.s.tx(() => {
      const project = this.project(p.projectId, true);
      const existing = this.s.db.get<LabelRow>('SELECT id, project_id, name, color FROM labels WHERE id = ? AND project_id = ?', p.id, project.id);
      if (!existing && !this.replayed) throw new PosError('NOT_FOUND', UNKNOWN_LABEL, { id: p.id });
      const poses = this.s.db.all<AssignmentRow>('SELECT item_id, label_id FROM label_assignments WHERE label_id = ? AND project_id = ?', p.id, project.id);
      this.s.db.run('DELETE FROM label_assignments WHERE label_id = ? AND project_id = ?', p.id, project.id);
      if (existing) {
        this.s.db.run('DELETE FROM labels WHERE id = ?', existing.id);
        this.record(project, project.id, 'removed', removedSummary(existing.name, cardsWithLabel(poses.map((r) => ({ itemId: r.item_id, labelId: r.label_id })), p.id)));
      }
      return this.state(project.id);
    });
  }

  attach(itemId: string, labelId: string): LabelState {
    return this.s.tx(() => {
      const item = this.s.items.get(itemId);
      const project = this.project(item.projectId, true);
      const label = this.s.db.get<LabelRow>('SELECT id, project_id, name, color FROM labels WHERE id = ?', labelId);
      if (!label) throw new PosError('NOT_FOUND', UNKNOWN_LABEL, { id: labelId });
      if (label.project_id !== item.projectId) throw new PosError('VALIDATION', OTHER_PROJECT);
      const present = this.s.db.get<AssignmentRow>('SELECT item_id, label_id FROM label_assignments WHERE item_id = ? AND label_id = ?', item.id, label.id);
      if (present) return this.state(project.id);
      if (!this.replayed) {
        if (item.deletedAt) throw new PosError('IMMUTABLE', 'Cette carte est supprimée : restaurez-la avant de lui poser une étiquette.');
        const full = validateAttachCount(Number(this.s.db.get<{ n: number }>('SELECT COUNT(*) AS n FROM label_assignments WHERE item_id = ?', item.id)?.n ?? 0));
        if (full) throw new PosError('VALIDATION', full);
      }
      this.s.db.run('INSERT INTO label_assignments (item_id, label_id, project_id, created_at, created_by) VALUES (?, ?, ?, ?, ?)', item.id, label.id, project.id, this.s.now(), this.s.actor.name);
      this.record(project, item.id, 'attached', attachedSummary(item.ref, label.name), { ref: item.ref, title: item.title });
      return this.state(project.id);
    });
  }

  detach(itemId: string, labelId: string): LabelState {
    return this.s.tx(() => {
      const item = this.s.items.get(itemId);
      const project = this.project(item.projectId, true);
      const present = this.s.db.get<AssignmentRow>('SELECT item_id, label_id FROM label_assignments WHERE item_id = ? AND label_id = ? AND project_id = ?', item.id, labelId, project.id);
      if (!present) return this.state(project.id);
      const label = this.s.db.get<LabelRow>('SELECT id, project_id, name, color FROM labels WHERE id = ?', labelId);
      this.s.db.run('DELETE FROM label_assignments WHERE item_id = ? AND label_id = ?', item.id, labelId);
      this.record(project, item.id, 'detached', detachedSummary(item.ref, label?.name ?? 'supprimée'), { ref: item.ref, title: item.title });
      return this.state(project.id);
    });
  }
  /**
   * T5a : pose ou enlève **une** étiquette sur une liste de cartes, tout ou rien, valeur absolue, idempotent. Garde d'identité et de
   * forme (à l'origine comme au rejeu, refus en entier) : liste valide, étiquette et cartes du projet annoncé. Gardes de règle (origine
   * seulement) : carte supprimée, plafond d'étiquettes par carte, droit d'écrire sur chaque carte (`label.attach` pour poser,
   * `label.detach` pour enlever : ils peuvent différer). Une ligne de Journal par carte qui change réellement : même résumé que
   * `attach`/`detach`, mais `data` ne porte que la référence, jamais le titre.
   */
  setOnCards(p: { projectId: string; labelId: string; itemIds: string[]; attached: boolean }): { changedIds: string[] } {
    return this.s.tx(() => {
      const project = this.project(p.projectId, true);
      const problem = validateSelection(p.itemIds);
      if (problem) throw new PosError('VALIDATION', problem);
      const label = this.label(project.id, p.labelId);
      const cards = p.itemIds.map((id) => this.s.db.get<{ id: string; project_id: string; ref: string; deleted_at: string | null }>('SELECT id, project_id, ref, deleted_at FROM items WHERE id = ?', id));
      if (cards.some((c) => c === undefined || c.project_id !== project.id)) throw new PosError('NOT_FOUND', UNKNOWN_CARD);
      const rows = cards as { id: string; project_id: string; ref: string; deleted_at: string | null }[];
      const info = this.s.callInfo();
      const decides = !(info.replayed && info.replaySource === 'received');
      if (!this.replayed && rows.some((c) => c.deleted_at !== null)) throw new PosError('IMMUTABLE', DELETED_CARD);
      if (decides) {
        const method = p.attached ? 'label.attach' : 'label.detach';
        for (const card of rows) {
          const { target } = designatedObject(this.s, card.id);
          if (!decidedForCaller(this.s, 'update', method, target, 'label')) throw new PosError('FORBIDDEN', p.attached ? NOT_WRITABLE_POSE : NOT_WRITABLE_REMOVE);
        }
      }
      const has = (id: string): boolean => this.s.db.get('SELECT 1 AS x FROM label_assignments WHERE item_id = ? AND label_id = ?', id, label.id) !== undefined;
      const todo = rows.filter((c) => has(c.id) !== p.attached);
      if (p.attached && !this.replayed) {
        for (const card of todo) {
          const full = validateAttachCount(Number(this.s.db.get<{ n: number }>('SELECT COUNT(*) AS n FROM label_assignments WHERE item_id = ?', card.id)?.n ?? 0));
          if (full) throw new PosError('VALIDATION', full);
        }
      }
      for (const card of todo) {
        if (p.attached) {
          this.s.db.run('INSERT INTO label_assignments (item_id, label_id, project_id, created_at, created_by) VALUES (?, ?, ?, ?, ?)', card.id, label.id, project.id, this.s.now(), this.s.actor.name);
          this.record(project, card.id, 'attached', attachedSummary(card.ref, label.name), { ref: card.ref });
        } else {
          this.s.db.run('DELETE FROM label_assignments WHERE item_id = ? AND label_id = ?', card.id, label.id);
          this.record(project, card.id, 'detached', detachedSummary(card.ref, label.name), { ref: card.ref });
        }
      }
      return { changedIds: todo.map((c) => c.id) };
    });
  }
}
