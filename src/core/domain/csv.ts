/**
 * Écriture CSV partagée — une seule règle d'échappement pour tout le produit (export du journal UC-37, compte rendu
 * d'import UC-06 ; contrôle des chevauchements, CH-05). Séparateur `;` par défaut et BOM UTF-8 pour une ouverture
 * directe dans un tableur configuré en français. Une valeur qui commence par `=`, `+`, `-`, `@`, une tabulation ou un
 * retour chariot est préfixée d'une apostrophe, pour qu'un tableur ne l'exécute pas comme une formule. Une valeur qui
 * contient un guillemet, un retour à la ligne ou le séparateur, ou qui commence ou finit par un espace, est mise entre
 * guillemets (guillemets doublés). Une cellule conservée telle quelle d'un fichier d'un autre outil (`csvVerbatim`)
 * n'est jamais préfixée : ce contenu est celui de l'utilisateur, pas une valeur produite par Project OS (revue du
 * moment C de J, C-J-6).
 */
export const CSV_SEPARATOR = ';';
export const CSV_BOM = '﻿';

/** Caractères qui font d'une cellule une formule pour un tableur. */
const FORMULA_START = /^[=+\-@\t\r]/;

/** Cellule d'un fichier d'un autre outil, à réécrire à l'identique (aucune apostrophe ajoutée ; guillemets si nécessaire). */
export class CsvVerbatim {
  constructor(readonly text: string) {}
}

export const csvVerbatim = (text: string): CsvVerbatim => new CsvVerbatim(text);

export function csvCell(value: unknown, delimiter: string = CSV_SEPARATOR): string {
  const verbatim = value instanceof CsvVerbatim;
  let text =
    value instanceof CsvVerbatim
      ? value.text
      : value === null || value === undefined
        ? ''
        : typeof value === 'string'
          ? value
          : typeof value === 'object'
            ? JSON.stringify(value)
            : String(value);
  // Un nombre n'est jamais une formule : « -5 » reste un nombre pour le tableur et pour la relecture.
  const isNumber = typeof value === 'number' && Number.isFinite(value);
  if (!verbatim && !isNumber && FORMULA_START.test(text)) text = `'${text}`;
  return /["\r\n]/.test(text) || text.includes(delimiter) || /^\s|\s$/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/**
 * Relecture d'une cellule écrite par `csvCell` : l'apostrophe ajoutée devant `=`, `+`, `-`, `@`, une tabulation ou un
 * retour chariot est retirée, pour retrouver la valeur d'origine (aller-retour d'un fichier d'échange). Une apostrophe
 * suivie d'un autre caractère est conservée. Limite (convention des tableurs) : une valeur qui commence elle-même par une
 * apostrophe suivie de l'un de ces caractères perd cette apostrophe.
 */
export function readCsvCell(text: string): string {
  return text.startsWith("'") && FORMULA_START.test(text.slice(1)) ? text.slice(1) : text;
}

/** Lignes CSV sans BOM, fins de ligne Windows (la dernière ligne comprise). */
export function csvLines(rows: unknown[][], delimiter: string = CSV_SEPARATOR): string {
  return rows.map((r) => r.map((c) => csvCell(c, delimiter)).join(delimiter)).join('\r\n') + '\r\n';
}

/** Fichier CSV complet : BOM, en-tête puis lignes, séparateur `;`. */
export function toCsv(header: string[], rows: unknown[][]): string {
  return CSV_BOM + csvLines([header, ...rows]);
}
