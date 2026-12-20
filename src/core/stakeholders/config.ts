/**
 * Chantier BAO-12 — configuration du module « Parties prenantes » : bloc `modules.stakeholders` d'une définition de méthode.
 *
 * Principes (sur le modèle du module Risques, règle CH-12) :
 * - une partie prenante EST un élément (`Item`) d'un type que la méthode désigne ici ; le module ne stocke rien d'autre :
 *   aucune table, aucune méthode d'API, aucun second annuaire (la personne se choisit dans la liste des personnes existante,
 *   par un champ `person`) ;
 * - sans bloc, le module est « non configuré » pour la méthode (aucun comportement implicite) ; un bloc invalide est signalé
 *   avec ses problèmes, et l'écran n'emploie qu'un bloc valide ;
 * - aucun libellé de la carte n'est imposé par le code : ceux des cases sont facultatifs, dans le bloc ;
 * - aucune coordonnée : le bloc ne connaît ni courriel, ni téléphone, ni organisme (minimisation ; question Q1 de la fiche).
 *
 * Forme du bloc (fixée ici, contrôlée à `methods.validate` et à la publication par le module backend) :
 * - `types[]` : `typeKey` ; `influenceField` et `interestField` (champs `enum` distincts) ; `personField?` (champ `person`) ;
 *   `expectationsField?` (texte) ; `scale?` — sens des options des deux échelles : `ascending` (défaut : de la plus faible à
 *   la plus forte, comme le module Risques) ou `descending` (de la plus forte à la plus faible) ; `influenceScale?` et
 *   `interestScale?` — sens d'une seule échelle, quand les deux ne sont pas écrites dans le même sens (l'emporte sur `scale`) ;
 *   `cells?` — libellés de cases ;
 * - `raci?` : `activityTypes[]`, les types d'élément qui font les lignes de la matrice RACI ;
 * - `plan?` : `typeKey` du plan de communication (type avec une échéance, rôle `due`), `audienceField` (champ `reference`
 *   vers un type de partie prenante), `communicationField?` (champ `text` : titre d'une communication du projet).
 */
import { z } from 'zod';
import type { Issue } from '../contracts/errors';
import { KEY_PATTERN, type FieldDef, type FieldType, type MethodDefinition, type ObjectTypeDef } from '../contracts/method';

export const STAKEHOLDERS_MODULE_ID = 'stakeholders';

/** Longueur maximale d'un libellé du bloc (case de la carte). */
export const STAKEHOLDER_LABEL_MAX = 80;

export type StakeholderScale = 'ascending' | 'descending';

/** Libellé facultatif d'une case de la carte (option d'influence × option d'intérêt). */
export interface StakeholderCellLabel {
  influence: string;
  interest: string;
  label: string;
}

/** Rôle des champs d'un type de partie prenante. */
export interface StakeholderTypeConfig {
  typeKey: string;
  /** Champ `person` : la personne, choisie dans la liste des personnes. Absent : la partie prenante n'est nommée que par son titre. */
  personField?: string | undefined;
  /** Champ `enum` d'influence. */
  influenceField: string;
  /** Champ `enum` d'intérêt. */
  interestField: string;
  /** Champ de texte des attentes, affiché au registre. */
  expectationsField?: string | undefined;
  /** Sens des options des deux échelles ; défaut : `ascending`. */
  scale?: StakeholderScale | undefined;
  /** Sens des options de l'échelle d'influence seule, quand les deux échelles ne sont pas écrites dans le même sens ; l'emporte sur `scale`. */
  influenceScale?: StakeholderScale | undefined;
  /** Sens des options de l'échelle d'intérêt seule ; l'emporte sur `scale`. */
  interestScale?: StakeholderScale | undefined;
  cells?: StakeholderCellLabel[] | undefined;
}

export interface StakeholdersRaciConfig {
  /** Types d'élément dont les éléments font les lignes de la matrice (actions, livrables…). */
  activityTypes: string[];
}

export interface StakeholdersPlanConfig {
  /** Type des lignes du plan de communication ; il doit avoir une échéance (rôle `due`). */
  typeKey: string;
  /** Champ `reference` vers un type de partie prenante : le destinataire. */
  audienceField: string;
  /** Champ `text` : le titre d'une communication du projet. */
  communicationField?: string | undefined;
}

