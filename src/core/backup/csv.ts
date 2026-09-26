/**
 * Génération CSV (export du journal, UC-37). Séparateur `;` et BOM UTF-8 pour une ouverture directe
 * dans un tableur configuré en français. Les cellules commençant par `=`, `+`, `-`, `@`, tabulation ou
 * retour chariot sont préfixées d'une apostrophe pour neutraliser l'injection de formules.
 */
export const CSV_SEPARATOR = ';';
export const CSV_BOM = '﻿';

export function csvCell(value: unknown): string {
  let text = value === null || value === undefined ? '' : typeof value === 'string' ? value : typeof value === 'object' ? JSON.stringify(value) : String(value);
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return /[";\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function toCsv(header: string[], rows: unknown[][]): string {
  const lines = [header, ...rows].map((r) => r.map(csvCell).join(CSV_SEPARATOR));
  return `${CSV_BOM}${lines.join('\r\n')}\r\n`;
}
