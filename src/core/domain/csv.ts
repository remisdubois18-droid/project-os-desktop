/**
 * Écriture CSV partagée — une seule règle d'échappement pour tout le produit (export du journal UC-37, compte rendu
 * d'import UC-06 ; contrôle des chevauchements, CH-05). Séparateur `;` par défaut et BOM UTF-8 pour une ouverture
 * directe dans un tableur configuré en français. Une valeur qui commence par `=`, `+`, `-`, `@`, une tabulation ou un
 * retour chariot est préfixée d'une apostrophe, pour qu'un tableur ne l'exécute pas comme une formule. Une valeur qui
 * contient un guillemet, un retour à la ligne ou le séparateur, ou qui commence ou finit par un espace, est mise entre
 * guillemets (guillemets doublés).
 */
export const CSV_SEPARATOR = ';';
export const CSV_BOM = '﻿';

export function csvCell(value: unknown, delimiter: string = CSV_SEPARATOR): string {
  let text = value === null || value === undefined ? '' : typeof value === 'string' ? value : typeof value === 'object' ? JSON.stringify(value) : String(value);
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return /["\r\n]/.test(text) || text.includes(delimiter) || /^\s|\s$/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/** Lignes CSV sans BOM, fins de ligne Windows (la dernière ligne comprise). */
export function csvLines(rows: unknown[][], delimiter: string = CSV_SEPARATOR): string {
  return rows.map((r) => r.map((c) => csvCell(c, delimiter)).join(delimiter)).join('\r\n') + '\r\n';
}

/** Fichier CSV complet : BOM, en-tête puis lignes, séparateur `;`. */
export function toCsv(header: string[], rows: unknown[][]): string {
  return CSV_BOM + csvLines([header, ...rows]);
}
