/**
 * Validation d'une définition de méthode : structure (zod) puis cohérence croisée.
 * Utilisée à la publication (UC-13), à l'import de pack et par le Studio (UC-12).
 */
import type { Issue } from '../contracts/errors';
import { RESERVED_FIELD_KEYS, type FieldDef, type FormLayoutDef, type MethodDefinition, type MilestoneDef, type ObjectTypeDef, type TransitionDef } from '../contracts/method';
import type { MethodRuleCondition } from '../contracts/method-v2';
import { conditionFields } from './conditions';
import { expressionConditions } from './expression-value';
import { COMPUTABLE_TYPES, expressionFields, formulaOrder } from './expressions';
import { normalizeFieldValue, startValue } from './fields';
import { isEmpty } from './empty';
import { FORMAT_LABELS, formatsFor, RATING_LIMIT, RATING_MAX } from './number-format';
import { autoCreateProblem } from './auto-create';
import { conditionReads } from './obligations';
import { rollupIssues } from './rollups';
import { isModuleColumn, moduleColumns } from './view-columns';
import { periodFields, startGroups, startSorts } from './view-start';
import { checkDashboard } from './dashboard';
import type { Condition, Expression, LinkedCondition } from '../contracts/method';
import { jsonByteLength } from '../contracts/api/common';
import { readDeclared, readDraft, type MethodReading } from './method-reader';
import { isLinkField } from './link-fields';
import { pushTo } from './grouping';

export type MethodValidation =
  | { ok: true; definition: MethodDefinition; issues: [] }
  /**
   * `unknownFormat` (SM-13) : marqueur stable « format inconnu de ce poste » (numéro de format supérieur au maximum lu, ou clé
   * inconnue d'une définition au format 2). Le seul problème rendu est alors la phrase unique du lecteur ; les appelants lisent
   * ce marqueur, jamais le texte.
   */
  | { ok: false; definition: MethodDefinition | null; issues: Issue[]; unknownFormat?: true };

export interface ValidationOptions {
  /**
   * N'exige pas que les types, champs et états cités par une condition « objets liés », ni les rôles d'un passage réservé, existent dans la méthode.
   * Réservé au contrôle d'un élément de pack isolé (`packs/format.ts`) : le type lié y est absent par construction.
   * Les citations sont vérifiées à l'insertion dans un brouillon réel (validation complète, sans cette option).
   */
  skipLinkedCitations?: boolean;
}

/**
 * Clés de champ refusées en plus de `RESERVED_FIELD_KEYS` (qui ne change pas), à l'ÉCRITURE d'un brouillon seulement (ARB-R-20) :
 * `validateMethodDefinition` ne les refuse pas (un pack ou une version existante peut porter un vrai champ « category », R1-G-3).
 */
export const DRAFT_RESERVED_FIELD_KEYS = ['category', 'constructor', 'prototype', '__proto__'] as const;

/** Bornes ×3 du jeu du §33, à l'ÉCRITURE seulement (ARB-I-19) : une version déjà enregistrée reste toujours lisible. */
export const METHOD_WRITE_LIMITS = {
  phases: 100,
  /** Prérequis de jalon d'une étape (le « point » de sortie de la v1). */
  checksPerPhase: 20,
  /** Documents attendus : prérequis de jalon de toute la méthode (étapes et clôture). */
  documents: 1000,
  rules: 500,
  /** Sortes d'élément : types d'objet, et options d'un même champ. */
  kinds: 1000,
  /** Définition canonique : 1,75 Mio (le fichier exporté pèse 2,4 à 2,8 fois plus : il reste sous les 5 Mio du pack). */
  definitionBytes: 1.75 * 1024 * 1024,
  /* Format 2 (SM-13, ARB-I-19) : mêmes bornes ×3, à l'écriture seulement, jamais dans le schéma. */
  /** Points de validation d'une étape (`points[]`). */
  pointsPerPhase: 20,
  /** Prérequis d'un point de validation, comme pour la sortie d'une étape. */
  checksPerPoint: 20,
  /** Documents attendus (`deliverables`). */
  deliverables: 1000,
  expectedMeetings: 200,
  /** Règles de la méthode (`conditionalRules`). */
  conditionalRules: 500,
  effectsPerRule: 20,
} as const;

const mio = (bytes: number): string => (bytes / 1024 / 1024).toFixed(2).replace('.', ',');

/** Bornes d'écriture d'une définition déjà lue par zod : une phrase par genre en trop, le genre nommé. */
export function methodBoundIssues(def: MethodDefinition): Issue[] {
  const L = METHOD_WRITE_LIMITS;
  const issues: Issue[] = [];
  /** Grand nombre, écrit avec ses séparateurs de milliers. */
  const grouped = (n: number, one: string, many: string) => `${n.toLocaleString('fr-FR')} ${n > 1 ? many : one}`;
  const bytes = jsonByteLength(def);
  if (bytes !== null && bytes > L.definitionBytes) {
    issues.push({ path: '', message: `La définition de la méthode pèse ${mio(bytes)} Mio : ${mio(L.definitionBytes)} Mio au plus.` });
  }
  if (def.phases.length > L.phases) issues.push({ path: 'phases', message: `La méthode compte ${grouped(def.phases.length, 'étape', 'étapes')} : ${L.phases} étapes au plus.` });
  let documents = def.closure?.checks?.length ?? 0;
  def.phases.forEach((ph, i) => {
    const n = ph.exit?.checks?.length ?? 0;
    documents += n;
    if (n > L.checksPerPhase) {
      issues.push({ path: `phases[${i}].exit.checks`, message: `L’étape « ${ph.label} » compte ${grouped(n, 'prérequis', 'prérequis')} de jalon : ${L.checksPerPhase} prérequis au plus par étape.` });
    }
  });
  if (documents > L.documents) {
    issues.push({ path: 'phases', message: `La méthode compte ${grouped(documents, 'document attendu', 'documents attendus')} (prérequis de jalon) : ${L.documents.toLocaleString('fr-FR')} documents au plus.` });
  }
  const rules = def.objectTypes.reduce((n, t) => n + (t.rules?.length ?? 0), def.projectRules?.length ?? 0);
  if (rules > L.rules) issues.push({ path: 'objectTypes', message: `La méthode compte ${grouped(rules, 'règle', 'règles')} : ${L.rules} règles au plus.` });
  if (def.objectTypes.length > L.kinds) {
    issues.push({ path: 'objectTypes', message: `La méthode compte ${grouped(def.objectTypes.length, 'sorte d’élément', 'sortes d’éléments')} : ${L.kinds.toLocaleString('fr-FR')} sortes au plus.` });
  }
  const fieldsOf = [...def.projectFields.map((f, j) => ({ f, path: `projectFields[${j}]` })), ...def.objectTypes.flatMap((t, i) => t.fields.map((f, j) => ({ f, path: `objectTypes[${i}].fields[${j}]` })))];
  for (const { f, path } of fieldsOf) {
    if ((f.options?.length ?? 0) > L.kinds) {
      issues.push({ path: `${path}.options`, message: `Le champ « ${f.label} » propose ${grouped(f.options!.length, 'sorte', 'sortes')} : ${L.kinds.toLocaleString('fr-FR')} sortes au plus.` });
    }
  }
  issues.push(...v2BoundIssues(def));
  return issues;
}

const listOf = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const labelOf = (v: unknown): string | null => (typeof v === 'object' && v !== null && typeof (v as { label?: unknown }).label === 'string' ? (v as { label: string }).label : null);
/** Nom d'une règle de la méthode dans une phrase : son libellé, à défaut son rang. */
const ruleName = (rule: unknown, index: number): string => (labelOf(rule) ? `« ${labelOf(rule)} »` : `n° ${index + 1}`);

/**
 * Bornes d'écriture des membres du format 2 (SM-13) : une phrase par genre en trop, le genre nommé. Ne suppose rien de la forme des
 * membres neufs (une version enregistrée hors bornes, copiée telle quelle, y passe sans avoir été rejugée) : jamais d'exception.
 */
