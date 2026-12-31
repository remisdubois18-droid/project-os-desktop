/**
 * CONTRAT PARTAGÉ — Définition de méthode (format « project-os/method », formatVersion 1).
 *
 * Format 2 (SM-13, ADR-0019) : facultatif, bâti PAR EXTENSION des pièces de ce fichier dans `method-v2.ts` ; rien ici ne change
 * de comportement ni de message. Restent au format 1 : les méthodes fournies, les versions déjà publiées et les fichiers importés ;
 * tout brouillon s'écrit au format 2 (`core/domain/method-convert.ts`). Le seul endroit qui choisit le schéma qui juge une entrée
 * est le lecteur (`core/domain/method-reader.ts`).
 *
 * Une méthode décrit la configuration métier d'un projet : types d'objets, champs, workflows,
 * phases, vues et blocs de configuration propres aux modules. Aucune règle métier n'est codée
 * dans le noyau : le noyau ne connaît que les *capacités* décrites ici (catégories d'états,
 * traits, rôles de champs, conditions déclaratives).
 *
 * Règles d'évolution (docs/CONTRACTS.md) :
 * - changement additif et rétrocompatible : même formatVersion, entrée au journal du contrat ;
 * - changement incompatible : nouveau formatVersion + migration des définitions stockées.
 * La validation structurelle est ici (zod) ; la cohérence croisée est dans
 * `core/domain/method-validation.ts`.
 */
import { z } from 'zod';
import { blockSizeSchema } from './block-size';
import type { MethodDefinitionAny } from './method-v2';
import { projectChartSchema } from './report-widget';

export const METHOD_FORMAT = 'project-os/method' as const;
export const METHOD_FORMAT_VERSION = 1 as const;
/** Plus grand `formatVersion` lu par cette version du logiciel (SM-13). `METHOD_FORMAT_VERSION` reste 1 et veut dire « v1 ». */
export const METHOD_FORMAT_VERSION_MAX = 2 as const;

/** Clé technique : minuscules, chiffres, `_`, commence par une lettre. Stable dans le temps. */
export const KEY_PATTERN = /^[a-z][a-z0-9_]*$/;
/** Clé de méthode : peut contenir un espace de noms (`builtin.simple`, `user.ma_methode`). */
export const METHOD_KEY_PATTERN = /^[a-z][a-z0-9_]*(\.[a-z0-9_]+)*$/;
export const SEMVER_PATTERN = /^\d+\.\d+\.\d+$/;
/**
 * Colonne calculée par un module dans une vue (écarts EC-09, EC-16) : `<module>.<colonne>` (ex. `risks.level`).
 * Le module définit la règle ; la vue l'affiche (catalogue : `core/domain/view-columns.ts`).
 */
export const MODULE_COLUMN_PATTERN = /^[a-z][a-z0-9_]*\.[a-z][a-z0-9_]*$/;
/** Préfixe des références lisibles des objets (`A` → A-12). */
export const REF_PREFIX_PATTERN = /^[A-Z][A-Z0-9]{0,5}$/;

/** Clés réservées par le noyau, interdites comme clés de champ. */
export const RESERVED_FIELD_KEYS = ['id', 'ref', 'title', 'state', 'type', 'project', 'rev'] as const;

export const keySchema = z.string().regex(KEY_PATTERN, 'Clé invalide : minuscules, chiffres et « _ », commençant par une lettre.');
export const labelSchema = z.string().trim().min(1, 'Libellé obligatoire.').max(120);

/* ------------------------------------------------------------------ Champs */

export const FIELD_TYPES = [
  'text', // texte court (≤ 500 caractères)
  'longtext', // texte long (≤ 100 000 caractères)
  'number',
  'boolean',
  'date', // date civile AAAA-MM-JJ
  'enum', // une option parmi `options`
  'multienum', // plusieurs options parmi `options`
  'person', // v1 : nom libre ; deviendra une référence d'acteur avec UC-36
  'people', // plusieurs noms de fiches de personnes (D-613) ; jamais le responsable
  'reference', // identifiant d'un objet du même projet, du type `refType`
  'references', // plusieurs identifiants d'objets du même projet, du type `refType` (D-732)
  'file', // pièces jointes de l'élément, « identifiant/nom » (D-731) ; un élément seulement, jamais la fiche du projet
  'url',
] as const;
export type FieldType = (typeof FIELD_TYPES)[number];

/** Genres offerts depuis un projet (D-915) : ceux qui se remplissent sans autre réglage. Une référence ou un calcul se règle au Studio. */
export const QUICK_FIELD_TYPES = ['text', 'longtext', 'number', 'date', 'boolean', 'enum', 'multienum', 'person', 'people', 'url', 'file'] as const satisfies readonly FieldType[];
export type QuickFieldType = (typeof QUICK_FIELD_TYPES)[number];

export const OptionSchema = z.strictObject({
  key: keySchema,
  label: labelSchema,
  color: z.string().max(32).optional(),
  /** Option retirée du choix (D-595) : plus proposée à la saisie ; les éléments qui la portent la gardent et l'affichent. */
  retired: z.boolean().optional(),
  /** Liste dépendante (D-595) : options du champ `optionsFrom` pour lesquelles celle-ci est proposée ; absent : toujours proposée. */
  parents: z.array(keySchema).min(1).optional(),
});
export type OptionDef = z.infer<typeof OptionSchema>;

/**
 * Présentation et contrôle d'une valeur (D-595), selon le type du champ. Nombre : montant, pourcentage, note (entier de 0 à `max`,
 * 5 par défaut), avancement (0 à 100). Texte court : adresse électronique, téléphone. Absent : la valeur telle quelle.
 */
export const NUMBER_FORMATS = ['amount', 'percent', 'rating', 'progress'] as const;
export const TEXT_FORMATS = ['email', 'phone'] as const;
export const FIELD_FORMATS = [...NUMBER_FORMATS, ...TEXT_FORMATS] as const;
export type FieldFormat = (typeof FIELD_FORMATS)[number];

