/**
 * Service du circuit de visa d'un document (BAO-21, étape 3). Une transaction et une ligne au Journal par geste, rattachée à l'élément
 * document (`entityId`), qui ne cite aucun autre élément (D-267). Il n'écrit jamais dans un élément (R-07).
 * Le rôle au moment du visa (D-298) est toujours calculé ici ; la date déclarée d'un visa reçu est contrôlée (D-301).
 */
import { PosError } from '../../../core/contracts/errors';
import type { DocReviewCircuit, DocReviewList, DocReviewPending, DocReviewReviewer } from '../../../core/contracts/api/docReviews';
import { dayOfInstant, visaStandingOf, type EvidenceReviewer } from '../../../core/domain/obligations';
import type { DocumentDetail } from '../../../core/contracts/api/documents';
import type { Item, Project } from '../../../core/contracts/entities';
import { projectWriteRefusal } from '../../../core/domain/project-trash';
import { teamRightNote } from '../../../core/domain/project-writable';
import { NO_PEOPLE_SOURCE, PEOPLE_DIRECTORY_SERVICE, personResolver, type PeopleDirectorySource } from '../../../core/people';
import type { VisaFact } from '../../../core/decisions';
import {
  checkCause,
  checkReviewers,
  checkSource,
  checkVisaText,
  canonicalStanding,
  guardChange,
  guardEnd,
  guardGive,
  guardInscribe,
  isOwnVisa,
  receivedOnError,
  reviewEventSummary,
  sameStanding,
  type CircuitFacts,
  type CircuitState,
  type ReviewCheck,
  type ReviewerFacts,
  type TeamStanding,
  type VisaStanding,
  type VisaVerdict,
  VISAS_DOCUMENT_DELETED,
  VISAS_PROJECT_CLOSED,
  whoseTurn,
} from '../../../core/doc-reviews';
import { sameName } from '../../../core/domain/workcal-resolve';
import { versionNumberNow } from '../../workspace/document-contents';
import type { WorkspaceSession } from '../../workspace/session';
import { memberNameKey } from '../../../core/team/names';
import type { ProjectTeamNames } from '../types';
import { provideReviewEvidence } from '../core/phases';
import { expectedName } from './person-names';

interface CircuitRow {
  id: string;
  project_id: string;
  document_id: string;
  version_id: string;
  version: number;
  due_on: string | null;
  /** D-610 : 1, relecteurs l'un après l'autre. */
  in_turn: number;
  state: CircuitState;
  created_by_actor_id: string;
  ended_by_actor_id: string | null;
  created_at: string;
  ended_at: string | null;
  rev: number;
}

interface ReviewerRow {
  id: string;
  circuit_id: string;
  project_id: string;
  position: number;
  reviewer_account_id: string | null;
  reviewer_name: string;
  verdict: VisaVerdict | null;
  reason: string | null;
  change_cause: string | null;
  source: string | null;
  inscribed: number;
  given_by_actor_id: string | null;
  given_at: string | null;
  /** j4b (D-298) : relevé JSON du rôle au moment du visa ; NULL : aucun relevé (visa d'avant). */
  given_as: string | null;
  /** j4b (D-301) : date déclarée d'un visa reçu. */
  received_on: string | null;
}

/** Circuits avec le numéro que leur version porte aujourd'hui ; le numéro gardé sert si elle n'est pas dans ce dossier. */
const CIRCUITS = `(SELECT id, project_id, document_id, version_id, COALESCE(${versionNumberNow('version_id')}, version) AS version, due_on, in_turn, state,
  created_by_actor_id, ended_by_actor_id, created_at, ended_at, rev FROM doc_review_circuits)`;

export interface OpenInput {
  documentId: string;
  versionId: string;
  version: number;
  reviewers: readonly { name: string }[];
  dueOn?: string | undefined;
  inTurn?: boolean | undefined;
}

export interface VisaInput {
  reviewerId: string;
  verdict: VisaVerdict;
  reason?: string | undefined;
  /** j4b : rôle au moment du visa ; facultatif à l'appel (calculé à l'origine), porté par l'opération journalisée. */
  givenAs?: VisaStanding | undefined;
}