export interface StakeholdersConfig {
  types: StakeholderTypeConfig[];
  raci?: StakeholdersRaciConfig | undefined;
  plan?: StakeholdersPlanConfig | undefined;
}

export interface StakeholdersConfigState {
  /** `null` : module non configuré pour la méthode (bloc absent ou invalide, voir `issues`). */
  config: StakeholdersConfig | null;
  source: 'none' | 'method';
  issues: Issue[];
}

const keySchema = z.string().regex(KEY_PATTERN, 'Clé invalide : minuscules, chiffres et « _ », commençant par une lettre.');

const CellLabelSchema = z.strictObject({
  influence: keySchema,
  interest: keySchema,
  label: z.string().trim().min(1, 'Libellé obligatoire.').max(STAKEHOLDER_LABEL_MAX, `Libellé trop long (${STAKEHOLDER_LABEL_MAX} caractères au plus).`),
});

const TypeConfigSchema = z.strictObject({
  typeKey: keySchema,
  personField: keySchema.optional(),
  influenceField: keySchema,
  interestField: keySchema,
  expectationsField: keySchema.optional(),
  scale: z.enum(['ascending', 'descending']).optional(),
  influenceScale: z.enum(['ascending', 'descending']).optional(),
  interestScale: z.enum(['ascending', 'descending']).optional(),
  cells: z.array(CellLabelSchema).max(100).optional(),
});

export const StakeholdersConfigSchema = z.strictObject({
  types: z.array(TypeConfigSchema).min(1, 'Au moins un type de partie prenante.').max(20),
  raci: z.strictObject({ activityTypes: z.array(keySchema).min(1, 'Au moins un type d’activité.').max(20) }).optional(),
  plan: z.strictObject({ typeKey: keySchema, audienceField: keySchema, communicationField: keySchema.optional() }).optional(),
});

const PREFIX = `modules.${STAKEHOLDERS_MODULE_ID}`;

const typeOf = (def: MethodDefinition, typeKey: string): ObjectTypeDef | undefined => def.objectTypes.find((t) => t.key === typeKey);

/** Vérifie qu'un champ désigné existe dans le type et a l'une des sortes attendues ; rend le champ s'il convient. */
function checkField(type: ObjectTypeDef, key: string | undefined, kinds: FieldType[], path: string, role: string, issues: Issue[]): FieldDef | undefined {
  if (!key) return undefined;
  const f = type.fields.find((x) => x.key === key);
  if (!f) {
    issues.push({ path, message: `${role} : champ « ${key} » inconnu dans le type « ${type.key} ».` });
    return undefined;
  }
  if (!kinds.includes(f.type)) {
    issues.push({ path, message: `${role} : le champ « ${f.label} » doit être de type ${kinds.join(' ou ')} (actuellement ${f.type}).` });
    return undefined;
  }
  return f;
}

