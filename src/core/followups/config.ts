/**
 * Réglage de l'espace « Suites du projet » : bloc `modules.followups` d'une définition de méthode (D-793, UC-22, UC-24).
 * Le bloc dit quel type porte les suites : les quelques lignes qui restent vivantes une fois le projet clôturé (garantie, contrat, réserve,
 * résultat à mesurer). L'échéance et la personne sont celles du type (rôles « échéance » et « responsable »).
 */
import { z } from 'zod';
import type { Issue } from '../contracts/errors';
import type { Project } from '../contracts/entities';
import { keySchema, type MethodDefinition } from '../contracts/method';
import { BlockCheck } from '../domain/block-check';
import { readDeclared } from '../domain/method-reader';
import { findWorkflow } from '../domain/method-model';
import { hasItemRight } from '../domain/project-writable';

export const FOLLOWUPS_MODULE_ID = 'followups';
/** Préavis quand la méthode n'en donne pas, en jours du calendrier. */
export const FOLLOWUP_NOTICE_DAYS = 30;
export const FOLLOWUP_DATES_MAX = 20;

/** Natures d'une suite, écrites dans le champ « Nature » quand sa liste les propose sous la même clé. */
export const FOLLOWUP_KINDS = ['garantie', 'contrat', 'reserve', 'somme', 'preuve', 'resultat', 'autre'] as const;
export type FollowupKind = (typeof FOLLOWUP_KINDS)[number];

export const FollowupsConfigSchema = z.strictObject({
  typeKey: keySchema,
  /** Liste des natures (`FOLLOWUP_KINDS`). */
  kindField: keySchema.optional(),
  /** Ce qui était attendu : un résultat à mesurer. */
  expectedField: keySchema.optional(),
  /** Ce qui a été constaté, demandé par « Terminer… ». */
  outcomeField: keySchema.optional(),
  /** Dates d'autres types à proposer à la clôture : la fin d'une période de garantie, par exemple. */
  dates: z.array(z.strictObject({ typeKey: keySchema, dateField: keySchema })).max(FOLLOWUP_DATES_MAX).optional(),
  noticeDays: z.number().int().min(0).max(3650).optional(),
});
export type FollowupsConfig = z.infer<typeof FollowupsConfigSchema>;

export interface FollowupsConfigState {
  config: FollowupsConfig | null;
  source: 'none' | 'method';
  issues: Issue[];
}

const PREFIX = `modules.${FOLLOWUPS_MODULE_ID}`;

/** Réglages qui donnent à un type un usage métier : ses éléments ne doivent plus bouger après la clôture. */
const OWNERS = ['agile', 'changes', 'compliance', 'deliverables', 'finance', 'guests', 'income', 'procurement', 'quality', 'raid', 'risks', 'rollout', 'sitelog', 'stakeholders', 'training', 'visits'];

/** Noms sous lesquels ces réglages désignent un type. */
const TYPE_KEYS = ['typeKey', 'sprintType', 'versionType', 'waveType'];

function cites(block: unknown, typeKey: string): boolean {
  if (typeof block !== 'object' || block === null) return false;
  return Object.entries(block).some(([key, value]) => (TYPE_KEYS.includes(key) ? value === typeKey : cites(value, typeKey)));
}

/** Un autre réglage de la méthode désigne déjà ce type ; `mine` : celui qui pose la question. */
export const usedElsewhere = (def: MethodDefinition, typeKey: string, mine: string): boolean => [...OWNERS, FOLLOWUPS_MODULE_ID].some((id) => id !== mine && cites(def.modules?.[id], typeKey));

