/**
 * Lecture CSV en temps linéaire (EC-57, constat MC15-R-5) : un champ non guillemeté rempli de guillemets ne doit plus
 * geler la lecture, et le résultat reste exactement celui de la lecture d'avant la correction (aucune donnée corrigée
 * en silence). La lecture d'avant est recopiée ici telle quelle comme référence, pour les petites entrées seulement.
 */
import { describe, expect, it } from 'vitest';
import type { ImportDelimiter } from '../../src/core/contracts/api/imports';
import { parseCsv, type CsvParseResult, type CsvRecord, type CsvIssue } from '../../src/core/imports/csv';

/** Lecture d'avant EC-57 (`src/core/imports/csv.ts` à `08d1f92`), quadratique sur les guillemets d'un champ non guillemeté. */
function parseCsvAvantEC57(text: string, delimiter: ImportDelimiter, opts: { raw?: boolean } = {}): CsvParseResult {
  const records: CsvRecord[] = [];
  const issues: CsvIssue[] = [];
  let cells: string[] = [];
  let cell = '';
  let quoted = false;
  let wasQuoted = false;
  let line = 1;
  let recordLine = 1;
  let quoteLine = 1;
  let i = 0;
  let recordStart = 0;
  const n = text.length;
  const endCell = () => {
    cells.push(cell);
    cell = '';
    wasQuoted = false;
  };
  const endRecord = (end: string) => {
    endCell();
    records.push(opts.raw ? { line: recordLine, cells, raw: text.slice(recordStart, i), end } : { line: recordLine, cells });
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
      const end = ch === '\r' && text[i + 1] === '\n' ? '\r\n' : ch;
      endRecord(end);
      i += end.length;
      recordStart = i;
      line++;
      recordLine = line;
      continue;
    }
    cell += ch;
    i++;
  }
  if (quoted) {
    issues.push({ line: quoteLine, message: `Guillemet ouvert à la ligne ${quoteLine} et jamais refermé : la fin du fichier a été lue comme une seule valeur.` });
  }
  if (cell !== '' || cells.length > 0 || wasQuoted) endRecord('');
  return { records, issues };
}

/** Générateur pseudo-aléatoire déterministe (mulberry32) : mêmes entrées à chaque passage. */
function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Morceaux choisis pour piéger la règle du guillemet ouvrant : blancs de toutes sortes (espace, tabulation,
// insécable, BOM, séparateurs Unicode), faux blancs que `trim` garde (U+180E, U+200B), guillemets simples et doublés,
// séparateurs, fins de ligne des trois systèmes. Écrits en échappements : aucun caractère invisible dans ce fichier.
const PIECES = ['a', '\u00e9', '"', '""', ' ', '\t', '\u00a0', '\ufeff', '\u2028', '\u3000', '\v', '\u180e', '\u200b', ';', ',', '\n', '\r', '\r\n', 'x"y', '" '];
const DELIMITERS: ImportDelimiter[] = [';', ',', '\t'];

describe('lecture CSV en temps linéaire (EC-57)', () => {
  it('donne exactement le résultat de la lecture d’avant sur 6 000 entrées piégées (trois séparateurs, texte exact ou non)', () => {
    const next = rng(57);
    let compared = 0;
    for (let k = 0; k < 6000; k++) {
      const parts: string[] = [];
      const len = Math.floor(next() * 24);
      for (let j = 0; j < len; j++) parts.push(PIECES[Math.floor(next() * PIECES.length)]!);
      const text = parts.join('');
      const delimiter = DELIMITERS[k % DELIMITERS.length]!;
      const raw = k % 2 === 0;
      expect(parseCsv(text, delimiter, { raw }), JSON.stringify({ text, delimiter, raw })).toEqual(parseCsvAvantEC57(text, delimiter, { raw }));
      compared++;
    }
    expect(compared).toBe(6000);
  });

  it('garde les cas connus : blancs avant le guillemet ouvrant ignorés, guillemet au milieu d’un champ conservé', () => {
    expect(parseCsv(' \u00a0"a;b";c', ';').records[0]!.cells).toEqual(['a;b', 'c']);
    expect(parseCsv('x"y;"z"', ';').records[0]!.cells).toEqual(['x"y', 'z']);
    expect(parseCsv('"abc"def;g', ';').records[0]!.cells).toEqual(['abcdef', 'g']);
    expect(parseCsv('a"', ';').records[0]!.cells).toEqual(['a"']);
    // Faux blancs : `trim` ne les retire pas, le guillemet qui les suit n'ouvre donc pas un champ entre guillemets.
    expect(parseCsv('\u180e"a;b"', ';').records[0]!.cells).toEqual(['\u180e"a', 'b"']);
    expect(parseCsv('\u200b"a"', ';').records[0]!.cells).toEqual(['\u200b"a"']);
  });

  it('lit en moins de 4 s des fichiers piégés d’environ 1 Mo (la lecture d’avant prenait 23,5 s pour 320 Ko)', () => {
    const traps: [string, string][] = [
      ['un champ non guillemeté suivi d’un million de guillemets', 'a' + '"'.repeat(1_000_000)],
      ['« x" » répété 500 000 fois', 'x"'.repeat(500_000)],
      ['des blancs puis un guillemet au milieu de chaque champ', ('   b" ;').repeat(140_000)],
    ];
    for (const [label, text] of traps) {
      const start = performance.now();
      // Borne de cellules par enregistrement levée explicitement (MC18-M-5, IMP-2) : le troisième piège en compte 140 001,
      // et seul le temps de lecture est mesuré ici.
      const result = parseCsv(text, ';', { maxRecordCells: Number.POSITIVE_INFINITY });
      const ms = performance.now() - start;
      expect(ms, `${label} : ${Math.round(ms)} ms`).toBeLessThan(4000);
      expect(result.records.length).toBe(1);
    }
    // Le contenu n'est ni tronqué ni corrigé : le champ piégé est rendu tel quel.
    expect(parseCsv('a' + '"'.repeat(1000), ';').records[0]!.cells[0]).toBe('a' + '"'.repeat(1000));
  });
});
