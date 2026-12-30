/**
 * Correspondances de colonnes enregistrées par **nom d'en-tête** (UC-06, P4a) : logique pure.
 * Une correspondance mémorise « nom de colonne normalisé → cible » ; l'appliquer à un autre fichier convertit les noms
 * en `settings.mapping` par index. Un en-tête enregistré absent du fichier, un en-tête nouveau, une cible qui n'existe
 * plus dans la méthode sont **signalés, jamais devinés** : la colonne reste non importée. Aucune règle propre à une
 * organisation ; `buildPlan` n'est pas modifié (il reçoit le tableau par index, comme avant).
 */
import type { ImportSettings } from '../contracts/api/imports';
import { legacyLabelKey, normalizeLabel } from './convert';

export interface SavedMappingEntry {
  /** Nom d'en-tête normalisé (sans accents ni casse, espaces réduits). */
  header: string;
  target: string;
}

/** Entrées à enregistrer d'après les colonnes affichées : les colonnes ignorées (`''`) sont mémorisées aussi (choix explicite). */
export function entriesFromColumns(columns: { header: string; target: string }[]): SavedMappingEntry[] {
  const seen = new Set<string>();
  const out: SavedMappingEntry[] = [];
  for (const c of columns) {
    const header = normalizeLabel(c.header);
    if (!header || seen.has(header)) continue; // en-tête vide ou en double : non mémorisé (l'application le signale)
    seen.add(header);
    out.push({ header, target: c.target });
  }
  return out;
}

export interface AppliedSavedMapping {
  /** Cible de chaque colonne du fichier, par index (`''` : non importée). */
  mapping: string[];
  /** En-têtes enregistrés (avec cible) introuvables dans le fichier : la donnée n'est pas alimentée. */
  missing: string[];
  /** En-têtes du fichier absents de la correspondance enregistrée : non importés, à choisir à la main. */
  added: string[];
  /** En-têtes du fichier présents plusieurs fois : seule la première colonne est appliquée. */
  duplicates: string[];
  /** Cibles enregistrées qui n'existent plus pour ce type (champ retiré de la méthode) : colonne non importée. */
  invalidTargets: string[];
}

/** Applique une correspondance enregistrée aux en-têtes d'un fichier. `validTargets` : clés des cibles du type. */
export function applySavedMapping(entries: readonly SavedMappingEntry[], headers: readonly string[], validTargets: readonly string[]): AppliedSavedMapping {
  const byHeader = new Map(entries.map((e) => [e.header, e.target]));
  const valid = new Set(validTargets);
  const used = new Set<string>();
  const seen = new Set<string>();
  const matched = new Set<string>(); // en-têtes enregistrés retrouvés (clé de l'entrée, selon la règle actuelle ou l'ancienne)
  const mapping: string[] = [];
  const added: string[] = [];
  const duplicates: string[] = [];
  const invalidTargets: string[] = [];
  for (const raw of headers) {
    const key = normalizeLabel(raw);
    if (key && seen.has(key)) {
      duplicates.push(raw);
      mapping.push('');
      continue;
    }
    if (key) seen.add(key);
    let entryKey = key;
    let target = key ? byHeader.get(key) : undefined;
    if (key && target === undefined) {
      // Entrée mémorisée avant AUD-4 : en-tête normalisé selon l'ancienne règle (a-z0-9), sans migration.
      const legacy = legacyLabelKey(raw);
      if (legacy && byHeader.has(legacy)) {
        entryKey = legacy;
        target = byHeader.get(legacy);
      }
    }
    if (target !== undefined) matched.add(entryKey);
    if (target === undefined) {
      added.push(raw);
      mapping.push('');
    } else if (target === '') {
      mapping.push('');
    } else if (!valid.has(target)) {
      invalidTargets.push(target);
      mapping.push('');
    } else if (used.has(target)) {
      mapping.push(''); // une cible n'est alimentée que par une colonne
    } else {
      used.add(target);
      mapping.push(target);
    }
  }
  const missing = entries.filter((e) => e.target !== '' && !seen.has(e.header) && !matched.has(e.header)).map((e) => e.header);
  return { mapping, missing, added, duplicates, invalidTargets };
}

export interface SavedMappingSource {
  valueMappings: NonNullable<ImportSettings['valueMappings']>;
  sheet: string | null;
  encoding: ImportSettings['encoding'] | null;
  delimiter: ImportSettings['delimiter'] | null;
}

/**
 * Réglages de lecture choisis à l'enregistrement (feuille, encodage, séparateur) : seuls ceux qui avaient été choisis
 * explicitement (pas `auto`) sont repris. Ils sont appliqués **avant** de lire les en-têtes, puisqu'ils les déterminent.
 */
export function savedSourceSettings(saved: SavedMappingSource): ImportSettings {
  const out: ImportSettings = {};
  if (saved.encoding && saved.encoding !== 'auto') out.encoding = saved.encoding;
  if (saved.delimiter && saved.delimiter !== 'auto') out.delimiter = saved.delimiter;
  if (saved.sheet) out.sheet = saved.sheet;
  return out;
}

/**
 * Réglages de lecture utilisables sur ce classeur (D-1317) : la feuille enregistrée n'y est plus (onglet « Janvier » devenu « Février »),
 * la feuille ouverte sert à sa place et l'écart est dit. Les colonnes, elles, se retrouvent toujours par leur nom.
 */
export function readableSource(reading: ImportSettings, source: { sheets: readonly string[]; sheet: string | null }): { reading: ImportSettings; warnings: string[] } {
  if (reading.sheet === undefined || source.sheet === null || source.sheets.includes(reading.sheet)) return { reading, warnings: [] };
  return { reading: { ...reading, sheet: source.sheet }, warnings: [`La feuille « ${reading.sheet} » n’est pas dans ce classeur : la feuille « ${source.sheet} » est lue à sa place. Vérifiez que c’est la bonne.`] };
}

/** Paramètres d'aperçu complets : réglages de lecture, correspondance par index, correspondances de valeurs enregistrées. */
export function settingsFromSaved(saved: SavedMappingSource, applied: AppliedSavedMapping): ImportSettings {
  const settings: ImportSettings = { ...savedSourceSettings(saved), mapping: applied.mapping };
  if (Object.keys(saved.valueMappings).length) settings.valueMappings = saved.valueMappings;
  return settings;
}

/** Texte français des écarts signalés après l'application (vide si la correspondance s'applique sans écart). */
export function appliedWarnings(a: AppliedSavedMapping): string[] {
  const out: string[] = [];
  if (a.missing.length) out.push(`Colonnes enregistrées absentes du fichier (rien n’alimentera ces données) : ${a.missing.map((h) => `« ${h} »`).join(', ')}.`);
  if (a.added.length) out.push(`Colonnes nouvelles, non importées tant que vous ne choisissez pas leur destination : ${a.added.map((h) => `« ${h} »`).join(', ')}.`);
  if (a.duplicates.length) out.push(`En-têtes en double (seule la première colonne est appliquée) : ${a.duplicates.map((h) => `« ${h} »`).join(', ')}.`);
  if (a.invalidTargets.length) out.push(`Destinations enregistrées qui n’existent plus dans la méthode du projet : ${a.invalidTargets.join(', ')}.`);
  return out;
}
