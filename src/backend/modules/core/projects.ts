/** Projets : création rattachée à une version de méthode publiée (UC-04, UC-05). */
import { projectSheetFields } from '../../../core/vat';
import { PosError, type Issue } from '../../../core/contracts/errors';
import { teamRightNote, writesSomething } from '../../../core/domain/project-writable';
import type { FieldValues, Item, Link, ModuleColumnValues, Project, ProjectBoard, ProjectDetail, ProjectStatus, ProjectSummary } from '../../../core/contracts/entities';
import type { FieldDef, MethodDefinition, ViewDef } from '../../../core/contracts/method';
import { diffRecords } from '../../../core/domain/diff';
import { applyFormulas } from '../../../core/domain/expressions';
import { isRollupColumn, readsLinks, rollupCells } from '../../../core/domain/rollups';
import { applyFieldPatch, initialFieldValues, missingRequired } from '../../../core/domain/fields';
import { dependentIssues } from '../../../core/domain/field-rules';
import { evaluateProjectRules } from '../../../core/domain/rules';
import { stateCategory } from '../../../core/domain/method-model';
import { progressTypeFilter } from '../../../core/domain/cockpit';
import { boardHolds, boardLabelOf, withProjectBoards } from '../../../core/domain/project-boards';
import { isBlankText } from '../../../core/domain/text';
import { parseJson } from '../../util/json';
import { liveEvent } from '../../workspace/aside-events';
import type { WorkspaceSession } from '../../workspace/session';
import { notFound, requireRev } from './errors';
import { followupType } from '../../../core/followups/config';
import { isProjectTrashed, projectWriteRefusal } from '../../../core/domain/project-trash';
import { NO_TEAM_DOUBLE, TEAM_DOUBLE_SERVICE, type TeamDouble } from '../../../core/domain/team-double';
import { settlePersonFields } from './person-names';

interface ProjectRow {
  id: string;
  code: string | null;
  name: string;
  description: string;
  method_key: string;
  method_version: string;
  status: ProjectStatus;
  fields: string;
  created_at: string;
  created_by: string;
  updated_at: string;
  updated_by: string;
  rev: number;
  current_phase: string | null;
  deleted_at?: string | null;
}

export function toProject(r: ProjectRow): Project {
  return {
    id: r.id,
    code: r.code,
    name: r.name,
    description: r.description,
    methodKey: r.method_key,
    methodVersion: r.method_version,
    status: r.status,
    fields: parseJson<FieldValues>(r.fields, {}),
    currentPhase: r.current_phase ?? null,
    createdAt: r.created_at,
    createdBy: r.created_by,
    updatedAt: r.updated_at,
    updatedBy: r.updated_by,
    rev: Number(r.rev),
    // Présent seulement quand il est posé (absent = pas supprimé) : ni les copies ni un projet entier comparé ne changent.
    ...(r.deleted_at ? { deletedAt: r.deleted_at } : {}),
  };
}

function computedPatchIssues(defs: FieldDef[], patch: Record<string, unknown> | undefined): Issue[] {
  return Object.keys(patch ?? {})
    .map((k) => defs.find((f) => f.key === k))
    .filter((f): f is FieldDef => !!f?.formula)
    .map((f) => ({ path: `fields.${f.key}`, message: `Le champ « ${f.label} » est calculé automatiquement et ne se saisit pas.` }));
}

export class ProjectService {
  constructor(private readonly s: WorkspaceSession) {}

  get(id: string): Project {
    const row = this.s.db.get<ProjectRow>('SELECT * FROM projects WHERE id = ?', id);
    if (!row) throw notFound('Projet', id);
    return toProject(row);
  }

  detail(id: string): ProjectDetail {
    const project = this.get(id);
    const moduleData = Object.fromEntries([...this.s.projectDataProbes].map(([moduleId, probe]) => [moduleId, probe(this.s, project.id)]));
    return { project, method: this.s.methods.get(project.methodKey, project.methodVersion), moduleData, boards: project.copy ? [] : this.boards(project.id) };
  }

