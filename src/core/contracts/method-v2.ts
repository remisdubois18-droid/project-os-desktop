/**
 * CONTRAT PARTAGÉ — Définition de méthode au format 2 (« project-os/method », formatVersion 2 ; SM-13, ADR-0019).
 *
 * Le format 2 est FACULTATIF et bâti PAR EXTENSION des pièces du format 1 (`method.ts`) : aucune pièce n'est recopiée, les
 * messages des parties communes sont donc les mêmes. Tout membre neuf est facultatif ; une v1 dont seul `formatVersion` vaut 2
 * est une v2 valide, interprétée à l'identique : c'est ce qui rend la conversion sans perte. Tout brouillon s'écrit au format 2
 * (`core/domain/method-convert.ts`, STU-05) ; le lecteur (`core/domain/method-reader.ts`) choisit le schéma qui juge une entrée.
 *
 * Règles du format :
 * - objets STRICTS (une clé inconnue n'est jamais ignorée en silence) ; aucune donnée de présentation, aucune coordonnée ;
 * - AUCUNE borne de taille ici : les bornes vivent à l'écriture (`method-validation.ts`, `METHOD_WRITE_LIMITS`), une version
 *   enregistrée reste toujours lisible ;
 * - deux niveaux de point seulement (D-139 Q-VALIDATIONS) : « pour information » (`info`) et « obligatoire » (`required`) ;
 *   l'exception justifiée (`derogable`) reste un réglage de chaque point ; une sortie d'étape et la clôture sont toujours
 *   « obligatoires » ;
 * - `at_least` et `point` n'existent que dans le « Si » d'une règle de la méthode (comme `linked` dans les transitions) : le
 *   schéma v1 des conditions (transitions, prérequis, contrôles, formules) n'est pas élargi ;
 * - ARB-I-07 : un point n'est visé que par « est ajouté » (`include`) ou « est retiré » (`exclude`), et jamais s'il est lu par
 *   une condition de règle (ce dernier contrôle appartient à la liste « à vérifier » de SM-24, pas à ce schéma) ;
 * - identifiants (`id`) : opaques, conformes à `KEY_PATTERN`, 64 signes au plus, uniques dans toute la méthode tous genres
 *   confondus (contrôle croisé), jamais tirés d'un libellé (`core/studio/ids.ts`).
 *
 * PROVISOIRE jusqu'à SM-34 (ARB-R-11) : le format 2 reste révisable ; aucune version v2 n'est publiée dans un espace réel avant
 * la livraison. Ce lot fixe la FORME ; aucune règle d'exécution d'un membre neuf n'est portée par le moteur ici.
 */
import { z } from 'zod';
import {
  ConditionCompareFieldsSchema,
  ConditionCompareValueSchema,
  ConditionFilledSchema,
  ConditionInSchema,
  MethodDefinitionSchema,
  MilestoneSchema,
  PhaseCheckSchema,
  PhaseSchema,
  WorkflowStateSchema,
  fieldRefSchema,
  keySchema,
  labelSchema,
} from './method';

export const METHOD_FORMAT_VERSION_V2 = 2 as const;

/* ------------------------------------------------------------ Identifiants */

/** Longueur maximale d'un identifiant d'élément de méthode. */
export const METHOD_ELEMENT_ID_MAX = 64;
/**
 * Identifiant d'un élément neuf (document ou réunion attendus, point, règle de la méthode, catégorie, prérequis). C'est aussi
 * la forme des ajouts d'API réservés aux lots suivants (ADR-0019, tableau « Ajouts réservés » : `pointKey`, `methodElement`).
 */
export const MethodElementIdSchema = keySchema.max(METHOD_ELEMENT_ID_MAX, 'Identifiant trop long (64 signes au plus).');

/* ------------------------------------------------- Points de validation */

/** Niveaux d'un point de validation (D-139 Q-VALIDATIONS) : « pour information », « obligatoire ». */
export const POINT_LEVELS = ['info', 'required'] as const;
export type PointLevel = (typeof POINT_LEVELS)[number];

const [allItemsCheck, minItemsCheck, projectCheck] = PhaseCheckSchema.options;
const checkId = { id: MethodElementIdSchema.optional() };
/** Prérequis : celui du format 1, plus un identifiant facultatif. */
export const PhaseCheckV2Schema = z.union([allItemsCheck.extend(checkId), minItemsCheck.extend(checkId), projectCheck.extend(checkId)]);
export type PhaseCheckV2 = z.infer<typeof PhaseCheckV2Schema>;

