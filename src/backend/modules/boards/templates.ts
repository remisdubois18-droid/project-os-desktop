/**
 * Service des modèles de carte (T5b, UC-16, UC-37, UC-42). Un modèle appartient au projet et suit son fichier (trois tables
 * répliquées de portée projet : le modèle, ses étiquettes **par leur nom**, ses cases). On l'enregistre depuis une carte, on l'archive,
 * on le restaure ; on ne le modifie pas (seul un nom de personne y suit sa fiche) et on ne le supprime jamais. Aucune carte, aucune étape, aucun nombre du projet ne change
 * (D-66) : créer une carte depuis un modèle passe par `items.create` (suite de l'écran), pas par ici.
 *
 * Une ligne de Journal par geste, de genre `board`, rattachée au projet, de résumé **sans nom, sans titre, sans nombre**.
 *
 * Les identifiants du modèle et de ses cases sont créés par `session.newEntityId()`. Gardes : identité et forme (projet, type connu
 * de la méthode, texte propre, bornes, doublons), projet modifiable, champs acceptés par `items.create`, 50 modèles. Un modèle d'un
 * autre projet ou absent est refusé en entier (aucun modèle n'est jamais supprimé : un identifiant inconnu est forgé).
 */
import { PosError } from '../../../core/contracts/errors';
import type { BoardTemplateRecord, BoardTemplatesState } from '../../../core/contracts/api/boards';
import type { FieldValues, Project } from '../../../core/contracts/entities';
import type { FieldDef, MethodDefinition } from '../../../core/contracts/method';
import { cleanLine } from '../../../core/domain/board-paste';
import {
  fittingFields,
  readTemplate,
  TEMPLATE_ARCHIVED_SUMMARY,
  TEMPLATE_RESTORED_SUMMARY,
  TEMPLATE_SAVED_SUMMARY,
  TEMPLATE_UNKNOWN_MESSAGE,
  TEMPLATE_UNKNOWN_TYPE_MESSAGE,
  TEMPLATES_MAX,
  templatesTooMany,
  validateTemplateDraft,
} from '../../../core/domain/board-templates';
import { NAME_SEPARATOR } from '../../../core/domain/fields';
import { decideCreation } from '../../../core/domain/item-decisions';
import { findType, findWorkflow } from '../../../core/domain/method-model';
import { listedRenameRefusal, listsPerson, replacePersonValues, usesPerson, type PersonNameHolder, type ProjectFilter } from '../../../core/people/fields';
import type { WorkspaceSession } from '../../workspace/session';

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

  private project(projectId: string, write: boolean): { project: Project; def: MethodDefinition } {
    const project = this.s.projects.get(projectId);
    if (project.copy) throw new PosError('FORBIDDEN', 'Une copie partielle se consulte seulement : ses modèles de carte ne se règlent pas.');
    if (write) this.s.projects.assertWritable(project);
    return { project, def: this.s.projects.methodOf(project) };
  }

  /** Modèles du projet (actifs et archivés), dans l'ordre de création ; lecture défensive (aucune exception sur une ligne forgée). */
  getTemplates(projectId: string): BoardTemplatesState {
    const { project, def } = this.project(projectId, false);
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
      if (!read.usable) return { ...base, title: read.title, usable: false, fields: {}, labelNames: [], entries: [] };
      // Le modèle gardé ne change pas : seul ce que la carte reprendra est rendu, avec le nom de ce qui est laissé.
      const type = findType(def, base.typeKey);
      const { fields, unfit } = type ? fittingFields(type.fields, read.fields) : { fields: read.fields, unfit: [] };
      const leftFields = unfit.map((f) => ({ label: f.label ?? this.formerLabel(project, base.typeKey, f.key), ...(f.partly ? { partly: f.partly } : {}) }));
      return { ...base, title: read.title, usable: true, fields: fields as BoardTemplateRecord['fields'], ...(leftFields.length > 0 ? { leftFields } : {}), labelNames: read.labelNames, entries: read.entries };
    });
    return { projectId: project.id, templates };
  }

  /** Nom d'un champ que la méthode n'a plus, lu dans la plus récente de ses versions (ou de celles dont elle est la copie) qui l'a ; à défaut, sa clé. */
  private formerLabel(project: Project, typeKey: string, key: string): string {
    const keys = [project.methodKey, ...this.s.methods.ancestorsOf(project.methodKey)];
    for (const m of this.s.methods.list().filter((x) => keys.includes(x.key))) {
      const label = findType(this.s.methods.definition(m.key, m.version), typeKey)?.fields.find((f) => f.key === key)?.label;
      if (label) return label;
    }
    return key;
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
      const problem = validateTemplateDraft(p);
      if (problem) throw new PosError('VALIDATION', problem);
      const active = this.s.db.get<{ n: number }>('SELECT COUNT(*) AS n FROM board_card_templates WHERE project_id = ? AND archived_at IS NULL', project.id);
      if (Number(active?.n ?? 0) >= TEMPLATES_MAX) throw new PosError('VALIDATION', templatesTooMany());
      // Les champs sont jugés comme `items.create` les juge (même fonction), sans créer de carte ; les champs qui renvoient à d'autres
      // éléments sont contrôlés à la création de la carte (le modèle ne lit pas les éléments du projet).
      const decision = decideCreation({ type, workflow: findWorkflow(def, type.key), title: p.title, fields: p.fields as never, references: () => [], phaseIssues: [] });
      if (decision.issues.length > 0) throw new PosError('VALIDATION', 'Certaines valeurs du modèle sont invalides.', decision.issues);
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
    // Un type annoncé qui n'est pas celui du modèle est une opération forgée (le droit se décide sur ce type) : refusée en entier.
    if (!row || row.project_id !== project.id || row.type_key !== p.typeKey) throw new PosError('NOT_FOUND', TEMPLATE_UNKNOWN_MESSAGE);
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

/** D-328 : personnes choisies dans les champs d'un modèle de carte, réécrites au renommage et à la fusion ; un modèle archivé suit le nom sans compter. */
export class TemplatePersonNames implements PersonNameHolder {
  readonly what = ['modèle de carte', 'modèles de carte'] as const;
  constructor(private readonly s: WorkspaceSession) {}

  private citing(name: string): { row: TemplateRow; defs: readonly FieldDef[]; fields: FieldValues }[] {
    return this.s.db.all<TemplateRow>('SELECT * FROM board_card_templates ORDER BY project_id, created_at, id').flatMap((row) => {
      const read = readTemplate({ id: row.id, typeKey: row.type_key, title: row.title, fields: row.fields, labelNames: [], entries: [] });
      const defs = findType(this.s.projects.methodOf(this.s.projects.get(row.project_id)), row.type_key)?.fields ?? [];
      const fields = (read.usable ? read.fields : {}) as FieldValues;
      return usesPerson(defs, fields, name) ? [{ row, defs, fields }] : [];
    });
  }

  usage(name: string): number {
    return this.citing(name).filter(({ row }) => row.archived_at === null && !this.s.handedBack(row.project_id)).length;
  }

  replace(from: string, to: string, correlationId: string, within?: ProjectFilter): number {
    let n = 0;
    for (const { row, defs, fields } of this.citing(from)) {
      const next = replacePersonValues(defs, fields, from, to);
      if (!next || this.s.handedBack(row.project_id) || within?.(row.project_id) === false) continue;
      this.s.projects.assertLentConfirmed({ id: row.project_id });
      if (NAME_SEPARATOR.test(to) && listsPerson(defs, fields, from)) {
        const message = listedRenameRefusal(from, to);
        throw new PosError('VALIDATION', message, [{ path: 'name', message }]);
      }
      this.s.db.run('UPDATE board_card_templates SET fields = ? WHERE id = ?', JSON.stringify(next), row.id);
      this.s.record({ projectId: row.project_id, entityKind: 'board', entityId: row.project_id, action: 'board.templateSaved', data: { summary: TEMPLATE_SAVED_SUMMARY }, correlationId });
      n += 1;
    }
    return n;
  }
}
