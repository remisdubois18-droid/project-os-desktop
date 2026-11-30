/**
 * Service des modèles de carte (T5b, UC-16, UC-37, UC-42). Un modèle appartient au projet et suit son fichier (trois tables
 * répliquées de portée projet : le modèle, ses étiquettes **par leur nom**, ses cases). On l'enregistre depuis une carte, on l'archive,
 * on le restaure ; on ne le modifie pas et on ne le supprime jamais. Aucune carte, aucune étape, aucun nombre du projet ne change
 * (D-66) : créer une carte depuis un modèle passe par `items.create` (suite de l'écran), pas par ici.
 *
 * Une ligne de Journal par geste, de genre `board`, rattachée au projet, de résumé **sans nom, sans titre, sans nombre**.
 *
 * Règles de rejeu : les identifiants du modèle et de ses cases sont créés par `session.newEntityId()` (imposés au rejeu) ; les
 * gardes d'identité et de forme (projet, type connu de la méthode, texte propre, bornes, doublons) valent à l'origine **et** au rejeu
 * (décisions pures : même réponse partout) ; les gardes de règle (projet modifiable, champs acceptés par `items.create`, 50 modèles,
 * droit d'écrire) ne valent qu'à l'origine. Un modèle d'un autre projet ou absent est refusé en entier (aucun modèle n'est jamais
 * supprimé : un identifiant inconnu est forgé).
 */
import { PosError } from '../../../core/contracts/errors';
import type { BoardTemplateRecord, BoardTemplatesState } from '../../../core/contracts/api/boards';
import type { Project } from '../../../core/contracts/entities';
import type { MethodDefinition } from '../../../core/contracts/method';
import { cleanLine } from '../../../core/domain/board-paste';
import {
  readTemplate,
  TEMPLATE_ARCHIVED_SUMMARY,
  TEMPLATE_NOT_WRITABLE_MESSAGE,
  TEMPLATE_RESTORED_SUMMARY,
  TEMPLATE_SAVED_SUMMARY,
  TEMPLATE_UNKNOWN_MESSAGE,
  TEMPLATE_UNKNOWN_TYPE_MESSAGE,
  TEMPLATES_MAX,
  templatesTooMany,
  validateTemplateDraft,
} from '../../../core/domain/board-templates';
import { decideCreation } from '../../../core/domain/item-decisions';
import { findType, findWorkflow } from '../../../core/domain/method-model';
import type { WorkspaceSession } from '../../workspace/session';
import { decidedForCaller } from '../core/proposals';

interface TemplateRow {
  id: string;
  project_id: string;
  type_key: string;
  title: unknown;
  fields: unknown;
  created_at: string;
  created_by: string;
  archived_at: string | null;
  archived_by: string | null;
}

export class BoardTemplateService {
  constructor(private readonly s: WorkspaceSession) {}

  private get replayed(): boolean {
    return this.s.callInfo().replayed;
  }

  /** Le point (ou l'origine) décide des droits ; un poste qui rejoue une opération reçue ne les refait pas. */
  private get decidesRights(): boolean {
    const info = this.s.callInfo();
    return !(info.replayed && info.replaySource === 'received');
  }

  private project(projectId: string, write: boolean): { project: Project; def: MethodDefinition } {
    const project = this.s.projects.get(projectId);
    if (project.copy) throw new PosError('FORBIDDEN', 'Une copie partielle se consulte seulement : ses modèles de carte ne se règlent pas.');
    if (write && !this.replayed) this.s.projects.assertWritable(project);
    return { project, def: this.s.projects.methodOf(project) };
  }

  /** Modèles du projet (actifs et archivés), dans l'ordre de création ; lecture défensive (aucune exception sur une ligne forgée). */
  getTemplates(projectId: string): BoardTemplatesState {
    const { project } = this.project(projectId, false);
    const rows = this.s.db.all<TemplateRow>(
      'SELECT id, project_id, type_key, title, fields, created_at, created_by, archived_at, archived_by FROM board_card_templates WHERE project_id = ? ORDER BY created_at, id',
      project.id,
    );
    const templates: BoardTemplateRecord[] = rows.map((r) => {
      const labelNames = this.s.db.all<{ label_name: unknown }>('SELECT label_name FROM board_card_template_labels WHERE card_template_id = ? AND project_id = ? ORDER BY label_name', r.id, project.id).map((x) => x.label_name);
      const entries = this.s.db.all<{ text: unknown }>('SELECT text FROM board_card_template_entries WHERE card_template_id = ? AND project_id = ? ORDER BY position, id', r.id, project.id).map((x) => x.text);
      const read = readTemplate({ id: r.id, typeKey: String(r.type_key), title: r.title, fields: r.fields, labelNames, entries });
      const base = {
        id: r.id,
        typeKey: String(r.type_key),
        createdAt: String(r.created_at),
        createdBy: cleanLine(String(r.created_by)),
        archivedAt: r.archived_at === null ? null : String(r.archived_at),
        archivedBy: r.archived_by === null ? null : cleanLine(String(r.archived_by)),
      };
      return read.usable
        ? { ...base, title: read.title, usable: true, fields: read.fields as BoardTemplateRecord['fields'], labelNames: read.labelNames, entries: read.entries }
        : { ...base, title: read.title, usable: false, fields: {}, labelNames: [], entries: [] };
    });
    return { projectId: project.id, templates };
  }

