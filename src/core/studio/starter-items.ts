/**
 * Éléments de départ d'une méthode (bloc `modules.starter`, décision Q-STU-4, tranche de contrat `stu-C1`) : lecture et
 * contrôle, en logique pure. Les mêmes règles que la création d'un élément (`items.create`) sont appliquées par les mêmes
 * fonctions du domaine — valeurs normalisées, champs obligatoires, champs calculés, contrôles bloquants — pour qu'un
 * élément proposé puisse réellement être créé ; s'y ajoutent les interdits propres à un contenu fourni dans une méthode
 * (aucune personne, aucune date absolue, aucune référence, aucun champ calculé saisi).
 *
 * Sémantique des blocs de modules (écart EC-15) : à brancher sur l'avertissement à l'import et le refus à la publication
 * (`core/methods.ts`, `moduleBlockIssues`) par la tranche `stu-T7`, dans la file `core/**` ; d'ici là, le Studio et les
 * essais appellent `starterBlockIssues` directement.
 */
import type { Issue } from '../contracts/errors';
import {
  STARTER_MODULE_ID,
  StarterBlockSchema,
  type MethodDefinition,
  type ObjectTypeDef,
  type StarterItemDef,
} from '../contracts/method';
import { applyFormulas } from '../domain/expressions';
import { initialFieldValues, missingRequired } from '../domain/fields';
import { evaluateRules } from '../domain/rules';

const PATH = `modules.${STARTER_MODULE_ID}`;


/** Éléments de départ lisibles d'une définition ; un bloc absent ou mal formé donne une liste vide (jamais d'exception). */
export function starterItems(def: MethodDefinition): StarterItemDef[] {
  const parsed = StarterBlockSchema.safeParse(def.modules?.[STARTER_MODULE_ID]);
  return parsed.success ? parsed.data.items : [];
}

/** Interdits d'un champ dans un élément de départ ; `null` si une valeur d'exemple est permise. */
function forbiddenField(type: ObjectTypeDef, key: string): string | null {
  const field = type.fields.find((f) => f.key === key);
  if (!field) return `Le type « ${type.label} » n’a pas de champ « ${key} ».`;
  if (field.formula) return `« ${field.label} » est calculé : il ne se saisit pas.`;
  if (field.type === 'person' || type.roles?.assignee === key) {
    return `« ${field.label} » désigne une personne : un élément de départ n’en nomme aucune (la personne est choisie dans le projet).`;
  }
  if (field.type === 'date') return `« ${field.label} » est une date : un élément de départ ne fixe pas de date (elle dépend de chaque projet).`;
  if (field.type === 'reference') return `« ${field.label} » désigne un autre élément : impossible dans un élément de départ.`;
  return null;
}

function itemIssues(def: MethodDefinition, item: StarterItemDef, path: string): Issue[] {
  const issues: Issue[] = [];
  const type = def.objectTypes.find((t) => t.key === item.typeKey);
  if (!type) return [{ path: `${path}.typeKey`, message: `L’élément de départ « ${item.title} » cite un type inconnu : ${item.typeKey}.` }];
  if (item.phase !== undefined && !def.phases.some((p) => p.key === item.phase)) {
    issues.push({ path: `${path}.phase`, message: `L’élément de départ « ${item.title} » cite une phase inconnue : ${item.phase}.` });
  }
  if (item.meetingType !== undefined) {
    if (!type.traits.includes('meeting')) {
      issues.push({ path: `${path}.meetingType`, message: `« ${item.title} » n’est pas une réunion : le type de réunion ne s’applique pas.` });
    } else {
      const block = def.modules?.meetings as { meetingTypes?: { key?: unknown }[] } | undefined;
      const keys = Array.isArray(block?.meetingTypes) ? block.meetingTypes.map((m) => m?.key) : ['generique'];
      if (!keys.includes(item.meetingType)) issues.push({ path: `${path}.meetingType`, message: `« ${item.title} » cite un type de réunion inconnu : ${item.meetingType}.` });
    }
  }
  const raw = item.fields ?? {};
  let refused = false;
  for (const key of Object.keys(raw)) {
    const reason = forbiddenField(type, key);
    if (reason) {
      issues.push({ path: `${path}.fields.${key}`, message: reason });
      refused = true;
    }
  }
  if (refused) return issues;
  // Mêmes étapes que la création d'un élément : valeurs par défaut et normalisation, calculs, obligatoires, contrôles.
  const initial = initialFieldValues(type.fields, raw);
  for (const i of initial.issues) issues.push({ path: `${path}.${i.path ?? 'fields'}`, message: `« ${item.title} » : ${i.message}` });
  const values = applyFormulas(type.fields, initial.values, item.title);
  // Une date obligatoire n'est pas une erreur : elle est demandée à la création du projet (stu-T7), jamais fixée ici.
  const required = type.fields.filter((f) => f.type !== 'date');
  for (const i of missingRequired(required, values)) {
    issues.push({ path: `${path}.${i.path ?? 'fields'}`, message: `« ${item.title} » : ${i.message} Donnez une valeur d’exemple, ou retirez l’élément.` });
  }
  const workflow = type.workflow ? def.workflows.find((w) => w.key === type.workflow) : undefined;
  const state = workflow?.initial ?? null;
  const category = workflow?.states.find((s) => s.key === state)?.category ?? null;
  for (const e of evaluateRules(type, { title: item.title, state, fields: values, category }).errors) {
    issues.push({ path: `${path}.fields`, message: `« ${item.title} » ne pourrait pas être créé : contrôle bloquant « ${e.message} ».` });
  }
  return issues;
}

/**
 * Problèmes du bloc `modules.starter` d'une définition (structure, puis cohérence avec la méthode). Liste vide si le bloc
 * est absent ou correct. Chemins au format de la validation (`modules.starter.items[0].fields.priorite`).
 */
export function starterBlockIssues(def: MethodDefinition): Issue[] {
  const block = def.modules?.[STARTER_MODULE_ID];
  if (block === undefined) return [];
  const parsed = StarterBlockSchema.safeParse(block);
  if (!parsed.success) {
    return parsed.error.issues.map((i) => ({ path: [PATH, ...i.path.map((p) => (typeof p === 'number' ? `[${p}]` : String(p)))].join('.').replace(/\.\[/g, '['), message: i.message }));
  }
  return parsed.data.items.flatMap((item, i) => itemIssues(def, item, `${PATH}.items[${i}]`));
}