export const FieldDefSchema = z.strictObject({
  key: keySchema,
  label: labelSchema,
  type: z.enum(FIELD_TYPES),
  required: z.boolean().optional(),
  description: z.string().max(2000).optional(),
  /** Options pour `enum` et `multienum`. */
  options: z.array(OptionSchema).optional(),
  /** Type cible pour `reference` et `references`. */
  refType: keySchema.optional(),
  min: z.number().optional(),
  max: z.number().optional(),
  /** Champ « date » : aussi `today`, le jour de la création (D-1377, `startValue`). */
  defaultValue: z.unknown().optional(),
  /**
   * Champ calculé (UC-11) : valeur recalculée par le noyau à chaque écriture à partir des autres champs
   * de l'objet ; non saisissable. Types de champ calculables : number, text, date, boolean, enum.
   */
  formula: z.lazy(() => ExpressionSchema).optional(),
  /** Présentation de la valeur (D-595). */
  format: z.enum(FIELD_FORMATS).optional(),
  /** Unité écrite après un nombre (« € », « jours »), et nombre de décimales montrées (D-595). La valeur enregistrée n'est pas arrondie. */
  unit: z.string().trim().min(1).max(12).optional(),
  decimals: z.number().int().min(0).max(6).optional(),
  /**
   * Champ demandé seulement si la condition est vraie (D-595) : sinon ni montré, ni exigé. Une valeur déjà saisie n'est jamais
   * effacée : le champ reste montré tant qu'il est rempli. `title` et, pour un élément, `state` sont admis ; jamais `linked`.
   */
  visibleWhen: z.lazy(() => ConditionSchema).optional(),
  /** Champ obligatoire seulement si la condition est vraie (D-595), mêmes règles que `visibleWhen`. S'ajoute à `required`. */
  requiredWhen: z.lazy(() => ConditionSchema).optional(),
  /** Liste dépendante (D-595) : champ `enum` du même formulaire dont dépendent les options (`OptionDef.parents`). */
  optionsFrom: keySchema.optional(),
});
export type FieldDef = z.infer<typeof FieldDefSchema>;

/* -------------------------------------------------------------- Conditions */

export type Scalar = string | number | boolean | null;

/**
 * Condition déclarative, évaluée de façon déterministe (UC-10, UC-11).
 * `field` désigne une clé de champ, ou `title` / `state`.
 * `message` remplace le message d'explication par défaut en cas d'échec.
 */
export const COMPARE_OPS = ['eq', 'neq', 'gt', 'gte', 'lt', 'lte'] as const;
export type CompareOp = (typeof COMPARE_OPS)[number];

export type Condition =
  | { op: 'all'; conditions: Condition[]; message?: string }
  | { op: 'any'; conditions: Condition[]; message?: string }
  | { op: 'not'; condition: Condition; message?: string }
  | { op: 'filled'; field: string; message?: string }
  | { op: CompareOp; field: string; value: Scalar; message?: string }
  /** Comparaison entre deux champs (ex. échéance ≥ début). Faux si l'un des deux est vide. */
  | { op: CompareOp; field: string; otherField: string; message?: string }
  | { op: 'in'; field: string; values: Scalar[]; message?: string }
  /** Comparaison d'un calcul (D-1421) : « quantité × prix > 1 000 ». Faux si l'un des deux côtés ne donne rien. */
  | CalcCondition
  /** Objets liés à l'objet évalué (transitions seulement) : voir `LinkedCondition`. */
  | LinkedCondition;

export type CalcCondition = { op: 'compare'; left: Expression; sign: CompareOp; right: Expression; message?: string };

/**
 * Condition sur les objets liés à l'objet évalué (UC-10, fiche SCR-A1) : on compte les objets non supprimés de type
 * `typeKey` reliés à la source, dans les états `states` (tous les états si absent).
 * - `require: 'none'` : aucun tel objet ne doit exister ;
 * - `require: 'min'` : au moins `count` objets ;
 * - `require: 'filled'` : chacun doit avoir le champ `field` renseigné (`title` et `state` admis).
 * `via` dit comment ils sont reliés : `{ link }` = genre de lien de la table des liens (dans un sens ou l'autre) ;
 * `{ reference }` = champ `reference` de l'objet lié qui pointe vers la source. Aucune valeur n'est codée dans le noyau.
 * Dans `message`, `{n}` est remplacé par le nombre d'objets concernés.
 */
export type LinkedVia = { link: string } | { reference: string };
export type LinkedCondition = {
  op: 'linked';
  typeKey: string;
  via: LinkedVia;
  states?: string[];
  message?: string;
} & ({ require: 'none' } | { require: 'min'; count: number } | { require: 'filled'; field: string });

export const scalarSchema = z.union([z.string(), z.number(), z.boolean(), z.null()]);
export const fieldRefSchema = z.string().regex(/^[a-z][a-z0-9_]*$/);

const linkedBase = {
  op: z.literal('linked'),
  typeKey: keySchema,
  via: z.union([
    z.strictObject({ link: z.string().regex(/^[a-z][a-z0-9_]*(\.[a-z0-9_]+)?$/) }),
    z.strictObject({ reference: fieldRefSchema }),
  ]),
  states: z.array(keySchema).min(1).optional(),
  message: z.string().optional(),
};
function linkedSchemas() {
  return [
    z.strictObject({ ...linkedBase, require: z.literal('none') }),
    z.strictObject({ ...linkedBase, require: z.literal('min'), count: z.number().int().min(1).max(10000) }),
    z.strictObject({ ...linkedBase, require: z.literal('filled'), field: fieldRefSchema }),
  ] as const;
}

/**
 * Feuilles de condition (SM-13) : nommées et exportées pour que le « Si » d'une règle de la méthode (format 2, `method-v2.ts`)
 * les reprenne telles quelles ; `ConditionSchema` les reprend dans le même ordre (même union, mêmes messages).
 */
