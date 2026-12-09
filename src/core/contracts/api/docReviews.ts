/**
 * CONTRAT DE MODULE « docreviews » — responsable : chantier BAO-21, étape 3 (circuit de visa d'un document ; UC-27, UC-36, UC-37,
 * UC-42). Les méthodes de ce module sont préfixées par `docReview.`. Seul le responsable du module modifie ce fichier.
 *
 * Une personne ouvre un circuit sur **une version numérotée** d'un document et nomme les relecteurs. Chaque relecteur pose
 * **lui-même** son visa. **Le logiciel ne pose jamais un visa et ne change jamais le statut du document** : le circuit informe, il
 * ne bloque rien ; le passage à « validé » reste un geste humain par le workflow du type (UC-27, R-07).
 *
 * - deux tables propres répliquées, de portée projet (`doc_review_circuits`, `doc_review_reviewers`) ; `Item`, `items.*` et
 *   `documents.*` ne changent pas : un visa ne change ni la révision ni l'état du document ;
 * - chaque geste est une transaction et une ligne d'historique de genre `document_review`, rattachée à **l'élément document**
 *   (`entityId`), dont les données ne citent aucun autre élément ;
 * - `docReview.open` : `versionId` et `version` sont ceux d'une version existante du document (lus par `documents.get`, contrôlés à
 *   l'origine et au point) ; un seul circuit ouvert par document ; les relecteurs sont nommés à l'ouverture (pour en changer : retirer
 *   le circuit et en ouvrir un autre). Un relecteur est un compte actif (`accountId` et son nom) ou une personne sans compte
 *   (`accountId: null`) ; un relecteur « sans compte » qui porte le nom d'un compte actif est refusé ;
 * - `docReview.giveVisa` : seul le compte nommé (`reviewer.accountId`), gardé **à l'origine, au point et au rejeu** ; motif
 *   obligatoire pour « Favorable avec réserves » et « Défavorable » ;
 * - `docReview.inscribeVisa` (visa reçu, D-259) : seulement pour un relecteur sans compte, seulement par la personne qui a ouvert le
 *   circuit, avec la source ; jamais présenté comme posé par le relecteur ;
 * - `docReview.changeVisa` (D-274) : tant que le circuit est ouvert, par le relecteur lui-même (ou, pour un visa reçu, par l'ouvreur
 *   qui l'avait inscrit), avec la **cause du changement** ; l'historique garde l'ancien visa, le nouveau et la cause ;
 * - `docReview.close` et `docReview.withdraw` : finissent un circuit ouvert ; ses visas ne changent plus.
 * - mandat D-288, j4b (ajouts seuls) : `givenAs` (rôle au moment du visa, D-298 ; envoyé par l'écran, contrôlé au poste d'origine,
 *   porté par l'opération) sur `giveVisa`, `inscribeVisa` et `changeVisa` ; `receivedOn` (date déclarée d'un visa reçu, D-301 : jamais
 *   dans le futur ni avant l'ouverture du circuit) sur `inscribeVisa` et `changeVisa` d'un visa reçu ; `DocReviewReviewer.givenAs?` et
 *   `.receivedOn?`, présents seulement s'ils ont une valeur (la réponse d'un visa d'avant ne change pas).
 * Chaque écriture rend la liste à jour des circuits du document.
 */
import { z } from 'zod';
import { REVIEWERS_MAX, REVIEWER_NAME_MAX, STANDING_ENTRIES_MAX, VISA_VERDICTS, type CircuitState, type VisaStanding, type VisaVerdict } from '../../doc-reviews';
import type { Timestamp } from '../entities';
import { idSchema, type ModuleApi } from './common';

export interface DocReviewReviewer {
  id: string;
  position: number;
  /** Compte du relecteur ; `null` : personne sans compte (son visa ne peut qu'être inscrit par l'ouvreur, avec sa source). */
  accountId: string | null;
  /** Libellé du relecteur. La garde d'un visa ne lit jamais ce nom. */
  name: string;
  verdict: VisaVerdict | null;
  reason: string | null;
  /** Vrai : visa reçu, inscrit par un autre que le relecteur. */
  inscribed: boolean;
  source: string | null;
  /** Nom de la personne qui a posé ou inscrit le visa en place ; `null` sans visa, ou nom inconnu de ce poste. */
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
  /** Gestes permis à la personne de l'appel, d'après les gardes (les droits d'écriture sont contrôlés à l'appel). */
  canGive: boolean;
  canInscribe: boolean;
  canChange: boolean;
}

