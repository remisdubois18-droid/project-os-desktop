/**
 * Départ d'une vue réglé par la méthode (D-597, UC-08, UC-16) : ce qu'elle montre (`showWhen`), son tri, son regroupement et les éléments
 * terminés cachés. Fonctions pures, partagées par l'écran, le tableau de bord et le Studio. Rien n'est écrit dans un projet : la personne
 * peut toujours tout montrer, trier et regrouper autrement, et son choix passe devant.
 */
import type { FieldValue, Item } from '../contracts/entities';
import type { Condition, FieldDef, MethodDefinition, ViewDef, ViewPeriod, WorkflowStateDef } from '../contracts/method';
import { axisChoices, knownAxis } from './board-axes';
import { DEFAULT_DISPLAY, type BoardDisplay } from './board-display';
import { conditionFields, evaluateCondition } from './conditions';
import { addDays, isIsoDate } from './dates';
import { normalizeFieldValue } from './fields';
import { dependentIssues } from './field-rules';
import { availableColumns, groupChoices, type GroupChoice } from './list-display';
import { findState, findType, findWorkflow } from './method-model';
import { DEFAULT_VIEW_TABLE_OPTIONS, type ViewTableOptions } from './view-table';
import { describeCondition } from '../studio/condition-builder';

/** Champs des types de la vue, une fois par clé. */
export function viewFields(def: MethodDefinition, view: Pick<ViewDef, 'typeKeys'>): FieldDef[] {
  const out = new Map<string, FieldDef>();
  for (const k of view.typeKeys) for (const f of findType(def, k)?.fields ?? []) if (!out.has(f.key)) out.set(f.key, f);
  return [...out.values()];
}

/** Dates des types de la vue, sur lesquelles une période peut porter. */
export const periodFields = (def: MethodDefinition, view: Pick<ViewDef, 'typeKeys'>): FieldDef[] => viewFields(def, view).filter((f) => f.type === 'date');

/** Statuts des types de la vue, une fois par clé. */
export function viewStates(def: MethodDefinition, view: Pick<ViewDef, 'typeKeys'>): WorkflowStateDef[] {
  const out = new Map<string, WorkflowStateDef>();
  for (const k of view.typeKeys) for (const s of findWorkflow(def, k)?.states ?? []) if (!out.has(s.key)) out.set(s.key, s);
  return [...out.values()];
}

/** Ce que la méthode choisit de montrer dans une vue : une condition, une période, ou les deux. */
export interface ViewScope {
  showWhen?: Condition | undefined;
  showPeriod?: ViewPeriod | undefined;
}

/** Une date (« AAAA-MM-JJ ») est-elle dans la période, vue ce jour-là ? Sans date : non. */
export function inPeriod(period: ViewPeriod, value: unknown, today: string): boolean {
  if (!isIsoDate(value)) return false;
  switch (period.when) {
    case 'past':
      return value < today;
    case 'today':
      return value === today;
    case 'next':
      return value >= today && value <= addDays(today, period.days);
    case 'until':
      return value <= addDays(today, period.days);
    case 'last':
      return value <= today && value >= addDays(today, -period.days);
  }
}

const inDays = (n: number): string => (n === 1 ? 'd’ici demain' : `dans les ${n} prochains jours`);

/** La période en mots, avec le nom du champ : « Échéance dans les 30 prochains jours ». */
export function periodWords(period: ViewPeriod, label: string): string {
  switch (period.when) {
    case 'past':
      return `${label} avant aujourd’hui`;
    case 'today':
      return `${label} aujourd’hui`;
    case 'next':
      return `${label} ${inDays(period.days)}`;
    case 'until':
      return `${label} déjà passée ou ${inDays(period.days)}`;
    case 'last':
      return `${label} ${period.days === 1 ? 'hier ou aujourd’hui' : `dans les ${period.days} derniers jours`}`;
  }
}

/** Tout ce que la vue demande, en mots ; vide : elle montre tout. */
export function scopeWords(def: MethodDefinition, view: ViewScope & Pick<ViewDef, 'typeKeys'>): string {
  const fields = viewFields(def, view);
  const stateLabels = Object.fromEntries(viewStates(def, view).map((s) => [s.key, s.label]));
  const { showWhen, showPeriod } = view;
  return [
    ...(showWhen ? [describeCondition(showWhen, { fields, stateLabels })] : []),
    ...(showPeriod ? [periodWords(showPeriod, fields.find((f) => f.key === showPeriod.field)?.label ?? showPeriod.field)] : []),
  ].join(', et ');
}

/** L'élément est-il de ceux que la vue montre, ce jour-là ? Une vue sans condition ni période montre tout. */
export function viewShows(def: MethodDefinition, view: ViewScope, item: Pick<Item, 'typeKey' | 'title' | 'state' | 'fields'>, today: string): boolean {
  if (view.showPeriod && !inPeriod(view.showPeriod, item.fields[view.showPeriod.field], today)) return false;
  if (!view.showWhen) return true;
  const category = findState(findWorkflow(def, item.typeKey), item.state)?.category ?? null;
  return evaluateCondition(view.showWhen, { title: item.title, state: item.state, fields: item.fields, category }).ok;
}

/** La condition lit-elle le statut ? */
const readsState = (c: Condition): boolean => conditionFields(c).includes('state');

/** Ce que la vue applique ici ; une copie partielle ne porte pas les statuts : une condition sur le statut y cacherait tout. */
export const scopeFor = (view: ViewScope, partialCopy: boolean): ViewScope => ({ showWhen: view.showWhen && !(partialCopy && readsState(view.showWhen)) ? view.showWhen : undefined, showPeriod: view.showPeriod });

