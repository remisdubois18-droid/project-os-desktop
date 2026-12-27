/**
 * Plan de projet proposé par l'IA (D-720). Il prend la forme d'un modèle de projet : des tâches en jours de travail depuis le début, des
 * enchaînements et des rôles, sans date ni personne. Rien de la réponse n'est repris sans passer par les gestes du modèle (`edit.ts`) :
 * les jours se calculent ici, à partir des durées et des enchaînements, et une boucle est retirée.
 */
import type { FieldDef, MethodDefinition, ObjectTypeDef } from '../../contracts/method';
import { dueKeyOf, startKeyOf } from '../../domain/automation-dates';
import { decideCreation } from '../../domain/item-decisions';
import { isMilestoneType } from '../../domain/link-timing';
import { findType, findWorkflow, roleField, TRAIT_LABELS } from '../../domain/method-model';
import { plural } from '../../domain/text';
import { addItem, addLink, addRole, checkProjectTemplate, emptyProjectTemplate, hasDuration, PROJECT_TEMPLATE_DAY_MAX, PROJECT_TEMPLATE_ROLE_LABEL_MAX, PROJECT_TEMPLATE_ROLES_MAX, PROJECT_TEMPLATE_TITLE_MAX, setItem, setSpan, shownSpans, type ProjectTemplateContent } from '../../project-templates';
import { listOf, oneLine, plain, PROPOSE_SYSTEM_COMMON, proposeText, replyObject, said, saidLong, sizeFor, textsOf, type Json } from './common';

/** Éléments lus dans une réponse, au plus. */
export const PLAN_ITEMS_MAX = 80;
const LINKS_PER_ITEM = 10;
const DAYS_MAX = 500;
const START_MAX = 1000;
/** Rôle donné quand le type exige un responsable et que la réponse n'en dit aucun. */
const DEFAULT_ROLE = 'Responsable';
/** Sortes d'éléments qui font un plan : le reste (risque, budget, réunion…) se remplit pendant le projet. */
const PLAN_TRAITS = ['action', 'milestone', 'deliverable'] as const;

const personField = (type: ObjectTypeDef): FieldDef | undefined => {
  const own = roleField(type, 'assignee');
  return own && !own.formula && (own.type === 'person' || own.type === 'people') ? own : undefined;
};
const textField = (type: ObjectTypeDef): FieldDef | undefined => {
  const own = roleField(type, 'description');
  return own && !own.formula && (own.type === 'text' || own.type === 'longtext') ? own : undefined;
};

/** Un titre et des dates, avec ou sans responsable, suffisent-ils à créer un élément de ce type ? */
function isCreatable(def: MethodDefinition, type: ObjectTypeDef, isHeld: boolean): boolean {
  const fields: Record<string, string | string[]> = {};
  for (const key of [startKeyOf(type), dueKeyOf(type)]) if (key !== null) fields[key] = '2100-01-04';
  const person = isHeld ? personField(type) : undefined;
  if (person) fields[person.key] = person.type === 'people' ? ['X'] : 'X';
  return decideCreation({ type, workflow: findWorkflow(def, type.key), title: 'X', fields, references: () => [], phaseIssues: [] }).issues.length === 0;
}

/** Types qu'un plan peut remplir : un titre, des dates et un responsable suffisent à créer l'élément. */
export const planTypes = (def: MethodDefinition): ObjectTypeDef[] => def.objectTypes.filter((type) => PLAN_TRAITS.some((t) => type.traits.includes(t)) && isCreatable(def, type, true));

export const PLAN_NO_TYPE = 'Cette méthode n’a aucune sorte de tâche que l’assistant puisse préparer. Choisissez une autre méthode.';

const PLAN_SYSTEM =
  'Tu prépares le plan d’un projet pour l’application Project OS. ' +
  PROPOSE_SYSTEM_COMMON +
  'Forme attendue : {"titre": "nom du projet", "roles": ["Chef de projet"], "elements": [{"id": "1", "type": "clé du type", "titre": "ce qu’il faut faire", "etape": "clé de l’étape", "duree": 5, "debut": 0, "apres": ["id"], "roles": ["Chef de projet"], "description": "une phrase"}]}. ' +
  '« type » et « etape » sont des clés données dans la demande. « duree » compte des jours de travail. « apres » cite les éléments à finir avant celui-ci. ' +
  '« debut » est facultatif : le nombre de jours de travail après le début du projet, pour un élément qui n’attend rien. ' +
  'Un rôle est une fonction (« Chef de projet », « Équipe technique »), jamais le nom d’une personne. N’écris aucune date. ' +
  'Relie les éléments par « apres » pour que le plan se déroule dans l’ordre.';