  /**
   * Valeurs des colonnes calculées par les modules (écarts EC-09, EC-16) : chaque colonne `<module>.<colonne>` est
   * calculée par son module ; module absent ou sans calcul : valeurs vides.
   */
  columnValues(projectId: string, columns: string[]): ModuleColumnValues {
    const project = this.get(projectId);
    const definition = this.methodOf(project);
    const out: ModuleColumnValues = {};
    // Totaux de la méthode (D-611) : le noyau les calcule ; éléments et liens ne sont lus qu'une fois, et seulement s'il en faut.
    let items: Item[] | undefined;
    let links: Link[] | undefined;
    for (const column of new Set(columns)) {
      if (isRollupColumn(column)) {
        items ??= this.s.items.list({ projectId });
        if (readsLinks(definition, column)) links ??= this.s.links.list({ projectId });
        out[column] = rollupCells(definition, column, items, links ?? []);
        continue;
      }
      const provider = this.s.viewColumnProviders.get(column.split('.')[0]!);
      out[column] = provider ? provider(this.s, project, definition, column) : {};
    }
    return out;
  }

  methodOf(project: Project): MethodDefinition {
    return this.s.methods.definition(project.methodKey, project.methodVersion);
  }

  /** Tableaux ajoutés au projet (D-606), retirés compris, dans l'ordre de leur création. Une liste de types illisible vaut une liste vide. */
  boards(projectId: string): ProjectBoard[] {
    return this.s.db
      .all<{ id: string; view_key: string; name: string; type_keys: string; label_id: string | null; retired_at: string | null }>(
        'SELECT id, view_key, name, type_keys, label_id, retired_at FROM board_extra WHERE project_id = ? ORDER BY created_at, id',
        projectId,
      )
      .map((r) => {
        const keys = parseJson<unknown>(r.type_keys, []);
        return { id: r.id, viewKey: r.view_key, name: r.name, typeKeys: Array.isArray(keys) ? keys.filter((k): k is string => typeof k === 'string') : [], labelId: r.label_id, retiredAt: r.retired_at };
      });
  }

  /** La méthode du projet avec ses tableaux ajoutés : pour ce qui cherche un tableau, jamais pour exporter ou changer la méthode. */
  boardMethodOf(project: Project): MethodDefinition {
    return withProjectBoards(this.methodOf(project), this.boards(project.id));
  }

  /** Cartes d'un tableau : ses types, et son étiquette s'il en a une (D-606). */
  boardHolds(projectId: string, view: ViewDef): (card: { id: string; typeKey: string }) => boolean {
    const label = boardLabelOf(view);
    const labelled = label === null ? [] : this.s.db.all<{ item_id: string }>('SELECT item_id FROM label_assignments WHERE project_id = ? AND label_id = ?', projectId, label);
    return boardHolds(view, new Set(labelled.map((r) => r.item_id)));
  }

  /** D-794 : une fois le projet clôturé ou archivé, ses suites, et elles seules, se créent, se modifient et se terminent encore. */
  private staysOpen(project: Project, typeKey: string | undefined): boolean {
    return typeKey !== undefined && project.status !== 'active' && !isProjectTrashed(project) && followupType(this.methodOf(project)) === typeKey;
  }

  /**
   * Refuse l'écriture dans un projet supprimé, clôturé ou archivé (règle unique : `project-trash`). `typeKey` : type de l'élément écrit, donné
   * par les seuls gestes permis sur une suite (`staysOpen`).
   */
  assertWritable(project: Project, typeKey?: string): void {
    const refusal = this.staysOpen(project, typeKey) ? null : projectWriteRefusal(project);
    if (refusal) throw new PosError('FORBIDDEN', refusal);
    // D-535 : une personne en Lecture est refusée avant tout travail ; le droit de chaque rubrique se juge à la validation.
    const team = this.s.teamRightsOf?.(this.s, project.id);
    if (team && !writesSomething(team)) throw new PosError('FORBIDDEN', teamRightNote({ teamRights: team })!);
    this.assertLentConfirmed(project);
  }

  /** Refuse un commentaire : comme toute écriture, sauf que la Lecture d'un projet partagé suffit (D-535). */
  assertCommentable(project: Project): void {
    if (!this.s.teamRightsOf?.(this.s, project.id)?.comments) return this.assertWritable(project);
    const refusal = projectWriteRefusal(project);
    if (refusal) throw new PosError('FORBIDDEN', refusal);
    this.assertLentConfirmed(project);
  }