const pointShape = {
  id: MethodElementIdSchema.optional(),
  description: z.string().max(2000).optional(),
  checks: z.array(PhaseCheckV2Schema),
  /** Le point s'applique d'office (vrai si absent) ; faux : il n'apparaît que si une règle de la méthode l'ajoute. */
  appliesByDefault: z.boolean().optional(),
};

/**
 * Sortie d'étape ou clôture : le jalon du format 1, plus `id`, `description`, `appliesByDefault` et `level`. Toujours
 * « obligatoire » : `level` absent ou `required` ; `info` est refusé.
 */
export const ExitPointSchema = MilestoneSchema.extend({
  ...pointShape,
  level: z.literal('required', 'Une sortie d’étape et la clôture sont toujours « obligatoires ».').optional(),
});
export type ExitPoint = z.infer<typeof ExitPointSchema>;

/** Point de validation d'une étape (`points[]`) : identifiant, libellé et niveau requis. */
export const StepPointSchema = MilestoneSchema.extend({
  ...pointShape,
  id: MethodElementIdSchema,
  label: labelSchema,
  level: z.enum(POINT_LEVELS),
});
export type StepPoint = z.infer<typeof StepPointSchema>;

/** Étape : celle du format 1, plus une couleur (même forme que celle d'un état) et ses points de validation. */
export const PhaseV2Schema = PhaseSchema.extend({
  color: WorkflowStateSchema.shape.color,
  exit: ExitPointSchema.optional(),
  points: z.array(StepPointSchema).optional(),
});
export type PhaseV2 = z.infer<typeof PhaseV2Schema>;

/* ------------------------------------------ Documents et réunions attendus */

export const OBLIGATIONS = ['required', 'optional'] as const;
export type Obligation = (typeof OBLIGATIONS)[number];

export const DeliverableCategorySchema = z.strictObject({ id: MethodElementIdSchema, label: labelSchema });
export type DeliverableCategory = z.infer<typeof DeliverableCategorySchema>;

/**
 * Preuve exigée au jalon (mandat D-288, lot 2 point 4 ; L2.4-a) : membre FACULTATIF d'un document attendu. Absent, ou niveau
 * `state` : « déclaration simple », le comportement d'avant (l'élément qui porte le document est à un état de catégorie « fait »,
 * D-139 Q-FOURNI). Chaque niveau ajoute une exigence au précédent :
 * - `file` (pièce obligatoire) : au moins une version de document déposée sur cet élément ;
 * - `version` (version identifiée) : une version validée (version en place au passage à « fait », D-Q6), sans version plus récente
 *   à examiner ; la version qui fait preuve est dite et gardée avec la décision ;
 * - `visa` (visas nominatifs) : la version identifiée (une version validée ; avec `visaOf: current`, aucune version plus récente à
 *   examiner) et, sur la version visée (`visaOf` : `current` = version courante, valeur par défaut ; `validated` = version validée,
 *   une version plus récente n'y change rien), un visa favorable ou favorable avec réserves, posé ou reçu et inscrit, de la personne
 *   attribuée à chacun des rôles de projet `visaRoles`. Le circuit de visa ne bloque toujours rien : c'est le contrôle du jalon,
 *   choisi ici, qui le lit.
 * Le membre n'agit que dans une version de méthode qui le porte : une version déjà publiée ne change pas.
 */
export const EVIDENCE_LEVELS = ['state', 'file', 'version', 'visa'] as const;
export type EvidenceLevel = (typeof EVIDENCE_LEVELS)[number];
export const VISA_TARGETS = ['current', 'validated'] as const;
export type VisaTarget = (typeof VISA_TARGETS)[number];
/**
 * Visa « Favorable avec réserves » (mandat D-288, tranche j2b ; D-291, Q14) : `accepted` (valeur par défaut, membre absent) — il fait
 * preuve, comme avant ; `excluded` — l'auteur de la méthode demande un visa favorable sans réserve. Niveau `visa` seulement.
 */
