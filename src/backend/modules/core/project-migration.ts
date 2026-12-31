/**
 * Migration d'un projet vers une autre version publiée de sa méthode (UC-14), ou vers une **copie** de sa méthode (stu-T4,
 * REV-ST-1 : `toKey`, clé dont la filiation remonte, par copies successives, à celle du projet ; jamais l'inverse). Le projet
 * garde sa méthode tant que la migration n'est pas acceptée ; un instantané permet le retour arrière (clé, version et phase)
 * tant que rien n'a été modifié depuis. Chaque objet transformé reçoit un événement d'historique (valeurs perdues comprises).
 */
import { projectSheetFields, vatOf } from '../../../core/vat';
import { handedBackRefusalText } from '../../../core/domain/relay-text';
import { PosError } from '../../../core/contracts/errors';
import { ordersNoLongerCounted } from '../../../core/procurement/pending-impact';
import type { FieldValues, Item, LeftBehindDecision, LeftBehindItem, LeftBehindKind, LeftBehindRecord, MigrationRecord, MigrationStop, Project } from '../../../core/contracts/entities';
import { jsonEqual } from '../../../core/domain/canonical';
import { diffRecords } from '../../../core/domain/diff';
import type { FieldDef, MethodDefinition } from '../../../core/contracts/method';
import { STOPPED_FLOWS_SERVICE, type StoppedFlows } from '../../../core/domain/flows';
import { isPersonField } from '../../../core/domain/fields';
import { findType } from '../../../core/domain/method-model';
import { boardsStoppedBy } from '../../../core/domain/project-boards';
import { twinKey } from '../../../core/domain/method-twin';
import { absentPersons, arrivingPersons, keptPersons, peopleNames, settleMigratedPersons } from './person-names';
import { migrateFieldValues, migrateState, movedRoles, planMethodMigration, withPlaceBack, type CheckedMigrationPlan, type StateMappings } from '../../../core/domain/migration';
import { fieldsGivenBack, itemGivenBack, type GivenBack } from '../../../core/domain/migration-back';
import { currentLeftBehind, deliverableObligations, EVIDENCE_LABELS, evidenceOf as evidenceRuleOf, leftBehindOf, meetingObligations, RESERVES_EXCLUDED_LABEL, resolveRules, type RuleDecisionLike } from '../../../core/domain/obligations';
import { interpretMethod, type MethodModel } from '../../../core/domain/method-reader';
import { logTech } from '../../app/tech-log';
import { parseJson } from '../../util/json';
import { liveEvent } from '../../workspace/aside-events';
import type { WorkspaceSession } from '../../workspace/session';
import { notFound, requireRev } from './errors';
import { fieldIssues } from './items';
import { isProjectTrashed, PROJECT_TRASHED_PHRASE } from '../../../core/domain/project-trash';
import { plural } from '../../../core/domain/text';
// BAO-8, relance 1 de 4a (D-271, CH-215) : données de l'outil d'une ligne budgétaire.
import { toolFields } from '../../../core/domain/tool-fields';

interface MigrationRow {
  id: string;
  project_id: string;
  from_version: string;
  to_version: string;
  at: string;
  by: string;
  snapshot: string;
  event_seq: number;
  reverted_at: string | null;
  reverted_by: string | null;
  /** core.0011 (stu-T4) ; nuls seulement sur une base d'avant la migration (lecture prudente). */
  from_key: string | null;
  to_key: string | null;
}

/** Décision sur un élément resté derrière le projet (`migration_resolutions`, core.0017), avec l'état de la migration qui l'a posée. */
interface ResolutionRow {
  id: string;
  project_id: string;
  migration_id: string;
  element_key: string;
  element_kind: LeftBehindKind;
  element_label: string;
  decision: LeftBehindDecision;
  from_version: string;
  decided_by_account_id: string;
  decided_by: string;
  decided_at: string;
  reverted_at: string | null;
  migration_at: string;
}

const KIND_WORDS: Record<LeftBehindKind, string> = { phase: 'Étape', deliverable: 'Document', meeting: 'Réunion', point: 'Point de validation' };

interface PhaseRowSnapshot {
  phase_key: string;
  position: number;
  status: string;
  entered_at: string | null;
  exited_at: string | null;
  /** M1 : date de fin prévue, gardée avec l'instantané (absente d'un instantané d'avant SM-06 : nulle). */
  planned_end?: string | null;
}

interface Snapshot {
  /** `method_checksum` : contenu de la méthode d'avant ; absent d'un instantané plus ancien. */
  project: { method_key?: string; method_checksum?: string; method_version: string; fields: FieldValues; rev: number; current_phase?: string | null };
  /** État des phases avant la migration (stu-T4) ; absent d'un instantané plus ancien. */
  phases?: PhaseRowSnapshot[];
  items: { id: string; fields: FieldValues; state: string | null; rev: number; phase?: string | null }[];
  /** Ce que chaque module a changé en suivant la nouvelle version (studio-1) ; absent : rien, ou instantané d'avant. */
  modules?: Record<string, unknown>;
}

const REFERENCE_TYPES: ReadonlySet<string> = new Set(['reference', 'references']);

const METHOD_GONE = 'La méthode d’avant ce changement de version n’est plus sur cet ordinateur : le retour automatique n’est plus possible.';

export class ProjectMigrationService {
  constructor(private readonly s: WorkspaceSession) {}

  private allItems(projectId: string): Item[] {
    return this.s.items.list({ projectId, includeDeleted: true });
  }

  /**
   * Méthode cible : la même clé (`toKey` absent ou égal), ou une copie descendante. Refus explicite d'une clé sans filiation
   * vers celle du projet (méthode sans lien, ancêtre, copie importée d'un autre espace : O-STU-7).
   */
  private targetKey(project: Project, toKey: string | undefined, toVersion: string): string {
    if (toKey === undefined || toKey === project.methodKey) return project.methodKey;
    // Filiation portée par la version cible elle-même : une version importée sous la clé d'une copie n'en a pas (O-STU-7).
    const parent = this.s.methods.get(toKey, toVersion).derivedFromKey;
    if (!parent || ![parent, ...this.s.methods.ancestorsOf(parent)].includes(project.methodKey)) {
      throw new PosError(
        'VALIDATION',
        `La méthode « ${this.s.methods.get(toKey, toVersion).name} » n’est pas une copie de la méthode du projet : un projet ne passe qu’à une version de sa méthode ou à une copie qui en descend.`,
        [{ path: 'toKey', message: 'Méthode sans filiation avec celle du projet.' }],
      );
    }
    return toKey;
  }

