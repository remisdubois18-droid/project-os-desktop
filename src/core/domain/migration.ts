/**
 * Migration d'un projet vers une autre version de sa méthode (UC-14) : calcul d'impact et transformation
 * des valeurs, en logique pure. Rien n'est modifié sans acceptation explicite ; toute valeur perdue est listée.
 */
import { projectSheetFields } from '../vat';
import type { FieldValue, FieldValues, Item, LeftBehindItem, MigrationPlan } from '../contracts/entities';
import type { FieldDef, MethodDefinition, ObjectTypeDef, WorkflowDef } from '../contracts/method';
import { jsonEqual } from './canonical';
import { outOfLimits, withoutFields } from './computed-limits';
import { applyFormulas } from './expressions';
import { dependentIssues, isRequiredNow, type FieldContext } from './field-rules';
import { carryValue } from './field-carry';
import { displayValue, isEmpty, normalizeFieldValue } from './fields';
import { findState, findType, findWorkflow } from './method-model';
import type { GivenBack } from './migration-back';
import { evaluateRules } from './rules';
import { plural } from './text';
import { isLinkField, linkedIds } from './link-fields';
import { definitionsFor } from './signed-amount';
// BAO-8, relance 1 de 4a (D-271, CH-215) : données de l'outil d'une ligne budgétaire, gardées si le type reste budgétaire.
import { toolFields } from './tool-fields';

export type StateMappings = Record<string, Record<string, string>>;

export interface MigratedValues {
  values: FieldValues;
  dropped: { field: string; value: FieldValue }[];
}

/** Valeur telle que le champ de la nouvelle version la garde ; `null` : perdue. Seule règle de l'annonce et du passage. */
function carried(from: FieldDef | undefined, to: FieldDef, value: FieldValue): FieldValue | null {
  const moved = from ? carryValue(from, to, value) : value;
  // SD-11 : un choix retiré de la méthode ne fait pas perdre ceux qui y sont encore.
  const next = to.type === 'multienum' && Array.isArray(moved) ? moved.filter((k) => (to.options ?? []).some((o) => o.key === k)) : moved;
  const { value: kept, issue } = normalizeFieldValue(to, next);
  return issue ? null : kept;
}

/** Transpose des valeurs d'une liste de champs vers une autre (même clé = même champ) ; `given` : valeurs rendues telles quelles (D-1091). */
export function migrateFieldValues(fromDefs: FieldDef[], toDefs: FieldDef[], values: FieldValues, title = '', given: FieldValues = {}): MigratedValues {
  const out: FieldValues = {};
  const dropped: { field: string; value: FieldValue }[] = [];
  const places = definitionsFor(toDefs, values);
  for (const [key, value] of Object.entries(values)) {
    if (Object.hasOwn(given, key)) continue;
    const def = places.find((d) => d.key === key);
    if (!def) {
      dropped.push({ field: key, value });
      continue;
    }
    if (def.formula) continue; // recalculé ci-dessous
    const kept = carried(fromDefs.find((d) => d.key === key), def, value);
    if (kept !== null) {
      out[key] = kept;
      // Seuls les choix retirés sont annoncés et gardés dans l'historique, pas ceux qui restent.
      const gone = def.type === 'multienum' && Array.isArray(kept) && Array.isArray(value) ? (value as string[]).filter((k) => !(kept as string[]).includes(k)) : [];
      if (gone.length > 0) dropped.push({ field: key, value: gone });
    }
    else if (!isEmpty(value)) dropped.push({ field: key, value });
  }
  // `null` rendu : l'information redevient vide, elle n'est pas enregistrée.
  Object.assign(out, Object.fromEntries(Object.entries(given).filter(([, value]) => value !== null)));
  const formulas = applyFormulas(toDefs, out, title);
  // Résultat hors des limites du champ (D-619) : laissé vide et annoncé, jamais enregistré (l'élément ne se lirait plus).
  const over = outOfLimits(toDefs, formulas).map((i) => i.field);
  const computed = withoutFields(formulas, over);
  // Une valeur saisie remplacée par un calcul différent est une perte à signaler.
  for (const def of toDefs.filter((d) => d.formula)) {
    const before = values[def.key];
    const fromDef = fromDefs.find((d) => d.key === def.key);
    if (fromDef && !fromDef.formula && !isEmpty(before) && !jsonEqual(before, computed[def.key] ?? null)) {
      dropped.push({ field: def.key, value: before! });
    } else if (over.includes(def.key)) dropped.push({ field: def.key, value: formulas[def.key]! });
  }
  return { values: computed, dropped };
}

