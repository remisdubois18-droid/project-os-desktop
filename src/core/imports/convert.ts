/**
 * Conversion des valeurs lues dans un fichier vers les valeurs de champs de la méthode (UC-06).
 * Règle : aucune correction silencieuse. Une valeur est convertie seulement si sa lecture est sans ambiguïté ;
 * sinon, une erreur explique le motif (jamais de valeur devinée). Les formats reconnus sont documentés ici.
 */
import type { ImportTargetOption } from '../contracts/api/imports';
import type { FieldValue } from '../contracts/entities';
import type { FieldDef } from '../contracts/method';
import { displayValue, normalizeFieldValue, splitNames } from '../domain/fields';
import { withoutUnit } from '../domain/number-format';
import { plural, receivedTitle, stripAccents } from '../domain/text';
import { parseBoolean, parseDate, parseNumber } from '../domain/values';

// Règles communes placées dans le noyau (CH-06, CH-12) : réexportées pour les appelants de l'import.
export { parseBoolean, parseDate, parseNumber, type Parsed } from '../domain/values';

/**
 * Forme de comparaison des libellés lus dans un fichier (en-têtes, titres, valeurs, noms de colonnes d'un connecteur) :
 * sans accents des lettres latines ni casse, ponctuation et espaces réduits. Elle garde les lettres et chiffres de **toutes**
 * les écritures : `normalizeLabel` du noyau (limitée à a-z et 0-9) ramène « Задача вторая », « 任务一 » ou « !!! » à un texte
 * vide, et toutes ces lignes passaient pour des doublons les unes des autres (AUD-4). Même résultat que celle du noyau pour
 * un texte en lettres latines ; un texte fait de ponctuation seule est comparé tel quel.
 */
export function normalizeLabel(value: string): string {
  const folded = value
    .normalize('NFC') // « й » précomposé et « и » + U+0306 se comparent égaux (V2-3)
    .replace(/\p{Script=Latin}\p{M}*/gu, (c) => stripAccents(c))
    .replace(/œ/gi, 'oe')
    .replace(/æ/gi, 'ae')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\p{M}]+/gu, ' ')
    .trim();
  // Texte fait de ponctuation seule (« !!! », « ? ») : comparé tel quel plutôt que ramené à vide.
  return folded || value.trim().toLowerCase();
}

/**
 * Clé de comparaison **de l'ancienne règle** (lettres a-z et chiffres seulement), à laquelle les correspondances enregistrées
 * avant AUD-4 ont mémorisé leurs en-têtes (« Surface m² » → « surface m », « Prøve » → « pr ve »). Sert uniquement à retrouver
 * ces entrées (V2-3) ; vide pour un texte sans lettre latine ni chiffre. Aucune migration des données.
 */