const circuitFacts = (c: CircuitRow): CircuitFacts => ({ state: c.state, createdByActorId: c.created_by_actor_id });
const reviewerFacts = (r: ReviewerRow): ReviewerFacts => ({
  name: r.reviewer_name,
  verdict: r.verdict,
  givenByActorId: r.given_by_actor_id,
});

/** Le rôle au moment du visa dit-il quelque chose ? Vide (aucun rôle, aucune délégation) : absent des données d'événement (forme fixée de BAO-21). */
const saysSomething = (g: VisaStanding | null): g is VisaStanding => g !== null && (g.roles.length > 0 || g.delegations.length > 0);

/** Relevé gardé (texte JSON), lu tel quel ; illisible : aucun relevé. */
const standingOf = (raw: string | null): VisaStanding | null => {
  if (raw === null) return null;
  try {
    return JSON.parse(raw) as VisaStanding;
  } catch {
    return null;
  }
};

const validDate = (iso: string): boolean => {
  const d = new Date(`${iso}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === iso;
};

export class DocReviewService {
  constructor(private readonly s: WorkspaceSession) {}

  private pass<T>(check: ReviewCheck<T>): T {
    if (check.ok) return check.value;
    throw new PosError(check.code, check.message, check.path ? [{ path: check.path, message: check.message }] : undefined);
  }

  /** Nom d'un acteur pour l'affichage : la personne de l'appel, sinon le nom gardé par l'historique des visas. */
  private actorName(id: string | null): string | null {
    if (id === null || id === '') return null;
    if (this.s.actor.id === id) return this.s.actor.name;
    return this.s.db.get<{ actor_name: string | null }>(`SELECT actor_name FROM events WHERE entity_kind = 'document_review' AND actor_id = ? ORDER BY seq DESC LIMIT 1`, id)?.actor_name ?? null;
  }

  private circuit(id: string): CircuitRow {
    const row = this.s.db.get<CircuitRow>(`SELECT * FROM ${CIRCUITS} WHERE id = ?`, id);
    if (!row) throw new PosError('NOT_FOUND', 'Ce circuit de visa n’existe plus : rouvrez le document et recommencez.', { id });
    return row;
  }

  private reviewer(id: string): { reviewer: ReviewerRow; circuit: CircuitRow } {
    const reviewer = this.s.db.get<ReviewerRow>('SELECT * FROM doc_review_reviewers WHERE id = ?', id);
    if (!reviewer) throw new PosError('NOT_FOUND', 'Ce relecteur n’est plus dans le circuit de visa : rouvrez le document et recommencez.', { id });
    return { reviewer, circuit: this.circuit(reviewer.circuit_id) };
  }

  /** Document existant (la lecture accepte un document supprimé : consultation). */
  private document(documentId: string): { item: Item; project: Project } {
    const item = this.s.items.get(documentId);
    return { item, project: this.s.projects.get(item.projectId) };
  }

  /** Toujours (origine, point, rejeu) : document non supprimé, projet modifiable. */
  private writable(documentId: string): { item: Item; project: Project } {
    const d = this.document(documentId);
    if (d.project.copy) throw new PosError('FORBIDDEN', 'Une copie partielle se consulte seulement : ses visas ne se modifient pas.');
    if (d.item.deletedAt) throw new PosError('IMMUTABLE', 'Ce document a été supprimé : restaurez-le avant de modifier ses visas.');
    this.s.projects.assertWritable(d.project);
    return d;
  }

  /** Ce qui ferait refuser tout geste de visa, dit par l'encart avant le geste ; `null` : rien. Sans la Modification des Documents, l'équipe le refuserait. */
  private readOnly({ item, project }: { item: Item; project: Project }): string | null {
    if (item.deletedAt) return VISAS_DOCUMENT_DELETED;
    if (project.copy || this.s.handedBack(project.id) || projectWriteRefusal(project) !== null) return VISAS_PROJECT_CLOSED;
    return teamRightNote({ teamRights: this.s.teamRightsOf?.(this.s, project.id) ?? undefined }, 'documents');
  }

  private thread(documentId: string): DocReviewList {
    const me = this.s.actor.id;
    const circuits = this.s.db.all<CircuitRow>(`SELECT * FROM ${CIRCUITS} WHERE document_id = ? ORDER BY id DESC`, documentId);
    const renamed = this.renamed();
    const document = this.document(documentId);
    const projectId = document.project.id;
    const team = this.standing(projectId);
    const readOnly = this.readOnly(document);
    const may = readOnly === null;
    const members = this.s.teamNamesOf?.(this.s, projectId)?.members;
    const nameOf = expectedName(this.s);
    return {
      documentId,
      ...(members ? { members } : {}),
      ...(readOnly === null ? {} : { readOnly }),
      circuits: circuits.map((c): DocReviewCircuit => {
        const facts = circuitFacts(c);
        const rows = this.s.db.all<ReviewerRow>('SELECT * FROM doc_review_reviewers WHERE circuit_id = ? ORDER BY position, id', c.id);
        return {
          id: c.id,
          documentId: c.document_id,
          version: Number(c.version),
          versionId: c.version_id,
          dueOn: c.due_on,
          ...(Number(c.in_turn) === 1 ? { inTurn: true as const } : {}),
          state: c.state,
          openedByName: this.actorName(c.created_by_actor_id),
          openedAt: c.created_at,
          endedByName: this.actorName(c.ended_by_actor_id),
          endedAt: c.ended_at,
          rev: Number(c.rev),
          reviewers: rows.map((r): DocReviewReviewer => {
            const f = reviewerFacts(r);
            const waitsFor = this.waitsFor(c, r, rows);
            return {
              id: r.id,
              position: Number(r.position),
              accountId: r.reviewer_account_id,
              name: nameOf(c, r),
              ...renamed(r, nameOf(c, r)),
              verdict: r.verdict,
              reason: r.reason,
              inscribed: r.inscribed === 1,
              source: r.source,
              // Un visa reçu porte le nom de la personne qui l'a inscrit ; une ligne ancienne non inscrite, celui du relecteur.
              givenByName: r.verdict === null ? null : r.inscribed === 1 ? this.actorName(r.given_by_actor_id) : r.reviewer_name,
              givenAt: r.given_at,
              changeCause: r.change_cause,
              // j4b : membres présents seulement s'ils ont une valeur (la réponse d'un visa d'avant ne change pas).
              ...(standingOf(r.given_as) ? { givenAs: standingOf(r.given_as)! } : {}),
              ...(r.received_on ? { receivedOn: r.received_on } : {}),
              canInscribe: may && guardInscribe(facts, f, me, waitsFor, team).ok,
              ...(waitsFor === null ? {} : { waitsFor }),
              canChange: may && guardChange(facts, f, me, team).ok,
              ...(isOwnVisa(f, team) ? { mine: true as const } : {}),
              ...(may && guardGive(facts, f, waitsFor, team).ok ? { canGive: true as const } : {}),
            };
          }),
        };
      }),
    };
  }

  /** D-610 : relecteur à attendre avant `r`, dans un circuit ouvert « l'un après l'autre ». */
  private waitsFor(c: CircuitRow, r: ReviewerRow, rows: readonly ReviewerRow[]): string | null {
    if (Number(c.in_turn) !== 1 || c.state !== 'open' || r.verdict !== null) return null;
    const turn = whoseTurn(rows);
    return turn && turn.id !== r.id ? expectedName(this.s)(c, turn) : null;
  }

  /** Autres noms d'un relecteur que `shown`, celui de l'écran : le nom gardé avec le circuit, que les rôles du projet peuvent encore porter, ceux de sa fiche, et ceux qu'il a portés dans l'équipe (D-549). Le nom gardé avec le visa ne change pas. Listes lues une fois. */
  private renamed(): (r: Pick<ReviewerRow, 'project_id' | 'reviewer_name'>, shown: string) => { otherNames?: string[] } {
    const people = personResolver(this.s.service<PeopleDirectorySource>(PEOPLE_DIRECTORY_SERVICE, () => NO_PEOPLE_SOURCE).directory());
    const teams = new Map<string, ProjectTeamNames | null>();
    return ({ project_id: projectId, reviewer_name: name }, shown) => {
      if (!teams.has(projectId)) teams.set(projectId, this.s.teamNamesOf?.(this.s, projectId) ?? null);
      // Même lecture qu'au jalon : des espaces en trop ne font pas une autre personne.
      const asked = name.trim().replace(/\s+/g, ' ');
      const card = people.namesOf(asked);
      const otherNames = [...new Set([asked, ...(teams.get(projectId)?.spellings(asked, card) ?? card)])].filter((n) => n !== shown.trim().replace(/\s+/g, ' '));
      return otherNames.length === 0 ? {} : { otherNames };
    };
  }

  private standing(projectId: string): TeamStanding | null {
    const mine = this.s.teamRightsOf?.(this.s, projectId);
    if (!mine) return null;
    const names = this.s.teamNamesOf?.(this.s, projectId);
    return { own: names?.own ?? new Set([memberNameKey(this.s.actor.name)]), owner: mine.owner, others: names?.others ?? new Set() };
  }

  private record(d: { item: Item; project: Project }, action: string, c: Pick<CircuitRow, 'id' | 'version'>, summary: string, more: Record<string, unknown> = {}): void {
    this.s.record({
      projectId: d.project.id,
      entityKind: 'document_review',
      // L'élément document, jamais le circuit : le filtre de l'historique décide par la lecture de cet élément.
      entityId: d.item.id,
      action: `docReview.${action}`,
      data: { ref: d.item.ref, title: d.item.title, summary, circuitId: c.id, version: Number(c.version), ...more },
    });
  }

  /**
   * Visas posés ou reçus des projets donnés, pour le registre unique des décisions (D-317). Lecture seule. Exclus : visas attendus
   * (sans avis), circuits retirés (annulés pour être rouverts autrement) et documents supprimés.
   */
  visaFacts(projectIds: readonly string[]): VisaFact[] {
    const out: VisaFact[] = [];
    for (const projectId of projectIds) {
      const rows = this.s.db.all<ReviewerRow & { document_id: string; version: number }>(
        `SELECT r.*, c.document_id AS document_id, c.version AS version FROM doc_review_reviewers r JOIN ${CIRCUITS} c ON c.id = r.circuit_id
         WHERE r.project_id = ? AND r.verdict IS NOT NULL AND c.state <> 'withdrawn' ORDER BY r.id`,
        projectId,
      );
      if (rows.length === 0) continue;
      const docs = new Map(this.s.items.listReadable({ projectId, ids: [...new Set(rows.map((r) => r.document_id))] }).map((i) => [i.id, i]));
      for (const r of rows) {
        const doc = docs.get(r.document_id);
        if (!doc || doc.deletedAt || doc.copy || r.verdict === null) continue;
        out.push({
          reviewerId: r.id,
          projectId,
          documentId: doc.id,
          documentRef: doc.ref,
          documentTitle: doc.title,
          version: Number(r.version),
          reviewerName: r.reviewer_name,
          verdict: r.verdict,
          reason: r.reason,
          givenAt: r.given_at,
          receivedOn: r.received_on,
        });
      }
    }
    return out;
  }

  list(documentId: string): DocReviewList {
    this.document(documentId);
    return this.thread(documentId);
  }

  /**
   * Port de lecture de la preuve exigée au jalon (mandat D-288, L2.4-e ; `provideReviewEvidence` du noyau) : circuits de chaque
   * document cité, avec la version visée, l'état et le visa en place de chaque relecteur. Lecture seule : le circuit ne bloque
   * toujours rien par lui-même ; c'est le contrôle du jalon, choisi par l'auteur de la méthode, qui lit ces visas.
   */
  evidenceCircuits(documentIds: readonly string[]): Map<string, { version: number; state: CircuitState; reviewers: EvidenceReviewer[] }[]> {
    const out = new Map<string, { version: number; state: CircuitState; reviewers: EvidenceReviewer[] }[]>();
    const renamed = this.renamed();
    for (const id of documentIds) {
      const circuits = this.s.db.all<CircuitRow>(`SELECT * FROM ${CIRCUITS} WHERE document_id = ? ORDER BY id DESC`, id);
      out.set(
        id,
        circuits.map((c) => ({
          version: Number(c.version),
          state: c.state,
          // j4b : la date du visa en place et la date déclarée d'un visa reçu (le jour qui compte pour une absence, D-301).
          reviewers: this.s.db.all<ReviewerRow>('SELECT * FROM doc_review_reviewers WHERE circuit_id = ? ORDER BY position, id', c.id).map((r) => ({
            accountId: r.reviewer_account_id,
            name: r.reviewer_name,
            ...renamed(r, r.reviewer_name),
            verdict: r.verdict,
            givenAt: r.given_at,
            receivedOn: r.received_on,
          })),
        })),
      );
    }
    return out;
  }

  /** Ouvre un circuit. `detail` : le document lu par `documents.get`. */
  open(input: OpenInput, detail: DocumentDetail): DocReviewList {
    return this.s.tx(() => {
      const d = this.writable(input.documentId);
      const dueOn = input.dueOn ?? null;
      if (detail.item.id !== d.item.id) throw new PosError('VALIDATION', 'Un circuit de visa s’ouvre sur un document : cet élément n’en est pas un.');
      // L'identifiant décide : le numéro lu à l'écran a pu passer à une autre version.
      const version = detail.versions.find((v) => v.id === input.versionId);
      if (!version || version.documentId !== d.item.id) {
        throw new PosError('VALIDATION', 'Cette version du document n’existe pas (ou plus) : rouvrez le document et choisissez la version à viser.', [{ path: 'versionId', message: 'Version inconnue de ce document.' }]);
      }
      if (dueOn !== null && !validDate(dueOn)) throw new PosError('VALIDATION', 'La date souhaitée n’est pas une date du calendrier.', [{ path: 'dueOn', message: 'Date invalide.' }]);
      if (this.s.db.get('SELECT 1 AS x FROM doc_review_circuits WHERE document_id = ? AND state = ? LIMIT 1', d.item.id, 'open')) {
        throw new PosError('VALIDATION', 'Un circuit de visa est déjà ouvert sur ce document : utilisez « Clore le circuit » ou « Retirer le circuit » avant d’en ouvrir un autre.');
      }
      const reviewers = this.pass(checkReviewers(input.reviewers));
      const id = this.s.newEntityId();
      const now = this.s.now();
      this.s.db.run(
        `INSERT INTO doc_review_circuits (id, project_id, document_id, version_id, version, due_on, in_turn, state, created_by_actor_id, ended_by_actor_id, created_at, ended_at, rev)
         VALUES (?, ?, ?, ?, ?, ?, ?, 'open', ?, NULL, ?, NULL, 1)`,
        id, d.project.id, d.item.id, version.id, version.version, dueOn, input.inTurn ? 1 : 0, this.s.actor.id, now,
      );
      reviewers.forEach((r, position) => {
        this.s.db.run(
          `INSERT INTO doc_review_reviewers (id, circuit_id, project_id, position, reviewer_account_id, reviewer_name, verdict, reason, change_cause, source, inscribed, given_by_actor_id, given_at)
           VALUES (?, ?, ?, ?, ?, ?, NULL, NULL, NULL, NULL, 0, NULL, NULL)`,
          this.s.newEntityId(), id, d.project.id, position, r.accountId, r.name,
        );
      });
      this.record(d, 'opened', { id, version: version.version }, reviewEventSummary({ kind: 'opened', version: version.version, reviewers: reviewers.length, dueOn }), {
        ...(dueOn === null ? {} : { dueOn }),
        ...(input.inTurn ? { inTurn: true } : {}),
        reviewers,
      });
      return this.thread(d.item.id);
    });
  }

  documentOf(circuitId: string): string {
    return this.circuit(circuitId).document_id;
  }

  /** D-594 : mêmes relecteurs, autre version. L'ancien circuit est clos s'il est ouvert ; tout ou rien. */
  renew(input: { circuitId: string; versionId: string; version: number; dueOn?: string | undefined }, detail: DocumentDetail): DocReviewList {
    return this.s.tx(() => {
      const circuit = this.circuit(input.circuitId);
      const version = detail.versions.find((v) => v.id === input.versionId)?.version ?? input.version;
      if (input.versionId === circuit.version_id) throw new PosError('VALIDATION', `La version ${version} est déjà celle de ce circuit de visa.`);
      if (version < Number(circuit.version)) throw new PosError('VALIDATION', `La version ${version} est plus ancienne que celle de ce circuit de visa.`);
      const reviewers = this.s.db.all<ReviewerRow>('SELECT * FROM doc_review_reviewers WHERE circuit_id = ? ORDER BY position, id', circuit.id).map((r) => ({ name: expectedName(this.s)({ state: 'open' }, { ...r, verdict: null }) }));
      if (circuit.state === 'open') this.end(circuit.id, 'closed');
      return this.open({ documentId: circuit.document_id, versionId: input.versionId, version, reviewers: reviewers.filter((r, i) => reviewers.findIndex((x) => sameName(x.name, r.name)) === i), dueOn: input.dueOn, inTurn: Number(circuit.in_turn) === 1 }, detail);
    });
  }

  /** D-594 : circuits ouverts du projet auxquels il manque un visa. */
  pending(projectId: string): DocReviewPending[] {
    this.s.projects.get(projectId);
    const rows = this.s.db.all<{ id: string; document_id: string; version: number; due_on: string | null; in_turn: number; reviewer_name: string; verdict: VisaVerdict | null }>(
      `SELECT c.id, c.document_id, c.version, c.due_on, c.in_turn, r.reviewer_name, r.verdict FROM ${CIRCUITS} c JOIN doc_review_reviewers r ON r.circuit_id = c.id
       WHERE c.project_id = ? AND c.state = 'open' ORDER BY c.id, r.position, r.id`,
      projectId,
    );
    if (rows.length === 0) return [];
    const kept = new Set(this.s.items.listReadable({ projectId, ids: [...new Set(rows.map((r) => r.document_id))] }).filter((i) => !i.deletedAt).map((i) => i.id));
    const out = new Map<string, DocReviewPending>();
    const nameOf = expectedName(this.s);
    for (const r of rows) {
      if (!kept.has(r.document_id)) continue;
      const p = out.get(r.id) ?? { documentId: r.document_id, circuitId: r.id, version: Number(r.version), given: 0, total: 0, reserves: 0, unfavorable: 0, waiting: [], dueOn: r.due_on };
      p.total++;
      if (r.verdict === 'favorable_with_reserves') p.reserves++;
      if (r.verdict === 'unfavorable') p.unfavorable++;
      if (r.verdict !== null) p.given++;
      else if (Number(r.in_turn) !== 1 || p.waiting.length === 0) p.waiting.push(nameOf({ state: 'open' }, r));
      out.set(r.id, p);
    }
    return [...out.values()].filter((p) => p.waiting.length > 0);
  }

  /** Motif tel qu'il est gardé, contrôlé. */
  private reasonOf(verdict: VisaVerdict, raw: string | undefined): string | null {
    return this.pass(checkVisaText(verdict, raw));
  }

  private visaData(r: ReviewerRow, verdict: VisaVerdict, reason: string | null, source: string | null, receivedOn: string | null, givenAs: VisaStanding | null, own: boolean): Record<string, unknown> {
    return {
      reviewer: { accountId: r.reviewer_account_id, name: r.reviewer_name },
      verdict,
      ...(reason === null ? {} : { reason }),
      inscribed: !own,
      ...(source === null ? {} : { source }),
      // j4b : date déclarée (la date d'inscription est celle de l'événement) et rôle au moment du visa ; absents sans valeur.
      ...(receivedOn === null ? {} : { receivedOn }),
      ...(saysSomething(givenAs) ? { givenAs } : {}),
    };
  }

  /** Jour local de l'opération (heure d'origine au rejeu, `now()`). */
  private today(): string {
    return dayOfInstant(this.s.now()) ?? this.s.now().slice(0, 10);
  }

  /**
   * Date déclarée d'un visa reçu (D-301) : contrôlée sur le jour local de la personne qui la saisit.
   */
  private receivedOn(raw: string | undefined, circuit: CircuitRow): string | null {
    if (raw === undefined) return null;
    const error = receivedOnError(raw, this.today(), dayOfInstant(circuit.created_at));
    if (error) throw new PosError('VALIDATION', error, [{ path: 'receivedOn', message: error }]);
    return raw;
  }

  /**
   * Rôle tenu au moment du visa (D-298), **avant toute écriture de l'opération** : le service le calcule toujours par la règle unique
   * (`visaStandingOf`, rôles lus par `phases.overview`), au jour qui compte (date déclarée d'un visa reçu, sinon aujourd'hui). Une
   * valeur envoyée par l'appel est comparée à celle calculée (différente : refus).
   */
  private originStanding(input: VisaInput & { receivedOn?: string | undefined }): VisaStanding | null {
    const r = this.s.db.get<ReviewerRow>('SELECT * FROM doc_review_reviewers WHERE id = ?', input.reviewerId);
    // Relecteur inconnu : la transaction le refusera (NOT_FOUND) ; rien n'est calculé.
    if (!r) return null;
    const day = input.receivedOn ?? this.today();
    const name = expectedName(this.s)({ state: 'open' }, { ...r, verdict: null });
    const expected = canonicalStanding(visaStandingOf({ accountId: r.reviewer_account_id, name, ...this.renamed()(r, name) }, this.s.phases.overview(r.project_id).roles ?? [], day));
    if (input.givenAs !== undefined) {
      if (!sameStanding(input.givenAs, expected)) {
        throw new PosError('CONFLICT', 'Les rôles du projet ou les absences ont changé depuis l’affichage de l’encart : rouvrez la fiche du document et recommencez.', [{ path: 'givenAs', message: 'Les rôles du projet ont changé : rouvrez l’encart.' }]);
      }
    }
    return expected;
  }

  /** Écrit le visa **que la personne de l'appel vient de donner** : jamais appelé sans geste d'une personne. */
  private write(r: ReviewerRow, verdict: VisaVerdict, reason: string | null, source: string | null, cause: string | null, receivedOn: string | null, givenAs: VisaStanding | null, own: boolean): void {
    this.s.db.run(
      'UPDATE doc_review_reviewers SET verdict = ?, reason = ?, change_cause = ?, source = ?, inscribed = ?, given_by_actor_id = ?, given_at = ?, received_on = ?, given_as = ?, reviewer_name = ? WHERE id = ?',
      verdict, reason, cause, source, own ? 0 : 1, this.s.actor.id, this.s.now(), receivedOn, givenAs === null ? null : JSON.stringify(givenAs), r.reviewer_name, r.id,
    );
  }

  /** La personne qui a ouvert le circuit inscrit le visa reçu d'un relecteur, avec sa source. */
  inscribeVisa(input: VisaInput & { source: string; receivedOn?: string | undefined }): DocReviewList {
    return this.firstVisa(input, input.source);
  }

  /** D-535 : un relecteur membre de l'équipe donne son visa depuis son ordinateur. */
  giveVisa(input: VisaInput): DocReviewList {
    return this.firstVisa(input, null);
  }

  /** `rawSource` à `null` : le relecteur donne son propre visa. */
  private firstVisa(input: VisaInput & { receivedOn?: string | undefined }, rawSource: string | null): DocReviewList {
    const own = rawSource === null;
    const givenAs = this.originStanding(input);
    return this.s.tx(() => {
      const { reviewer, circuit } = this.reviewer(input.reviewerId);
      const d = this.writable(circuit.document_id);
      const rows = this.s.db.all<ReviewerRow>('SELECT * FROM doc_review_reviewers WHERE circuit_id = ? ORDER BY position, id', circuit.id);
      const [facts, waitsFor, team] = [reviewerFacts(reviewer), this.waitsFor(circuit, reviewer, rows), this.standing(circuit.project_id)];
      // Le visa porte le nom du jour où il est donné ; dans un projet partagé, celui de l'ouverture (`rights/tables.ts`).
      if (!team) reviewer.reviewer_name = expectedName(this.s)(circuit, reviewer);
      this.pass(own ? guardGive(circuitFacts(circuit), facts, waitsFor, team) : guardInscribe(circuitFacts(circuit), facts, this.s.actor.id, waitsFor, team));
      const source = own ? null : this.pass(checkSource(rawSource));
      const reason = this.reasonOf(input.verdict, input.reason);
      const receivedOn = this.receivedOn(input.receivedOn, circuit);
      this.write(reviewer, input.verdict, reason, source, null, receivedOn, givenAs, own);
      const said = { version: Number(circuit.version), name: reviewer.reviewer_name, verdict: input.verdict, reason };
      const summary = reviewEventSummary(own ? { kind: 'visaGiven', ...said } : { kind: 'visaInscribed', ...said, source, receivedOn });
      this.record(d, own ? 'visaGiven' : 'visaInscribed', circuit, summary, this.visaData(reviewer, input.verdict, reason, source, receivedOn, givenAs, own));
      return this.thread(d.item.id);
    });
  }

  /**
   * Change un visa en place, tant que le circuit est ouvert, avec la cause du changement (gardée dans l'historique). Le relecteur qui change le sien
   * sans dire de source le donne lui-même, même si une autre personne l'avait inscrit (D-535).
   */
  changeVisa(input: VisaInput & { cause: string; source?: string | undefined; receivedOn?: string | undefined }): DocReviewList {
    const givenAs = this.originStanding(input);
    return this.s.tx(() => {
      const { reviewer, circuit } = this.reviewer(input.reviewerId);
      const d = this.writable(circuit.document_id);
      const team = this.standing(circuit.project_id);
      this.pass(guardChange(circuitFacts(circuit), reviewerFacts(reviewer), this.s.actor.id, team));
      const own = isOwnVisa(reviewerFacts(reviewer), team) && input.source === undefined && input.receivedOn === undefined;
      const cause = this.pass(checkCause(input.cause));
      // Un visa donné par le relecteur n'a pas de source : le changer pour un visa reçu la demande.
      const keeps = input.source === undefined && reviewer.source !== null;
      const source = own ? null : keeps ? reviewer.source : this.pass(checkSource(input.source));
      const reason = this.reasonOf(input.verdict, input.reason);
      // j4b : nouvelle date (déclarée si elle est dite, sinon celle du changement) et nouveau relevé ; les anciens restent à l'historique.
      const receivedOn = this.receivedOn(input.receivedOn, circuit);
      if (input.verdict === reviewer.verdict && reason === reviewer.reason && source === reviewer.source && (!own || reviewer.inscribed === 0) && receivedOn === reviewer.received_on) {
        throw new PosError('VALIDATION', 'Rien n’est changé : le visa et son motif sont ceux déjà en place.');
      }
      this.write(reviewer, input.verdict, reason, source, cause, receivedOn, givenAs, own);
      const summary = reviewEventSummary({ kind: 'visaChanged', own, version: Number(circuit.version), name: reviewer.reviewer_name, before: reviewer.verdict, verdict: input.verdict, reason, cause, source, receivedOn });
      const beforeAs = standingOf(reviewer.given_as);
      this.record(d, 'visaChanged', circuit, summary, {
        ...this.visaData(reviewer, input.verdict, reason, source, receivedOn, givenAs, own),
        // L'ancien visa, pour une trace en cas de désaccord ; l'auteur et la date sont ceux de l'événement. j4b : son relevé et sa date.
        before: {
          verdict: reviewer.verdict,
          ...(reviewer.reason === null ? {} : { reason: reviewer.reason }),
          ...(reviewer.received_on === null ? {} : { receivedOn: reviewer.received_on }),
          ...(saysSomething(beforeAs) ? { givenAs: beforeAs } : {}),
        },
        cause,
      });
      return this.thread(d.item.id);
    });
  }

  private end(circuitId: string, state: 'closed' | 'withdrawn'): DocReviewList {
    return this.s.tx(() => {
      const circuit = this.circuit(circuitId);
      const d = this.writable(circuit.document_id);
      this.pass(guardEnd(circuitFacts(circuit)));
      this.s.db.run('UPDATE doc_review_circuits SET state = ?, ended_by_actor_id = ?, ended_at = ?, rev = rev + 1 WHERE id = ?', state, this.s.actor.id, this.s.now(), circuit.id);
      this.record(d, state, circuit, reviewEventSummary({ kind: state, version: Number(circuit.version) }));
      return this.thread(d.item.id);
    });
  }

  close(circuitId: string): DocReviewList {
    return this.end(circuitId, 'closed');
  }

  withdraw(circuitId: string): DocReviewList {
    return this.end(circuitId, 'withdrawn');
  }
}

// Preuve exigée au jalon (mandat D-288, L2.4-e) : le noyau lit les visas par ce port, sans importer ce module.
provideReviewEvidence((session) => session.service('docreviews', (s) => new DocReviewService(s)));