export function buildPlanRequest(p: { need: string; method: MethodDefinition; token: string; maxTokens: number }): { system: string; text: string } {
  const types = planTypes(p.method).map((t) => `${oneLine(t.key, 200)} | ${oneLine(t.label, 100)} | ${PLAN_TRAITS.filter((x) => t.traits.includes(x)).map((x) => TRAIT_LABELS[x]).join(', ')}${isMilestoneType(p.method, t.key) ? ' (un seul jour)' : ''}`);
  const phases = p.method.phases.map((ph) => `${oneLine(ph.key, 200)} | ${oneLine(ph.label, 120)}`);
  const lines = [
    `Méthode du projet : ${oneLine(p.method.name, 200)}`,
    'Types d’éléments (clé | nom | usage) :',
    ...types,
    ...(phases.length > 0 ? ['Étapes, dans l’ordre (clé | nom) :', ...phases] : ['Cette méthode n’a pas d’étape : laisse « etape » vide.']),
    `Propose ${sizeFor(p.maxTokens, 12, 25, 40)} éléments au plus.`,
  ];
  return { system: PLAN_SYSTEM, text: proposeText(lines, p.need, p.token) };
}

export interface ProposedPlan {
  title: string;
  content: ProjectTemplateContent;
  /** Ce qui, dans la réponse, n'a pas pu être repris. */
  warnings: string[];
}

const numberOf = (v: unknown): number => (typeof v === 'number' ? v : typeof v === 'string' && /^\s*\d{1,6}([.,]\d+)?\s*$/.test(v) ? Number(v.replace(',', '.')) : Number.NaN);
const whole = (v: unknown, min: number, max: number): number | null => {
  const n = numberOf(v);
  return Number.isFinite(n) ? Math.max(min, Math.min(max, Math.round(n))) : null;
};