export interface DocReviewCircuit {
  id: string;
  documentId: string;
  /** Version numérotée visée. Une version plus récente n'est pas visée. */
  version: number;
  versionId: string;
  /** Date souhaitée (AAAA-MM-JJ), facultative. */
  dueOn: string | null;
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
  /** Faux : poste seul (aucun compte : tout visa est un visa reçu, inscrit sous le profil du poste). */
  team: boolean;
  /** Tous les circuits du document, du plus récent au plus ancien. */
  circuits: DocReviewCircuit[];
}

const verdict = z.enum(VISA_VERDICTS);
/** Bornes de transport (larges) : la règle d'usage (2 000 et 200 signes, texte nettoyé) est dans `core/doc-reviews`. */
const longText = z.string().max(10_000);
const dueOn = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date attendue au format AAAA-MM-JJ.');
const reviewer = z.strictObject({ accountId: idSchema.nullable(), name: z.string().min(1).max(REVIEWER_NAME_MAX * 4) });
/** Bornes de transport d'un libellé, d'une clé ou d'un nom du relevé (j4b). */
const word = z.string().min(1).max(REVIEWER_NAME_MAX * 4);
/**
 * Relevé du rôle au moment du visa (mandat D-288, j4b ; D-298), envoyé par l'écran tel qu'il le voit : le service le recalcule au
 * poste d'origine par la règle unique et refuse un relevé différent ; il voyage tel quel avec l'opération (jamais recalculé au rejeu).
 * Absent : aucun relevé n'est gardé (le visa se lit alors avec le rôle d'aujourd'hui, dit comme tel).
 */
const givenAs = z.strictObject({
  roles: z.array(z.strictObject({ key: word, label: word })).max(STANDING_ENTRIES_MAX),
  delegations: z
    .array(z.strictObject({ roleKey: word, label: word, holder: word, from: dueOn, to: dueOn, asKey: word, asLabel: word }))
    .max(STANDING_ENTRIES_MAX),
});

export const docReviewParams = {
  'docReview.list': z.strictObject({ documentId: idSchema }),
  'docReview.open': z.strictObject({
    documentId: idSchema,
    versionId: idSchema,
    version: z.number().int().positive(),
    reviewers: z.array(reviewer).max(REVIEWERS_MAX * 5),
    dueOn: dueOn.optional(),
  }),
  'docReview.giveVisa': z.strictObject({ reviewerId: idSchema, verdict, reason: longText.optional(), givenAs: givenAs.optional() }),
  // j4b : `receivedOn` (date déclarée, visa reçu seulement) et `givenAs` (relevé) : ajouts facultatifs.
  'docReview.changeVisa': z.strictObject({ reviewerId: idSchema, verdict, reason: longText.optional(), cause: longText, source: longText.optional(), receivedOn: dueOn.optional(), givenAs: givenAs.optional() }),
  'docReview.inscribeVisa': z.strictObject({ reviewerId: idSchema, verdict, reason: longText.optional(), source: longText, receivedOn: dueOn.optional(), givenAs: givenAs.optional() }),
  'docReview.close': z.strictObject({ circuitId: idSchema }),
  'docReview.withdraw': z.strictObject({ circuitId: idSchema }),
};

export interface DocReviewResults {
  'docReview.list': DocReviewList;
  'docReview.open': DocReviewList;
  'docReview.giveVisa': DocReviewList;
  'docReview.changeVisa': DocReviewList;
  'docReview.inscribeVisa': DocReviewList;
  'docReview.close': DocReviewList;
  'docReview.withdraw': DocReviewList;
}

export type DocReviewsApi = ModuleApi<typeof docReviewParams, DocReviewResults>;
