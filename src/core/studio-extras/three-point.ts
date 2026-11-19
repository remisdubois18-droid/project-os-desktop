/**
 * Aide du Studio « Estimation à trois points » (chantier BAO-26, étape 1 ; UC-18, UC-11). Fonction pure : elle rend un
 * brouillon complet modifié, sans rien enregistrer ; le Studio l'applique comme une modification ordinaire.
 *
 * Ajoute à un type du brouillon :
 * - trois champs nombre saisis : optimiste (O), probable (P), pessimiste (Pe) ;
 * - un champ calculé « Charge estimée » = arrondi de (O + 4 × P + Pe) ÷ 6 ;
 * - un champ calculé « Écart type » = arrondi de (Pe − O) ÷ 6, à un chiffre après la virgule ;
 * - deux contrôles bloquants « optimiste ≤ probable » et « probable ≤ pessimiste », qui ne s'appliquent que si les trois champs
 *   sont remplis. Chacun est « à plat » (`any` de lignes simples) : le constructeur simple du Studio sait le lire et le modifier.
 *
 * Tout passe par la configuration de méthode (CH-12) : le calcul est une `formula` du moteur existant (`expressions.ts`), le
 * contrôle une `rule` du type (`conditions.ts`). Aucun calcul de la moyenne n'est écrit ici. Le bloc de charge
 * (`modules.finance.workload`) ne change que si la personne coche la case (`useAsLoad`).
 */
import type { WorkloadConfig, WorkloadTypeConfig } from '../contracts/api/finance';
import type { Condition, Expression, FieldDef, MethodDefinition, ObjectTypeDef, RuleDef } from '../contracts/method';
import { validateMethodDefinition } from '../domain/method-validation';
import { uniqueFieldKey, uniqueKey } from '../studio/editing';

export const THREE_POINT_LABELS = {
  optimistic: 'Optimiste',
  likely: 'Probable',
  pessimistic: 'Pessimiste',
  estimate: 'Charge estimée',
  deviation: 'Écart type',
  section: 'Estimation à trois points',
} as const;

/** Phrases des deux contrôles, montrées telles quelles quand l'ordre est faux (les deux si les deux ordres sont faux). */
export const THREE_POINT_RULE_MESSAGES = {
  optimisticLikely: 'Estimation à trois points : la valeur optimiste doit être inférieure ou égale à la probable.',
  likelyPessimistic: 'Estimation à trois points : la valeur probable doit être inférieure ou égale à la pessimiste.',
} as const;

/** Mise en garde à montrer avant la case « prendre comme champ de charge ». */
export const THREE_POINT_LOAD_NOTE =
  'Un champ de charge calculé ne se saisit plus à la main : la charge de ce type sera alors toujours la charge estimée, calculée à partir des trois valeurs.';

export interface ThreePointKeys {
  optimistic: string;
  likely: string;
  pessimistic: string;
  estimate: string;
  deviation: string;
  /** Contrôle « optimiste ≤ probable ». */
  rule: string;
  /** Contrôle « probable ≤ pessimiste ». */
  ruleLikelyPessimistic: string;
}

export interface ThreePointResult {
  /** Brouillon complet modifié ; `null` si l'ajout est refusé (`issues` dit pourquoi). */
  definition: MethodDefinition | null;
  issues: string[];
  keys: ThreePointKeys | null;
}

/** Bloc de charge du brouillon pour ce type, s'il existe (lecture tolérante d'un brouillon en cours d'édition). */
export function workloadBlockFor(draft: MethodDefinition, typeKey: string): { workload: WorkloadConfig; entry: WorkloadTypeConfig } | null {
  const finance = (draft.modules as Record<string, unknown> | undefined)?.finance as { workload?: WorkloadConfig } | undefined;
  const workload = finance?.workload;
  if (!workload || !Array.isArray(workload.types)) return null;
  const entry = workload.types.find((t) => t && t.typeKey === typeKey);
  return entry ? { workload, entry } : null;
}

/** Le type porte-t-il déjà une estimation à trois points (une règle `estimation_trois_points*`) ? Un second ajout doublerait les champs et les contrôles. */
export function hasThreePointEstimate(type: Pick<ObjectTypeDef, 'rules'>): boolean {
  return (type.rules ?? []).some((r) => r.key.startsWith('estimation_trois_points'));
}

const f = (key: string): Expression => ({ field: key });

/** Formule de la charge estimée : arrondi de (O + 4 × P + Pe) ÷ 6. */
export function estimateFormula(k: Pick<ThreePointKeys, 'optimistic' | 'likely' | 'pessimistic'>): Expression {
  return {
    op: 'round',
    arg: { op: 'div', args: [{ op: 'add', args: [f(k.optimistic), { op: 'mul', args: [{ value: 4 }, f(k.likely)] }, f(k.pessimistic)] }, { value: 6 }] },
  };
}

/** Formule de l'écart type : arrondi à un chiffre après la virgule de (Pe − O) ÷ 6. */
export function deviationFormula(k: Pick<ThreePointKeys, 'optimistic' | 'pessimistic'>): Expression {
  return { op: 'round', digits: 1, arg: { op: 'div', args: [{ op: 'sub', args: [f(k.pessimistic), f(k.optimistic)] }, { value: 6 }] } };
}