export function legacyLabelKey(value: string): string {
  return stripAccents(value).replace(/œ/gi, 'oe').replace(/æ/gi, 'ae').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

/** Le même mot au genre et au nombre près : « Terminé », « Terminée » et « Terminées » donnent la même clé (D-639). */
const agreementKey = (value: string): string => normalizeLabel(value).split(' ').map((w) => (w.length > 4 ? w.replace(/e{0,2}s?$/, '') : w)).join(' ');

/** Correspondance automatique d'une valeur lue avec une liste (états, phases, options) : libellé ou clé identiques, sinon le seul libellé au même accord près. */
export function autoMatch(values: { key: string; label: string }[], raw: string): string | null {
  const k = normalizeLabel(raw);
  if (!k) return null;
  const byLabel = values.filter((v) => normalizeLabel(v.label) === k);
  if (byLabel.length === 1) return byLabel[0]!.key;
  const byKey = values.filter((v) => normalizeLabel(v.key) === k);
  if (byKey.length === 1) return byKey[0]!.key;
  if (byLabel.length > 1 || byKey.length > 1) return null;
  const agreed = values.filter((v) => agreementKey(v.label) === agreementKey(raw));
  return agreed.length === 1 ? agreed[0]!.key : null;
}

/** Valeur choisie pour `raw` : correspondance humaine (`''` = vide) sinon automatique ; `undefined` = inconnue. */
export function resolveChoice(values: { key: string; label: string }[], raw: string, human: Record<string, string> | undefined): string | null | undefined {
  const r = raw.trim();
  if (human && Object.prototype.hasOwnProperty.call(human, r)) {
    const chosen = human[r]!;
    if (chosen === '') return null;
    if (values.some((v) => v.key === chosen)) return chosen;
  }
  return autoMatch(values, r) ?? undefined;
}

/** Valeur lue dans une colonne de statut, de phase ou d'option, et ses correspondances. */
export interface ColumnValueChoice {
  /** Valeur lue (espaces de bord retirés ; une option multiple par valeur). */
  raw: string;
  /** Nombre de cellules (ou de valeurs d'options multiples) qui la portent. */
  count: number;
  /** Correspondance automatique (libellé ou clé identiques), sinon `null`. */
  automatic: string | null;
  /** Correspondance choisie par l'humain pour cette valeur (`''` = laisser vide), sinon `null`. */
  chosen: string | null;
  /** Valeur retenue (`resolveChoice`) : clé, `null` = laisser vide, `undefined` = inconnue (ligne en erreur). */
  resolved: string | null | undefined;
}

/**
 * Valeurs lues dans une colonne de choix, dans l'ordre de leur première apparition, avec leurs correspondances :
 * règle unique de l'import et des connecteurs (revue de la relance 1 de J, NOUVEAU-J-1 ; CH-31).
 */
export function columnValueChoices(
  cells: Iterable<string>,
  candidates: { key: string; label: string }[],
  opts: { multi: boolean; human?: Record<string, string> | undefined },
): ColumnValueChoice[] {
  const byRaw = new Map<string, ColumnValueChoice>();
  for (const cell of cells) {
    const text = cell.trim();
    if (!text) continue;
    for (const raw of opts.multi ? splitMulti(text) : [text]) {
      let choice = byRaw.get(raw);
      if (!choice) {
        const human = opts.human;
        const chosen = human && Object.prototype.hasOwnProperty.call(human, raw) ? human[raw]! : null;
        choice = { raw, count: 0, automatic: autoMatch(candidates, raw), chosen, resolved: resolveChoice(candidates, raw, human) };
        byRaw.set(raw, choice);
      }
      choice.count++;
    }
  }
  return [...byRaw.values()];
}

/** Découpe d'une cellule à valeurs multiples : `;`, `,`, `|` ou retour à la ligne. */
export function splitMulti(raw: string): string[] {
  return raw
    .split(/[;,|\n]/)
    .map((x) => x.trim())
    .filter((x) => x !== '');
}

export interface ConvertContext {
  /** Correspondances de valeurs choisies par l'humain pour ce champ. */
  valueMap?: Record<string, string> | undefined;
  /** Recherche d'un objet du projet par sa référence lisible (champs `reference`). */
  lookupRef?: ((ref: string) => { id: string; typeKey: string } | null) | undefined;
  /** Nom de la fiche pour une autre écriture d'une personne (D-319) ; absent : le nom reste tel que lu. */
  personName?: ((name: string) => string) | undefined;
}

export interface Converted {
  /** Valeur convertie ; `null` = vide. */
  value: FieldValue;
  display: string;
  error: string | null;
  /** Valeurs d'options non reconnues (pour proposer une correspondance). */
  unknown: string[];
}

/** Longueur maximale d'un titre lu dans un fichier (import, connecteurs). */
export const TITLE_MAX_LENGTH = 500;

/** Lecture d'une cellule vers une cible : valeur (`null` = vide), texte d'aperçu, motif du refus. */
export interface CellRead {
  value: FieldValue;
  display: string;
  error: string | null;
}

/**
 * Lecture d'une cellule vers une cible titre, référence, statut, phase ou champ : règle unique de l'import et des
 * connecteurs (CH-31, C-J-4). Titre borné ; statut et phase par leurs correspondances (`resolveChoice`, `''` choisi =
 * vide) ; champ par `convertCell`. Chaque appelant présente le motif à sa façon (colonne, invitation à choisir).
 */
export function readTargetCell(target: Pick<ImportTargetOption, 'kind' | 'label' | 'values'>, field: FieldDef | undefined, raw: string, ctx: ConvertContext = {}): CellRead {
  const trimmed = raw.trim();
  switch (target.kind) {
    case 'title': {
      const title = receivedTitle(raw);
      return title.length > TITLE_MAX_LENGTH
        ? { value: null, display: title, error: `Le titre dépasse ${TITLE_MAX_LENGTH} caractères.` }
        : { value: title || null, display: title, error: null };
    }
    case 'ref':
      return { value: trimmed || null, display: trimmed, error: null };
    case 'state':
    case 'phase': {
      if (!trimmed) return { value: null, display: '', error: null };
      const resolved = resolveChoice(target.values, trimmed, ctx.valueMap);
      if (resolved === undefined) {
        return { value: null, display: '', error: `${target.label} : valeur inconnue « ${trimmed} » (valeurs : ${target.values.map((v) => v.label).join(', ')}).` };
      }
      return { value: resolved, display: target.values.find((v) => v.key === resolved)?.label ?? '', error: null };
    }
    case 'field': {
      if (!field) return { value: null, display: '', error: `Champ inconnu : ${target.label}.` };
      const c = convertCell(field, raw, ctx);
      return { value: c.value, display: c.display, error: c.error };
    }
  }
}

/** Convertit une cellule selon la définition du champ. Une cellule vide donne `null`. */
export function convertCell(def: FieldDef, raw: string, ctx: ConvertContext = {}): Converted {
  const label = `« ${def.label} »`;
  const text = def.type === 'longtext' ? raw.replace(/\r\n?/g, '\n').replace(/^\s+|\s+$/g, '') : raw.trim();
  const ok = (value: FieldValue): Converted => {
    const n = normalizeFieldValue(def, value);
    if (n.issue) return { value: null, display: '', error: n.issue, unknown: [] };
    return { value: n.value, display: displayValue(def, n.value), error: null, unknown: [] };
  };
  const ko = (error: string, unknown: string[] = []): Converted => ({ value: null, display: '', error, unknown });
  if (text === '') return { value: null, display: '', error: null, unknown: [] };
  switch (def.type) {
    case 'text':
    case 'longtext':
    case 'url':
      return ok(text);
    case 'person':
      return ok(ctx.personName?.(text) ?? text);
    case 'number': {
      // « 40 % » ou « 12 jours » : l'unité du champ (D-595) se relit avec son nombre.
      const p = parseNumber(withoutUnit(def, text));
      return p.ok ? ok(p.value) : ko(`${label} : ${p.error}`);
    }
    case 'date': {
      const p = parseDate(text);
      return p.ok ? ok(p.value) : ko(`${label} : ${p.error}`);
    }
    case 'boolean': {
      const p = parseBoolean(text);
      return p.ok ? ok(p.value) : ko(`${label} : ${p.error}`);
    }
    case 'enum': {
      const options = def.options ?? [];
      const key = resolveChoice(options, text, ctx.valueMap);
      if (key === undefined) {
        return ko(`${label} : option inconnue « ${text} » (options : ${options.map((o) => o.label).join(', ')}).`, [text]);
      }
      return key === null ? { value: null, display: '', error: null, unknown: [] } : ok(key);
    }
    case 'multienum': {
      const options = def.options ?? [];
      const keys: string[] = [];
      const unknown: string[] = [];
      for (const part of splitMulti(text)) {
        const key = resolveChoice(options, part, ctx.valueMap);
        if (key === undefined) unknown.push(part);
        else if (key !== null) keys.push(key);
      }
      if (unknown.length) {
        return ko(`${label} : ${plural(unknown.length, 'option inconnue', 'options inconnues')} ${unknown.map((u) => `« ${u} »`).join(', ')} (options : ${options.map((o) => o.label).join(', ')}).`, unknown);
      }
      return keys.length ? ok(keys) : { value: null, display: '', error: null, unknown: [] };
    }
    case 'people':
      return ok([...new Set(splitNames(text).map((name) => ctx.personName?.(name) ?? name))]);
    case 'reference': {
      const found = ctx.lookupRef?.(text) ?? null;
      if (!found) return ko(`${label} : aucun élément de référence « ${text} » dans le projet.`);
      if (def.refType && found.typeKey !== def.refType) return ko(`${label} : « ${text} » n’est pas du type attendu.`);
      return { value: found.id, display: text.toUpperCase(), error: null, unknown: [] };
    }
    case 'references': {
      const refs = [...new Set(text.split(/[,;|\r\n]/).map((x) => x.trim()).filter(Boolean))];
      const ids: string[] = [];
      for (const ref of refs) {
        const found = ctx.lookupRef?.(ref) ?? null;
        if (!found) return ko(`${label} : aucun élément de référence « ${ref} » dans le projet.`);
        if (def.refType && found.typeKey !== def.refType) return ko(`${label} : « ${ref} » n’est pas du type attendu.`);
        ids.push(found.id);
      }
      const read = ok(ids);
      return read.error ? read : { ...read, display: refs.map((r) => r.toUpperCase()).join(', ') };
    }
    case 'file':
      return ko(`${label} : un fichier se joint depuis la fiche de l’élément, pas depuis un tableau.`);
  }
}
