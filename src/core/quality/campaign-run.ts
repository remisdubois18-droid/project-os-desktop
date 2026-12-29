/**
 * Dérouler une campagne de tests (D-950, D-951) — noyau pur, sans base ni horloge : ordre des tests, test suivant, résultats que la méthode
 * permet d'écrire, et anomalie proposée depuis un échec. Aucun nom de type, de champ ni d'état n'est écrit ici : tout vient du bloc
 * `modules.quality` de la méthode (`config.ts`).
 */
import type { FieldValue, FieldValues, Item, TransitionOption } from '../contracts/entities';
import type { Condition, FieldDef, MethodDefinition } from '../contracts/method';
import { isRequiredNow, missingRequired, shownFields } from '../domain/field-rules';
import { displayValue, initialFieldValues, isEmpty, LONGTEXT_MAX, TEXT_MAX } from '../domain/fields';
import { applyFormulas } from '../domain/expressions';
import { decideTransition } from '../domain/item-decisions';
import { findType, findWorkflow, roleField } from '../domain/method-model';
import { matchingTransitions, transitionOptions } from '../domain/workflow';
import { boundedTitle, describeInto } from '../raid/treatments';
import { byRef, campaignMembership, countOutcomes, isOpen, outcomeOf, refField, type Outcome, type OutcomeCounts } from './campaigns';
import type { QualityConfig } from './config';

export interface RunTest {
  execution: Item;
  /** Cas de test, s'il est visible. */
  test: Item | null;
  outcome: Outcome;
}

/** Tests d'une campagne dans l'ordre des références, et leurs comptes. */
export function campaignRun(def: MethodDefinition, config: QualityConfig, items: readonly Item[], campaignId: string): { tests: RunTest[]; counts: OutcomeCounts } {
  const exec = config.executions;
  if (!exec) return { tests: [], counts: countOutcomes([]) };
  const byId = new Map(items.filter((i) => i.deletedAt === null).map((i) => [i.id, i]));
  const tests = campaignMembership(def, config, items)(campaignId).executions.map((execution) => ({
    execution,
    test: byId.get(refField(execution, exec.testField) ?? '') ?? null,
    outcome: outcomeOf(def, exec, execution),
  }));
  return { tests, counts: countOutcomes(tests.map((t) => t.outcome)) };
}

/** Premier test à exécuter après `afterId`, en revenant au début de la liste ; jamais `afterId` lui-même. `null` : il n'en reste pas d'autre. */
export function nextToRun(tests: readonly RunTest[], afterId: string | null = null): string | null {
  const at = tests.findIndex((t) => t.execution.id === afterId);
  return [...tests.slice(at + 1), ...tests.slice(0, Math.max(at, 0))].find((t) => t.outcome === 'todo')?.execution.id ?? null;
}

/** Résultats que la méthode permet d'écrire depuis l'état du test : le premier passage prévu vers « réussi », « en échec », et le retour à « à exécuter ». */
export function verdictOptions(def: MethodDefinition, config: QualityConfig, execution: Item): Partial<Record<'passed' | 'failed' | 'todo', TransitionOption>> {
  const exec = config.executions;
  const workflow = findWorkflow(def, execution.typeKey);
  if (!exec || !workflow) return {};
  const options = transitionOptions(workflow, execution, findType(def, execution.typeKey)?.fields ?? [], execution.typeKey);
  const first = (o: Outcome) => options.find((x) => outcomeOf(def, exec, { ...execution, state: x.to }) === o);
  const [passed, failed, todo] = [first('passed'), first('failed'), first('todo')];
  return { ...(passed ? { passed } : {}), ...(failed ? { failed } : {}), ...(todo ? { todo } : {}) };
}

const hasLinked = (c: Condition): boolean => c.op === 'linked' || ((c.op === 'all' || c.op === 'any') && c.conditions.some(hasLinked)) || (c.op === 'not' && hasLinked(c.condition));

/**
 * Raisons pour lesquelles ce résultat serait refusé avec ces valeurs, dites avant d'écrire. Un passage qui dépend d'éléments liés, ou réservé
 * à quelqu'un, est jugé par la partie locale seulement. Les calculs sont refaits avec la saisie, comme à l'écriture.
 */
export function verdictRefusals(def: MethodDefinition, execution: Item, to: string, values: FieldValues, comment: string, today: string): string[] {
  const workflow = findWorkflow(def, execution.typeKey);
  const type = findType(def, execution.typeKey);
  if (!workflow || !type || matchingTransitions(workflow, execution.state, to, type.key).some((t) => t.conditions?.some(hasLinked))) return [];
  const decision = decideTransition({ workflow, type, item: { ...execution, fields: applyFormulas(type.fields, values, execution.title) }, to, comment, today, me: '—' });
  return decision.allowed ? [] : decision.reasons;
}

/** Champs de l'exécution à remplir pendant le test : le résultat d'abord ; ni le cas de test, ni la campagne, ni un calcul, ni une pièce jointe. */
export function resultFields(def: MethodDefinition, config: QualityConfig, execution: Item, values: FieldValues): FieldDef[] {
  const type = findType(def, execution.typeKey);
  const said = roleField(type, 'description');
  const own = new Set([config.executions?.testField, config.executions?.campaignField]);
  return shownFields(type?.fields ?? [], values)
    .filter((f) => !f.formula && f.type !== 'file' && !own.has(f.key))
    .sort((a, b) => Number(b.key === said?.key) - Number(a.key === said?.key));
}

/** Champ « testeur » d'une exécution : son seul champ « personne » ; plusieurs, ou aucun : rien n'est proposé. */
export function testerField(def: MethodDefinition, execution: Item): FieldDef | null {
  const people = findType(def, execution.typeKey)?.fields.filter((f) => f.type === 'person' && !f.formula) ?? [];
  return people.length === 1 ? people[0]! : null;
}