/**
 * Statut proposé pour un statut qui disparaît (STU-04 puis V-06, audit du 21/12/2026) : seulement un statut de **même nom et de même
 * catégorie** dans la nouvelle version (sa clé seule a changé) ; sinon aucun (`''`) : la personne choisit elle-même. Le seul statut
 * restant de la même catégorie n'est plus proposé : dans les méthodes fournies, « En cours » donnait ainsi « Bloquée ».
 */
export function suggestState(oldWf: WorkflowDef | undefined, newWf: WorkflowDef, oldState: string): string {
  const old = findState(oldWf, oldState);
  const norm = (t: string) => t.trim().toLocaleLowerCase('fr');
  if (!old) return '';
  const sameName = newWf.states.filter((s) => norm(s.label) === norm(old.label));
  return sameName.length === 1 && sameName[0]!.category === old.category ? sameName[0]!.key : '';
}

/** État d'un objet après migration ; `null` si une correspondance manque. */
export function migrateState(from: MethodDefinition, to: MethodDefinition, item: Item, mappings: StateMappings): { state: string | null; missing: boolean } {
  const newWf = findWorkflow(to, item.typeKey);
  if (!newWf) return { state: null, missing: false };
  if (item.state === null) return { state: newWf.initial, missing: false };
  if (newWf.states.some((s) => s.key === item.state)) return { state: item.state, missing: false };
  const mapped = mappings[item.typeKey]?.[item.state];
  if (mapped && newWf.states.some((s) => s.key === mapped)) return { state: mapped, missing: false };
  void from;
  return { state: null, missing: true };
}

function fieldChanges(fromDefs: FieldDef[], toDefs: FieldDef[], typeKey: string | null, subjects: ({ values: FieldValues } & FieldContext)[]): MigrationPlan['fields'] {
  const changes: MigrationPlan['fields'] = [];
  const count = (pred: (v: FieldValues) => boolean) => subjects.filter((s) => pred(s.values)).length;
  for (const f of fromDefs) {
    const t = toDefs.find((d) => d.key === f.key);
    if (!t) {
      changes.push({ typeKey, fieldKey: f.key, label: f.label, change: 'removed', affectedItems: count((v) => !isEmpty(v[f.key])) });
      continue;
    }
    if (t.formula && !f.formula) changes.push({ typeKey, fieldKey: f.key, label: t.label, change: 'became_computed', affectedItems: count((v) => !isEmpty(v[f.key])) });
    else if (t.formula && f.formula && !jsonEqual(t.formula, f.formula)) {
      changes.push({ typeKey, fieldKey: f.key, label: t.label, change: 'formula_changed', affectedItems: subjects.length });
    }
    if (t.type !== f.type) {
      changes.push({ typeKey, fieldKey: f.key, label: t.label, change: 'type_changed', affectedItems: count((v) => !isEmpty(v[f.key]) && carried(f, t, v[f.key]!) === null) });
    } else if ((f.type === 'enum' || f.type === 'multienum') && (f.options ?? []).some((o) => !(t.options ?? []).some((x) => x.key === o.key))) {
      changes.push({ typeKey, fieldKey: f.key, label: t.label, change: 'options_removed', affectedItems: count((v) => !isEmpty(v[f.key]) && !!normalizeFieldValue(t, v[f.key]).issue) });
    }
    // Obligation, sous condition ou non (D-595) : les éléments à compléter sont ceux où le champ est vide et exigé dès maintenant.
    if ((t.required || t.requiredWhen) && (!f.required || f.visibleWhen) && !(jsonEqual([f.required, f.requiredWhen, f.visibleWhen], [t.required, t.requiredWhen, t.visibleWhen]))) {
      const affected = subjects.filter((x) => isEmpty(x.values[f.key]) && isRequiredNow(t, toDefs, x.values, x) && !isRequiredNow(f, fromDefs, x.values, x)).length;
      if (t.required || affected > 0) changes.push({ typeKey, fieldKey: f.key, label: t.label, change: 'became_required', affectedItems: affected });
    }
  }
  for (const t of toDefs.filter((d) => !fromDefs.some((f) => f.key === d.key))) {
    changes.push({ typeKey, fieldKey: t.key, label: t.label, change: 'added', affectedItems: subjects.filter((x) => isRequiredNow(t, toDefs, x.values, x)).length });
  }
  return changes;
}