export const RESERVES_RULES = ['accepted', 'excluded'] as const;
export type ReservesRule = (typeof RESERVES_RULES)[number];
export const DeliverableEvidenceSchema = z.strictObject({
  level: z.enum(EVIDENCE_LEVELS),
  /** Rôles de projet (`projectRoles`) dont la personne attribuée doit viser ; niveau `visa` seulement. */
  visaRoles: z.array(keySchema).optional(),
  visaOf: z.enum(VISA_TARGETS).optional(),
  /** Visa avec réserves accepté (absent) ou exclu ; niveau `visa` seulement (mandat D-288, j2b ; ajout). */
  reserves: z.enum(RESERVES_RULES).optional(),
});
export type DeliverableEvidence = z.infer<typeof DeliverableEvidenceSchema>;

/**
 * Création d'office dans le projet (D-767) : `start`, au début de l'étape (de la dernière étape pour la fin du projet) ; `required`, seulement
 * quand l'élément est obligatoire. Membre absent : une personne le crée à la main, comme avant.
 */
export const AUTO_MOMENTS = ['start', 'required'] as const;
export type AutoMoment = (typeof AUTO_MOMENTS)[number];
/** Jours de travail entre la création d'office d'une réunion et sa date proposée. */
export const AUTO_AFTER_MAX = 250;

/** Document attendu. `phase` est REQUIS : une clé d'étape, ou `null` (vérifié à la clôture). */
export const DeliverableSchema = z.strictObject({
  id: MethodElementIdSchema,
  label: labelSchema,
  description: z.string().max(2000).optional(),
  phase: keySchema.nullable(),
  /** Point de validation (de la même étape) qui le demande. */
  point: MethodElementIdSchema.optional(),
  category: MethodElementIdSchema.optional(),
  /** Sorte d'élément qui porte le document. */
  typeKey: keySchema,
  obligation: z.enum(OBLIGATIONS),
  appliesByDefault: z.boolean().optional(),
  /** Preuve exigée au jalon (mandat D-288, L2.4-a) ; absente : déclaration simple, comme avant. */
  evidence: DeliverableEvidenceSchema.optional(),
  /** Créé d'office dans le projet (D-767) ; absent : à la main. */
  autoCreate: z.strictObject({ when: z.enum(AUTO_MOMENTS) }).optional(),
});
export type Deliverable = z.infer<typeof DeliverableSchema>;

/** Réunion attendue. `phase` est REQUIS : une clé d'étape, ou `null` (vérifiée à la clôture). */
export const ExpectedMeetingSchema = z.strictObject({
  id: MethodElementIdSchema,
  label: labelSchema,
  objective: z.string().max(2000).optional(),
  /** Type de réunion du bloc `modules.meetings` (le noyau ne lit pas ce bloc : contrôle laissé à SM-20). */
  meetingType: keySchema.optional(),
  phase: keySchema.nullable(),
  point: MethodElementIdSchema.optional(),
  /** Rôles de projet attendus (`projectRoles`). */
  roles: z.array(keySchema).optional(),
  obligation: z.enum(OBLIGATIONS),
  appliesByDefault: z.boolean().optional(),
  /** Planifiée d'office dans le projet, avec une date proposée (D-768) ; absent : à la main. */
  autoCreate: z.strictObject({ when: z.enum(AUTO_MOMENTS), after: z.number().int().min(0).max(AUTO_AFTER_MAX) }).optional(),
});
export type ExpectedMeeting = z.infer<typeof ExpectedMeetingSchema>;

/* -------------------------------------------------- Règles de la méthode */

export const POINT_STATES = ['undecided', 'approved', 'refused', 'derogated'] as const;
export type PointState = (typeof POINT_STATES)[number];

type CompareOp = 'eq' | 'neq' | 'gt' | 'gte' | 'lt' | 'lte';
type Scalar = string | number | boolean | null;
/**
 * « Si » d'une règle de la méthode : conditions du format 1 sur les champs du projet (sans `linked`), plus
 * - `at_least` (ARB-I-13) : rang de l'option dans la liste du champ, jamais traduit en `in` ;
 * - `point` : dernière décision enregistrée sur un point de validation.
 */
