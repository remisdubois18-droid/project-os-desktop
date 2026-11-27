/** Projets : création rattachée à une version de méthode publiée (UC-04, UC-05). */
import { PosError, type Issue } from '../../../core/contracts/errors';
import type { FieldValues, MethodVersionRecord, ModuleColumnValues, Project, ProjectDetail, ProjectStatus, ProjectSummary } from '../../../core/contracts/entities';
import type { FieldDef, MethodDefinition } from '../../../core/contracts/method';
import type { PartialProjectDocument } from '../../../core/sync';
import { diffRecords } from '../../../core/domain/diff';
import { applyFormulas } from '../../../core/domain/expressions';
import { applyFieldPatch, initialFieldValues, missingRequired } from '../../../core/domain/fields';
import { stateCategory } from '../../../core/domain/method-model';
import { readDeclared } from '../../../core/domain/method-reader';
import { isBlankText } from '../../../core/domain/text';
import { parseJson } from '../../util/json';
import type { WorkspaceSession } from '../../workspace/session';
import type { ServiceWriteAction } from '../types';
import { notFound, requireRev } from './errors';
import { emptyDefinition } from './methods';
import { isProjectTrashed, projectWriteRefusal } from '../../../core/domain/project-trash';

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

/**
 * Référence de méthode lue dans le `methodPart` d'une copie de projet (lot L5-3) : le document porte soit une
 * définition de méthode complète (embarquée, validée par le contrat), soit un pointeur `{ key, version? }` vers
 * le catalogue local — `method_versions` est de portée espace, détenue par tout poste.
 */
function methodRefOfCopy(doc: PartialProjectDocument): { key: string; version: string | null; definition: MethodDefinition | null } {
  // Lecteur (SM-13) : la définition embarquée est jugée telle qu'elle se déclare (format 1 ou 2). Une définition que ce poste ne
  // sait pas lire (mal formée, ou d'un format inconnu) retombe, comme avant, sur le pointeur clé et version.
  const embedded = readDeclared(doc.methodPart);
  if (embedded.ok) return { key: embedded.definition.key, version: embedded.definition.version, definition: embedded.definition };
  const part = doc.methodPart;
  if (part !== null && typeof part === 'object') {
    const key = (part as { key?: unknown }).key;
    const version = (part as { version?: unknown }).version;
    return { key: typeof key === 'string' ? key : '', version: typeof version === 'string' ? version : null, definition: null };
  }
  return { key: '', version: null, definition: null };
}

/**
 * Projet rendu d'une **copie partielle** (lot L5-3, REP-20261009-0930 point 1) : seuls les champs portés par le
 * document `project` du protocole 2 — identifiant, nom, référence de méthode quand `methodPart` en porte une.
 * Le reste est neutre : statut `active` (affichage ; toute écriture est refusée avant — la ligne réelle
 * n'existe pas), champs vides, pas de phase, d'auteurs ni d'horodatages. Jamais plus que la copie.
 */
export function projectFromCopy(doc: PartialProjectDocument): Project {
  const ref = methodRefOfCopy(doc);
  return {
    id: doc.projectId,
    code: null,
    name: doc.name,
    description: '',
    methodKey: ref.key,
    methodVersion: ref.version ?? '',
    status: 'active',
    fields: {},
    currentPhase: null,
    createdAt: '',
    createdBy: '',
    updatedAt: '',
    updatedBy: '',
    rev: 1,
    copy: true,
  };
}

/**
 * Détail rendu d'une copie de projet (`projects.get`, lot L5-3) : le projet de la copie, la version de méthode
 * du catalogue local quand `methodPart` la désigne (référence, ou version embarquée) — sinon la définition
 * embarquée elle-même, sinon une définition vide — et aucune donnée de module (`moduleData` vide : les tables
 * des modules ne couvrent jamais une copie). La copie reste non résolvable quand le point n'a servi ni
 * référence ni définition connue : elle n'en rend pas moins le projet reçu.
 */
export function projectDetailFromCopy(s: WorkspaceSession, doc: PartialProjectDocument): ProjectDetail {
  const project = projectFromCopy(doc);
  const embedded = methodRefOfCopy(doc).definition;
  const version = project.methodVersion || (project.methodKey ? s.methods.latestPublished(project.methodKey) : null);
  let method: MethodVersionRecord | null = null;
  if (project.methodKey && version) {
    try {
      method = s.methods.get(project.methodKey, version);
    } catch (e) {
      if (!(PosError.is(e) && e.code === 'NOT_FOUND')) throw e;
    }
  }
  if (!method) {
    const def = embedded ?? emptyDefinition(project.methodKey || 'copie', project.methodVersion || '0.0.0', '');
    method = {
      key: def.key,
      version: def.version,
      name: def.name,
      description: def.description,
      status: 'published',
      origin: 'imported',
      createdAt: '',
      publishedAt: null,
      projectCount: 0,
      deprecation: null,
      definition: def,
      checksum: '',
    };
  }
  return { project: { ...project, methodKey: method.key, methodVersion: method.version }, method, moduleData: {} };
}

