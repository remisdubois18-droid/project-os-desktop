/**
 * Règle de cohérence de la fiche ramenée au champ à corriger (NOV-11, audit du 21/12/2026) : l'erreur s'écrit sous ce champ, qui reçoit
 * le focus après un essai d'enregistrement. Fonctions pures.
 */
import type { Issue } from '../../../core/contracts/errors';
import type { Condition, ObjectTypeDef } from '../../../core/contracts/method';

/** Champs cités par une condition, dans l'ordre ; ceux d'éléments reliés (`linked`) n'appartiennent pas à la fiche. */
function fieldsOf(c: Condition): string[] {
  if (c.op === 'linked') return [];
  if (c.op === 'all' || c.op === 'any') return c.conditions.flatMap(fieldsOf);
  if (c.op === 'not') return fieldsOf(c.condition);
  return 'otherField' in c ? [c.field, c.otherField] : [c.field];
}

/** Champ le plus tardif d'une comparaison entre deux champs (« fin ≥ début » → fin) : celui que l'on corrige d'ordinaire. */
function laterField(c: Condition): string | null {
  if (c.op === 'all' || c.op === 'any') return c.conditions.map(laterField).find((k) => k !== null) ?? null;
  if (!('otherField' in c)) return null;
  return c.op === 'lt' || c.op === 'lte' ? c.otherField : c.field;
}

/** Chemins des champs de la fiche (`title`, `fields.<clé>`) que cite une règle ; vide si la règle n'existe pas. */
export function citedFields(type: ObjectTypeDef, ruleKey: string): string[] {
  const rule = type.rules?.find((r) => r.key === ruleKey);
  return rule ? fieldsOf(rule.condition).map((k) => (k === 'title' ? k : `fields.${k}`)) : [];
}

/**
 * Clé du champ où montrer l'erreur d'une règle (`title` pour le titre) : l'échéance si la règle la cite, sinon le plus tardif de deux
 * champs comparés, sinon le premier champ saisissable cité ; `null` quand la règle ne porte sur aucun champ de la fiche (état, éléments reliés).
 */
export function ruleField(type: ObjectTypeDef, ruleKey: string): string | null {
  const rule = type.rules?.find((r) => r.key === ruleKey);
  if (!rule) return null;
  const keys = fieldsOf(rule.condition).filter((k) => k === 'title' || type.fields.some((f) => f.key === k && !f.formula));
  const due = type.roles?.due;
  const later = laterField(rule.condition);
  return [due, later].find((k): k is string => !!k && keys.includes(k)) ?? keys[0] ?? null;
}

/** Chemin de la fiche (`title`, `phase`, `fields.<clé>`) d'une anomalie ; `null` si elle ne se place sous aucun champ. */
export function issuePlace(type: ObjectTypeDef, path: string | undefined): string | null {
  if (path === undefined) return null;
  if (path === 'title') return path;
  if (path.startsWith('fields.')) return type.fields.some((f) => `fields.${f.key}` === path) ? path : null;
  if (!path.startsWith('rules.')) return null;
  const key = ruleField(type, path.slice('rules.'.length));
  return key === null ? null : key === 'title' ? 'title' : `fields.${key}`;
}

/** Messages par champ : anomalies de l'enregistrement, puis règles non respectées par la saisie du moment (jamais deux fois le même). */
export function messagesByPlace(type: ObjectTypeDef, saved: readonly Issue[], live: readonly Issue[]): Map<string, string> {
  const lists = new Map<string, string[]>();
  // Une règle se relit à chaque frappe : son ancien message d'enregistrement ne reste pas une fois la saisie corrigée.
  for (const i of [...saved.filter((x) => !x.path?.startsWith('rules.')), ...live]) {
    const place = issuePlace(type, i.path);
    if (place === null) continue;
    const list = lists.get(place) ?? [];
    if (!list.includes(i.message)) lists.set(place, [...list, i.message]);
  }
  return new Map([...lists].map(([k, v]) => [k, v.join(' ')]));
}

/** Rôles « responsable » et « échéance » laissés vides à la création (ERG-14) : « sans responsable ni date », ou `null`. */
export function missingLeadText(type: ObjectTypeDef, fields: Readonly<Record<string, unknown>>): string | null {
  const empty = (key: string | undefined) => key !== undefined && (fields[key] === undefined || fields[key] === null || fields[key] === '' || (Array.isArray(fields[key]) && fields[key].length === 0));
  const who = empty(type.roles?.assignee);
  const when = empty(type.roles?.due);
  return who && when ? 'sans responsable ni date' : who ? 'sans responsable' : when ? 'sans date' : null;
}

/**
 * Fiche enregistrée champ par champ (D-478) : messages sous leur champ. Une saisie retenue par une règle porte le message sous le champ que
 * désigne la règle s'il est retenu lui aussi, sinon sous le champ que l'on vient de changer. `saved` : règles que l'élément enregistré ne
 * respecte déjà pas.
 */
export function heldMessages(type: ObjectTypeDef, held: ReadonlyMap<string, readonly Issue[]>, saved: readonly Issue[]): Map<string, string> {
  const lists = new Map<string, Set<string>>();
  const add = (place: string, message: string) => lists.set(place, (lists.get(place) ?? new Set<string>()).add(message));
  for (const [key, issues] of held) {
    for (const issue of issues) {
      const place = issuePlace(type, issue.path);
      const concerned = issue.path === key || (issue.path?.startsWith('rules.') === true && citedFields(type, issue.path.slice('rules.'.length)).includes(key));
      add(concerned && !(place && held.has(place)) ? key : place ?? key, issue.message);
    }
  }
  for (const issue of saved) {
    const place = issuePlace(type, issue.path);
    if (place && ![...lists.values()].some((l) => l.has(issue.message))) add(place, issue.message);
  }
  return new Map([...lists].map(([k, v]) => [k, [...v].join(' ')]));
}