  /**
   * Garde d'un projet donné (F3B) : une écriture dans un projet que ce poste a donné demande la confirmation de la personne.
   * Fonction de rappel facultative fournie par un module ; sans elle (ou sans projet donné), ne fait rien.
   */
  assertLentConfirmed(project: Pick<Project, 'id'>): void {
    this.s.lentWriteGate?.(this.s, project.id);
  }

  /**
   * Supprimer, effacer ou restaurer : comme une écriture, sauf pour une copie rendue dont l'équipe partage le projet (D-619), que rien d'autre ne retirerait
   * d'ici. À la corbeille, elle en sort toujours, même si le partage s'est arrêté ; restaurée, elle ne se modifie pas plus qu'avant.
   */
  assertRemovable(project: Pick<Project, 'id' | 'deletedAt'>): void {
    if (this.s.handedBack(project.id) && (isProjectTrashed(project) || this.s.service<TeamDouble>(TEAM_DOUBLE_SERVICE, () => NO_TEAM_DOUBLE)(project.id))) return;
    this.assertLentConfirmed(project);
  }

  /** Supprime un projet (A5) : pose `deleted_at` seulement ; statut et contenu inchangés, aucun effacement. Idempotent à la même révision. */
  trash(params: { id: string; rev: number }): Project {
    return this.s.tx(() => {
      const current = this.get(params.id);
      requireRev(current.rev, params.rev);
      if (isProjectTrashed(current)) return current;
      this.assertRemovable(current);
      const now = this.s.now();
      this.s.db.run('UPDATE projects SET deleted_at = ?, updated_at = ?, updated_by = ?, rev = rev + 1 WHERE id = ?', now, now, this.s.actor.name, current.id);
      this.s.record({ projectId: current.id, entityKind: 'project', entityId: current.id, action: 'deleted', data: { summary: 'Projet supprimé' } });
      return this.get(current.id);
    });
  }

  /** Restaure un projet supprimé (A5) : retire `deleted_at` ; le statut d'avant est retrouvé tel quel. */
  untrash(params: { id: string; rev: number }): Project {
    return this.s.tx(() => {
      const current = this.get(params.id);
      requireRev(current.rev, params.rev);
      if (!isProjectTrashed(current)) return current;
      this.assertRemovable(current);
      this.s.db.run('UPDATE projects SET deleted_at = NULL, updated_at = ?, updated_by = ?, rev = rev + 1 WHERE id = ?', this.s.now(), this.s.actor.name, current.id);
      this.s.record({ projectId: current.id, entityKind: 'project', entityId: current.id, action: 'restored', data: { summary: 'Projet restauré' } });
      return this.get(current.id);
    });
  }

  /** Code déjà pris : la phrase dit si le détenteur est supprimé (il garde son code). */
  private codeTaken(code: string, exceptId?: string): string | null {
    const row = this.s.db.get<{ deleted_at: string | null }>(`SELECT deleted_at FROM projects WHERE code = ? AND id <> ?`, code, exceptId ?? '');
    if (!row) return null;
    return row.deleted_at
      ? `Le code projet « ${code} » est déjà utilisé par un projet supprimé : restaurez-le ou choisissez un autre code.`
      : `Le code projet « ${code} » est déjà utilisé.`;
  }

  /**
   * Place de chaque projet d'après sa dernière activité : le même événement que « Dernière activité » du portefeuille, dont la page
   * « Projets » montre la date (événements mis de côté exclus ; projet partagé : demandes et arbitrages exclus, D-543). La date d'abord :
   * en équipe, un changement ancien peut arriver après un changement plus récent.
   */
  private activityRanks(ids: readonly string[]): Map<string, string> {
    const shared = JSON.stringify(ids.filter((id) => this.s.teamRightsOf?.(this.s, id)));
    const rows = this.s.db.all<{ id: string; rank: string | null }>(
      `SELECT p.id, (SELECT e.at || printf(' %015d', e.seq) FROM events e WHERE e.project_id = p.id AND ${liveEvent(this.s.db, 'e')}
                       AND NOT (e.action LIKE 'portfolio.%' AND p.id IN (SELECT value FROM json_each(?))) ORDER BY e.seq DESC LIMIT 1) AS rank FROM projects p`,
      shared,
    );
    return new Map(rows.map((r) => [r.id, r.rank ?? '']));
  }

