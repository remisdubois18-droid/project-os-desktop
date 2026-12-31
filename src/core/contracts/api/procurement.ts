/**
 * CONTRAT DE MODULE « procurement » — responsable : chantier BAO-10 — Marchés et contrats, achats détaillés (UC-18).
 * D-773 à D-778 : accord avant commande, bon à payer, échéance, retenue de garantie, lignes de commande, réceptions, matériel remis.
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
import type { Item } from '../entities';
import type { Issue } from '../errors';
import type { StateCategory } from '../method';
import type { VatRoundings } from './finance';
import { idSchema, jsonDocumentSchema, METHOD_DEFINITION_MAX_BYTES, revSchema, type ModuleApi } from './common';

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
  /** Devis seulement (D-798) : champ `text` ou `longtext` qui garde pourquoi l'offre est retenue ou écartée. */
  choiceReasonField?: string | undefined;
  /**
   * Commande seulement (D-773) : statuts où la commande n'est pas encore passée (en préparation, accord demandé, accordée). Elle est
   * alors montrée « en attente », sans compter ni dans le commandé ni dans le budget. Absent : toute commande non annulée compte.
   */
  pendingStates?: string[] | undefined;
  /** Facture seulement (D-774) : statuts où le paiement est autorisé (« bon à payer », payée). */
  approvedStates?: string[] | undefined;
  /** Facture seulement (D-774) : champ `date` de l'échéance de paiement. */
  dueField?: string | undefined;
  /** Facture seulement (D-775) : champs `number` retirés du montant : acomptes déjà facturés à part, pénalités. */
  depositField?: string | undefined;
  penaltyField?: string | undefined;
  /** Facture seulement (D-775) : retenue de garantie (`number`), date où elle peut être rendue et date où elle l'a été (`date`). */
  retentionField?: string | undefined;
  retentionDueField?: string | undefined;
  retentionReleasedField?: string | undefined;
}

/** Ligne de commande (D-776) : le titre de l'élément est l'article. */
export interface ProcurementOrderLineTypeConfig {
  typeKey: string;
  /** Champ `reference` vers un type de commande du bloc. */
  orderField: string;
  quantityField: string;
  unitPriceField?: string | undefined;
  /** Champ `date` : livraison attendue. */
  expectedField?: string | undefined;
}

/** Réception (D-776) : une livraison, avec son bon ; ses quantités sont dans ses lignes. */
export interface ProcurementReceiptTypeConfig {
  typeKey: string;
  orderField: string;
  dateField: string;
  /** Champ `text` du numéro de bon de livraison, et champ `file` du bon joint. */
  noteField?: string | undefined;
  fileField?: string | undefined;
  /** Champ `person` : qui a reçu. */
  personField?: string | undefined;
}

/** Ligne de réception (D-776) : ce qui est arrivé et ce qui a été refusé, pour une ligne de commande. */
export interface ProcurementReceiptLineTypeConfig {
  typeKey: string;
  receiptField: string;
  orderLineField: string;
  deliveredField: string;
  refusedField?: string | undefined;
  reasonField?: string | undefined;
}