/** Cohérence du bloc avec une définition de méthode : types et champs existants, de la bonne sorte. */
export function crossCheckStakeholdersConfig(config: StakeholdersConfig, def: MethodDefinition): Issue[] {
  const issues: Issue[] = [];
  const stakeholderTypes = new Set(config.types.map((t) => t.typeKey));
  config.types.forEach((cfg, i) => {
    const p = `${PREFIX}.types.${i}`;
    const type = typeOf(def, cfg.typeKey);
    if (!type) {
      issues.push({ path: `${p}.typeKey`, message: `Type d’élément inconnu : ${cfg.typeKey}.` });
      return;
    }
    checkField(type, cfg.personField, ['person'], `${p}.personField`, 'Personne', issues);
    const influence = checkField(type, cfg.influenceField, ['enum'], `${p}.influenceField`, 'Influence', issues);
    const interest = checkField(type, cfg.interestField, ['enum'], `${p}.interestField`, 'Intérêt', issues);
    checkField(type, cfg.expectationsField, ['longtext', 'text'], `${p}.expectationsField`, 'Attentes', issues);
    const seen = new Set<string>();
    (cfg.cells ?? []).forEach((c, j) => {
      if (influence && !influence.options?.some((o) => o.key === c.influence)) {
        issues.push({ path: `${p}.cells.${j}.influence`, message: `Option « ${c.influence} » inconnue dans le champ « ${influence.label} ».` });
      }
      if (interest && !interest.options?.some((o) => o.key === c.interest)) {
        issues.push({ path: `${p}.cells.${j}.interest`, message: `Option « ${c.interest} » inconnue dans le champ « ${interest.label} ».` });
      }
      const id = `${c.influence} × ${c.interest}`;
      if (seen.has(id)) issues.push({ path: `${p}.cells.${j}`, message: `Case décrite deux fois : ${id}.` });
      seen.add(id);
    });
  });
  (config.raci?.activityTypes ?? []).forEach((key, i) => {
    const p = `${PREFIX}.raci.activityTypes.${i}`;
    const type = typeOf(def, key);
    if (!type) issues.push({ path: p, message: `Type d’élément inconnu : ${key}.` });
    else if (stakeholderTypes.has(key)) issues.push({ path: p, message: `Le type « ${type.label} » est un type de partie prenante : il ne peut pas être une ligne du tableau « Qui fait quoi » (RACI).` });
  });
  if (config.plan) {
    const p = `${PREFIX}.plan`;
    const type = typeOf(def, config.plan.typeKey);
    if (!type) issues.push({ path: `${p}.typeKey`, message: `Type d’élément inconnu : ${config.plan.typeKey}.` });
    else {
      if (stakeholderTypes.has(type.key)) issues.push({ path: `${p}.typeKey`, message: `Le type « ${type.label} » est un type de partie prenante : le plan de communication demande un autre type.` });
      if (!type.roles?.due) issues.push({ path: `${p}.typeKey`, message: `Le type « ${type.label} » doit avoir une échéance (rôle « échéance »), pour entrer dans les rappels.` });
      const audience = checkField(type, config.plan.audienceField, ['reference'], `${p}.audienceField`, 'Destinataire', issues);
      if (audience && (!audience.refType || !stakeholderTypes.has(audience.refType))) {
        issues.push({ path: `${p}.audienceField`, message: `Destinataire : le champ « ${audience.label} » doit désigner un type de partie prenante.` });
      }
      checkField(type, config.plan.communicationField, ['text'], `${p}.communicationField`, 'Communication', issues);
    }
  }
  return issues;
}

/** Validation de structure, unicité et, si une définition est fournie, cohérence avec elle. */
export function validateStakeholdersConfig(block: unknown, def?: MethodDefinition): { config: StakeholdersConfig | null; issues: Issue[] } {
  const parsed = StakeholdersConfigSchema.safeParse(block);
  if (!parsed.success) {
    return { config: null, issues: parsed.error.issues.map((i) => ({ path: [PREFIX, ...i.path.map(String)].join('.'), message: i.message })) };
  }
  const config = parsed.data as StakeholdersConfig;
  const issues: Issue[] = [];
  const types = new Set<string>();
  config.types.forEach((t, i) => {
    if (types.has(t.typeKey)) issues.push({ path: `${PREFIX}.types.${i}.typeKey`, message: `Type de partie prenante configuré deux fois : ${t.typeKey}.` });
    types.add(t.typeKey);
    if (t.influenceField === t.interestField) {
      issues.push({ path: `${PREFIX}.types.${i}.interestField`, message: 'L’influence et l’intérêt doivent être deux champs distincts.' });
    }
  });
  const activities = new Set<string>();
  (config.raci?.activityTypes ?? []).forEach((k, i) => {
    if (activities.has(k)) issues.push({ path: `${PREFIX}.raci.activityTypes.${i}`, message: `Type d’activité cité deux fois : ${k}.` });
    activities.add(k);
  });
  if (def && issues.length === 0) issues.push(...crossCheckStakeholdersConfig(config, def));
  return issues.length ? { config: null, issues } : { config, issues: [] };
}

/** Configuration effective pour une méthode. */
export function resolveStakeholdersConfig(def: MethodDefinition): StakeholdersConfigState {
  const block = def.modules?.[STAKEHOLDERS_MODULE_ID];
  if (block === undefined) return { config: null, source: 'none', issues: [] };
  const { config, issues } = validateStakeholdersConfig(block, def);
  return config ? { config, source: 'method', issues: [] } : { config: null, source: 'method', issues };
}