export const ConditionFilledSchema = z.strictObject({ op: z.literal('filled'), field: fieldRefSchema, message: z.string().optional() });
export const ConditionCompareValueSchema = z.strictObject({
  op: z.enum(['eq', 'neq', 'gt', 'gte', 'lt', 'lte']),
  field: fieldRefSchema,
  value: scalarSchema,
  message: z.string().optional(),
});
export const ConditionCompareFieldsSchema = z.strictObject({
  op: z.enum(['eq', 'neq', 'gt', 'gte', 'lt', 'lte']),
  field: fieldRefSchema,
  otherField: fieldRefSchema,
  message: z.string().optional(),
});
export const ConditionInSchema = z.strictObject({ op: z.literal('in'), field: fieldRefSchema, values: z.array(scalarSchema), message: z.string().optional() });

export const ConditionSchema: z.ZodType<Condition> = z.lazy(() =>
  z.union([
    z.strictObject({ op: z.literal('all'), conditions: z.array(ConditionSchema).min(1), message: z.string().optional() }),
    z.strictObject({ op: z.literal('any'), conditions: z.array(ConditionSchema).min(1), message: z.string().optional() }),
    z.strictObject({ op: z.literal('not'), condition: ConditionSchema, message: z.string().optional() }),
    ConditionFilledSchema,
    ConditionCompareValueSchema,
    ConditionCompareFieldsSchema,
    ConditionInSchema,
    z.strictObject({ op: z.literal('compare'), left: ExpressionSchema, sign: z.enum(COMPARE_OPS), right: ExpressionSchema, message: z.string().optional() }),
    ...linkedSchemas(),
  ]),
);

/* ------------------------------------------------------------- Expressions */

/** Calculs de D-1420 : leurs valeurs se suivent dans `args`, dans l'ordre où elles s'écrivent ; ici, combien il en faut au moins et au plus. */
export const CALC_ARGS = {
  /** Valeur absolue. */
  abs: [1, 1],
  /** Entier immédiatement inférieur : 2,7 donne 2 et −2,1 donne −3. */
  floor: [1, 1],
  /** Arrondi en s'éloignant de zéro : nombre, puis décimales (0 si absent). */
  round_up: [1, 2],
  /** Nombre, puis exposant. */
  pow: [2, 2],
  year: [1, 1],
  month: [1, 1],
  /** Texte, puis nombre de signes gardés au début (1 si absent). */
  left: [1, 2],
  /** Combien de ces valeurs sont remplies. */
  count_filled: [1, 100],
  /** Calcul, puis valeur prise quand il ne donne rien. */
  if_error: [2, 2],
  /** Jours du lundi au vendredi : début, fin (compris tous deux), puis « compter aussi les jours fériés » (non si absent). */
  workdays: [2, 3],
} as const satisfies Record<string, readonly [number, number]>;
export type CalcOp = keyof typeof CALC_ARGS;
export const CALC_OPS = Object.keys(CALC_ARGS) as [CalcOp, ...CalcOp[]];
export const isCalcOp = (op: string): op is CalcOp => Object.hasOwn(CALC_ARGS, op);

/**
 * Expression de calcul déclarative (UC-11) : aucune exécution de code, aucun accès à l'heure courante,
 * donc un résultat reproductible pour les mêmes données. Une valeur vide en entrée donne un résultat vide,
 * sauf pour `coalesce`, `if`, `if_error` et `count_filled`.
 */
export type Expression =
  | { value: Scalar }
  | { field: string }
  | { op: 'add' | 'sub' | 'mul' | 'div' | 'min' | 'max' | 'concat' | 'coalesce' | CalcOp; args: Expression[] }
  | { op: 'round'; arg: Expression; digits?: number }
  | { op: 'days_between'; from: Expression; to: Expression }
  | { op: 'add_days'; date: Expression; days: Expression }
  | { op: 'if'; condition: Condition; then: Expression; else: Expression }
  /** Correspondance d'une option (champ `enum`) vers une valeur, ex. probabilité « forte » → 3. */
  | { op: 'lookup'; field: string; table: Record<string, Scalar>; default?: Scalar };

export const ExpressionSchema: z.ZodType<Expression> = z.lazy(() =>
  z.union([
    z.strictObject({ value: scalarSchema }),
    z.strictObject({ field: fieldRefSchema }),
    z.strictObject({
      op: z.enum(['add', 'sub', 'mul', 'div', 'min', 'max', 'concat', 'coalesce']),
      args: z.array(ExpressionSchema).min(1),
    }),
    z
      .strictObject({ op: z.enum(CALC_OPS), args: z.array(ExpressionSchema) })
      .refine((e) => e.args.length >= CALC_ARGS[e.op][0] && e.args.length <= CALC_ARGS[e.op][1], 'Ce calcul n’a pas le bon nombre de valeurs.'),
    z.strictObject({ op: z.literal('round'), arg: ExpressionSchema, digits: z.number().int().min(0).max(6).optional() }),
    z.strictObject({ op: z.literal('days_between'), from: ExpressionSchema, to: ExpressionSchema }),
    z.strictObject({ op: z.literal('add_days'), date: ExpressionSchema, days: ExpressionSchema }),
    z.strictObject({ op: z.literal('if'), condition: ConditionSchema, then: ExpressionSchema, else: ExpressionSchema }),
    z.strictObject({
      op: z.literal('lookup'),
      field: fieldRefSchema,
      table: z.record(z.string(), scalarSchema),
      default: scalarSchema.optional(),
    }),
  ]),
);

/* --------------------------------------------------------------- Workflows */

/**
 * Catégorie d'état : seule sémantique connue du noyau. Elle permet aux vues et au cockpit
 * de raisonner (ouvert / terminé) sans connaître les libellés métier.
 */
export const STATE_CATEGORIES = ['todo', 'active', 'done', 'cancelled'] as const;
export type StateCategory = (typeof STATE_CATEGORIES)[number];