  list(opts: { status?: ProjectStatus[]; deleted?: 'only' | 'include'; order?: 'activity' } = {}): ProjectSummary[] {
    const rows = this.s.db.all<ProjectRow & { method_name: string }>(
      `SELECT p.*, m.name AS method_name FROM projects p
       JOIN method_versions m ON m.method_key = p.method_key AND m.version = p.method_version
       ORDER BY p.updated_at DESC`,
    );
    if (opts.order === 'activity') {
      const rank = this.activityRanks(rows.map((r) => r.id));
      const of = (r: ProjectRow) => rank.get(r.id) ?? '';
      rows.sort((a, b) => (of(a) < of(b) ? 1 : of(a) > of(b) ? -1 : 0));
    }
    const counts = this.s.db.all<{ project_id: string; type_key: string; state: string | null; n: number }>(
      `SELECT project_id, type_key, state, COUNT(*) AS n FROM items WHERE deleted_at IS NULL GROUP BY project_id, type_key, state`,
    );
    return rows
      .filter((r) => !opts.status || opts.status.includes(r.status))
      .filter((r) => (opts.deleted === 'include' ? true : opts.deleted === 'only' ? !!r.deleted_at : !r.deleted_at))
      .map((r) => {
        const project = toProject(r);
        const def = this.methodOf(project);
        const c = { total: 0, todo: 0, active: 0, done: 0, cancelled: 0, none: 0 };
        // D-422 (FUN-N23) : mêmes nombres limités aux types qui comptent dans l'avancement (règle unique `progressTypeFilter`).
        const work = { open: 0, done: 0, cancelled: 0 };
        const counted = def ? progressTypeFilter(def) : null;
        const types = new Map((def?.objectTypes ?? []).map((t) => [t.key, t]));
        for (const row of counts.filter((x) => x.project_id === r.id)) {
          const n = Number(row.n);
          c.total += n;
          const category = stateCategory(def, row.type_key, row.state);
          c[category ?? 'none'] += n;
          const type = types.get(row.type_key);
          if (!counted || !type || !counted(type)) continue;
          if (category === 'done') work.done += n;
          else if (category === 'cancelled') work.cancelled += n;
          else work.open += n;
        }
        return { ...project, methodName: r.method_name, counts: c, work };
      });
  }

  create(params: {
    name: string;
    code?: string | undefined;
    description?: string | undefined;
    methodKey: string;
    methodVersion?: string | undefined;
    fields?: FieldValues | undefined;
  }): Project {
    return this.s.tx(() => {
      const version = params.methodVersion ?? this.s.methods.latestPublished(params.methodKey);
      if (!version) throw new PosError('VALIDATION', 'Aucune version publiée de cette méthode n’est disponible.');
      const method = this.s.methods.get(params.methodKey, version);
      if (method.status === 'draft') throw new PosError('VALIDATION', 'Un projet ne peut utiliser qu’une version de méthode publiée.');
      if (method.status === 'deprecated') {
        throw new PosError('VALIDATION', `La version ${method.version} de cette méthode est archivée : choisissez une version en vigueur.`);
      }
      const sheet = projectSheetFields(method.definition);
      const initial = initialFieldValues(sheet, params.fields ?? {});
      const issues = [...initial.issues, ...computedPatchIssues(sheet, params.fields)];
      const formulas = applyFormulas(sheet, initial.values, params.name);
      issues.push(
        ...missingRequired(sheet, formulas, { title: params.name }),
        ...dependentIssues(sheet, formulas, Object.keys(params.fields ?? {})),
      );
      issues.push(...evaluateProjectRules(method.definition, { name: params.name, fields: formulas }).errors);
      if (issues.length) throw new PosError('VALIDATION', 'Certaines informations du projet sont invalides.', issues);
      // Fiches de personnes uniques (D-319) : un champ « personne » du projet porte le nom exact d'une fiche.
      const values = settlePersonFields(this.s, sheet, {}, formulas);
      if (isBlankText(params.name)) throw new PosError('VALIDATION', 'Le nom du projet est obligatoire.');
      const code = params.code?.trim() || null;
      const taken = code ? this.codeTaken(code) : null;
      if (taken) throw new PosError('CONFLICT', taken);
      const id = this.s.newEntityId();
      const now = this.s.now();
      const who = this.s.actor.name;
      this.s.db.run(
        `INSERT INTO projects (id, code, name, description, method_key, method_version, status, fields, created_at, created_by, updated_at, updated_by, rev)
         VALUES (?, ?, ?, ?, ?, ?, 'active', ?, ?, ?, ?, ?, 1)`,
        id,
        code,
        params.name.trim(),
        params.description?.trim() ?? '',
        method.key,
        method.version,
        JSON.stringify(values),
        now,
        who,
        now,
        who,
      );
      if (method.definition.phases.length > 0) this.s.phases.initialize(id, method.definition, now);
      this.s.record({
        projectId: id,
        entityKind: 'project',
        entityId: id,
        action: 'created',
        data: { name: params.name.trim(), code, method: `${method.key}@${method.version}`, fields: values },
      });
      this.s.phases.followSheet(id, null);
      const created = this.get(id);
      for (const hook of this.s.projectCreateHooks.values()) hook(this.s, { project: created });
      return created;
    });
  }