/** Champs de l'anomalie à montrer pendant la saisie : ceux du départ, ceux que la personne a changés, et ceux que ses choix rendent obligatoires. */
export function anomalyFields(def: MethodDefinition, draft: AnomalyDraft, edits: FieldValues): FieldDef[] {
  const all = findType(def, draft.typeKey)?.fields ?? [];
  const values = { ...draft.fields, ...edits };
  const missing = new Set(missingRequired(all, values).map((i) => i.path?.slice('fields.'.length)));
  const first = new Set(draft.shown.map((f) => f.key));
  const more = shownFields(all, values).filter((f) => !first.has(f.key) && !f.formula && f.type !== 'file' && (f.key in edits || missing.has(f.key)));
  return [...draft.shown, ...more];
}

/** Ce que dit le cas de test (scénario, résultat attendu…), champ par champ, sans les champs vides ni les liens. */
export function testDetails(def: MethodDefinition, test: Item | null): { key: string; label: string; text: string }[] {
  if (!test) return [];
  return shownFields(findType(def, test.typeKey)?.fields ?? [], test.fields)
    .filter((f) => !['reference', 'references', 'file'].includes(f.type) && !isEmpty(test.fields[f.key]))
    .map((f) => ({ key: f.key, label: f.label, text: displayValue(f, test.fields[f.key]) }));
}

/** Anomalies ouvertes reliées à ce test : à son cas de test, ou à l'une de ses exécutions, dans toutes les campagnes. */
export function openAnomalies(def: MethodDefinition, config: QualityConfig, items: readonly Item[], execution: Item): Item[] {
  const part = config.anomalies;
  if (!part) return [];
  const testId = refField(execution, config.executions?.testField);
  const targets = new Set([execution.id]);
  if (testId) {
    targets.add(testId);
    for (const i of items) if (i.typeKey === execution.typeKey && refField(i, config.executions?.testField) === testId) targets.add(i.id);
  }
  return items.filter((i) => i.deletedAt === null && i.typeKey === part.typeKey && isOpen(def, i) && targets.has(refField(i, part.linkField) ?? '')).sort(byRef);
}

export interface AnomalyDraft {
  typeKey: string;
  title: string;
  fields: FieldValues;
  /** Champs montrés avec l'anomalie : gravité, personne qui corrige, description, puis ceux que la méthode exige et que l'échec ne dit pas. */
  shown: FieldDef[];
}

const clipped = (field: FieldDef | undefined, text: string): string => {
  const max = field?.type === 'text' ? TEXT_MAX : LONGTEXT_MAX;
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
};

/**
 * Anomalie proposée depuis un échec : titre du cas de test, liens vers l'exécution, le cas de test, la campagne et l'exigence quand le type
 * n'a qu'un champ pour chacun, et description faite de ce qui est écrit dans l'exécution (`execution.fields`) et le cas de test. Ni gravité,
 * ni personne ne sont devinées : la gravité garde la valeur par défaut de la méthode. `null` : la méthode ne suit pas d'anomalies.
 */
export function anomalyDraft(def: MethodDefinition, config: QualityConfig, execution: Item, items: readonly Item[]): AnomalyDraft | null {
  const part = config.anomalies;
  const type = part ? findType(def, part.typeKey) : undefined;
  if (!part || !type) return null;
  const byId = new Map(items.filter((i) => i.deletedAt === null).map((i) => [i.id, i]));
  const test = byId.get(refField(execution, config.executions?.testField) ?? '');
  const campaign = byId.get(refField(execution, config.executions?.campaignField) ?? '');
  const requirement = test && byId.get(refField(test, config.tests?.requirementField) ?? '');
  const links: Record<string, FieldValue> = {};
  for (const target of [execution, test, campaign, requirement]) {
    if (!target) continue;
    const to = type.fields.filter((f) => f.type === 'reference' && !f.formula && f.refType === target.typeKey);
    const field = to.find((f) => f.key === part.linkField) ?? (to.length === 1 ? to[0] : undefined);
    if (field) links[field.key] = target.id;
  }
  const result = roleField(findType(def, execution.typeKey), 'description');
  const obtained = result ? displayValue(result, execution.fields[result.key]).trim() : '';
  const named = (label: string, i: Item | undefined) => (i ? [`${label} : ${i.ref} « ${i.title} ».`] : []);
  const said = describeInto(type, [
    ...(obtained ? [`${result!.label} : ${obtained}`] : []),
    ...testDetails(def, test ?? null).map((d) => `${d.label} : ${d.text}`),
    ...named('Cas de test', test),
    ...named('Campagne', campaign),
    `Exécution : ${execution.ref}.`,
  ]);
  const description = roleField(type, 'description');
  const fields = initialFieldValues(type.fields, { ...links, ...Object.fromEntries(Object.entries(said).map(([k, v]) => [k, clipped(description, v)])) }).values;
  const missing = new Set(missingRequired(type.fields, fields).map((i) => i.path?.slice('fields.'.length)));
  const keys = [part.severityField, roleField(type, 'assignee')?.key, description?.key, ...type.fields.filter((f) => missing.has(f.key) && isRequiredNow(f, type.fields, fields)).map((f) => f.key)];
  const shown = [...new Set(keys)].flatMap((k) => type.fields.filter((f) => f.key === k && !f.formula && f.type !== 'file'));
  return { typeKey: part.typeKey, title: boundedTitle(test ? `Échec de ${test.ref} : ${test.title}` : `Échec de ${execution.ref} : ${execution.title}`), fields, shown };
}