function v2BoundIssues(def: MethodDefinition): Issue[] {
  const L = METHOD_WRITE_LIMITS;
  const fr = (n: number) => n.toLocaleString('fr-FR');
  const issues: Issue[] = [];
  const d = def as unknown as Record<string, unknown>;
  listOf(d.phases).forEach((ph, i) => {
    const points = listOf((ph as { points?: unknown } | null)?.points);
    if (points.length > L.pointsPerPhase) {
      issues.push({ path: `phases[${i}].points`, message: `L’étape « ${labelOf(ph) ?? ''} » compte ${fr(points.length)} points de validation : ${L.pointsPerPhase} points au plus par étape.` });
    }
    points.forEach((pt, j) => {
      const n = listOf((pt as { checks?: unknown } | null)?.checks).length;
      if (n > L.checksPerPoint) {
        issues.push({ path: `phases[${i}].points[${j}].checks`, message: `Le point de validation « ${labelOf(pt) ?? ''} » compte ${fr(n)} prérequis : ${L.checksPerPoint} prérequis au plus par point.` });
      }
    });
  });
  const deliverables = listOf(d.deliverables).length;
  if (deliverables > L.deliverables) issues.push({ path: 'deliverables', message: `La méthode compte ${fr(deliverables)} documents attendus : ${fr(L.deliverables)} documents au plus.` });
  const meetings = listOf(d.expectedMeetings).length;
  if (meetings > L.expectedMeetings) issues.push({ path: 'expectedMeetings', message: `La méthode compte ${fr(meetings)} réunions attendues : ${fr(L.expectedMeetings)} réunions au plus.` });
  const rules = listOf(d.conditionalRules);
  if (rules.length > L.conditionalRules) issues.push({ path: 'conditionalRules', message: `La méthode compte ${fr(rules.length)} règles de la méthode : ${fr(L.conditionalRules)} règles au plus.` });
  rules.forEach((rule, i) => {
    const n = listOf((rule as { then?: unknown } | null)?.then).length;
    if (n > L.effectsPerRule) issues.push({ path: `conditionalRules[${i}].then`, message: `La règle de la méthode ${ruleName(rule, i)} compte ${fr(n)} effets : ${L.effectsPerRule} effets au plus par règle.` });
  });
  return issues;
}

/** Champs dont la clé est réservée à l'écriture d'un brouillon (ARB-R-20) : `category`, `constructor`, `prototype`, `__proto__`. */
export function draftReservedKeyIssues(def: MethodDefinition): Issue[] {
  const issues: Issue[] = [];
  const check = (fields: FieldDef[], path: string) =>
    fields.forEach((f, i) => {
      if ((DRAFT_RESERVED_FIELD_KEYS as readonly string[]).includes(f.key)) {
        issues.push({ path: `${path}[${i}].key`, message: `Le nom court « ${f.key} » est réservé par le noyau : choisissez un autre nom court de champ.` });
      }
    });
  check(def.projectFields, 'projectFields');
  def.objectTypes.forEach((t, i) => check(t.fields, `objectTypes[${i}].fields`));
  return issues;
}

/** Structure admise par le lecteur : cohérence croisée, puis verdict. */
function judged(read: MethodReading, options: ValidationOptions): MethodValidation {
  if (!read.ok) return read.unknownFormat ? { ok: false, definition: null, issues: read.issues, unknownFormat: true } : { ok: false, definition: null, issues: read.issues };
  const issues = crossCheck(read.definition, options);
  return issues.length === 0 ? { ok: true, definition: read.definition, issues: [] } : { ok: false, definition: read.definition, issues };
}

/**
 * Juge « tel que déclaré » (SM-13, ARB-I-14) : seul juge multi-versions — import, bibliothèque, fichier de méthode, fichier du
 * projet, publication, méthodes fournies. La structure est jugée par le lecteur (schéma du numéro de format déclaré) ; ce module
 * ne garde que la cohérence croisée et les bornes.
 */
export function validateMethodDefinition(input: unknown, options: ValidationOptions = {}): MethodValidation {
  return judged(readDeclared(input), options);
}

/**
 * Juge d'un brouillon (SM-13, fiche point 4) : `methods.validate`, insertion depuis un pack. Un brouillon déclaré 1 peut porter un
 * membre neuf (un écran n'a pas à connaître le numéro de format) ; la définition rendue a la plus ancienne forme qui suffit.
 */
export function validateMethodDraft(input: unknown, options: ValidationOptions = {}): MethodValidation {
  return judged(readDraft(input), options);
}

/** Mise en page d'un formulaire (type d'objet ou fiche projet) : sections uniques, champs existants cités une fois. */
function checkFormLayout(form: FormLayoutDef, fields: FieldDef[], path: string, issues: Issue[]): void {
  const sections = form.sections;
  for (const d of duplicates(sections.map((x) => x.key))) issues.push({ path: `${path}.sections`, message: `Section de formulaire en double : ${d}.` });
  const fieldKeys = new Set(fields.map((f) => f.key));
  const seen = new Set<string>();
  sections.forEach((section, j) => {
    for (const k of section.fields) {
      if (!fieldKeys.has(k)) issues.push({ path: `${path}.sections[${j}].fields`, message: `La section « ${section.label} » cite un champ absent : ${k}.` });
      else if (seen.has(k)) issues.push({ path: `${path}.sections[${j}].fields`, message: `Le champ « ${k} » figure dans plusieurs sections du formulaire.` });
      seen.add(k);
    }
  });
}

/**
 * Approbation réservée d'un jalon (sortie, point ou clôture ; mandat D-288, EXT-A-4 et EXT-A-7) : contrôles additifs, sans effet sur
 * un jalon qui ne porte ni `approval` ni `delegateRoles` (toute méthode d'avant). Chemins du contrat (`….approval`,
 * `….delegateRoles[k]`) : une erreur mène au réglage fautif du Studio.
 */
function approvalIssues(m: MilestoneDef, path: string, name: string, roleKeys: ReadonlySet<string>, issues: Issue[]): void {
  const reserved = m.approval === 'reserved';
  if (reserved && !m.deciderRole) {
    issues.push({ path: `${path}.approval`, message: `${name} réserve l’approbation au rôle décideur sans en désigner : choisissez le rôle qui décide, ou revenez au rôle indicatif.` });
  }
  if (m.strict && !reserved) {
    issues.push({ path: `${path}.strict`, message: `${name} refuse la décision des autres personnes sans approbation réservée : réservez l’approbation au rôle décideur, ou retirez ce refus.` });
  }
  const delegates = m.delegateRoles ?? [];
  if (delegates.length > 0 && !reserved) {
    issues.push({ path: `${path}.delegateRoles`, message: `${name} prévoit des délégataires sans approbation réservée : réservez l’approbation au rôle décideur, ou retirez les délégataires.` });
  }
  const seen = new Set<string>();
  delegates.forEach((key, k) => {
    const at = `${path}.delegateRoles[${k}]`;
    if (!roleKeys.has(key)) issues.push({ path: at, message: `${name} cite un délégataire qui n’est pas un rôle de projet de la méthode : ${key}.` });
    else if (key === m.deciderRole) issues.push({ path: at, message: `${name} cite son rôle décideur parmi ses délégataires : un délégataire est un autre rôle.` });
    else if (seen.has(key)) issues.push({ path: at, message: `${name} cite deux fois le même délégataire : ${key}.` });
    seen.add(key);
  });
}

function duplicates(keys: string[]): string[] {
  const seen = new Set<string>();
  const dup = new Set<string>();
  for (const k of keys) (seen.has(k) ? dup : seen).add(k);
  return [...dup];
}

