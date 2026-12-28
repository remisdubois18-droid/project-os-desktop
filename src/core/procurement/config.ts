/**
 * Configuration du module Marchés et achats : bloc `modules.procurement` d'une définition de méthode (UC-18, BAO-10).
 * Sans bloc, le module est « non configuré » ; un bloc invalide est signalé avec ses problèmes, jamais une exception.
 * Aucun seuil, aucune procédure ni aucun ratio n'est imposé : tout est saisi par la méthode (R-06).
 */
import { z } from 'zod';
import { PIECE_KINDS, type ProcurementConfig, type ProcurementConfigState } from '../contracts/api/procurement';
import type { Issue } from '../contracts/errors';
import { KEY_PATTERN, type FieldDef, type FieldType, type MethodDefinition, type ObjectTypeDef } from '../contracts/method';
import { findWorkflow } from '../domain/method-model';
import { readDeclared } from '../domain/method-reader';
import { validateFinanceConfig } from '../finance/config';

export const PROCUREMENT_MODULE_ID = 'procurement';

const keySchema = z.string().regex(KEY_PATTERN, 'Clé invalide : minuscules, chiffres et « _ », commençant par une lettre.');
const statesSchema = z.array(keySchema).min(1).max(50);
const amountSchema = z.number().finite().min(0, 'Le montant d’un seuil ne peut pas être négatif.').max(1e12);

export const ProcurementContractTypeSchema = z.strictObject({
  typeKey: keySchema,
  numberField: keySchema.optional(),
  supplierField: keySchema.optional(),
  initialAmountField: keySchema,
  ceilingField: keySchema.optional(),
  startField: keySchema.optional(),
  endField: keySchema.optional(),
  noticeDaysField: keySchema.optional(),
  procedureField: keySchema.optional(),
});

export const ProcurementAmendmentTypeSchema = z.strictObject({
  typeKey: keySchema,
  contractField: keySchema,
  amountField: keySchema,
  dateField: keySchema.optional(),
});

export const ProcurementPieceTypeSchema = z.strictObject({
  typeKey: keySchema,
  kind: z.enum(PIECE_KINDS),
  amountField: keySchema,
  contractField: keySchema.optional(),
  budgetLineField: keySchema.optional(),
  supplierField: keySchema.optional(),
  dateField: keySchema.optional(),
  /** Facture seulement (étape 4, D-270) : champ `date` de la date de paiement. */
  paymentDateField: keySchema.optional(),
  quoteField: keySchema.optional(),
  orderField: keySchema.optional(),
  choiceReasonField: keySchema.optional(),
  pendingStates: statesSchema.optional(),
  approvedStates: statesSchema.optional(),
  dueField: keySchema.optional(),
  depositField: keySchema.optional(),
  penaltyField: keySchema.optional(),
  retentionField: keySchema.optional(),
  retentionDueField: keySchema.optional(),
  retentionReleasedField: keySchema.optional(),
});

export const ProcurementOrderLineTypeSchema = z.strictObject({
  typeKey: keySchema,
  orderField: keySchema,
  quantityField: keySchema,
  unitPriceField: keySchema.optional(),
  expectedField: keySchema.optional(),
});

export const ProcurementReceiptTypeSchema = z.strictObject({
  typeKey: keySchema,
  orderField: keySchema,
  dateField: keySchema,
  noteField: keySchema.optional(),
  fileField: keySchema.optional(),
  personField: keySchema.optional(),
});

export const ProcurementReceiptLineTypeSchema = z.strictObject({
  typeKey: keySchema,
  receiptField: keySchema,
  orderLineField: keySchema,
  deliveredField: keySchema,
  refusedField: keySchema.optional(),
  reasonField: keySchema.optional(),
});

export const ProcurementEquipmentTypeSchema = z.strictObject({
  typeKey: keySchema,
  serialField: keySchema.optional(),
  orderLineField: keySchema.optional(),
  quantityField: keySchema.optional(),
  holderField: keySchema.optional(),
  placeField: keySchema.optional(),
  handoverField: keySchema.optional(),
  warrantyField: keySchema.optional(),
  oldField: keySchema.optional(),
  oldReturnedField: keySchema.optional(),
});

