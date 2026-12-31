/**
 * Validation et normalisation des valeurs de champs selon leur définition (UC-07).
 * Fonctions pures : utilisées par le backend (autorité) et par l'interface (retour immédiat).
 */
import type { FieldValue, FieldValues } from '../contracts/entities';
import type { Issue } from '../contracts/errors';
import type { FieldDef } from '../contracts/method';
import { isIsoDate, toIsoDate } from './dates';
import { clearDependents } from './field-rules';
import { formatNumber, formatPlainNumber, isFormattedNumber, numberBounds, textFormatIssue, withoutUnit } from './number-format';
import { amountToReview, definitionsFor } from './signed-amount';
import { parseNumber } from './values';
import { fileLinkId, fileLinkName, fileLinks, FILES_IN_FIELD_MAX, isFileLink, linkedIds, REFERENCES_MAX } from './link-fields';

export { isEmpty } from './empty';
export { missingRequired } from './field-rules';

export const TEXT_MAX = 500;
export const LONGTEXT_MAX = 100_000;

/** Personnes au plus dans un champ « Plusieurs personnes » (D-613). */
export const PEOPLE_MAX = 50;

/** Champ qui cite des personnes : une seule, ou plusieurs (D-613). */
export const isPersonField = (f: Pick<FieldDef, 'type'>): boolean => f.type === 'person' || f.type === 'people';
/** Champ dont la valeur est une liste. */
export const isListField = (f: Pick<FieldDef, 'type'>): boolean => f.type === 'multienum' || f.type === 'people' || f.type === 'references' || f.type === 'file';
/** Champ qui prend toute la largeur d'un formulaire. */
export const isWideField = (f: Pick<FieldDef, 'type'>): boolean => f.type === 'longtext' || isListField(f);
/** Noms cités par la valeur d'un champ de personne. */
export const namesIn = (value: unknown): string[] => (Array.isArray(value) ? value : [value]).filter((v): v is string => typeof v === 'string' && v.trim() !== '');

/** Signes qui séparent les noms dans un tableur ou un document : un nom qui en contient serait relu comme deux personnes. */
export const NAME_SEPARATOR = /[,;|\r\n]/;
/** Barre oblique isolée : elle sépare deux noms dans un texte écrit à la main (« Martin/Durand » reste un seul nom). */
export const NAME_SLASH = /\s\/\s/;
/** Noms d'un texte écrit à la main : import, champ de texte devenu une liste de personnes. */
export const splitNames = (text: string): string[] => text.split(/[,;|\r\n]|\s\/\s/).map((n) => n.trim()).filter(Boolean);

export interface NormalizeResult {
  values: FieldValues;
  issues: Issue[];
}

/**
 * Normalise une valeur brute : chaînes vides → null, espaces superflus retirés.
 * Retourne une erreur lisible si la valeur est incompatible avec le type du champ.
 */