/** Place d'une case dans le dessin des statuts (D-686), en points depuis le coin du dessin. Sans effet sur les règles. */
const drawingPlaceSchema = z.strictObject({ x: z.number().int().min(0).max(4000), y: z.number().int().min(0).max(4000) });
export type DrawingPlace = z.infer<typeof drawingPlaceSchema>;

export const WorkflowStateSchema = z.strictObject({
  key: keySchema,
  label: labelSchema,
  category: z.enum(STATE_CATEGORIES),
  color: z.string().max(32).optional(),
  /** L'état signale un blocage (remonté par le cockpit, UC-15). Réservé à la catégorie `active` ou `todo`. */
  blocked: z.boolean().optional(),
  /** Ce qu'on fait dans ce statut, montré dans la fiche de l'élément (D-632). */
  description: z.string().max(500).optional(),
  /** Durée conseillée dans ce statut, en jours calendaires (D-632) : dépassée, elle est signalée ; rien n'est bloqué. */
  maxDays: z.number().int().min(1).max(3650).optional(),
  /** Champ « nombre » de la fiche du projet qui dit combien d'éléments ce statut doit garder au plus (D-1497) : limite de sa colonne au tableau, qui prévient sans bloquer. */
  limitField: keySchema.optional(),
  /** Place choisie à la main dans le dessin (D-686) ; absente : le dessin range la case. */
  at: drawingPlaceSchema.optional(),
});
export type WorkflowStateDef = z.infer<typeof WorkflowStateSchema>;

/** Information demandée au moment du changement de statut (D-596). `required` : le passage est refusé tant que le champ est vide. */
export const TransitionAskSchema = z.strictObject({ field: keySchema, required: z.boolean().optional() });
export type TransitionAsk = z.infer<typeof TransitionAskSchema>;

/**
 * Mise à jour faite par le changement de statut (D-596), dans la même écriture : une valeur choisie, la date du jour, la personne qui
 * change le statut, ou rien (champ vidé). `onlyIfEmpty` : seulement si le champ est vide (une date de début n'est pas réécrite).
 */
export const TRANSITION_EFFECTS = ['value', 'today', 'me', 'clear'] as const;
export const TransitionEffectSchema = z.strictObject({
  field: keySchema,
  to: z.enum(TRANSITION_EFFECTS),
  /** Valeur écrite, quand `to` vaut `value` ; absente sinon. */
  value: z.union([z.string(), z.number(), z.boolean(), z.array(z.string())]).optional(),
  onlyIfEmpty: z.boolean().optional(),
  /** Avec `today` seulement (D-633) : jours ajoutés à la date du jour. */
  days: z.number().int().min(1).max(3650).optional(),
});
export type TransitionEffect = z.infer<typeof TransitionEffectSchema>;

export const TransitionSchema = z.strictObject({
  /** États de départ, ou `*` pour tout état. */
  from: z.union([z.literal('*'), z.array(keySchema).min(1)]),
  to: keySchema,
  label: z.string().max(120).optional(),
  /** Toutes les conditions doivent être vraies pour autoriser la transition. */
  conditions: z.array(ConditionSchema).optional(),
  /** Exige un commentaire justifiant la transition (tracé dans l'historique). */
  commentRequired: z.boolean().optional(),
  /**
   * Autorise une dérogation lorsque les conditions échouent (UC-11) : la transition est alors possible
   * avec une justification obligatoire, tracée dans l'historique avec les conditions non remplies.
   */
  derogable: z.boolean().optional(),
  /**
   * Types d'objet auxquels la transition s'applique, dans un workflow partagé par plusieurs types (écart EC-11,
   * réponse D-B3). Absent : la transition vaut pour tous les types du workflow. Ses conditions ne peuvent alors
   * porter que sur les champs de ces types.
   */
  typeKeys: z.array(keySchema).min(1).optional(),
  /**
   * Champs demandés au passage (D-596). Une condition qui lit un champ demandé est jugée avec la réponse. Dans des statuts communs à
   * plusieurs types, un champ absent d'un type est ignoré pour lui.
   */
  ask: z.array(TransitionAskSchema).min(1).max(20).optional(),
  /** Champs mis à jour par le passage (D-596), après les conditions et avant les contrôles du type. */
  set: z.array(TransitionEffectSchema).min(1).max(20).optional(),
  /**
   * Rôles de projet à qui ce passage est réservé (D-631) ; un seul suffit. Refusé aux autres dans un projet partagé avec une équipe ;
   * sur un ordinateur seul, la personne décide toujours et le Journal le dit. `derogable` ouvre aussi ce passage, avec un motif.
   */
  roles: z.array(keySchema).min(1).max(20).optional(),
  /** Le passage revient à une autre personne que celle du changement de statut précédent, ou de la création (D-631) ; même règle. */
  otherPerson: z.literal(true).optional(),
});
export type TransitionDef = z.infer<typeof TransitionSchema>;

export const WorkflowSchema = z.strictObject({
  key: keySchema,
  label: labelSchema,
  initial: keySchema,
  states: z.array(WorkflowStateSchema).min(1),
  /** Absent : toutes les transitions entre états distincts sont libres. */
  transitions: z.array(TransitionSchema).optional(),
  /** Place de la case « Tout statut » dans le dessin (D-686). */
  anyAt: drawingPlaceSchema.optional(),
});
export type WorkflowDef = z.infer<typeof WorkflowSchema>;

/* ------------------------------------------------------------ Types d'objet */

/**
 * Traits : capacités transverses reconnues par le noyau et les modules.
 * Un trait ne fixe ni libellé ni statut : il indique seulement à quel usage le type participe.
 */