/**
 * Condition d'un contrôle « lower ≤ upper » : vraie si l'un des trois champs est vide (le contrôle ne s'applique pas), sinon
 * `lower ≤ upper`. Une comparaison entre deux champs est fausse si l'un est vide (`method.ts`) : d'où les trois lignes « n'est pas
 * renseigné ». Forme à plat (`any` de lignes simples), lue par `toBuilder` du Studio.
 */
export function orderCondition(k: Pick<ThreePointKeys, 'optimistic' | 'likely' | 'pessimistic'>, lower: string, upper: string): Condition {
  return {
    op: 'any',
    conditions: [
      { op: 'not', condition: { op: 'filled', field: k.optimistic } },
      { op: 'not', condition: { op: 'filled', field: k.likely } },
      { op: 'not', condition: { op: 'filled', field: k.pessimistic } },
      { op: 'lte', field: lower, otherField: upper },
    ],
  };
}

/**
 * Ajoute l'estimation à trois points au type `typeKey` du brouillon. `useAsLoad` : prendre « Charge estimée » comme champ de
 * charge du bloc de charge de ce type (sans effet si le brouillon n'a pas de bloc de charge pour ce type).
 */
export function addThreePointEstimate(draft: MethodDefinition, typeKey: string, useAsLoad = false): ThreePointResult {
  const type = draft.objectTypes.find((t) => t.key === typeKey);
  if (!type) return { definition: null, issues: [`Le type « ${typeKey} » n’existe pas dans le brouillon : choisissez un type existant.`], keys: null };

  const block = workloadBlockFor(draft, typeKey);
  const unit = block?.workload.unit?.trim();
  const inUnit = unit ? ` (en ${unit})` : '';
  const fields: FieldDef[] = [...type.fields];
  const add = (label: string, extra: Omit<FieldDef, 'key' | 'label' | 'type'>): string => {
    const key = uniqueFieldKey(label, fields);
    fields.push({ key, label, type: 'number', ...extra });
    return key;
  };
  const optimistic = add(THREE_POINT_LABELS.optimistic, { min: 0, description: `Charge dans le meilleur des cas${inUnit}.` });
  const likely = add(THREE_POINT_LABELS.likely, { min: 0, description: `Charge la plus probable${inUnit}.` });
  const pessimistic = add(THREE_POINT_LABELS.pessimistic, { min: 0, description: `Charge dans le pire des cas${inUnit}.` });
  const estimate = add(THREE_POINT_LABELS.estimate, {
    description: `Calculée : (optimiste + 4 × probable + pessimiste) ÷ 6, arrondie${inUnit}.`,
    formula: estimateFormula({ optimistic, likely, pessimistic }),
  });
  const deviation = add(THREE_POINT_LABELS.deviation, {
    description: `Calculé : (pessimiste − optimiste) ÷ 6, à un chiffre après la virgule${inUnit}.`,
    formula: deviationFormula({ optimistic, pessimistic }),
  });
  const existingRuleKeys = (type.rules ?? []).map((r) => r.key);
  const ruleKey = uniqueKey('estimation_trois_points', existingRuleKeys);
  const ruleKey2 = uniqueKey('estimation_trois_points_suite', [...existingRuleKeys, ruleKey]);
  const three = { optimistic, likely, pessimistic };
  const rule: RuleDef = { key: ruleKey, condition: orderCondition(three, optimistic, likely), severity: 'error', message: THREE_POINT_RULE_MESSAGES.optimisticLikely };
  const rule2: RuleDef = { key: ruleKey2, condition: orderCondition(three, likely, pessimistic), severity: 'error', message: THREE_POINT_RULE_MESSAGES.likelyPessimistic };

  const nextType: ObjectTypeDef = { ...type, fields, rules: [...(type.rules ?? []), rule, rule2] };
  if (type.form) {
    const sectionKey = uniqueKey('estimation', type.form.sections.map((s) => s.key));
    nextType.form = { sections: [...type.form.sections, { key: sectionKey, label: THREE_POINT_LABELS.section, fields: [optimistic, likely, pessimistic, estimate, deviation] }] };
  }

  let modules = draft.modules;
  if (useAsLoad && block) {
    const finance = (draft.modules as Record<string, unknown>).finance as Record<string, unknown>;
    const workload: WorkloadConfig = { ...block.workload, types: block.workload.types.map((t) => (t === block.entry ? { ...t, loadField: estimate } : t)) };
    modules = { ...draft.modules, finance: { ...finance, workload } };
  }

  const next: MethodDefinition = { ...draft, objectTypes: draft.objectTypes.map((t) => (t.key === typeKey ? nextType : t)), ...(modules ? { modules } : {}) };
  const before = new Set(validateMethodDefinition(draft).issues.map((i) => `${i.path}|${i.message}`));
  const fresh = validateMethodDefinition(next).issues.filter((i) => !before.has(`${i.path}|${i.message}`));
  const keys: ThreePointKeys = { optimistic, likely, pessimistic, estimate, deviation, rule: ruleKey, ruleLikelyPessimistic: ruleKey2 };
  return fresh.length ? { definition: null, issues: fresh.map((i) => i.message), keys: null } : { definition: next, issues: [], keys };
}
