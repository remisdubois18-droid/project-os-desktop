/**
 * Lecture CSV (UC-06) : séparateurs `;`, `,` et tabulation, champs entre guillemets (guillemets doublés, séparateurs
 * et retours à la ligne dans les champs), fins de ligne Windows, Unix ou Mac, lignes vides ignorées et comptées.
 * Chaque enregistrement garde le numéro de sa première ligne physique, pour des erreurs localisables.
 */
import type { ImportDelimiter } from '../contracts/api/imports';

export interface CsvRecord {
  /** Numéro de la première ligne physique de l'enregistrement (1 = première ligne du fichier). */
  line: number;
  cells: string[];
}

export interface CsvIssue {
  line: number;
  message: string;
}

export interface CsvParseResult {
  records: CsvRecord[];
  issues: CsvIssue[];
}

export const DELIMITER_LABELS: Record<ImportDelimiter, string> = { ';': 'point-virgule', ',': 'virgule', '\t': 'tabulation' };

/** Analyse complète du texte avec le séparateur donné. */
export function parseCsv(text: string, delimiter: ImportDelimiter): CsvParseResult {
  const records: CsvRecord[] = [];
  const issues: CsvIssue[] = [];
  let cells: string[] = [];
  let cell = '';
  let quoted = false; // à l'intérieur d'un champ entre guillemets
  let wasQuoted = false; // le champ courant a commencé par un guillemet
  let line = 1;
  let recordLine = 1;
  let quoteLine = 1;
  let i = 0;
  const n = text.length;

  const endCell = () => {
    cells.push(cell);
    cell = '';
    wasQuoted = false;
  };
  const endRecord = () => {
    endCell();
    records.push({ line: recordLine, cells });
    cells = [];
  };

  while (i < n) {
    const ch = text[i]!;
    if (quoted) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          cell += '"';
          i += 2;
          continue;
        }
        quoted = false;
        i++;
        continue;
      }
      if (ch === '\r' || ch === '\n') {
        // Retour à la ligne dans un champ : conservé sous la forme \n.
        cell += '\n';
        i += ch === '\r' && text[i + 1] === '\n' ? 2 : 1;
        line++;
        continue;
      }
      cell += ch;
      i++;
      continue;
    }
    if (ch === '"' && cell.trim() === '' && !wasQuoted) {
      // Guillemet ouvrant (éventuellement précédé d'espaces, ignorés).
      quoted = true;
      wasQuoted = true;
      quoteLine = line;
      cell = '';
      i++;
      continue;
    }
    if (ch === delimiter) {
      endCell();
      i++;
      continue;
    }
    if (ch === '\r' || ch === '\n') {
      endRecord();
      i += ch === '\r' && text[i + 1] === '\n' ? 2 : 1;
      line++;
      recordLine = line;
      continue;
    }
    // Caractère après un guillemet fermant (ex. `"abc"def`) : conservé tel quel, comme le font les tableurs.
    cell += ch;
    i++;
  }
  if (quoted) {
    issues.push({ line: quoteLine, message: `Guillemet ouvert à la ligne ${quoteLine} et jamais refermé : la fin du fichier a été lue comme une seule valeur.` });
  }
  if (cell !== '' || cells.length > 0 || wasQuoted) endRecord();
  return { records, issues };
}

/** Enregistrement vide : aucune cellule non blanche. */
export function isBlankRecord(r: CsvRecord): boolean {
  return r.cells.every((c) => c.trim() === '');
}

/**
 * Détecte le séparateur sur les premiers enregistrements : celui qui donne le plus souvent le même nombre de
 * colonnes (au moins deux). À égalité : point-virgule, puis tabulation, puis virgule (usage français).
 */
