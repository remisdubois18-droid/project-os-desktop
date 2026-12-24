/**
 * Modèles de carte (T5b, UC-16, UC-37, UC-42) : bornes, validation et lecture défensive. Fonctions pures, sans importation hors du
 * noyau, sans texte d'écran (les phrases de l'écran vivent dans `kanban-template-messages.ts` ; seuls les refus du service et les
 * résumés du Journal sont ici). Un modèle de carte appartient au projet et suit son fichier ; il garde le titre, les champs saisis,
 * les **noms** d'étiquettes et les textes de cases d'une carte. On ne le modifie pas : on en enregistre un autre et on archive
 * l'ancien (restaurable, jamais supprimé).
 *
 * Deux usages d'une même règle de nettoyage (`cleanLine`, partagée avec le collage) : la **sauvegarde** refuse, à l'origine, tout
 * texte qui n'est pas déjà propre (invisible ou trompeur, blancs aux bouts) ; **au rejeu**, seuls les contrôles et les marques de
 * direction sont refusés (`rejectsText` au rejeu ; B2, B3 de D-274) et la valeur reçue est gardée telle quelle — deux
 * postes de versions différentes ne divergent pas. La **lecture** (`readTemplate`) ne se fie à rien de ce qui est stocké (un fichier
 * du projet forgé n'est pas contrôlé sur ces colonnes) : texte nettoyé, bornes tenues, sinon le modèle est marqué « inutilisable » —
 * jamais une exception ; une clé de champ gardée n'y est jugée que sur les contrôles, la direction et les blancs aux bouts.
 */
import type { FieldDef } from '../contracts/method';
import { cleanLine } from './board-paste';
import { isEmpty } from './empty';
import { offeredOptions } from './field-rules';
import { initialFieldValues, normalizeFieldValue } from './fields';
import { LABEL_NAME_MAX, LABELS_PER_CARD_MAX } from './labels';
import { rejectsText } from './text';

/** Bornes [H] : modèles actifs par projet, titre, cases, texte d'une case, étiquettes, taille des champs (JSON). */
export const TEMPLATES_MAX = 50;
export const TEMPLATE_TITLE_MAX = 500;
export const TEMPLATE_ENTRIES_MAX = 200;
export const TEMPLATE_ENTRY_MAX = 500;
export const TEMPLATE_LABELS_MAX = LABELS_PER_CARD_MAX;
export const TEMPLATE_LABEL_NAME_MAX = LABEL_NAME_MAX;
export const TEMPLATE_FIELDS_MAX_CHARS = 100_000;
/** Noms de clé qui ne sont jamais des champs : refusés (et écartés à la lecture). */
export const RESERVED_KEYS: ReadonlySet<string> = new Set(['__proto__', 'constructor', 'prototype']);

export const TEMPLATE_UNKNOWN_MESSAGE = 'Ce modèle de carte n’existe pas dans ce projet : rouvrez la fenêtre et recommencez.';
export const TEMPLATE_UNKNOWN_TYPE_MESSAGE = 'Ce type de carte n’existe pas dans la méthode du projet.';
export const TEMPLATE_UNUSABLE_MESSAGE = 'Ce modèle de carte est illisible : enregistrez-le de nouveau depuis une carte, puis archivez celui-ci.';
export const templatesTooMany = (): string => `Ce projet a déjà ${TEMPLATES_MAX} modèles de carte : archivez-en un avant d’en enregistrer un autre.`;

/** Résumés du Journal : ni nom, ni titre, ni nombre (le Journal peut être cité par le portefeuille). */
export const TEMPLATE_SAVED_SUMMARY = 'Modèle de carte enregistré';
export const TEMPLATE_ARCHIVED_SUMMARY = 'Modèle de carte archivé';
export const TEMPLATE_RESTORED_SUMMARY = 'Modèle de carte restauré';

export interface TemplateDraft {
  title: string;
  fields: Record<string, unknown>;
  labelNames: readonly string[];
  entries: readonly string[];
}