export const TRAITS = [
  'action', // tâche/action suivie dans les vues de pilotage et les réunions
  'decision', // décision enregistrée dans un registre
  'meeting', // réunion (module Réunions)
  'risk', // réservé : module Risques (UC-17)
  'milestone', // réservé : jalons (UC-20)
  'deliverable', // réservé : livrables (UC-09)
  'change', // réservé : demandes de changement (UC-19)
  'cost', // réservé : lignes budgétaires (UC-18)
  'document', // document géré (module Documents, UC-23 à UC-28) : le statut documentaire est son workflow
] as const;
export type Trait = (typeof TRAITS)[number];

/**
 * Rôles de champs : indiquent aux vues génériques quel champ utiliser.
 * - start / due : période d'exécution (planning) ; date : date ponctuelle (calendrier) ;
 * - assignee : responsable ; priority : champ `enum` de priorité ; description : texte principal.
 */
export const RolesSchema = z.strictObject({
  start: keySchema.optional(),
  due: keySchema.optional(),
  date: keySchema.optional(),
  assignee: keySchema.optional(),
  priority: keySchema.optional(),
  description: keySchema.optional(),
});
export type RolesDef = z.infer<typeof RolesSchema>;
export type RoleKey = keyof RolesDef;

/** Contrôle de cohérence d'un objet (UC-11) : bloquant (`error`) ou simple alerte (`warning`). */
export const RuleSchema = z.strictObject({
  key: keySchema,
  /** Condition qui doit être VRAIE pour que l'objet soit conforme. */
  condition: ConditionSchema,
  severity: z.enum(['error', 'warning']),
  message: z.string().trim().min(1).max(500),
});
export type RuleDef = z.infer<typeof RuleSchema>;

/**
 * Section du formulaire d'un type (UC-08) : regroupe des champs sous un intitulé, dans l'ordre donné. Les champs
 * non cités restent affichés dans une section finale « Autres informations » : rien n'est masqué par la mise en
 * page (la visibilité selon les droits relève de UC-36).
 */
export const FormSectionSchema = z.strictObject({
  key: keySchema,
  label: labelSchema,
  description: z.string().max(500).optional(),
  fields: z.array(keySchema).min(1),
  /** Section repliée à l'ouverture de la fiche (champs secondaires) ; dépliée si elle contient une erreur. */
  collapsed: z.boolean().optional(),
});
export type FormSectionDef = z.infer<typeof FormSectionSchema>;

export const FormLayoutSchema = z.strictObject({ sections: z.array(FormSectionSchema).min(1) });
export type FormLayoutDef = z.infer<typeof FormLayoutSchema>;

/**
 * Total d'un type (D-611) : nombre, somme, moyenne, plus petite ou plus grande valeur, part terminée, sur les éléments reliés à chacun de ses
 * éléments. Calculé à la lecture, jamais écrit dans l'élément. Colonne de vue : `rollup.<clé>`.
 */
/**
 * Période d'une vue (D-612), comptée depuis le jour où on la regarde : `past` (avant aujourd'hui), `today`, `next` (d'aujourd'hui à N jours),
 * `until` (`next`, retards compris), `last` (les N derniers jours, aujourd'hui compris). Hors de `Condition`, qui ne lit jamais l'horloge.
 */
export const VIEW_PERIODS = ['past', 'today', 'next', 'until', 'last'] as const;
export type ViewPeriodKind = (typeof VIEW_PERIODS)[number];
export const VIEW_PERIOD_MAX_DAYS = 3650;
export const ViewPeriodSchema = z.discriminatedUnion('when', [
  z.strictObject({ field: keySchema, when: z.enum(['past', 'today']) }),
  z.strictObject({ field: keySchema, when: z.enum(['next', 'until', 'last']), days: z.number().int().min(1).max(VIEW_PERIOD_MAX_DAYS) }),
]);
export type ViewPeriod = z.infer<typeof ViewPeriodSchema>;

export const ROLLUP_OPS = ['count', 'sum', 'avg', 'min', 'max', 'done'] as const;
export type RollupOp = (typeof ROLLUP_OPS)[number];
/** Totaux d'un type : ils se lisent ensemble dans la fiche (une demande de `projects.columnValues`). */
export const ROLLUPS_MAX = 20;

export const RollupSchema = z.strictObject({
  key: keySchema,
  label: labelSchema,
  /** Type des éléments comptés. */
  typeKey: keySchema,
  /** Comment ils sont reliés : sous-éléments directs, lien entre les deux fiches (dans un sens ou l'autre), ou leur champ référence. */
  via: z.union([z.literal('children'), z.literal('links'), z.strictObject({ reference: fieldRefSchema })]),
  op: z.enum(ROLLUP_OPS),
  /** Champ lu, pour `sum` et `avg` (nombre), `min` et `max` (nombre ou date). */
  field: fieldRefSchema.optional(),
  /** Seulement les éléments qui remplissent la condition (leurs champs, `title`, `state`) ; jamais `linked`. */
  where: z.lazy(() => ConditionSchema).optional(),
});
export type RollupDef = z.infer<typeof RollupSchema>;

export const ObjectTypeSchema = z.strictObject({
  key: keySchema,
  label: labelSchema,
  pluralLabel: labelSchema,
  description: z.string().max(2000).optional(),
  refPrefix: z.string().regex(REF_PREFIX_PATTERN, 'Préfixe : 1 à 6 majuscules/chiffres, commençant par une lettre.'),
  titleLabel: z.string().max(120).optional(),
  traits: z.array(z.enum(TRAITS)),
  fields: z.array(FieldDefSchema),
  workflow: keySchema.optional(),
  roles: RolesSchema.optional(),
  /** Contrôles de cohérence évalués à chaque écriture (erreurs) et à l'affichage (alertes). */
  rules: z.array(RuleSchema).optional(),
  /** Mise en page du formulaire (UC-08) ; absente : champs dans l'ordre de `fields`. */
  form: FormLayoutSchema.optional(),
  /** Totaux sur les éléments liés (D-611). */
  rollups: z.array(RollupSchema).max(ROLLUPS_MAX).optional(),
});
export type ObjectTypeDef = z.infer<typeof ObjectTypeSchema>;

