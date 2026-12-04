/**
 * Aides d'édition des blocs de configuration des modules (demande E-3) : `modules.risks`, `modules.finance`,
 * `modules.meetings`. Fonctions pures, qui conservent les autres blocs de modules et les propriétés inconnues.
 *
 * Absence de bloc = module non configuré pour la méthode (Risques, Finance) ou configuration par défaut du module
 * (Réunions). « Partir de l'exemple recommandé » reprend les configurations d'exemple des modules
 * (`core/risks/recommended.ts`, `core/finance/recommended.ts`, `core/meetings/examples.ts`) : ce sont des EXEMPLES
 * génériques à valider par un humain, aucune règle propre à une organisation. Une seule source d'exemple par module
 * (contrôle des chevauchements, CH-09).
 */
import type { BudgetTypeConfig, FinanceConfig, WorkloadTypeConfig } from '../contracts/api/finance';
import type { MeetingsConfig, MeetingTypeConfig, MinutesSectionConfig } from '../contracts/api/meetings';
import type { RiskLevelConfig, RisksConfig, RiskTypeConfig } from '../contracts/api/risks';
import type { Issue } from '../contracts/errors';
import type { FieldDef, FieldType, MethodDefinition, ObjectTypeDef } from '../contracts/method';
import { validateFinanceConfig } from '../finance/config';
import { withRecommendedFinance } from '../finance/recommended';
import { DEFAULT_MEETING_TYPE, validateMeetingsConfig } from '../meetings/config';
import { exampleMeetingsConfig } from '../meetings/examples';
import { validateRisksConfig } from '../risks/config';
import { withRecommendedRisks } from '../risks/recommended';
import { uniqueKey } from './editing';

export const EDITABLE_MODULES = ['risks', 'finance', 'meetings'] as const;
export type EditableModule = (typeof EDITABLE_MODULES)[number];

export const MODULE_LABELS: Record<EditableModule, string> = {
  risks: 'Risques',
  finance: 'Budget et charge',
  meetings: 'Réunions',
};

/** Bloc brut d'un module (non validé). */
export function moduleBlock(def: MethodDefinition, id: EditableModule): unknown {
  return def.modules?.[id];
}

/** Remplace (ou retire, avec `undefined`) le bloc d'un module ; les autres blocs sont conservés. */
export function setModuleBlock(def: MethodDefinition, id: string, block: unknown): MethodDefinition {
  const modules: Record<string, unknown> = { ...(def.modules ?? {}) };
  if (block === undefined) delete modules[id];
  else modules[id] = block;
  const next: MethodDefinition = { ...def };
  if (Object.keys(modules).length > 0) next.modules = modules;
  else delete next.modules;
  return next;
}

/**
 * Différence entre deux définitions (CH-12, BAO-12-D1, aide commune) : ce que `after` ajoute à `before`, en libellés lisibles, dans
 * cet ordre : types d'élément, workflows (« statuts »), champs de projet (seulement avec `projectFields`), champs ajoutés à un type
 * déjà là. Clés seules comparées ; rien n'est dit de ce qui est retiré ou changé. Appelée par `recommendedAdditions` (avec les
 * champs de projet) et par `recommendedStakeholderAdditions` (`core/stakeholders/recommended.ts`, sans eux).
 */
export function definitionAdditions(before: MethodDefinition, after: MethodDefinition, opts: { projectFields: boolean }): string[] {
  const out: string[] = [];
  for (const t of after.objectTypes) if (!before.objectTypes.some((x) => x.key === t.key)) out.push(`type d’élément « ${t.label} »`);
  for (const w of after.workflows) if (!before.workflows.some((x) => x.key === w.key)) out.push(`statuts « ${w.label} »`);
  if (opts.projectFields) for (const f of after.projectFields) if (!before.projectFields.some((x) => x.key === f.key)) out.push(`champ de projet « ${f.label} »`);
  for (const t of after.objectTypes) {
    const was = before.objectTypes.find((x) => x.key === t.key);
    if (was) for (const f of t.fields) if (!was.fields.some((x) => x.key === f.key)) out.push(`champ « ${f.label} » du type « ${t.label} »`);
  }
  return out;
}

/** Ce que « Partir de l'exemple recommandé » ajouterait à la définition (libellés lisibles). */
export function recommendedAdditions(def: MethodDefinition, id: EditableModule): string[] {
  return definitionAdditions(def, startFromRecommended(def, id), { projectFields: true });
}

/**
 * Configuration d'exemple du module, avec les éléments qu'elle suppose (types, workflows, champs) quand ils
 * manquent ; les éléments existants de même clé ne sont jamais remplacés. Sans effet si un bloc existe déjà.
 */
export function startFromRecommended(def: MethodDefinition, id: EditableModule): MethodDefinition {
  if (moduleBlock(def, id) !== undefined) return def;
  if (id === 'risks') return withRecommendedRisks(def);
  if (id === 'finance') return withRecommendedFinance(def);
  return setModuleBlock(def, 'meetings', exampleMeetingsConfig());
}