export const ProcurementConfigSchema = z.strictObject({
  contracts: z.array(ProcurementContractTypeSchema).min(1, 'Au moins un type de marché ou contrat.').max(20),
  amendments: z.array(ProcurementAmendmentTypeSchema).max(20).optional(),
  pieces: z.array(ProcurementPieceTypeSchema).max(20).optional(),
  suppliers: z.array(z.strictObject({ typeKey: keySchema })).max(20).optional(),
  orderLines: z.array(ProcurementOrderLineTypeSchema).max(20).optional(),
  receipts: z.array(ProcurementReceiptTypeSchema).max(20).optional(),
  receiptLines: z.array(ProcurementReceiptLineTypeSchema).max(20).optional(),
  equipment: z.array(ProcurementEquipmentTypeSchema).max(20).optional(),
  paymentHorizonDays: z.number().int('Nombre entier de jours.').min(0, 'L’horizon ne peut pas être négatif.').max(3650).optional(),
  currency: z.string().trim().min(1).max(8).optional(),
  /** Même règle que le seuil d'alerte du budget : au-delà de 1, le dépassement déclenche déjà une alerte. */
  warningRatio: z
    .number()
    .gt(0, 'Le seuil d’alerte est une part du plafond, comprise entre 0 et 1 (ex. 0,9 pour 90 %).')
    .max(1, 'Le seuil d’alerte est une part du plafond, comprise entre 0 et 1 (ex. 0,9 pour 90 %).')
    .optional(),
  noticeHorizonDays: z.number().int('Nombre entier de jours.').min(0, 'L’horizon ne peut pas être négatif.').max(3650).optional(),
  thresholds: z
    .array(z.strictObject({ label: z.string().trim().min(1, 'Libellé du seuil obligatoire.').max(120), amount: amountSchema }))
    .max(20)
    .optional(),
  amendmentRatio: z.number().gt(0, 'La part des avenants est un nombre positif (ex. 0,15 pour 15 %).').max(10).optional(),
});

const PREFIX = 'modules.procurement';

function fieldIn(type: ObjectTypeDef, key: string | undefined): FieldDef | undefined {
  return key ? type.fields.find((f) => f.key === key) : undefined;
}

function check(type: ObjectTypeDef, key: string | undefined, types: FieldType[], path: string, role: string, issues: Issue[]): FieldDef | undefined {
  if (!key) return undefined;
  const f = fieldIn(type, key);
  if (!f) issues.push({ path, message: `${role} : champ « ${key} » inconnu dans le type « ${type.label} ».` });
  else if (!types.includes(f.type)) issues.push({ path, message: `${role} : le champ « ${f.label} » doit être de type ${types.join(' ou ')} (actuellement ${f.type}).` });
  else return f;
  return undefined;
}

/** Champ `reference` dont le type visé doit être parmi `targets` (clés de types du bloc). */
function checkReference(type: ObjectTypeDef, key: string | undefined, targets: string[], what: string, path: string, role: string, issues: Issue[]): void {
  const f = check(type, key, ['reference'], path, role, issues);
  if (f && !targets.includes(f.refType ?? '')) {
    issues.push({ path, message: `${role} : le champ « ${f.label} » doit viser ${what} (il vise « ${f.refType ?? 'aucun type'} »).` });
  }
}

/** Fournisseur : champ `reference` vers un type de fournisseur du bloc, ou champ `text`. */
function checkSupplier(type: ObjectTypeDef, key: string | undefined, suppliers: string[], path: string, issues: Issue[]): void {
  const f = check(type, key, ['reference', 'text'], path, 'Fournisseur', issues);
  if (f?.type === 'reference' && !suppliers.includes(f.refType ?? '')) {
    issues.push({ path, message: `Fournisseur : le champ « ${f.label} » doit viser un type de fournisseur du bloc (il vise « ${f.refType ?? 'aucun type'} »).` });
  }
}

