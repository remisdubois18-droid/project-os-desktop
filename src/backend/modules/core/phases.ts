/**
 * Phases, jalons et clôture (UC-09, UC-20, UC-22). Le noyau contrôle les prérequis ; la décision reste
 * humaine, motivée quand il le faut, et enregistrée de façon immuable (table en ajout seul).
 */
import { PosError } from '../../../core/contracts/errors';
import type {
  CheckResult,
  ClosureOverview,
  LeftBehindDecision,
  LeftBehindKind,
  Item,
  MilestoneApprovalView,
  MilestoneDecision,
  MilestoneDecisionKind,
  PhaseOverview,
  PhaseState,
  PhaseStatus,
  PointOverview,
  Project,
  ProjectRoleAbsence,
  ProjectRoleView,
} from '../../../core/contracts/entities';
import type { MethodDefinition, MilestoneApproval, MilestoneDef } from '../../../core/contracts/method';
import { formatDateFr, isIsoDate } from '../../../core/domain/dates';
import { planPhaseRows } from '../../../core/domain/phase-rows';
import { interpretMethod, type MethodModel, type PointModel } from '../../../core/domain/method-reader';
import {
  currentLeftBehind,
  dayOfInstant,
  deliverablesCheck,
  effectivePoints,
  deliverableStatuses,
  evidenceRoleOf,
  expectedObligationViews,
  meetingsCheck,
  meetingStatuses,
  needsDocumentFacts,
  needsVisaFacts,
  notApplicableLines,
  proofWords,
  resolveRules,
  statusesAt,
  type CheckpointSelector,
  type DeliverableStatus,
  type DocumentEvidenceFacts,
  type EvidenceCircuit,
  type EvidenceReasons,
  type EvidenceSources,
  type LeftBehindEffect,
  type RuleFieldChange,
  type RuleResolution,
  type RuleVersionChange,
  type UnevaluableRule,
} from '../../../core/domain/obligations';
import { evaluateMilestone, evaluatePoint, missingRequiredPoints, phaseMilestoneLabel, pointState, suggestMilestoneDates, type CheckContext } from '../../../core/domain/phases';
import type { StepCounting } from '../../../core/domain/step-durations';
import { logTech, type TechEvent } from '../../app/tech-log';
import { parseJson } from '../../util/json';
import { readCalendarOf } from '../workcal/read';
import type { WorkspaceSession } from '../../workspace/session';
import { plannedEndConflict, requireRev } from './errors';
import { settleRolePerson } from './person-names';
import { isProjectTrashed, PROJECT_TRASHED_PHRASE } from '../../../core/domain/project-trash';
import {
  absenceChangeValue,
  absenceDatesError,
  absenceHistoryText,
  absenceOn,
  absencePeriodText,
  absenceState,
  canonicalAbsences,
  delegatesAt,
  plannedDelegateRoles,
  sameDelegates,
} from '../../../core/domain/role-absence';

interface PhaseRow {
  project_id: string;
  phase_key: string;
  position: number;
  status: PhaseStatus;
  entered_at: string | null;
  exited_at: string | null;
  planned_end: string | null;
}

interface DecisionRow {
  id: string;
  project_id: string;
  phase_key: string | null;
  kind: MilestoneDecisionKind;
  comment: string | null;
  reserves: string | null;
  checks: string;
  decided_by: string;
  decided_at: string;
  /** Point d'étape décidé (SM-14, `core.0015`) ; nul pour une décision de sortie ou de clôture et pour l'existant. */
  point_key: string | null;
}

/**
 * Règles de la méthode impossibles à évaluer (SM-22, critère (J)) : une ligne au journal technique, jamais le nom de la règle, une valeur
 * ni un titre (liste fermée du journal : code, version de la méthode, nombre). Une fois par règle et par projet, pas à chaque lecture.
 */
const reportedRules = new Set<string>();
export function reportUnevaluableRules(projectId: string, ref: string, rules: readonly UnevaluableRule[], log: (e: TechEvent) => void = logTech): void {
  const fresh = rules.filter((r) => !reportedRules.has(`${projectId}|${r.ruleId}`));
  if (fresh.length === 0) return;
  for (const r of fresh) reportedRules.add(`${projectId}|${r.ruleId}`);
  log({ code: 'RULE_UNEVALUABLE', ref, count: fresh.length });
}

/**
 * Ports de lecture de la preuve exigée au jalon (mandat D-288, L2.4-c à L2.4-e) : le noyau ne connaît ni le module Documents ni le
 * circuit de visa (isolement des modules) ; chacun inscrit ici, au chargement de son service, une fabrique qui rend son lecteur pour
 * une session. Lecture seule, sans aucun effet sur les modules lus. **Le noyau lit ainsi les pièces et les visas sans les droits du
 * compte** (comme le reste du contrôle : le drapeau du prérequis est calculé sur tout) ; ce qu'il en dit à un compte suit la lecture
 * du module Documents par ce compte (`readsPieces`), et ce qu'il garde avec une décision n'en dit rien (voir `documentEvidence`).
 * Sans lecteur inscrit (module absent) : aucun fait, donc preuve non faite pour un document qui l'exige (repli fermé, qui vaut aussi
 * à l'écran pour une pièce que le compte ne lit pas) ; un document en « déclaration simple » ne lit rien, comme avant.
 */
export interface DocumentEvidenceReader {
  /** Versions, version courante et version validée de chaque document cité (élément porteur) ; un élément sans pièce gérée : absent. */
  evidenceFacts(documentIds: readonly string[]): Map<string, Omit<DocumentEvidenceFacts, 'circuits'>>;
}
export interface ReviewEvidenceReader {
  /** Circuits de visa de chaque document cité (tous états), visa en place de chaque relecteur. */
  evidenceCircuits(documentIds: readonly string[]): Map<string, EvidenceCircuit[]>;
}
const evidencePorts: { documents?: (s: WorkspaceSession) => DocumentEvidenceReader; reviews?: (s: WorkspaceSession) => ReviewEvidenceReader } = {};
export function provideDocumentEvidence(factory: (s: WorkspaceSession) => DocumentEvidenceReader): void {
  evidencePorts.documents = factory;
}
export function provideReviewEvidence(factory: (s: WorkspaceSession) => ReviewEvidenceReader): void {
  evidencePorts.reviews = factory;
}

/** Aucune preuve à garder (refus, point pour information). */
const NO_PROOF = { data: {}, summary: '', record: (): void => undefined };

/** Méthode d'API de chaque changement de statut, pour la décision des écritures de service (revue P31-13). */
const STATUS_METHODS = { reopened: 'projects.reopen', archived: 'projects.archive', unarchived: 'projects.unarchive' } as const;

const KIND_LABELS: Record<MilestoneDecisionKind, string> = {
  approved: 'validé',
  approved_with_reserves: 'validé avec réserves',
  rejected: 'refusé',
  derogation: 'passage par exception justifiée',
};

/** Attribution d'un rôle de projet (colonne JSON `projects.role_assignments`, ADR-R7). */
interface RoleAssignment {
  person: string;
  accountId: string | null;
  /** Libellé au moment de l'attribution : le rôle reste lisible s'il disparaît d'une version de la méthode. */
  label: string;
  /**
   * Absences datées du titulaire (mandat D-288, j4a ; D-297) : gardées quand la personne du rôle change (sans effet tant que leur
   * titulaire relevé ne tient pas le rôle), retirées par marque (D-64). Absent si le rôle n'en a jamais eu.
   */
  absences?: ProjectRoleAbsence[];
}

/**
 * Entrée gardée dans la colonne (j4a, relance 1, C4) : un rôle vidé de sa personne garde ses absences (D-64) sous la forme
 * `{ person: null, accountId: null, label, absences }`. Les lecteurs de l'attribution passent par `assignments` (rôles tenus seulement) :
 * pour eux, un tel rôle n'est pas attribué, comme avant.
 */
type StoredRole = Omit<RoleAssignment, 'person'> & { person: string | null };

/**
 * Membre `absence` de `phases.assignRole` (contrat) : déclarer, ou retirer. Le relevé vu par l'appelant (`holder`, `delegates`) est
 * facultatif depuis jalons-suites : envoyé, il est comparé au relevé calculé au poste d'origine.
 */
type AbsenceParam =
  | {
      from: string;
      to: string;
      holder?: { person: string; accountId?: string | null | undefined } | undefined;
      delegates?: { roleKey: string; label: string; person: string | null; accountId?: string | null | undefined }[] | undefined;
    }
  | { withdraw: string };

/** Relevé d'une absence (titulaire, délégataires prévus) : calculé au poste d'origine, porté par l'opération (`absenceRecord`). */
type AbsenceRecord = Pick<ProjectRoleAbsence, 'holder' | 'delegates'>;

/** Forme fixe d'un relevé (comptes `null` plutôt qu'absents). */
const recordOf = (r: { holder: { person: string; accountId?: string | null | undefined }; delegates: readonly { roleKey: string; label: string; person: string | null; accountId?: string | null | undefined }[] }): AbsenceRecord => ({
  holder: { person: r.holder.person, accountId: r.holder.accountId ?? null },
  delegates: r.delegates.map((d) => ({ roleKey: d.roleKey, label: d.label, person: d.person ?? null, accountId: d.accountId ?? null })),
});

/** Jalon tel que la garde de l'approbation réservée le lit (définition ou modèle interprété) : décideur, approbation, délégataires. */
type ApprovalSource = { deciderRole?: string | null | undefined; approval?: MilestoneApproval | undefined; delegateRoles?: readonly string[] | undefined } | null | undefined;

const toDecision = (r: DecisionRow): MilestoneDecision => ({
  id: r.id,
  projectId: r.project_id,
  phaseKey: r.phase_key,
  kind: r.kind,
  comment: r.comment,
  reserves: r.reserves,
  checks: parseJson<CheckResult[]>(r.checks, []),
  decidedBy: r.decided_by,
  decidedAt: r.decided_at,
  // Présent seulement pour une décision de point : la forme d'une décision de sortie ou de clôture ne change pas.
  ...(r.point_key ? { pointKey: r.point_key } : {}),
});

export class PhaseService {
  constructor(private readonly s: WorkspaceSession) {}

  /** Crée l'état des phases d'un projet : la première devient courante. */
  initialize(projectId: string, def: MethodDefinition, now: string): void {
    def.phases.forEach((p, i) => {
      this.s.db.run(
        `INSERT OR IGNORE INTO project_phases (project_id, phase_key, position, status, entered_at) VALUES (?, ?, ?, ?, ?)`,
        projectId,
        p.key,
        i,
        i === 0 ? 'active' : 'pending',
        i === 0 ? now : null,
      );
    });
    if (def.phases[0]) this.s.db.run('UPDATE projects SET current_phase = ? WHERE id = ?', def.phases[0].key, projectId);
  }