/** Problèmes d'un bloc, par les validateurs des modules (les mêmes que `risks.validateConfig`, etc.). */
export function moduleBlockIssues(def: MethodDefinition, id: EditableModule): Issue[] {
  const block = moduleBlock(def, id);
  if (block === undefined) return [];
  if (id === 'risks') return validateRisksConfig(block, def).issues;
  if (id === 'finance') return validateFinanceConfig(block, def).issues;
  return validateMeetingsConfig(block).issues;
}

/* ------------------------------------------------------------------------------ Aides */

function typeOf(def: MethodDefinition, typeKey: string): ObjectTypeDef | undefined {
  return def.objectTypes.find((t) => t.key === typeKey);
}

/** Champs d'un type ayant l'un des types attendus. */
export function fieldsOfType(def: MethodDefinition, typeKey: string, types: FieldType[]): FieldDef[] {
  return typeOf(def, typeKey)?.fields.filter((f) => types.includes(f.type)) ?? [];
}

/** Retire une propriété facultative vide (`''` ou `undefined`) d'un objet de configuration. */
export function withOptional<T extends object, K extends keyof T>(obj: T, key: K, value: T[K] | '' | undefined): T {
  const next = { ...obj };
  if (value === undefined || value === '') delete next[key];
  else next[key] = value as T[K];
  return next;
}

/* ---------------------------------------------------------------------------- Risques */

/** Configuration proposée pour un type : deux premiers champs à options, champ calculé numérique, propriétaire. */
export function newRiskTypeConfig(def: MethodDefinition, typeKey: string): RiskTypeConfig {
  const enums = fieldsOfType(def, typeKey, ['enum']);
  const numbers = fieldsOfType(def, typeKey, ['number']);
  const owner = typeOf(def, typeKey)?.roles?.assignee ?? fieldsOfType(def, typeKey, ['person'])[0]?.key;
  const cfg: RiskTypeConfig = { typeKey, probabilityField: enums[0]?.key ?? '', impactField: enums[1]?.key ?? enums[0]?.key ?? '' };
  const score = numbers.find((f) => f.formula) ?? numbers[0];
  if (score) cfg.scoreField = score.key;
  if (owner) cfg.ownerField = owner;
  return cfg;
}

/** Nouveau niveau de criticité, au-dessus du dernier seuil. */
export function newRiskLevel(levels: RiskLevelConfig[], label: string): RiskLevelConfig {
  const last = levels[levels.length - 1];
  return { key: uniqueKey(label, levels.map((l) => l.key)), label: label.trim(), min: last ? last.min + 1 : 1 };
}

/** Bloc minimal pour une méthode qui a déjà un type de trait `risk` (sinon, partir de l'exemple). */
export function newRisksBlock(def: MethodDefinition): RisksConfig | null {
  const type = def.objectTypes.find((t) => t.traits.includes('risk'));
  if (!type) return null;
  return { types: [newRiskTypeConfig(def, type.key)], levels: [{ key: 'faible', label: 'Faible', min: 1 }] };
}

/* ---------------------------------------------------------------------------- Finance */

export function newBudgetTypeConfig(def: MethodDefinition, typeKey: string): BudgetTypeConfig {
  const numbers = fieldsOfType(def, typeKey, ['number']).filter((f) => !f.formula);
  const cfg: BudgetTypeConfig = { typeKey };
  if (numbers[0]) cfg.plannedField = numbers[0].key;
  const category = fieldsOfType(def, typeKey, ['enum'])[0];
  if (category) cfg.categoryField = category.key;
  return cfg;
}

export function newWorkloadTypeConfig(def: MethodDefinition, typeKey: string): WorkloadTypeConfig {
  const load = fieldsOfType(def, typeKey, ['number']).filter((f) => !f.formula)[0];
  return { typeKey, loadField: load?.key ?? '' };
}

/** Partie « budget » par défaut : premier type de trait `cost`. */
export function newBudgetPart(def: MethodDefinition): NonNullable<FinanceConfig['budget']> | null {
  const type = def.objectTypes.find((t) => t.traits.includes('cost'));
  return type ? { types: [newBudgetTypeConfig(def, type.key)] } : null;
}

/** Partie « charge » par défaut : premier type de trait `action`, à la semaine, en jours (exemple). */
export function newWorkloadPart(def: MethodDefinition): NonNullable<FinanceConfig['workload']> | null {
  const type = def.objectTypes.find((t) => t.traits.includes('action')) ?? def.objectTypes[0];
  return type ? { types: [newWorkloadTypeConfig(def, type.key)], period: 'week', unit: 'j' } : null;
}

/* --------------------------------------------------------------------------- Réunions */

/** Nouveau type de réunion, avec les sections de compte rendu du type par défaut du module (modifiables). */
export function newMeetingType(config: MeetingsConfig, label: string): MeetingTypeConfig {
  return {
    key: uniqueKey(label, config.meetingTypes.map((t) => t.key)),
    label: label.trim(),
    sections: DEFAULT_MEETING_TYPE.sections.map((s) => ({ ...s })),
  };
}

export function newMinutesSection(sections: MinutesSectionConfig[], title: string, kind: MinutesSectionConfig['kind'] = 'free'): MinutesSectionConfig {
  return { key: uniqueKey(title, sections.map((s) => s.key)), kind, title: title.trim() };
}