/** Types de ligne budgétaire du bloc `modules.finance` (valide), sinon `null`. */
function budgetTypesOf(def: MethodDefinition): string[] | null {
  const block = def.modules?.finance;
  if (block === undefined) return null;
  const { config } = validateFinanceConfig(block, def);
  return config?.budget ? config.budget.types.map((t) => t.typeKey) : null;
}

/** Statuts désignés : chacun existe dans le suivi du type. */
function checkStates(def: MethodDefinition, type: ObjectTypeDef, keys: string[] | undefined, path: string, role: string, issues: Issue[]): void {
  const states = findWorkflow(def, type.key)?.states ?? [];
  for (const k of keys ?? []) if (!states.some((s) => s.key === k)) issues.push({ path, message: `${role} : statut « ${k} » inconnu pour le type « ${type.label} ».` });
}

/** Suivi jusqu'au paiement, réceptions et matériel remis (D-773 à D-777). */
function crossCheckFollowUp(config: ProcurementConfig, def: MethodDefinition, typeOf: (key: string, path: string) => ObjectTypeDef | undefined, issues: Issue[]): void {
  (config.pieces ?? []).forEach((cfg, i) => {
    const p = `${PREFIX}.pieces.${i}`;
    const type = def.objectTypes.find((t) => t.key === cfg.typeKey);
    if (!type) return;
    if (cfg.choiceReasonField && cfg.kind !== 'quote') issues.push({ path: `${p}.choiceReasonField`, message: 'Motif du choix : ce réglage ne vaut que pour un devis.' });
    else if (check(type, cfg.choiceReasonField, ['text', 'longtext'], `${p}.choiceReasonField`, 'Motif du choix', issues)?.formula) issues.push({ path: `${p}.choiceReasonField`, message: 'Motif du choix : choisissez un champ saisi, pas un champ calculé.' });
    if (cfg.pendingStates && cfg.kind !== 'order') issues.push({ path: `${p}.pendingStates`, message: 'Commande pas encore passée : ces statuts ne valent que pour une commande.' });
    else checkStates(def, type, cfg.pendingStates, `${p}.pendingStates`, 'Commande pas encore passée', issues);
    const invoiceOnly = [
      ['dueField', 'Échéance de paiement', 'date'],
      ['depositField', 'Acompte déduit', 'number'],
      ['penaltyField', 'Pénalités', 'number'],
      ['retentionField', 'Retenue de garantie', 'number'],
      ['retentionDueField', 'Retenue à rendre le', 'date'],
      ['retentionReleasedField', 'Retenue rendue le', 'date'],
    ] as const;
    for (const [name, role, kind] of invoiceOnly) {
      if (!cfg[name]) continue;
      if (cfg.kind !== 'invoice') issues.push({ path: `${p}.${name}`, message: `${role} : ce réglage ne vaut que pour une facture.` });
      else check(type, cfg[name], [kind], `${p}.${name}`, role, issues);
    }
    if (cfg.approvedStates && cfg.kind !== 'invoice') issues.push({ path: `${p}.approvedStates`, message: 'Paiement autorisé : ces statuts ne valent que pour une facture.' });
    else checkStates(def, type, cfg.approvedStates, `${p}.approvedStates`, 'Paiement autorisé', issues);
    if ((cfg.retentionDueField || cfg.retentionReleasedField) && !cfg.retentionField) {
      issues.push({ path: `${p}.retentionField`, message: 'Retenue de garantie : désignez aussi le champ de son montant.' });
    }
    if (cfg.kind === 'invoice' && cfg.retentionField && !cfg.retentionReleasedField) {
      issues.push({ path: `${p}.retentionReleasedField`, message: 'Retenue de garantie : désignez aussi « Retenue rendue le ». Sans lui, elle ne serait jamais rendue.' });
    }
    // Une somme retirée est saisie, et n'est ni le montant, ni une autre déduction : sinon elle serait retirée deux fois.
    const taken = new Set([cfg.amountField]);
    for (const [name, role] of invoiceOnly.filter(([, , kind]) => kind === 'number')) {
      const key = cfg[name];
      if (!key || cfg.kind !== 'invoice') continue;
      if (taken.has(key)) issues.push({ path: `${p}.${name}`, message: `${role} : ce champ sert déjà à un autre montant.` });
      else if (fieldIn(type, key)?.formula) issues.push({ path: `${p}.${name}`, message: `${role} : choisissez un champ saisi, pas un champ calculé.` });
      taken.add(key);
    }
  });

  const orders = (config.pieces ?? []).filter((c) => c.kind === 'order').map((c) => c.typeKey);
  const lines = (config.orderLines ?? []).map((c) => c.typeKey);
  const receipts = (config.receipts ?? []).map((c) => c.typeKey);
  (config.orderLines ?? []).forEach((cfg, i) => {
    const p = `${PREFIX}.orderLines.${i}`;
    const type = typeOf(cfg.typeKey, `${p}.typeKey`);
    if (!type) return;
    checkReference(type, cfg.orderField, orders, 'un type de commande du bloc', `${p}.orderField`, 'Commande', issues);
    check(type, cfg.quantityField, ['number'], `${p}.quantityField`, 'Quantité', issues);
    check(type, cfg.unitPriceField, ['number'], `${p}.unitPriceField`, 'Prix unitaire', issues);
    check(type, cfg.expectedField, ['date'], `${p}.expectedField`, 'Livraison attendue', issues);
  });
  (config.receipts ?? []).forEach((cfg, i) => {
    const p = `${PREFIX}.receipts.${i}`;
    const type = typeOf(cfg.typeKey, `${p}.typeKey`);
    if (!type) return;
    checkReference(type, cfg.orderField, orders, 'un type de commande du bloc', `${p}.orderField`, 'Commande', issues);
    check(type, cfg.dateField, ['date'], `${p}.dateField`, 'Date de réception', issues);
    check(type, cfg.noteField, ['text'], `${p}.noteField`, 'Bon de livraison', issues);
    check(type, cfg.fileField, ['file'], `${p}.fileField`, 'Bon de livraison joint', issues);
    check(type, cfg.personField, ['person'], `${p}.personField`, 'Reçu par', issues);
  });
  (config.receiptLines ?? []).forEach((cfg, i) => {
    const p = `${PREFIX}.receiptLines.${i}`;
    const type = typeOf(cfg.typeKey, `${p}.typeKey`);
    if (!type) return;
    checkReference(type, cfg.receiptField, receipts, 'un type de réception du bloc', `${p}.receiptField`, 'Réception', issues);
    checkReference(type, cfg.orderLineField, lines, 'un type de ligne de commande du bloc', `${p}.orderLineField`, 'Ligne de commande', issues);
    check(type, cfg.deliveredField, ['number'], `${p}.deliveredField`, 'Quantité livrée', issues);
    check(type, cfg.refusedField, ['number'], `${p}.refusedField`, 'Quantité refusée', issues);
    check(type, cfg.reasonField, ['text', 'longtext'], `${p}.reasonField`, 'Motif du refus', issues);
  });
  (config.equipment ?? []).forEach((cfg, i) => {
    const p = `${PREFIX}.equipment.${i}`;
    const type = typeOf(cfg.typeKey, `${p}.typeKey`);
    if (!type) return;
    check(type, cfg.serialField, ['text'], `${p}.serialField`, 'Numéro de série', issues);
    if (cfg.orderLineField) checkReference(type, cfg.orderLineField, lines, 'un type de ligne de commande du bloc', `${p}.orderLineField`, 'Ligne de commande', issues);
    check(type, cfg.quantityField, ['number'], `${p}.quantityField`, 'Quantité', issues);
    check(type, cfg.holderField, ['person', 'text'], `${p}.holderField`, 'Remis à', issues);
    check(type, cfg.placeField, ['text', 'enum', 'reference'], `${p}.placeField`, 'Lieu', issues);
    check(type, cfg.handoverField, ['date'], `${p}.handoverField`, 'Remis le', issues);
    check(type, cfg.warrantyField, ['date'], `${p}.warrantyField`, 'Fin de garantie', issues);
    check(type, cfg.oldField, ['text', 'reference'], `${p}.oldField`, 'Ancien matériel', issues);
    check(type, cfg.oldReturnedField, ['date'], `${p}.oldReturnedField`, 'Ancien matériel repris le', issues);
  });
}

