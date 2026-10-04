/**
 * MC18-COORD-4 : nombres des refus de l'import écrits de la même façon partout (espace fine insécable U+202F entre les
 * milliers, sans dépendre des données de langue du moteur) : lecture CSV, feuille XLSX et plan d'import.
 */
import { describe, expect, it } from 'vitest';
import { simpleMethod } from '../../src/core/methods/builtin';
import { findType } from '../../src/core/domain/method-model';
import { IMPORT_MAX_ROWS } from '../../src/core/contracts/api/imports';
import { buildPlan, formatCount, readSheet, readTable } from '../../src/core/imports';

describe('nombres des messages de l’import (MC18-COORD-4)', () => {
  it('formatCount : groupes de trois chiffres séparés par U+202F', () => {
    expect([0, 7, 999, 1000, 16_001, 200_000, 5_000_000, 1_234_567_890].map(formatCount)).toEqual(['0', '7', '999', '1 000', '16 001', '200 000', '5 000 000', '1 234 567 890']);
  });

  it('plan d’import au-delà de la limite de lignes : nombres groupés', () => {
    const rows = IMPORT_MAX_ROWS + 1;
    const table = readTable('Titre\n' + 'x\n'.repeat(rows), ';');
    const plan = buildPlan({ table, def: simpleMethod, type: findType(simpleMethod, 'action')!, existing: [], currentPhase: null, settings: {}, fileName: 'gros.csv' });
    expect(plan.problems).toContain(`Le fichier contient ${formatCount(rows)} lignes : la limite est de ${formatCount(IMPORT_MAX_ROWS)} par import.`);
    expect(plan.problems.join(' ')).toContain('5 001 lignes : la limite est de 5 000 par import.');
  });

  it('feuille XLSX trop grande : nombre groupé', () => {
    const three = '<worksheet><sheetData><row r="1"><c r="C1"><v>1</v></c></row><row r="2"><c r="A2"><v>2</v></c></row></sheetData></worksheet>';
    expect(() => readSheet(three, [], new Set(), false, { maxCells: 3 })).toThrow(/^Feuille trop grande : plus de 3 cellules/);
    let message = '';
    try {
      readSheet(`<worksheet><sheetData><row r="1"><c r="XFD1"><v>1</v></c></row></sheetData></worksheet>`, [], new Set(), false, { maxCells: 12_345 });
    } catch (e) {
      message = (e as Error).message;
    }
    expect(message).toMatch(/^Feuille trop grande : plus de 12 345 cellules à lire/);
  });
});
