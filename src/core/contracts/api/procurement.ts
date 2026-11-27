/**
 * CONTRAT DE MODULE « procurement » — responsable : chantier BAO-10 — Marchés et contrats, achats détaillés (UC-18).
 * Les méthodes de ce module sont préfixées par `procurement.`. Seul le responsable du module modifie ce fichier.
 *
 * Principes :
 * - un marché (ou contrat), un avenant, une pièce d'achat (devis, commande, facture) et un fournisseur SONT des objets
 *   (`Item`) de types de la méthode, désignés par le bloc `modules.procurement` ; aucune table propre au module : tout
 *   est calculé à la lecture (historique, équipe, vues, exports, corbeille et rappels viennent du noyau) ;
 * - sans bloc, le module se déclare non configuré pour la méthode ; un bloc invalide est signalé avec ses problèmes,
 *   jamais une exception (poste ancien qui publie un bloc d'une version future) ;
 * - chaque nombre a son explication : champs lus, nombre d'objets retenus, valeurs vides comptées pour 0, objets annulés
 *   exclus. Une explication ne contient que des nombres et des libellés de champs ou de types, JAMAIS le titre ni la
 *   référence d'un objet (le filtre des droits retire les lignes des objets illisibles, il ne réécrit pas les textes) ;
 * - un message d'alerte ne nomme que l'objet de son `itemId` (jamais un fournisseur, un avenant ou une pièce d'un
 *   autre objet) ;
 * - aucune règle de marchés publics d'une organisation : seuils et ratio sont SAISIS par la méthode (vides par
 *   défaut) ; une alerte de seuil dit « à vérifier par une personne » ; le logiciel ne prend aucune décision juridique ;
 * - montants HT ou TTC : rien n'est converti ; on additionne les champs que la méthode désigne.
 */
import { z } from 'zod';
import type { Issue } from '../errors';
import type { StateCategory } from '../method';
import { idSchema, jsonDocumentSchema, METHOD_DEFINITION_MAX_BYTES, type ModuleApi } from './common';

/* ------------------------------------------------------------------ Configuration (bloc `modules.procurement`) */

/** Type de marché ou contrat. */
export interface ProcurementContractTypeConfig {
  typeKey: string;
  /** Champ `text` du numéro du marché (facultatif). */
  numberField?: string | undefined;
  /** Champ `reference` vers un type de fournisseur du bloc, ou champ `text` (facultatif). */
  supplierField?: string | undefined;
  /** Champ `number` du montant initial. */
  initialAmountField: string;
  /** Champ `number` du plafond ou montant maximum (facultatif ; absent : le montant actuel sert de plafond). */
  ceilingField?: string | undefined;
  /** Champs `date` de début et de fin ; par défaut les rôles `start` et `due` du type. */
  startField?: string | undefined;
  endField?: string | undefined;
  /** Champ `number` du préavis, en jours du calendrier avant la fin (facultatif). */
  noticeDaysField?: string | undefined;
  /** Champ `enum` de la procédure ; options saisies par la méthode (facultatif). */
  procedureField?: string | undefined;
}

/** Type d'avenant. */
export interface ProcurementAmendmentTypeConfig {
  typeKey: string;
  /** Champ `reference` vers un type de marché du bloc. */
  contractField: string;
  /** Champ `number` du montant de l'avenant (positif, ou négatif pour une moins-value). */
  amountField: string;
  /** Champ `date` (facultatif). */
  dateField?: string | undefined;
}

export const PIECE_KINDS = ['quote', 'order', 'invoice'] as const;
/** Nature d'une pièce d'achat : devis, commande, facture. Un type de pièce a une seule nature (forme la plus simple). */
export type PieceKind = (typeof PIECE_KINDS)[number];

/** Type de pièce d'achat. */
export interface ProcurementPieceTypeConfig {
  typeKey: string;
  kind: PieceKind;
  /** Champ `number` du montant. */
  amountField: string;
  /** Champ `reference` vers un type de marché du bloc (facultatif : achat hors marché). */
  contractField?: string | undefined;
  /** Champ `reference` vers un type de ligne budgétaire du bloc `modules.finance` (facultatif ; commande et facture). */
  budgetLineField?: string | undefined;
  /** Champ `reference` vers un type de fournisseur du bloc, ou champ `text` (facultatif). */
  supplierField?: string | undefined;
  /** Champ `date` (facultatif). */
  dateField?: string | undefined;
  /**
   * Facture seulement : champ `date` de la date de paiement (facultatif ; D-270, réponses 3 et 6 ; demande BAO-8-D15). Vide,
   * illisible ou non désigné : la facture n'est pas dite payée (« facturé » ne vaut jamais « payé », D-271 réponse 10).
   */
  paymentDateField?: string | undefined;
  /** Commande seulement : champ `reference` vers un type de devis du bloc (le devis suivi par cette commande). */
  quoteField?: string | undefined;
  /** Facture seulement : champ `reference` vers un type de commande du bloc (la commande facturée). */
  orderField?: string | undefined;
}

