/**
 * Statut d'un cas de test après un résultat noté dans une campagne (D-1232) — noyau pur, sans base ni horloge.
 *
 * Certaines méthodes font aussi porter le résultat au cas de test lui-même (il a un statut « en échec » : Cycle en V), et leurs fins d'étape le
 * lisent. Noter deux fois le même résultat n'aurait pas de sens : le cas de test prend celui de sa dernière campagne, par ses passages
 * ordinaires. Ailleurs, le résultat ne vit que dans les exécutions et le cas de test ne bouge pas (D-950).
 */
import type { FieldValues, Item } from '../contracts/entities';
import type { MethodDefinition, WorkflowDef } from '../contracts/method';
import { isEmpty } from '../domain/empty';
import { decideTransition } from '../domain/item-decisions';
import { findState, findType, findWorkflow, roleField } from '../domain/method-model';
import { isDirectTransition, matchingTransitions, transitionOptions } from '../domain/workflow';
import { outcomeOf, refField } from './campaigns';
import type { QualityConfig } from './config';
import { runsOfTest } from './traceability';

export interface CaseMove {
  test: Item;
  /** Résultat obtenu, repris de l'exécution quand le cas de test a le même champ. */
  fields: FieldValues;
  /** Statuts à prendre, dans l'ordre ; deux quand la méthode demande de repasser par « à exécuter ». */
  path: string[];
}
export type CaseFollow = { move: CaseMove } | { kept: Item; why: string };

/** Passages à faire depuis `item` jusqu'à un statut accepté, un ou deux ; jamais un passage réservé ou qui demande un mot ; un passage qui dépend d'éléments liés est tenu pour fermé. */
function pathTo(def: MethodDefinition, workflow: WorkflowDef, item: Item, today: string, accepts: (state: string) => boolean, through: (state: string) => boolean): { path: string[] } | { why: string } {
  const type = findType(def, item.typeKey)!;
  let why = '';
  const open = (from: Item): string[] =>
    transitionOptions(workflow, from, type.fields, type.key).flatMap((o) => {
      const reserved = matchingTransitions(workflow, from.state, o.to, type.key).some((t) => t.roles?.length || t.otherPerson);
      const decided = decideTransition({ workflow, type, item: from, to: o.to, today, me: '—' });
      if (isDirectTransition(o) && !reserved && decided.allowed) return [o.to];
      if (accepts(o.to)) why ||= (!decided.allowed && decided.reasons[0]) || o.reasons[0] || '';
      return [];
    });
  const first = open(item);
  const direct = first.find(accepts);
  if (direct) return { path: [direct] };
  for (const step of first.filter(through)) {
    const next = open({ ...item, state: step }).find(accepts);
    if (next) return { path: [step, next] };
  }
  return { why };
}

/**
 * Ce que devient le cas de test de `execution`, dont le résultat vient d'être noté. `items` : ceux d'avant ; `execution` : après l'écriture.
 * `null` : rien à faire (résultat gardé dans les exécutions seulement, cas abandonné, même résultat).
 */
export function caseFollow(def: MethodDefinition, config: QualityConfig, items: readonly Item[], execution: Item, test: Item, today: string): CaseFollow | null {
  const { tests, executions: exec } = config;
  const workflow = tests && findWorkflow(def, tests.typeKey);
  if (!tests || !exec || !workflow || tests.failedStates.length === 0 || test.deletedAt !== null || test.typeKey !== tests.typeKey || refField(execution, exec.testField) !== test.id) return null;
  const noted = outcomeOf(def, exec, execution);
  const was = outcomeOf(def, tests, test);
  if ((noted !== 'passed' && noted !== 'failed') || was === 'cancelled') return null;
  const said = roleField(findType(def, exec.typeKey), 'description');
  const same = said && findType(def, test.typeKey)?.fields.find((f) => f.key === said.key && f.type === said.type && !f.formula);
  const text = same ? execution.fields[same.key] : undefined;
  const fields: FieldValues = same && !isEmpty(text) && text !== test.fields[same.key] ? { [same.key]: text! } : {};
  if (runsOfTest(def, config, [...items.filter((i) => i.id !== execution.id), execution])(test.id)[0]?.execution.id !== execution.id) return was === noted ? null : { kept: test, why: 'il suit une campagne plus récente.' };
  if (was === noted) return Object.keys(fields).length > 0 ? { move: { test, fields, path: [] } } : null;
  const at = (state: string) => outcomeOf(def, tests, { ...test, state });
  const found = pathTo(def, workflow, { ...test, fields: { ...test.fields, ...fields } }, today, (s) => at(s) === noted, (s) => at(s) === 'todo');
  return 'path' in found ? { move: { test, fields, path: found.path } } : { kept: test, why: found.why };
}

/** Chemin du retour, quand « Annuler » ne peut pas défaire deux passages d'un coup ; `null` : la méthode n'en prévoit pas. */
export function caseWayBack(def: MethodDefinition, config: QualityConfig, test: Item, before: string, today: string): string[] | null {
  const workflow = findWorkflow(def, test.typeKey);
  if (!workflow || !config.tests) return null;
  const found = pathTo(def, workflow, test, today, (s) => s === before, (s) => outcomeOf(def, config.tests!, { ...test, state: s }) === 'todo');
  return 'path' in found ? found.path : null;
}

const stateOf = (def: MethodDefinition, i: Item): string => findState(findWorkflow(def, i.typeKey), i.state)?.label ?? '';
/** Ce que la fenêtre dit du cas de test : ce qu'il est devenu, ou pourquoi il n'a pas bougé. */
export const caseMovedWords = (def: MethodDefinition, after: Item, back = false): string => `Le cas de test ${after.ref} ${back ? 'revient' : 'passe'} à « ${stateOf(def, after)} ».`;
export const caseKeptWords = (def: MethodDefinition, kept: { kept: Item; why: string }): string =>
  `Le cas de test ${kept.kept.ref} garde le statut « ${stateOf(def, kept.kept)} »${kept.why ? ` : ${kept.why.replace(/[.\s]*$/, '.')}` : ', à changer dans sa fiche.'}`;