/** Matériel remis (D-777). Statut ouvert : en stock ; terminé : remis ; annulé : retiré. */
export interface ProcurementEquipmentTypeConfig {
  typeKey: string;
  serialField?: string | undefined;
  orderLineField?: string | undefined;
  quantityField?: string | undefined;
  /** Champ `person` ou `text` : à qui il est remis ; champ `text`, `reference` ou `enum` : où. */
  holderField?: string | undefined;
  placeField?: string | undefined;
  handoverField?: string | undefined;
  warrantyField?: string | undefined;
  /** Champ `text` ou `reference` : l'ancien matériel à reprendre, et champ `date` de sa reprise. */
  oldField?: string | undefined;
  oldReturnedField?: string | undefined;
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
  orderLines?: ProcurementOrderLineTypeConfig[] | undefined;
  receipts?: ProcurementReceiptTypeConfig[] | undefined;
  receiptLines?: ProcurementReceiptLineTypeConfig[] | undefined;
  equipment?: ProcurementEquipmentTypeConfig[] | undefined;
  /** Horizon, en jours du calendrier, d'une échéance de paiement « proche » ; absent : alerte quand elle est passée seulement. */
  paymentHorizonDays?: number | undefined;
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
  /** Somme des avenants signés liés : ni annulés, ni encore au statut « à faire » (D-866). */
  amendmentsTotal: number;
  amendmentsCount: number;
  /** Avenants liés pas encore signés : hors du montant actuel (D-866). */
  amendmentsPending: number;
  amendmentsPendingCount: number;
  /** Montant initial + avenants ; null sans montant initial ni avenant. */
  current: number | null;
  /** Part des avenants en % du montant initial ; null si le montant initial est vide ou nul. */
  amendmentShare: number | null;
  ceiling: number | null;
  /** Plafond retenu pour le reste et les alertes : le plafond s'il est saisi, sinon le montant actuel. */
  cap: number | null;
  capSource: 'ceiling' | 'current' | null;
  ordered: number;
  /** Commandes pas encore passées (`pendingStates`) : hors du commandé (D-773). */
  pending: number;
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

/** Paiement partiel d'une facture (D-818). */
export interface ProcurementInstallment {
  date: string;
  amount: number;
  /** TVA gérée au moment du paiement (D-1153) : somme vraiment payée, en TTC. Elle ne dépend plus du taux. */
  gross?: number;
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
  /** Montant compté : pour une facture, montant − acomptes déduits − pénalités (D-775) ; sinon `amount`. */
  net: number | null;
  /** Commande pas encore passée (`pendingStates`, D-773). */
  pending: boolean;
  date: string | null;
  /** Facture : date de paiement (`paymentDateField`, AAAA-MM-JJ) ; `null` si vide, illisible, non désignée, ou pour une autre nature. */
  paidDate: string | null;
  /** Facture : paiements partiels, du plus ancien au plus récent (D-818) ; le dernier paiement est `paidDate`. Vide pour une autre nature. */
  installments: ProcurementInstallment[];
  /** Facture payée : somme du dernier paiement, si elle a été écrite (D-818). */
  lastPaid: number | null;
  /** Facture augmentée après son dernier paiement (D-1455) : il est dans `installments`, `paidDate` est vide et le reste est à payer. */
  raised?: true | undefined;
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
  /** Facture qui est un avoir (D-1215) : son montant est négatif, et `typeLabel` dit « Avoir ». */
  credit?: true | undefined;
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
  /** Pas encore signé : statut « à faire » (D-866). Un type sans statuts compte tout de suite. */
  pending: boolean;
  amount: number | null;
  date: string | null;
  contractId: string | null;
}

/** Livraison d'une ligne ou d'une commande : `closed` = soldée sans tout recevoir. */
export type DeliveryStatus = 'waiting' | 'partial' | 'received' | 'closed';

export interface ProcurementOrderLineRow {
  id: string;
  ref: string;
  title: string;
  typeKey: string;
  state: string | null;
  excluded: boolean;
  /** Commande liée (retenue, non annulée) ; `null` sinon. */
  orderId: string | null;
  quantity: number | null;
  unitPrice: number | null;
  /** Quantité × prix unitaire ; `null` si l'un manque. */
  amount: number | null;
  expected: string | null;
  delivered: number;
  refused: number;
  /** Livré − refusé. */
  accepted: number;
  /** Reste à livrer (jamais négatif) ; 0 pour une ligne soldée ou annulée, `null` sans quantité. */
  remaining: number | null;
  status: DeliveryStatus;
  /** Jours du calendrier de retard de livraison ; 0 si à l'heure. */
  lateDays: number;
}

export interface ProcurementReceiptRow {
  id: string;
  ref: string;
  title: string;
  typeKey: string;
  state: string | null;
  excluded: boolean;
  orderId: string | null;
  date: string | null;
  note: string | null;
  person: string | null;
  /** Bon de livraison joint. */
  hasFile: boolean;
  lines: { id: string; orderLineId: string | null; delivered: number; refused: number; reason: string | null }[];
}

/** Montant changé depuis l'accord (D-817). */
export interface ProcurementAgreementChange {
  /** Montant accordé ; `null` : l'accord a été donné sans montant. */
  agreed: number | null;
  now: number | null;
  /** Heure et auteur de l'accord. */
  at: string;
  by: string;
  /** Dernière personne qui a changé le montant depuis. */
  changedBy: string | null;
  /** Toutes celles qui l'ont changé, la dernière en premier. */
  changers: string[];
}

/** Suivi d'une commande (D-773, D-776) ; `id` est celui de la pièce. */
export interface ProcurementOrderFollowUp {
  id: string;
  /** Aucune ligne : `null`, la livraison n'est pas suivie. */
  delivery: DeliveryStatus | null;
  lineCount: number;
  /** Total des lignes chiffrées ; `null` si une ligne n'a pas de montant. */
  linesTotal: number | null;
  /** Part reçue et part facturée, de 0 à 1 ; `null` si elle ne se calcule pas. */
  receivedShare: number | null;
  invoicedShare: number | null;
  /** Prochaine livraison attendue parmi les lignes ouvertes. */
  nextExpected: string | null;
  lateDays: number;
  /** `null` : pas d'accord, ou montant inchangé depuis. */
  agreementChange: ProcurementAgreementChange | null;
}

/** Suivi du paiement d'une facture (D-774, D-775) ; `id` est celui de la pièce. */
export interface ProcurementInvoiceFollowUp {
  id: string;
  due: string | null;
  lateDays: number;
  /** `null` : la méthode ne désigne pas les statuts qui autorisent le paiement. */
  approved: boolean | null;
  paid: boolean;
  /** Paiement suspendu : le statut signale un blocage. */
  blocked: boolean;
  deposit: number;
  penalty: number;
  retention: number;
  retentionDue: string | null;
  retentionReleased: string | null;
  /** Montant à payer à l'échéance : compté − retenue de garantie ; `null` sans montant. */
  toPay: number | null;
  /** Déjà payé en plusieurs fois (D-818), sans le dernier paiement ; reste à payer avant lui, `null` sans montant. */
  partPaid: number;
  left: number | null;
  /** `null` : pas de « bon à payer », ou montant inchangé depuis. */
  agreementChange: ProcurementAgreementChange | null;
  /** Factures du projet qui portent le même numéro chez le même fournisseur, doublon non écarté (D-1461). Absent : aucune. */
  sameNumber?: string[];
  /** TVA gérée (D-1153) : ce qui se paie, en TTC. Absent : les montants ci-dessus. */
  pay?: ProcurementInvoicePay;
}

export interface ProcurementInvoicePay {
  toPay: number | null;
  deposit: number;
  penalty: number;
  retention: number;
  partPaid: number;
  left: number | null;
  /** Dernier paiement, celui qui a soldé la facture ; `null` : pas écrit. */
  lastPaid: number | null;
  installments: ProcurementInstallment[];
}

export type EquipmentStatus = 'stock' | 'handed' | 'retired';

export interface ProcurementEquipmentRow {
  id: string;
  ref: string;
  title: string;
  typeKey: string;
  state: string | null;
  status: EquipmentStatus;
  serial: string | null;
  quantity: number;
  orderLineId: string | null;
  holder: string | null;
  place: string | null;
  /** Élément visé quand le lieu est un lien, sinon `null`. */
  placeItemId: string | null;
  handover: string | null;
  warranty: string | null;
  /** Garantie terminée à la date du calcul. */
  warrantyOver: boolean;
  old: string | null;
  /** Élément visé quand l'ancien matériel est un lien, sinon `null`. */
  oldItemId: string | null;
  oldReturned: string | null;
}

export type ProcurementAlertKind =
  | 'ceiling'
  | 'invoiced_over_ordered'
  | 'notice'
  | 'threshold'
  | 'amendments'
  | 'contract_not_signed'
  | 'negative'
  | 'without_order'
  | 'pending_over_cap'
  | 'payment_late'
  | 'payment_soon'
  | 'paid_without_approval'
  | 'paid_not_closed'
  | 'agreement_changed'
  | 'paid_over_due'
  | 'paid_short'
  | 'paid_cancelled'
  | 'paid_on_cancelled'
  | 'deposit_over'
  | 'same_number'
  | 'paid_ahead'
  | 'retention_due'
  | 'delivery_late'
  | 'order_not_placed'
  | 'over_delivery'
  | 'invoiced_over_received'
  | 'serial_twice'
  | 'old_not_returned';

export interface ProcurementAlert {
  level: 'danger' | 'warning';
  kind: ProcurementAlertKind;
  /** Objet concerné ; le message ne nomme que lui. */
  itemId: string;
  message: string;
}

export interface ProcurementSummary {
  configured: boolean;
  issues: Issue[];
  currency: string;
  /** TVA gérée (D-1153) : devise des paiements et des accords, toujours en TTC. Absente : `currency`. */
  payCurrency?: string;
  /** Date du calcul (AAAA-MM-JJ), donnée par l'appelant. */
  today: string;
  contracts: ProcurementContractRow[];
  amendments: ProcurementAmendmentRow[];
  pieces: ProcurementPieceRow[];
  /** Fournisseurs (objets des types du bloc), non supprimés. */
  suppliers: { id: string; ref: string; title: string; typeKey: string }[];
  orders: ProcurementOrderFollowUp[];
  invoices: ProcurementInvoiceFollowUp[];
  orderLines: ProcurementOrderLineRow[];
  receipts: ProcurementReceiptRow[];
  equipment: ProcurementEquipmentRow[];
  alerts: ProcurementAlert[];
  explanations: ProcurementExplanation[];
  /** Types désignés, pour la création depuis l'écran. */
  types: {
    contracts: { typeKey: string; label: string }[];
    amendments: { typeKey: string; label: string; contractField: string }[];
    pieces: { typeKey: string; label: string; kind: PieceKind; contractField: string | null }[];
    suppliers: { typeKey: string; label: string }[];
    orderLines: { typeKey: string; label: string }[];
    receipts: { typeKey: string; label: string }[];
    equipment: { typeKey: string; label: string }[];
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
  date: string | null;
  /**
   * Facture : date de paiement ; `null` : pas encore payée, ou type sans `paymentDateField`. Toujours `null` pour une commande. Une
   * facture avec retenue de garantie donne deux sources du même `itemId` : le montant payé à l'échéance, puis la retenue (D-775).
   */
  paidDate: string | null;
}

export interface ProcurementFeedLine {
  /** Identifiant de la ligne budgétaire (objet d'un type de `modules.finance`). */
  lineId: string;
  /** Somme des commandes non annulées liées. */
  committed: number;
  /** Somme des factures non annulées liées. */
  actual: number;
  /** Somme des factures non annulées liées qui ont une date de paiement (« dont payé ») ; 0 si aucune. */
  paid: number;
  /**
   * Factures non annulées liées d'un type qui ne désigne pas `paymentDateField` : on ne sait pas si elles sont payées. Égal au nombre
   * de factures liées : « dont payé : non connu » ; entre 0 et ce nombre : « dont payé : N € ; k factures d'un type sans date de paiement ».
   */
  paidUnknownCount: number;
  /** D-1216 : arrondis de TVA de ces pièces, par mesure ; absent sans conversion. */
  converted?: VatRoundings;
  /** D-1215 : avoirs qui baissent le prix (`priceCredits`) ; absent sans avoir. */
  credited?: number;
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
  /** D-1219 : factures payées liées à aucune ligne, ni par elles-mêmes ni par leur commande, avec ce qui en est payé. */
  unattachedPaid: { itemId: string; amount: number; /** Annulée après un paiement (D-1456), liée ou non à une ligne. */ cancelled?: true }[];
  /**
   * D-1460 : ce qui reste à payer sur des pièces liées à aucune ligne. Une commande passée y est pour elle et ses factures, sans rien compter deux
   * fois ; une facture sans commande, dès son « bon à payer ».
   */
  unattachedOpen: { itemId: string; kind: 'order' | 'invoice'; amount: number }[];
}

/** Forme du paramètre `extra` de `computeBudget` : celle du contrat du budget, reprise telle quelle (une seule forme, CH-12 ; D-274). */
export type { BudgetExtra } from './finance';

/* ------------------------------------------------------------------ Facture électronique (D-1330) */

export type EInvoiceKind = 'invoice' | 'credit' | 'deposit' | 'corrected';

/** Ce que dit une facture électronique reçue. Rien n'est enregistré ; `null` : absent ou illisible. Un avoir porte des sommes positives. */
export interface EInvoice {
  kind: EInvoiceKind;
  number: string;
  date: string | null;
  /** Première échéance de paiement. */
  due: string | null;
  /** Code à trois lettres, « EUR ». */
  currency: string;
  seller: string | null;
  /** Autre nom du vendeur : son enseigne. */
  sellerOther: string | null;
  /** SIREN, SIRET ou autre numéro d'entreprise. */
  sellerId: string | null;
  buyer: string | null;
  /** Commande, marché et facture d'origine, tels que le vendeur les cite. */
  order: string | null;
  contract: string | null;
  previous: string | null;
  net: number | null;
  tax: number | null;
  gross: number;
  /** Déjà versé d'après le vendeur, et ce qu'il demande encore. */
  prepaid: number;
  toPay: number;
  /** Taux de TVA cités, en pour cent, sans double. */
  rates: number[];
  /** Faux : HT et TVA ne font pas le TTC. */
  coherent: boolean;
}

/* ------------------------------------------------------------------ Méthodes */

const pathParam = z.string().min(1).max(4096);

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
  /** Redonne l'accord pour le montant d'aujourd'hui (D-817) ; `amount` : le montant que la personne a sous les yeux. */
  'procurement.confirmAmount': z.strictObject({ itemId: idSchema, rev: revSchema, amount: z.number().nullable() }),
  /** Lit une facture électronique reçue, PDF Factur-X ou son fichier XML (D-1330). Rien n'est enregistré. */
  'procurement.readInvoice': z.strictObject({ sourcePath: pathParam }),
} as const;

export interface ProcurementResults {
  'procurement.config': ProcurementConfigState;
  'procurement.validateConfig': { issues: Issue[] };
  'procurement.summary': ProcurementSummary;
  /** `reserve` : l'accord revient à quelqu'un d'autre ; il est gardé avec cette réserve sur un ordinateur seul. */
  'procurement.confirmAmount': { item: Item; reserve: string | null };
  'procurement.readInvoice': EInvoice;
}

export type ProcurementApi = ModuleApi<typeof procurementParams, ProcurementResults>;
