/**
 * Tableau lu borné (EC-58, constat MC16-EC57-1) : chaque ligne est complétée à la largeur de l'en-tête, la mémoire
 * croissait comme lignes × colonnes (un CSV de 128 Ko arrêtait le processus sous Electron). Au-delà des bornes, le
 * fichier est refusé avec un message, avant toute complétion ; en deçà, rien ne change. Doublons d'en-tête : noms
 * toujours distincts (MC16-EC57-5). Suite de la revue d'EC-58 : borne de colonnes alignée sur les 500 correspondances du
 * contrat d'import (MC16-EC58-4), message propre à tout tableau (MC16-EC58-5), garde du coût de la numérotation
 * (MC16-EC58-3), lecture bornée en nombre d'enregistrements (`maxRecords`, MC16-EC58-1).
 */
import { describe, expect, it } from 'vitest';
import { PosError } from '../../src/core/contracts/errors';
import { parseCsv, readTable, tableFromRecords, TABLE_MAX_CELLS, TABLE_MAX_COLUMNS } from '../../src/core/imports/csv';
import { importSettingsSchema } from '../../src/core/contracts/api/imports';

function refusal(text: string): PosError {
  try {
    readTable(text, ';');
  } catch (e) {
    if (PosError.is(e)) return e;
    throw e;
  }
  throw new Error('le tableau aurait dû être refusé');
}