/** `null` : la réponse ne porte aucun élément lisible. */
export function readPlanReply(raw: string, method: MethodDefinition): ProposedPlan | null {
  const reply = replyObject(raw);
  if (!reply) return null;
  const types = planTypes(method);
  const typeOf = new Map(types.flatMap((t) => [[t.key, t] as const, [plain(t.label), t] as const]));
  const fallback = types.find((t) => t.traits.includes('action')) ?? types[0];
  if (!fallback) return null;
  const phaseOf = new Map(method.phases.flatMap((ph) => [[ph.key, ph.key] as const, [plain(ph.label), ph.key] as const]));
  const firstPhase = method.phases[0]?.key ?? null;
  const warnings: string[] = [];
  const list = listOf(reply['elements'], PLAN_ITEMS_MAX);
  let content = emptyProjectTemplate(method);

  const roleKeys = new Map<string, string>();
  let rolesLeft = 0;
  const roleOf = (label: string): string | null => {
    const known = roleKeys.get(plain(label));
    if (known !== undefined) return known;
    if (content.roles.length >= PROJECT_TEMPLATE_ROLES_MAX) {
      rolesLeft += 1;
      return null;
    }
    const added = addRole(content, label);
    content = added.content;
    roleKeys.set(plain(label), added.key);
    return added.key;
  };
  for (const label of textsOf(reply['roles'], PROJECT_TEMPLATE_ROLES_MAX, PROJECT_TEMPLATE_ROLE_LABEL_MAX)) roleOf(label);

  const keyOf = new Map<string, string>();
  const read: { row: Json; key: string }[] = [];
  const mustBeHeld = new Set(types.filter((t) => personField(t) && !isCreatable(method, t, false)));
  let [untitled, retyped, rephased, shortened, unheld] = [0, 0, 0, 0, 0];
  for (const row of list.rows) {
    const title = said(row['titre'], 500);
    if (!title) {
      untitled += 1;
      continue;
    }
    const wantedType = said(row['type'], 200);
    const type: ObjectTypeDef = typeOf.get(wantedType) ?? typeOf.get(plain(wantedType)) ?? fallback;
    if (type === fallback && wantedType !== '' && !typeOf.has(wantedType) && !typeOf.has(plain(wantedType))) retyped += 1;
    const wantedPhase = said(row['etape'], 200);
    const phase = phaseOf.get(wantedPhase) ?? phaseOf.get(plain(wantedPhase)) ?? null;
    if (phase === null && firstPhase !== null) rephased += 1;
    const added = addItem(content, type, title, phase ?? firstPhase);
    content = added.content;
    read.push({ row, key: added.key });
    const id = said(row['id'], 60);
    if (id && !keyOf.has(id)) keyOf.set(id, added.key);

    const start = whole(row['debut'], 0, START_MAX) ?? 0;
    const days = hasDuration(type) && !isMilestoneType(method, type.key) ? (whole(row['duree'], 1, DAYS_MAX) ?? 1) : 1;
    if (startKeyOf(type) !== null || dueKeyOf(type) !== null) content = setSpan(content, method, added.key, { start, end: start + days - 1 });
    if (hasDuration(type) && numberOf(row['duree']) > DAYS_MAX) shortened += 1;
    const person = personField(type);
    const held = person ? [...new Set(textsOf(row['roles'], 10, PROJECT_TEMPLATE_ROLE_LABEL_MAX).flatMap((l) => roleOf(l) ?? []))] : [];
    if (held.length === 0 && mustBeHeld.has(type)) {
      const role = roleOf(DEFAULT_ROLE) ?? content.roles[0]?.key;
      if (role) held.push(role);
      unheld += 1;
    }
    if (person && held.length > 0) content = setItem(content, added.key, { people: { [person.key]: person.type === 'person' ? held.slice(0, 1) : held } });
    const into = textField(type);
    const text = into ? (into.type === 'longtext' ? saidLong(row['description'], 2000) : said(row['description'], 200)) : '';
    if (into && text) content = setItem(content, added.key, { fields: { [into.key]: text } });
  }
  if (content.items.length === 0) return null;

  let refused = 0;
  for (const { row, key } of read) {
    for (const id of new Set(textsOf(row['apres'], LINKS_PER_ITEM, 60))) {
      const to = keyOf.get(id);
      const before = content.links.length;
      if (to !== undefined && to !== key) content = addLink(content, method, key, to);
      if (content.links.length === before) refused += 1;
    }
  }
  // Un rôle que rien ne porte ferait une question de plus à la création.
  const used = new Set(content.items.flatMap((i) => Object.values(i.people).flat()));
  content = { ...content, roles: content.roles.filter((r) => used.has(r.key)) };

  if (list.over > 0) warnings.push(`${plural(list.over, 'élément de trop n’est pas repris', 'éléments de trop ne sont pas repris')} : un plan proposé en a ${PLAN_ITEMS_MAX} au plus.`);
  if (untitled > 0) warnings.push(`${plural(untitled, 'élément sans titre n’est pas repris', 'éléments sans titre ne sont pas repris')}.`);
  if (retyped > 0) warnings.push(`${plural(retyped, 'élément d’un type inconnu devient', 'éléments d’un type inconnu deviennent')} « ${fallback.label} ».`);
  if (rephased > 0) warnings.push(`${plural(rephased, 'élément sans étape connue va', 'éléments sans étape connue vont')} dans la première étape.`);
  if (refused > 0) warnings.push(`${plural(refused, 'enchaînement impossible n’est pas repris', 'enchaînements impossibles ne sont pas repris')}.`);
  if (shortened > 0) warnings.push(`${plural(shortened, 'durée est ramenée', 'durées sont ramenées')} à ${DAYS_MAX} jours, le plus long possible ici.`);
  if ([...shownSpans(content, method).values()].some((s) => s.end >= PROJECT_TEMPLATE_DAY_MAX)) warnings.push(`Le plan dépasse ${PROJECT_TEMPLATE_DAY_MAX} jours de travail : ses derniers éléments tombent tous le même jour.`);
  if (unheld > 0) warnings.push(`${plural(unheld, 'élément exige', 'éléments exigent')} un responsable que la réponse ne donne pas. Le rôle « ${DEFAULT_ROLE} » est posé.`);
  if (rolesLeft > 0) warnings.push('Il y a trop de rôles : les derniers ne sont pas repris.');
  return { title: said(reply['titre'], PROJECT_TEMPLATE_TITLE_MAX), content: checkProjectTemplate(content), warnings };
}

/** Type d'un élément du plan, pour l'aperçu. */
export const planTypeLabel = (method: MethodDefinition, typeKey: string): string => findType(method, typeKey)?.label ?? typeKey;
