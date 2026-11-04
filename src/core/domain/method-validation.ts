/**
 * Validation d'une définition de méthode : structure (zod) puis cohérence croisée.
 * Utilisée à la publication (UC-13), à l'import de pack et par le Studio (UC-12).
 */
import type { Issue } from '../contracts/errors';
import {
  MethodDefinitionSchema,
  RESERVED_FIELD_KEYS,
  type FieldDef,
  type FormLayoutDef,
  type MethodDefinition,
  type ObjectTypeDef,
} from '../contracts/method';
import { conditionFields } from './conditions';
import { COMPUTABLE_TYPES, expressionFields, formulaOrder } from './expressions';
import { normalizeFieldValue } from './fields';
import { isModuleColumn, moduleColumns } from './view-columns';
import { checkDashboard } from './dashboard';
import type { Condition, Expression, LinkedCondition } from '../contracts/method';
import { jsonByteLength } from '../contracts/api/common';

export type MethodValidation =
  | { ok: true; definition: MethodDefinition; issues: [] }
  | { ok: false; definition: MethodDefinition | null; issues: Issue[] };

export interface ValidationOptions {
  /**
   * N'exige pas que les types, champs et états cités par une condition « objets liés » existent dans la méthode.
   * Réservé au contrôle d'un élément de pack isolé (`packs/format.ts`) : le type lié y est absent par construction.
   * Les citations sont vérifiées à l'insertion dans un brouillon réel (validation complète, sans cette option).
   */
  skipLinkedCitations?: boolean;
  /**
   * N'applique pas les clés de champ réservées ajoutées par SM-04 (`category`, `constructor`, `prototype`, `__proto__`, ARB-R-20) :
   * rejeu d'une publication faite ailleurs (le rejeu ne se refuse que sur la garde et la structure).
   */
  skipNewReservedKeys?: boolean;
}

/** Clés de champ refusées en plus de `RESERVED_FIELD_KEYS` (qui ne change pas), à l'écriture d'un brouillon (ARB-R-20). */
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
} as const;

const mio = (bytes: number): string => (bytes / 1024 / 1024).toFixed(2).replace('.', ',');

/** Bornes d'écriture d'une définition déjà lue par zod : une phrase par genre en trop, le genre nommé. */
export function methodBoundIssues(def: MethodDefinition): Issue[] {
  const L = METHOD_WRITE_LIMITS;
  const issues: Issue[] = [];
  const plural = (n: number, one: string, many: string) => `${n.toLocaleString('fr-FR')} ${n > 1 ? many : one}`;
  const bytes = jsonByteLength(def);
  if (bytes !== null && bytes > L.definitionBytes) {
    issues.push({ path: '', message: `La définition de la méthode pèse ${mio(bytes)} Mio : ${mio(L.definitionBytes)} Mio au plus.` });
  }
  if (def.phases.length > L.phases) issues.push({ path: 'phases', message: `La méthode compte ${plural(def.phases.length, 'étape', 'étapes')} : ${L.phases} étapes au plus.` });
  let documents = def.closure?.checks?.length ?? 0;
  def.phases.forEach((ph, i) => {
    const n = ph.exit?.checks?.length ?? 0;
    documents += n;
    if (n > L.checksPerPhase) {
      issues.push({ path: `phases[${i}].exit.checks`, message: `L’étape « ${ph.label} » compte ${plural(n, 'prérequis', 'prérequis')} de jalon : ${L.checksPerPhase} prérequis au plus par étape.` });
    }
  });
  if (documents > L.documents) {
    issues.push({ path: 'phases', message: `La méthode compte ${plural(documents, 'document attendu', 'documents attendus')} (prérequis de jalon) : ${L.documents.toLocaleString('fr-FR')} documents au plus.` });
  }
  const rules = def.objectTypes.reduce((n, t) => n + (t.rules?.length ?? 0), 0);
  if (rules > L.rules) issues.push({ path: 'objectTypes', message: `La méthode compte ${plural(rules, 'règle', 'règles')} : ${L.rules} règles au plus.` });
  if (def.objectTypes.length > L.kinds) {
    issues.push({ path: 'objectTypes', message: `La méthode compte ${plural(def.objectTypes.length, 'sorte d’élément', 'sortes d’éléments')} : ${L.kinds.toLocaleString('fr-FR')} sortes au plus.` });
  }
  const fieldsOf = [...def.projectFields.map((f, j) => ({ f, path: `projectFields[${j}]` })), ...def.objectTypes.flatMap((t, i) => t.fields.map((f, j) => ({ f, path: `objectTypes[${i}].fields[${j}]` })))];
  for (const { f, path } of fieldsOf) {
    if ((f.options?.length ?? 0) > L.kinds) {
      issues.push({ path: `${path}.options`, message: `Le champ « ${f.label} » propose ${plural(f.options!.length, 'sorte', 'sortes')} : ${L.kinds.toLocaleString('fr-FR')} sortes au plus.` });
    }
  }
  return issues;
}