  update(params: {
    id: string;
    rev: number;
    name?: string | undefined;
    code?: string | null | undefined;
    description?: string | undefined;
    fields?: FieldValues | undefined;
  }): Project {
    return this.s.tx(() => {
      const current = this.get(params.id);
      requireRev(current.rev, params.rev);
      this.assertWritable(current);
      if (params.name !== undefined && isBlankText(params.name)) throw new PosError('VALIDATION', 'Le nom du projet est obligatoire.');
      const def = this.methodOf(current);
      const sheet = projectSheetFields(def);
      const patched = params.fields ? applyFieldPatch(sheet, current.fields, params.fields) : { values: current.fields, issues: [] as Issue[] };
      const issues = [...patched.issues, ...computedPatchIssues(sheet, params.fields)];
      const formulas = applyFormulas(sheet, patched.values, params.name ?? current.name);
      issues.push(
        ...missingRequired(sheet, formulas, { title: params.name ?? current.name }),
        ...dependentIssues(sheet, formulas, Object.keys(params.fields ?? {})),
      );
      // Contrôles de la fiche (FUN-N27) : seuls ceux que cette écriture fait échouer sont refusés. Une fiche déjà incohérente (projet
      // passé d'une ancienne version) reste modifiable pour ses autres champs (renommage, report du budget…).
      const before = new Set(evaluateProjectRules(def, { name: current.name, fields: current.fields }).errors.map((e) => e.path));
      issues.push(...evaluateProjectRules(def, { name: params.name ?? current.name, fields: formulas }).errors.filter((e) => !before.has(e.path)));
      if (issues.length) throw new PosError('VALIDATION', 'Certaines informations du projet sont invalides.', issues);
      // Fiches de personnes uniques (D-319) : valeurs changées réglées (refus d'un nom voisin, nouvelle fiche inscrite).
      const values = settlePersonFields(this.s, sheet, current.fields, formulas);
      const next = {
        name: params.name?.trim() ?? current.name,
        code: params.code === undefined ? current.code : params.code?.trim() || null,
        description: params.description?.trim() ?? current.description,
      };
      const taken = next.code && next.code !== current.code ? this.codeTaken(next.code, current.id) : null;
      if (taken) throw new PosError('CONFLICT', taken);
      const changes = [
        ...diffRecords(
          { name: current.name, code: current.code, description: current.description },
          next,
        ),
        ...diffRecords(current.fields, values, 'fields.'),
      ];
      if (changes.length === 0) return current;
      // Une réponse peut rendre un document ou une réunion nécessaire : ce qui apparaît est créé d'office (D-767).
      const expected = this.s.expectedItems.expected(current.id);
      const now = this.s.now();
      this.s.db.run(
        `UPDATE projects SET name = ?, code = ?, description = ?, fields = ?, updated_at = ?, updated_by = ?, rev = rev + 1 WHERE id = ?`,
        next.name,
        next.code,
        next.description,
        JSON.stringify(values),
        now,
        this.s.actor.name,
        current.id,
      );
      this.s.record({ projectId: current.id, entityKind: 'project', entityId: current.id, action: 'updated', changes });
      this.s.phases.followSheet(current.id, current.fields);
      this.s.expectedItems.appeared(current.id, expected);
      return this.get(current.id);
    });
  }
}
