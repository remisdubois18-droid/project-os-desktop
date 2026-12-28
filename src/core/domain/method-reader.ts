/**
 * LECTEUR UNIQUE d'une définition de méthode (SM-13, ARB-R-06, ARB-I-14, ADR-0019). Fonctions pures.
 *
 * C'est le SEUL endroit qui choisit le schéma qui juge une entrée et qui appelle `.safeParse` sur un schéma de méthode.
 *
 * Deux juges de structure :
 * - `readDeclared` — « tel que déclaré » (import, bibliothèque, fichier de méthode, fichier du projet, publication, méthodes
 *   fournies, configuration des modules, copie partielle) : la définition est jugée et gardée telle qu'elle se déclare ;
 * - `readDraft` — brouillon (`createDraft`, `updateDraft`, `methods.validate`, insertion depuis un pack) : un écran n'a pas à
 *   connaître `formatVersion` ; le résultat reçoit la plus ancienne forme qui suffit (`minimalForm`, ARB-R-01), puis le service
 *   l'écrit au format 2 (`toFormat2`, `method-convert.ts`).
 *
 * Quel schéma juge (fiche SM-13, point 3) :
 * (a) `format` « project-os/method » ET `formatVersion` entier supérieur au maximum lu : PHRASE UNIQUE, seul problème rendu ;
 * (b) `formatVersion` vaut le nombre 2 : schéma v2 ; une clé inconnue, à toute profondeur : phrase unique, seule ; toute autre
 *     faute : problèmes ordinaires du schéma v2 (mêmes textes que la v1 pour les parties communes) ;
 * (c) tout le reste (1, absent, 0, négatif, non entier, texte, autre `format`, entrée qui n'est pas un objet) : schéma v1,
 *     messages inchangés, jamais la phrase unique — un fichier abîmé n'a pas été « créé par une version plus récente ».
 *
 * « Clé inconnue » : clé qu'AUCUNE forme admise à cet endroit ne connaît. Dans une union (prérequis, condition, effet), une clé
 * connue d'une autre option est une faute ordinaire (ex. `min` sur un prérequis `all_items`). La réponse est demandée AU SCHÉMA :
 * on relève les clés que zod signale, puis on demande aux formes du schéma à ce chemin si l'une d'elles connaît la clé. L'entrée
 * n'est jamais parcourue à la main.
 *
 * Deux accès :
 * - la DÉFINITION STOCKÉE sert l'API, le Studio, la copie, l'export, l'empreinte et la reconnaissance d'un import identique. Elle
 *   n'est jamais complétée de valeurs par défaut ni réécrite à la lecture. À la lecture d'une version enregistrée, seul le cas (a)
 *   est contrôlé (`storedFormatRefusal`) : aucune structure n'est rejugée ;
 * - le MODÈLE INTERPRÉTÉ (`interpretMethod`) est réservé au moteur : chaque notion v2 y a sa valeur par défaut. Il porte la
 *   définition stockée sans la copier ; il n'est jamais rendu par l'API, ni copié, ni exporté.
 */
import { z } from 'zod';
import type { Issue } from '../contracts/errors';
import { METHOD_FORMAT, METHOD_FORMAT_VERSION_MAX, MethodDefinitionSchema, type MethodDefinition, type MilestoneApproval } from '../contracts/method';
import {
  MethodDefinitionV2Schema,
  type ConditionalRule,
  type Deliverable,
  type DeliverableCategory,
  type DurationUnit,
  type ExpectedMeeting,
  type PhaseCheckV2,
  type PhaseV2,
  type PointLevel,
} from '../contracts/method-v2';

/** Phrase unique d'un format inconnu de ce poste (ARB-I-24) : rendue seule, jamais pour une définition seulement mal formée. */
export const UNKNOWN_FORMAT_SENTENCE =
  'Cette méthode a été créée par une version plus récente de Project OS : mettez Project OS à jour pour l’importer. Rien n’a été modifié.';

/**
 * Résultat d'une lecture de structure. `unknownFormat` est le MARQUEUR STABLE « format inconnu » (cas (a), ou clé inconnue d'une
 * entrée jugée par le schéma v2) : les appelants le lisent, jamais par comparaison de texte.
 */