  /**
   * D-1091 : version quittée par le dernier changement de version en vigueur, où le projet peut revenir après y avoir travaillé. Seul
   * le dernier se défait ainsi : après un retour, c'est le retour lui-même qui est le dernier.
   */
  private wayBack(project: Project, migrationId: string): { row: MigrationRow; key: string; version: string } {
    const row = this.lastLive(project.id);
    if (!row || row.id !== migrationId || row.to_version !== project.methodVersion || (row.to_key ?? project.methodKey) !== project.methodKey) {
      throw new PosError('CONFLICT', 'Ce changement de version n’est plus le dernier du projet : rouvrez la fiche du projet pour voir où il peut revenir.');
    }
    if (!this.knowsVersionLeft(row)) throw new PosError('CONFLICT', METHOD_GONE);
    const snap = this.snapshotOf(row);
    return { row, key: this.keyBefore(snap, snap.project.method_key ?? row.from_key ?? project.methodKey), version: snap.project.method_version };
  }

  private lastLive(projectId: string): MigrationRow | undefined {
    return this.s.db.get<MigrationRow>('SELECT * FROM project_migrations WHERE project_id = ? AND reverted_at IS NULL ORDER BY at DESC, rowid DESC LIMIT 1', projectId);
  }

  /** Ce que le retour rend, par élément ; `''` : la fiche du projet. */
  private givenBack(project: Project, row: MigrationRow, items: readonly Item[], left: MethodDefinition): Map<string, GivenBack> {
    const snap = this.snapshotOf(row);
    const now = this.s.projects.methodOf(project);
    const done = this.s.db.get<{ data: string | null }>(`SELECT data FROM events WHERE correlation_id = ? AND project_id = ? AND entity_kind = 'project' AND action = 'migrated' LIMIT 1`, row.id, project.id);
    const touched = this.touchedSince(project.id, row.event_seq);
    const byId = new Map(items.map((i) => [i.id, i]));
    const people = peopleNames(this.s);
    // Nom d'aujourd'hui d'une personne renommée ou fusionnée ; un élément effacé pour de bon n'est plus relié.
    const settle = (defs: readonly FieldDef[], values: FieldValues): FieldValues =>
      Object.fromEntries(
        Object.entries(values).flatMap(([key, value]) => {
          const def = defs.find((d) => d.key === key);
          const person = def !== undefined && isPersonField(def);
          if (!person && !(def && REFERENCE_TYPES.has(def.type))) return [[key, value]];
          const many = Array.isArray(value);
          const names = (many ? value : [value]).flatMap((v) => (typeof v !== 'string' ? [] : person ? [people.canonical(v)] : byId.has(v) ? [v] : []));
          return names.length === 0 ? [] : [[key, many ? [...new Set(names)] : names[0]!]];
        }),
      );
    const mappings = parseJson<{ stateMappings?: StateMappings }>(done?.data ?? null, {}).stateMappings ?? {};
    const out = new Map<string, GivenBack>();
    const aside: FieldValues = {};
    const fields = settle(projectSheetFields(left), fieldsGivenBack(projectSheetFields(left), projectSheetFields(now), snap.project.fields, project.fields, project.name, touched.get(project.id), aside));
    const unfit = Object.keys(aside).length > 0;
    if (Object.keys(fields).length > 0 || unfit) out.set('', { fields, ...(unfit && { aside }) });
    for (const kept of snap.items) {
      const item = byId.get(kept.id);
      const given = item && itemGivenBack({ left, now, item, kept, mappings, touched: touched.get(kept.id) });
      if (!given) continue;
      const settled = { ...given, fields: settle(findType(left, item.typeKey)?.fields ?? [], given.fields) };
      if (Object.keys(settled.fields).length > 0 || settled.state !== undefined || settled.phase !== undefined || settled.aside) out.set(kept.id, settled);
    }
    return out;
  }

  /** Ce que quelqu'un, ou un automatisme, a écrit depuis ce passage : par élément (ou projet), les informations changées. */
  private touchedSince(projectId: string, seq: number): Map<string, Set<string>> {
    const out = new Map<string, Set<string>>();
    const rows = this.s.db.all<{ entity_id: string; changes: string }>(
      `SELECT entity_id, changes FROM events WHERE project_id = ? AND seq > ? AND entity_kind IN ('item', 'project') AND action NOT IN ('migrated', 'migration_reverted')`,
      projectId,
      seq,
    );
    for (const row of rows) {
      const fields = out.get(row.entity_id) ?? new Set<string>();
      for (const c of parseJson<{ field?: string }[]>(row.changes, [])) if (c.field) fields.add(c.field);
      out.set(row.entity_id, fields);
    }
    return out;
  }

  /** Décisions de l'élément restés derrière le projet, de la plus ancienne à la plus récente, migrations annulées marquées. */
  private resolutionRows(projectId: string): ResolutionRow[] {
    return this.s.db.all<ResolutionRow>(
      `SELECT r.*, m.reverted_at AS reverted_at, m.at AS migration_at FROM migration_resolutions r
       JOIN project_migrations m ON m.id = r.migration_id WHERE r.project_id = ? ORDER BY r.decided_at, r.element_key, r.id`,
      projectId,
    );
  }

  /** Clés des éléments déjà tranchés par une décision en vigueur (migrations annulées exclues). */
  private decidedKeys(projectId: string): Set<string> {
    return new Set(currentLeftBehind(this.resolutionRows(projectId).map((r) => ({ key: r.element_key, migrationReverted: r.reverted_at !== null }))).keys());
  }

  /**
   * Éléments nouveaux restés derrière le projet (Q-MIGRATION), chacun avec la décision donnée. Un élément déjà tranché n'est pas redemandé. Un projet
   * sans aucune ligne d'étape (ancien, reçu) : « aucune ligne » vaut « toutes à venir », jamais « rien à trancher » (relance 1, Z14).
   */
  private leftBehindItems(project: Project, to: MethodModel, resolutions: Record<string, LeftBehindDecision> | undefined): LeftBehindItem[] {
    const states = this.s.db.all<{ phase_key: string; status: string }>('SELECT phase_key, status FROM project_phases WHERE project_id = ?', project.id);
    const raw = leftBehindOf(this.s.methods.model(project.methodKey, project.methodVersion), to, {
      statusOf: (k) => states.find((r) => r.phase_key === k)?.status ?? 'pending',
      currentPhase: project.currentPhase,
      decided: this.decidedKeys(project.id),
    });
    return raw.map((i) => ({ ...i, decision: resolutions?.[i.key] ?? null }));
  }

