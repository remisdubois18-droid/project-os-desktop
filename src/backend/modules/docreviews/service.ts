/**
 * Service du circuit de visa d'un document (BAO-21, étape 3 ; UC-27, UC-36, UC-37, UC-42). Toute écriture : transaction, une ligne
 * au Journal par geste (genre `document_review`, **rattachée à l'élément document** : `entityId` = le document, jamais le circuit),
 * identifiants créés par `session.newEntityId()` (imposés au rejeu), valeurs absolues. Le droit d'écriture sur le document est
 * contrôlé avant l'appel (catalogue d'accès + `access.ts`) ; le service garde les règles propres.
 *
 * **Ce service ne pose jamais un visa de lui-même et n'écrit jamais dans un élément** : il n'appelle ni transition, ni mise à jour
 * d'élément, ni aucun autre service d'écriture. Chaque visa écrit est celui qu'une personne vient de donner par son appel. Le
 * statut du document reste le workflow de son type, changé par un geste humain (UC-27, R-07).
 *
 * Règles de rejeu. **Toujours**, à l'origine, au point et au rejeu d'une opération reçue : le document, le circuit et le relecteur
 * existent, le document n'est pas supprimé, le projet est modifiable, et les **gardes** de `core/doc-reviews` : seul le compte nommé
 * pose ou change son visa (`actor.id === reviewer_account_id` ; au rejeu, l'acteur est le compte auteur) ; un visa reçu ne s'inscrit
 * que pour un relecteur sans compte et par l'ouvreur ; rien ne change dans un circuit clos ou retiré. Sans elles, une opération
 * forgée, acceptée au point, poserait le visa d'un autre. **À l'origine et au point seulement** (jamais au rejeu d'une opération
 * reçue du point, qui l'a déjà acceptée) : version existante du document, relecteurs nommés (comptes actifs, homonyme refusé), un
 * seul circuit ouvert par document, motif, cause, source et bornes des textes. Rien n'est calculé d'après l'état du poste qui rejoue.
 *
 * Rôle au moment du visa et date déclarée (mandat D-288, j4b ; D-298, D-301) : à `giveVisa`, `inscribeVisa` et `changeVisa`, **au
 * poste d'origine**, le service calcule toujours ce que tient le relecteur (`givenAs`, règle unique `visaStandingOf`, rôles du projet
 * lus par `phases.overview`) et l'ajoute aux paramètres journalisés de l'opération (`journalUnder`, relance 1) ; une valeur envoyée par
 * l'appel est comparée (différente : refus). Le point et le rejeu reçu lisent la valeur portée, jamais recalculée (le Suppléant a pu
 * changer entre-temps ailleurs). La date déclarée d'un visa
 * reçu (`receivedOn`) est contrôlée au poste d'origine (jamais dans le futur, jamais avant l'ouverture du circuit), portée telle quelle
 * ensuite.
 *
 * Données des événements (forme fixée ; règle des fuites, D-267) : référence et titre du document, identifiant du circuit, version,
 * relecteur(s), visa, motif, cause, source, et un résumé en français (`summary`, comme les commentaires : la fiche de l'élément
 * montre cette ligne au lieu d'une clé technique). **Aucun autre élément n'y est cité** : le filtre de l'historique rendrait sinon
 * l'événement neutre pour un lecteur partiel, ou exigerait la lecture de tout le projet.
 */
import { PosError } from '../../../core/contracts/errors';
import type { DocReviewCircuit, DocReviewList, DocReviewReviewer } from '../../../core/contracts/api/docReviews';
import { dayOfInstant, visaStandingOf, type EvidenceReviewer } from '../../../core/domain/obligations';
import type { DocumentDetail } from '../../../core/contracts/api/documents';
import type { Item, Project } from '../../../core/contracts/entities';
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
  homonymMessage,
  isActiveAccountName,
  normalizeReviewText,
  receivedOnError,
  reviewEventSummary,
  sameStanding,
  type CircuitFacts,
  type CircuitState,
  type ReviewAccount,
  type ReviewCheck,
  type ReviewerFacts,
  type ReviewerIdentity,
  type VisaStanding,
  type VisaVerdict,
} from '../../../core/doc-reviews';
import type { WorkspaceSession } from '../../workspace/session';
import { provideReviewEvidence } from '../core/phases';

