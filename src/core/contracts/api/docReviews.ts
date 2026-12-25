/**
 * Contrat du module « docreviews » (BAO-21, étape 3 ; UC-27, UC-36, UC-37, UC-42) : circuit de visa sur une version numérotée d'un document,
 * un seul ouvert à la fois. Un visa reçu est inscrit par la personne qui a ouvert le circuit, avec sa source (D-259) ; dans un projet partagé,
 * un relecteur membre de l'équipe donne le sien lui-même (D-535).
 * Le circuit informe : aucun geste ne change le document. Chaque écriture rend la liste à jour.
 */
import { z } from 'zod';
import { REVIEWERS_MAX, REVIEWER_NAME_MAX, STANDING_ENTRIES_MAX, VISA_VERDICTS, type CircuitState, type VisaStanding, type VisaVerdict } from '../../doc-reviews';
import type { Timestamp } from '../entities';
import { idSchema, type ModuleApi } from './common';

export interface DocReviewReviewer {
  id: string;
  position: number;
  /** Colonne gardée telle quelle : `null` pour tout relecteur nommé dans cette version. */
  accountId: string | null;
  name: string;
  /** Autres noms de la même personne, renommée depuis (D-549) : ses rôles les portent peut-être. Absent : aucun. */
  otherNames?: string[];
  verdict: VisaVerdict | null;
  reason: string | null;
  /** Vrai : visa reçu, inscrit avec sa source ; faux avec un visa : donné par le relecteur lui-même (D-535), ou ligne ancienne. */
  inscribed: boolean;
  source: string | null;
  /** Nom de la personne qui a inscrit le visa en place ; `null` sans visa, ou nom inconnu de ce poste. */
  givenByName: string | null;
  /** Date du visa en place (celle du dernier changement s'il a été changé). */
  givenAt: Timestamp | null;
  /** Cause du dernier changement ; `null` : visa jamais changé. Les causes d'avant sont dans l'historique. */
  changeCause: string | null;
  /**
   * Mandat D-288, j4b (D-298) : ce que tenait le relecteur au moment du visa en place (rôles du projet, délégation avec titulaire et
   * période), relevé au poste d'origine et gardé avec le visa. Absent : visa d'avant ce relevé (ou sans relevé) — l'encart dit alors
   * le rôle d'aujourd'hui, comme tel.
   */
  givenAs?: VisaStanding;
  /** Mandat D-288, j4b (D-301) : date déclarée d'un visa reçu (AAAA-MM-JJ), à côté de la date d'inscription (`givenAt`). Absent sinon. */
  receivedOn?: string;
  /** Gestes possibles d'après les gardes du noyau. */
  canInscribe: boolean;
  /** D-610 : relecteur dont le visa est attendu avant celui-ci (circuit « l'un après l'autre ») . Absent : aucun. */
  waitsFor?: string;
  canChange: boolean;
  /** D-535 : projet partagé, relecteur qui est la personne de cet ordinateur. Absent sinon. */
  mine?: true;
  /** D-535 : elle peut donner son visa maintenant. Absent sinon. */
  canGive?: true;
}

export interface DocReviewCircuit {
  id: string;
  documentId: string;
  /** Version numérotée visée. Une version plus récente n'est pas visée. */
  version: number;
  versionId: string;
  /** Date souhaitée (AAAA-MM-JJ), facultative. */
  dueOn: string | null;
  /** D-610 : relecteurs consultés l'un après l'autre, dans leur ordre. Absent : tous à la fois. */
  inTurn?: true;
  state: CircuitState;
  openedByName: string | null;
  openedAt: Timestamp;
  endedByName: string | null;
  endedAt: Timestamp | null;
  rev: number;
  reviewers: DocReviewReviewer[];
}

export interface DocReviewList {
  documentId: string;
  /** Tous les circuits du document, du plus récent au plus ancien. */
  circuits: DocReviewCircuit[];
  /** D-535 : projet partagé, noms des membres qui peuvent y donner leur visa. Absent sinon. */
  members?: string[];
  /** Pourquoi aucun geste de visa n'est offert : projet qui n'est plus actif, document supprimé, droit qui manque. Absent : ils le sont. */
  readOnly?: string;
}