/**
 * Résumé d'une copie de projet pour `projects.list` (lot L5-3) : même projet que `projects.get`, nom de
 * méthode du catalogue local quand il est résolu ; `itemCount` = objets détenus en copie du projet — sans état
 * servi, ils comptent tous en `none` (comme les objets sans workflow).
 */
export function projectSummaryFromCopy(s: WorkspaceSession, doc: PartialProjectDocument, itemCount: number): ProjectSummary {
  const { project, method } = projectDetailFromCopy(s, doc);
  return { ...project, methodName: method.name, counts: { total: itemCount, todo: 0, active: 0, done: 0, cancelled: 0, none: itemCount } };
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

  /**
   * Projet d'une écriture du noyau faite par projet (`items.create`, `links.create`, `proposals.create` ; EQUIPE-DROITS, étape 1a,
   * fuite n° 11, CH-264 ; COORD D3, limite L2). Pendant une opération de service (connecteur, import, assistant), un identifiant
   * de projet **introuvable** passe d'abord par la décision de service de l'écriture, sur la cible « projet » : pour un compte qui
   * ne liste pas tous les projets, elle rend le refus d'un projet qu'il ne lit pas, mot pour mot et de même code (projet fantôme,
   * `authorizeServiceWrite` du module `access`) — « Projet introuvable. » dirait que l'identifiant n'existe pas. Un compte qui
   * liste tous les projets (« Lire un projet » décidée à blanc sur l'espace), le mode individuel et un appel hors opération de
   * service gardent « Projet introuvable. ». Projet présent : rien ne change (la décision est demandée plus loin, sur la cible
   * complète). Aucune trace, aucune écriture.
   */
  getForWrite(id: string, action: ServiceWriteAction, method: string): Project {
    const row = this.s.db.get<ProjectRow>('SELECT * FROM projects WHERE id = ?', id);
    if (row) return toProject(row);
    const operation = this.s.callInfo().service;
    if (operation && !this.s.checkServiceWrite({ operation, action, method: 'projects.get', target: { projectId: null } }).allowed) {
      this.s.authorizeServiceWrite(action, method, { projectId: id });
    }
    throw notFound('Projet', id);
  }

  detail(id: string): ProjectDetail {
    const project = this.get(id);
    const moduleData = Object.fromEntries([...this.s.projectDataProbes].map(([moduleId, probe]) => [moduleId, probe(this.s, project.id)]));
    return { project, method: this.s.methods.get(project.methodKey, project.methodVersion), moduleData };
  }

  /**
   * Valeurs des colonnes calculées par les modules (écarts EC-09, EC-16) : chaque colonne `<module>.<colonne>` est
   * calculée par son module ; module absent ou sans calcul : valeurs vides.
   */
  columnValues(projectId: string, columns: string[]): ModuleColumnValues {
    const project = this.get(projectId);
    const definition = this.methodOf(project);
    const out: ModuleColumnValues = {};
    for (const column of new Set(columns)) {
      const provider = this.s.viewColumnProviders.get(column.split('.')[0]!);
      out[column] = provider ? provider(this.s, project, definition, column) : {};
    }
    return out;
  }

  methodOf(project: Project): MethodDefinition {
    return this.s.methods.definition(project.methodKey, project.methodVersion);
  }

  /** Refuse l'écriture dans un projet supprimé, clôturé ou archivé (règle unique : `project-trash`). */
  assertWritable(project: Project): void {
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

  /** Supprime un projet (A5) : pose `deleted_at` seulement ; statut et contenu inchangés, aucun effacement. Idempotent à la même révision. */
  trash(params: { id: string; rev: number }): Project {
    return this.s.tx(() => {
      const current = this.get(params.id);
      requireRev(current.rev, params.rev);
      if (isProjectTrashed(current)) return current;
      this.assertLentConfirmed(current);
      this.s.authorizeServiceWrite('status', 'projects.delete', { projectId: current.id });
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
      this.assertLentConfirmed(current);
      this.s.authorizeServiceWrite('status', 'projects.restore', { projectId: current.id });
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

  list(opts: { status?: ProjectStatus[]; deleted?: 'only' | 'include' } = {}): ProjectSummary[] {
    const rows = this.s.db.all<ProjectRow & { method_name: string }>(
      `SELECT p.*, m.name AS method_name FROM projects p
       JOIN method_versions m ON m.method_key = p.method_key AND m.version = p.method_version
       ORDER BY p.updated_at DESC`,
    );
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
        for (const row of counts.filter((x) => x.project_id === r.id)) {
          const n = Number(row.n);
          c.total += n;
          c[stateCategory(def, row.type_key, row.state) ?? 'none'] += n;
        }
        return { ...project, methodName: r.method_name, counts: c };
      });
  }

  /**
   * Rejeu : la version portée par l'opération doit exister ici et ne pas être un brouillon. Une version dépréciée suit le
   * refus habituel de `create` (inchangé). Le refus est un `NOT_FOUND` à texte fixe, sans `details`.
   */
  private requireKnownVersion(methodKey: string, version: string): void {
    const row = this.s.db.get<{ status: string }>('SELECT status FROM method_versions WHERE method_key = ? AND version = ?', methodKey, version);
    if (!row || row.status === 'draft') throw new PosError('NOT_FOUND', 'Ce poste doit être mis à jour pour créer ce projet.');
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
      const call = this.s.callInfo();
      // Version portée par l'opération rejouée : ce poste doit la connaître (publiée ou dépréciée), sinon refus en entier,
      // avant toute lecture du code, tout identifiant tiré et toute écriture. Message fixe : jamais la clé ni la version reçues.
      if (call.replayed && params.methodVersion !== undefined) this.requireKnownVersion(params.methodKey, params.methodVersion);
      const version = params.methodVersion ?? this.s.methods.latestPublished(params.methodKey);
      if (!version) throw new PosError('VALIDATION', 'Aucune version publiée de cette méthode n’est disponible.');
      const method = this.s.methods.get(params.methodKey, version);
      // Appel de premier niveau sans version : la version résolue par CE poste est portée par l'opération journalisée, pour
      // que tous les postes créent le projet dans la même version (ou le refusent) au lieu de le résoudre chacun de leur côté.
      if (params.methodVersion === undefined && !call.replayed && call.operationId !== null && call.depth === 0 && call.method === 'projects.create') {
        this.s.journalUnder('projects.create', { ...params, methodVersion: version });
      }
      if (method.status === 'draft') throw new PosError('VALIDATION', 'Un projet ne peut utiliser qu’une version de méthode publiée.');
      if (method.status === 'deprecated') {
        throw new PosError('VALIDATION', `La version ${method.version} de cette méthode est archivée : choisissez une version en vigueur.`);
      }
      const initial = initialFieldValues(method.definition.projectFields, params.fields ?? {});
      const issues = [...initial.issues, ...computedPatchIssues(method.definition.projectFields, params.fields)];
      const values = applyFormulas(method.definition.projectFields, initial.values, params.name);
      issues.push(...missingRequired(method.definition.projectFields, values));
      if (issues.length) throw new PosError('VALIDATION', 'Certaines informations du projet sont invalides.', issues);
      if (!call.replayed && isBlankText(params.name)) throw new PosError('VALIDATION', 'Le nom du projet est obligatoire.');
      const code = params.code?.trim() || null;
      const taken = code ? this.codeTaken(code) : null;
      if (taken) throw new PosError('CONFLICT', taken);
      this.s.authorizeServiceWrite('create', 'projects.create', { projectId: null, subject: { title: params.name.trim(), state: null, fields: values } });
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
      if (params.name !== undefined && !this.s.callInfo().replayed && isBlankText(params.name)) throw new PosError('VALIDATION', 'Le nom du projet est obligatoire.');
      const def = this.methodOf(current);
      const patched = params.fields ? applyFieldPatch(def.projectFields, current.fields, params.fields) : { values: current.fields, issues: [] as Issue[] };
      const issues = [...patched.issues, ...computedPatchIssues(def.projectFields, params.fields)];
      const values = applyFormulas(def.projectFields, patched.values, params.name ?? current.name);
      issues.push(...missingRequired(def.projectFields, values));
      if (issues.length) throw new PosError('VALIDATION', 'Certaines informations du projet sont invalides.', issues);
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
      this.s.authorizeServiceWrite('update', 'projects.update', { projectId: current.id, subject: { title: next.name, state: null, fields: values } });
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
      return this.get(current.id);
    });
  }
}