/** Désignation de la cible dans un message : la version (même méthode) ou la méthode et sa version (copie, stu-T4). */
function targetLabel(from: MethodDefinition, to: MethodDefinition): string {
  return to.key === from.key ? `la version ${to.version}` : `la méthode « ${to.name} » v${to.version}`;
}

/** Plan de migration : `toVerify` et `leftBehind` sont toujours remplis par le calcul (facultatifs au contrat pour les anciennes réponses). */
export type CheckedMigrationPlan = MigrationPlan & { toVerify: string[]; leftBehind: LeftBehindItem[] };

/** État d'une étape du projet avant la migration (ligne de `project_phases`). */
export interface PhaseStateInput {
  key: string;
  status: string;
}

/**
 * Impasses P1, R1, R2 (ARB-I-05) : étapes de la version cible non passées mais situées AVANT l'étape en cours (P1 : insérée ;
 * R2 : déplacée), ou, quand plus aucune étape n'est en cours, étapes non passées (R1 : ajoutée à la fin). L'étape décidée ne
 * rejoint jamais une étape située avant (ARB-I-04) : elles ne pourront plus être validées. Fonction pure, sans lecture ni écriture.
 */
export function strandedPhases(to: MethodDefinition, states: PhaseStateInput[] | undefined, currentPhase: string | null | undefined): { key: string; label: string }[] {
  if (!states || states.length === 0 || to.phases.length === 0) return [];
  const statusOf = (key: string) => states.find((s) => s.key === key)?.status ?? 'pending';
  const index = currentPhase ? to.phases.findIndex((p) => p.key === currentPhase) : -1;
  const before = currentPhase && index >= 0 ? to.phases.slice(0, index) : currentPhase ? [] : to.phases;
  return before.filter((p) => statusOf(p.key) !== 'passed').map((p) => ({ key: p.key, label: p.label }));
}

/** Rôles « personne suivie » et « échéance » qui changent de champ : ce que les listes, les rappels et la recherche liront après le passage. */
export function movedRoles(from: MethodDefinition, to: MethodDefinition, items: readonly Item[]): string[] {
  return to.objectTypes.flatMap((b) => {
    const a = findType(from, b.key);
    const live = items.filter((i) => i.typeKey === b.key && !i.deletedAt);
    if (!a || live.length === 0) return [];
    return ([['assignee', 'la personne suivie'], ['due', 'l’échéance suivie']] as const).flatMap(([role, words]) => {
      const [old, next] = [a.roles?.[role], b.roles?.[role]];
      const field = b.fields.find((f) => f.key === next);
      if (!old || !next || old === next || !field) return [];
      const empty = live.filter((i) => !isEmpty(i.fields[old]) && isEmpty(i.fields[next])).length;
      return [`« ${b.label} » : ${words} devient « ${field.label} »${empty > 0 ? `, à remplir dans ${plural(empty, 'élément', 'éléments')}` : ''}.`];
    });
  });
}