interface CircuitRow {
  id: string;
  project_id: string;
  document_id: string;
  version_id: string;
  version: number;
  due_on: string | null;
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

export interface OpenInput {
  documentId: string;
  versionId: string;
  version: number;
  reviewers: readonly ReviewerIdentity[];
  dueOn?: string | undefined;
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
  accountId: r.reviewer_account_id,
  name: r.reviewer_name,
  verdict: r.verdict,
  inscribed: r.inscribed === 1,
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

  /** Contrôles d'usage (version, relecteurs, textes) : à l'origine et au point, pas au rejeu d'une opération reçue du point. */
  get checkedHere(): boolean {
    const info = this.s.callInfo();
    return !(info.replayed && info.replaySource === 'received');
  }

  private pass<T>(check: ReviewCheck<T>): T {
    if (check.ok) return check.value;
    throw new PosError(check.code, check.message, check.path ? [{ path: check.path, message: check.message }] : undefined);
  }

  private isTeam(): boolean {
    return false;
  }

  /** Comptes de l'équipe (aucun hors équipe : tout relecteur y est « sans compte »). */
  private accounts(): ReviewAccount[] {
    if (!this.isTeam()) return [];
    return this.s.db.all<{ id: string; name: string; active: number }>('SELECT id, name, active FROM access_accounts').map((a) => ({ id: a.id, name: a.name, active: a.active === 1 }));
  }

  /** Nom d'un acteur pour l'affichage : compte de l'équipe, sinon la personne de l'appel, sinon le nom gardé par l'historique des visas. */
  private actorName(id: string | null, names: Map<string, string>): string | null {
    if (id === null || id === '') return null;
    if (names.has(id)) return names.get(id)!;
    if (this.s.actor.id === id) return this.s.actor.name;
    return this.s.db.get<{ actor_name: string | null }>(`SELECT actor_name FROM events WHERE entity_kind = 'document_review' AND actor_id = ? ORDER BY seq DESC LIMIT 1`, id)?.actor_name ?? null;
  }