const clean = (v: string): boolean => v !== '' && v === cleanLine(v);
/** Texte gardé (lecture d'un modèle ou d'une copie) : non vide, sans blanc aux bouts, sans contrôle ni marque de direction (`rejectsText` d'une valeur gardée). */
const kept = (v: string): boolean => v !== '' && v === v.trim() && !rejectsText(v, { stored: true });

/** Valeurs de champ admises (celles de `fieldValueSchema`) : texte, nombre, booléen, liste de textes, rien. */
const isFieldValue = (v: unknown): boolean => v === null || typeof v === 'string' || typeof v === 'boolean' || (typeof v === 'number' && Number.isFinite(v)) || (Array.isArray(v) && v.every((x) => typeof x === 'string'));

/**
 * Problème de forme d'un jeu de champs (clés réservées, valeur inattendue, taille), ou `null`. Pure : même réponse partout. Une clé
 * est jugée par `cleanLine` seulement pour une saisie nouvelle (`fresh`) ; par défaut (lecture d'un modèle ou d'une copie, rejeu),
 * sur les contrôles, la direction et les blancs aux bouts : un modèle ancien ne devient pas illisible par la règle nouvelle.
 */
export function fieldsProblem(fields: unknown, { fresh = false }: { fresh?: boolean } = {}): string | null {
  if (typeof fields !== 'object' || fields === null || Array.isArray(fields)) return 'Les champs du modèle ne sont pas lisibles.';
  const entries = Object.entries(fields as Record<string, unknown>);
  if (entries.some(([k]) => RESERVED_KEYS.has(k) || !(fresh ? clean(k) : kept(k)))) return 'Un nom de champ du modèle n’est pas permis.';
  if (entries.some(([, v]) => !isFieldValue(v))) return 'Une valeur de champ du modèle n’est pas permise.';
  if (JSON.stringify(fields).length > TEMPLATE_FIELDS_MAX_CHARS) return 'Les champs du modèle sont trop volumineux.';
  return null;
}

/** Problème de forme d'un modèle à enregistrer (décision pure, règle de `cleanLine`), ou `null`. */
export function validateTemplateDraft(d: TemplateDraft): string | null {
  const ok = clean;
  if (!ok(d.title)) return 'Le titre du modèle est obligatoire et ne contient ni saut de ligne ni caractère de contrôle.';
  if (d.title.length > TEMPLATE_TITLE_MAX) return `Le titre d’un modèle tient en ${TEMPLATE_TITLE_MAX} signes au plus.`;
  const fields = fieldsProblem(d.fields, { fresh: true });
  if (fields) return fields;
  if (d.labelNames.length > TEMPLATE_LABELS_MAX) return `Un modèle garde ${TEMPLATE_LABELS_MAX} étiquettes au plus.`;
  if (d.labelNames.some((n) => !ok(n) || n.length > TEMPLATE_LABEL_NAME_MAX)) return `Un nom d’étiquette est vide, trop long (${TEMPLATE_LABEL_NAME_MAX} signes au plus) ou contient un caractère de contrôle.`;
  if (new Set(d.labelNames).size !== d.labelNames.length) return 'Une étiquette est citée deux fois dans le modèle.';
  if (d.entries.length > TEMPLATE_ENTRIES_MAX) return `Un modèle garde ${TEMPLATE_ENTRIES_MAX} cases au plus.`;
  if (d.entries.some((t) => !ok(t) || t.length > TEMPLATE_ENTRY_MAX)) return `Le texte d’une case est vide, trop long (${TEMPLATE_ENTRY_MAX} signes au plus) ou contient un caractère de contrôle.`;
  return null;
}

/** Ligne stockée telle que la base la rend (rien n'est garanti : un fichier du projet forgé n'est pas contrôlé sur ces colonnes). */
export interface StoredTemplate {
  id: string;
  typeKey: string;
  title: unknown;
  fields: unknown;
  labelNames: readonly unknown[];
  /** Cases dans l'ordre stocké (position puis identifiant). */
  entries: readonly unknown[];
}

export type ReadTemplate = { usable: true; title: string; fields: Record<string, unknown>; labelNames: string[]; entries: string[] } | { usable: false; title: string };