export function detectDelimiter(text: string): { delimiter: ImportDelimiter; confident: boolean } {
  const sample = text.slice(0, 64 * 1024);
  let best: { delimiter: ImportDelimiter; score: number; width: number } | null = null;
  for (const d of [';', '\t', ','] as ImportDelimiter[]) {
    const recs = parseCsv(sample, d).records.filter((r) => !isBlankRecord(r)).slice(0, 30);
    if (recs.length === 0) continue;
    const widths = new Map<number, number>();
    for (const r of recs) widths.set(r.cells.length, (widths.get(r.cells.length) ?? 0) + 1);
    const [width, count] = [...widths.entries()].sort((a, b) => b[1] - a[1] || b[0] - a[0])[0]!;
    if (width < 2) continue;
    const score = count / recs.length;
    if (!best || score > best.score || (score === best.score && width > best.width && best.delimiter !== ';')) best = { delimiter: d, score, width };
  }
  return best ? { delimiter: best.delimiter, confident: best.score >= 0.8 } : { delimiter: ';', confident: false };
}

export interface CsvTable {
  headers: string[];
  headerLine: number;
  rows: { line: number; cells: string[]; issue: string | null }[];
  emptyLines: number;
  issues: CsvIssue[];
}

/**
 * Tableau : première ligne non vide = en-têtes (vides → « Colonne N », doublons numérotés), lignes suivantes
 * complétées à la largeur des en-têtes. Une ligne plus large que l'en-tête dont les cellules en trop ne sont pas
 * vides est signalée (valeurs non attribuables à une colonne), jamais tronquée en silence.
 */
export function readTable(text: string, delimiter: ImportDelimiter): CsvTable {
  return tableFromRecords(parseCsv(text, delimiter));
}

/** Tableau à partir d'enregistrements déjà lus (CSV ou feuille de classeur). */
export function tableFromRecords(parsed: CsvParseResult): CsvTable {
  let emptyLines = 0;
  let header: CsvRecord | null = null;
  const rows: CsvTable['rows'] = [];
  for (const r of parsed.records) {
    if (isBlankRecord(r)) {
      emptyLines++;
      continue;
    }
    if (!header) {
      header = r;
      continue;
    }
    rows.push({ line: r.line, cells: r.cells, issue: null });
  }
  if (!header) return { headers: [], headerLine: 0, rows: [], emptyLines, issues: parsed.issues };
  // Les colonnes vides en fin d'en-tête (séparateur final) ne comptent pas.
  const rawHeaders = header.cells.map((h) => h.trim());
  while (rawHeaders.length > 1 && rawHeaders[rawHeaders.length - 1] === '') rawHeaders.pop();
  const seen = new Map<string, number>();
  const headers = rawHeaders.map((h, i) => {
    const base = h || `Colonne ${i + 1}`;
    const k = base.toLowerCase();
    const count = (seen.get(k) ?? 0) + 1;
    seen.set(k, count);
    return count > 1 ? `${base} (${count})` : base;
  });
  for (const r of rows) {
    const extra = r.cells.slice(headers.length).filter((c) => c.trim() !== '');
    if (extra.length) {
      r.issue = `Ligne ${r.line} : ${r.cells.length} valeurs pour ${headers.length} colonnes ; valeur(s) hors colonne : ${extra.map((c) => `« ${c.trim()} »`).join(', ')}.`;
    }
    r.cells = headers.map((_, i) => r.cells[i] ?? '');
  }
  return { headers, headerLine: header.line, rows, emptyLines, issues: parsed.issues };
}

/**
 * Échappe une valeur pour un CSV (séparateur donné) : guillemets si nécessaire, guillemets doublés. Une valeur qui
 * commence par `=`, `+`, `-`, `@`, une tabulation ou un retour chariot est préfixée d'une apostrophe, pour qu'un tableur
 * ne l'exécute pas comme une formule (même règle que `core/backup/csv.ts` ; contrôle des chevauchements, CH-05).
 */
export function csvCell(value: string, delimiter: ImportDelimiter = ';'): string {
  const text = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return /["\r\n]/.test(text) || text.includes(delimiter) || /^\s|\s$/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function toCsv(rows: string[][], delimiter: ImportDelimiter = ';'): string {
  return rows.map((r) => r.map((c) => csvCell(c, delimiter)).join(delimiter)).join('\r\n') + '\r\n';
}