/** Le statut et l'étape rendus remplacent ceux d'aujourd'hui avant tout calcul. */
export function withPlaceBack<T extends Pick<Item, 'state' | 'phase'>>(item: T, given: GivenBack | undefined): T {
  return given?.state || given?.phase ? { ...item, state: given.state ?? item.state, phase: given.phase ?? item.phase } : item;
}

export function planMethodMigration(input: {
  projectId: string;
  from: MethodDefinition;
  to: MethodDefinition;
  projectName: string;
  projectFields: FieldValues;
  items: Item[];
  mappings?: StateMappings;
  /** Phase courante du projet (méthodes à phases). */
  currentPhase?: string | null;
  /** État des étapes du projet (lignes de `project_phases`) ; absent ou vide : aucune détection d'impasse. */
  phaseStates?: PhaseStateInput[];
  /**
   * Éléments nouveaux restés derrière le projet, avec la décision donnée à chacun (SM-26) : remplace la garde provisoire de SM-06 (ARB-I-05).
   * Un élément non tranché empêche le changement ; absent : la garde provisoire de SM-06 reste le seul contrôle (appels sans état de projet).
   */
  leftBehind?: LeftBehindItem[];
  /** D-1091 : ce que le retour à une version d'avant rend, par élément ; `''` : la fiche du projet. */
  given?: ReadonlyMap<string, GivenBack>;
}): CheckedMigrationPlan {
  const { from, to } = input;
  const givenTo = (id: string): FieldValues => input.given?.get(id)?.fields ?? {};
  const items = input.items.map((i) => withPlaceBack(i, input.given?.get(i.id)));
  const mappings = input.mappings ?? {};
  const live = items.filter((i) => !i.deletedAt);
  const blocking: string[] = [];
  const dataLoss: MigrationPlan['dataLoss'] = [];
  const byId = new Map(items.map((i) => [i.id, i]));
  /** Valeur retirée, en mots de la version quittée : un élément lié se lit par sa référence et son titre, jamais par son identifiant. */
  const shown = (defs: FieldDef[], key: string, value: FieldValue): string => {
    const def = defs.find((f) => f.key === key);
    if (!def || !isLinkField(def)) return displayValue(def, value);
    return linkedIds(value).map((id) => {
      const linked = byId.get(id);
      return linked ? `${linked.ref} ${linked.title}` : 'élément effacé';
    }).join(', ');
  };

  const typeKeys = new Set([...from.objectTypes.map((t) => t.key), ...to.objectTypes.map((t) => t.key)]);
  const types: MigrationPlan['types'] = [...typeKeys].map((key) => {
    const a = findType(from, key);
    const b = findType(to, key);
    const ofType = items.filter((i) => i.typeKey === key);
    const itemCount = ofType.length;
    const change = a && b ? 'kept' : b ? 'added' : 'removed';
    // Un élément supprimé bloque aussi : sans son type, il ne se lirait plus, ne se restaurerait plus et empêcherait le retour.
    if (change === 'removed' && itemCount > 0) {
      const many = itemCount > 1;
      const deleted = ofType.filter((i) => i.deletedAt).length;
      const where = deleted === 0 ? '.' : deleted < itemCount ? `, dont ${deleted} dans « Éléments supprimés ».` : `${many ? ', tous' : ','} dans « Éléments supprimés ». Supprimez-${many ? 'les' : 'le'} définitivement pour pouvoir changer de version.`;
      blocking.push(`Le type « ${a!.label} » n’existe plus dans ${targetLabel(from, to)} alors que ${plural(itemCount, 'élément', 'éléments')} ${many ? 'l’utilisent' : 'l’utilise'}${where}`);
    }
    return { typeKey: key, label: (b ?? a)!.label, change, itemCount };
  });
  // Écart EC-22 : un type conservé qui perd un usage est signalé (sans blocage) ; rien n'est supprimé.
  const lostTraits: MigrationPlan['lostTraits'] = from.objectTypes.flatMap((a) => {
    const b = findType(to, a.key);
    if (!b) return [];
    const itemCount = items.filter((i) => i.typeKey === a.key).length;
    return a.traits.filter((t) => !b.traits.includes(t)).map((trait) => ({ typeKey: a.key, label: b.label, trait, itemCount }));
  });

  if (input.currentPhase && to.phases.length > 0 && !to.phases.some((p) => p.key === input.currentPhase)) {
    const label = from.phases.find((p) => p.key === input.currentPhase)?.label ?? input.currentPhase;
    blocking.push(`L’étape courante « ${label} » n’existe plus dans ${targetLabel(from, to)}.`);
  }
  const toVerify: string[] = [];
  if (input.leftBehind) {
    // Conception de SM-26 (Q-MIGRATION, D-145) : le changement n'est pas proposé tant qu'un élément nouveau resté derrière le projet n'est pas tranché.
    const undecided = input.leftBehind.filter((i) => i.decision === null).length;
    if (undecided > 0) blocking.push(`${undecided} ${undecided > 1 ? 'éléments' : 'élément'} à trancher avant de changer de version : « À compléter » ou « Non applicable » pour chacun.`);
  } else {
    // Garde provisoire (ARB-I-05, SM-06) : une méthode sans bloc `closure` n'est jamais dérogeable. Gardée pour les appels qui ne donnent pas l'état du projet.
    for (const stranded of strandedPhases(to, input.phaseStates, input.currentPhase)) {
      if (to.closure?.derogable === true) toVerify.push(`Après ce changement, l’étape « ${stranded.label} » ne pourra plus être validée : la clôture demandera une exception justifiée.`);
      else blocking.push(`Après ce changement, l’étape « ${stranded.label} » ne pourrait plus être validée et le projet ne pourrait plus être clôturé.`);
    }
  }
  for (const item of items) {
    if (item.phase && !to.phases.some((p) => p.key === item.phase)) dataLoss.push({ itemId: item.id, ref: item.ref, field: 'phase', value: item.phase, shown: from.phases.find((p) => p.key === item.phase)?.label ?? item.phase });
  }

  const fields: MigrationPlan['fields'] = fieldChanges(projectSheetFields(from), projectSheetFields(to), null, [{ values: input.projectFields, title: input.projectName }]);
  const projectMigrated = migrateFieldValues(projectSheetFields(from), projectSheetFields(to), input.projectFields, input.projectName, givenTo(''));
  for (const d of projectMigrated.dropped) dataLoss.push({ itemId: null, ref: 'Projet', field: d.field, value: d.value, shown: shown(projectSheetFields(from), d.field, d.value) });

  const stateMappings: MigrationPlan['stateMappings'] = [];
  const ruleViolations: MigrationPlan['ruleViolations'] = [];
  for (const t of from.objectTypes) {
    const target: ObjectTypeDef | undefined = findType(to, t.key);
    if (!target) continue;
    const ofType = items.filter((i) => i.typeKey === t.key);
    fields.push(...fieldChanges(t.fields, target.fields, t.key, ofType.map((i) => ({ values: i.fields, title: i.title, state: i.state }))));
    const newWf = findWorkflow(to, t.key);
    const oldWf = findWorkflow(from, t.key);
    if (newWf) {
      const missingStates = [...new Set(ofType.map((i) => i.state).filter((s): s is string => s !== null && !newWf.states.some((x) => x.key === s)))];
      for (const s of missingStates) {
        stateMappings.push({
          typeKey: t.key,
          fromState: s,
          fromLabel: findState(oldWf, s)?.label ?? s,
          itemCount: ofType.filter((i) => i.state === s).length,
          candidates: newWf.states.map((x) => ({ key: x.key, label: x.label })),
          suggested: suggestState(oldWf, newWf, s),
        });
      }
    }
    const before = [...t.fields, ...toolFields(from, t.key)];
    for (const item of ofType) {
      const migrated = migrateFieldValues(before, [...target.fields, ...toolFields(to, target.key)], item.fields, item.title, givenTo(item.id));
      for (const d of migrated.dropped) dataLoss.push({ itemId: item.id, ref: item.ref, field: d.field, value: d.value, shown: shown(before, d.field, d.value) });
      if (item.state !== null && !newWf) dataLoss.push({ itemId: item.id, ref: item.ref, field: 'state', value: item.state, shown: findState(oldWf, item.state)?.label ?? item.state });
      if (item.deletedAt) continue;
      const withSuggestions: StateMappings = { ...mappings };
      for (const m of stateMappings.filter((x) => x.typeKey === t.key)) {
        withSuggestions[t.key] = { [m.fromState]: m.suggested, ...(withSuggestions[t.key] ?? {}) };
      }
      const { state } = migrateState(from, to, item, withSuggestions);
      const errors = evaluateRules(target, { title: item.title, state, fields: migrated.values }).errors;
      if (errors.length) ruleViolations.push({ itemId: item.id, ref: item.ref, messages: errors.map((e) => e.message) });
    }
  }
  for (const t of to.objectTypes.filter((x) => !findType(from, x.key))) {
    fields.push(...t.fields.map((f) => ({ typeKey: t.key, fieldKey: f.key, label: f.label, change: 'added' as const, affectedItems: 0 })));
  }

  const givenBack = [...(input.given ?? [])].flatMap(([id, g]) => {
    const item = byId.get(id);
    const ref = item?.ref ?? 'Projet';
    const defs = item ? [...(findType(to, item.typeKey)?.fields ?? []), ...toolFields(to, item.typeKey)] : to.projectFields;
    return [
      ...Object.entries(g.fields).map(([key, value]) => ({ ref, label: defs.find((d) => d.key === key)?.label ?? key, shown: value === null ? 'vide' : shown(defs, key, value) })),
      ...(g.state && item ? [{ ref, label: 'Statut', shown: findState(findWorkflow(to, item.typeKey), g.state)?.label ?? g.state }] : []),
      ...(g.phase ? [{ ref, label: 'Étape', shown: to.phases.find((p) => p.key === g.phase)?.label ?? g.phase }] : []),
    ];
  });

  // D-1424 : un choix qui ne va plus avec celui dont il dépend n'est pas rendu ; le dire, avec la raison.
  const leftAside = [...(input.given ?? [])].flatMap(([id, g]) => {
    const item = byId.get(id);
    const defs = item ? (findType(to, item.typeKey)?.fields ?? []) : to.projectFields;
    const values = { ...(item ? item.fields : input.projectFields), ...g.fields };
    return Object.entries(g.aside ?? {}).map(([key, value]) => {
      const linked = defs.filter((d) => d.key === key || d.optionsFrom === key).map((d) => d.key);
      const why = dependentIssues(defs, { ...values, [key]: value }, linked)[0]?.message;
      return { ref: item?.ref ?? 'Projet', label: defs.find((d) => d.key === key)?.label ?? key, shown: shown(defs, key, value), ...(why && { why }) };
    });
  });

  return {
    projectId: input.projectId,
    methodKey: from.key,
    toKey: to.key,
    fromVersion: from.version,
    toVersion: to.version,
    itemCount: live.length,
    types,
    lostTraits,
    fields,
    stateMappings,
    ruleViolations,
    dataLoss,
    blocking,
    toVerify,
    leftBehind: input.leftBehind ?? [],
    ...(input.given && { givenBack }),
    ...(leftAside.length > 0 && { leftAside }),
  };
}