/** Regroupements que la méthode peut choisir : ceux de l'écran, sans l'étiquette, qui appartient au projet. Vide : ce genre de vue ne se regroupe pas. */
export function startGroups(def: MethodDefinition, view: ViewDef): GroupChoice[] {
  if (view.kind === 'list') return groupChoices(def, view, false).filter((g) => g.key !== 'none');
  if (view.kind === 'kanban') return axisChoices({ def, typeKeys: view.typeKeys, labels: [] });
  return [];
}

/** Colonnes sur lesquelles une liste peut être triée au départ ; une colonne de la vue dont le champ n'existe plus ne compte pas. */
export function startSorts(def: MethodDefinition, view: ViewDef): string[] {
  if (view.kind !== 'list') return [];
  const { columns: _c, ...bare } = view;
  const known = new Set(['ref', 'title', 'state', 'phase', ...viewFields(def, view).map((f) => f.key), ...availableColumns(def, bare)]);
  return availableColumns(def, view).filter((c) => known.has(c));
}

/** Recherche, tri et éléments cachés à la première ouverture de la liste ; un tri qui n'existe plus est ignoré. */
export function startOptions(def: MethodDefinition, view: ViewDef): ViewTableOptions {
  const { sort, hideClosed } = view;
  return {
    ...DEFAULT_VIEW_TABLE_OPTIONS,
    hideClosed: hideClosed === true,
    sort: sort && startSorts(def, view).includes(sort.key) ? { key: sort.key, dir: sort.dir === 'desc' ? -1 : 1 } : { ...DEFAULT_VIEW_TABLE_OPTIONS.sort },
  };
}

/** Regroupement d'une liste à la première ouverture ; « Aucun » si la méthode n'en choisit pas. */
export const startGroup = (def: MethodDefinition, view: ViewDef): string => startGroups(def, view).find((g) => g.key === view.groupBy)?.key ?? 'none';

/** Affichage d'un tableau Kanban à la première ouverture : les lignes choisies par la méthode. */
export function startDisplay(def: MethodDefinition, view: ViewDef): BoardDisplay {
  const lanes = view.kind === 'kanban' ? knownAxis(view.groupBy, axisChoices({ def, typeKeys: view.typeKeys, labels: [] })) : null;
  return lanes === null ? DEFAULT_DISPLAY : { ...DEFAULT_DISPLAY, lanes };
}

/** Égalités que la condition exige toutes ; ce qui est sous « ou » ou « non » n'impose rien. */
function wanted(c: Condition): { field: string; value: string | number | boolean }[] {
  if (c.op === 'all') return c.conditions.flatMap(wanted);
  if (c.op === 'eq' && 'value' in c && c.value !== null) return [{ field: c.field, value: c.value }];
  if (c.op === 'in' && c.values.length === 1 && c.values[0] !== null) return [{ field: c.field, value: c.values[0]! }];
  return [];
}

/** Le champ accepte-t-il cette valeur ? Un choix retiré de la liste, ou d'un autre genre, serait refusé à la création. */
function accepts(f: FieldDef, value: string | number | boolean): boolean {
  // Un élément cité par une condition appartient à un autre projet, ou n'existe plus.
  if (f.formula || f.type === 'reference' || f.options?.some((o) => o.key === value && o.retired)) return false;
  return normalizeFieldValue(f, f.type === 'multienum' ? [value] : value).issue === undefined;
}

/** Valeurs qu'un élément créé depuis la vue reçoit pour y rester (« Criticité = Forte ») ; le statut se gagne, il n'est jamais posé. */
export function startFields(def: MethodDefinition, view: ViewDef, typeKey: string, today: string): Record<string, FieldValue> {
  const { showWhen, showPeriod } = view;
  if ((!showWhen && !showPeriod) || !view.typeKeys.includes(typeKey)) return {};
  const fields = findType(def, typeKey)?.fields ?? [];
  const out: Record<string, FieldValue> = {};
  // Seule la période « Aujourd'hui » dit une date ; dans une période plus longue, la personne choisit la sienne.
  const dated = showPeriod?.when === 'today' ? [{ field: showPeriod.field, value: today }] : [];
  for (const { field, value } of [...(showWhen ? wanted(showWhen) : []), ...dated]) {
    const f = fields.find((x) => x.key === field);
    if (!f || !accepts(f, value)) continue;
    out[field] = f.type === 'multienum' ? [...(Array.isArray(out[field]) ? out[field] : []), String(value)] : value;
  }
  // Un choix qui dépend d'un autre champ (D-595) serait refusé sans lui : la personne le fait elle-même.
  for (let again = true; again; ) {
    const lost = dependentIssues(fields, out, Object.keys(out)).map((i) => (i.path ?? '').replace('fields.', ''));
    for (const k of lost) delete out[k];
    again = lost.length > 0;
  }
  return out;
}

/** Réglages de départ sans ce que la vue ne propose plus (champ retiré, genre ou types changés) ; la condition, elle, reste à corriger. */
export function withoutLostStart(def: MethodDefinition, view: ViewDef): ViewDef {
  const { sort, groupBy, hideClosed, showPeriod, ...rest } = view;
  return {
    ...rest,
    ...(showPeriod && periodFields(def, view).some((f) => f.key === showPeriod.field) ? { showPeriod } : {}),
    ...(sort && startSorts(def, view).includes(sort.key) ? { sort } : {}),
    ...(groupBy && startGroups(def, view).some((g) => g.key === groupBy) ? { groupBy } : {}),
    ...(hideClosed && view.kind === 'list' ? { hideClosed } : {}),
  };
}