  /**
   * Ce qui change pour CE projet (E16) : les documents et réunions attendus de chaque version, avec les règles de la méthode lues sur les réponses du
   * projet et les décisions déjà prises (même fonction que le passage d'étape). Calcul pur sur ce qui est lu ; rien n'est écrit.
   */
  private impactsOf(project: Project, from: MethodModel, to: MethodModel): string[] {
    const decisions = this.s.db
      .all<{ phase_key: string | null; point_key: string | null; kind: RuleDecisionLike['kind']; decided_at: string }>(
        'SELECT phase_key, point_key, kind, decided_at FROM milestone_decisions WHERE project_id = ? ORDER BY decided_at DESC, rowid DESC',
        project.id,
      )
      .map((r) => ({ phaseKey: r.phase_key, pointKey: r.point_key, kind: r.kind, decidedAt: r.decided_at }));
    const rulesOf = (m: MethodModel, versionChanges?: { at: string; previous: MethodModel | null }[]) =>
      resolveRules(m, { fieldDefs: m.definition.projectFields, fields: project.fields, decisions, currentPhaseKey: project.currentPhase, title: project.name, ...(versionChanges ? { versionChanges } : {}) });
    const fromRules = rulesOf(from);
    // Le changement lui-même compte : un élément existant qui devient obligatoire alors que son point d'origine est décidé est demandé au prochain point (Z6).
    const toRules = rulesOf(to, [{ at: this.s.now(), previous: from }]);
    const out: string[] = [];
    const compare = <T extends { required: boolean; rule?: { late: boolean } | undefined }>(before: T[], after: T[], idOf: (o: T) => string, labelOf: (o: T) => string, words: { article: string; feminine: boolean; gone: string; added: string }) => {
      const level = (required: boolean) => (required ? 'obligatoire' : words.feminine ? 'facultative' : 'facultatif');
      const was = new Map(before.map((o) => [idOf(o), o]));
      const is = new Map(after.map((o) => [idOf(o), o]));
      for (const [id, o] of is) {
        const old = was.get(id);
        // Un élément nouveau et facultatif n'« devient » rien : il est ajouté (SM-30 D3, confié à SM-34).
        if (!old && !o.required) out.push(`${words.article} « ${labelOf(o)} » ${words.added} (${level(false)}) pour ce projet.`);
        else if (!old || old.required !== o.required) out.push(`${words.article} « ${labelOf(o)} » devient ${level(o.required)} pour ce projet.${o.rule?.late && o.required ? ' Son point de contrôle d’origine est déjà décidé : rien n’est rouvert, il sera demandé au prochain point.' : ''}`);
      }
      for (const [id, o] of was) if (!is.has(id)) out.push(`${words.article} « ${labelOf(o)} » ${words.gone} pour ce projet.`);
    };
    const fromDeliverables = deliverableObligations(from, fromRules);
    const toDeliverables = deliverableObligations(to, toRules);
    compare(fromDeliverables, toDeliverables, (o) => o.deliverable.id, (o) => o.deliverable.label, { article: 'Le document', feminine: false, gone: 'n’est plus demandé', added: 'est ajouté' });
    // Mandat D-288, tranche j2 (L2.4-i) : une preuve exigée au jalon qui change pour un document demandé des deux côtés est dite au
    // chef de projet qui migre ; un point déjà décidé n'est jamais rouvert (Q-RETROACTIF). Passage de la coordination à l'intégration.
    const evidenceOf = (d: { evidence?: { level: keyof typeof EVIDENCE_LABELS } | undefined }) => EVIDENCE_LABELS[d.evidence?.level ?? 'state'];
    // Mandat D-288, tranche v4-suites (A, passage j2b P1) : au même niveau, l'option des réserves (absente = acceptées) est comparée
    // aussi ; la phrase reprend le libellé du noyau (`RESERVES_EXCLUDED_LABEL`), sans seconde copie.
    const reservesOf = (d: Parameters<typeof evidenceRuleOf>[0]) => evidenceRuleOf(d).reserves ?? 'accepted';
    const visaWords = RESERVES_EXCLUDED_LABEL.replace(/ ne suffit pas$/, '').replace(/^U/, 'u');
    const beforeById = new Map(fromDeliverables.map((o) => [o.deliverable.id, o.deliverable]));
    for (const o of toDeliverables) {
      const old = beforeById.get(o.deliverable.id);
      if (old && evidenceOf(old) !== evidenceOf(o.deliverable)) {
        out.push(`Le document « ${o.deliverable.label} » : preuve exigée au jalon « ${evidenceOf(old)} » → « ${evidenceOf(o.deliverable)} » pour les points à venir ; un point déjà décidé n’est pas rouvert.`);
      } else if (old && reservesOf(old) !== reservesOf(o.deliverable)) {
        const now = reservesOf(o.deliverable) === 'excluded' ? 'ne suffit plus' : 'suffit de nouveau';
        out.push(`Le document « ${o.deliverable.label} » : ${visaWords} ${now}, pour les points à venir ; un point déjà décidé n’est pas rouvert.`);
      }
    }
    compare(meetingObligations(from, fromRules), meetingObligations(to, toRules), (o) => o.meeting.id, (o) => o.meeting.label, { article: 'La réunion', feminine: true, gone: 'n’est plus demandée', added: 'est ajoutée' });
    // Mandat D-288, tranche j3 (EXT-A-4) : un jalon qui devient (ou cesse d'être) « approbation réservée au rôle » est dit au chef de
    // projet qui migre ; une décision déjà prise n'est jamais rouverte. Passage de la coordination à l'intégration (PI-7, P3).
    const reservedOf = (m: MethodModel) => {
      const def = m.definition;
      const roles = new Map((def.projectRoles ?? []).map((r) => [r.key, r.label] as const));
      const out = new Map<string, { label: string; role: string; strict: boolean }>();
      const add = (key: string, label: string, ms: { approval?: string | undefined; deciderRole?: string | undefined; strict?: boolean | undefined } | undefined) => {
        if (ms?.approval === 'reserved' && ms.deciderRole) out.set(key, { label, role: roles.get(ms.deciderRole) ?? ms.deciderRole, strict: ms.strict === true });
      };
      for (const p of def.phases) {
        add(`exit:${p.key}`, `sortie de l’étape « ${p.label} »`, p.exit);
        for (const pt of p.points ?? []) add(`point:${pt.id}`, `point « ${pt.label} »`, pt);
      }
      add('closure', 'clôture du projet', def.closure);
      return out;
    };
    const reservedBefore = reservedOf(from);
    const reservedAfter = reservedOf(to);
    for (const [key, r] of reservedAfter) {
      const old = reservedBefore.get(key);
      if (!old || old.role !== r.role) out.push(`Jalon ${r.label} : approbation réservée au rôle « ${r.role} » pour les décisions à venir ; aucune décision prise n’est rouverte.`);
      // D-770 : le blocage strict change ce qui est permis, il se dit donc à part.
      if (r.strict && !old?.strict) out.push(`Jalon ${r.label} : une décision prise par une autre personne que le décideur sera refusée.`);
      else if (!r.strict && old?.strict) out.push(`Jalon ${r.label} : une décision prise par une autre personne n’est plus refusée, seulement notée.`);
    }
    for (const [key, r] of reservedBefore) if (!reservedAfter.has(key)) out.push(`Jalon ${r.label} : l’approbation n’est plus réservée au rôle « ${r.role} » ; le décideur attendu redevient une information.`);
    return out;
  }