  private circuit(id: string): CircuitRow {
    const row = this.s.db.get<CircuitRow>('SELECT * FROM doc_review_circuits WHERE id = ?', id);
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

  private thread(documentId: string): DocReviewList {
    const me = this.s.actor.id;
    const team = this.isTeam();
    const names = new Map(this.accounts().map((a) => [a.id, a.name]));
    const circuits = this.s.db.all<CircuitRow>('SELECT * FROM doc_review_circuits WHERE document_id = ? ORDER BY id DESC', documentId);
    return {
      documentId,
      team,
      circuits: circuits.map((c): DocReviewCircuit => {
        const facts = circuitFacts(c);
        const rows = this.s.db.all<ReviewerRow>('SELECT * FROM doc_review_reviewers WHERE circuit_id = ? ORDER BY position, id', c.id);
        return {
          id: c.id,
          documentId: c.document_id,
          version: Number(c.version),
          versionId: c.version_id,
          dueOn: c.due_on,
          state: c.state,
          openedByName: this.actorName(c.created_by_actor_id, names),
          openedAt: c.created_at,
          endedByName: this.actorName(c.ended_by_actor_id, names),
          endedAt: c.ended_at,
          rev: Number(c.rev),
          reviewers: rows.map((r): DocReviewReviewer => {
            const f = reviewerFacts(r);
            return {
              id: r.id,
              position: Number(r.position),
              accountId: r.reviewer_account_id,
              name: r.reviewer_name,
              verdict: r.verdict,
              reason: r.reason,
              inscribed: f.inscribed,
              source: r.source,
              // Un visa posé par le relecteur lui-même porte son nom ; un visa reçu, celui de la personne qui l'a inscrit.
              givenByName: r.verdict === null ? null : f.inscribed ? this.actorName(r.given_by_actor_id, names) : r.reviewer_name,
              givenAt: r.given_at,
              changeCause: r.change_cause,
              // j4b : membres présents seulement s'ils ont une valeur (la réponse d'un visa d'avant ne change pas).
              ...(standingOf(r.given_as) ? { givenAs: standingOf(r.given_as)! } : {}),
              ...(r.received_on ? { receivedOn: r.received_on } : {}),
              canGive: guardGive(facts, f, me).ok,
              canInscribe: guardInscribe(facts, f, me).ok,
              canChange: guardChange(facts, f, me).ok,
            };
          }),
        };
      }),
    };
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
        `SELECT r.*, c.document_id AS document_id, c.version AS version FROM doc_review_reviewers r JOIN doc_review_circuits c ON c.id = r.circuit_id
         WHERE r.project_id = ? AND r.verdict IS NOT NULL AND c.state <> 'withdrawn' ORDER BY r.id`,
        projectId,
      );
      if (rows.length === 0) continue;
      const docs = new Map(this.s.items.list({ projectId, ids: [...new Set(rows.map((r) => r.document_id))] }).map((i) => [i.id, i]));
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
    for (const id of documentIds) {
      const circuits = this.s.db.all<CircuitRow>('SELECT * FROM doc_review_circuits WHERE document_id = ? ORDER BY id DESC', id);
      out.set(
        id,
        circuits.map((c) => ({
          version: Number(c.version),
          state: c.state,
          // j4b : la date du visa en place et la date déclarée d'un visa reçu (le jour qui compte pour une absence, D-301).
          reviewers: this.s.db.all<ReviewerRow>('SELECT * FROM doc_review_reviewers WHERE circuit_id = ? ORDER BY position, id', c.id).map((r) => ({
            accountId: r.reviewer_account_id,
            name: r.reviewer_name,
            verdict: r.verdict,
            givenAt: r.given_at,
            receivedOn: r.received_on,
          })),
        })),
      );
    }
    return out;
  }

  /**
   * Ouvre un circuit. `detail` : le document lu par `documents.get` sous les droits de l'appel (à l'origine et au point) ; `null`
   * au rejeu d'une opération reçue, que le point a déjà acceptée.
   */
  open(input: OpenInput, detail: DocumentDetail | null): DocReviewList {
    return this.s.tx(() => {
      const d = this.writable(input.documentId);
      let reviewers: ReviewerIdentity[] = input.reviewers.map((r) => ({ accountId: r.accountId, name: normalizeReviewText(r.name) }));
      const dueOn = input.dueOn ?? null;
      if (this.checkedHere) {
        if (!detail || detail.item.id !== d.item.id) throw new PosError('VALIDATION', 'Un circuit de visa s’ouvre sur un document : cet élément n’en est pas un.');
        const version = detail.versions.find((v) => v.id === input.versionId);
        if (!version || version.documentId !== d.item.id || version.version !== input.version) {
          throw new PosError('VALIDATION', 'Cette version du document n’existe pas (ou plus) : rouvrez le document et choisissez la version à viser.', [{ path: 'versionId', message: 'Version inconnue de ce document.' }]);
        }
        if (dueOn !== null && !validDate(dueOn)) throw new PosError('VALIDATION', 'La date souhaitée n’est pas une date du calendrier.', [{ path: 'dueOn', message: 'Date invalide.' }]);
        if (this.s.db.get('SELECT 1 AS x FROM doc_review_circuits WHERE document_id = ? AND state = ? LIMIT 1', d.item.id, 'open')) {
          throw new PosError('VALIDATION', 'Un circuit de visa est déjà ouvert sur ce document : utilisez « Clore le circuit » ou « Retirer le circuit » avant d’en ouvrir un autre.');
        }
        reviewers = this.pass(checkReviewers(input.reviewers, this.accounts()));
      }
      const id = this.s.newEntityId();
      const now = this.s.now();
      this.s.db.run(
        `INSERT INTO doc_review_circuits (id, project_id, document_id, version_id, version, due_on, state, created_by_actor_id, ended_by_actor_id, created_at, ended_at, rev)
         VALUES (?, ?, ?, ?, ?, ?, 'open', ?, NULL, ?, NULL, 1)`,
        id, d.project.id, d.item.id, input.versionId, input.version, dueOn, this.s.actor.id, now,
      );
      reviewers.forEach((r, position) => {
        this.s.db.run(
          `INSERT INTO doc_review_reviewers (id, circuit_id, project_id, position, reviewer_account_id, reviewer_name, verdict, reason, change_cause, source, inscribed, given_by_actor_id, given_at)
           VALUES (?, ?, ?, ?, ?, ?, NULL, NULL, NULL, NULL, 0, NULL, NULL)`,
          this.s.newEntityId(), id, d.project.id, position, r.accountId, r.name,
        );
      });
      this.record(d, 'opened', { id, version: input.version }, reviewEventSummary({ kind: 'opened', version: input.version, reviewers: reviewers.length, dueOn }), {
        ...(dueOn === null ? {} : { dueOn }),
        reviewers: reviewers.map((r) => ({ accountId: r.accountId, name: r.name })),
      });
      return this.thread(d.item.id);
    });
  }