/** Conditions, présentation et listes dépendantes d'un champ (D-595). `withState` : le champ appartient à un type qui a des statuts. */
function checkFieldRules(f: FieldDef, fields: FieldDef[], withState: boolean, p: string, issues: Issue[]) {
  const known = new Set(['title', ...(withState ? ['state'] : []), ...fields.map((x) => x.key)]);
  for (const [member, name] of [['visibleWhen', 'd’affichage'], ['requiredWhen', 'd’obligation']] as const) {
    const c = f[member];
    if (!c) continue;
    const at = `${p}.${member}`;
    forbidLinked([c], `la condition ${name} de « ${f.label} »`, at, issues);
    for (const key of new Set(conditionFields(c))) {
      if (key === f.key) issues.push({ path: at, message: `La condition ${name} de « ${f.label} » ne peut pas porter sur ce champ lui-même.` });
      else if (!known.has(key)) issues.push({ path: at, message: `La condition ${name} de « ${f.label} » utilise un champ inconnu : ${key}.` });
    }
  }
  if (f.requiredWhen && f.formula) issues.push({ path: `${p}.requiredWhen`, message: `Un champ calculé ne peut pas être obligatoire (« ${f.label} »).` });
  if (f.visibleWhen && f.defaultValue !== undefined && f.defaultValue !== null) {
    issues.push({ path: `${p}.defaultValue`, message: `« ${f.label} » s’affiche sous condition : retirez sa valeur par défaut, qui le montrerait toujours.` });
  }
  if (f.format && !formatsFor(f.type).includes(f.format)) issues.push({ path: `${p}.format`, message: `La présentation « ${FORMAT_LABELS[f.format]} » ne convient pas au type du champ « ${f.label} ».` });
  if ((f.unit !== undefined || f.decimals !== undefined) && f.type !== 'number') issues.push({ path: p, message: `Seul un nombre a une unité ou des décimales (« ${f.label} »).` });
  if (f.unit !== undefined && (f.format === 'percent' || f.format === 'progress' || f.format === 'rating')) issues.push({ path: `${p}.unit`, message: `La présentation « ${FORMAT_LABELS[f.format]} » a déjà son unité (« ${f.label} »).` });
  if (f.unit !== undefined && /\d/.test(f.unit)) issues.push({ path: `${p}.unit`, message: `L’unité de « ${f.label} » ne peut pas contenir de chiffre.` });
  if (f.format === 'rating' && !f.formula) {
    const max = f.max ?? RATING_MAX;
    if (!Number.isInteger(max) || max < 1 || max > RATING_LIMIT || (f.min !== undefined && f.min !== 0)) issues.push({ path: p, message: `La note « ${f.label} » va de 0 à un nombre entier compris entre 1 et ${RATING_LIMIT}.` });
  }
  const options = f.options ?? [];
  if (options.length > 0 && options.every((o) => o.retired)) issues.push({ path: `${p}.options`, message: `Le champ « ${f.label} » doit garder au moins une option à proposer.` });
  const defaults = Array.isArray(f.defaultValue) ? f.defaultValue : [f.defaultValue];
  if (options.some((o) => o.retired && defaults.includes(o.key))) issues.push({ path: `${p}.defaultValue`, message: `La valeur par défaut de « ${f.label} » n’est plus proposée : choisissez-en une autre.` });
  if (!f.optionsFrom) {
    if (options.some((o) => o.parents)) issues.push({ path: `${p}.options`, message: `Les options de « ${f.label} » dépendent d’un autre champ qui n’est pas choisi.` });
    return;
  }
  const parent = fields.find((x) => x.key === f.optionsFrom);
  if (f.type !== 'enum' && f.type !== 'multienum') issues.push({ path: `${p}.optionsFrom`, message: `Seule une liste de choix peut dépendre d’une autre (« ${f.label} »).` });
  else if (!parent || parent.type !== 'enum' || parent.key === f.key) issues.push({ path: `${p}.optionsFrom`, message: `La liste « ${f.label} » doit dépendre d’une autre liste à choix unique du même formulaire.` });
  else {
    const parentKeys = new Set((parent.options ?? []).map((o) => o.key));
    for (const o of options) for (const k of o.parents ?? []) if (!parentKeys.has(k)) issues.push({ path: `${p}.options`, message: `L’option « ${o.label} » de « ${f.label} » dépend d’un choix absent de « ${parent.label} » : ${k}.` });
    if (f.defaultValue !== undefined && f.defaultValue !== null) issues.push({ path: `${p}.defaultValue`, message: `La liste « ${f.label} » dépend d’une autre : elle n’a pas de valeur par défaut.` });
  }
}

/** Boucles entre champs (D-595) : deux champs qui attendent chacun l'autre ne s'afficheraient jamais. */
function dependencyLoop(fields: readonly FieldDef[], dependsOn: (f: FieldDef) => string[]): FieldDef[] {
  const byKey = new Map(fields.map((f) => [f.key, f]));
  const done = new Set<string>();
  const visit = (f: FieldDef, trail: FieldDef[]): FieldDef[] => {
    const at = trail.indexOf(f);
    if (at >= 0) return trail.slice(at);
    if (done.has(f.key)) return [];
    for (const k of dependsOn(f)) {
      const next = byKey.get(k);
      // Un champ qui se cite lui-même a déjà son message.
      const loop = next && next !== f ? visit(next, [...trail, f]) : [];
      if (loop.length) return loop;
    }
    done.add(f.key);
    return [];
  };
  for (const f of fields) {
    const loop = visit(f, []);
    if (loop.length) return loop;
  }
  return [];
}

function checkFields(fields: FieldDef[], path: string, typeKeys: Set<string>, issues: Issue[], withState = false) {
  for (const d of duplicates(fields.map((f) => f.key))) issues.push({ path, message: `Nom court de champ en double : ${d}.` });
  fields.forEach((f, i) => {
    const p = `${path}[${i}]`;
    if ((RESERVED_FIELD_KEYS as readonly string[]).includes(f.key)) {
      issues.push({ path: `${p}.key`, message: `Le nom court « ${f.key} » est réservé par le noyau.` });
    }
    const hasOptions = f.type === 'enum' || f.type === 'multienum';
    if (hasOptions) {
      if (!f.options || f.options.length === 0) issues.push({ path: `${p}.options`, message: `Le champ « ${f.label} » doit proposer au moins une option.` });
      else for (const d of duplicates(f.options.map((o) => o.key))) issues.push({ path: `${p}.options`, message: `Option en double : ${d}.` });
    } else if (f.options) {
      issues.push({ path: `${p}.options`, message: `Le champ « ${f.label} » (${f.type}) ne prend pas d’options.` });
    }
    if (isLinkField(f)) {
      if (!f.refType) issues.push({ path: `${p}.refType`, message: `Le champ « ${f.label} » doit indiquer le type référencé.` });
      else if (!typeKeys.has(f.refType)) issues.push({ path: `${p}.refType`, message: `Type référencé inconnu : ${f.refType}.` });
    } else if (f.refType) {
      issues.push({ path: `${p}.refType`, message: `Seul un champ qui désigne des éléments indique un type référencé.` });
    }
    if (f.min !== undefined && f.max !== undefined && f.min > f.max) {
      issues.push({ path: p, message: `Le champ « ${f.label} » a un minimum supérieur au maximum.` });
    }
    if (f.defaultValue !== undefined && f.defaultValue !== null) {
      const r = normalizeFieldValue(f, startValue(f));
      if (r.issue) issues.push({ path: `${p}.defaultValue`, message: `Valeur par défaut invalide : ${r.issue}` });
    }
    // Une pièce se joint à un élément qui existe déjà : exigée d'office, elle rendrait la création impossible. Un passage de statut peut la demander.
    if (f.type === 'file' && (f.required || f.requiredWhen)) issues.push({ path: p, message: `« ${f.label} » ne peut pas être obligatoire : un fichier se joint une fois l’élément créé. Demandez-le plutôt au changement de statut, avec la condition « est renseigné ».` });
    if (f.type === 'file' && f.defaultValue !== undefined) issues.push({ path: `${p}.defaultValue`, message: `« ${f.label} » n’a pas de valeur par défaut : un fichier appartient à un élément.` });
    if (f.formula) checkFormula(f.formula, f, fields, `${p}.formula`, issues);
    checkFieldRules(f, fields, withState, p, issues);
  });
  const names = (loop: FieldDef[]) => [...loop, loop[0]!].map((f) => `« ${f.label} »`).join(' → ');
  const hidden = dependencyLoop(fields, (f) => (f.visibleWhen ? conditionFields(f.visibleWhen) : []));
  if (hidden.length) issues.push({ path, message: `Ces champs attendent l’un l’autre pour s’afficher : ${names(hidden)}.` });
  const lists = dependencyLoop(fields, (f) => (f.optionsFrom ? [f.optionsFrom] : []));
  if (lists.length) issues.push({ path, message: `Ces listes dépendent l’une de l’autre en boucle : ${names(lists)}.` });
  const { cycle } = formulaOrder(fields);
  if (cycle) issues.push({ path, message: `Les champs calculés dépendent les uns des autres en boucle : ${cycle.join(' → ')}.` });
}

function lookups(expr: Expression): Extract<Expression, { op: 'lookup' }>[] {
  if ('value' in expr || !('op' in expr)) return [];
  switch (expr.op) {
    case 'lookup':
      return [expr];
    case 'round':
      return lookups(expr.arg);
    case 'days_between':
      return [...lookups(expr.from), ...lookups(expr.to)];
    case 'add_days':
      return [...lookups(expr.date), ...lookups(expr.days)];
    case 'if':
      return [...lookups(expr.then), ...lookups(expr.else)];
    default:
      return expr.args.flatMap(lookups);
  }
}

/** Conditions portées par les calculs qu'une condition compare (D-1421), à tous les niveaux. */
function comparedIn(c: Condition): Condition[] {
  if (c.op === 'all' || c.op === 'any') return c.conditions.flatMap(comparedIn);
  if (c.op === 'not') return comparedIn(c.condition);
  return c.op === 'compare' ? [c.left, c.right].flatMap(expressionConditions) : [];
}

/** Conditions `linked` d'une condition (en descendant dans all / any / not). */
function linkedIn(c: Condition): LinkedCondition[] {
  switch (c.op) {
    case 'linked':
      return [c];
    case 'all':
    case 'any':
      return c.conditions.flatMap(linkedIn);
    case 'not':
      return linkedIn(c.condition);
    case 'compare':
      return [...expressionConditions(c.left), ...expressionConditions(c.right)].flatMap(linkedIn);
    default:
      return [];
  }
}

/** La condition « objets liés » n'est évaluée qu'à la transition d'un objet existant : ailleurs elle échouerait toujours. */
function forbidLinked(conds: Condition[], where: string, path: string, issues: Issue[]) {
  if (conds.some((c) => linkedIn(c).length > 0)) {
    issues.push({ path, message: `La condition sur les éléments liés ne peut pas servir dans ${where} : elle n’est évaluable que dans les conditions d’une transition.` });
  }
}