/** Champs dont la clé est réservée à l'écriture d'un brouillon (ARB-R-20) : `category`, `constructor`, `prototype`, `__proto__`. */
export function draftReservedKeyIssues(def: MethodDefinition): Issue[] {
  const issues: Issue[] = [];
  const check = (fields: FieldDef[], path: string) =>
    fields.forEach((f, i) => {
      if ((DRAFT_RESERVED_FIELD_KEYS as readonly string[]).includes(f.key)) {
        issues.push({ path: `${path}[${i}].key`, message: `La clé « ${f.key} » est réservée par le noyau : choisissez une autre clé de champ.` });
      }
    });
  check(def.projectFields, 'projectFields');
  def.objectTypes.forEach((t, i) => check(t.fields, `objectTypes[${i}].fields`));
  return issues;
}

export function validateMethodDefinition(input: unknown, options: ValidationOptions = {}): MethodValidation {
  const parsed = MethodDefinitionSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      definition: null,
      issues: parsed.error.issues.map((i) => ({ path: i.path.map(String).join('.'), message: i.message })),
    };
  }
  const issues = [...crossCheck(parsed.data, options), ...(options.skipNewReservedKeys ? [] : draftReservedKeyIssues(parsed.data))];
  return issues.length === 0
    ? { ok: true, definition: parsed.data, issues: [] }
    : { ok: false, definition: parsed.data, issues };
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

function duplicates(keys: string[]): string[] {
  const seen = new Set<string>();
  const dup = new Set<string>();
  for (const k of keys) (seen.has(k) ? dup : seen).add(k);
  return [...dup];
}

function checkFields(fields: FieldDef[], path: string, typeKeys: Set<string>, issues: Issue[]) {
  for (const d of duplicates(fields.map((f) => f.key))) issues.push({ path, message: `Clé de champ en double : ${d}.` });
  fields.forEach((f, i) => {
    const p = `${path}[${i}]`;
    if ((RESERVED_FIELD_KEYS as readonly string[]).includes(f.key)) {
      issues.push({ path: `${p}.key`, message: `La clé « ${f.key} » est réservée par le noyau.` });
    }
    const hasOptions = f.type === 'enum' || f.type === 'multienum';
    if (hasOptions) {
      if (!f.options || f.options.length === 0) issues.push({ path: `${p}.options`, message: `Le champ « ${f.label} » doit proposer au moins une option.` });
      else for (const d of duplicates(f.options.map((o) => o.key))) issues.push({ path: `${p}.options`, message: `Option en double : ${d}.` });
    } else if (f.options) {
      issues.push({ path: `${p}.options`, message: `Le champ « ${f.label} » (${f.type}) ne prend pas d’options.` });
    }
    if (f.type === 'reference') {
      if (!f.refType) issues.push({ path: `${p}.refType`, message: `Le champ « ${f.label} » doit indiquer le type référencé.` });
      else if (!typeKeys.has(f.refType)) issues.push({ path: `${p}.refType`, message: `Type référencé inconnu : ${f.refType}.` });
    } else if (f.refType) {
      issues.push({ path: `${p}.refType`, message: `Seul un champ « reference » indique un type référencé.` });
    }
    if (f.min !== undefined && f.max !== undefined && f.min > f.max) {
      issues.push({ path: p, message: `Le champ « ${f.label} » a un minimum supérieur au maximum.` });
    }
    if (f.defaultValue !== undefined && f.defaultValue !== null) {
      const r = normalizeFieldValue(f, f.defaultValue);
      if (r.issue) issues.push({ path: `${p}.defaultValue`, message: `Valeur par défaut invalide : ${r.issue}` });
    }
    if (f.formula) checkFormula(f.formula, f, fields, `${p}.formula`, issues);
  });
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
    default:
      return [];
  }
}