  /** Un seul instant pour toutes les écritures du geste : l'opération porte cet instant, les autres postes et le point le reprennent (mêmes heures partout). */
  private pinned<T>(fn: () => T): T {
    return this.s.atInstant(this.s.now(), () => this.s.tx(fn));
  }

  saveTemplate(p: { projectId: string; typeKey: string; title: string; fields: Record<string, unknown>; labelNames: string[]; entries: string[] }): { id: string } {
    return this.pinned(() => {
      const { project, def } = this.project(p.projectId, true);
      const type = findType(def, p.typeKey);
      if (!type) throw new PosError('NOT_FOUND', TEMPLATE_UNKNOWN_TYPE_MESSAGE);
      const problem = validateTemplateDraft(p, { replayed: this.replayed });
      if (problem) throw new PosError('VALIDATION', problem);
      if (!this.replayed) {
        const active = this.s.db.get<{ n: number }>('SELECT COUNT(*) AS n FROM board_card_templates WHERE project_id = ? AND archived_at IS NULL', project.id);
        if (Number(active?.n ?? 0) >= TEMPLATES_MAX) throw new PosError('VALIDATION', templatesTooMany());
        // Les champs sont jugés comme `items.create` les juge (même fonction), sans créer de carte ; les champs qui renvoient à d'autres
        // éléments sont contrôlés à la création de la carte (le modèle ne lit pas les éléments du projet).
        const decision = decideCreation({ type, workflow: findWorkflow(def, type.key), title: p.title, fields: p.fields as never, references: () => [], phaseIssues: [] });
        if (decision.issues.length > 0) throw new PosError('VALIDATION', 'Certaines valeurs du modèle sont invalides.', decision.issues);
      }
      const id = this.s.newEntityId();
      const now = this.s.now();
      const who = this.s.actor.name;
      this.s.db.run('INSERT INTO board_card_templates (id, project_id, type_key, title, fields, created_at, created_by, archived_at, archived_by) VALUES (?, ?, ?, ?, ?, ?, ?, NULL, NULL)', id, project.id, type.key, p.title, JSON.stringify(p.fields), now, who);
      for (const name of p.labelNames) this.s.db.run('INSERT INTO board_card_template_labels (card_template_id, project_id, label_name) VALUES (?, ?, ?)', id, project.id, name);
      p.entries.forEach((text, position) => this.s.db.run('INSERT INTO board_card_template_entries (id, card_template_id, project_id, position, text) VALUES (?, ?, ?, ?, ?)', this.s.newEntityId(), id, project.id, position, text));
      this.record(project, TEMPLATE_SAVED_SUMMARY, 'templateSaved');
      return { id };
    });
  }

  archiveTemplate(p: { projectId: string; id: string; typeKey: string }): { changed: boolean } {
    return this.pinned(() => this.setArchived(p, true));
  }

  restoreTemplate(p: { projectId: string; id: string; typeKey: string }): { changed: boolean } {
    return this.pinned(() => this.setArchived(p, false));
  }

  private setArchived(p: { projectId: string; id: string; typeKey: string }, archive: boolean): { changed: boolean } {
    const { project } = this.project(p.projectId, true);
    const row = this.s.db.get<{ id: string; project_id: string; type_key: string; archived_at: string | null; archived_by: string | null }>('SELECT id, project_id, type_key, archived_at, archived_by FROM board_card_templates WHERE id = ?', p.id);
    // Un type annoncé qui n'est pas celui du modèle est une opération forgée (le droit se décide sur ce type) : refusée en entier, à l'origine comme au rejeu.
    if (!row || row.project_id !== project.id || row.type_key !== p.typeKey) throw new PosError('NOT_FOUND', TEMPLATE_UNKNOWN_MESSAGE);
    // Droit : celui de créer une carte du type du modèle, évalué modèle par modèle (un compte limité à un type n'archive pas le modèle d'un autre type).
    if (this.decidesRights && !decidedForCaller(this.s, 'create', 'items.create', { projectId: project.id, typeKey: row.type_key }, 'modèle de carte')) throw new PosError('FORBIDDEN', TEMPLATE_NOT_WRITABLE_MESSAGE);
    if (archive && row.archived_at !== null) {
      // Deux postes archivent le même modèle avant de se synchroniser : le geste le plus récent (instant, puis nom) donne la date et l'auteur
      // affichés — même résultat partout, quel que soit l'ordre de rejeu. Aucune ligne de Journal : l'état « archivé » ne change pas.
      const later = this.s.now() > row.archived_at || (this.s.now() === row.archived_at && this.s.actor.name > (row.archived_by ?? ''));
      if (later) this.s.db.run('UPDATE board_card_templates SET archived_at = ?, archived_by = ? WHERE id = ?', this.s.now(), this.s.actor.name, row.id);
      return { changed: false };
    }
    if (!archive && row.archived_at === null) return { changed: false };
    if (archive) this.s.db.run('UPDATE board_card_templates SET archived_at = ?, archived_by = ? WHERE id = ?', this.s.now(), this.s.actor.name, row.id);
    else this.s.db.run('UPDATE board_card_templates SET archived_at = NULL, archived_by = NULL WHERE id = ?', row.id);
    this.record(project, archive ? TEMPLATE_ARCHIVED_SUMMARY : TEMPLATE_RESTORED_SUMMARY, archive ? 'templateArchived' : 'templateRestored');
    return { changed: true };
  }

  private record(project: Project, summary: string, action: string): void {
    this.s.record({ projectId: project.id, entityKind: 'board', entityId: project.id, action: `board.${action}`, data: { summary } });
  }
}