  /**
   * Aligne l'état des phases sur la définition (projet créé avant l'exécution des phases, ou migré vers une
   * version qui ajoute des phases). N'efface jamais une phase déjà passée.
   */
  sync(project: Project, def: MethodDefinition, enteredAt: string = project.createdAt): void {
    if (def.phases.length === 0) return;
    this.s.tx(() => {
      // Instant d'entrée d'une première étape créée ici : la création du projet (réparation, lecture identique avant et après, SM-07) ;
      // la migration passe le sien quand le projet n'avait encore aucune étape (intégration de SM-07, D-160).
      const plan = planPhaseRows(project.id, def.phases.map((p) => p.key), this.rows(project.id), enteredAt);
      for (const r of plan.inserts) {
        this.s.db.run(
          `INSERT OR IGNORE INTO project_phases (project_id, phase_key, position, status, entered_at) VALUES (?, ?, ?, ?, ?)`,
          r.project_id,
          r.phase_key,
          r.position,
          r.status,
          r.entered_at,
        );
      }
      for (const m of plan.moves) this.s.db.run('UPDATE project_phases SET position = ? WHERE project_id = ? AND phase_key = ?', m.position, project.id, m.phase_key);
      if (plan.currentPhase !== undefined) this.s.db.run('UPDATE projects SET current_phase = ? WHERE id = ?', plan.currentPhase, project.id);
    });
  }

  /**
   * Lignes d'étapes telles que `sync` les écrirait, calculées sans rien écrire (ARB-R-22) : la lecture ne répare plus la
   * base. Un projet sans ligne rend la première étape active, entrée à la création du projet (valeur déterministe).
   */
  private effective(project: Project, def: MethodDefinition): { rows: PhaseRow[]; current: string | null } {
    const plan = planPhaseRows(project.id, def.phases.map((p) => p.key), this.rows(project.id), project.createdAt);
    return { rows: plan.rows, current: plan.currentPhase ?? project.currentPhase };
  }

  private rows(projectId: string): PhaseRow[] {
    return this.s.db.all<PhaseRow>('SELECT * FROM project_phases WHERE project_id = ? ORDER BY position', projectId);
  }

  /** Décisions de jalon, de point et de clôture d'un projet, les plus récentes d'abord (registre des décisions, D-317). Lecture seule. */
  listDecisions(projectId: string): MilestoneDecision[] {
    return this.decisions(projectId);
  }

  private decisions(projectId: string): MilestoneDecision[] {
    return this.s.db.all<DecisionRow>('SELECT * FROM milestone_decisions WHERE project_id = ? ORDER BY decided_at DESC, rowid DESC', projectId).map(toDecision);
  }

  private checkContext(project: Project, def: MethodDefinition, phaseKey: string | null): CheckContext {
    return { def, items: this.s.items.list({ projectId: project.id }), projectName: project.name, projectFields: project.fields, phaseKey };
  }

  /** `record` : texte gardé avec une décision (raison d'un document manquant sans rien des pièces, `documentEvidence`). */
  private checks(project: Project, def: MethodDefinition, milestone: MilestoneDef | undefined, phaseKey: string | null, record = false): CheckResult[] {
    const ctx = this.checkContext(project, def, phaseKey);
    // Documents (SM-17) et réunions (SM-20) attendus : un prérequis de plus de chaque sorte à la sortie de l'étape, ou à la clôture quand `phaseKey` vaut null.
    const lines = [...evaluateMilestone(milestone, ctx), ...this.documentChecks(project, ctx.items, phaseKey === null ? { kind: 'closure' } : { kind: 'exit', phaseKey }, record)];
    // Bilan (D-145) : un « non applicable » validé compte comme fait ; la décision en est la preuve, avec la version sous laquelle le projet était géré.
    if (phaseKey === null) {
      const effects = this.leftBehind(project);
      lines.push(...notApplicableLines(effects, (k) => effects.get(k)?.label ?? ''));
    }
    return lines;
  }

  /**
   * Décisions prises au changement de version sur les éléments restés derrière le projet (SM-26, D-145) : la dernière décision de chaque élément,
   * migrations annulées exclues. Une étape « à compléter » déjà rattrapée GARDE son effet pour ses documents et réunions : comme une décision de
   * document ou de réunion, tout reste attendu jusqu'à fourniture, reporté au prochain point puis à la clôture (décision d'ORCH, relance 1, Z9).
   */
  private leftBehind(project: Project): Map<string, LeftBehindEffect> {
    const rows = this.s.db.all<{ id: string; element_key: string; element_label: string; decision: LeftBehindDecision; from_version: string; decided_by: string; decided_at: string; reverted_at: string | null; migration_at: string }>(
      `SELECT r.id, r.element_key, r.element_label, r.decision, r.from_version, r.decided_by, r.decided_at, m.reverted_at AS reverted_at, m.at AS migration_at
       FROM migration_resolutions r JOIN project_migrations m ON m.id = r.migration_id WHERE r.project_id = ? ORDER BY r.decided_at, r.element_key, r.id`,
      project.id,
    );
    const out = new Map<string, LeftBehindEffect>();
    if (rows.length === 0) return out;
    const last = currentLeftBehind(rows.map((r) => ({ key: r.element_key, row: r, migrationReverted: r.reverted_at !== null })));
    for (const [key, { row: r }] of last) out.set(key, { decision: r.decision, label: r.element_label, version: r.from_version, at: r.migration_at, by: r.decided_by, decidedAt: r.decided_at });
    return out;
  }

  /**
   * Prérequis « Documents obligatoires fournis » (SM-17, D-139 Q-FOURNI) et « Réunions obligatoires tenues » (SM-20) à un point de contrôle. Calculé à chaque lecture depuis le modèle
   * interprété et les éléments du projet : rien n'est stocké. Une méthode sans document ni réunion attendu (toute v1) : aucun prérequis de plus.
   */
  private documentChecks(project: Project, items: readonly Item[], at: CheckpointSelector, record = false): CheckResult[] {
    return this.documentEvidence(project, items, at, record).checks;
  }

  /**
   * Prérequis des documents et réunions à un point de contrôle, et les preuves qui y sont faites (mandat D-288, L2.4-d) : pour chaque
   * document obligatoire fourni au-delà d'une déclaration simple, l'élément et la version qui font preuve, gardés avec la décision.
   * Raison d'un document manquant (relecture de j2, D-267) : `record` (texte gardé avec une décision, relu plus tard par d'autres
   * comptes) — la preuve exigée par la méthode seulement ; sinon, pour le compte de l'appel, ce que disent les pièces et les visas s'il
   * lit le module Documents du projet, et la raison que lui donne l'écran (« pièce non vérifiable… ») s'il ne le lit pas.
   */
  private documentEvidence(project: Project, items: readonly Item[], at: CheckpointSelector, record = false): { checks: CheckResult[]; proofs: DeliverableStatus[] } {
    const model = this.s.methods.model(project.methodKey, project.methodVersion);
    const rules = this.ruleResolution(project);
    const checks: CheckResult[] = [];
    let proofs: DeliverableStatus[] = [];
    if (model.deliverables.length > 0) {
      const sources = this.evidenceSources(project, model.deliverables, items);
      const statuses = statusesAt(deliverableStatuses(model, items, rules, undefined, sources), at);
      const reasons: EvidenceReasons = !sources ? 'facts' : record ? 'record' : this.readsPieces(project.id) ? 'facts' : 'withoutFacts';
      const documents = deliverablesCheck(statuses, reasons);
      if (documents) checks.push(documents);
      proofs = statuses.filter((s) => s.obligation.required && s.evidence.level !== 'state' && s.evidence.proof !== null);
    }
    // Réunions attendues (SM-20, ARB-I-09) : « tenue » seulement ; même point de contrôle, même exception, même historique.
    if (model.expectedMeetings.length > 0) {
      const meetings = meetingsCheck(statusesAt(meetingStatuses(model, items, rules), at));
      if (meetings) checks.push(meetings);
    }
    return { checks, proofs };
  }

  /**
   * Faits lus pour la preuve (mandat D-288, L2.4) : seulement les porteurs d'un document dont la méthode exige une pièce, une version
   * ou des visas ; une méthode sans ce réglage (toute version publiée avant) ne lit rien de plus qu'avant. Lecture faite pour tous les
   * éléments et **sans les droits du compte**, comme le reste du contrôle : le drapeau du prérequis est calculé sur tout. Le texte suit
   * le lecteur : sans le module Documents, rien des pièces (`readsPieces`, `documentEvidence`) ; sans tous les éléments, recompté par
   * le service d'accès (couverture déclarée, D-60 (14)).
   */
  private evidenceSources(project: Project, deliverables: MethodModel['deliverables'], items: readonly Item[]): EvidenceSources | undefined {
    const wanted = deliverables.filter(needsDocumentFacts);
    if (wanted.length === 0) return undefined;
    const ids = new Set(wanted.map((d) => d.id));
    const visas = new Set(wanted.filter(needsVisaFacts).map((d) => d.id));
    const carriers = items.filter((i) => !i.deletedAt && i.methodElement !== undefined && ids.has(i.methodElement));
    const facts = new Map<string, DocumentEvidenceFacts>();
    const documents = evidencePorts.documents?.(this.s).evidenceFacts(carriers.map((i) => i.id)) ?? new Map<string, Omit<DocumentEvidenceFacts, 'circuits'>>();
    const withVisas = carriers.filter((i) => visas.has(i.methodElement!)).map((i) => i.id);
    const circuits = withVisas.length > 0 ? (evidencePorts.reviews?.(this.s).evidenceCircuits(withVisas) ?? null) : null;
    for (const [id, f] of documents) facts.set(id, withVisas.includes(id) ? { ...f, ...(circuits ? { circuits: circuits.get(id) ?? [] } : {}) } : f);
    // Aide unique (j4b) : le rôle de la vue « Rôles du projet », avec les absences datées du titulaire (D-297) ; même construction
    // qu'à l'écran. Rôle vidé qui garde ses absences : non attribué.
    const roles = this.roleViews(project.id, this.s.projects.methodOf(project));
    return { documents: facts, role: (key) => evidenceRoleOf(key, roles) };
  }

  /**
   * Le module Documents de ce projet est-il lu ? Toujours en V1 : un seul utilisateur, sans comptes ni droits (audit du
   * 2026-12-11, D-312). Gardé comme point unique si une lecture par compte revient.
   */
  private readsPieces(_projectId: string): boolean {
    return true;
  }

  /**
   * Preuves faites à un point de contrôle (L2.4-d). La ligne de la décision dit quel document attendu a fait preuve et par quel
   * élément (identifiants, lisibles par qui lit l'élément) ; le **numéro de version**, fait du module Documents, est gardé dans une
   * ligne d'historique à part, du genre `document_proof` (relecture de j2, D-267) : l'historique ne la rend qu'à un compte qui lit
   * le module Documents du projet (règle des événements de module), jamais à un compte qui ne lit que les éléments. Sa ligne s'affiche
   * « Preuve « <jalon, point ou clôture> » : Preuve gardée avec la décision : « PV de recette » version 2 » (`ref`, `title`, `summary`).
   */
  private proofData(project: Project, items: readonly Item[], at: CheckpointSelector): { data: Record<string, unknown>; summary: string; record: (decisionId: string, title: string) => void } {
    const { proofs } = this.documentEvidence(project, items, at, true);
    if (proofs.length === 0) return { data: {}, summary: '', record: () => undefined };
    const evidence = proofs.map((s) => ({ deliverableId: s.obligation.deliverable.id, label: s.obligation.deliverable.label, level: s.evidence.level, documentId: s.evidence.proof!.itemId }));
    // Visa par délégation (j4b, D-297) : la note n'est gardée que dans la ligne `document_proof` (faits des visas, D-267), jamais
    // dans la ligne de décision (`evidence`).
    const versions = proofs.map((s, i) => ({ ...evidence[i]!, version: s.evidence.proof!.version, ...(s.evidence.notes?.length ? { notes: s.evidence.notes.map((n) => n.text) } : {}) }));
    return {
      data: { evidence },
      summary: ` — preuve : ${proofWords(versions, false)}`,
      record: (decisionId, title) =>
        void this.s.record({
          projectId: project.id,
          entityKind: 'document_proof',
          entityId: decisionId,
          action: 'milestone_proof',
          changes: [],
          data: { decisionId, evidence: versions, ref: 'Preuve', title, summary: `Preuve gardée avec la décision : ${proofWords(versions, true)}` },
        }),
    };
  }