  /** Automatismes (D-603) et tableaux ajoutés (D-606) du projet que la version visée arrête : annoncés, jamais bloquants. */
  private stopsOf(projectId: string, from: MethodDefinition, to: MethodDefinition): MigrationStop[] {
    const flows = this.s.service<StoppedFlows>(STOPPED_FLOWS_SERVICE, () => () => [])(projectId, from, to);
    const boards = boardsStoppedBy(from, to, this.s.projects.boards(projectId));
    return [...flows.map((f) => ({ kind: 'flow' as const, ...f })), ...boards.map((b) => ({ kind: 'board' as const, name: b.name, why: b.why }))];
  }

  /** Personnes que le passage inscrira : un texte qui devient « Personne » ou « Plusieurs personnes » (D-613). */
  private newPeople(project: Project, items: readonly Item[], from: MethodDefinition, to: MethodDefinition): string[] {
    const moved = (a: readonly FieldDef[], b: readonly FieldDef[], values: FieldValues, title: string) => ({ from: a, to: b, values: migrateFieldValues([...a], [...b], values, title).values });
    const names = arrivingPersons(this.s, [
      ...items.flatMap((i) => {
        const [a, b] = [findType(from, i.typeKey), findType(to, i.typeKey)];
        return a && b ? [moved(a.fields, b.fields, i.fields, i.title)] : [];
      }),
      moved(projectSheetFields(from), projectSheetFields(to), project.fields, project.name),
    ]);
    if (names.length === 0) return [];
    const shown = names.slice(0, 5).map((n) => `« ${n} »`).join(', ');
    return [`${plural(names.length, 'personne entrera', 'personnes entreront')} dans la liste des personnes : ${shown}${names.length > 5 ? '…' : '.'}`];
  }

  /** Personnes retirées de la liste depuis, que les valeurs rendues y remettront. */
  private peopleGivenBack(given: ReadonlyMap<string, GivenBack>, items: readonly Item[], to: MethodDefinition): string[] {
    const types = new Map(items.map((i) => [i.id, i.typeKey]));
    const names = absentPersons(this.s, [...given].map(([id, g]) => ({ defs: id === '' ? to.projectFields : (findType(to, types.get(id) ?? '')?.fields ?? []), values: g.fields })));
    return names.length === 0 ? [] : [`${plural(names.length, 'personne reviendra', 'personnes reviendront')} dans la liste des personnes : ${names.map((n) => `« ${n} »`).join(', ')}.`];
  }

  plan(projectId: string, toVersion: string, mappings: StateMappings = {}, toKey?: string, resolutions?: Record<string, LeftBehindDecision>, back?: string): CheckedMigrationPlan {
    const project = this.s.projects.get(projectId);
    if (back !== undefined) {
      const way = this.wayBack(project, back);
      const left = this.s.methods.definition(way.key, way.version);
      return this.planAgainst(project, left, mappings, resolutions, this.givenBack(project, way.row, this.allItems(project.id), left));
    }
    const key = this.targetKey(project, toKey, toVersion);
    if (key === project.methodKey && toVersion === project.methodVersion) throw new PosError('VALIDATION', 'Le projet utilise déjà cette version de la méthode.');
    const target = this.s.methods.get(key, toVersion);
    if (target.status === 'draft') throw new PosError('VALIDATION', 'Seule une version publiée peut être cible d’un changement de version.');
    if (target.status === 'deprecated') {
      const what = key === project.methodKey ? `La version ${toVersion}` : `La version ${toVersion} de « ${target.name} »`;
      throw new PosError('VALIDATION', `${what} est archivée : elle ne peut pas être la cible d’un changement de version.`);
    }
    return this.planAgainst(project, target.definition, mappings, resolutions);
  }

  /** Plan vers une définition donnée, enregistrée ou non (D-783 : l'ajout d'un espace se montre avant d'exister). Rien n'est écrit. */
  planAgainst(project: Project, to: MethodDefinition, mappings: StateMappings = {}, resolutions?: Record<string, LeftBehindDecision>, given?: ReadonlyMap<string, GivenBack>): CheckedMigrationPlan {
    const projectId = project.id;
    const model = interpretMethod(to);
    const from = this.s.projects.methodOf(project);
    const items = this.allItems(projectId);
    const plan = planMethodMigration({
      projectId,
      from,
      to,
      projectName: project.name,
      projectFields: project.fields,
      items,
      mappings,
      currentPhase: project.currentPhase,
      phaseStates: this.s.db.all<{ phase_key: string; status: string }>('SELECT phase_key, status FROM project_phases WHERE project_id = ? ORDER BY position', projectId).map((r) => ({ key: r.phase_key, status: r.status })),
      leftBehind: this.leftBehindItems(project, model, resolutions),
      ...(given && { given }),
    });
    plan.impacts = [
      ...this.impactsOf(project, this.s.methods.model(project.methodKey, project.methodVersion), model),
      ...movedRoles(from, to, items),
      ...[ordersNoLongerCounted(from, to, items, vatOf(project.fields))].filter((x) => x !== null),
      ...this.newPeople(project, items, from, to),
      ...(given ? this.peopleGivenBack(given, items, to) : []),
    ];
    plan.stops = this.stopsOf(projectId, from, to);
    if (isProjectTrashed(project)) plan.blocking.push('Ce projet est supprimé : restaurez-le avant de changer sa version de méthode.');
    else if (project.status !== 'active') plan.blocking.push('Le projet est clôturé ou archivé : il ne peut pas changer de version de méthode.');
    else if (this.s.handedBack(project.id)) plan.blocking.push('Le projet a été rendu depuis ce poste : il ne peut pas y changer de version de méthode.');
    return plan;
  }