export function crossCheckProcurementConfig(config: ProcurementConfig, def: MethodDefinition): Issue[] {
  const issues: Issue[] = [];
  const contractKeys = config.contracts.map((c) => c.typeKey);
  const supplierKeys = (config.suppliers ?? []).map((s) => s.typeKey);
  const piecesOf = (kind: string) => (config.pieces ?? []).filter((p) => p.kind === kind).map((p) => p.typeKey);
  const typeOf = (key: string, path: string): ObjectTypeDef | undefined => {
    const type = def.objectTypes.find((t) => t.key === key);
    if (!type) issues.push({ path, message: `Type d’élément inconnu : ${key}.` });
    return type;
  };

  config.contracts.forEach((cfg, i) => {
    const p = `${PREFIX}.contracts.${i}`;
    const type = typeOf(cfg.typeKey, `${p}.typeKey`);
    if (!type) return;
    check(type, cfg.numberField, ['text'], `${p}.numberField`, 'Numéro', issues);
    checkSupplier(type, cfg.supplierField, supplierKeys, `${p}.supplierField`, issues);
    check(type, cfg.initialAmountField, ['number'], `${p}.initialAmountField`, 'Montant initial', issues);
    check(type, cfg.ceilingField, ['number'], `${p}.ceilingField`, 'Plafond', issues);
    if (cfg.startField) check(type, cfg.startField, ['date'], `${p}.startField`, 'Début', issues);
    else check(type, type.roles?.start, ['date'], `${p}.roles.start`, 'Début (rôle « début » du type)', issues);
    if (cfg.endField) check(type, cfg.endField, ['date'], `${p}.endField`, 'Fin', issues);
    else check(type, type.roles?.due, ['date'], `${p}.roles.due`, 'Fin (rôle « échéance » du type)', issues);
    check(type, cfg.noticeDaysField, ['number'], `${p}.noticeDaysField`, 'Préavis', issues);
    if (cfg.noticeDaysField && !(cfg.endField ?? type.roles?.due)) {
      issues.push({ path: `${p}.noticeDaysField`, message: `Préavis : le type « ${type.label} » n’a pas de date de fin (champ désigné ou rôle « échéance »).` });
    }
    check(type, cfg.procedureField, ['enum'], `${p}.procedureField`, 'Procédure', issues);
  });

  (config.amendments ?? []).forEach((cfg, i) => {
    const p = `${PREFIX}.amendments.${i}`;
    const type = typeOf(cfg.typeKey, `${p}.typeKey`);
    if (!type) return;
    checkReference(type, cfg.contractField, contractKeys, 'un type de marché du bloc', `${p}.contractField`, 'Marché', issues);
    check(type, cfg.amountField, ['number'], `${p}.amountField`, 'Montant', issues);
    check(type, cfg.dateField, ['date'], `${p}.dateField`, 'Date', issues);
  });

  const budgetTypes = budgetTypesOf(def);
  (config.pieces ?? []).forEach((cfg, i) => {
    const p = `${PREFIX}.pieces.${i}`;
    const type = typeOf(cfg.typeKey, `${p}.typeKey`);
    if (!type) return;
    check(type, cfg.amountField, ['number'], `${p}.amountField`, 'Montant', issues);
    if (cfg.contractField) checkReference(type, cfg.contractField, contractKeys, 'un type de marché du bloc', `${p}.contractField`, 'Marché', issues);
    checkSupplier(type, cfg.supplierField, supplierKeys, `${p}.supplierField`, issues);
    check(type, cfg.dateField, ['date'], `${p}.dateField`, 'Date', issues);
    if (cfg.paymentDateField) {
      if (cfg.kind !== 'invoice') issues.push({ path: `${p}.paymentDateField`, message: 'Date de paiement : seule une facture est payée.' });
      else check(type, cfg.paymentDateField, ['date'], `${p}.paymentDateField`, 'Date de paiement', issues);
    }
    if (cfg.budgetLineField) {
      if (cfg.kind === 'quote') issues.push({ path: `${p}.budgetLineField`, message: 'Ligne budgétaire : un devis n’engage rien ; seules une commande ou une facture se rattachent au budget.' });
      else if (budgetTypes === null) {
        issues.push({ path: `${p}.budgetLineField`, message: 'Ligne budgétaire : la méthode ne configure pas de budget valide.' });
      } else checkReference(type, cfg.budgetLineField, budgetTypes, 'un type de ligne du budget', `${p}.budgetLineField`, 'Ligne budgétaire', issues);
    }
    if (cfg.quoteField) {
      if (cfg.kind !== 'order') issues.push({ path: `${p}.quoteField`, message: 'Devis suivi : seule une commande désigne le devis qu’elle suit.' });
      else checkReference(type, cfg.quoteField, piecesOf('quote'), 'un type de devis du bloc', `${p}.quoteField`, 'Devis suivi', issues);
    }
    if (cfg.orderField) {
      if (cfg.kind !== 'invoice') issues.push({ path: `${p}.orderField`, message: 'Commande facturée : seule une facture désigne la commande qu’elle facture.' });
      else checkReference(type, cfg.orderField, piecesOf('order'), 'un type de commande du bloc', `${p}.orderField`, 'Commande facturée', issues);
    }
  });

  crossCheckFollowUp(config, def, typeOf, issues);

  (config.suppliers ?? []).forEach((cfg, i) => void typeOf(cfg.typeKey, `${PREFIX}.suppliers.${i}.typeKey`));
  return issues;
}