  /** Points de validation d'une étape selon le modèle interprété (SM-14) : jamais la forme stockée. */
  private stepPoints(project: Project, phaseKey: string): readonly PointModel[] {
    const points = this.s.methods.model(project.methodKey, project.methodVersion).phases.find((p) => p.key === phaseKey)?.points ?? [];
    // Règles de la méthode (SM-22, ARB-I-07) : un point peut être ajouté ou retiré ; une méthode sans règle rend les points tels quels.
    const caughtUp = phaseKey === project.currentPhase ? this.caughtUpPoints(project) : [];
    const all = caughtUp.length > 0 ? [...points, ...caughtUp.filter((c) => !points.some((p) => p.id === c.id))] : points;
    const rules = all.length > 0 ? this.ruleResolution(project) : null;
    if (!rules) return all;
    return effectivePoints(all, rules);
  }

  /** Points de validation neufs d'une étape déjà passée tranchés « à compléter » (SM-26) : ils s'ajoutent aux points de l'étape en cours. */
  private caughtUpPoints(project: Project): PointModel[] {
    const effects = this.leftBehind(project);
    const wanted = [...effects].filter(([k, e]) => k.startsWith('point:') && e.decision === 'complete').map(([k]) => k.slice(6));
    if (wanted.length === 0) return [];
    return this.s.methods.model(project.methodKey, project.methodVersion).phases.flatMap((p) => p.points).filter((p) => p.id !== null && wanted.includes(p.id));
  }

  /**
   * Règles de la méthode du projet sur son état courant (SM-22) : calculées à chaque lecture, depuis les réponses, les décisions déjà
   * enregistrées et l'historique daté des réponses ; n'écrit rien. Une méthode sans règle : aucune lecture de l'historique.
   */
  private ruleResolution(project: Project): RuleResolution {
    const model = this.s.methods.model(project.methodKey, project.methodVersion);
    const def = model.definition;
    const left = this.leftBehind(project);
    if (model.conditionalRules.length === 0) {
      // Sans règle : pas d'historique des réponses, mais les changements de version servent aux obligations (un élément existant devenu obligatoire, SM-26 Z6).
      const changes = model.deliverables.length + model.expectedMeetings.length > 0 ? this.versionChanges(project) : undefined;
      return resolveRules(model, { fieldDefs: def.projectFields, fields: project.fields, decisions: changes ? this.decisions(project.id) : [], currentPhaseKey: project.currentPhase, title: project.name, leftBehind: left, versionChanges: changes });
    }
    const rows = this.rows(project.id);
    const resolution = resolveRules(model, {
      fieldDefs: def.projectFields,
      fields: project.fields,
      decisions: this.decisions(project.id),
      currentPhaseKey: project.currentPhase,
      title: project.name,
      versionChanges: this.versionChanges(project),
      createdAt: project.createdAt,
      fieldChanges: this.fieldChanges(project.id),
      phasePassedAt: Object.fromEntries(rows.filter((r) => r.status === 'passed' && r.exited_at).map((r) => [r.phase_key, r.exited_at!])),
      leftBehind: left,
    });
    reportUnevaluableRules(project.id, `${project.methodKey}@${project.methodVersion}`, resolution.unevaluable);
    return resolution;
  }

  /** Changements de version de la méthode du projet (événement « migrated » du projet), du plus ancien au plus récent, avec le modèle d'avant. */
  private versionChanges(project: Project): RuleVersionChange[] {
    const rows = this.s.db.all<{ at: string; changes: string }>(
      `SELECT at, changes FROM events WHERE project_id = ? AND entity_kind = 'project' AND action = 'migrated' ORDER BY seq`,
      project.id,
    );
    return rows.map((r) => {
      const changes = parseJson<{ field: string; before: unknown; after: unknown }[]>(r.changes, []);
      const version = changes.find((c) => c.field === 'methodVersion');
      const key = changes.find((c) => c.field === 'methodKey');
      let previous: MethodModel | null = null;
      try {
        if (typeof version?.before === 'string') previous = this.s.methods.model(typeof key?.before === 'string' ? key.before : project.methodKey, version.before);
      } catch {
        previous = null;
      }
      return { at: r.at, previous };
    });
  }

  /** Réponses du projet changées au fil du temps, du plus ancien au plus récent, lues à l'historique en ajout seul. */
  private fieldChanges(projectId: string): RuleFieldChange[] {
    const rows = this.s.db.all<{ at: string; changes: string }>(
      `SELECT at, changes FROM events WHERE project_id = ? AND entity_kind = 'project' AND action = 'updated' ORDER BY seq`,
      projectId,
    );
    return rows.flatMap((r) =>
      parseJson<{ field: string; before: unknown; after: unknown }[]>(r.changes, [])
        .filter((c) => c.field.startsWith('fields.'))
        .map((c) => ({ at: r.at, field: c.field.slice(7), before: c.before, after: c.after })),
    );
  }

  /** Prérequis d'un point (SM-14) et, pour un point « obligatoire », les documents attendus qu'il demande (SM-17) ; un point « pour information » n'arrête rien. */
  private pointEvaluation(project: Project, point: PointModel, ctx: CheckContext, phaseKey: string, record = false): { checks: CheckResult[]; canApprove: boolean } {
    const ev = evaluatePoint(point, ctx);
    if (point.level === 'info' || point.id === null) return ev;
    const documents = this.documentChecks(project, ctx.items, { kind: 'point', phaseKey, pointId: point.id }, record);
    return { checks: [...ev.checks, ...documents], canApprove: ev.canApprove && documents.every((c) => c.ok) };
  }

  /** Points de l'étape courante tels que le projet les voit : ceux qui s'appliquent, avec leur état et leurs prérequis évalués. */
  private pointViews(project: Project, def: MethodDefinition, phaseKey: string, decisions: MilestoneDecision[]): PointOverview[] {
    const applying = this.stepPoints(project, phaseKey).filter((p) => p.id !== null && p.appliesByDefault);
    if (applying.length === 0) return [];
    const ctx = this.checkContext(project, def, phaseKey);
    return applying.map((p) => {
      const ev = this.pointEvaluation(project, p, ctx, phaseKey);
      const last = decisions.find((d) => d.pointKey === p.id);
      return {
        key: p.id!,
        label: p.label ?? '',
        description: p.description,
        level: p.level,
        derogable: p.derogable,
        state: pointState(decisions, p.id!),
        decidedBy: last?.decidedBy ?? null,
        decidedAt: last?.decidedAt ?? null,
        checks: ev.checks,
        canApprove: ev.canApprove,
        ...this.approvalView(project, def, p),
      };
    });
  }

  overview(projectId: string): PhaseOverview {
    const project = this.s.projects.get(projectId);
    const def = this.s.projects.methodOf(project);
    const { rows, current: currentKey } = this.effective(project, def);
    const fresh = currentKey === project.currentPhase ? project : { ...project, currentPhase: currentKey };
    const left = this.leftBehind(fresh);
    const phases = this.phaseStates(fresh, def, rows).map((p) => {
      const e = left.get(`phase:${p.key}`);
      return e ? { ...p, resolution: { decision: e.decision, version: e.version, decidedBy: e.by, decidedAt: e.decidedAt } } : p;
    });
    const current = def.phases.find((p) => p.key === fresh.currentPhase);
    const checks = current ? this.checks(fresh, def, current.exit, current.key) : [];
    const all = this.decisions(projectId);
    // Points de validation (SM-14) : une méthode sans point rend deux listes vides et le reste de la vue d'avant, sans changement.
    const points = current ? this.pointViews(fresh, def, current.key, all) : [];
    const missing = current ? missingRequiredPoints(this.stepPoints(fresh, current.key), all) : [];
    return {
      phases,
      current: current?.key ?? null,
      milestoneLabel: current ? phaseMilestoneLabel(current.label, current.exit?.label) : null,
      checks,
      canApprove: !!current && fresh.status === 'active' && checks.every((c) => c.ok) && missing.length === 0,
      derogable: current?.exit?.derogable ?? false,
      decisions: all.filter((d) => d.phaseKey !== null),
      roles: this.roleViews(projectId, def),
      points,
      missingPoints: missing.map((p) => ({ key: p.id!, label: p.label ?? '' })),
      // Obligation effective des documents et réunions attendus (SM-26, D4 de SM-22) : le calcul du passage, montré tel quel par les écrans.
      expected: expectedObligationViews(this.s.methods.model(fresh.methodKey, fresh.methodVersion), this.ruleResolution(fresh), this.versionChanges(fresh)),
      // Approbation réservée du jalon de sortie (mandat D-288) : présente seulement si la méthode la réserve ; la vue d'avant sinon.
      ...(current ? this.approvalView(fresh, def, current.exit) : {}),
    };
  }

  /** Rôles tenus (personne attribuée) : la lecture de toujours ; un rôle vidé qui ne garde que ses absences n'y figure pas. */
  private assignments(projectId: string): Record<string, RoleAssignment> {
    return Object.fromEntries(Object.entries(this.storedRoles(projectId)).filter((e): e is [string, RoleAssignment] => typeof e[1].person === 'string' && e[1].person !== ''));
  }

  /** Colonne entière, rôles vidés qui gardent leurs absences compris (écriture et absences seulement). */
  private storedRoles(projectId: string): Record<string, StoredRole> {
    const row = this.s.db.get<{ role_assignments: string | null }>('SELECT role_assignments FROM projects WHERE id = ?', projectId);
    return parseJson<Record<string, StoredRole>>(row?.role_assignments ?? null, {});
  }