/* ------------------------------------------------------------------ Phases */

/**
 * Prérequis contrôlé automatiquement avant une décision de jalon (UC-20) ou de clôture (UC-22).
 * - `all_items` : tous les objets des types cités (de la phase ou du projet) satisfont la condition ;
 * - `min_items` : au moins `min` objets des types cités (satisfaisant la condition si elle est donnée) ;
 * - `project`   : les champs de la fiche projet satisfont la condition.
 * Les conditions peuvent utiliser le pseudo-champ `category` (catégorie de l'état : todo, active, done, cancelled).
 */
export const PhaseCheckSchema = z.union([
  z.strictObject({
    kind: z.literal('all_items'),
    typeKeys: z.array(keySchema).min(1),
    scope: z.enum(['phase', 'project']),
    condition: ConditionSchema,
    message: z.string().trim().min(1).max(500),
  }),
  z.strictObject({
    kind: z.literal('min_items'),
    typeKeys: z.array(keySchema).min(1),
    scope: z.enum(['phase', 'project']),
    min: z.number().int().min(1),
    condition: ConditionSchema.optional(),
    message: z.string().trim().min(1).max(500),
  }),
  z.strictObject({ kind: z.literal('project'), condition: ConditionSchema, message: z.string().trim().min(1).max(500) }),
]);
export type PhaseCheck = z.infer<typeof PhaseCheckSchema>;

/**
 * Rôle de projet déclaré par une méthode (UC-09, `UC09.roles`, ADR-R7) : distinct des rôles de champs (`RolesSchema`)
 * et des rôles d'espace (droits, chantier K). Information seulement : attribué dans chaque projet à une personne
 * nommée ; ne donne ni ne retire aucun droit.
 */
export const ProjectRoleSchema = z.strictObject({
  key: keySchema,
  label: labelSchema,
  description: z.string().max(2000).optional(),
});
export type ProjectRoleDef = z.infer<typeof ProjectRoleSchema>;

/** Approbation d'un jalon (mandat D-288, EXT-A-4) : absente = `indicative`. */
export const MILESTONE_APPROVALS = ['indicative', 'reserved'] as const;
export type MilestoneApproval = (typeof MILESTONE_APPROVALS)[number];

/** Jalon de décision : prérequis contrôlés, puis décision humaine obligatoire (D-08, UC-20). */
export const MilestoneSchema = z.strictObject({
  label: z.string().trim().min(1).max(120).optional(),
  checks: z.array(PhaseCheckSchema),
  /** Autorise le passage par dérogation motivée quand des prérequis ne sont pas remplis. */
  derogable: z.boolean().optional(),
  /**
   * Rôle de projet qui décide de ce jalon (`projectRoles`, ADR-R7). Information seulement (décideur attendu, écart tracé), sauf si
   * l'auteur réserve l'approbation au rôle (`approval: 'reserved'`, mandat D-288, D-289 Q3) : ce rôle devient alors une condition.
   */
  deciderRole: keySchema.optional(),
  /**
   * Approbation du jalon (mandat D-288, EXT-A-4). Absente ou `indicative` : le rôle décideur est une information (ADR-R7 § 4), comme
   * avant. `reserved` : en espace d'équipe, seul le compte attribué au rôle décideur, ou à un rôle délégataire prévu ici, valide ou
   * passe par exception justifiée ; le refus de passage reste ouvert à qui a le droit de décider ; sur un poste seul, la personne du
   * poste décide (D-289 Q4). Exige `deciderRole`. Le Studio n'écrit jamais `indicative` (il retire le membre).
   */
  approval: z.enum(MILESTONE_APPROVALS).optional(),
  /**
   * Rôles délégataires prévus par la méthode (mandat D-288, EXT-A-7) : leur compte attribué décide à la place du titulaire, avec un
   * motif, sans dates (la délégation datée relève d'une autre tranche). Seulement avec `approval: 'reserved'` ; clés de
   * `projectRoles`, distinctes du rôle décideur et entre elles ; jamais une liste vide.
   */
  delegateRoles: z.array(keySchema).optional(),
  /**
   * Blocage strict du décideur (D-770) : toute décision du jalon (refus et exception compris) est refusée à qui ne tient pas le rôle
   * décideur, sauf délégataire pendant une absence déclarée, ou décision reçue inscrite par la personne responsable (D-771). Seulement
   * avec `approval: 'reserved'` ; absent : la décision d'une autre personne est notée, comme avant. Jamais écrit à `false`.
   */
  strict: z.literal(true).optional(),
});
export type MilestoneDef = z.infer<typeof MilestoneSchema>;

/** Phase exécutée par le noyau (UC-09) : une seule phase courante, sortie par décision de jalon. */
export const PhaseSchema = z.strictObject({
  key: keySchema,
  label: labelSchema,
  description: z.string().max(2000).optional(),
  /** Types d'objets attendus dans la phase (livrables, activités) : proposés et suivis dans la phase. */
  deliverableTypes: z.array(keySchema).optional(),
  /** Jalon de sortie de la phase. Absent : passage par simple décision humaine sans prérequis. */
  exit: MilestoneSchema.optional(),
  /**
   * Durée indicative de la phase, en jours calendaires (décision R-11, écart EC-38) : sert seulement à suggérer la
   * date prévue de son jalon de sortie. Chaque projet garde sa date libre ; rien n'est appliqué sans action de
   * l'utilisateur.
   */
  suggestedDurationDays: z.number().int().min(1).max(3650).optional(),
  /** Rôle de projet qui pilote la phase (`projectRoles`, ADR-R7) : information, jamais une condition. */
  ownerRole: keySchema.optional(),
  /**
   * Date de la fiche du projet que le jalon de sortie reprend (D-1376) : posée à la création, puis suivie tant que personne n'a choisi une
   * autre date pour ce jalon.
   */
  endField: keySchema.optional(),
});
export type PhaseDef = z.infer<typeof PhaseSchema>;