/** Type de fournisseur : le titre de l'objet est le nom. */
export interface ProcurementSupplierTypeConfig {
  typeKey: string;
}

/** Seuil SAISI par la méthode : un montant supérieur ou égal donne une alerte « à vérifier par une personne ». */
export interface ProcurementThreshold {
  label: string;
  amount: number;
}

export interface ProcurementConfig {
  contracts: ProcurementContractTypeConfig[];
  amendments?: ProcurementAmendmentTypeConfig[] | undefined;
  pieces?: ProcurementPieceTypeConfig[] | undefined;
  suppliers?: ProcurementSupplierTypeConfig[] | undefined;
  /** Symbole ou code monétaire ; défaut : celui du budget (`modules.finance`), sinon « € ». */
  currency?: string | undefined;
  /** Seuil d'alerte préventive du plafond, part entre 0 et 1 ; absent : alerte au dépassement seulement. */
  warningRatio?: number | undefined;
  /** Horizon, en jours du calendrier, d'une date limite de préavis « proche » ; absent : alerte quand elle est passée seulement. */
  noticeHorizonDays?: number | undefined;
  /** Seuils saisis par la méthode ; vide ou absent : aucune alerte de seuil (R-06). */
  thresholds?: ProcurementThreshold[] | undefined;
  /** Part des avenants (somme / montant initial) au-delà de laquelle une alerte est donnée ; absent : aucune. */
  amendmentRatio?: number | undefined;
}

export interface ProcurementConfigState {
  config: ProcurementConfig | null;
  source: 'none' | 'method';
  issues: Issue[];
}

/* ------------------------------------------------------------------ Calcul */

export interface ProcurementExplanation {
  key: string;
  label: string;
  value: number | null;
  /** Nombres et libellés de champs ou de types seulement : jamais un titre ni une référence d'objet. */
  text: string;
}

/** Fournisseur désigné : objet (champ `reference`, `itemId` non nul) ou texte saisi (`itemId` nul). */
export interface ProcurementSupplierRef {
  itemId: string | null;
  label: string;
}

export interface ProcurementContractRow {
  id: string;
  ref: string;
  title: string;
  typeKey: string;
  typeLabel: string;
  state: string | null;
  stateLabel: string | null;
  category: StateCategory | null;
  /** Marché annulé (catégorie `cancelled`) : montré, sans alerte. */
  excluded: boolean;
  /** Ni terminé ni annulé. */
  open: boolean;
  number: string | null;
  supplier: ProcurementSupplierRef | null;
  procedure: { key: string; label: string } | null;
  start: string | null;
  end: string | null;
  noticeDays: number | null;
  /** Fin − préavis (jours du calendrier) ; null sans fin ou sans préavis. */
  noticeDeadline: string | null;
  /** Jours du calendrier d'aujourd'hui à la date limite de préavis (négatif : passée). */
  noticeDaysLeft: number | null;
  initial: number | null;
  /** Somme des avenants non annulés liés. */
  amendmentsTotal: number;
  amendmentsCount: number;
  /** Montant initial + avenants ; null sans montant initial ni avenant. */
  current: number | null;
  /** Part des avenants en % du montant initial ; null si le montant initial est vide ou nul. */
  amendmentShare: number | null;
  ceiling: number | null;
  /** Plafond retenu pour le reste et les alertes : le plafond s'il est saisi, sinon le montant actuel. */
  cap: number | null;
  capSource: 'ceiling' | 'current' | null;
  ordered: number;
  invoiced: number;
  /** Consommé = le plus grand du commandé et du facturé. */
  consumed: number;
  /** Plafond retenu − consommé ; null sans plafond retenu. */
  remaining: number | null;
  /** Devis non annulés liés sans commande qui les suit ; null si aucun type de commande ne désigne de devis. */
  quotesPending: number | null;
  amendmentIds: string[];
  pieceIds: string[];
  explanations: ProcurementExplanation[];
}

export interface ProcurementPieceRow {
  id: string;
  ref: string;
  title: string;
  typeKey: string;
  typeLabel: string;
  kind: PieceKind;
  state: string | null;
  stateLabel: string | null;
  excluded: boolean;
  amount: number | null;
  date: string | null;
  /** Facture : date de paiement (`paymentDateField`, AAAA-MM-JJ) ; `null` si vide, illisible, non désignée, ou pour une autre nature. */
  paidDate?: string | null;
  /** Marché lié (retenu) ; null si aucun, supprimé ou d'un type hors du bloc. */
  contractId: string | null;
  /** Ligne budgétaire liée (retenue) ; null sinon. */
  budgetLineId: string | null;
  supplier: ProcurementSupplierRef | null;
  /** Devis (pour une commande) ou commande (pour une facture) liés ; null sinon. */
  previousId: string | null;
  /** Facture dont le type désigne une commande, sans commande liée. */
  withoutOrder: boolean;
  /** Devis suivi d'une commande ; null pour une autre nature ou si aucun type de commande ne désigne de devis. */
  followed: boolean | null;
}