/** Type, lien ou champ de référence, états : tout ce que cite une condition `linked` de transition doit exister. */
function checkLinked(c: LinkedCondition, def: MethodDefinition, path: string, issues: Issue[]) {
  const type = def.objectTypes.find((t) => t.key === c.typeKey);
  if (!type) {
    issues.push({ path, message: `La condition sur les éléments liés cite un type inconnu : ${c.typeKey}.` });
    return;
  }
  if ('reference' in c.via) {
    const key = c.via.reference;
    const f = type.fields.find((x) => x.key === key);
    if (!f) issues.push({ path, message: `La condition sur les éléments liés cite un champ absent du type « ${type.label} » : ${key}.` });
    else if (!isLinkField(f)) issues.push({ path, message: `La condition sur les éléments liés exige un champ de type référence : « ${f.label} » n’en est pas un.` });
  }
  const workflow = def.workflows.find((w) => w.key === type.workflow);
  if (c.states?.length) {
    if (!workflow) issues.push({ path, message: `La condition sur les éléments liés cite des statuts, mais le type « ${type.label} » n’a pas de statuts.` });
    else for (const k of c.states) if (!workflow.states.some((s) => s.key === k)) issues.push({ path, message: `La condition sur les éléments liés cite un statut inconnu du type « ${type.label} » : ${k}.` });
  }
  if (c.require === 'filled' && !['title', 'state', 'category'].includes(c.field) && !type.fields.some((x) => x.key === c.field)) {
    issues.push({ path, message: `La condition sur les éléments liés cite un champ absent du type « ${type.label} » : ${c.field}.` });
  }
  if (c.require === 'min' && !(Number.isInteger(c.count) && c.count >= 1)) {
    issues.push({ path, message: 'La condition sur les éléments liés doit demander au moins 1 élément.' });
  }
}

function checkFormula(formula: Expression, f: FieldDef, fields: FieldDef[], path: string, issues: Issue[]) {
  if (!COMPUTABLE_TYPES.includes(f.type)) issues.push({ path, message: `Un champ de type « ${f.type} » ne peut pas être calculé (« ${f.label} »).` });
  if (f.required) issues.push({ path, message: `Un champ calculé ne peut pas être obligatoire (« ${f.label} »).` });
  if (f.defaultValue !== undefined) issues.push({ path, message: `Un champ calculé n’a pas de valeur par défaut (« ${f.label} »).` });
  const known = new Set(['title', ...fields.map((x) => x.key)]);
  for (const ref of expressionFields(formula)) {
    if (ref === f.key) issues.push({ path, message: `Le champ « ${f.label} » ne peut pas se calculer à partir de lui-même.` });
    else if (!known.has(ref)) issues.push({ path, message: `La formule de « ${f.label} » utilise un champ inconnu : ${ref}.` });
  }
  forbidLinked(expressionConditions(formula), `la formule de « ${f.label} »`, path, issues);
  for (const l of lookups(formula)) {
    const target = fields.find((x) => x.key === l.field);
    if (!target) continue;
    if (target.type !== 'enum') {
      issues.push({ path, message: `La correspondance de « ${f.label} » doit porter sur un champ à options (« ${target.label} »).` });
      continue;
    }
    const options = new Set((target.options ?? []).map((o) => o.key));
    for (const k of Object.keys(l.table)) {
      if (!options.has(k)) issues.push({ path, message: `La correspondance de « ${f.label} » cite une option inconnue de « ${target.label} » : ${k}.` });
    }
  }
}

const ROLE_TYPES: Record<string, string[]> = {
  start: ['date'],
  due: ['date'],
  date: ['date'],
  assignee: ['person', 'text'],
  priority: ['enum'],
  description: ['longtext', 'text'],
};

function checkType(t: ObjectTypeDef, i: number, def: MethodDefinition, typeKeys: Set<string>, issues: Issue[]) {
  const p = `objectTypes[${i}]`;
  checkFields(t.fields, `${p}.fields`, typeKeys, issues, t.workflow !== undefined);
  // Un document et une réunion ont leurs propres fichiers : ils n'ont pas de pièces jointes (D-731).
  if (t.traits.includes('document') || t.traits.includes('meeting')) {
    t.fields.forEach((f, j) => {
      if (f.type === 'file') issues.push({ path: `${p}.fields[${j}]`, message: `« ${f.label} » : un élément de type ${t.traits.includes('document') ? 'document' : 'réunion'} ne reçoit pas de pièce jointe. Mettez ce champ sur une autre sorte d’élément.` });
    });
  }
  if (t.workflow && !def.workflows.some((w) => w.key === t.workflow)) {
    issues.push({ path: `${p}.workflow`, message: `Statuts inconnus pour « ${t.label} » : ${t.workflow}.` });
  }
  for (const [role, fieldKey] of Object.entries(t.roles ?? {})) {
    if (!fieldKey) continue;
    const f = t.fields.find((x) => x.key === fieldKey);
    if (!f) issues.push({ path: `${p}.roles.${role}`, message: `Le rôle « ${role} » désigne un champ absent : ${fieldKey}.` });
    else if (!ROLE_TYPES[role]?.includes(f.type)) {
      issues.push({ path: `${p}.roles.${role}`, message: `Le rôle « ${role} » exige un champ de type ${ROLE_TYPES[role]?.join(' ou ')}.` });
    }
  }
  for (const d of new Set(t.traits.filter((x, j) => t.traits.indexOf(x) !== j))) {
    issues.push({ path: `${p}.traits`, message: `Usage en double : ${d}.` });
  }
  if (t.form) checkFormLayout(t.form, t.fields, `${p}.form`, issues);
  const rules = t.rules ?? [];
  for (const d of duplicates(rules.map((r) => r.key))) issues.push({ path: `${p}.rules`, message: `Contrôle en double : ${d}.` });
  const known = new Set(['title', 'state', ...t.fields.map((f) => f.key)]);
  rules.forEach((r, j) => {
    forbidLinked([r.condition], `le contrôle « ${r.key} »`, `${p}.rules[${j}]`, issues);
    for (const field of conditionFields(r.condition)) {
      if (!known.has(field)) issues.push({ path: `${p}.rules[${j}]`, message: `Le contrôle « ${r.key} » utilise un champ inconnu : ${field}.` });
    }
  });
}

/** Champs demandés et mis à jour par une transition (D-596). `scope` : types auxquels elle s'applique. */
function checkTransitionFields(t: TransitionDef, scope: readonly ObjectTypeDef[], target: string, path: string, issues: Issue[]) {
  const where = `Le passage à « ${target} »`;
  const asks = t.ask ?? [];
  const sets = t.set ?? [];
  for (const d of duplicates([...asks, ...sets].map((x) => x.field))) issues.push({ path, message: `${where} cite deux fois le champ ${d} : demandez-le ou mettez-le à jour, une seule fois.` });
  for (const x of [...asks, ...sets]) {
    const defs = scope.flatMap((u) => u.fields.filter((f) => f.key === x.field));
    if (defs.length === 0) issues.push({ path, message: `${where} cite un champ inconnu : ${x.field}.` });
    for (const f of defs.filter((d) => d.formula)) issues.push({ path, message: `${where} ne peut pas demander ni mettre à jour « ${f.label} », qui est calculé.` });
  }
  for (const e of sets) {
    if (e.days !== undefined && e.to !== 'today') issues.push({ path, message: `${where} : un nombre de jours ne va qu’avec la date du jour (${e.field}).` });
    if ((e.to === 'value') !== (e.value !== undefined)) issues.push({ path, message: `${where} : la valeur à écrire dans ${e.field} manque ou ne sert pas.` });
    if (e.to === 'clear' && e.onlyIfEmpty) issues.push({ path, message: `${where} ne peut pas vider ${e.field} seulement s’il est vide.` });
    for (const u of scope) {
      const f = u.fields.find((x) => x.key === e.field);
      if (!f || f.formula) continue;
      if (e.to === 'today' && f.type !== 'date') issues.push({ path, message: `${where} : la date du jour demande un champ date, « ${f.label} » n’en est pas un.` });
      if (e.to === 'me' && f.type !== 'person') issues.push({ path, message: `${where} : la personne qui change le statut demande un champ personne, « ${f.label} » n’en est pas un.` });
      if (e.to === 'clear' && f.required) issues.push({ path, message: `${where} ne peut pas vider « ${f.label} », qui est obligatoire.` });
      if (e.to === 'value' && e.value !== undefined) {
        const r = isLinkField(f) || f.type === 'file' ? { issue: `« ${f.label} » désigne ${f.type === 'file' ? 'un fichier d’un élément' : 'un élément d’un projet'}.` } : normalizeFieldValue(f, e.value);
        if (r.issue) issues.push({ path, message: `${where} : valeur invalide. ${r.issue}` });
        else if ('value' in r && isEmpty(r.value)) issues.push({ path, message: `${where} : choisissez la valeur à écrire dans « ${f.label} », ou « est vidé ».` });
      }
    }
  }
}