export function normalizeFieldValue(def: FieldDef, raw: unknown): { value: FieldValue; issue?: string } {
  if (raw === undefined || raw === null) return { value: null };
  const label = `« ${def.label} »`;
  switch (def.type) {
    case 'text':
    case 'person':
    case 'url':
    case 'longtext': {
      if (typeof raw !== 'string') return { value: null, issue: `${label} doit être un texte.` };
      const value = def.type === 'longtext' ? raw.replace(/\s+$/u, '') : raw.trim();
      if (value === '') return { value: null };
      const max = def.type === 'longtext' ? LONGTEXT_MAX : TEXT_MAX;
      if (value.length > max) return { value: null, issue: `${label} dépasse ${max} caractères.` };
      if (def.type === 'url' && !/^(https?:\/\/|mailto:|file:)/i.test(value)) {
        return { value: null, issue: `${label} doit commencer par http://, https://, mailto: ou file:.` };
      }
      const format = def.type === 'text' && def.format ? textFormatIssue(def, value) : null;
      if (format) return { value: null, issue: format };
      return { value };
    }
    case 'number': {
      if (typeof raw === 'string' && raw.trim() === '') return { value: null };
      // Un nombre reçu sous forme de texte suit la règle unique du noyau (CH-06) : jamais de valeur devinée.
      const parsed = typeof raw === 'string' ? parseNumber(withoutUnit(def, raw)) : null;
      const n = parsed ? (parsed.ok ? parsed.value : NaN) : raw;
      if (typeof n !== 'number' || !Number.isFinite(n)) return { value: null, issue: `${label} doit être un nombre.` };
      const { min, max } = numberBounds(def);
      if (min !== undefined && n < min) return { value: null, issue: `${label} doit être ≥ ${min}.` };
      if (max !== undefined && n > max) return { value: null, issue: `${label} doit être ≤ ${max}.` };
      if (def.format === 'rating' && !Number.isInteger(n)) return { value: null, issue: `${label} doit être une note entière.` };
      return { value: n };
    }
    case 'boolean':
      if (typeof raw !== 'boolean') return { value: null, issue: `${label} doit être vrai ou faux.` };
      return { value: raw };
    case 'date':
      if (raw === '') return { value: null };
      if (!isIsoDate(raw)) return { value: null, issue: `${label} doit être une date valide (JJ/MM/AAAA).` };
      return { value: raw };
    case 'enum': {
      if (raw === '') return { value: null };
      const keys = (def.options ?? []).map((o) => o.key);
      if (typeof raw !== 'string' || !keys.includes(raw)) return { value: null, issue: `${label} : option inconnue.` };
      return { value: raw };
    }
    case 'multienum': {
      const keys = (def.options ?? []).map((o) => o.key);
      if (!Array.isArray(raw) || raw.some((v) => typeof v !== 'string' || !keys.includes(v))) {
        return { value: null, issue: `${label} : option inconnue.` };
      }
      const unique = [...new Set(raw as string[])];
      return { value: unique.length ? unique : null };
    }
    case 'people': {
      if (raw === '') return { value: null };
      const names = typeof raw === 'string' ? [raw] : raw;
      if (!Array.isArray(names) || names.some((v) => typeof v !== 'string')) return { value: null, issue: `${label} doit être une liste de personnes.` };
      const list = [...new Set((names as string[]).map((n) => n.trim()).filter(Boolean))];
      if (list.some((n) => n.length > TEXT_MAX)) return { value: null, issue: `${label} dépasse ${TEXT_MAX} caractères pour un nom.` };
      if (list.length > PEOPLE_MAX) return { value: null, issue: `${label} cite plus de ${PEOPLE_MAX} personnes.` };
      return { value: list.length ? list : null };
    }
    case 'reference':
      if (raw === '') return { value: null };
      if (typeof raw !== 'string') return { value: null, issue: `${label} doit référencer un élément.` };
      return { value: raw };
    case 'references': {
      if (raw === '') return { value: null };
      const ids = typeof raw === 'string' ? [raw] : raw;
      if (!Array.isArray(ids) || ids.some((v) => typeof v !== 'string')) return { value: null, issue: `${label} doit être une liste d’éléments.` };
      const list = [...new Set((ids as string[]).filter((v) => v !== ''))];
      if (list.length > REFERENCES_MAX) return { value: null, issue: `${label} désigne plus de ${REFERENCES_MAX} éléments.` };
      return { value: list.length ? list : null };
    }
    case 'file': {
      if (raw === '') return { value: null };
      if (!Array.isArray(raw) || raw.some((v) => typeof v !== 'string' || !isFileLink(v))) return { value: null, issue: `${label} doit désigner des pièces jointes de l’élément.` };
      const list = [...new Map((raw as string[]).map((v) => [fileLinkId(v), v])).values()];
      if (list.length > FILES_IN_FIELD_MAX) return { value: null, issue: `${label} désigne plus de ${FILES_IN_FIELD_MAX} fichiers.` };
      return { value: list.length ? list : null };
    }
  }
}

/**
 * Applique un correctif partiel à des valeurs existantes.
 * Clé absente = inchangée ; `null` = effacée ; clé inconnue = erreur.
 */
export function applyFieldPatch(defs: FieldDef[], current: FieldValues, patch: Record<string, unknown>): NormalizeResult {
  const byKey = new Map(definitionsFor(defs, { ...current, ...patch }).map((d) => [d.key, d]));
  const values: FieldValues = { ...current };
  const issues: Issue[] = [];
  const review = amountToReview(defs, current, patch);
  for (const [key, raw] of Object.entries(review === null ? patch : { ...patch, [review]: current[review] })) {
    const def = byKey.get(key);
    if (!def) {
      issues.push({ path: `fields.${key}`, message: `Champ inconnu : ${key}.` });
      continue;
    }
    const { value, issue } = normalizeFieldValue(def, raw);
    if (issue) issues.push({ path: `fields.${key}`, message: issue });
    else if (value === null) delete values[key];
    else values[key] = value;
  }
  // Liste dépendante (D-595) : le choix sans rapport avec le nouveau choix dont il dépend est retiré dans le même geste.
  return { values: clearDependents(defs, current, values, new Set(Object.keys(patch))), issues };
}