  /**
   * Rôles de projet (ADR-R7) : rôles de la méthode, puis rôles encore attribués mais absents de la version (jamais
   * effacés, `inMethod: false`).
   */
  private roleViews(projectId: string, def: MethodDefinition): ProjectRoleView[] {
    const assigned = this.assignments(projectId);
    const stored = this.storedRoles(projectId);
    const today = this.today();
    // Absences datées (j4a) : membre présent seulement si le rôle en a ; la vue d'avant ne change pas sinon. Rôle vidé : ses absences
    // restent listées, sans effet (aucun titulaire).
    const absencesOf = (key: string): { absences?: ProjectRoleView['absences'] } => {
      const a = stored[key];
      return a?.absences?.length ? { absences: a.absences.map((x) => ({ ...x, state: absenceState(x, assigned[key] ?? null, today) })) } : {};
    };
    // Sortie à approbation réservée : `reserved: true` (jalons-suites) ; forme d'avant sinon.
    const usedBy = (key: string) => [
      ...def.phases.filter((p) => p.ownerRole === key).map((p) => ({ key: p.key, label: p.label, as: 'owner' as const })),
      ...def.phases
        .filter((p) => p.exit?.deciderRole === key)
        .map((p) => ({ key: p.key, label: p.label, as: 'decider' as const, ...(p.exit?.approval === 'reserved' ? { reserved: true as const } : {}) })),
    ];
    // Points et clôture décidés (jalons-suites, EXT-A-10), lus sur le modèle interprété comme les points ; membre absent s'il n'y en a aucun.
    const model = interpretMethod(def);
    const decidesOf = (key: string): { decides?: NonNullable<ProjectRoleView['decides']> } => {
      const out: NonNullable<ProjectRoleView['decides']> = [];
      for (const phase of model.phases) {
        for (const pt of phase.points) {
          if (pt.deciderRole === key) out.push({ kind: 'point', phaseKey: phase.key, pointKey: pt.id, label: pt.label ?? '', reserved: pt.approval === 'reserved' });
        }
      }
      const c = model.closure;
      if (c?.deciderRole === key) out.push({ kind: 'closure', phaseKey: null, pointKey: null, label: c.label ?? 'Clôture du projet', reserved: c.approval === 'reserved' });
      return out.length > 0 ? { decides: out } : {};
    };
    const declared = (def.projectRoles ?? []).map((r) => ({
      key: r.key,
      label: r.label,
      description: r.description ?? null,
      person: assigned[r.key]?.person ?? null,
      accountId: assigned[r.key]?.accountId ?? null,
      inMethod: true,
      phases: usedBy(r.key),
      ...decidesOf(r.key),
      ...absencesOf(r.key),
    }));
    const orphans = Object.entries(assigned)
      .filter(([key]) => !declared.some((d) => d.key === key))
      .map(([key, a]) => ({ key, label: a.label, description: null, person: a.person, accountId: a.accountId, inMethod: false, phases: [], ...absencesOf(key) }));
    return [...declared, ...orphans];
  }

  /** Jour local de l'opération (AAAA-MM-JJ) : heure d'origine au rejeu (`now()`), jamais l'horloge du point. */
  private today(): string {
    return dayOfInstant(this.s.now()) ?? this.s.now().slice(0, 10);
  }

  /** Forme canonique de la colonne (revue RV1, j4a) : rôles triés, forme interne fixe, absences triées ; le texte ne dépend pas de l'ordre des rejeux. */
  private writeAssignments(projectId: string, assigned: Record<string, StoredRole>): void {
    const canonical = Object.fromEntries(
      Object.keys(assigned)
        .filter((k) => assigned[k]!.person !== null || (assigned[k]!.absences?.length ?? 0) > 0)
        .sort()
        .map((k) => {
          const a = assigned[k]!;
          return [k, { person: a.person, accountId: a.person === null ? null : (a.accountId ?? null), label: a.label, ...(a.absences?.length ? { absences: canonicalAbsences(a.absences) } : {}) }];
        }),
    );
    this.s.db.run('UPDATE projects SET role_assignments = ? WHERE id = ?', Object.keys(canonical).length ? JSON.stringify(canonical) : null, projectId);
  }

  /**
   * Attribue (ou retire avec `person: null`) un rôle de projet (ADR-R7) : information seulement, aucun droit ; tracé.
   * Un rôle absent de la méthode ne peut qu'être retiré (attribution d'une version précédente).
   */
  assignRole(params: {
    projectId: string;
    roleKey: string;
    person: string | null;
    accountId?: string | null | undefined;
    absence?: AbsenceParam | undefined;
    absenceRecord?: AbsenceRecord | undefined;
  }): PhaseOverview {
    // Relevé d'une absence déclarée, calculé et journalisé **avant toute écriture** (jalons-suites ; modèle de j4b, R1).
    const record = this.originAbsenceRecord(params);
    this.s.tx(() => {
      const project = this.s.projects.get(params.projectId);
      this.s.projects.assertWritable(project);
      this.s.authorizeServiceWrite('update', 'phases.assignRole', { projectId: project.id });
      const def = this.s.projects.methodOf(project);
      const role = (def.projectRoles ?? []).find((r) => r.key === params.roleKey);
      const assigned = this.storedRoles(project.id);
      const held = this.assignments(project.id);
      const before = held[params.roleKey] ?? null;
      const entry = assigned[params.roleKey] ?? null;
      const raw = params.person?.trim() || null;
      // Absence datée du titulaire (j4a) : l'appel n'écrit que l'absence, jamais l'attribution.
      if (params.absence) return this.writeAbsence(project, def, params.roleKey, role?.label ?? null, assigned, held, raw, params.accountId, params.absence, record, params.absenceRecord);
      // Compte associé : V1 individuelle (D-313), l'espace n'a aucun compte.
      if (raw !== null && params.accountId) {
        throw new PosError('VALIDATION', `Compte inconnu dans cet espace : ${params.accountId}.`);
      }
      if (!role && (raw !== null || !before)) throw new PosError('VALIDATION', `Rôle inconnu pour la méthode du projet : ${params.roleKey}.`);
      const label = role?.label ?? before!.label;
      // D-328 : la personne du rôle est une fiche de la liste des personnes (comme un champ « personne », D-319).
      const person = raw === null ? null : settleRolePerson(this.s, raw, `Rôle « ${label} »`);
      // Absences gardées quand la personne change, et quand le rôle est vidé (j4a, relance 1, C4 ; D-64) : elles restent sans effet tant
      // que leur titulaire relevé ne tient pas le rôle.
      const kept = entry?.absences?.length ? { absences: entry.absences } : {};
      if (person === null) {
        if (kept.absences) assigned[params.roleKey] = { person: null, accountId: null, label, ...kept };
        else delete assigned[params.roleKey];
      } else assigned[params.roleKey] = { person, accountId: params.accountId ?? null, label, ...kept };
      // Valeur effective du compte (aucun compte sans personne) : la sortie sans écriture et la clé de changement l'utilisent.
      const accountBefore = before?.accountId ?? null;
      const accountAfter = person ? (params.accountId ?? null) : null;
      if ((before?.person ?? null) === person && accountBefore === accountAfter) return;
      // Approbation réservée (mandat D-288, relecture B1 ; choix de la session, à confirmer) : en espace d'équipe, un compte ne se nomme
      // pas lui-même à un rôle qui décide, ou peut décider par délégation, un jalon réservé de la méthode du projet ; un autre compte
      // autorisé à attribuer les rôles le nomme. Se retirer, ou garder une attribution déjà faite, reste permis.
      if (accountAfter !== null && accountAfter === this.s.actor.id && accountBefore !== accountAfter && this.actsByAccount()) {
        const uses = this.reservedRoleUses(project).get(params.roleKey);
        if (uses) {
          throw new PosError(
            'FORBIDDEN',
            `Vous ne pouvez pas vous attribuer le rôle « ${label} » : la méthode lui réserve l’approbation, comme décideur ou délégataire, de : ${uses.join(', ')}. Un autre compte autorisé à attribuer les rôles du projet doit vous nommer.`,
          );
        }
      }
      // Écriture canonique (revue RV1) : rôles triés, forme interne fixe — le texte ne dépend pas de l'ordre des rejeux.
      this.writeAssignments(project.id, assigned);
      this.s.record({
        projectId: project.id,
        entityKind: 'project',
        entityId: project.id,
        action: 'role_assigned',
        changes: [
          { field: `roles.${params.roleKey}`, before: before?.person ?? null, after: person },
          // Compte associé (A6) : une clé de plus seulement s'il change ; la personne et le compte forment une paire.
          ...(accountBefore !== accountAfter ? [{ field: `roles.${params.roleKey}.accountId`, before: accountBefore, after: accountAfter }] : []),
        ],
        data: {
          roleKey: params.roleKey,
          summary:
            person === null
              ? `Rôle « ${label} » : attribution retirée${before ? ` (${before.person})` : ''}`
              : before?.person === person
                ? `Rôle « ${label} » : compte associé à ${person} modifié` // seul le compte change : pas de « au lieu de » identique (QA-14)
                : `Rôle « ${label} » attribué à ${person}${before ? ` (au lieu de ${before.person})` : ''}`,
        },
      });
    });
    return this.overview(params.projectId);
  }

  /**
   * Relevé d'une absence déclarée (mandat D-288, jalons-suites ; suite de j4a, relance 1, et de j4b, R1), **avant toute écriture de
   * l'opération** :
   * - au poste d'origine, le noyau le calcule toujours (titulaire actuel, `delegatesAt`, règle unique) et, pour un appel de premier niveau
   *   journalisé, l'ajoute aux paramètres journalisés (`journalUnder` de la même méthode, clé `absenceRecord` de `JOURNAL_ADDABLE_KEYS`) ;
   *   la comparaison avec un relevé envoyé par l'appelant se fait dans la transaction, après le contrôle des droits ;
   * - au point et au rejeu reçu : la valeur portée par l'opération (`absenceRecord`, sinon la forme d'avant, dans `absence`), jamais
   *   recalculée.
   * Retrait, rôle non attribué ou projet introuvable : `null` (la transaction refuse avec ses phrases d'avant).
   */
  private originAbsenceRecord(params: { projectId: string; roleKey: string; absence?: AbsenceParam | undefined; absenceRecord?: AbsenceRecord | undefined }): AbsenceRecord | null {
    const a = params.absence;
    if (!a || 'withdraw' in a) return null;
    const call = this.s.callInfo();
    if (call.replayed) {
      if (params.absenceRecord) return recordOf(params.absenceRecord);
      return a.holder && a.delegates ? recordOf({ holder: a.holder, delegates: a.delegates }) : null;
    }
    const sent = params.absenceRecord !== undefined || (a.holder !== undefined && a.delegates !== undefined);
    // Appel interne d'une autre opération journalisée sans relevé envoyé : rien ne le porterait au rejeu de l'opération englobante
    // (les postes divergeraient) ; refusé avant toute écriture (aucun appelant interne aujourd'hui).
    if (!sent && call.operationId !== null && !(call.depth === 0 && call.method === 'phases.assignRole')) {
      throw new PosError('VALIDATION', 'Titulaire et délégataires de l’absence à fournir pour un appel interne : rien n’a été appliqué.');
    }
    // Lectures sans phrase propre : un refus du service ici (projet ou méthode introuvable) est laissé à la transaction, qui refuse après le
    // contrôle des droits avec ses phrases d'avant.
    let expected: AbsenceRecord;
    try {
      const project = this.s.db.get<{ id: string }>('SELECT id FROM projects WHERE id = ?', params.projectId) ? this.s.projects.get(params.projectId) : null;
      if (!project) return null;
      const def = this.s.projects.methodOf(project);
      if (!(def.projectRoles ?? []).some((r) => r.key === params.roleKey)) return null;
      const held = this.assignments(project.id);
      const current = held[params.roleKey];
      if (!current) return null;
      expected = { holder: { person: current.person, accountId: current.accountId ?? null }, delegates: delegatesAt(def, params.roleKey, held) };
    } catch (e) {
      // Refus du service seulement (projet introuvable, méthode illisible…) ; toute autre panne remonte telle quelle.
      if (e instanceof PosError) return null;
      throw e;
    }
    // Appel de premier niveau journalisé, sans relevé envoyé : le relevé calculé voyage avec l'opération. Envoyé (égal, sinon refusé dans
    // la transaction) : déjà porté par les paramètres. Aucune opération journalisée : rien ne sera rejoué.
    if (params.absenceRecord === undefined && call.operationId !== null && call.depth === 0 && call.method === 'phases.assignRole') {
      this.s.journalUnder('phases.assignRole', { ...params, absenceRecord: expected });
    }
    return expected;
  }