function crossCheck(def: MethodDefinition, options: ValidationOptions): Issue[] {
  const issues: Issue[] = [];
  // ARB-R-29 (SM-24) : « aucun parcours possible ». Ni sorte d'élément ni étape : bloquant ; des sortes sans étape (Méthode simple,
  // vierge, Tableau libre) restent permises, comme des étapes sans sorte.
  if (def.objectTypes.length === 0 && def.phases.length === 0) {
    issues.push({ path: '', message: 'La méthode est vide : elle n’a ni étape ni sorte d’élément. Ajoutez au moins une étape ou une sorte d’élément.' });
  }
  const typeKeys = new Set(def.objectTypes.map((t) => t.key));

  for (const d of duplicates(def.objectTypes.map((t) => t.key))) issues.push({ path: 'objectTypes', message: `Type en double : ${d}.` });
  for (const d of duplicates(def.objectTypes.map((t) => t.refPrefix))) issues.push({ path: 'objectTypes', message: `Préfixe de référence en double : ${d}.` });
  for (const d of duplicates(def.workflows.map((w) => w.key))) issues.push({ path: 'workflows', message: `Statuts en double : ${d}.` });
  for (const d of duplicates(def.phases.map((x) => x.key))) issues.push({ path: 'phases', message: `Étape en double : ${d}.` });
  // Rôles de projet (ADR-R7, chantier R) : contrôles additifs, sans effet sur une méthode qui n'en déclare pas.
  const projectRoles = def.projectRoles ?? [];
  for (const d of duplicates(projectRoles.map((r) => r.key))) issues.push({ path: 'projectRoles', message: `Rôle de projet en double : ${d}.` });
  const roleKeys = new Set(projectRoles.map((r) => r.key));
  def.phases.forEach((ph, i) => {
    if (ph.ownerRole && !roleKeys.has(ph.ownerRole)) issues.push({ path: `phases[${i}].ownerRole`, message: `L’étape « ${ph.label} » cite un rôle de projet inconnu : ${ph.ownerRole}.` });
    if (ph.endField && !def.projectFields.some((f) => f.key === ph.endField && f.type === 'date')) issues.push({ path: `phases[${i}].endField`, message: `L’étape « ${ph.label} » reprend une date que la fiche du projet n’a pas : ${ph.endField}.` });
    const decider = ph.exit?.deciderRole;
    if (decider && !roleKeys.has(decider)) issues.push({ path: `phases[${i}].exit.deciderRole`, message: `Le jalon de « ${ph.label} » cite un rôle de projet inconnu : ${decider}.` });
    if (ph.exit) approvalIssues(ph.exit, `phases[${i}].exit`, `Le jalon de « ${ph.label} »`, roleKeys, issues);
  });
  if (def.closure?.deciderRole && !roleKeys.has(def.closure.deciderRole)) {
    issues.push({ path: 'closure.deciderRole', message: `Le jalon de clôture cite un rôle de projet inconnu : ${def.closure.deciderRole}.` });
  }
  if (def.closure) approvalIssues(def.closure, 'closure', 'Le jalon de clôture', roleKeys, issues);
  for (const d of duplicates(def.views.map((v) => v.key))) issues.push({ path: 'views', message: `Vue en double : ${d}.` });

  checkFields(def.projectFields, 'projectFields', typeKeys, issues);
  // Aucun élément n'existe à la création d'un projet : un champ de référence obligatoire rendrait la création impossible.
  def.projectFields.forEach((f, i) => {
    if (f.type === 'file') {
      issues.push({ path: `projectFields[${i}]`, message: `« ${f.label} » : la fiche du projet ne reçoit pas de fichier. Mettez ce champ sur une sorte d’élément.` });
    }
    if (isLinkField(f) && (f.required || f.requiredWhen)) {
      issues.push({ path: `projectFields[${i}]`, message: 'Un champ « Référence à un élément » ne peut pas être obligatoire sur la fiche projet : aucun élément n’existe encore à la création du projet. Rendez-le facultatif.' });
    }
  });
  // Mise en page de la fiche projet (EC-10) : mêmes règles que les formulaires d'objet.
  if (def.projectForm) checkFormLayout(def.projectForm, def.projectFields, 'projectForm', issues);
  // Contrôles de la fiche projet (FUN-N27) : mêmes gardes que ceux d'un type (clé unique, aucun champ lié, champs connus).
  const projectRules = def.projectRules ?? [];
  for (const d of duplicates(projectRules.map((r) => r.key))) issues.push({ path: 'projectRules', message: `Contrôle en double : ${d}.` });
  const projectKnown = new Set(['title', ...def.projectFields.map((f) => f.key)]);
  projectRules.forEach((r, j) => {
    forbidLinked([r.condition], `le contrôle « ${r.key} »`, `projectRules[${j}]`, issues);
    for (const field of conditionFields(r.condition)) {
      if (!projectKnown.has(field)) issues.push({ path: `projectRules[${j}]`, message: `Le contrôle « ${r.key} » utilise un champ inconnu de la fiche projet : ${field}.` });
    }
  });
  def.objectTypes.forEach((t, i) => {
    checkType(t, i, def, typeKeys, issues);
    issues.push(...rollupIssues(def, t, `objectTypes[${i}]`));
  });

  def.workflows.forEach((w, i) => {
    const p = `workflows[${i}]`;
    const states = new Set(w.states.map((s) => s.key));
    for (const d of duplicates(w.states.map((s) => s.key))) issues.push({ path: `${p}.states`, message: `Statut en double : ${d}.` });
    if (!states.has(w.initial)) issues.push({ path: `${p}.initial`, message: `Le statut initial « ${w.initial} » n’existe pas.` });
    w.states.forEach((s, j) => {
      if (s.limitField && !def.projectFields.some((f) => f.key === s.limitField && f.type === 'number')) issues.push({ path: `${p}.states[${j}].limitField`, message: `Le statut « ${s.label} » prend sa limite dans un nombre que la fiche du projet n’a pas : ${s.limitField}.` });
    });
    const users = def.objectTypes.filter((t) => t.workflow === w.key);
    (w.transitions ?? []).forEach((t, j) => {
      const tp = `${p}.transitions[${j}]`;
      if (!states.has(t.to)) issues.push({ path: `${tp}.to`, message: `Statut cible inconnu : ${t.to}.` });
      if (t.from !== '*') for (const f of t.from) if (!states.has(f)) issues.push({ path: `${tp}.from`, message: `Statut source inconnu : ${f}.` });
      // Portée limitée à certains types (EC-11) : types existants qui utilisent ce workflow ; conditions sur leurs champs.
      for (const d of duplicates(t.typeKeys ?? [])) issues.push({ path: `${tp}.typeKeys`, message: `Type cité deux fois : ${d}.` });
      for (const k of t.typeKeys ?? []) {
        if (!typeKeys.has(k)) issues.push({ path: `${tp}.typeKeys`, message: `Le passage cite un type inconnu : ${k}.` });
        else if (!users.some((u) => u.key === k)) issues.push({ path: `${tp}.typeKeys`, message: `Le passage cite le type « ${k} », qui n’utilise pas ces statuts.` });
      }
      const scope = t.typeKeys ? users.filter((u) => t.typeKeys!.includes(u.key)) : users;
      const knownFields = new Set(['title', 'state', 'category', ...scope.flatMap((u) => u.fields.map((f) => f.key))]);
      for (const c of t.conditions ?? []) {
        if (!options.skipLinkedCitations) for (const l of linkedIn(c)) checkLinked(l, def, `${tp}.conditions`, issues);
        forbidLinked(comparedIn(c), 'un calcul comparé', `${tp}.conditions`, issues);
        for (const field of conditionFields(c)) {
          if (!knownFields.has(field)) issues.push({ path: `${tp}.conditions`, message: `La condition utilise un champ inconnu : ${field}.` });
        }
      }
      for (const d of duplicates(t.roles ?? [])) issues.push({ path: `${tp}.roles`, message: `Rôle de projet cité deux fois : ${d}.` });
      if (!options.skipLinkedCitations) for (const k of t.roles ?? []) if (!roleKeys.has(k)) issues.push({ path: `${tp}.roles`, message: `Le passage à « ${w.states.find((s) => s.key === t.to)?.label ?? t.to} » est réservé à un rôle de projet inconnu : ${k}.` });
      checkTransitionFields(t, scope, w.states.find((s) => s.key === t.to)?.label ?? t.to, tp, issues);
    });
  });

  const checkMilestone = (m: Pick<NonNullable<MethodDefinition['closure']>, 'checks'> | undefined, path: string) => {
    (m?.checks ?? []).forEach((c, j) => {
      const cp = `${path}.checks[${j}]`;
      forbidLinked(c.condition ? [c.condition] : [], `le prérequis « ${c.message} »`, cp, issues);
      if (c.kind === 'project') {
        const known = new Set(['title', ...def.projectFields.map((f) => f.key)]);
        for (const f of conditionFields(c.condition)) if (!known.has(f)) issues.push({ path: cp, message: `Le prérequis « ${c.message} » utilise un champ projet inconnu : ${f}.` });
        return;
      }
      const types = c.typeKeys.map((k) => def.objectTypes.find((t) => t.key === k));
      c.typeKeys.forEach((k, n) => {
        if (!types[n]) issues.push({ path: cp, message: `Le prérequis « ${c.message} » cite un type inconnu : ${k}.` });
      });
      const known = new Set(['title', 'state', 'category', ...types.flatMap((t) => t?.fields.map((f) => f.key) ?? [])]);
      const cond = c.condition;
      if (cond) for (const f of conditionFields(cond)) if (!known.has(f)) issues.push({ path: cp, message: `Le prérequis « ${c.message} » utilise un champ inconnu : ${f}.` });
    });
  };
  def.phases.forEach((ph, i) => {
    const p = `phases[${i}]`;
    for (const k of ph.deliverableTypes ?? []) {
      if (!typeKeys.has(k)) issues.push({ path: `${p}.deliverableTypes`, message: `L’étape « ${ph.label} » cite un type inconnu : ${k}.` });
    }
    checkMilestone(ph.exit, `${p}.exit`);
    // Format 2 (SM-13) : les prérequis d'un point de validation sont contrôlés comme ceux d'une sortie.
    (ph.points ?? []).forEach((pt, j) => checkMilestone(pt, `${p}.points[${j}]`));
  });
  checkMilestone(def.closure, 'closure');

  def.views.forEach((v, i) => {
    const p = `views[${i}]`;
    const types = v.typeKeys.map((k) => def.objectTypes.find((t) => t.key === k));
    v.typeKeys.forEach((k, j) => {
      if (!types[j]) issues.push({ path: `${p}.typeKeys`, message: `La vue « ${v.label} » cite un type inconnu : ${k}.` });
    });
    const known = types.filter((t): t is ObjectTypeDef => !!t);
    if (v.kind === 'kanban') {
      // Types partageant un même flux (tableau à étapes) ou aucun flux (tableau libre, D1B) ; le mélange reste refusé.
      const wfs = new Set(known.map((t) => t.workflow ?? ''));
      if (wfs.size > 1) {
        issues.push({ path: p, message: `La vue Kanban « ${v.label} » exige des types qui ont les mêmes statuts.` });
      }
    }
    if (v.kind === 'timeline') {
      for (const t of known) if (!t.roles?.start && !t.roles?.due && !t.roles?.date) {
        issues.push({ path: p, message: `La vue planning « ${v.label} » exige un rôle de date (start, due ou date) pour « ${t.label} ».` });
      }
    }
    if (v.kind === 'calendar') {
      for (const t of known) if (!t.roles?.date && !t.roles?.due) {
        issues.push({ path: p, message: `La vue calendrier « ${v.label} » exige un rôle date ou due pour « ${t.label} ».` });
      }
    }
    if (v.columns) {
      const colKeys = new Set(['ref', 'title', 'state', 'phase', ...known.flatMap((t) => t.fields.map((f) => f.key))]);
      for (const c of v.columns) {
        if (!isModuleColumn(c)) {
          if (!colKeys.has(c)) issues.push({ path: `${p}.columns`, message: `Colonne inconnue : ${c}.` });
          continue;
        }
        // Colonne calculée par un module (EC-09, EC-16) : le module doit la calculer pour un type de la vue.
        const computed = moduleColumns(def).find((m) => m.key === c);
        if (!computed) {
          issues.push({
            path: `${p}.columns`,
            message: `Colonne calculée indisponible : ${c} (le module qui la calcule n’est pas configuré pour cette méthode, ou sa configuration est invalide).`,
          });
        } else if (!computed.typeKeys.some((k) => v.typeKeys.includes(k))) {
          issues.push({ path: `${p}.columns`, message: `La colonne « ${computed.label} » ne concerne aucun type affiché par la vue « ${v.label} ».` });
        }
      }
    }
    // Départ de la vue (D-597).
    if (v.showWhen) {
      forbidLinked([v.showWhen], `la condition de la vue « ${v.label} »`, `${p}.showWhen`, issues);
      const readable = new Set(['title', ...(known.some((t) => t.workflow) ? ['state'] : []), ...known.flatMap((t) => t.fields.map((f) => f.key))]);
      for (const f of new Set(conditionFields(v.showWhen))) if (!readable.has(f)) issues.push({ path: `${p}.showWhen`, message: `La condition de la vue « ${v.label} » utilise un champ inconnu : ${f}.` });
    }
    if (v.showPeriod && !periodFields(def, v).some((f) => f.key === v.showPeriod!.field)) {
      issues.push({ path: `${p}.showPeriod`, message: `La période de la vue « ${v.label} » porte sur une date inconnue de ses types : ${v.showPeriod.field}.` });
    }
    if (v.sort && !startSorts(def, v).includes(v.sort.key)) {
      issues.push({ path: `${p}.sort`, message: v.kind === 'list' ? `La vue « ${v.label} » est triée sur une colonne inconnue : ${v.sort.key}.` : `Seule une liste a un tri de départ (vue « ${v.label} »).` });
    }
    if (v.groupBy && !startGroups(def, v).some((g) => g.key === v.groupBy)) {
      issues.push({ path: `${p}.groupBy`, message: `La vue « ${v.label} » ne peut pas être regroupée ainsi : ${v.groupBy}.` });
    }
    if (v.imageField !== undefined) {
      if (v.kind !== 'gallery') issues.push({ path: `${p}.imageField`, message: `Seule une galerie choisit son image (vue « ${v.label} »).` });
      else if (!known.some((t) => t.fields.some((f) => f.key === v.imageField && f.type === 'file'))) issues.push({ path: `${p}.imageField`, message: `La galerie « ${v.label} » prend son image dans un champ « Fichier ou image » inconnu : ${v.imageField}.` });
    }
    if (v.hideClosed && v.kind !== 'list' && v.kind !== 'gallery') issues.push({ path: `${p}.hideClosed`, message: `Seule une liste ou une galerie cache les éléments terminés au départ (vue « ${v.label} »).` });
  });

  // Tableau de bord composé (UC-08, écart EC-13).
  issues.push(...checkDashboard(def));

  // Membres du format 2 (SM-13) : sans effet sur une méthode qui n'en porte aucun.
  issues.push(...crossCheckV2(def));

  return issues;
}

