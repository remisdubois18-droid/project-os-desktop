/**
 * Réglage de l'espace « Exigences et preuves » : bloc `modules.compliance` d'une définition de méthode (D-799, UC-16, UC-25).
 * Le bloc dit quel type porte les exigences et leurs contrôles, et quels types servent de preuve, avec leur fin de validité. Une preuve
 * peut exister sans exigence : une assurance, une habilitation.
 */
import { z } from 'zod';
import type { Issue } from '../contracts/errors';
import { keySchema, type MethodDefinition } from '../contracts/method';
import { readDeclared } from '../domain/method-reader';
import { BlockCheck } from '../domain/block-check';

export const COMPLIANCE_MODULE_ID = 'compliance';
/** Préavis quand ni la preuve ni la méthode n'en donnent un, en jours du calendrier. */
export const DEFAULT_NOTICE_DAYS = 30;
export const PROOF_TYPES_MAX = 20;

export const RequirementsConfigSchema = z.strictObject({
  typeKey: keySchema,
  /** Date du prochain contrôle. */
  nextCheckField: keySchema.optional(),
  /** Date du dernier contrôle fait. */
  lastCheckField: keySchema.optional(),
  /** Nombre de mois entre deux contrôles. */
  everyMonthsField: keySchema.optional(),
  /** Nombre de preuves valables en même temps qu'il faut ; vide sur une exigence : une seule (D-1116). */
  proofsNeededField: keySchema.optional(),
});

export const ProofTypeConfigSchema = z.strictObject({
  typeKey: keySchema,
  /** Exigence, ou exigences, que la preuve couvre. */
  requirementField: keySchema.optional(),
  /** Dernier jour de validité ; vide sur une preuve : valable sans limite. */
  endField: keySchema,
  startField: keySchema.optional(),
  /** Jours du calendrier avant la fin où il faut s'en occuper. */
  noticeDaysField: keySchema.optional(),
  fileField: keySchema.optional(),
  /** Preuve que celle-ci remplace. */
  replacesField: keySchema.optional(),
});

export const ComplianceConfigSchema = z.strictObject({
  requirements: RequirementsConfigSchema.optional(),
  proofs: z.array(ProofTypeConfigSchema).min(1, 'Au moins un type de preuve.').max(PROOF_TYPES_MAX),
  noticeDays: z.number().int().min(0).max(3650).optional(),
});

export type RequirementsConfig = z.infer<typeof RequirementsConfigSchema>;
export type ProofTypeConfig = z.infer<typeof ProofTypeConfigSchema>;
export type ComplianceConfig = z.infer<typeof ComplianceConfigSchema>;

export interface ComplianceConfigState {
  config: ComplianceConfig | null;
  source: 'none' | 'method';
  issues: Issue[];
}

const PREFIX = `modules.${COMPLIANCE_MODULE_ID}`;

function crossCheck(config: ComplianceConfig, def: MethodDefinition): Issue[] {
  const c = new BlockCheck(PREFIX, def);
  const req = config.requirements;
  const reqType = req && c.type('requirements.typeKey', req.typeKey);
  if (req && reqType) {
    c.field('requirements.nextCheckField', reqType, req.nextCheckField, 'Prochain contrôle', ['date'], true);
    c.field('requirements.lastCheckField', reqType, req.lastCheckField, 'Dernier contrôle', ['date'], true);
    c.field('requirements.everyMonthsField', reqType, req.everyMonthsField, 'Contrôle tous les N mois', ['number']);
    c.field('requirements.proofsNeededField', reqType, req.proofsNeededField, 'Nombre de preuves demandées', ['number']);
  }
  config.proofs.forEach((p, i) => {
    const at = `proofs.${i}`;
    const type = c.type(`${at}.typeKey`, p.typeKey);
    if (!type) return;
    if (p.typeKey === req?.typeKey) c.add(`${at}.typeKey`, `Le type « ${type.label} » porte déjà les exigences : une preuve est d’un autre type.`);
    c.field(`${at}.endField`, type, p.endField, 'Fin de validité', ['date']);
    c.field(`${at}.startField`, type, p.startField, 'Début de validité', ['date']);
    c.field(`${at}.noticeDaysField`, type, p.noticeDaysField, 'Préavis', ['number']);
    c.field(`${at}.fileField`, type, p.fileField, 'Fichier', ['file']);
    c.link(`${at}.replacesField`, type, p.replacesField, 'Preuve remplacée', type.key);
    if (p.requirementField && !req) c.add(`${at}.requirementField`, 'Exigences couvertes : choisissez d’abord le type qui porte les exigences.');
    else if (req) c.link(`${at}.requirementField`, type, p.requirementField, 'Exigences couvertes', req.typeKey, true);
  });
  return c.issues;
}

/** Forme du bloc, types réglés une seule fois et, avec une définition, cohérence avec elle. */
export function validateComplianceConfig(block: unknown, def?: MethodDefinition): { config: ComplianceConfig | null; issues: Issue[] } {
  const parsed = ComplianceConfigSchema.safeParse(block);
  if (!parsed.success) return { config: null, issues: parsed.error.issues.map((i) => ({ path: [PREFIX, ...i.path.map(String)].join('.'), message: i.message })) };
  const issues: Issue[] = [];
  parsed.data.proofs.forEach((p, i) => {
    if (parsed.data.proofs.findIndex((x) => x.typeKey === p.typeKey) < i) issues.push({ path: `${PREFIX}.proofs.${i}.typeKey`, message: `Type de preuve réglé deux fois : ${p.typeKey}.` });
  });
  if (def) issues.push(...crossCheck(parsed.data, def));
  return issues.length ? { config: null, issues } : { config: parsed.data, issues: [] };
}

export function validateComplianceBlock(block: unknown, definition?: unknown): Issue[] {
  if (definition === undefined) return validateComplianceConfig(block).issues;
  const read = readDeclared(definition);
  if (!read.ok) return [{ path: 'definition', message: 'La définition de méthode fournie est invalide.' }];
  return validateComplianceConfig(block, read.definition).issues;
}

export function resolveComplianceConfig(def: MethodDefinition): ComplianceConfigState {
  const block = def.modules?.[COMPLIANCE_MODULE_ID];
  if (block === undefined) return { config: null, source: 'none', issues: [] };
  return { ...validateComplianceConfig(block, def), source: 'method' };
}