/** Lecture défensive : texte nettoyé, bornes tenues ; un dépassement ou une forme inattendue rend le modèle inutilisable (jamais coupé, jamais une exception). */
export function readTemplate(row: StoredTemplate): ReadTemplate {
  const title = typeof row.title === 'string' ? cleanLine(row.title) : '';
  const bad: ReadTemplate = { usable: false, title: title.slice(0, TEMPLATE_TITLE_MAX) };
  if (title === '' || title.length > TEMPLATE_TITLE_MAX) return bad;
  let fields: unknown = row.fields;
  if (typeof fields === 'string') {
    if (fields.length > TEMPLATE_FIELDS_MAX_CHARS) return bad;
    try {
      fields = JSON.parse(fields);
    } catch {
      return bad;
    }
  }
  if (fieldsProblem(fields) !== null) return bad;
  if (row.labelNames.length > TEMPLATE_LABELS_MAX || row.entries.length > TEMPLATE_ENTRIES_MAX) return bad;
  const labelNames: string[] = [];
  for (const raw of row.labelNames) {
    const name = typeof raw === 'string' ? cleanLine(raw) : '';
    if (name === '' || name.length > TEMPLATE_LABEL_NAME_MAX) return bad;
    if (!labelNames.includes(name)) labelNames.push(name);
  }
  const entries: string[] = [];
  for (const raw of row.entries) {
    const text = typeof raw === 'string' ? cleanLine(raw) : '';
    if (text === '' || text.length > TEMPLATE_ENTRY_MAX) return bad;
    entries.push(text);
  }
  return { usable: true, title, fields: { ...(fields as Record<string, unknown>) }, labelNames, entries };
}

/** Champ d'un modèle que son type n'accepte plus ; `partly` : une partie des choix cochés est gardée. `label` nul : la méthode n'a plus ce champ. */
export interface UnfitField {
  key: string;
  label: string | null;
  partly?: true;
}

/**
 * Ce que le type accepte encore des champs d'un modèle, après un changement de méthode (studio-4) : un champ inconnu, devenu calculé, d'une
 * valeur qui ne convient plus, ou un choix qui n'est plus proposé à la saisie (retiré, ou sans rapport avec celui dont il dépend) est laissé.
 * Une valeur vide laissée ne se dit pas. Ce que le service juge ensuite (champ devenu obligatoire, élément cité disparu) reste un refus.
 */
export function fittingFields(defs: FieldDef[], fields: Readonly<Record<string, unknown>>): { fields: Record<string, unknown>; unfit: UnfitField[] } {
  const kept: Record<string, unknown> = { ...fields };
  const unfit = new Map<string, UnfitField>();
  const leave = (key: string, label: string | null, rest: readonly string[] = []): void => {
    if (rest.length > 0) kept[key] = rest;
    else delete kept[key];
    if (!isEmpty(fields[key] as never)) unfit.set(key, { key, label, ...(rest.length > 0 ? { partly: true as const } : {}) });
  };
  const isChoice = (def: FieldDef): boolean => def.type === 'enum' || def.type === 'multienum';
  for (const [key, value] of Object.entries(fields)) {
    const def = defs.find((d) => d.key === key);
    if (!def || def.formula) leave(key, def?.label ?? null);
    else if (isChoice(def) ? !isEmpty(value as never) && Array.isArray(value) !== (def.type === 'multienum') : normalizeFieldValue(def, value).issue !== undefined) leave(key, def.label);
  }
  // De proche en proche : un choix laissé peut en laisser un autre, qui en dépend.
  for (let again = true; again; ) {
    again = false;
    const { values } = initialFieldValues(defs, kept);
    for (const def of defs) {
      const value = kept[def.key];
      if (!isChoice(def) || isEmpty(value as never)) continue;
      const chosen = (Array.isArray(value) ? value : [value]) as string[];
      const offered = offeredOptions(def, { ...values, [def.key]: null });
      const rest = chosen.filter((k) => offered.some((o) => o.key === k));
      if (rest.length === chosen.length) continue;
      leave(def.key, def.label, rest);
      again = true;
    }
  }
  return { fields: kept, unfit: Object.keys(fields).flatMap((k) => unfit.get(k) ?? []) };
}
