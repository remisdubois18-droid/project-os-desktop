/**
 * Écriture CSV unique (`src/core/domain/csv.ts`) : formules neutralisées, nombres intacts, aller-retour d'un fichier
 * d'échange (relecture par `readCsvCell`, revue indépendante de la vague 6, NOUVEAU-6).
 */
import { describe, expect, it } from 'vitest';
import { csvCell, csvLines, csvVerbatim, readCsvCell, toCsv } from '../../src/core/domain/csv';
import { parseCsv } from '../../src/core/imports/csv';

describe('écriture CSV', () => {
  it('un nombre, même négatif, n’est jamais préfixé ; un texte qui commence comme une formule l’est', () => {
    expect(csvCell(-5)).toBe('-5');
    expect(csvCell(1234.5)).toBe('1234.5');
    expect(csvCell('-5')).toBe("'-5");
    expect(csvCell('=SOMME(A1)')).toBe("'=SOMME(A1)");
    expect(csvCell(Number.NaN)).toBe('NaN');
  });

  it('aller-retour : chaque valeur relue est identique à la valeur écrite', () => {
    const values = ['-5', '=1+1', '+33 1 23', '@cmd', '\tcaché', "'déjà apostrophe", 'dit "oui"', 'a;b', ' marge ', 'l1\nl2', 'Été', ''];
    const text = csvLines([values]);
    const cells = parseCsv(text, ';').records[0]!.cells.map(readCsvCell);
    expect(cells).toEqual(values);
  });

  it('relecture : seule l’apostrophe ajoutée devant un début de formule est retirée', () => {
    expect(readCsvCell("'-5")).toBe('-5');
    expect(readCsvCell("'abc")).toBe("'abc");
    expect(readCsvCell('-5')).toBe('-5');
  });

  it('fichier complet : BOM, en-tête et lignes', () => {
    expect(toCsv(['A', 'B'], [[-1, 'x']])).toBe('﻿A;B\r\n-1;x\r\n');
  });
});

describe('cellule conservée d’un fichier d’un autre outil (revue C-J-6)', () => {
  it('réécrite à l’identique, sans apostrophe, avec les guillemets nécessaires', () => {
    expect(csvCell(csvVerbatim('-1,5'))).toBe('-1,5');
    expect(csvCell(csvVerbatim('+33 6 12 34 56 78'))).toBe('+33 6 12 34 56 78');
    expect(csvCell(csvVerbatim('=SOMME(A1:A3)'))).toBe('=SOMME(A1:A3)');
    expect(csvCell(csvVerbatim('a;b'))).toBe('"a;b"');
    expect(csvLines([[csvVerbatim('-1,5'), '-1,5']])).toBe("-1,5;'-1,5\r\n");
  });
});