/** Conditions portées par une expression (`if`), à n'importe quelle profondeur. */
function expressionConditions(e: Expression): Condition[] {
  if ('value' in e || !('op' in e)) return [];
  switch (e.op) {
    case 'round':
      return expressionConditions(e.arg);
    case 'days_between':
      return [...expressionConditions(e.from), ...expressionConditions(e.to)];
    case 'add_days':
      return [...expressionConditions(e.date), ...expressionConditions(e.days)];
    case 'if':
      return [e.condition, ...expressionConditions(e.then), ...expressionConditions(e.else)];
    case 'lookup':
      return [];
    default:
      return e.args.flatMap(expressionConditions);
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
    else if (f.type !== 'reference') issues.push({ path, message: `La condition sur les éléments liés exige un champ de type référence : « ${f.label} » n’en est pas un.` });
  }
  const workflow = def.workflows.find((w) => w.key === type.workflow);
  if (c.states?.length) {
    if (!workflow) issues.push({ path, message: `La condition sur les éléments liés cite des états, mais le type « ${type.label} » n’a pas d’étapes.` });
    else for (const k of c.states) if (!workflow.states.some((s) => s.key === k)) issues.push({ path, message: `La condition sur les éléments liés cite un état inconnu du type « ${type.label} » : ${k}.` });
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
  checkFields(t.fields, `${p}.fields`, typeKeys, issues);
  if (t.workflow && !def.workflows.some((w) => w.key === t.workflow)) {
    issues.push({ path: `${p}.workflow`, message: `Étapes inconnues pour « ${t.label} » : ${t.workflow}.` });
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

function crossCheck(def: MethodDefinition, options: ValidationOptions): Issue[] {
  const issues: Issue[] = [];
  const typeKeys = new Set(def.objectTypes.map((t) => t.key));

  for (const d of duplicates(def.objectTypes.map((t) => t.key))) issues.push({ path: 'objectTypes', message: `Type en double : ${d}.` });
  for (const d of duplicates(def.objectTypes.map((t) => t.refPrefix))) issues.push({ path: 'objectTypes', message: `Préfixe de référence en double : ${d}.` });
  for (const d of duplicates(def.workflows.map((w) => w.key))) issues.push({ path: 'workflows', message: `Étapes en double : ${d}.` });
  for (const d of duplicates(def.phases.map((x) => x.key))) issues.push({ path: 'phases', message: `Phase en double : ${d}.` });
  // Rôles de projet (ADR-R7, chantier R) : contrôles additifs, sans effet sur une méthode qui n'en déclare pas.
  const projectRoles = def.projectRoles ?? [];
  for (const d of duplicates(projectRoles.map((r) => r.key))) issues.push({ path: 'projectRoles', message: `Rôle de projet en double : ${d}.` });
  const roleKeys = new Set(projectRoles.map((r) => r.key));
  def.phases.forEach((ph, i) => {
    if (ph.ownerRole && !roleKeys.has(ph.ownerRole)) issues.push({ path: `phases[${i}].ownerRole`, message: `La phase « ${ph.label} » cite un rôle de projet inconnu : ${ph.ownerRole}.` });
    const decider = ph.exit?.deciderRole;
    if (decider && !roleKeys.has(decider)) issues.push({ path: `phases[${i}].exit.deciderRole`, message: `Le jalon de « ${ph.label} » cite un rôle de projet inconnu : ${decider}.` });
  });
  if (def.closure?.deciderRole && !roleKeys.has(def.closure.deciderRole)) {
    issues.push({ path: 'closure.deciderRole', message: `Le jalon de clôture cite un rôle de projet inconnu : ${def.closure.deciderRole}.` });
  }
  for (const d of duplicates(def.views.map((v) => v.key))) issues.push({ path: 'views', message: `Vue en double : ${d}.` });

  checkFields(def.projectFields, 'projectFields', typeKeys, issues);
  // Aucun élément n'existe à la création d'un projet : un champ de référence obligatoire rendrait la création impossible.
  def.projectFields.forEach((f, i) => {
    if (f.type === 'reference' && f.required) {
      issues.push({ path: `projectFields[${i}]`, message: 'Un champ « Référence à un élément » ne peut pas être obligatoire sur la fiche projet : aucun élément n’existe encore à la création du projet. Rendez-le facultatif.' });
    }
  });
  // Mise en page de la fiche projet (EC-10) : mêmes règles que les formulaires d'objet.
  if (def.projectForm) checkFormLayout(def.projectForm, def.projectFields, 'projectForm', issues);
  def.objectTypes.forEach((t, i) => checkType(t, i, def, typeKeys, issues));

  def.workflows.forEach((w, i) => {
    const p = `workflows[${i}]`;
    const states = new Set(w.states.map((s) => s.key));
    for (const d of duplicates(w.states.map((s) => s.key))) issues.push({ path: `${p}.states`, message: `État en double : ${d}.` });
    if (!states.has(w.initial)) issues.push({ path: `${p}.initial`, message: `L’état initial « ${w.initial} » n’existe pas.` });
    const users = def.objectTypes.filter((t) => t.workflow === w.key);
    (w.transitions ?? []).forEach((t, j) => {
      const tp = `${p}.transitions[${j}]`;
      if (!states.has(t.to)) issues.push({ path: `${tp}.to`, message: `État cible inconnu : ${t.to}.` });
      if (t.from !== '*') for (const f of t.from) if (!states.has(f)) issues.push({ path: `${tp}.from`, message: `État source inconnu : ${f}.` });
      // Portée limitée à certains types (EC-11) : types existants qui utilisent ce workflow ; conditions sur leurs champs.
      for (const d of duplicates(t.typeKeys ?? [])) issues.push({ path: `${tp}.typeKeys`, message: `Type cité deux fois : ${d}.` });
      for (const k of t.typeKeys ?? []) {
        if (!typeKeys.has(k)) issues.push({ path: `${tp}.typeKeys`, message: `La transition cite un type inconnu : ${k}.` });
        else if (!users.some((u) => u.key === k)) issues.push({ path: `${tp}.typeKeys`, message: `La transition cite le type « ${k} », qui n’utilise pas ces étapes.` });
      }
      const scope = t.typeKeys ? users.filter((u) => t.typeKeys!.includes(u.key)) : users;
      const knownFields = new Set(['title', 'state', 'category', ...scope.flatMap((u) => u.fields.map((f) => f.key))]);
      for (const c of t.conditions ?? []) {
        if (!options.skipLinkedCitations) for (const l of linkedIn(c)) checkLinked(l, def, `${tp}.conditions`, issues);
        for (const field of conditionFields(c)) {
          if (!knownFields.has(field)) issues.push({ path: `${tp}.conditions`, message: `La condition utilise un champ inconnu : ${field}.` });
        }
      }
    });
  });

  const checkMilestone = (m: MethodDefinition['closure'], path: string) => {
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
      if (!typeKeys.has(k)) issues.push({ path: `${p}.deliverableTypes`, message: `La phase « ${ph.label} » cite un type inconnu : ${k}.` });
    }
    checkMilestone(ph.exit, `${p}.exit`);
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
        issues.push({ path: p, message: `La vue Kanban « ${v.label} » exige des types qui ont les mêmes étapes.` });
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
  });

  // Tableau de bord composé (UC-08, écart EC-13).
  issues.push(...checkDashboard(def));

  return issues;
}