/* ------------------------------------------------------------------- Vues */

export const VIEW_KINDS = ['list', 'kanban', 'timeline', 'calendar', 'gallery'] as const;
export type ViewKind = (typeof VIEW_KINDS)[number];

export const ViewSchema = z.strictObject({
  key: keySchema,
  label: labelSchema,
  kind: z.enum(VIEW_KINDS),
  typeKeys: z.array(keySchema).min(1),
  /**
   * Liste : colonnes (clés de champ, `ref`, `title`, `state`, `phase`, ou colonne calculée par un module
   * `<module>.<colonne>`, écarts EC-09 et EC-16). Galerie : informations écrites sous l'image.
   */
  columns: z
    .array(
      z.string().refine((c) => KEY_PATTERN.test(c) || MODULE_COLUMN_PATTERN.test(c), {
        message: 'Colonne invalide : clé de champ, ou « module.colonne » pour une colonne calculée par un module.',
      }),
    )
    .optional(),
  /**
   * Départ de la vue (D-597) : ce qu'elle montre, son tri, son regroupement. Une présentation : aucun élément n'est changé, et la personne
   * peut toujours choisir autrement. `showWhen` : champs des types de la vue, `title` et `state` ; jamais `linked`.
   */
  showWhen: z.lazy(() => ConditionSchema).optional(),
  /** Seulement les éléments dont cette date tombe dans la période (D-612) ; s'ajoute à `showWhen`. */
  showPeriod: ViewPeriodSchema.optional(),
  /** Liste : colonne de tri à la première ouverture. */
  sort: z.strictObject({ key: z.string().min(1).max(120), dir: z.enum(['asc', 'desc']) }).optional(),
  /** Liste : groupes (`state`, `due`, `phase`, `field:<clé>`). Kanban : lignes (`person`, `priority`, `due`, `type`, `phase`, `field:<clé>`). */
  groupBy: z.string().min(1).max(120).optional(),
  /** Liste : éléments terminés ou annulés cachés à la première ouverture. */
  hideClosed: z.boolean().optional(),
  /** Galerie (D-734) : champ « Fichier ou image » dont la première image illustre la fiche ; absent : premier champ de ce genre, puis couverture, puis première image jointe. */
  imageField: keySchema.optional(),
});
export type ViewDef = z.infer<typeof ViewSchema>;

/* --------------------------------------------------------- Tableau de bord */

/** Encarts fixes du tableau de bord d'un projet (UC-15), calculés par le noyau à partir des données réelles. */
export const DASHBOARD_BUILTIN_CARDS = [
  'avancement',
  'prochaine-action',
  'prochaine-reunion',
  'prochain-jalon',
  'retards',
  'a-venir',
  'blocages',
  'decisions',
  'alertes',
  'propositions',
  'activite',
] as const;
export type DashboardBuiltinCard = (typeof DASHBOARD_BUILTIN_CARDS)[number];

/**
 * Encart d'un tableau de bord composé par la méthode (UC-08, écart EC-13) : encart fixe du noyau (`builtin`), encart
 * d'un module (`module`, clé de l'encart : `risks`, `finance`, `documents`) ou liste des éléments d'une vue de la
 * méthode (`view`), filtrés par catégorie d'état (éléments ouverts par défaut), ou graphique des éléments du projet (`chart`, D-701).
 * `size` : place prise sur la page ; absente, celle de l'application (`defaultCardSize`).
 */
export const DashboardCardSchema = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('builtin'), key: z.enum(DASHBOARD_BUILTIN_CARDS), size: blockSizeSchema.optional() }),
  z.strictObject({ kind: z.literal('module'), key: keySchema, size: blockSizeSchema.optional() }),
  z.strictObject({
    kind: z.literal('view'),
    view: keySchema,
    /** Titre de l'encart ; absent : libellé de la vue. */
    label: labelSchema.optional(),
    /** Catégories d'état retenues ; absentes : éléments ouverts (à faire, en cours, sans workflow). */
    categories: z.array(z.enum(STATE_CATEGORIES)).min(1).optional(),
    /** Nombre maximal d'éléments listés (6 par défaut) ; le total est toujours indiqué. */
    limit: z.number().int().min(1).max(20).optional(),
    size: blockSizeSchema.optional(),
  }),
  z.strictObject({ kind: z.literal('chart'), chart: projectChartSchema, size: blockSizeSchema.optional() }),
]);
export type DashboardCardDef = z.infer<typeof DashboardCardSchema>;

/**
 * Tableau de bord composé par la méthode (UC-08, écart EC-13) : encarts dans l'ordre d'affichage. Absent : tableau
 * de bord par défaut (encarts fixes, puis encarts des modules). Présentation seulement : aucune donnée n'en dépend.
 */
export const DASHBOARD_CARDS_MAX = 30;
export const DashboardSchema = z.strictObject({
  cards: z.array(DashboardCardSchema).min(1).max(DASHBOARD_CARDS_MAX),
});
export type DashboardDef = z.infer<typeof DashboardSchema>;

/* ----------------------------------------------------------------- Méthode */