/** Valeur par défaut d'un champ « date » : le jour de la création (D-1377). */
export const TODAY = 'today';
export const startsToday = (def: Pick<FieldDef, 'type' | 'defaultValue'>): boolean => def.type === 'date' && def.defaultValue === TODAY;
/** Valeur de départ d'un champ, celle qu'un élément créé maintenant reçoit ; `undefined` : aucune. */
export const startValue = (def: Pick<FieldDef, 'type' | 'defaultValue'>, today = toIsoDate(new Date())): unknown => (startsToday(def) ? today : def.defaultValue);

/**
 * Valeurs d'un élément repris d'ailleurs ou copié (D-1377) : il n'est pas arrivé aujourd'hui, un champ « le jour de la création » reste donc vide si
 * rien ne le remplit. Obligatoire, il prend quand même le jour.
 */
export function withoutToday<T>(defs: readonly FieldDef[], input: Readonly<Record<string, T>> = {}): Record<string, T | null> {
  const left = defs.filter((d) => startsToday(d) && !d.required && !(d.key in input)).map((d) => [d.key, null] as const);
  return left.length === 0 ? { ...input } : { ...Object.fromEntries(left), ...input };
}

/** Valeurs initiales d'un nouvel objet : valeurs par défaut de la définition puis saisie. */
export function initialFieldValues(defs: FieldDef[], input: Record<string, unknown> = {}): NormalizeResult {
  const defaults: Record<string, unknown> = {};
  for (const def of defs) {
    if (def.defaultValue !== undefined && !(def.key in input)) defaults[def.key] = startValue(def);
  }
  return applyFieldPatch(defs, {}, { ...defaults, ...input });
}

/** Éléments d'un projet par identifiant : de quoi nommer celui que désigne un champ « lien vers un élément ». */
export type ItemNames = ReadonlyMap<string, { ref: string; title: string }>;
export const itemNames = (items: readonly { id: string; ref: string; title: string }[]): ItemNames => new Map(items.map((i) => [i.id, i]));

/**
 * L'élément que désigne un champ « lien vers un élément », écrit comme dans la liste de choix de la fiche et dans les documents
 * (« S-1 — Sprint 1 »). Jamais son identifiant : « introuvable » s'il n'est plus dans le projet, « lié » si l'appelant n'a pas les noms.
 */
export function linkedText(id: string, names?: ItemNames): string {
  const linked = names?.get(id);
  return linked ? `${linked.ref} — ${linked.title}` : names ? 'élément introuvable' : 'élément lié';
}

/** Libellé d'affichage d'une valeur (options, dates, booléens, nombres, éléments liés). Pour un tableur : `exactValue`. */
export function displayValue(def: FieldDef | undefined, value: FieldValue | undefined, names?: ItemNames): string {
  if (value === undefined || value === null) return '';
  if (!def) return Array.isArray(value) ? value.join(', ') : String(value);
  switch (def.type) {
    case 'enum':
      return def.options?.find((o) => o.key === value)?.label ?? String(value);
    case 'multienum':
      return (Array.isArray(value) ? value : [String(value)])
        .map((v) => def.options?.find((o) => o.key === v)?.label ?? v)
        .join(', ');
    case 'boolean':
      return value ? 'Oui' : 'Non';
    case 'date': {
      const s = String(value);
      return /^\d{4}-\d{2}-\d{2}$/.test(s) ? `${s.slice(8, 10)}/${s.slice(5, 7)}/${s.slice(0, 4)}` : s;
    }
    case 'number':
      return typeof value !== 'number' ? String(value) : isFormattedNumber(def) ? formatNumber(def, value) : formatPlainNumber(value, def);
    case 'reference':
    case 'references':
      return linkedIds(value).map((id) => linkedText(id, names)).join(', ');
    case 'file':
      return fileLinks(value).map(fileLinkName).join(', ');
    default:
      return Array.isArray(value) ? value.join(', ') : String(value);
  }
}

/** Même valeur pour un tableur : un nombre y garde toutes ses décimales, avec une virgule, sans espace ni unité, pour rester un nombre dans un tableur français (D-595). */
export const exactNumber = (value: number): string => String(value).replace('.', ',');
export function exactValue(def: FieldDef | undefined, value: FieldValue | undefined, names?: ItemNames): string {
  return def?.type === 'number' && typeof value === 'number' ? exactNumber(value) : displayValue(def, value, names);
}