/** Choix comparés par « au moins » dans le « Si » d'une règle (le seul genre de lecture que `conditionReads` ne détaille pas). */
function atLeastLeaves(c: MethodRuleCondition, out: { field: string; value: string }[] = []): { field: string; value: string }[] {
  if (c.op === 'all' || c.op === 'any') for (const x of c.conditions) atLeastLeaves(x, out);
  else if (c.op === 'not') atLeastLeaves(c.condition, out);
  else if (c.op === 'at_least') out.push({ field: c.field, value: c.value });
  return out;
}

/**
 * Contrôles croisés des membres du format 2 (SM-13, fiche point 6), tous bloquants : identifiant en double (tous genres confondus),
 * référence cassée (étape, point, catégorie, sorte, rôle, question, choix, cible d'un effet). Chaque message nomme l'élément par son
 * LIBELLÉ, jamais par son identifiant ; le chemin technique reste dans `path`.
 * SM-24 y ajoute : point lu par une condition puis visé par un effet (ARB-I-07), sorte d'un document obligatoire sans état « fait »
 * (ARB-I-08 (b)), point « pour information » demandant un document ou une réunion qu'une règle peut rendre obligatoire (ARB-I-08 (c)).
 * Type de réunion absent du bloc des réunions : SM-20. La liste « à vérifier » (étape vide, document inutilisé…) n'est PAS ici : elle
 * est dans `core/studio/milestone-editing.ts` (`methodChecks`), car elle ne bloque jamais.
 * Écrit par SM-14 : document obligatoire demandé par un point « pour information ».
 */