/** D-594 : visas encore attendus d'un document, circuit ouvert. */
export interface DocReviewPending {
  documentId: string;
  circuitId: string;
  version: number;
  given: number;
  total: number;
  /** Parmi les visas donnés : « Favorable avec réserves », « Défavorable ». */
  reserves: number;
  unfavorable: number;
  /** Relecteurs dont le visa est attendu maintenant, dans l'ordre du circuit ; l'un après l'autre (D-610) : le premier seul. */
  waiting: string[];
  dueOn: string | null;
}

const verdict = z.enum(VISA_VERDICTS);
/** Bornes de transport (larges) : la règle d'usage (2 000 et 200 signes, texte nettoyé) est dans `core/doc-reviews`. */
const longText = z.string().max(10_000);
const dueOn = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date attendue au format AAAA-MM-JJ.');
const reviewer = z.strictObject({ accountId: z.null(), name: z.string().min(1).max(REVIEWER_NAME_MAX * 4) });
/** Bornes de transport d'un libellé, d'une clé ou d'un nom du relevé (j4b). */
const word = z.string().min(1).max(REVIEWER_NAME_MAX * 4);
/** Rôle au moment du visa (D-298) : le service le calcule. Donné par l'appel, il est comparé à la valeur calculée (différent : refus). */
const givenAs = z.strictObject({
  roles: z.array(z.strictObject({ key: word, label: word })).max(STANDING_ENTRIES_MAX),
  delegations: z
    .array(z.strictObject({ roleKey: word, label: word, holder: word, from: dueOn, to: dueOn, asKey: word, asLabel: word }))
    .max(STANDING_ENTRIES_MAX),
});

export const docReviewParams = {
  'docReview.list': z.strictObject({ documentId: idSchema }),
  /** `versionId` décide de la version visée ; `version` est le numéro lu à l'écran, qui a pu changer depuis (D-538). */
  'docReview.open': z.strictObject({
    documentId: idSchema,
    versionId: idSchema,
    version: z.number().int().positive(),
    reviewers: z.array(reviewer).max(REVIEWERS_MAX * 5),
    dueOn: dueOn.optional(),
    inTurn: z.boolean().optional(),
  }),
  // j4b : `receivedOn` (date déclarée, visa reçu seulement) et `givenAs` (relevé) : ajouts facultatifs.
  'docReview.changeVisa': z.strictObject({ reviewerId: idSchema, verdict, reason: longText.optional(), cause: longText, source: longText.optional(), receivedOn: dueOn.optional(), givenAs: givenAs.optional() }),
  'docReview.inscribeVisa': z.strictObject({ reviewerId: idSchema, verdict, reason: longText.optional(), source: longText, receivedOn: dueOn.optional(), givenAs: givenAs.optional() }),
  /** D-535 — projet partagé : la personne de cet ordinateur donne son propre visa. Sans source ni date déclarée. */
  'docReview.giveVisa': z.strictObject({ reviewerId: idSchema, verdict, reason: longText.optional() }),
  'docReview.close': z.strictObject({ circuitId: idSchema }),
  'docReview.withdraw': z.strictObject({ circuitId: idSchema }),
  /**
   * D-594 — fait viser une autre version par les mêmes relecteurs : clôt le circuit donné s'il est encore ouvert, puis en ouvre un sur
   * cette version, en une seule écriture. Les visas donnés restent sur l'ancienne version ; aucun n'est repris.
   */
  'docReview.renew': z.strictObject({ circuitId: idSchema, versionId: idSchema, version: z.number().int().positive(), dueOn: dueOn.optional() }),
  /** D-594 — visas attendus de tout le projet (documents supprimés exclus). Lecture seule. */
  'docReview.pending': z.strictObject({ projectId: idSchema }),
};

export interface DocReviewResults {
  'docReview.list': DocReviewList;
  'docReview.open': DocReviewList;
  'docReview.changeVisa': DocReviewList;
  'docReview.inscribeVisa': DocReviewList;
  'docReview.giveVisa': DocReviewList;
  'docReview.close': DocReviewList;
  'docReview.withdraw': DocReviewList;
  'docReview.renew': DocReviewList;
  'docReview.pending': DocReviewPending[];
}

export type DocReviewsApi = ModuleApi<typeof docReviewParams, DocReviewResults>;