describe('tableau lu borné (EC-58)', () => {
  it('refuse vite, sans compléter les lignes, le CSV de 128 Ko qui épuisait la mémoire', () => {
    // En-tête de 16 000 colonnes non vides, puis des lignes d'une seule valeur.
    const wide = 'a;'.repeat(16_000) + 'a\n' + 'x\n'.repeat(48_000);
    expect(wide.length).toBeLessThan(140 * 1024);
    const start = performance.now();
    const e = refusal(wide);
    expect(performance.now() - start).toBeLessThan(2000);
    expect(e.code).toBe('VALIDATION');
    expect(e.message).toContain('16\u202f001 colonnes : la limite est de 500.');
    expect(e.message).toContain('Pour un fichier CSV, vérifiez le séparateur ; sinon, retirez les colonnes inutiles.');
    // Largeur permise mais trop de lignes pour elle : refus par le nombre de cellules.
    const tall = Array.from({ length: TABLE_MAX_COLUMNS }, (_, i) => `c${i}`).join(';') + '\n' + 'x\n'.repeat(60_000);
    const e2 = refusal(tall);
    expect(e2.code).toBe('VALIDATION');
    expect(e2.message).toContain('60\u202f000 lignes de 500 colonnes, soit plus de 5\u202f000\u202f000 cellules');
  });

  it('lit sans changement un tableau à la limite exacte (500 colonnes × 10 000 lignes) et refuse juste au-dessus', () => {
    const header = Array.from({ length: TABLE_MAX_COLUMNS }, (_, i) => `c${i}`).join(';');
    const rows = TABLE_MAX_CELLS / TABLE_MAX_COLUMNS;
    const table = readTable(header + '\n' + 'x;y\n'.repeat(rows), ';');
    expect(table.headers).toHaveLength(TABLE_MAX_COLUMNS);
    expect(table.rows).toHaveLength(rows);
    expect(table.rows[0]!.cells.slice(0, 3)).toEqual(['x', 'y', '']);
    expect(refusal(header + '\n' + 'x\n'.repeat(rows + 1)).code).toBe('VALIDATION');
    // Colonnes vides en fin d'en-tête (séparateur final) : non comptées, comme avant.
    expect(readTable('a;b' + ';'.repeat(5000) + '\n1;2\n', ';').headers).toEqual(['a', 'b']);
  });

  it('donne des noms d’en-tête toujours distincts (sans casse), dans l’ordre des colonnes', () => {
    expect(readTable('a;a;a\n', ';').headers).toEqual(['a', 'a (2)', 'a (3)']);
    expect(readTable('a;a;a (2)\n', ';').headers).toEqual(['a', 'a (2)', 'a (2) (2)']);
    expect(readTable('a;a (2);a\n', ';').headers).toEqual(['a', 'a (2)', 'a (3)']);
    expect(readTable('A;a;;Colonne 3\n', ';').headers).toEqual(['A', 'a (2)', 'Colonne 3', 'Colonne 3 (2)']);
    const many = readTable(Array.from({ length: TABLE_MAX_COLUMNS }, () => 'x').join(';') + '\n', ';').headers;
    expect(new Set(many.map((h) => h.toLowerCase())).size).toBe(TABLE_MAX_COLUMNS);
  });

  it('garde un coût borné pour des en-têtes identiques nombreux et longs (MC16-EC58-3)', () => {
    // Enregistrements construits directement : seule la numérotation des en-têtes est mesurée, pas la lecture du texte.
    // Noms de moins de 16 383 caractères : au-delà, le hachage des chaînes de V8 ralentit tout (MC17-EC58-2).
    const name = 'n'.repeat(12_000);
    const records = [{ line: 1, cells: Array.from({ length: TABLE_MAX_COLUMNS }, () => name) }];
    const start = performance.now();
    const headers = tableFromRecords({ records, issues: [] }).headers;
    expect(performance.now() - start).toBeLessThan(1000);
    expect(new Set(headers.map((h) => h.toLowerCase())).size).toBe(TABLE_MAX_COLUMNS);
    expect(headers[TABLE_MAX_COLUMNS - 1]).toBe(`${name} (${TABLE_MAX_COLUMNS})`);
  });

  it('arrête la lecture après `maxRecords` enregistrements et le signale (`truncated`), sans rien couper en silence', () => {
    expect(parseCsv('a\nb\nc\n', ';', { maxRecords: 2 })).toMatchObject({ records: [{ cells: ['a'] }, { cells: ['b'] }], truncated: true });
    // Borne atteinte en fin de texte : rien ne reste, pas de signal.
    expect(parseCsv('a\nb\nc\n', ';', { maxRecords: 3 }).truncated).toBeUndefined();
    expect(parseCsv('a\nb\nc', ';', { maxRecords: 3 }).truncated).toBeUndefined();
    expect(parseCsv('a\nb\nc', ';', { maxRecords: 2 }).truncated).toBe(true);
    // Sans borne : lecture complète, comme avant.
    expect(parseCsv('a\nb\nc\n', ';').records).toHaveLength(3);
    const table = readTable('titre\n' + 'x\n'.repeat(10), ';', { maxRecords: 5 });
    expect(table).toMatchObject({ headers: ['titre'], truncated: true });
    expect(table.rows).toHaveLength(4);
    // Le CSV de la revue d'EC-58 (9,5 Mo, une colonne, 5 millions de lignes) : lecture arrêtée vite, en mémoire bornée.
    const huge = 'titre\n' + 'x\n'.repeat(4_999_999);
    const start = performance.now();
    const bounded = readTable(huge, ';', { maxRecords: 20_001 });
    expect(performance.now() - start).toBeLessThan(2000);
    expect(bounded.truncated).toBe(true);
    expect(bounded.rows).toHaveLength(20_000);
  });

  it('borne de colonnes égale à la limite des correspondances du contrat d’import (MC17-EC58-3)', () => {
    // Chaque colonne lue peut recevoir une correspondance : la borne ne doit jamais dépasser ce que le contrat accepte.
    expect(importSettingsSchema.safeParse({ mapping: Array.from({ length: TABLE_MAX_COLUMNS }, () => '') }).success).toBe(true);
    expect(importSettingsSchema.safeParse({ mapping: Array.from({ length: TABLE_MAX_COLUMNS + 1 }, () => '') }).success).toBe(false);
  });
});