function crossCheckV2(def: MethodDefinition): Issue[] {
  const issues: Issue[] = [];
  const deliverables = def.deliverables ?? [];
  const meetings = def.expectedMeetings ?? [];
  const categories = def.deliverableCategories ?? [];
  const rules = def.conditionalRules ?? [];
  const phaseKeys = new Set(def.phases.map((p) => p.key));
  const typeKeys = new Set(def.objectTypes.map((t) => t.key));
  const roleKeys = new Set((def.projectRoles ?? []).map((r) => r.key));
  const projectField = new Map(def.projectFields.map((f) => [f.key, f]));
  const named = (label: string | undefined, fallback: string) => (label ? `« ${label} »` : fallback);
  // Éléments qu'une règle de la méthode peut rendre obligatoires (ARB-I-08 s'applique à eux comme aux éléments obligatoires).
  const requiredByRule = (kind: 'deliverable' | 'meeting') => new Set(rules.flatMap((r) => r.then.filter((e) => e.do === 'require' && e.target.kind === kind).map((e) => e.target.id)));
  const deliverableRequiredByRule = requiredByRule('deliverable');
  const meetingRequiredByRule = requiredByRule('meeting');
  // Revue g38 : un document « jamais appliqué » (ni d'office, ni ajouté par une règle) n'a pas à pouvoir être fourni.
  const deliverableIncludedByRule = new Set(rules.flatMap((r) => r.then.filter((e) => e.do === 'include' && e.target.kind === 'deliverable').map((e) => e.target.id)));

  // Identifiants : uniques dans toute la méthode, tous genres confondus ; points par identifiant (étape, ou sortie et clôture).
  const ids: { id: string; name: string; path: string }[] = [];
  const stepPoints = new Map<string, { label: string; phase: string; level: 'info' | 'required' }>();
  const fixedPoints = new Map<string, { name: string; kind: 'exit' | 'closure'; phase: string | null }>();
  const checksOf = (checks: readonly { id?: string | undefined; message: string }[], path: string) =>
    checks.forEach((c, j) => {
      if (c.id) ids.push({ id: c.id, name: `le prérequis « ${c.message} »`, path: `${path}.checks[${j}]` });
    });
  def.phases.forEach((ph, i) => {
    if (ph.exit) {
      const name = named(ph.exit.label, `la sortie de l’étape « ${ph.label} »`);
      if (ph.exit.id) {
        ids.push({ id: ph.exit.id, name, path: `phases[${i}].exit` });
        if (!fixedPoints.has(ph.exit.id)) fixedPoints.set(ph.exit.id, { name, kind: 'exit', phase: ph.key });
      }
      checksOf(ph.exit.checks, `phases[${i}].exit`);
    }
    (ph.points ?? []).forEach((pt, j) => {
      ids.push({ id: pt.id, name: `« ${pt.label} »`, path: `phases[${i}].points[${j}]` });
      if (!stepPoints.has(pt.id)) stepPoints.set(pt.id, { label: pt.label, phase: ph.key, level: pt.level });
      checksOf(pt.checks, `phases[${i}].points[${j}]`);
      if (pt.deciderRole && !roleKeys.has(pt.deciderRole)) {
        issues.push({ path: `phases[${i}].points[${j}].deciderRole`, message: `Le point de validation « ${pt.label} » cite un rôle de projet absent de la méthode.` });
      }
      approvalIssues(pt, `phases[${i}].points[${j}]`, `Le point de validation « ${pt.label} »`, roleKeys, issues);
    });
  });
  if (def.closure) {
    const name = named(def.closure.label, 'la clôture du projet');
    if (def.closure.id) {
      ids.push({ id: def.closure.id, name, path: 'closure' });
      if (!fixedPoints.has(def.closure.id)) fixedPoints.set(def.closure.id, { name, kind: 'closure', phase: null });
    }
    checksOf(def.closure.checks, 'closure');
  }
  categories.forEach((c, i) => ids.push({ id: c.id, name: `« ${c.label} »`, path: `deliverableCategories[${i}]` }));
  deliverables.forEach((d, i) => ids.push({ id: d.id, name: `« ${d.label} »`, path: `deliverables[${i}]` }));
  meetings.forEach((m, i) => ids.push({ id: m.id, name: `« ${m.label} »`, path: `expectedMeetings[${i}]` }));
  rules.forEach((r, i) => ids.push({ id: r.id, name: `la règle de la méthode ${ruleName(r, i)}`, path: `conditionalRules[${i}]` }));
  const first = new Map<string, string>();
  for (const e of ids) {
    const other = first.get(e.id);
    if (other === undefined) first.set(e.id, e.name);
    else issues.push({ path: e.path, message: `Deux éléments de la méthode portent le même identifiant : ${other} et ${e.name}. Chacun doit avoir le sien.` });
  }

  // Documents et réunions attendus : étape, point de la même étape, catégorie, sorte, rôles.
  const categoryIds = new Set(categories.map((c) => c.id));
  const attached = (what: string, e: { label: string; phase: string | null; point?: string | undefined }, path: string) => {
    const phaseKnown = e.phase === null || phaseKeys.has(e.phase);
    if (!phaseKnown) issues.push({ path: `${path}.phase`, message: `${what} « ${e.label} » est rattaché${what === 'La réunion' ? 'e' : ''} à une étape absente de la méthode.` });
    if (e.point === undefined) return;
    const pt = stepPoints.get(e.point);
    const fixed = fixedPoints.get(e.point);
    if (!pt && !fixed) issues.push({ path: `${path}.point`, message: `${what} « ${e.label} » est demandé${what === 'La réunion' ? 'e' : ''} par un point de validation absent de la méthode.` });
    else if (pt && phaseKnown && pt.phase !== e.phase) {
      issues.push({ path: `${path}.point`, message: `${what} « ${e.label} » est demandé${what === 'La réunion' ? 'e' : ''} par le point de validation « ${pt.label} », qui appartient à une autre étape.` });
    } else if (fixed && phaseKnown && fixed.phase !== e.phase) {
      // Sortie d'une étape : de cette étape seulement ; clôture : hors étape seulement (revue de l'intégration g31).
      issues.push({ path: `${path}.point`, message: `${what} « ${e.label} » est demandé${what === 'La réunion' ? 'e' : ''} par ${fixed.name}, qui appartient à une autre étape.` });
    }
  };
  deliverables.forEach((d, i) => {
    const p = `deliverables[${i}]`;
    attached('Le document', d, p);
    // SM-14 (ARB-I-08 (c), D-139 Q-VALIDATIONS) : un point « pour information » n'arrête rien ; il ne peut donc pas demander un document obligatoire.
    // SM-24 : un document qu'une règle PEUT rendre obligatoire est jugé comme un document obligatoire (TARGET §6).
    const mustBeDone = d.obligation === 'required' || deliverableRequiredByRule.has(d.id);
    const be = d.obligation === 'required' ? 'est obligatoire' : 'peut devenir obligatoire';
    const asked = d.point === undefined ? undefined : stepPoints.get(d.point);
    // Un point d'une autre étape est déjà refusé par `attached` : pour un document seulement rendu obligatoire par une règle, un seul message suffit.
    if (asked && asked.level === 'info' && (d.obligation === 'required' || (mustBeDone && asked.phase === d.phase))) {
      issues.push({ path: `${p}.point`, message: `Le document « ${d.label} » ${be}, mais le point de validation « ${asked.label} » qui le demande est seulement pour information : un point pour information n’arrête rien.` });
    }
    if (d.category !== undefined && !categoryIds.has(d.category)) issues.push({ path: `${p}.category`, message: `Le document « ${d.label} » est rangé dans une catégorie absente de la méthode.` });
    if (!typeKeys.has(d.typeKey)) issues.push({ path: `${p}.typeKey`, message: `Le document « ${d.label} » cite une sorte d’élément absente de la méthode.` });
    // ARB-I-08 (b) (SM-17, SM-24) : un document n'est « fourni » que par un élément dans un état de catégorie « fait » ; sans cet état il ne le sera jamais.
    const kind = def.objectTypes.find((t) => t.key === d.typeKey);
    const neverApplies = d.appliesByDefault === false && !deliverableIncludedByRule.has(d.id);
    if (kind && mustBeDone && !neverApplies) {
      const workflow = kind.workflow ? def.workflows.find((w) => w.key === kind.workflow) : undefined;
      if (!workflow?.states.some((st) => st.category === 'done')) {
        issues.push({ path: `${p}.typeKey`, message: `Le document « ${d.label} » ${be}, mais la sorte d’élément « ${kind.label} » n’a aucun statut « fait » : il ne pourrait jamais être fourni.` });
      }
    }
    if (d.autoCreate) {
      const ap = `${p}.autoCreate`;
      if (d.autoCreate.when === 'required' && !mustBeDone) issues.push({ path: ap, message: `Le document « ${d.label} » se crée quand il devient obligatoire, mais aucune règle ne le rend obligatoire : il ne serait jamais créé.` });
      const why = autoCreateProblem(def, d.typeKey);
      if (why) issues.push({ path: ap, message: `Le document « ${d.label} » ne peut pas être créé d’office. ${why}` });
    }
    // Preuve exigée au jalon (mandat D-288, L2.4-a) : membre facultatif ; absent, rien n'est contrôlé ici (comportement d'avant).
    const ev = d.evidence;
    if (ev) {
      const ep = `${p}.evidence`;
      // Une pièce, une version ou un visa ne se déposent que sur une sorte de trait « document » (module Documents).
      if (ev.level !== 'state' && kind && !kind.traits.includes('document')) {
        issues.push({ path: `${ep}.level`, message: `Le document « ${d.label} » exige un fichier déposé, mais la sorte d’élément « ${kind.label} » ne porte pas de fichier : choisissez une sorte de document ou la déclaration simple.` });
      }
      const roles = ev.visaRoles ?? [];
      if (ev.level === 'visa') {
        if (roles.length === 0) issues.push({ path: `${ep}.visaRoles`, message: `Le document « ${d.label} » exige des visas : nommez au moins un rôle de projet qui doit viser.` });
        if (roles.some((r) => !roleKeys.has(r))) issues.push({ path: `${ep}.visaRoles`, message: `Le document « ${d.label} » attend le visa d’un rôle de projet absent de la méthode.` });
        if (new Set(roles).size !== roles.length) issues.push({ path: `${ep}.visaRoles`, message: `Le document « ${d.label} » cite deux fois le même rôle de visa.` });
      } else if (ev.visaRoles !== undefined || ev.visaOf !== undefined) {
        issues.push({ path: `${ep}.level`, message: `Le document « ${d.label} » nomme des visas sans exiger de visa : choisissez le niveau « visas nominatifs » ou retirez les rôles.` });
      }
      // Mandat D-288, j2b (D-291, Q14) : le réglage du visa avec réserves ne vaut qu'au niveau « visas nominatifs ».
      if (ev.level !== 'visa' && ev.reserves !== undefined) {
        issues.push({ path: `${ep}.reserves`, message: `Le document « ${d.label} » règle le visa « Favorable avec réserves » sans exiger de visa : choisissez le niveau « visas nominatifs » ou retirez ce réglage.` });
      }
    }
  });
  // Revue g35 (D-198) : types de réunion du bloc des réunions (lu sans le valider ici : le bloc a son propre contrôle) et sortes « réunion ».
  const meetingsBlock = (def.modules as Record<string, unknown> | undefined)?.meetings as { meetingTypes?: unknown } | undefined;
  const meetingTypeKeys = new Set(
    (Array.isArray(meetingsBlock?.meetingTypes) ? (meetingsBlock.meetingTypes as unknown[]) : []).flatMap((t) => {
      const key = (t as { key?: unknown } | null)?.key;
      return typeof key === 'string' ? [key] : [];
    }),
  );
  const meetingKind = def.objectTypes.find((t) => t.traits.includes('meeting'));
  const hasMeetingKind = meetingKind !== undefined;
  meetings.forEach((m, i) => {
    const p = `expectedMeetings[${i}]`;
    attached('La réunion', m, p);
    if ((m.roles ?? []).some((r) => !roleKeys.has(r))) issues.push({ path: `${p}.roles`, message: `La réunion « ${m.label} » cite un rôle de projet absent de la méthode.` });
    // ARB-I-08 étendu aux réunions (D-198) : un point « pour information » n'arrête rien ; il ne peut pas demander une réunion obligatoire.
    const asked = m.point === undefined ? undefined : stepPoints.get(m.point);
    // Un point d'une autre étape est déjà refusé plus haut : un seul message suffit.
    if (asked && asked.phase === m.phase && asked.level === 'info' && (m.obligation === 'required' || meetingRequiredByRule.has(m.id))) {
      issues.push({ path: `${p}.point`, message: `La réunion « ${m.label} » ${m.obligation === 'required' ? 'est obligatoire' : 'peut devenir obligatoire'}, mais le point de validation « ${asked.label} » qui la demande est seulement pour information : un point pour information n’arrête rien.` });
    }
    if (m.meetingType !== undefined && !meetingTypeKeys.has(m.meetingType)) {
      issues.push({ path: `${p}.meetingType`, message: `La réunion « ${m.label} » cite un type de réunion absent de la méthode.` });
    }
    if (m.autoCreate) {
      const ap = `${p}.autoCreate`;
      if (m.autoCreate.when === 'required' && m.obligation !== 'required' && !meetingRequiredByRule.has(m.id)) {
        issues.push({ path: ap, message: `La réunion « ${m.label} » se planifie quand elle devient obligatoire, mais aucune règle ne la rend obligatoire : elle ne serait jamais planifiée.` });
      }
      const why = meetingKind ? autoCreateProblem(def, meetingKind.key) : m.obligation === 'required' ? null : 'Aucune sorte d’élément de la méthode n’est une réunion.';
      if (why) issues.push({ path: ap, message: `La réunion « ${m.label} » ne peut pas être planifiée d’office. ${why}` });
    }
    if (m.obligation === 'required' && !hasMeetingKind) {
      issues.push({ path: p, message: `La réunion « ${m.label} » est obligatoire, mais aucune sorte d’élément de la méthode n’est une réunion : elle ne pourrait jamais être tenue.` });
    }
  });

  // Criticité du projet : une question de la fiche du projet, en liste à choix unique.
  if (def.projectCriticality) {
    const f = projectField.get(def.projectCriticality.field);
    if (!f) issues.push({ path: 'projectCriticality.field', message: 'La criticité du projet désigne une question absente de la fiche du projet.' });
    else if (f.type !== 'enum') issues.push({ path: 'projectCriticality.field', message: `La criticité du projet désigne « ${f.label} », qui n’est pas une liste à choix unique.` });
  }

  // Règles de la méthode : ce que le « Si » lit, ce que le « alors » vise.
  const deliverableIds = new Set(deliverables.map((d) => d.id));
  const meetingIds = new Set(meetings.map((m) => m.id));
  // ARB-I-07 : qui lit quel point (un seul parcours des conditions, `conditionReads`).
  const readers = new Map<string, number[]>();
  rules.forEach((rule, i) => {
    for (const id of conditionReads(rule.when).points) pushTo(readers, id, i);
  });
  rules.forEach((rule, i) => {
    const p = `conditionalRules[${i}]`;
    const rn = ruleName(rule, i);
    const name = `La règle de la méthode ${rn}`;
    const reads = conditionReads(rule.when);
    const atLeast = atLeastLeaves(rule.when);
    if (reads.fields.some((f) => f !== 'title' && !projectField.has(f))) {
      // D1 (SM-22) : la phrase dit où est le problème ; la question n'existe plus, on ne peut donc la nommer que par la règle qui la lit.
      issues.push({ path: `${p}.when`, message: `${name} lit une question absente de la fiche du projet. Cette question est lue par la règle de la méthode ${rn} : modifiez-la d’abord.` });
    }
    for (const a of atLeast) {
      const f = projectField.get(a.field);
      if (!f) continue;
      if (f.type !== 'enum') issues.push({ path: `${p}.when`, message: `${name} compare « ${f.label} » par « au moins » : cette comparaison est réservée à une liste à choix unique.` });
      else if (!(f.options ?? []).some((o) => o.key === a.value)) issues.push({ path: `${p}.when`, message: `${name} compare « ${f.label} » à un choix absent de sa liste.` });
    }
    if (reads.points.some((id) => !stepPoints.has(id) && !fixedPoints.has(id))) issues.push({ path: `${p}.when`, message: `${name} lit un point de validation absent de la méthode.` });
    rule.then.forEach((effect, j) => {
      const { kind, id } = effect.target;
      const path = `${p}.then[${j}].target`;
      if (kind === 'deliverable' && !deliverableIds.has(id)) issues.push({ path, message: `${name} vise un document absent de la méthode.` });
      if (kind === 'meeting' && !meetingIds.has(id)) issues.push({ path, message: `${name} vise une réunion absente de la méthode.` });
      if (kind === 'projectField' && !projectField.has(id)) issues.push({ path, message: `${name} vise une question absente de la fiche du projet.` });
      if (kind === 'point' && !stepPoints.has(id)) {
        const fixed = fixedPoints.get(id);
        if (!fixed) issues.push({ path, message: `${name} vise un point de validation absent de la méthode.` });
        else {
          issues.push({
            path,
            message: `${name} vise ${fixed.name}, ${fixed.kind === 'exit' ? 'une sortie d’étape' : 'la clôture du projet'} : seul un point de validation d’une étape peut être ajouté ou retiré.`,
          });
        }
      }
      // ARB-I-07 : un point lu par la condition d'une règle, quelle qu'elle soit, n'est visé par aucun effet : pas de cascade, donc pas de cycle.
      const point = kind === 'point' ? stepPoints.get(id) : undefined;
      const reader = point ? readers.get(id)?.[0] : undefined;
      if (point && reader !== undefined) {
        issues.push({
          path,
          message:
            reader === i
              ? `${name} lit et vise le même point de validation « ${point.label} » : un point lu par une règle ne peut pas être ajouté ou retiré.`
              : `${name} vise le point de validation « ${point.label} », que la règle de la méthode ${ruleName(rules[reader], reader)} lit : un point lu par une règle ne peut pas être ajouté ou retiré.`,
        });
      }
    });
  });
  return issues;
}