export type MethodReading = { ok: true; definition: MethodDefinition } | { ok: false; issues: Issue[]; unknownFormat: boolean };

/** Schéma v2 lu avec `formatVersion` 1 ou 2 : sert seulement à reconnaître un membre v2 dans un brouillon déclaré 1. */
const DraftComparisonSchema = MethodDefinitionV2Schema.extend({ formatVersion: z.union([z.literal(1), z.literal(2)]) });

type Schema = z.ZodType;
type Path = readonly PropertyKey[];
type RawIssue = z.core.$ZodIssue;
interface KeyAt {
  path: Path;
  key: string;
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const toIssues = (issues: readonly RawIssue[]): Issue[] => issues.map((i) => ({ path: i.path.map(String).join('.'), message: i.message }));
const unknownFormat = (): MethodReading => ({ ok: false, unknownFormat: true, issues: [{ path: '', message: UNKNOWN_FORMAT_SENTENCE }] });
const faulty = (issues: readonly RawIssue[]): MethodReading => ({ ok: false, unknownFormat: false, issues: toIssues(issues) });

/** Cas (a) : format de méthode, numéro de format entier, supérieur au maximum lu. */
function aboveMax(input: unknown): boolean {
  if (!isRecord(input) || input.format !== METHOD_FORMAT) return false;
  const v = input.formatVersion;
  return typeof v === 'number' && Number.isInteger(v) && v > METHOD_FORMAT_VERSION_MAX;
}
/** Numéro de format déclaré par une entrée au format de méthode (1 ou 2), sinon `null` (cas (c)). */
function declared(input: unknown): 1 | 2 | null {
  if (!isRecord(input) || input.format !== METHOD_FORMAT) return null;
  return input.formatVersion === 1 || input.formatVersion === 2 ? input.formatVersion : null;
}

/* --------------------------------------------------------------------------------------------- Clé inconnue */

/** Formes d'un schéma : traverse facultatif, nul admis, `lazy` et unions, sans descendre dans les membres. */
function forms(schema: Schema, depth = 0): Schema[] {
  const def = schema.def as unknown as { type: string; innerType?: Schema; getter?: () => Schema; options?: readonly Schema[] };
  if (depth > 32) return [];
  if ((def.type === 'optional' || def.type === 'nullable' || def.type === 'default' || def.type === 'readonly') && def.innerType) return forms(def.innerType, depth + 1);
  if (def.type === 'lazy' && def.getter) return forms(def.getter(), depth + 1);
  if (def.type === 'union' && def.options) return def.options.flatMap((o) => forms(o, depth + 1));
  return [schema];
}
/** Formes que le schéma admet à ce chemin. */
function formsAt(schema: Schema, path: Path): Schema[] {
  let current = forms(schema);
  for (const segment of path) {
    const next: Schema[] = [];
    for (const form of current) {
      const def = form.def as unknown as { type: string; shape?: Record<string, Schema>; element?: Schema; valueType?: Schema };
      if (def.type === 'object' && def.shape && typeof segment === 'string' && Object.hasOwn(def.shape, segment)) next.push(...forms(def.shape[segment]!));
      else if (def.type === 'array' && def.element && typeof segment === 'number') next.push(...forms(def.element));
      else if (def.type === 'record' && def.valueType) next.push(...forms(def.valueType));
    }
    current = next;
  }
  return current;
}
/** Une forme admise à ce chemin connaît-elle cette clé ? */
function knows(schema: Schema, at: KeyAt): boolean {
  return formsAt(schema, at.path).some((form) => {
    const def = form.def as unknown as { type: string; shape?: Record<string, Schema> };
    return def.type === 'object' && !!def.shape && Object.hasOwn(def.shape, at.key);
  });
}
/** Clés que zod signale comme non reconnues, unions comprises (les problèmes de chaque option sont relevés). */
function reportedKeys(issues: readonly RawIssue[], base: Path = [], out: KeyAt[] = []): KeyAt[] {
  for (const issue of issues) {
    const path = [...base, ...issue.path];
    if (issue.code === 'unrecognized_keys') for (const key of issue.keys) out.push({ path, key });
    else if (issue.code === 'invalid_union') for (const option of issue.errors) reportedKeys(option, path, out);
  }
  return out;
}
/** Clés inconnues de TOUTES les formes que le schéma admet à leur chemin. */
function unknownKeys(schema: Schema, issues: readonly RawIssue[]): KeyAt[] {
  const seen = new Set<string>();
  return reportedKeys(issues).filter((at) => {
    const id = `${at.path.map(String).join('.')}|${at.key}`;
    if (seen.has(id)) return false;
    seen.add(id);
    return !knows(schema, at);
  });
}

/* -------------------------------------------------------------------------------------------- Forme minimale */

/** Membres v2 sans contenu, égaux à l'absence par la règle de lecture (liste FERMÉE, élargissable par SM-14 ou SM-28). */
const EMPTY_LISTS = ['deliverableCategories', 'deliverables', 'expectedMeetings', 'conditionalRules'] as const;

const without = (o: Record<string, unknown>, key: string): Record<string, unknown> => Object.fromEntries(Object.entries(o).filter(([k]) => k !== key));
const emptyList = (v: unknown): boolean => Array.isArray(v) && v.length === 0;

/** La valeur porte-t-elle un membre v2 (clé que le schéma v1 refuse et que le schéma v2 admet au même endroit) ? `v1` : le schéma v1 l'accepte. */
function v2Members(value: unknown): { v1: boolean; members: boolean; issues: readonly RawIssue[] } {
  const r = MethodDefinitionSchema.safeParse(isRecord(value) ? { ...value, formatVersion: 1 } : value);
  if (r.success) return { v1: true, members: false, issues: [] };
  return { v1: false, members: unknownKeys(MethodDefinitionSchema, r.error.issues).some((at) => knows(DraftComparisonSchema, at)), issues: r.error.issues };
}

function strip(def: MethodDefinition): Record<string, unknown> {
  let out = def as unknown as Record<string, unknown>;
  if (!isRecord(out)) return out;
  for (const key of EMPTY_LISTS) if (emptyList(out[key])) out = without(out, key);
  if (out.durationUnit === 'calendar') out = without(out, 'durationUnit');
  const phases = out.phases;
  if (Array.isArray(phases) && phases.some((p) => isRecord(p) && emptyList(p.points))) {
    out = { ...out, phases: phases.map((p: unknown) => (isRecord(p) && emptyList(p.points) ? without(p, 'points') : p)) };
  }
  return out;
}

/**
 * La plus ancienne forme qui suffit (ARB-R-01) : retire les membres v2 sans contenu (liste fermée ci-dessus : tableaux vides à la
 * racine, `points` vide d'une étape, `durationUnit: 'calendar'`), puis écrit `formatVersion` 2 s'il reste un membre v2 à une
 * profondeur quelconque, sinon 1. Rien d'autre n'est touché (`level: 'required'`, `id`, `color`… comptent comme des membres neufs).
 * Pure, idempotente, ne modifie pas son entrée, ne lève jamais : une définition stockée d'une forme inattendue est rendue telle
 * quelle ; `formatVersion` n'est réécrit que s'il vaut déjà 1 ou 2, et ne passe de 2 à 1 que si le schéma v1 accepte le résultat.
 */
export function minimalForm(def: MethodDefinition): MethodDefinition {
  const out = strip(def);
  if (!isRecord(out) || (out.formatVersion !== 1 && out.formatVersion !== 2)) return out as unknown as MethodDefinition;
  // 2 s'il reste un membre neuf ; 1 seulement si le schéma v1 accepte le résultat (une définition déclarée 2 qui porte une clé
  // inconnue de ce poste n'est jamais rétrogradée en 1) ; sinon le numéro déclaré est gardé.
  const { v1, members } = v2Members(out);
  const target = members ? 2 : v1 ? 1 : out.formatVersion;
  return (out.formatVersion === target ? out : { ...out, formatVersion: target }) as unknown as MethodDefinition;
}

/* ----------------------------------------------------------------------------------------- Juges de structure */

/** Juge « tel que déclaré » : la définition est jugée par le schéma de son numéro de format, et rendue telle quelle. */
export function readDeclared(input: unknown): MethodReading {
  if (aboveMax(input)) return unknownFormat();
  if (declared(input) === 2) {
    const r = MethodDefinitionV2Schema.safeParse(input);
    if (r.success) return { ok: true, definition: r.data };
    return unknownKeys(MethodDefinitionV2Schema, r.error.issues).length > 0 ? unknownFormat() : faulty(r.error.issues);
  }
  const r = MethodDefinitionSchema.safeParse(input);
  return r.success ? { ok: true, definition: r.data } : faulty(r.error.issues);
}

/** Résultat typé d'un brouillon accepté par le schéma v2 : forme minimale ; rendu en 1, il doit passer le schéma v1 (filet). */
function minimalDraft(typed: MethodDefinition): MethodReading {
  const out = strip(typed);
  const { v1, members, issues } = v2Members(out);
  if (members) return { ok: true, definition: { ...out, formatVersion: 2 } as unknown as MethodDefinition };
  return v1 ? { ok: true, definition: { ...out, formatVersion: 1 } as unknown as MethodDefinition } : faulty(issues);
}

/**
 * Juge d'un brouillon (fiche SM-13, point 4, tableau de huit lignes). Une entrée déclarée 1 peut porter un membre neuf : elle est
 * alors jugée par le schéma v2. Une clé inconnue ne fait jamais repasser en 1 une entrée déclarée 2. Une entrée difforme rend
 * des problèmes, jamais une exception. La forme minimale s'applique au résultat typé, jamais à l'entrée brute.
 */
export function readDraft(input: unknown): MethodReading {
  if (aboveMax(input)) return unknownFormat();
  const version = declared(input);
  if (version === 2) {
    const r = MethodDefinitionV2Schema.safeParse(input);
    if (r.success) return minimalDraft(r.data);
    return unknownKeys(MethodDefinitionV2Schema, r.error.issues).length > 0 ? unknownFormat() : faulty(r.error.issues);
  }
  const v1 = MethodDefinitionSchema.safeParse(input);
  if (v1.success) return { ok: true, definition: v1.data };
  if (version !== 1) return faulty(v1.error.issues);
  // Déclarée 1 et refusée par le schéma v1 : porte-t-elle un membre v2 connu ?
  const refused = unknownKeys(MethodDefinitionSchema, v1.error.issues);
  if (!refused.some((at) => knows(DraftComparisonSchema, at))) return faulty(v1.error.issues);
  const v2 = DraftComparisonSchema.safeParse(input);
  if (v2.success) return minimalDraft(v2.data);
  return unknownKeys(DraftComparisonSchema, v2.error.issues).length > 0 ? unknownFormat() : faulty(v2.error.issues);
}

/**
 * Lecture d'une version ENREGISTRÉE : la phrase unique dans le seul cas (a), sinon `null`. Aucun contrôle de structure : une
 * version hors bornes, d'avant un contrôle, ou sans `formatVersion` reste lue comme avant ce lot.
 */
export function storedFormatRefusal(stored: unknown): string | null {
  return aboveMax(stored) ? UNKNOWN_FORMAT_SENTENCE : null;
}

/* ------------------------------------------------------------------------------------------ Modèle interprété */

/** Point de validation tel que le moteur le lit : sortie d'étape, clôture, ou point d'une étape. */
export interface PointModel {
  kind: 'exit' | 'closure' | 'point';
  /** Étape du point ; `null` pour la clôture. */
  phaseKey: string | null;
  /** Identifiant ; `null` pour une sortie ou une clôture qui n'en porte pas (toute v1 : identifiée par la clé de son étape). */
  id: string | null;
  label: string | null;
  description: string | null;
  /** Une sortie v1 est un point « obligatoire ». */
  level: PointLevel;
  appliesByDefault: boolean;
  /** Exception justifiée : réglage de chaque point, gardé tel quel. */
  derogable: boolean;
  deciderRole: string | null;
  /**
   * Approbation (mandat D-288, EXT-A-4), présente seulement si la définition la porte : absente = `indicative` (information
   * seulement, comme avant), et le modèle d'une méthode qui ne la porte pas reste identique à celui d'avant. `reserved` n'a d'effet
   * qu'avec un `deciderRole` (la validation l'exige).
   */
  approval?: MilestoneApproval;
  /** Rôles délégataires prévus par la méthode (EXT-A-7), présents seulement si la définition les porte (même tableau). */
  delegateRoles?: readonly string[];
  /** Blocage strict du décideur (D-770), présent seulement si la définition le porte. */
  strict?: true;
  /** Prérequis de la définition stockée (même tableau, jamais copié). */
  checks: readonly PhaseCheckV2[];
}
export interface PhaseModel {
  key: string;
  /** Étape de la définition stockée (même objet). */
  phase: PhaseV2;
  exit: PointModel | null;
  points: readonly PointModel[];
}
export interface MethodModel {
  /** Définition stockée : portée, jamais copiée ni modifiée. */
  definition: MethodDefinition;
  formatVersion: 1 | 2;
  /** Absent de la définition : jours du calendrier (D-145, ARB-R-40), pour une v1 comme pour une v2. */
  durationUnit: DurationUnit;
  projectCriticality: { field: string } | null;
  phases: readonly PhaseModel[];
  closure: PointModel | null;
  deliverableCategories: readonly DeliverableCategory[];
  deliverables: readonly Deliverable[];
  expectedMeetings: readonly ExpectedMeeting[];
  conditionalRules: readonly ConditionalRule[];
}

type PointSource = {
  id?: string | undefined;
  label?: string | undefined;
  description?: string | undefined;
  level?: PointLevel | undefined;
  appliesByDefault?: boolean | undefined;
  derogable?: boolean | undefined;
  deciderRole?: string | undefined;
  approval?: MilestoneApproval | undefined;
  delegateRoles?: readonly string[] | undefined;
  strict?: true | undefined;
  checks: readonly PhaseCheckV2[];
};
const point = (kind: PointModel['kind'], phaseKey: string | null, p: PointSource): PointModel => ({
  kind,
  phaseKey,
  id: p.id ?? null,
  label: p.label ?? null,
  description: p.description ?? null,
  level: p.level ?? 'required',
  appliesByDefault: p.appliesByDefault ?? true,
  derogable: p.derogable ?? false,
  deciderRole: p.deciderRole ?? null,
  ...(p.approval !== undefined ? { approval: p.approval } : {}),
  ...(p.delegateRoles !== undefined ? { delegateRoles: p.delegateRoles } : {}),
  ...(p.strict ? { strict: p.strict } : {}),
  checks: p.checks,
});
const NONE: readonly never[] = Object.freeze([]);
const models = new WeakMap<MethodDefinition, MethodModel>();

/**
 * Modèle interprété d'une définition déjà jugée : chaque notion v2 reçoit sa valeur par défaut. En cache par définition (une
 * version publiée est tenue en cache par le service : deux lectures rendent le même modèle).
 */
export function interpretMethod(definition: MethodDefinition): MethodModel {
  const cached = models.get(definition);
  if (cached) return cached;
  const model: MethodModel = {
    definition,
    formatVersion: definition.formatVersion === 2 ? 2 : 1,
    durationUnit: definition.durationUnit ?? 'calendar',
    projectCriticality: definition.projectCriticality ?? null,
    phases: definition.phases.map((phase) => ({
      key: phase.key,
      phase,
      exit: phase.exit ? point('exit', phase.key, phase.exit) : null,
      points: (phase.points ?? []).map((p) => point('point', phase.key, p)),
    })),
    closure: definition.closure ? point('closure', null, definition.closure) : null,
    deliverableCategories: definition.deliverableCategories ?? NONE,
    deliverables: definition.deliverables ?? NONE,
    expectedMeetings: definition.expectedMeetings ?? NONE,
    conditionalRules: definition.conditionalRules ?? NONE,
  };
  models.set(definition, model);
  return model;
}