export function validateProcurementConfig(block: unknown, def?: MethodDefinition): { config: ProcurementConfig | null; issues: Issue[] } {
  const parsed = ProcurementConfigSchema.safeParse(block);
  if (!parsed.success) {
    return { config: null, issues: parsed.error.issues.map((i) => ({ path: [PREFIX, ...i.path.map(String)].join('.'), message: i.message })) };
  }
  const config = parsed.data as ProcurementConfig;
  const issues: Issue[] = [];
  // Un type ne joue qu'un rôle (marché, avenant, pièce ou fournisseur) : sinon un même objet serait compté deux fois.
  const seen = new Set<string>();
  const roles: [string, { typeKey: string }[] | undefined][] = [
    ['contracts', config.contracts],
    ['amendments', config.amendments],
    ['pieces', config.pieces],
    ['suppliers', config.suppliers],
    ['orderLines', config.orderLines],
    ['receipts', config.receipts],
    ['receiptLines', config.receiptLines],
    ['equipment', config.equipment],
  ];
  for (const [part, list] of roles) {
    (list ?? []).forEach((t, i) => {
      if (seen.has(t.typeKey)) issues.push({ path: `${PREFIX}.${part}.${i}.typeKey`, message: `Type désigné deux fois dans le bloc : ${t.typeKey}.` });
      seen.add(t.typeKey);
    });
  }
  if (def) issues.push(...crossCheckProcurementConfig(config, def));
  return issues.length ? { config: null, issues } : { config, issues: [] };
}

export function validateProcurementBlock(block: unknown, definition?: unknown): Issue[] {
  if (definition === undefined) return validateProcurementConfig(block).issues;
  // Lecteur (SM-13) : la définition est jugée telle qu'elle se déclare (format 1 ou 2).
  const read = readDeclared(definition);
  if (!read.ok) return [{ path: 'definition', message: 'La définition de méthode fournie est invalide.' }];
  return validateProcurementConfig(block, read.definition).issues;
}

/** Ne lève jamais : un bloc invalide (poste ancien, version future) donne « configuration invalide » et ses problèmes. */
export function resolveProcurementConfig(def: MethodDefinition): ProcurementConfigState {
  const block = def.modules?.[PROCUREMENT_MODULE_ID];
  if (block === undefined) return { config: null, source: 'none', issues: [] };
  const { config, issues } = validateProcurementConfig(block, def);
  return config ? { config, source: 'method', issues: [] } : { config: null, source: 'method', issues };
}