function crossCheck(config: FollowupsConfig, def: MethodDefinition): Issue[] {
  const c = new BlockCheck(PREFIX, def);
  const type = c.type('typeKey', config.typeKey);
  if (type) {
    // Ces éléments restent modifiables après la clôture : jamais un document, une réunion ou une décision.
    if (type.traits.length > 0 || usedElsewhere(def, type.key, FOLLOWUPS_MODULE_ID)) c.add('typeKey', `Le type « ${type.label} » a déjà un usage dans la méthode : les suites demandent un type à part.`);
    if (!type.roles?.due) c.add('typeKey', `Le type « ${type.label} » n’a pas d’échéance : une suite est rappelée à sa date.`);
    if (!findWorkflow(def, type.key)?.states.some((s) => s.category === 'done')) c.add('typeKey', `Le type « ${type.label} » n’a pas de statut terminé : une suite doit pouvoir se terminer.`);
    // La fenêtre de clôture ne remplit que ses propres champs : un autre champ exigé ferait refuser la clôture.
    for (const f of type.fields) if ((f.required || f.requiredWhen) && f.defaultValue === undefined && !f.formula) c.add('typeKey', `Le champ « ${f.label} » est obligatoire : une suite se crée à la clôture sans lui. Rendez-le facultatif.`);
    if (config.outcomeField !== undefined && [config.expectedField, type.roles?.description].includes(config.outcomeField)) c.add('outcomeField', 'Ce qui a été constaté : choisissez un champ qui ne sert pas déjà.');
    c.field('kindField', type, config.kindField, 'Nature', ['enum'], true);
    c.field('expectedField', type, config.expectedField, 'Résultat attendu', ['text', 'longtext'], true);
    c.field('outcomeField', type, config.outcomeField, 'Ce qui a été constaté', ['text', 'longtext'], true);
  }
  (config.dates ?? []).forEach((d, i) => {
    const source = c.type(`dates.${i}.typeKey`, d.typeKey);
    if (!source) return;
    if (d.typeKey === config.typeKey) c.add(`dates.${i}.typeKey`, `Le type « ${source.label} » porte déjà les suites.`);
    c.field(`dates.${i}.dateField`, source, d.dateField, 'Date à suivre', ['date']);
  });
  return c.issues;
}

/** Forme du bloc et, avec une définition, cohérence avec elle. */
export function validateFollowupsConfig(block: unknown, def?: MethodDefinition): { config: FollowupsConfig | null; issues: Issue[] } {
  const parsed = FollowupsConfigSchema.safeParse(block);
  if (!parsed.success) return { config: null, issues: parsed.error.issues.map((i) => ({ path: [PREFIX, ...i.path.map(String)].join('.'), message: i.message })) };
  const issues = def ? crossCheck(parsed.data, def) : [];
  return issues.length ? { config: null, issues } : { config: parsed.data, issues: [] };
}

export function validateFollowupsBlock(block: unknown, definition?: unknown): Issue[] {
  if (definition === undefined) return validateFollowupsConfig(block).issues;
  const read = readDeclared(definition);
  if (!read.ok) return [{ path: 'definition', message: 'La définition de méthode fournie est invalide.' }];
  return validateFollowupsConfig(block, read.definition).issues;
}

export function resolveFollowupsConfig(def: MethodDefinition): FollowupsConfigState {
  const block = def.modules?.[FOLLOWUPS_MODULE_ID];
  if (block === undefined) return { config: null, source: 'none', issues: [] };
  return { ...validateFollowupsConfig(block, def), source: 'method' };
}

/** Type dont les éléments restent modifiables une fois le projet clôturé (D-794) ; `null` : la méthode n'en a pas. */
export const followupType = (def: MethodDefinition): string | null => resolveFollowupsConfig(def).config?.typeKey ?? null;

/** Les gestes sur une suite sont-ils offerts ? Que le projet soit en cours, clôturé ou archivé ; jamais sur une copie, un projet rendu ou supprimé. */
export const followupWritable = (project: Pick<Project, 'copy' | 'handedBack' | 'deletedAt' | 'teamRights'>, def: MethodDefinition, typeKey: string): boolean =>
  project.copy !== true && project.handedBack === undefined && !project.deletedAt && hasItemRight(project, def, typeKey);

/** Fiche d'une suite ouverte dans un projet clôturé ou archivé : où elle se modifie encore. `null` : la raison ordinaire vaut. */
export const followupReadOnlyReason = (project: Pick<Project, 'status' | 'copy' | 'handedBack' | 'deletedAt' | 'teamRights'>, def: MethodDefinition, typeKey: string | undefined): string | null =>
  typeKey !== undefined && project.status !== 'active' && followupType(def) === typeKey && followupWritable(project, def, typeKey) ? 'Le projet est terminé, mais cette suite se modifie encore : ouvrez « Suites du projet », dans le volet « Fiche projet ».' : null;