export interface ProcurementAmendmentRow {
  id: string;
  ref: string;
  title: string;
  typeKey: string;
  typeLabel: string;
  state: string | null;
  stateLabel: string | null;
  excluded: boolean;
  amount: number | null;
  date: string | null;
  contractId: string | null;
}

export interface ProcurementAlert {
  level: 'danger' | 'warning';
  kind: 'ceiling' | 'invoiced_over_ordered' | 'notice' | 'threshold' | 'amendments' | 'negative' | 'without_order';
  /** Objet concerné ; le message ne nomme que lui. */
  itemId: string;
  message: string;
}

export interface ProcurementSummary {
  configured: boolean;
  issues: Issue[];
  currency: string;
  /** Date du calcul (AAAA-MM-JJ), donnée par l'appelant. */
  today: string;
  contracts: ProcurementContractRow[];
  amendments: ProcurementAmendmentRow[];
  pieces: ProcurementPieceRow[];
  /** Fournisseurs (objets des types du bloc), non supprimés. */
  suppliers: { id: string; ref: string; title: string; typeKey: string }[];
  alerts: ProcurementAlert[];
  explanations: ProcurementExplanation[];
  /** Types désignés, pour la création depuis l'écran. */
  types: {
    contracts: { typeKey: string; label: string }[];
    amendments: { typeKey: string; label: string; contractField: string }[];
    pieces: { typeKey: string; label: string; kind: PieceKind; contractField: string | null }[];
    suppliers: { typeKey: string; label: string }[];
  };
  /** Le bloc relie au moins un type de pièce à une ligne budgétaire. */
  budgetLinked: boolean;
}

/* ------------------------------------------------------------------ Raccord au budget (fonction pure, étape 1) */

export interface ProcurementFeedSource {
  itemId: string;
  ref: string;
  kind: Exclude<PieceKind, 'quote'>;
  amount: number;
  /** Date de la pièce (`dateField`, AAAA-MM-JJ) ; `null` sans date lisible. Pour une commande, elle donne l'année de son commandé. */
  date?: string | null;
  /** Facture : date de paiement ; `null` : pas encore payée, ou type sans `paymentDateField`. Toujours `null` pour une commande. */
  paidDate?: string | null;
}

export interface ProcurementFeedLine {
  /** Identifiant de la ligne budgétaire (objet d'un type de `modules.finance`). */
  lineId: string;
  /** Somme des commandes non annulées liées. */
  committed: number;
  /** Somme des factures non annulées liées. */
  actual: number;
  /** Somme des factures non annulées liées qui ont une date de paiement (« dont payé ») ; 0 si aucune. */
  paid?: number;
  /**
   * Factures non annulées liées d'un type qui ne désigne pas `paymentDateField` : on ne sait pas si elles sont payées. Égal au nombre
   * de factures liées : « dont payé : non connu » ; entre 0 et ce nombre : « dont payé : N € ; k factures d'un type sans date de paiement ».
   */
  paidUnknownCount?: number;
  sources: ProcurementFeedSource[];
  /** Nombres et libellés de champs seulement. */
  explanation: string;
}

/**
 * Sortie de `procurementBudgetFeed` : engagé (commandes) et réalisé (factures) par ligne budgétaire liée, et pièces
 * liées à aucune ligne retenue. Convertible sans perte vers le paramètre facultatif `extra` de `computeBudget`
 * (Demande 1 à BAO-8) par `toBudgetExtra`. Calcul à la lecture ; aucune valeur saisie n'est remplacée.
 */
export interface ProcurementBudgetFeed {
  configured: boolean;
  lines: ProcurementFeedLine[];
  unattached: ProcurementFeedSource[];
}

/** Forme du paramètre `extra` de `computeBudget` : celle du contrat du budget, reprise telle quelle (une seule forme, CH-12 ; D-274). */
export type { BudgetExtra } from './finance';

/* ------------------------------------------------------------------ Méthodes */

export const procurementParams = {
  /** Configuration effective du module pour la méthode du projet. */
  'procurement.config': z.strictObject({ projectId: idSchema }),
  /**
   * Valide un bloc `modules.procurement` ; avec une définition de méthode, vérifie aussi les types et champs désignés.
   * Documents JSON bornés à la frontière (SEC-D-7) ; la forme est jugée par la validation du module.
   */
  'procurement.validateConfig': z.strictObject({ block: jsonDocumentSchema(METHOD_DEFINITION_MAX_BYTES), definition: jsonDocumentSchema(METHOD_DEFINITION_MAX_BYTES).optional() }),
  /** Marchés, avenants, pièces, alertes et explications du projet (lecture seule). */
  'procurement.summary': z.strictObject({ projectId: idSchema }),
} as const;

export interface ProcurementResults {
  'procurement.config': ProcurementConfigState;
  'procurement.validateConfig': { issues: Issue[] };
  'procurement.summary': ProcurementSummary;
}

export type ProcurementApi = ModuleApi<typeof procurementParams, ProcurementResults>;