export type MethodRuleCondition =
  | { op: 'all'; conditions: MethodRuleCondition[] }
  | { op: 'any'; conditions: MethodRuleCondition[] }
  | { op: 'not'; condition: MethodRuleCondition }
  | { op: 'filled'; field: string; message?: string | undefined }
  | { op: CompareOp; field: string; value: Scalar; message?: string | undefined }
  | { op: CompareOp; field: string; otherField: string; message?: string | undefined }
  | { op: 'in'; field: string; values: Scalar[]; message?: string | undefined }
  | { op: 'at_least'; field: string; value: string }
  | { op: 'point'; point: string; is: PointState };

export const MethodRuleConditionSchema: z.ZodType<MethodRuleCondition> = z.lazy(() =>
  z.union([
    z.strictObject({ op: z.literal('all'), conditions: z.array(MethodRuleConditionSchema).min(1) }),
    z.strictObject({ op: z.literal('any'), conditions: z.array(MethodRuleConditionSchema).min(1) }),
    z.strictObject({ op: z.literal('not'), condition: MethodRuleConditionSchema }),
    ConditionFilledSchema,
    ConditionCompareValueSchema,
    ConditionCompareFieldsSchema,
    ConditionInSchema,
    z.strictObject({ op: z.literal('at_least'), field: fieldRefSchema, value: keySchema }),
    z.strictObject({ op: z.literal('point'), point: MethodElementIdSchema, is: z.enum(POINT_STATES) }),
  ]),
);

/** Les quatre effets : « devient obligatoire », « devient facultatif », « est ajouté », « est retiré ». */
export const OBLIGATION_EFFECTS = ['require', 'make_optional', 'include', 'exclude'] as const;
export type ObligationEffectKind = (typeof OBLIGATION_EFFECTS)[number];

/** Effet d'une règle de la méthode (ARB-I-07) : schéma fermé — tout autre effet est refusé. */
export const ObligationEffectSchema = z.union([
  z.strictObject({
    do: z.enum(OBLIGATION_EFFECTS),
    target: z.strictObject({ kind: z.enum(['deliverable', 'meeting', 'projectField']), id: keySchema }),
  }),
  z.strictObject({
    do: z.enum(['include', 'exclude']),
    target: z.strictObject({ kind: z.literal('point'), id: MethodElementIdSchema }),
  }),
]);
export type ObligationEffect = z.infer<typeof ObligationEffectSchema>;

/**
 * Règle de la méthode : « Si … alors … ». `then` n'a ni minimum ni maximum ici : une règle sans effet s'enregistre en brouillon
 * (liste « à vérifier », SM-24) ; les 20 effets sont une borne d'écriture.
 */
export const ConditionalRuleSchema = z.strictObject({
  id: MethodElementIdSchema,
  label: labelSchema.optional(),
  when: MethodRuleConditionSchema,
  then: z.array(ObligationEffectSchema),
});
export type ConditionalRule = z.infer<typeof ConditionalRuleSchema>;

/* ----------------------------------------------------------------- Méthode */

/** Unité des durées d'étape (D-145, ARB-R-40) : absente = jours du calendrier, pour une v1 comme pour une v2. */
export const DURATION_UNITS = ['calendar', 'work'] as const;
export type DurationUnit = (typeof DURATION_UNITS)[number];

export const MethodDefinitionV2Schema = MethodDefinitionSchema.extend({
  formatVersion: z.literal(METHOD_FORMAT_VERSION_V2),
  phases: z.array(PhaseV2Schema),
  closure: ExitPointSchema.optional(),
  /** Criticité du projet : un champ du projet en liste à choix unique, dont les options sont les niveaux. Absente : aucune. */
  projectCriticality: z.strictObject({ field: keySchema }).optional(),
  durationUnit: z.enum(DURATION_UNITS).optional(),
  deliverableCategories: z.array(DeliverableCategorySchema).optional(),
  deliverables: z.array(DeliverableSchema).optional(),
  expectedMeetings: z.array(ExpectedMeetingSchema).optional(),
  conditionalRules: z.array(ConditionalRuleSchema).optional(),
});
/** Forme exacte d'une définition au format 2. */
export type MethodDefinitionV2 = z.infer<typeof MethodDefinitionV2Schema>;
/** Forme structurelle commune aux formats 1 et 2 : type `MethodDefinition` de `method.ts`. */
export type MethodDefinitionAny = Omit<MethodDefinitionV2, 'formatVersion'> & { formatVersion: 1 | 2 };
