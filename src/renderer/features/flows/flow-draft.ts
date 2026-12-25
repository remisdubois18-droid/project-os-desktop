/** Saisie d'un automatisme (D-603), sans React : choix permis par le type d'élément, valeurs de départ, contrôle avant enregistrement. */
import { FlowSpecSchema, type FlowAction, type FlowCondition, type FlowRecord, type FlowSpec, type FlowTrigger } from '../../../core/contracts/api/flows';
import type { FieldValue } from '../../../core/contracts/entities';
import type { FieldDef, MethodDefinition, ObjectTypeDef } from '../../../core/contracts/method';
import { creatableTypes, dateFields, decidedByPeople, flowProblem, flowSentence, hasDue, personFields, triggerFields, valueFields, watchableFields } from '../../../core/domain/flows';
import { findType, findWorkflow } from '../../../core/domain/method-model';

export interface Choice<K extends string> {
  kind: K;
  label: string;
}

export const TO_COMPLETE = 'Complétez chaque ligne : il manque un choix, un texte ou un nombre de jours (365 au plus).';

export const statesOf = (def: MethodDefinition, typeKey: string): readonly { key: string; label: string }[] => findWorkflow(def, typeKey)?.states ?? [];

export function triggerChoices(def: MethodDefinition, type: ObjectTypeDef): Choice<FlowTrigger['kind']>[] {
  const flow = statesOf(def, type.key).length > 0;
  return [
    { kind: 'created', label: 'il est créé' },
    ...(flow ? [{ kind: 'state' as const, label: 'son statut change' }] : []),
    ...(triggerFields(type).length > 0 ? [{ kind: 'field' as const, label: 'un de ses champs change' }] : []),
    ...(hasDue(type) ? [{ kind: 'due' as const, label: 'son échéance approche ou est passée' }] : []),
    { kind: 'children', label: 'tous ses sous-éléments sont terminés' },
  ];
}

export function conditionChoices(def: MethodDefinition, type: ObjectTypeDef): Choice<FlowCondition['kind']>[] {
  return [
    ...(statesOf(def, type.key).length > 0 ? [{ kind: 'state' as const, label: 'son statut' }] : []),
    ...(valueFields(type).length > 0 ? [{ kind: 'value' as const, label: 'la valeur d’un champ' }] : []),
    ...(personFields(type).length > 0 ? [{ kind: 'person' as const, label: 'une personne' }] : []),
    ...(watchableFields(type).length > 0 ? [{ kind: 'filled' as const, label: 'un champ rempli ou vide' }] : []),
  ];
}

export function actionChoices(def: MethodDefinition, type: ObjectTypeDef): Choice<FlowAction['kind']>[] {
  const free = !decidedByPeople(type);
  return [
    { kind: 'remind', label: 'me prévenir' },
    ...(free && statesOf(def, type.key).length > 0 ? [{ kind: 'state' as const, label: 'changer son statut' }] : []),
    ...(free && personFields(type).length > 0 ? [{ kind: 'person' as const, label: 'désigner une personne' }] : []),
    ...(free && dateFields(type).length > 0 ? [{ kind: 'date' as const, label: 'fixer une date' }] : []),
    ...(free && valueFields(type).length > 0 ? [{ kind: 'value' as const, label: 'remplir un champ' }] : []),
    { kind: 'comment', label: 'écrire un commentaire' },
    ...(creatableTypes(def).length > 0 ? [{ kind: 'create' as const, label: 'créer un élément' }] : []),
  ];
}

/** Valeur de départ d'un champ : une case non cochée vaut « non », le reste est à choisir. */
export const startValue = (f: FieldDef | undefined): FieldValue => (f?.type === 'boolean' ? false : null);

const only1 = (fields: readonly FieldDef[]): string => (fields.length === 1 ? fields[0]!.key : '');

export function newTrigger(kind: FlowTrigger['kind']): FlowTrigger {
  if (kind === 'state') return { kind, to: null };
  if (kind === 'field') return { kind, field: '' };
  return kind === 'due' ? { kind, days: -3 } : { kind };
}

export function newCondition(kind: FlowCondition['kind'], type: ObjectTypeDef): FlowCondition {
  if (kind === 'state') return { kind, is: true, state: '' };
  if (kind === 'person') return { kind, is: true, field: only1(personFields(type)), name: '' };
  return kind === 'value' ? { kind, is: true, field: '', value: null } : { kind, is: true, field: '' };
}

export function newAction(kind: FlowAction['kind'], def: MethodDefinition, type: ObjectTypeDef): FlowAction {
  switch (kind) {
    case 'state':
      return { kind, to: '' };
    case 'value':
      return { kind, field: '', value: null };
    case 'person':
      return { kind, field: only1(personFields(type)), name: '' };
    case 'date':
      return { kind, field: only1(dateFields(type)), days: 7 };
    case 'comment':
      return { kind, text: '' };
    case 'remind':
      return { kind, text: '{titre}' };
    case 'create':
      return { kind, typeKey: creatableTypes(def).some((t) => t.key === type.key) ? type.key : (creatableTypes(def)[0]?.key ?? ''), title: '', days: null, samePerson: true, child: false };
  }
}

export const newSpec = (typeKey: string): FlowSpec => ({ typeKey, when: { kind: 'created' }, only: [], then: [{ kind: 'remind', text: '{titre}' }] });

/** Autre type d'élément : ce qu'il ne permet pas est retiré, le reste est gardé. */
export function withType(spec: FlowSpec, typeKey: string, def: MethodDefinition): FlowSpec {
  const start = newSpec(typeKey);
  const fits = (part: Partial<FlowSpec>) => flowProblem({ ...start, ...part }, def) === null;
  const then = spec.then.filter((a) => fits({ then: [a] }));
  return { typeKey, when: fits({ when: spec.when }) ? spec.when : start.when, only: spec.only.filter((c) => fits({ only: [c] })), then: then.length > 0 ? then : start.then };
}

/** Automatisme prêt à enregistrer, ou ce qu'il reste à corriger. */
export function checkSpec(draft: FlowSpec, def: MethodDefinition): { ok: true; spec: FlowSpec } | { ok: false; message: string } {
  const parsed = FlowSpecSchema.safeParse(draft);
  if (!parsed.success || !findType(def, draft.typeKey)) return { ok: false, message: TO_COMPLETE };
  const problem = flowProblem(parsed.data, def);
  return problem ? { ok: false, message: problem } : { ok: true, spec: parsed.data };
}

/** Même contenu, quel que soit l'ordre des clés. */
export const shapeOf = (spec: FlowSpec): string => JSON.stringify(FlowSpecSchema.parse(spec));

/** Refus d'une version dépassée : `null` si le contenu n'a pas bougé (mis en pause, repris par un autre ordinateur), sinon ce qu'il faut savoir avant d'enregistrer encore. */
export function changedElsewhere(opened: FlowRecord, latest: FlowRecord | undefined, def: MethodDefinition): string | null {
  if (!latest) return 'Cet automatisme a été supprimé ailleurs. Enregistrez encore pour le recréer, ou annulez.';
  if (latest.name === opened.name && latest.spec && opened.spec && shapeOf(latest.spec) === shapeOf(opened.spec)) return null;
  const said = latest.spec && flowSentence(latest.spec, def);
  const now = said ? ` Il dit maintenant : « ${said.when}${said.only ? `, si ${said.only}` : ''}, ${said.then.join(', puis ')} ».` : '';
  return `Cet automatisme a changé ailleurs.${now} Enregistrez encore pour garder votre version, ou annulez pour garder l’autre.`;
}