  /** Motif tel qu'il est gardé : contrôlé à l'origine et au point ; valeur absolue reçue au rejeu. */
  private reasonOf(verdict: VisaVerdict, raw: string | undefined): string | null {
    if (this.checkedHere) return this.pass(checkVisaText(verdict, raw));
    return normalizeReviewText(raw) || null;
  }

  private visaData(r: ReviewerRow, verdict: VisaVerdict, reason: string | null, inscribed: boolean, source: string | null, receivedOn: string | null = null, givenAs: VisaStanding | null = null): Record<string, unknown> {
    return {
      reviewer: { accountId: r.reviewer_account_id, name: r.reviewer_name },
      verdict,
      ...(reason === null ? {} : { reason }),
      inscribed,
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
   * Date déclarée d'un visa reçu (D-301) : contrôlée **au poste d'origine seulement** (jour local de la personne qui la saisit) ;
   * valeur portée telle quelle au point et au rejeu. Un point dans un autre fuseau horaire jugerait sinon un autre « aujourd'hui » et
   * refuserait une opération acceptée à l'origine (relecture j4b, M4).
   */
  private receivedOn(raw: string | undefined, circuit: CircuitRow): string | null {
    if (raw === undefined) return null;
    if (!this.s.callInfo().replayed) {
      const error = receivedOnError(raw, this.today(), dayOfInstant(circuit.created_at));
      if (error) throw new PosError('VALIDATION', error, [{ path: 'receivedOn', message: error }]);
    }
    return raw;
  }

  /**
   * Rôle tenu au moment du visa (D-298), **avant toute écriture de l'opération**. Au poste d'origine, le service le calcule toujours par
   * la règle unique (`visaStandingOf`, rôles lus par `phases.overview`), au jour qui compte (date déclarée d'un visa reçu, sinon
   * aujourd'hui), et l'ajoute aux paramètres journalisés (`journalUnder` de la même méthode, clé `givenAs` de `JOURNAL_ADDABLE_KEYS`) :
   * le point et le rejeu reçu lisent la valeur portée par l'opération, jamais recalculée. Une valeur envoyée par l'appel est comparée à
   * celle calculée (différente : refus). Appel interne d'une autre opération (non journalisable sous lui-même) sans valeur envoyée :
   * aucune valeur gardée, pour que tous les postes écrivent la même chose (le rejeu de l'opération englobante n'en porterait pas).
   */
  private originStanding(method: 'docReview.giveVisa' | 'docReview.inscribeVisa' | 'docReview.changeVisa', input: VisaInput & { receivedOn?: string | undefined }): VisaStanding | null {
    const call = this.s.callInfo();
    if (call.replayed) return input.givenAs === undefined ? null : canonicalStanding(input.givenAs);
    const r = this.s.db.get<ReviewerRow>('SELECT * FROM doc_review_reviewers WHERE id = ?', input.reviewerId);
    // Relecteur inconnu : la transaction le refusera (NOT_FOUND) ; rien n'est calculé.
    if (!r) return null;
    const dated = method === 'docReview.inscribeVisa' || (method === 'docReview.changeVisa' && r.inscribed === 1);
    const day = dated && input.receivedOn !== undefined ? input.receivedOn : this.today();
    const expected = canonicalStanding(visaStandingOf({ accountId: r.reviewer_account_id, name: r.reviewer_name }, this.s.phases.overview(r.project_id).roles ?? [], day));
    if (input.givenAs !== undefined) {
      if (!sameStanding(input.givenAs, expected)) {
        throw new PosError('CONFLICT', 'Les rôles du projet ou les absences ont changé depuis l’affichage de l’encart : rouvrez la fiche du document et recommencez.', [{ path: 'givenAs', message: 'Les rôles du projet ont changé : rouvrez l’encart.' }]);
      }
      return expected;
    }
    // Aucune opération journalisée (rien ne sera rejoué ailleurs) : la valeur calculée est rangée telle quelle.
    if (call.operationId === null) return expected;
    // Appel de premier niveau de cette méthode : la valeur calculée est portée par l'opération (le rejeu la lira telle quelle).
    if (call.depth === 0 && call.method === method) {
      this.s.journalUnder(method, { ...input, givenAs: expected });
      return expected;
    }
    return null;
  }

  /** Écrit le visa **que la personne de l'appel vient de donner** : jamais appelé sans geste d'une personne. */
  private write(r: ReviewerRow, verdict: VisaVerdict, reason: string | null, inscribed: boolean, source: string | null, cause: string | null, receivedOn: string | null = null, givenAs: VisaStanding | null = null): void {
    this.s.db.run(
      'UPDATE doc_review_reviewers SET verdict = ?, reason = ?, change_cause = ?, source = ?, inscribed = ?, given_by_actor_id = ?, given_at = ?, received_on = ?, given_as = ? WHERE id = ?',
      verdict, reason, cause, source, inscribed ? 1 : 0, this.s.actor.id, this.s.now(), receivedOn, givenAs === null ? null : JSON.stringify(givenAs), r.id,
    );
  }

  /** Le relecteur nommé pose son visa. */
  giveVisa(input: VisaInput): DocReviewList {
    const givenAs = this.originStanding('docReview.giveVisa', input);
    return this.s.tx(() => {
      const { reviewer, circuit } = this.reviewer(input.reviewerId);
      const d = this.writable(circuit.document_id);
      this.pass(guardGive(circuitFacts(circuit), reviewerFacts(reviewer), this.s.actor.id));
      const reason = this.reasonOf(input.verdict, input.reason);
      // Visa donné dans Project OS : jamais de date déclarée ; rôle relevé au jour du visa (avant la transaction).
      this.write(reviewer, input.verdict, reason, false, null, null, null, givenAs);
      const summary = reviewEventSummary({ kind: 'visaGiven', version: Number(circuit.version), name: reviewer.reviewer_name, verdict: input.verdict, reason, source: null });
      this.record(d, 'visaGiven', circuit, summary, this.visaData(reviewer, input.verdict, reason, false, null, null, givenAs));
      return this.thread(d.item.id);
    });
  }

  /** La personne qui a ouvert le circuit inscrit le visa reçu d'un relecteur sans compte, avec sa source. */
  inscribeVisa(input: VisaInput & { source: string; receivedOn?: string | undefined }): DocReviewList {
    const givenAs = this.originStanding('docReview.inscribeVisa', input);
    return this.s.tx(() => {
      const { reviewer, circuit } = this.reviewer(input.reviewerId);
      const d = this.writable(circuit.document_id);
      this.pass(guardInscribe(circuitFacts(circuit), reviewerFacts(reviewer), this.s.actor.id));
      let source = normalizeReviewText(input.source);
      if (this.checkedHere) {
        // Un compte du même nom a pu être créé depuis l'ouverture : son visa ne s'inscrit pas par un autre (choix prudent).
        if (isActiveAccountName(reviewer.reviewer_name, this.accounts())) throw new PosError('VALIDATION', `${homonymMessage(reviewer.reviewer_name)} Retirez ce circuit et ouvrez-en un autre.`);
        source = this.pass(checkSource(input.source));
      }
      const reason = this.reasonOf(input.verdict, input.reason);
      const receivedOn = this.receivedOn(input.receivedOn, circuit);
      this.write(reviewer, input.verdict, reason, true, source, null, receivedOn, givenAs);
      const summary = reviewEventSummary({ kind: 'visaInscribed', version: Number(circuit.version), name: reviewer.reviewer_name, verdict: input.verdict, reason, source, receivedOn });
      this.record(d, 'visaInscribed', circuit, summary, this.visaData(reviewer, input.verdict, reason, true, source, receivedOn, givenAs));
      return this.thread(d.item.id);
    });
  }

  /** Change un visa en place, tant que le circuit est ouvert, avec la cause du changement (gardée dans l'historique). */
  changeVisa(input: VisaInput & { cause: string; source?: string | undefined; receivedOn?: string | undefined }): DocReviewList {
    const givenAs = this.originStanding('docReview.changeVisa', input);
    return this.s.tx(() => {
      const { reviewer, circuit } = this.reviewer(input.reviewerId);
      const d = this.writable(circuit.document_id);
      this.pass(guardChange(circuitFacts(circuit), reviewerFacts(reviewer), this.s.actor.id));
      const inscribed = reviewer.inscribed === 1;
      let cause = normalizeReviewText(input.cause);
      let source = inscribed ? (input.source === undefined ? reviewer.source : normalizeReviewText(input.source) || reviewer.source) : null;
      if (this.checkedHere) {
        cause = this.pass(checkCause(input.cause));
        if (!inscribed && input.source !== undefined) throw new PosError('VALIDATION', 'Une source ne se dit que pour un visa reçu, inscrit pour un relecteur sans compte.', [{ path: 'source', message: 'Sans objet.' }]);
        if (inscribed && input.source !== undefined) source = this.pass(checkSource(input.source));
        if (!inscribed && input.receivedOn !== undefined) throw new PosError('VALIDATION', 'Une date de visa reçu ne se dit que pour un visa reçu, inscrit pour un relecteur sans compte.', [{ path: 'receivedOn', message: 'Sans objet.' }]);
      }
      const reason = this.reasonOf(input.verdict, input.reason);
      // j4b : nouvelle date (déclarée si elle est dite, sinon celle du changement) et nouveau relevé ; les anciens restent à l'historique.
      const receivedOn = inscribed ? this.receivedOn(input.receivedOn, circuit) : null;
      if (this.checkedHere && input.verdict === reviewer.verdict && reason === reviewer.reason && source === reviewer.source && receivedOn === reviewer.received_on) {
        throw new PosError('VALIDATION', 'Rien n’est changé : le visa et son motif sont ceux déjà en place.');
      }
      this.write(reviewer, input.verdict, reason, inscribed, source, cause, receivedOn, givenAs);
      const summary = reviewEventSummary({ kind: 'visaChanged', version: Number(circuit.version), name: reviewer.reviewer_name, inscribed, before: reviewer.verdict, verdict: input.verdict, reason, cause, source, receivedOn });
      const beforeAs = standingOf(reviewer.given_as);
      this.record(d, 'visaChanged', circuit, summary, {
        ...this.visaData(reviewer, input.verdict, reason, inscribed, source, receivedOn, givenAs),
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
