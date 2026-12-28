/**
 * Réglage de la rubrique « Argent à recevoir » : bloc `modules.income` d'une définition de méthode (D-795). Il désigne le type des financements
 * (subvention, participation, contrat avec un client) et celui des sommes à recevoir (versements, factures au client). Aucune table : ce sont
 * des éléments ordinaires. Ce n'est pas une comptabilité : ni taxe, ni compte, ni numérotation légale.
 */
import { z } from 'zod';
import type { Issue } from '../contracts/errors';
import { keySchema, type MethodDefinition } from '../contracts/method';
import { BlockCheck } from '../domain/block-check';
import { findWorkflow } from '../domain/method-model';
import { readDeclared } from '../domain/method-reader';

export const INCOME_MODULE_ID = 'income';
/** Préavis d'un justificatif quand la méthode n'en donne pas, en jours du calendrier. */
export const DEFAULT_PROOF_NOTICE_DAYS = 30;

export const FundingConfigSchema = z.strictObject({
  typeKey: keySchema,
  /** Montant accordé, ou demandé tant que le financement n'est pas accordé. */
  amountField: keySchema,
  /** Qui paie : un texte, une personne ou un élément. */
  payerField: keySchema.optional(),
  /** Prix de vente d'une journée. */
  dayPriceField: keySchema.optional(),
});

export const PaymentConfigSchema = z.strictObject({
  typeKey: keySchema,
  fundingField: keySchema,
  amountField: keySchema,
  /** Total déjà reçu pour cette somme, versements partiels compris. */
  receivedField: keySchema,
  receivedOnField: keySchema.optional(),
  expectedField: keySchema.optional(),
  askedField: keySchema.optional(),
  numberField: keySchema.optional(),
  /** Jours facturés : montant vide, la somme est jours × prix de la journée. */
  daysField: keySchema.optional(),
  /** Justificatif demandé par le payeur : à remettre avant, remis le. */
  proofDueField: keySchema.optional(),
  proofSentField: keySchema.optional(),
});

export const IncomeConfigSchema = z.strictObject({
  funding: FundingConfigSchema,
  payments: PaymentConfigSchema,
  noticeDays: z.number().int().min(0).max(3650).optional(),
  /** Défaut : la monnaie du budget, sinon « € ». */
  currency: z.string().trim().min(1).max(10).optional(),
});

export type FundingConfig = z.infer<typeof FundingConfigSchema>;
export type PaymentConfig = z.infer<typeof PaymentConfigSchema>;
export type IncomeConfig = z.infer<typeof IncomeConfigSchema>;

export interface IncomeConfigState {
  config: IncomeConfig | null;
  source: 'none' | 'method';
  issues: Issue[];
}

const PREFIX = `modules.${INCOME_MODULE_ID}`;

function crossCheck({ funding: f, payments: p }: IncomeConfig, def: MethodDefinition): Issue[] {
  const c = new BlockCheck(PREFIX, def);
  const funding = c.type('funding.typeKey', f.typeKey);
  if (funding) {
    c.field('funding.amountField', funding, f.amountField, 'Montant', ['number']);
    c.field('funding.payerField', funding, f.payerField, 'Payeur', ['text', 'person', 'reference']);
    c.field('funding.dayPriceField', funding, f.dayPriceField, 'Prix d’une journée', ['number']);
  }
  const payment = c.type('payments.typeKey', p.typeKey);
  if (!payment) return c.issues;
  if (p.typeKey === f.typeKey) c.add('payments.typeKey', `Le type « ${payment.label} » porte déjà les financements : une somme à recevoir est d’un autre type.`);
  if (funding) c.link('payments.fundingField', payment, p.fundingField, 'Financement', f.typeKey);
  c.field('payments.amountField', payment, p.amountField, 'Montant', ['number'], true);
  c.field('payments.receivedField', payment, p.receivedField, 'Déjà reçu', ['number'], true);
  c.field('payments.receivedOnField', payment, p.receivedOnField, 'Reçu le', ['date'], true);
  c.field('payments.expectedField', payment, p.expectedField, 'Attendu le', ['date'], true);
  c.field('payments.askedField', payment, p.askedField, 'Demandé le', ['date'], true);
  c.field('payments.numberField', payment, p.numberField, 'Numéro', ['text'], true);
  c.field('payments.daysField', payment, p.daysField, 'Jours facturés', ['number'], true);
  c.field('payments.proofDueField', payment, p.proofDueField, 'Justificatif à remettre avant le', ['date']);
  c.field('payments.proofSentField', payment, p.proofSentField, 'Justificatif remis le', ['date'], true);
  const states = findWorkflow(def, p.typeKey)?.states ?? [];
  if (!states.some((s) => s.category === 'done') || !states.some((s) => s.category === 'active')) c.add('payments.typeKey', `Le type « ${payment.label} » doit avoir des statuts, dont un en cours et un terminé.`);
  if (f.dayPriceField && !p.daysField) c.add('payments.daysField', 'Prix d’une journée : choisissez aussi le champ des jours facturés, pour ne pas facturer deux fois.');
  if (p.receivedField === p.amountField) c.add('payments.receivedField', 'Déjà reçu : choisissez un autre champ que celui du montant.');
  const dates = [p.receivedOnField, p.expectedField, p.askedField, p.proofDueField, p.proofSentField].filter((k) => k !== undefined);
  if (new Set(dates).size < dates.length) c.add('payments', 'Le même champ de date sert à deux réglages : chacun a le sien.');
  if (p.proofDueField && !p.proofSentField) c.add('payments.proofSentField', 'Justificatif : choisissez aussi le champ qui dit quand il a été remis.');
  return c.issues;
}

/** Forme du bloc et, avec une définition, cohérence avec elle. */
export function validateIncomeConfig(block: unknown, def?: MethodDefinition): { config: IncomeConfig | null; issues: Issue[] } {
  const parsed = IncomeConfigSchema.safeParse(block);
  if (!parsed.success) return { config: null, issues: parsed.error.issues.map((i) => ({ path: [PREFIX, ...i.path.map(String)].join('.'), message: i.message })) };
  const issues = def ? crossCheck(parsed.data, def) : [];
  return issues.length > 0 ? { config: null, issues } : { config: parsed.data, issues: [] };
}

export function validateIncomeBlock(block: unknown, definition?: unknown): Issue[] {
  if (definition === undefined) return validateIncomeConfig(block).issues;
  const read = readDeclared(definition);
  if (!read.ok) return [{ path: 'definition', message: 'La définition de méthode fournie est invalide.' }];
  return validateIncomeConfig(block, read.definition).issues;
}

export function resolveIncomeConfig(def: MethodDefinition): IncomeConfigState {
  const block = def.modules?.[INCOME_MODULE_ID];
  if (block === undefined) return { config: null, source: 'none', issues: [] };
  return { ...validateIncomeConfig(block, def), source: 'method' };
}