  /**
   * Absence datée du titulaire d'un rôle (mandat D-288, j4a, S04-b ; D-297, D-64 ; relance 1, C1 à C3, C7), dans la transaction
   * d'`assignRole`. Une absence seule est une écriture.
   * - **Poste d'origine** (appel direct) : rôle de la méthode, attribué ; `person` et `absence.holder` sont le titulaire actuel ;
   *   `absence.delegates` est exactement le relevé A+ de la règle unique (`delegatesAt`) — l'appelant dit ce qu'il voit, le noyau le
   *   contrôle, rien n'est choisi hors méthode ; la même absence encore en place est refusée ; en équipe, un compte qui tient un rôle
   *   délégataire prévu ne la déclare pas (C7).
   * - **Rejeu** : le titulaire et les délégataires relevés **voyagent avec l'opération** (ses paramètres), l'identifiant aussi
   *   (`newEntityId`, identifiants imposés `createdIds`). Au point : dates et rôles délégataires contrôlés contre la méthode (règles
   *   sans état local). Opération reçue du point : aucun contrôle de l'état local, le point fait foi (`replaySource === 'received'`).
   * - Retirer : marque `withdrawnAt`, rien n'est effacé ; deux retraits de la même absence : l'ordre du point décide.
   * Trace : action `role_assigned`, clé `absences.<rôle>.<absence>` (hors du préfixe `roles.`), valeur = l'absence entière lisible.
   */
  private writeAbsence(
    project: Project,
    def: MethodDefinition,
    roleKey: string,
    methodLabel: string | null,
    assigned: Record<string, StoredRole>,
    held: Record<string, RoleAssignment>,
    person: string | null,
    accountId: string | null | undefined,
    absence: AbsenceParam,
    record: AbsenceRecord | null,
    sentRecord: AbsenceRecord | undefined,
  ): void {
    const info = this.s.callInfo();
    const received = info.replayed && info.replaySource === 'received';
    const entry = assigned[roleKey] ?? null;
    const list = [...(entry?.absences ?? [])];
    let kind: 'added' | 'withdrawn';
    let target: ProjectRoleAbsence;
    let change: { before: string | null; after: string | null };
    if ('withdraw' in absence) {
      const i = list.findIndex((a) => a.id === absence.withdraw);
      if (i < 0) {
        if (received) return; // le point l'a acceptée : rien ici à marquer (aucun refus d'une opération reçue)
        throw new PosError('VALIDATION', 'Absence inconnue pour ce rôle.');
      }
      const at = this.s.now();
      const already = list[i]!.withdrawnAt;
      if (already) {
        // Deux postes qui retirent la même absence : au rejeu, la marque de l'opération reçue remplace l'autre (l'ordre du point décide,
        // le poste dont le retrait est refusé reçoit celui retenu) ; rien à écrire si elle est la même. Appel direct : refus dit.
        if (!info.replayed) throw new PosError('VALIDATION', 'Cette absence est déjà retirée.');
        if (already === at) return;
      }
      target = { ...list[i]!, withdrawnAt: at };
      list[i] = target;
      kind = 'withdrawn';
      change = { before: absenceChangeValue(target), after: null };
    } else {
      const refused = absenceDatesError(absence.from, absence.to);
      if (refused && !received) throw new PosError('VALIDATION', refused);
      // Relevé (jalons-suites) : celui calculé au poste d'origine, ou porté par l'opération au rejeu ; jamais pris de l'appelant.
      if (!record) {
        if (info.replayed) throw new PosError('VALIDATION', 'Titulaire et délégataires de l’absence manquants dans l’opération : rien n’a été appliqué.');
        if (!methodLabel) throw new PosError('VALIDATION', `Rôle inconnu pour la méthode du projet : ${roleKey}.`);
        throw new PosError('VALIDATION', `Le rôle « ${methodLabel} » n’est attribué à personne : attribuez-le avant de déclarer l’absence de son titulaire.`);
      }
      const { holder, delegates } = record;
      if (!info.replayed) {
        if (!methodLabel) throw new PosError('VALIDATION', `Rôle inconnu pour la méthode du projet : ${roleKey}.`);
        const current = held[roleKey] ?? null;
        if (!current) throw new PosError('VALIDATION', `Le rôle « ${methodLabel} » n’est attribué à personne : attribuez-le avant de déclarer l’absence de son titulaire.`);
        // Titulaire envoyé par l'appelant (forme d'avant) : comparé au titulaire actuel, comme avant.
        const sentHolder = absence.holder ? { person: absence.holder.person, accountId: absence.holder.accountId ?? null } : holder;
        const sameHolder = sentHolder.person === current.person && sentHolder.accountId === (current.accountId ?? null);
        if (person !== current.person || !sameHolder || (accountId !== undefined && (accountId ?? null) !== (current.accountId ?? null))) {
          throw new PosError('VALIDATION', `L’absence se déclare pour la personne qui tient le rôle « ${methodLabel} » (${current.person}) ; changez d’abord l’attribution.`);
        }
        // En équipe, le titulaire ne voit pas déclarer son absence par celui qui décide à sa place (C7 ; choix prudent, à confirmer).
        if (this.actsByAccount()) {
          const own = plannedDelegateRoles(def, roleKey).find((k) => held[k]?.accountId && held[k]!.accountId === this.s.actor.id);
          if (own) {
            const ownLabel = (def.projectRoles ?? []).find((r) => r.key === own)?.label ?? own;
            throw new PosError(
              'FORBIDDEN',
              `Vous ne pouvez pas déclarer l’absence de ${current.person} : vous tenez le rôle « ${ownLabel} », délégataire prévu de ce rôle. Un autre compte autorisé à attribuer les rôles du projet doit la déclarer.`,
            );
          }
        }
        // Délégataires vus par l'appelant (forme d'avant) ou relevé envoyé : comparés au relevé calculé ici, jamais retenus à sa place.
        // Chaque relevé envoyé est comparé (`absenceRecord` et la forme d'avant, s'ils sont tous deux présents).
        const staleHolder = sentRecord !== undefined && (sentRecord.holder.person !== holder.person || (sentRecord.holder.accountId ?? null) !== holder.accountId);
        const staleDelegates = [sentRecord?.delegates, absence.delegates].some(
          (sent) => sent !== undefined && !sameDelegates(sent.map((d) => ({ ...d, person: d.person ?? null, accountId: d.accountId ?? null })), delegates),
        );
        if (staleHolder) {
          throw new PosError('CONFLICT', `Le titulaire du rôle « ${methodLabel} » a changé depuis l’ouverture de la fenêtre (${holder.person}) : rouvrez-la pour voir la personne à jour.`);
        }
        if (staleDelegates) {
          throw new PosError('CONFLICT', 'Les délégataires prévus ont changé depuis l’ouverture de la fenêtre : rouvrez-la pour voir les personnes à jour.');
        }
        const twin = list.find((a) => !a.withdrawnAt && a.from === absence.from && a.to === absence.to && a.holder.person === holder.person && (a.holder.accountId ?? null) === holder.accountId);
        if (twin) {
          throw new PosError('VALIDATION', `Cette absence est déjà déclarée (${absencePeriodText(twin)}). Pour mettre à jour ses délégataires, retirez-la puis déclarez-la de nouveau.`);
        }
      } else if (!received) {
        // Au point : rôles délégataires contrôlés contre la méthode (règle sans état local) ; jamais un délégataire hors méthode.
        const planned = plannedDelegateRoles(def, roleKey);
        if (delegates.length !== planned.length || delegates.some((d, i) => d.roleKey !== planned[i])) {
          throw new PosError('VALIDATION', 'Délégataires hors de ceux que la méthode prévoit pour ce rôle : rien n’a été appliqué.');
        }
      }
      target = { id: this.s.newEntityId(), from: absence.from, to: absence.to, holder, delegates };
      list.push(target);
      kind = 'added';
      change = { before: null, after: absenceChangeValue(target) };
    }
    const label = methodLabel ?? entry?.label ?? roleKey;
    assigned[roleKey] = entry ? { ...entry, absences: list } : { person: null, accountId: null, label, absences: list };
    this.writeAssignments(project.id, assigned);
    this.s.record({
      projectId: project.id,
      entityKind: 'project',
      entityId: project.id,
      action: 'role_assigned',
      changes: [{ field: `absences.${roleKey}.${target.id}`, ...change }],
      data: {
        roleKey,
        absence: {
          id: target.id,
          from: target.from,
          to: target.to,
          holder: target.holder.person,
          delegates: target.delegates.filter((d) => d.person !== null).map((d) => d.person!),
          ...(kind === 'withdrawn' ? { withdrawn: true } : {}),
        },
        summary: absenceHistoryText(label, target, kind),
      },
    });
  }

  /**
   * SM-33 (D-132 (2), D-136 (1), D-145) : comment compter la durée indicative d'une étape. Sans `durationUnit` dans la méthode, ou en jours du
   * calendrier : `null`, comme avant. En jours de travail : le calendrier de la personne qui tient le rôle de l'étape (`ownerRole`), sinon celui de
   * l'équipe, lu ici par le lecteur unique (jamais celui de l'écran) ; calendrier illisible (copie portée d'un prêt) : pas de date proposée.
   */
  private stepCounting(project: Project, def: MethodDefinition): (phaseKey: string) => StepCounting | null {
    if (interpretMethod(def).durationUnit !== 'work') return () => null;
    const assigned = this.assignments(project.id);
    const byPerson = new Map<string, StepCounting>();
    return (phaseKey) => {
      const role = def.phases.find((p) => p.key === phaseKey)?.ownerRole;
      const person = (role ? assigned[role]?.person : null) ?? null;
      const cached = byPerson.get(person ?? '');
      if (cached) return cached;
      let counting: StepCounting;
      try {
        counting = { unit: 'work', calendar: readCalendarOf(this.s.db, person, { projectId: project.id }).calendar };
      } catch (e) {
        if (!(e instanceof PosError)) throw e;
        counting = { unit: 'work', calendar: null };
      }
      byPerson.set(person ?? '', counting);
      return counting;
    };
  }

  /**
   * États des phases du projet, avec la date suggérée par la méthode (durée indicative, écart EC-38) : une suggestion
   * n'est jamais enregistrée comme date prévue.
   */
  private phaseStates(project: Project, def: MethodDefinition, rows: PhaseRow[] = this.rows(project.id)): PhaseState[] {
    const phases = def.phases.map((p) => {
      const r = rows.find((x) => x.phase_key === p.key);
      return { key: p.key, label: p.label, status: r?.status ?? 'pending', enteredAt: r?.entered_at ?? null, exitedAt: r?.exited_at ?? null, plannedEnd: r?.planned_end ?? null };
    });
    const suggestions = suggestMilestoneDates(def, phases, project.createdAt, this.stepCounting(project, def));
    return phases.map((p) => ({ ...p, suggestedEnd: suggestions.get(p.key)?.suggestedEnd ?? null, suggestionBasis: suggestions.get(p.key)?.suggestionBasis ?? null }));
  }