  /** Copie rendue (F3D, C4) : refus en entier, sans jeton ni ligne au Journal. */
  private refuseHandedBack(projectId: string): void {
    const back = this.s.handedBack(projectId);
    if (!back) return;
    const name = back.to ?? 'une autre personne';
    throw new PosError('FORBIDDEN', handedBackRefusalText({ counterpartName: name, handedBackAt: back.at }), { reason: 'handed_back_read_only', projectId, counterpartName: name, handedBackAt: back.at });
  }

  migrate(params: { id: string; rev: number; toVersion: string; toKey?: string | undefined; stateMappings?: StateMappings | undefined; acceptDataLoss?: boolean | undefined; resolutions?: Record<string, LeftBehindDecision> | undefined; back?: string | undefined }): {
    project: Project;
    migration: MigrationRecord;
  } {
    return this.s.tx(() => {
      const project = this.s.projects.get(params.id);
      requireRev(project.rev, params.rev);
      if (isProjectTrashed(project)) throw new PosError('FORBIDDEN', PROJECT_TRASHED_PHRASE);
      this.refuseHandedBack(project.id);
      const mappings = params.stateMappings ?? {};
      const way = params.back === undefined ? null : this.wayBack(project, params.back);
      if (way && way.version !== params.toVersion) throw new PosError('CONFLICT', `Ce retour mène à la version ${way.version} de la méthode : examinez-le de nouveau.`);
      const toKey = way?.key ?? this.targetKey(project, params.toKey, params.toVersion);
      const plan = this.plan(project.id, params.toVersion, mappings, toKey, params.resolutions, params.back);
      // Un élément déjà tranché ne se retranche pas ici : seule la même personne peut repasser un « non applicable » en « à compléter » (D-145).
      const decided = this.decidedKeys(project.id);
      const already = Object.keys(params.resolutions ?? {}).filter((k) => decided.has(k));
      if (already.length) {
        throw new PosError('VALIDATION', 'Une décision porte sur un élément déjà tranché : elle est reportée telle quelle, seule la personne qui l’a validée peut la changer.', already.map((k) => ({ path: `resolutions.${k}`, message: 'Élément déjà tranché.' })));
      }
      const unknown = Object.keys(params.resolutions ?? {}).filter((k) => !plan.leftBehind.some((i) => i.key === k));
      if (unknown.length) {
        throw new PosError('VALIDATION', 'Une décision porte sur un élément qui n’est pas resté derrière le projet.', unknown.map((k) => ({ path: `resolutions.${k}`, message: 'Élément inconnu.' })));
      }
      if (plan.blocking.length) {
        // (J) : une ligne au journal technique (méthode d'API, clé@version, nombre) ; ni libellé d'étape ou de document, ni valeur, ni nom (liste fermée du journal).
        const undecided = plan.leftBehind.filter((i) => i.decision === null).length;
        logTech({ code: 'MIGRATION_REFUSED', method: 'projects.migrate', ref: `${toKey}@${params.toVersion}`, count: undecided > 0 ? undecided : plan.blocking.length });
        throw new PosError('VALIDATION', plan.blocking[0]!, plan.blocking.map((message) => ({ message })));
      }
      const missing = plan.stateMappings.filter((m) => {
        const target = mappings[m.typeKey]?.[m.fromState];
        return !target || !m.candidates.some((c) => c.key === target);
      });
      if (missing.length) {
        throw new PosError(
          'VALIDATION',
          'Choisissez le nouvel état des éléments dont l’état disparaît.',
          missing.map((m) => ({ path: `stateMappings.${m.typeKey}.${m.fromState}`, message: `État « ${m.fromLabel} » (${plural(m.itemCount, 'élément', 'éléments')}) : correspondance requise.` })),
        );
      }
      if (plan.dataLoss.length > 0 && !params.acceptDataLoss) {
        throw new PosError('VALIDATION', `Ce changement de version supprime ${plural(plan.dataLoss.length, 'valeur', 'valeurs')} : confirmez explicitement la perte (${plan.dataLoss.length > 1 ? 'elles restent' : 'elle reste'} dans l’historique).`, plan.dataLoss);
      }

      const from = this.s.projects.methodOf(project);
      const to = this.s.methods.definition(toKey, params.toVersion);
      const items = this.allItems(project.id);
      const given = way ? this.givenBack(project, way.row, items, to) : new Map<string, GivenBack>();
      const settleBack = keptPersons(this.s);
      const givenTo = (id: string, defs: readonly FieldDef[]) => (given.has(id) ? settleBack(defs, given.get(id)!.fields) : {});
      const migrationId = this.s.newEntityId();
      const snapshot: Snapshot = {
        project: { method_key: project.methodKey, method_checksum: this.s.methods.get(project.methodKey, project.methodVersion).checksum, method_version: project.methodVersion, fields: project.fields, rev: project.rev, current_phase: project.currentPhase },
        items: items.map((i) => ({ id: i.id, fields: i.fields, state: i.state, rev: i.rev, phase: i.phase })),
        phases: this.s.db.all<PhaseRowSnapshot>(
          'SELECT phase_key, position, status, entered_at, exited_at, planned_end FROM project_phases WHERE project_id = ? ORDER BY position',
          project.id,
        ),
      };
      const now = this.s.now();
      const who = this.s.actor.name;

      for (const item of items) {
        const fromType = findType(from, item.typeKey)!;
        const toType = findType(to, item.typeKey)!;
        const { values: moved, dropped } = migrateFieldValues([...fromType.fields, ...toolFields(from, item.typeKey)], [...toType.fields, ...toolFields(to, item.typeKey)], item.fields, item.title, givenTo(item.id, toType.fields));
        const values = settleMigratedPersons(this.s, fromType.fields, toType.fields, moved);
        const placed = withPlaceBack(item, given.get(item.id));
        const { state } = migrateState(from, to, placed, mappings);
        const phase = placed.phase && to.phases.some((p) => p.key === placed.phase) ? placed.phase : null;
        const changes = [
          ...diffRecords(item.fields, values, 'fields.'),
          ...diffRecords({ state: item.state }, { state }),
          ...diffRecords({ phase: item.phase }, { phase }),
        ];
        if (changes.length === 0 && !this.storedOtherwise(item.id, values)) continue;
        this.s.db.run(
          'UPDATE items SET fields = ?, state = ?, phase = ?, updated_at = ?, updated_by = ?, rev = rev + 1 WHERE id = ?',
          JSON.stringify(values),
          state,
          phase,
          now,
          who,
          item.id,
        );
        this.s.record({
          projectId: project.id,
          entityKind: 'item',
          entityId: item.id,
          action: 'migrated',
          changes,
          data: { ref: item.ref, fromVersion: project.methodVersion, toVersion: params.toVersion, ...(toKey !== project.methodKey ? { fromKey: project.methodKey, toKey } : {}), dropped },
          correlationId: migrationId,
        });
      }
      // Éléments restés derrière le projet (D-145) : une ligne par décision, nom et date ; écrites AVANT l'événement « migré » (le retour arrière
      // reste possible tant que rien d'autre n'est fait) ; la première décision d'un élément n'est jamais effacée.
      for (const item of plan.leftBehind) {
        this.insertResolution(project, migrationId, item, item.decision!, project.methodVersion, now);
      }
      const projectValues = migrateFieldValues(projectSheetFields(from), projectSheetFields(to), project.fields, project.name, givenTo('', projectSheetFields(to)));
      projectValues.values = settleMigratedPersons(this.s, projectSheetFields(from), projectSheetFields(to), projectValues.values);
      const currentPhase = to.phases.length === 0 ? null : project.currentPhase;
      this.s.db.run(
        'UPDATE projects SET method_key = ?, method_version = ?, fields = ?, current_phase = ?, updated_at = ?, updated_by = ?, rev = rev + 1 WHERE id = ?',
        toKey,
        params.toVersion,
        JSON.stringify(projectValues.values),
        currentPhase,
        now,
        who,
        project.id,
      );
      // Avant l'événement « migré » : ce que les modules inscrivent au Journal n'empêche pas le retour à l'ancienne version.
      for (const [id, m] of this.s.projectMigrationHooks) {
        const saved = m.afterProjectMigrate!(this.s, { projectId: project.id, from, to, toVersion: params.toVersion, migrationId, now });
        if (saved !== undefined) snapshot.modules = { ...snapshot.modules, [id]: saved };
      }
      // Méthode cible à phases : état des phases créé ou complété (phase courante inchangée si elle existe).
      // Depuis une méthode sans étapes, la première étape entre au moment de la migration (jamais à la création du projet, D-160).
      this.s.phases.sync(this.s.projects.get(project.id), to, from.phases.length === 0 ? now : undefined);
      // Une étape qui reprend désormais une date de la fiche (D-1376) la reçoit, si son jalon n'en a pas ; avant l'événement « migré », comme ci-dessus.
      this.s.phases.followSheet(project.id, null);
      const ev = this.s.record({
        projectId: project.id,
        entityKind: 'project',
        entityId: project.id,
        action: 'migrated',
        changes: [
          ...(toKey !== project.methodKey ? [{ field: 'methodKey', before: project.methodKey, after: toKey }] : []),
          { field: 'methodVersion', before: project.methodVersion, after: params.toVersion },
          ...diffRecords(project.fields, projectValues.values, 'fields.'),
        ],
        data: {
          migrationId,
          stateMappings: mappings,
          ...(way && { back: way.row.id, givenBack: plan.givenBack?.length ?? 0 }),
          dataLoss: plan.dataLoss.length,
          ruleViolations: plan.ruleViolations.length,
          // Usages retirés alors que des éléments les utilisent (EC-22) : tracés, sans blocage.
          lostTraits: plan.lostTraits.filter((t) => t.itemCount > 0).map(({ typeKey, trait, itemCount }) => ({ typeKey, trait, itemCount })),
        },
        correlationId: migrationId,
      });
      // R1 : tout était passé et une étape neuve se trouve à la suite ; « À compléter » la rend courante (avancer n'est pas rouvrir).
      if (this.s.projects.get(project.id).currentPhase === null) {
        const first = to.phases.find((p) => plan.leftBehind.some((i) => i.key === `phase:${p.key}` && i.decision === 'complete'));
        if (first) {
          this.s.db.run(`UPDATE project_phases SET status = 'active', entered_at = ? WHERE project_id = ? AND phase_key = ?`, now, project.id, first.key);
          this.s.db.run('UPDATE projects SET current_phase = ? WHERE id = ?', first.key, project.id);
        }
      }
      this.s.db.run(
        `INSERT INTO project_migrations (id, project_id, from_version, to_version, at, by, snapshot, event_seq, from_key, to_key) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        migrationId,
        project.id,
        project.methodVersion,
        params.toVersion,
        now,
        who,
        JSON.stringify(snapshot),
        ev.seq,
        project.methodKey,
        toKey,
      );
      return { project: this.s.projects.get(project.id), migration: this.record(this.row(migrationId)) };
    });
  }

  private row(id: string): MigrationRow {
    const row = this.s.db.get<MigrationRow>('SELECT * FROM project_migrations WHERE id = ?', id);
    if (!row) throw notFound('Migration', id);
    return row;
  }

  /**
   * Annulable tant que rien n'a été fait dans le projet depuis la migration. Un ancien refus d'accès inscrit à l'historique
   * (`access_denial`) n'est pas un geste, une ligne d'équipe (`team`, D-548) ne change rien au projet : ils ne comptent
   * pas. Un ancien changement de droits ou de propriétaire compte (CH-207). Un passage suivant déjà annulé ne compte pas
   * non plus : le projet est revenu où il était. Projet reçu par fichier sans la version quittée : rien où revenir.
   */
  private revertible(row: MigrationRow): boolean {
    if (row.reverted_at || !this.knowsVersionLeft(row)) return false;
    const later = this.s.db.get<{ n: number }>(
      `SELECT COUNT(*) AS n FROM events WHERE project_id = ? AND seq > ? AND entity_kind NOT IN ('access_denial', 'team') AND ${liveEvent(this.s.db, 'events')}
        AND NOT EXISTS (SELECT 1 FROM project_migrations m WHERE m.id = events.correlation_id AND m.project_id = events.project_id AND m.reverted_at IS NOT NULL)`,
      row.project_id,
      row.event_seq,
    );
    return Number(later?.n ?? 0) === 0;
  }

  private knowsVersionLeft(row: MigrationRow): boolean {
    const snap = this.snapshotOf(row);
    try {
      this.s.methods.definition(snap.project.method_key ?? row.from_key ?? this.s.projects.get(row.project_id).methodKey, snap.project.method_version);
      return true;
    } catch (e) {
      if (e instanceof PosError && e.code === 'NOT_FOUND') return false;
      throw e;
    }
  }

  private snapshotOf(row: MigrationRow): Snapshot {
    return parseJson<Snapshot>(row.snapshot, { project: { method_version: row.from_version, fields: {}, rev: 0 }, items: [] });
  }

  /** Personnes retirées de la liste depuis, que le retour arrière y remettrait. */
  private peopleBack(row: MigrationRow, key: string): string[] {
    const snap = this.snapshotOf(row);
    const before = this.s.methods.definition(snap.project.method_key ?? key, snap.project.method_version);
    const types = new Map(this.s.db.all<{ id: string; type_key: string }>('SELECT id, type_key FROM items WHERE project_id = ?', row.project_id).map((r) => [r.id, r.type_key]));
    return absentPersons(this.s, [{ defs: before.projectFields, values: snap.project.fields }, ...snap.items.map((i) => ({ defs: findType(before, types.get(i.id) ?? '')?.fields ?? [], values: i.fields }))]);
  }

  private record(row: MigrationRow): MigrationRecord {
    // Colonnes de core.0011 (stu-T4) ; repli prudent sur la clé du projet si elles sont vides.
    const key = row.from_key && row.to_key ? null : this.s.projects.get(row.project_id).methodKey;
    const revertible = this.revertible(row);
    const peopleBack = revertible ? this.peopleBack(row, row.from_key ?? key!) : [];
    return {
      id: row.id,
      projectId: row.project_id,
      fromVersion: row.from_version,
      toVersion: row.to_version,
      fromKey: row.from_key ?? key!,
      toKey: row.to_key ?? key!,
      at: row.at,
      by: row.by,
      revertedAt: row.reverted_at,
      revertedBy: row.reverted_by,
      revertible,
      ...(peopleBack.length ? { peopleBack } : {}),
    };
  }

  list(projectId: string): MigrationRecord[] {
    const project = this.s.projects.get(projectId);
    const last = this.lastLive(projectId)?.id;
    return this.s.db.all<MigrationRow>('SELECT * FROM project_migrations WHERE project_id = ? ORDER BY at DESC, rowid DESC', projectId).map((r) => {
      const record = this.record(r);
      if (r.id !== last || record.revertible) return record;
      try {
        const { key, version } = this.wayBack(project, r.id);
        return { ...record, back: { key, version } };
      } catch (e) {
        // Version quittée absente de cet ordinateur, ou projet passé ailleurs depuis : la ligne le dit sans proposer de retour.
        if (e instanceof PosError && e.code === 'CONFLICT') return record;
        throw e;
      }
    });
  }

  private insertResolution(project: Project, migrationId: string, item: Pick<LeftBehindItem, 'key' | 'kind' | 'label'>, decision: LeftBehindDecision, version: string, nowAt: string): void {
    // L'ordre des décisions d'un même élément ne dépend que de leur date (le `rowid` n'est pas répliqué) : une date strictement croissante par élément.
    const last = this.s.db.get<{ at: string | null }>('SELECT MAX(decided_at) AS at FROM migration_resolutions WHERE project_id = ? AND element_key = ?', project.id, item.key)?.at ?? null;
    const now = last !== null && nowAt <= last ? new Date(Date.parse(last) + 1).toISOString() : nowAt;
    this.s.db.run(
      `INSERT INTO migration_resolutions (id, project_id, migration_id, element_key, element_kind, element_label, decision, from_version, decided_by_account_id, decided_by, decided_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      this.s.newEntityId(),
      project.id,
      migrationId,
      item.key,
      item.kind,
      item.label,
      decision,
      version,
      this.s.actor.id,
      this.s.actor.name,
      now,
    );
    this.s.record({
      projectId: project.id,
      entityKind: 'project',
      entityId: project.id,
      action: 'left_behind_decided',
      changes: [],
      data: {
        migrationId,
        key: item.key,
        decision,
        summary:
          decision === 'not_applicable'
            ? `${KIND_WORDS[item.kind]} « ${item.label} » : non applicable — projet géré sous la version ${version} (validé par ${this.s.actor.name})`
            : `${KIND_WORDS[item.kind]} « ${item.label} » : à compléter (décidé par ${this.s.actor.name})`,
      },
      correlationId: migrationId,
    });
  }

  /** Toutes les décisions prises sur les éléments restés derrière le projet, la plus récente d'abord ; `active` : celle qui compte aujourd'hui. */
  resolutions(projectId: string): LeftBehindRecord[] {
    this.s.projects.get(projectId);
    const rows = this.resolutionRows(projectId);
    const live = currentLeftBehind(rows.map((r) => ({ key: r.element_key, id: r.id, migrationReverted: r.reverted_at !== null })));
    return rows
      .map((r) => ({
        id: r.id,
        migrationId: r.migration_id,
        key: r.element_key,
        kind: r.element_kind,
        label: r.element_label,
        decision: r.decision,
        version: r.from_version,
        decidedBy: r.decided_by,
        decidedAt: r.decided_at,
        active: live.get(r.element_key)?.id === r.id,
      }))
      .reverse();
  }

  /**
   * « Repasser en À compléter » (D-145) : un « non applicable » validé redevient « à compléter » par la même personne ; une ligne de plus,
   * les deux décisions restent à l'historique. Rien n'est rouvert.
   */
  resolveLeftBehind(params: { id: string; rev: number; key: string; decision: LeftBehindDecision }): Project {
    return this.s.tx(() => {
      const project = this.s.projects.get(params.id);
      requireRev(project.rev, params.rev);
      if (isProjectTrashed(project)) throw new PosError('FORBIDDEN', PROJECT_TRASHED_PHRASE);
      this.refuseHandedBack(project.id);
      this.s.projects.assertWritable(project);
      const rows = this.resolutionRows(project.id).filter((r) => r.element_key === params.key && r.reverted_at === null);
      const current = rows.at(-1);
      if (!current) throw new PosError('VALIDATION', 'Cet élément n’a pas été tranché lors d’un changement de version.');
      if (current.decision !== 'not_applicable' || params.decision !== 'complete') {
        throw new PosError('VALIDATION', 'Seul un « Non applicable » peut être repassé en « À compléter ».');
      }
      if (current.decided_by_account_id !== this.s.actor.id) {
        throw new PosError('FORBIDDEN', `Seule la personne qui a validé ce « Non applicable » peut le repasser en « À compléter » (${current.decided_by}).`);
      }
      this.insertResolution(project, current.migration_id, { key: current.element_key, kind: current.element_kind, label: current.element_label }, 'complete', current.from_version, this.s.now());
      this.s.db.run('UPDATE projects SET updated_at = ?, updated_by = ?, rev = rev + 1 WHERE id = ?', this.s.now(), this.s.actor.name, project.id);
      return this.s.projects.get(project.id);
    });
  }

  /** D-619 : la base garde une valeur que la lecture écarte (calcul hors limites) : elle part avec l'ancienne version de la méthode. */
  private storedOtherwise(id: string, fields: FieldValues): boolean {
    return !jsonEqual(parseJson<FieldValues>(this.s.db.get<{ fields: string }>('SELECT fields FROM items WHERE id = ?', id)!.fields, {}), fields);
  }

  /**
   * Méthode d'avant le changement de version. En équipe, son nom court a pu passer à une autre, au contenu différent (`team/changes/twin-methods.ts`) :
   * l'instantané garde l'empreinte de la bonne. Un instantané plus ancien n'en a pas : celle, ou la copie, qui sait lire toutes ses fiches.
   */
  private keyBefore(snap: Snapshot, key: string): string {
    const version = snap.project.method_version;
    const sum = snap.project.method_checksum;
    const held = (k: string): string | undefined => this.s.db.get<{ checksum: string }>('SELECT checksum FROM method_versions WHERE method_key = ? AND version = ?', k, version)?.checksum;
    if (sum !== undefined) {
      if (held(key) === sum) return key;
      const twin = twinKey(key, sum);
      if (held(twin) !== undefined) return twin;
      throw new PosError('CONFLICT', METHOD_GONE);
    }
    const copies = this.s.db.all<{ key: string }>('SELECT method_key AS key FROM method_versions WHERE derived_from_key = ? AND derived_from_version = version AND version = ? ORDER BY method_key', key, version);
    const readable = [key, ...copies.map((c) => c.key)].find((k) => {
      const definition = this.s.methods.definition(k, version);
      // D-1091 : un élément a pu être supprimé définitivement depuis ; il ne dit plus rien de la méthode.
      return snap.items.every((i) => {
        const typeKey = this.s.db.get<{ type_key: string }>('SELECT type_key FROM items WHERE id = ?', i.id)?.type_key;
        return typeKey === undefined || fieldIssues(definition, typeKey, i.fields)?.length === 0;
      });
    });
    if (readable === undefined) throw new PosError('CONFLICT', METHOD_GONE);
    return readable;
  }

  revert(params: { id: string; rev: number; migrationId: string }): Project {
    return this.s.tx(() => {
      const project = this.s.projects.get(params.id);
      requireRev(project.rev, params.rev);
      if (isProjectTrashed(project)) throw new PosError('FORBIDDEN', PROJECT_TRASHED_PHRASE);
      this.refuseHandedBack(project.id);
      const row = this.row(params.migrationId);
      if (row.project_id !== project.id) throw notFound('Migration', params.migrationId);
      if (row.reverted_at) throw new PosError('CONFLICT', 'Ce changement de version a déjà été annulé.');
      if (!this.revertible(row)) {
        throw new PosError('CONFLICT', 'Le projet a été modifié depuis le changement de version : le retour automatique n’est plus possible.');
      }
      const snap = this.snapshotOf(row);
      const backKey = this.keyBefore(snap, snap.project.method_key ?? row.from_key ?? project.methodKey);
      const before = this.s.methods.definition(backKey, snap.project.method_version);
      // Les valeurs gardées citent les personnes d'alors : elles reviennent sous leur nom d'aujourd'hui.
      const settle = keptPersons(this.s);
      const now = this.s.now();
      const who = this.s.actor.name;
      for (const saved of snap.items) {
        const current = this.s.items.get(saved.id);
        const savedPhase = saved.phase ?? null;
        const fields = settle(findType(before, current.typeKey)?.fields ?? [], saved.fields);
        const changes = [
          ...diffRecords(current.fields, fields, 'fields.'),
          ...diffRecords({ state: current.state }, { state: saved.state }),
          ...diffRecords({ phase: current.phase }, { phase: savedPhase }),
        ];
        if (changes.length === 0 && !this.storedOtherwise(saved.id, saved.fields)) continue;
        this.s.db.run(
          'UPDATE items SET fields = ?, state = ?, phase = ?, updated_at = ?, updated_by = ?, rev = rev + 1 WHERE id = ?',
          JSON.stringify(fields),
          saved.state,
          savedPhase,
          now,
          who,
          saved.id,
        );
        this.s.record({ projectId: project.id, entityKind: 'item', entityId: saved.id, action: 'migration_reverted', changes, data: { ref: current.ref }, correlationId: row.id });
      }
      for (const [id, saved] of Object.entries(snap.modules ?? {})) this.s.projectMigrationHooks.get(id)?.afterProjectMigrationRevert?.(this.s, { projectId: project.id, migrationId: row.id, now, saved });
      this.s.db.run(
        'UPDATE projects SET method_key = ?, method_version = ?, fields = ?, current_phase = ?, updated_at = ?, updated_by = ?, rev = rev + 1 WHERE id = ?',
        backKey,
        snap.project.method_version,
        JSON.stringify(settle(projectSheetFields(before), snap.project.fields)),
        snap.project.current_phase ?? null,
        now,
        who,
        project.id,
      );
      this.s.db.run('UPDATE project_migrations SET reverted_at = ?, reverted_by = ? WHERE id = ?', now, who, row.id);
      // État des phases rendu tel qu'avant la migration (stu-T4) ; instantané plus ancien : complété pour la méthode rétablie.
      if (snap.phases) {
        this.s.db.run('DELETE FROM project_phases WHERE project_id = ?', project.id);
        for (const ph of snap.phases) {
          this.s.db.run(
            'INSERT INTO project_phases (project_id, phase_key, position, status, entered_at, exited_at, planned_end) VALUES (?, ?, ?, ?, ?, ?, ?)',
            project.id,
            ph.phase_key,
            ph.position,
            ph.status,
            ph.entered_at,
            ph.exited_at,
            ph.planned_end ?? null,
          );
        }
      } else {
        const restored = this.s.projects.get(project.id);
        this.s.phases.sync(restored, this.s.projects.methodOf(restored));
      }
      this.s.record({
        projectId: project.id,
        entityKind: 'project',
        entityId: project.id,
        action: 'migration_reverted',
        changes: [
          ...(backKey !== project.methodKey ? [{ field: 'methodKey', before: project.methodKey, after: backKey }] : []),
          { field: 'methodVersion', before: project.methodVersion, after: snap.project.method_version },
        ],
        data: { migrationId: row.id },
        correlationId: row.id,
      });
      return this.s.projects.get(project.id);
    });
  }
}