export const MethodDefinitionSchema = z.strictObject({
  format: z.literal(METHOD_FORMAT),
  formatVersion: z.literal(METHOD_FORMAT_VERSION),
  key: z.string().regex(METHOD_KEY_PATTERN, 'Clé de méthode invalide.'),
  version: z.string().regex(SEMVER_PATTERN, 'Version attendue au format MAJEUR.MINEUR.CORRECTIF.'),
  name: labelSchema,
  description: z.string().max(5000),
  /** Champs supplémentaires de la fiche projet. */
  projectFields: z.array(FieldDefSchema),
  /**
   * Mise en page de la fiche projet (UC-08, écart EC-10, réponse D-B1) : sections sur les champs de projet, même
   * forme que `ObjectTypeDef.form`. Absente : champs dans l'ordre de `projectFields`. Présentation seulement.
   */
  projectForm: FormLayoutSchema.optional(),
  /**
   * Contrôles de cohérence de la fiche projet (audit du 2026-12-16, FUN-N27) : même forme que `ObjectTypeDef.rules`, sur les champs de
   * `projectFields` (et `title` = nom du projet). Les erreurs refusent la création et l'enregistrement de la fiche ; les alertes sont
   * montrées sur la fiche. Absents : aucun contrôle.
   */
  projectRules: z.array(RuleSchema).optional(),
  objectTypes: z.array(ObjectTypeSchema),
  workflows: z.array(WorkflowSchema),
  phases: z.array(PhaseSchema),
  /** Rôles de projet (UC-09, ADR-R7) référencés par les phases et les jalons ; absents : aucun rôle. */
  projectRoles: z.array(ProjectRoleSchema).optional(),
  views: z.array(ViewSchema),
  /** Tableau de bord du projet composé par la méthode (UC-08, écart EC-13) ; absent : tableau de bord par défaut. */
  dashboard: DashboardSchema.optional(),
  /** Jalon de clôture du projet (UC-22). Absent : clôture par simple décision humaine. */
  closure: MilestoneSchema.optional(),
  /**
   * Blocs de configuration propres aux modules, indexés par identifiant de module
   * (`meetings`, `documents`…). Chaque module valide son propre bloc.
   */
  modules: z.record(z.string(), z.unknown()).optional(),
});
/** Forme exacte d'une définition au format 1 (ce que le schéma ci-dessus accepte). */
export type MethodDefinitionV1 = z.infer<typeof MethodDefinitionSchema>;
/**
 * Définition de méthode, format 1 ou 2 (SM-13) : UN seul type structurel — la forme du format 2, dont tout membre neuf est
 * facultatif, avec `formatVersion` 1 ou 2. Une v1 y est assignable telle quelle. Les formes exactes sont `MethodDefinitionV1`
 * (ci-dessus) et `MethodDefinitionV2` (`method-v2.ts`) ; l'union est au schéma, par le lecteur.
 */
export type MethodDefinition = MethodDefinitionAny;

/* ------------------------------------------------------- Éléments de départ */

/**
 * Éléments de départ d'une méthode (décision Q-STU-4, tranche de contrat `stu-C1`, option A de la réponse de la
 * coordination du 2026-10-23) : bloc `modules.starter`. Identifiant RÉSERVÉ : aucun module ne doit s'appeler `starter`
 * (garde par essai, `tests/unit/stu-starter.test.ts`). Ce bloc n'appartient à aucun module : son contrôle est une fonction
 * du noyau (`core/studio/starter-items.ts`), appelée par le Studio et, à partir de la tranche `stu-T7`, à l'import et à la
 * publication (exception à « chaque module valide son propre bloc », inscrite au journal des contrats).
 *
 * Proposés à la création d'un projet, chacun coché ou non par défaut, décochables : rien n'est créé sans la personne
 * (D-03, R-06). L'ordre du tableau est l'ordre proposé et l'ordre de création (références A-1, A-2…). Exemples
 * modifiables, jamais une règle du noyau.
 *
 * Évolution : une version future ne peut ajouter que des propriétés FACULTATIVES qu'une version présente peut ignorer sans
 * danger (une installation plus ancienne les conserve et les ignore). Une propriété qui changerait le sens d'un élément
 * (état, condition, lien) exige un marqueur de format dans le bloc. On écrit avec les schémas stricts ; on lit avec les
 * schémas ouverts, élément par élément.
 */
export const STARTER_MODULE_ID = 'starter' as const;

const starterItemShape = {
  /** Identifiant stable de l'élément de départ, unique dans le bloc (suivi entre versions de la méthode, provenance). */
  key: keySchema,
  /** Type de l'élément à créer (clé d'un type de la méthode). */
  typeKey: keySchema,
  title: z.string().trim().min(1, 'Titre obligatoire.').max(200, 'Titre trop long (200 caractères au plus).'),
  /** Phase de rattachement (clé d'une phase) ; `null` : élément transverse, sans phase ; absente : phase courante. */
  phase: keySchema.nullable().optional(),
  /**
   * Valeurs d'exemple. Jamais de personne, de date, de référence ni de champ calculé : une personne ou une date
   * obligatoire du type est demandée à la création du projet.
   */
  fields: z.record(keySchema, z.unknown()).optional(),
  /** Coché par défaut dans la liste proposée (vrai si absent). */
  checked: z.boolean().optional(),
  /** Type de réunion (`modules.meetings`) d'un élément de trait `meeting` ; absent : premier type de la méthode. */
  meetingType: keySchema.optional(),
  /** Explication montrée à la personne qui crée le projet. */
  description: z.string().max(2000, 'Explication trop longue (2 000 caractères au plus).').optional(),
};

/** Schéma d'écriture (bibliothèque, Studio) : toute propriété inconnue est une erreur (faute de frappe). */
export const StarterItemSchema = z.strictObject(starterItemShape);
export type StarterItemDef = z.infer<typeof StarterItemSchema>;

export const StarterBlockSchema = z.strictObject({
  items: z.array(StarterItemSchema).min(1, 'Au moins un élément de départ.').max(50, 'Cinquante éléments de départ au plus.'),
});
export type StarterBlockDef = z.infer<typeof StarterBlockSchema>;

/** Schémas de lecture : les propriétés d'une version future sont acceptées et conservées. */
export const StarterItemReadSchema = z.looseObject(starterItemShape);
export const StarterBlockReadSchema = z.looseObject({ items: z.array(z.unknown()) });

/** Statut d'une version de méthode stockée dans un espace. */
export const METHOD_STATUSES = ['draft', 'published', 'deprecated'] as const;
export type MethodStatus = (typeof METHOD_STATUSES)[number];

export type MethodOrigin = 'builtin' | 'user' | 'imported';