  /**
   * Planification du jalon de sortie d'une phase (demande F-3) : date prévue, modifiable tant que la phase n'est pas
   * passée. Une date égale à la date suggérée par la méthode (EC-38) est tracée comme telle ; la date reste libre.
   * Contrôle de version (DATA-08, US-010, D-351) : `previousPlannedEnd` est la date que l'appelant voyait. Déjà à la date demandée : rien à
   * faire (pas de conflit). Sinon, une date actuelle différente de celle vue est refusée (`CONFLICT`, date actuelle dans le message et les
   * détails), sans écriture ni événement.
   */
  plan(params: { projectId: string; phaseKey: string; plannedEnd: string | null; previousPlannedEnd: string | null }): PhaseOverview {
    this.s.tx(() => {
      const project = this.s.projects.get(params.projectId);
      this.s.projects.assertWritable(project);
      this.s.authorizeServiceWrite('plan', 'phases.plan', { projectId: project.id });
      const def = this.s.projects.methodOf(project);
      const phase = def.phases.find((p) => p.key === params.phaseKey);
      if (!phase) throw new PosError('VALIDATION', `Étape inconnue pour la méthode du projet : ${params.phaseKey}.`);
      if (params.plannedEnd !== null && !isIsoDate(params.plannedEnd)) throw new PosError('VALIDATION', 'Date prévue invalide.');
      this.sync(project, def);
      const row = this.rows(project.id).find((r) => r.phase_key === phase.key)!;
      if (row.status === 'passed') throw new PosError('VALIDATION', `L’étape « ${phase.label} » est déjà passée : son jalon n’est plus planifiable.`);
      if (row.planned_end === params.plannedEnd) return;
      if (row.planned_end !== params.previousPlannedEnd) throw plannedEndConflict(phaseMilestoneLabel(phase.label, phase.exit?.label), row.planned_end, params.previousPlannedEnd);
      const suggested = this.phaseStates(project, def).find((p) => p.key === phase.key)?.suggestedEnd ?? null;
      const fromSuggestion = params.plannedEnd !== null && params.plannedEnd === suggested;
      this.s.db.run('UPDATE project_phases SET planned_end = ? WHERE project_id = ? AND phase_key = ?', params.plannedEnd, project.id, phase.key);
      const milestone = phaseMilestoneLabel(phase.label, phase.exit?.label);
      this.s.record({
        projectId: project.id,
        entityKind: 'project',
        entityId: project.id,
        action: 'milestone_planned',
        changes: [{ field: `phases.${phase.key}.plannedEnd`, before: row.planned_end, after: params.plannedEnd }],
        data: {
          phaseKey: phase.key,
          summary:
            params.plannedEnd === null
              ? `Jalon « ${milestone} » : date prévue retirée`
              : `Jalon « ${milestone} » prévu le ${formatDateFr(params.plannedEnd)}${fromSuggestion ? ' (date suggérée par la méthode)' : ''}${row.planned_end ? ` (au lieu du ${formatDateFr(row.planned_end)})` : ''}`,
          ...(suggested ? { suggestedEnd: suggested, fromSuggestion } : {}),
        },
      });
    });
    return this.overview(params.projectId);
  }

  private recordDecision(project: Project, phaseKey: string | null, kind: MilestoneDecisionKind, comment: string | null, reserves: string | null, checks: CheckResult[], pointKey: string | null = null): string {
    const id = this.s.newEntityId();
    this.s.db.run(
      `INSERT INTO milestone_decisions (id, project_id, phase_key, kind, comment, reserves, checks, decided_by, decided_at, point_key) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      id,
      project.id,
      phaseKey,
      kind,
      comment,
      reserves,
      JSON.stringify(checks),
      this.s.actor.name,
      this.s.now(),
      pointKey,
    );
    return id;
  }

  /**
   * Écart entre l'auteur d'une décision (sortie, point, clôture) et le décideur attendu du rôle cité par la méthode (ADR-R7), lu pour
   * information : la décision reste acceptée, seule sa trace change (qui peut décider ne change pas : question Q3 du mandat D-288).
   * Une seule règle pour les trois décisions (mandat D-288, EXT-A-3), alignée sur BAO-21 (« le nom n'est qu'un libellé ») :
   * - espace d'équipe, auteur qui agit par un compte et personne attribuée avec un compte : comparaison des comptes, jamais des noms
   *   (un compte homonyme est tracé, le compte attribué renommé ne l'est pas) ;
   * - personne attribuée sans compte : comparaison des noms (seule identité connue de l'attribution) ; en espace d'équipe, un écart
   *   tracé porte la mention « personne sans compte » (cartographie, tranche minimale d'EXT-A-3) ;
   * - poste seul (espace individuel, y compris après un retour au mode individuel où les comptes sont conservés) : comparaison des
   *   noms, comme avant, sans mention ;
   * - rôle cité mais non attribué : `unassignedDecider` dans les données de la ligne ; le texte de la ligne reste celui d'avant.
   * Renvoie les données à joindre à l'événement et la fin du résumé.
   */
  private deciderTrace(project: Project, def: MethodDefinition, roleKey: string | null | undefined, reserved = false): { data: Record<string, unknown>; summary: string } {
    if (!roleKey) return { data: {}, summary: '' };
    const expected = this.assignments(project.id)[roleKey];
    if (!expected) {
      const label = (def.projectRoles ?? []).find((r) => r.key === roleKey)?.label ?? roleKey;
      // Approbation réservée (mandat D-288, choix de la session) : « aucun décideur attribué » est écrit dans le texte de la ligne ;
      // jalon indicatif : données seulement, texte d'avant (essai SM-14 qui fige ce texte).
      return { data: { unassignedDecider: { roleKey, label } }, summary: reserved ? ` — aucun décideur attribué (rôle « ${label} »)` : '' };
    }
    const actor = this.s.actor;
    const team = this.isTeamSpace();
    const actorIsAccount = this.actsByAccount();
    const accountId = expected.accountId ?? null;
    const comparedBy: 'account' | 'name' = actorIsAccount && accountId ? 'account' : 'name';
    const differs = comparedBy === 'account' ? actor.id !== accountId : expected.person !== actor.name;
    if (!differs) return { data: {}, summary: '' };
    const withoutAccount = team && !accountId;
    const by = comparedBy === 'account' && actor.name === expected.person ? `${actor.name} (autre compte)` : actor.name;
    return {
      data: { expectedDecider: { roleKey, label: expected.label, person: expected.person, accountId, comparedBy } },
      summary: ` — décision prise par ${by}, décideur attendu : ${expected.person}${withoutAccount ? ', personne sans compte' : ''} (rôle « ${expected.label} »)`,
    };
  }

  /** Espace d'équipe (`access_settings.team`) : après un retour au mode individuel, les comptes restent en base mais n'agissent plus. */
  private isTeamSpace(): boolean {
    return false;
  }

  /** L'auteur agit par un compte : espace d'équipe **et** compte existant (critère unique de la trace et de la garde du décideur). */
  private actsByAccount(): boolean {
    return this.isTeamSpace() && !!this.s.db.get('SELECT 1 AS x FROM access_accounts WHERE id = ?', this.s.actor.id);
  }

  /**
   * Approbation réservée d'un jalon (sortie, point ou clôture) vue par le compte de l'appel (mandat D-288, EXT-A-4 à EXT-A-8 ; D-289
   * Q3 et Q4). **Règle unique** : la vue des écrans (`approval`) et la garde (`assertReservedDecider`) la lisent ; `null` pour un jalon
   * indicatif (méthode sans `approval`, ou sans décideur). Comparaison par compte, jamais par le nom (règle de BAO-21 et d'EXT-A-3) :
   * - poste seul (l'auteur n'agit pas par un compte, même critère que `deciderTrace`) : la personne du poste décide ;
   * - espace d'équipe, rôle décideur non attribué, ou attribué à une personne sans compte : personne ne valide (« Nommez le décideur »,
   *   « Associez un compte »), aucun repli sur l'Administrateur (D-289 Q3 « Refus et nommer » ; la lecture de la coordination, D-289 (2), prévoit un repli
   *   tracé : écarté, choix de la session à confirmer) ;
   * - compte attribué au rôle décideur : titulaire ; sinon compte attribué à un rôle délégataire prévu par le jalon : délégataire ;
   * - tout autre compte, homonyme compris : non. Les droits (`phases.decide`, `projects.close`) restent contrôlés à part : la garde
   *   s'y ajoute, elle n'en donne aucun.
   * La phrase de refus ne cite que des rôles de la méthode et leurs personnes attribuées (déjà rendus dans `PhaseOverview.roles`).
   */
  private reservedApproval(project: Project, def: MethodDefinition, m: ApprovalSource): MilestoneApprovalView | null {
    if (m?.approval !== 'reserved' || !m.deciderRole) return null;
    const assigned = this.assignments(project.id);
    const labelOf = (key: string) => (def.projectRoles ?? []).find((r) => r.key === key)?.label ?? assigned[key]?.label ?? key;
    const holder = assigned[m.deciderRole] ?? null;
    const role = { key: m.deciderRole, label: labelOf(m.deciderRole), person: holder?.person ?? null };
    const delegateKeys = m.delegateRoles ?? [];
    const delegates = delegateKeys.map((key) => ({ key, label: labelOf(key), person: assigned[key]?.person ?? null }));
    // Absence datée du titulaire en vigueur aujourd'hui (j4a) : délégataires de ce jalon tels que relevés avec l'absence (A+).
    const away = absenceOn(holder, this.today());
    const holderAbsence = away
      ? {
          holderAbsence: {
            id: away.id,
            from: away.from,
            to: away.to,
            holder: away.holder.person,
            delegates: delegateKeys.flatMap((key) => away.delegates.filter((d) => d.roleKey === key).map((d) => ({ key, label: labelOf(key), person: d.person }))),
          },
        }
      : {};
    const base = { mode: 'reserved' as const, role, delegates, ...holderAbsence };
    const refuse = (reason: string): MilestoneApprovalView => ({ ...base, canDecide: false, as: null, reason });
    if (!this.actsByAccount()) return { ...base, canDecide: true, as: 'station', reason: null };
    if (!holder) return refuse(`Nommez le décideur (rôle « ${role.label} ») dans Étapes et jalons : l’approbation de ce jalon est réservée à la personne qui tient ce rôle.`);
    if (!holder.accountId) {
      return refuse(`Associez un compte à ${holder.person}, décideur (rôle « ${role.label} »), dans Étapes et jalons : l’approbation de ce jalon est réservée au compte de la personne qui tient ce rôle.`);
    }
    const actor = this.s.actor.id;
    if (holder.accountId === actor) return { ...base, canDecide: true, as: 'holder', reason: null };
    const delegate = delegateKeys.find((key) => assigned[key]?.accountId === actor);
    if (delegate) return { ...base, canDecide: true, as: 'delegate', delegateRole: { key: delegate, label: labelOf(delegate) }, reason: null };
    const named = delegates.filter((d) => d.person !== null).map((d) => `${d.person} (rôle « ${d.label} »)`);
    return refuse(
      `L’approbation de ce jalon est réservée à ${holder.person} (rôle « ${role.label} »)${named.length > 0 ? ` ou à un délégataire prévu par la méthode : ${named.join(', ')}` : ''}.`,
    );
  }

  /**
   * Rôles qui décident ou délèguent un jalon à approbation réservée de la version de méthode du projet (sortie, point, clôture), avec
   * le libellé des jalons concernés (relecture B1). Lu sur le modèle interprété, comme les points (`stepPoints`).
   */
  private reservedRoleUses(project: Project): Map<string, string[]> {
    const model = this.s.methods.model(project.methodKey, project.methodVersion);
    const uses = new Map<string, string[]>();
    const add = (m: PointModel | null, label: string) => {
      if (m?.approval !== 'reserved' || !m.deciderRole) return;
      for (const key of [m.deciderRole, ...(m.delegateRoles ?? [])]) uses.set(key, [...(uses.get(key) ?? []), label]);
    };
    for (const phase of model.phases) {
      add(phase.exit, `jalon « ${phase.exit?.label ?? phase.phase.label} »`);
      for (const point of phase.points) add(point, `point « ${point.label ?? ''} »`);
    }
    add(model.closure, 'clôture du projet');
    return uses;
  }

  /**
   * Attribution que le compte de l'appel s'est faite à lui-même (relecture B1) : dernière ligne `role_assigned` qui a posé le compte
   * actuel du rôle, écrite par ce même compte. Le refus d'`assignRole` empêche désormais ce cas pour un rôle réservé ; il reste possible
   * pour une attribution faite avant (jalon indicatif, autre version de la méthode) : la décision le trace.
   */
  private selfAssignedAt(projectId: string, roleKey: string): string | null {
    const field = `roles.${roleKey}.accountId`;
    const rows = this.s.db.all<{ at: string; actor_id: string | null; changes: string }>(
      `SELECT at, actor_id, changes FROM events WHERE project_id = ? AND action = 'role_assigned' ORDER BY seq DESC`,
      projectId,
    );
    const last = rows.find((r) => parseJson<{ field: string }[]>(r.changes, []).some((c) => c.field === field));
    return last && last.actor_id === this.s.actor.id ? last.at : null;
  }

  /** Membre `approval` d'une vue : présent seulement pour un jalon réservé (la vue d'un jalon indicatif ne change pas). */
  private approvalView(project: Project, def: MethodDefinition, m: ApprovalSource): { approval?: MilestoneApprovalView } {
    const view = this.reservedApproval(project, def, m);
    return view ? { approval: view } : {};
  }

  /**
   * **Garde unique** de l'approbation réservée (mandat D-288, EXT-A-6, EXT-A-9), appelée par `decide` (sortie), `decidePoint` et `close`
   * avant tout contrôle de la décision et avant toute écriture (`recordDecision`), donc par tous les appelants : écran de l'étape,
   * panneau et menu de clôture, appel direct, opération reçue au point et rejeu d'une opération reçue (le service est le même ; comme
   * la garde des visas, `docreviews/service.ts`). Refus `FORBIDDEN` dans la transaction : aucune ligne, aucun événement, `rev` inchangé.
   * Le refus de passage (`rejected`) reste ouvert à qui a le droit de décider ; l'exception justifiée est réservée comme la validation.
   * Un délégataire donne un motif (gardé avec la décision). Rend les données et la fin du résumé de la ligne d'historique
   * (`reservedApproval`). Jalon indicatif : rien, comme avant.
   */
  private assertReservedDecider(project: Project, def: MethodDefinition, m: ApprovalSource, kind: MilestoneDecisionKind, comment: string | null): { data: Record<string, unknown>; summary: string } {
    const view = this.reservedApproval(project, def, m);
    if (!view) return { data: {}, summary: '' };
    if (kind !== 'rejected' && !view.canDecide) throw new PosError('FORBIDDEN', view.reason ?? 'Approbation réservée au rôle décideur.');
    if (kind !== 'rejected' && view.as === 'delegate' && !comment) {
      throw new PosError('VALIDATION', `Précisez le motif de la décision par délégation (rôle « ${view.delegateRole!.label} ») : il est gardé avec la décision.`);
    }
    const as = view.canDecide ? view.as! : 'other';
    const delegate = view.as === 'delegate' ? view.delegateRole! : null;
    // Titulaire ou délégataire qui s'est nommé lui-même (relecture B1) : la décision le dit, avec la date de l'attribution.
    const heldRole = as === 'holder' ? view.role : delegate;
    const selfAt = heldRole && kind !== 'rejected' ? this.selfAssignedAt(project.id, heldRole.key) : null;
    return {
      data: {
        reservedApproval: {
          roleKey: view.role.key,
          label: view.role.label,
          as,
          holder: view.role.person,
          ...(delegate ? { delegateRoleKey: delegate.key, delegateLabel: delegate.label } : {}),
          ...(as === 'station' && view.role.person === null ? { unassigned: true } : {}),
          ...(selfAt ? { selfAssigned: { at: selfAt } } : {}),
          // Absence datée du titulaire le jour de la décision (j4a, cadrage § 2.3) : citée, la garde reste celle d'EXT-A-7.
          ...(view.holderAbsence ? { holderAbsence: { id: view.holderAbsence.id, from: view.holderAbsence.from, to: view.holderAbsence.to } } : {}),
        },
      },
      summary:
        (delegate ? ` — décidé par délégation (rôle « ${delegate.label} ») à la place de ${view.role.person} (rôle « ${view.role.label} »)` : '') +
        (view.holderAbsence ? ` — pendant l’absence de ${view.holderAbsence.holder} ${absencePeriodText(view.holderAbsence)}` : '') +
        (selfAt && heldRole ? ` — rôle « ${heldRole.label} » que ${this.s.actor.name} s’était attribué le ${formatDateFr(selfAt.slice(0, 10))}` : ''),
    };
  }

  /** Contrôle commun aux décisions de jalon et de clôture. */
  private validateDecision(kind: MilestoneDecisionKind, checks: CheckResult[], derogable: boolean, comment: string | null, reserves: string | null, extraBlocking: string[] = []) {
    const unmet = [...extraBlocking, ...checks.filter((c) => !c.ok).map((c) => c.message)];
    if ((kind === 'approved' || kind === 'approved_with_reserves') && unmet.length > 0) {
      throw new PosError(
        'VALIDATION',
        derogable ? 'Des prérequis ne sont pas remplis : complétez-les ou décidez un passage par exception justifiée.' : 'Des prérequis ne sont pas remplis.',
        unmet.map((message) => ({ message })),
      );
    }
    if (kind === 'approved_with_reserves' && !reserves) throw new PosError('VALIDATION', 'Précisez les réserves.');
    if (kind === 'derogation') {
      if (!derogable) throw new PosError('FORBIDDEN', 'La méthode n’autorise pas d’exception justifiée pour ce jalon.');
      if (unmet.length === 0) throw new PosError('VALIDATION', 'Tous les prérequis sont remplis : aucune exception justifiée n’est nécessaire.');
      if (!comment) throw new PosError('VALIDATION', 'Le motif de l’exception justifiée est obligatoire.');
    }
    if (kind === 'rejected' && !comment) throw new PosError('VALIDATION', 'Le motif du refus est obligatoire.');
  }

  decide(params: {
    projectId: string;
    rev: number;
    phaseKey: string;
    /** Point de validation de l'étape décidé (SM-14) ; absent : décision de la sortie de l'étape. */
    pointKey?: string | undefined;
    kind: MilestoneDecisionKind;
    comment?: string | undefined;
    reserves?: string | undefined;
  }): PhaseOverview {
    this.s.tx(() => {
      const project = this.s.projects.get(params.projectId);
      requireRev(project.rev, params.rev);
      this.s.projects.assertWritable(project);
      this.s.authorizeServiceWrite('decide', 'phases.decide', { projectId: project.id });
      const def = this.s.projects.methodOf(project);
      this.sync(project, def);
      const current = this.s.projects.get(project.id).currentPhase;
      if (params.phaseKey !== current) throw new PosError('CONFLICT', 'Seul le jalon de l’étape courante peut être décidé.');
      const index = def.phases.findIndex((p) => p.key === current);
      const phase = def.phases[index]!;
      if (params.pointKey !== undefined) {
        this.decidePoint(project, def, phase.key, { ...params, pointKey: params.pointKey });
        return;
      }
      const comment = params.comment?.trim() || null;
      const reserves = params.reserves?.trim() || null;
      // Approbation réservée (mandat D-288) : avant tout contrôle et toute écriture.
      const reserved = this.assertReservedDecider(project, def, phase.exit, params.kind, comment);
      // Texte gardé avec la décision (`record`) : relu plus tard par d'autres comptes, il ne dit rien des pièces (relecture de j2).
      const checks = this.checks(project, def, phase.exit, phase.key, true);
      // Points « obligatoires » (SM-14) : le passage est refusé tant qu'un point qui s'applique n'est pas décidé, par exception
      // justifiée de la sortie comprise (celle-ci ne couvre que les prérequis de la sortie : chaque point a la sienne).
      const missing = missingRequiredPoints(this.stepPoints(project, phase.key), this.decisions(project.id));
      if (params.kind !== 'rejected' && missing.length > 0) {
        throw new PosError('VALIDATION', 'Des points de validation obligatoires ne sont pas décidés.', [
          ...missing.map((p) => ({ message: `Point de validation obligatoire non décidé : « ${p.label ?? ''} ».` })),
          ...checks.filter((c) => !c.ok).map((c) => ({ message: c.message })),
        ]);
      }
      this.validateDecision(params.kind, checks, phase.exit?.derogable ?? false, comment, reserves);
      const decisionId = this.recordDecision(project, phase.key, params.kind, comment, reserves, checks);
      // Décideur attendu (ADR-R7) : information ; une décision prise par une autre personne est acceptée et tracée (par compte : EXT-A-3).
      const decider = this.deciderTrace(project, def, phase.exit?.deciderRole, phase.exit?.approval === 'reserved');
      // Versions qui font preuve (mandat D-288, L2.4-d), lues avant tout changement d'étape ; aucune pour un refus.
      const proof = params.kind === 'rejected' ? NO_PROOF : this.proofData(project, this.s.items.list({ projectId: project.id }), { kind: 'exit', phaseKey: phase.key });
      const now = this.s.now();
      // ARB-I-04 : une étape validée n'est jamais rouverte ; la suivante est la première non passée située APRÈS l'étape décidée.
      const passed = new Set(this.rows(project.id).filter((r) => r.status === 'passed').map((r) => r.phase_key));
      const next = def.phases.slice(index + 1).find((p) => !passed.has(p.key)) ?? null;
      // Étapes restées derrière le projet et tranchées « à compléter » (D-145) : rattrapées à cette décision, sans retour en arrière ; leurs documents
      // et réunions étaient attendus à ce point. Une étape « non applicable » reste à venir et compte comme faite à la clôture.
      const leftBehind = this.leftBehind(project);
      const caughtUp = params.kind === 'rejected' ? [] : def.phases.slice(0, index).filter((p) => !passed.has(p.key) && leftBehind.get(`phase:${p.key}`)?.decision === 'complete');
      for (const p of caughtUp) this.s.db.run(`UPDATE project_phases SET status = 'passed', exited_at = ? WHERE project_id = ? AND phase_key = ?`, now, project.id, p.key);
      if (params.kind !== 'rejected') {
        this.s.db.run(`UPDATE project_phases SET status = 'passed', exited_at = ? WHERE project_id = ? AND phase_key = ?`, now, project.id, phase.key);
        if (next) {
          this.s.db.run(`UPDATE project_phases SET status = 'active', entered_at = ? WHERE project_id = ? AND phase_key = ?`, now, project.id, next.key);
        }
      }
      this.s.db.run(
        'UPDATE projects SET current_phase = ?, updated_at = ?, updated_by = ?, rev = rev + 1 WHERE id = ?',
        params.kind === 'rejected' ? phase.key : (next?.key ?? null),
        now,
        this.s.actor.name,
        project.id,
      );
      // Ligne de la version qui fait preuve (module Documents), écrite juste avant celle de la décision (qui reste la dernière).
      proof.record(decisionId, phase.exit?.label ?? phase.label);
      this.s.record({
        projectId: project.id,
        entityKind: 'project',
        entityId: project.id,
        action: 'milestone_decided',
        changes: params.kind === 'rejected' ? [] : [{ field: 'currentPhase', before: phase.key, after: next?.key ?? null }],
        data: {
          decisionId,
          phaseKey: phase.key,
          kind: params.kind,
          comment,
          reserves,
          unmet: checks.filter((c) => !c.ok).map((c) => c.message),
          ...(caughtUp.length > 0 ? { caughtUp: caughtUp.map((p) => p.label) } : {}),
          ...decider.data,
          ...reserved.data,
          ...proof.data,
          summary:
            `Jalon « ${phase.exit?.label ?? phase.label} » : ${KIND_LABELS[params.kind]}${comment ? ` — « ${comment} »` : ''}` +
            (caughtUp.length > 0 ? ` — étape rattrapée : ${caughtUp.map((p) => `« ${p.label} »`).join(', ')}` : '') +
            proof.summary +
            // Délégation : la ligne dit le délégataire et le titulaire ; l'écart de décideur reste dans les données (`expectedDecider`).
            (reserved.summary || decider.summary),
        },
      });
    });
    return this.overview(params.projectId);
  }

  private closureDecider(project: Project, def: MethodDefinition): { decider: { key: string; label: string; person: string | null } } | Record<string, never> {
    const key = def.closure?.deciderRole;
    const role = key ? (def.projectRoles ?? []).find((r) => r.key === key) : undefined;
    return role ? { decider: { key: role.key, label: role.label, person: this.assignments(project.id)[role.key]?.person ?? null } } : {};
  }

  /**
   * Décision d'un point de validation de l'étape courante (SM-14, D-139 Q-VALIDATIONS). Un point « obligatoire » se décide comme
   * une sortie (prérequis, exception selon SON réglage) ; un point « pour information » n'arrête rien : ses prérequis sont enregistrés
   * tels qu'ils étaient, jamais bloquants, et il n'a pas d'exception justifiée. La décision ne change ni l'étape ni la frise.
   */
  private decidePoint(
    project: Project,
    def: MethodDefinition,
    phaseKey: string,
    params: { pointKey: string; kind: MilestoneDecisionKind; comment?: string | undefined; reserves?: string | undefined },
  ): void {
    const point = this.stepPoints(project, phaseKey).find((p) => p.id === params.pointKey);
    if (!point) throw new PosError('VALIDATION', 'Point de validation inconnu pour l’étape courante.');
    if (!point.appliesByDefault) throw new PosError('VALIDATION', 'Ce point de validation ne s’applique pas à ce projet.');
    const comment = params.comment?.trim() || null;
    const reserves = params.reserves?.trim() || null;
    // Approbation réservée (mandat D-288) : avant tout contrôle et toute écriture.
    const reserved = this.assertReservedDecider(project, def, point, params.kind, comment);
    // Texte gardé avec la décision du point : rien des pièces (relecture de j2).
    const evaluation = this.pointEvaluation(project, point, this.checkContext(project, def, phaseKey), phaseKey, true);
    if (point.level === 'info' && params.kind === 'derogation') {
      throw new PosError('VALIDATION', 'Un point pour information n’arrête rien : il n’a pas d’exception justifiée.');
    }
    this.validateDecision(params.kind, point.level === 'info' ? [] : evaluation.checks, point.derogable, comment, reserves);
    const decisionId = this.recordDecision(project, phaseKey, params.kind, comment, reserves, evaluation.checks, point.id);
    const decider = this.deciderTrace(project, def, point.deciderRole, point.approval === 'reserved');
    const proof = params.kind === 'rejected' || point.level === 'info' || point.id === null ? NO_PROOF : this.proofData(project, this.s.items.list({ projectId: project.id }), { kind: 'point', phaseKey, pointId: point.id });
    this.s.db.run('UPDATE projects SET updated_at = ?, updated_by = ?, rev = rev + 1 WHERE id = ?', this.s.now(), this.s.actor.name, project.id);
    proof.record(decisionId, point.label ?? '');
    this.s.record({
      projectId: project.id,
      entityKind: 'project',
      entityId: project.id,
      action: 'milestone_decided',
      changes: [],
      data: {
        decisionId,
        phaseKey,
        pointKey: point.id,
        kind: params.kind,
        comment,
        reserves,
        unmet: evaluation.checks.filter((c) => !c.ok).map((c) => c.message),
        ...decider.data,
        ...reserved.data,
        ...proof.data,
        summary: `Point « ${point.label ?? ''} » : ${KIND_LABELS[params.kind]}${comment ? ` — « ${comment} »` : ''}` + proof.summary + (reserved.summary || decider.summary),
      },
    });
  }

  closureOverview(projectId: string, record = false): ClosureOverview {
    const project = this.s.projects.get(projectId);
    const def = this.s.projects.methodOf(project);
    const { rows } = this.effective(project, def);
    // Une étape tranchée « non applicable » au changement de version compte comme faite (D-145) ; la décision en est la preuve, visible au bilan.
    const notApplicable = this.leftBehind(project);
    const phasesComplete = def.phases.length === 0 || def.phases.every((p) => rows.find((r) => r.phase_key === p.key)?.status === 'passed' || notApplicable.get(`phase:${p.key}`)?.decision === 'not_applicable');
    const checks = this.checks(project, def, def.closure, null, record);
    return {
      status: project.status,
      phasesComplete,
      checks,
      canClose: project.status === 'active' && phasesComplete && checks.every((c) => c.ok),
      derogable: def.closure?.derogable ?? false,
      decisions: this.decisions(projectId).filter((d) => d.phaseKey === null),
      // Décideur attendu de la clôture (SM-14), lu pour information : présent seulement si la méthode en déclare un.
      ...this.closureDecider(project, def),
      // Approbation réservée de la clôture (mandat D-288) : présente seulement si la méthode la réserve.
      ...this.approvalView(project, def, def.closure),
    };
  }

  close(params: { id: string; rev: number; kind: 'approved' | 'approved_with_reserves' | 'derogation'; comment: string; reserves?: string | undefined }): Project {
    return this.s.tx(() => {
      const project = this.s.projects.get(params.id);
      requireRev(project.rev, params.rev);
      if (isProjectTrashed(project)) throw new PosError('FORBIDDEN', PROJECT_TRASHED_PHRASE);
      if (project.status !== 'active') throw new PosError('CONFLICT', 'Seul un projet actif peut être clôturé.');
      this.s.projects.assertLentConfirmed(project);
      this.s.authorizeServiceWrite('decide', 'projects.close', { projectId: project.id });
      const def = this.s.projects.methodOf(project);
      const comment = params.comment.trim() || null;
      const reserves = params.reserves?.trim() || null;
      // Approbation réservée (mandat D-288) : avant tout contrôle et toute écriture ; le bilan tient lieu de motif d'un délégataire.
      const reserved = this.assertReservedDecider(project, def, def.closure, params.kind, comment);
      // Texte gardé avec la décision de clôture : rien des pièces (relecture de j2).
      const overview = this.closureOverview(project.id, true);
      if (!comment) throw new PosError('VALIDATION', 'Le bilan de clôture est obligatoire.');
      const blocking = overview.phasesComplete ? [] : ['Toutes les étapes doivent avoir passé leur jalon.'];
      this.validateDecision(params.kind, overview.checks, def.closure?.derogable ?? false, comment, reserves, blocking);
      const decisionId = this.recordDecision(project, null, params.kind, comment, reserves, overview.checks);
      // Décideur attendu de la clôture (SM-14) : lu pour information, comme celui d'une sortie ; la décision d'une autre personne est acceptée et tracée.
      const decider = this.deciderTrace(project, def, def.closure?.deciderRole, def.closure?.approval === 'reserved');
      const proof = this.proofData(project, this.s.items.list({ projectId: project.id }), { kind: 'closure' });
      this.s.db.run(`UPDATE projects SET status = 'closed', updated_at = ?, updated_by = ?, rev = rev + 1 WHERE id = ?`, this.s.now(), this.s.actor.name, project.id);
      proof.record(decisionId, 'Clôture du projet');
      this.s.record({
        projectId: project.id,
        entityKind: 'project',
        entityId: project.id,
        action: 'closed',
        changes: [{ field: 'status', before: 'active', after: 'closed' }],
        data: {
          kind: params.kind,
          comment,
          reserves,
          ...decider.data,
          ...reserved.data,
          ...proof.data,
          summary: `Projet clôturé (${KIND_LABELS[params.kind]}) — bilan : « ${comment} »` + proof.summary + (reserved.summary || decider.summary),
        },
      });
      return this.s.projects.get(project.id);
    });
  }

  private setStatus(id: string, rev: number, from: Project['status'], to: Project['status'], action: keyof typeof STATUS_METHODS, summary: string, reason?: string): Project {
    return this.s.tx(() => {
      const project = this.s.projects.get(id);
      requireRev(project.rev, rev);
      if (isProjectTrashed(project)) throw new PosError('FORBIDDEN', PROJECT_TRASHED_PHRASE);
      if (project.status !== from) throw new PosError('CONFLICT', `Opération impossible : le projet est « ${project.status} ».`);
      this.s.projects.assertLentConfirmed(project);
      this.s.authorizeServiceWrite('status', STATUS_METHODS[action], { projectId: id });
      this.s.db.run('UPDATE projects SET status = ?, updated_at = ?, updated_by = ?, rev = rev + 1 WHERE id = ?', to, this.s.now(), this.s.actor.name, id);
      this.s.record({
        projectId: id,
        entityKind: 'project',
        entityId: id,
        action,
        changes: [{ field: 'status', before: from, after: to }],
        data: { reason: reason ?? null, summary },
      });
      return this.s.projects.get(id);
    });
  }

  reopen(params: { id: string; rev: number; reason: string }): Project {
    return this.setStatus(params.id, params.rev, 'closed', 'active', 'reopened', `Projet rouvert — motif : « ${params.reason.trim()} »`, params.reason.trim());
  }

  archive(params: { id: string; rev: number }): Project {
    return this.setStatus(params.id, params.rev, 'closed', 'archived', 'archived', 'Projet archivé');
  }

  unarchive(params: { id: string; rev: number }): Project {
    return this.setStatus(params.id, params.rev, 'archived', 'closed', 'unarchived', 'Projet sorti des archives');
  }
}
