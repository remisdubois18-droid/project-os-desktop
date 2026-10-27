/**
 * CORR-DATES-IMPORT (D-47) : la règle JJ/MM/AAAA est gardée ; une colonne de dates à barre oblique lisible dans les
 * deux sens reçoit un avertissement non bloquant dans l'aperçu (jamais sur AAAA-MM-JJ ni sur des jours > 12).
 */
import { describe, expect, it } from 'vitest';
import { simpleMethod } from '../../src/core/methods/builtin';
import { findType } from '../../src/core/domain/method-model';
import { isAmbiguousSlashDate, parseDate } from '../../src/core/domain/values';
import { buildPlan, readTable } from '../../src/core/imports';

const action = findType(simpleMethod, 'action')!;
const plan = (csv: string) => buildPlan({ table: readTable(csv, ';'), def: simpleMethod, type: action, existing: [], currentPhase: null, settings: {}, fileName: 'export.csv' });
const dateWarnings = (p: ReturnType<typeof plan>) => p.rows.flatMap((r) => r.warningDetails.filter((w) => w.message.startsWith('Dates lues jour/mois/année')));

describe('isAmbiguousSlashDate', () => {
  it('vrai seulement si jour et mois ≤ 12 et différents, avec barre oblique', () => {
    expect(isAmbiguousSlashDate('10/09/2026')).toBe(true);
    expect(isAmbiguousSlashDate(' 1/2/2026 ')).toBe(true);
    expect(isAmbiguousSlashDate('10/10/2026')).toBe(false);
    expect(isAmbiguousSlashDate('13/09/2026')).toBe(false);
    expect(isAmbiguousSlashDate('09/13/2026')).toBe(false);
    expect(isAmbiguousSlashDate('2026-09-10')).toBe(false);
    expect(isAmbiguousSlashDate('2026/09/10')).toBe(false);
    expect(isAmbiguousSlashDate('10.09.2026')).toBe(false);
    expect(isAmbiguousSlashDate('')).toBe(false);
  });
  it('parseDate est inchangée : 10/09/2026 = 10 septembre', () => {
    expect(parseDate('10/09/2026')).toEqual({ ok: true, value: '2026-09-10' });
  });
});

describe('avertissement des dates ambiguës dans le plan d’import', () => {
  it('colonne ambiguë : avertissement sur les lignes concernées, avec compte et exemple', () => {
    const p = plan('Titre;Échéance\nA;10/09/2026\nB;25/09/2026\nC;03/04/2026\nD;');
    const w = dateWarnings(p);
    expect(w).toHaveLength(2);
    expect(w[0]!.message).toContain('2 dates');
    expect(w[0]!.message).toContain('« 10/09/2026 » = 10 septembre');
    expect(w[0]!.message).toContain('AAAA-MM-JJ');
    expect(p.rows[0]!.warnings.some((m) => m.startsWith('Dates lues jour/mois/année'))).toBe(true);
    expect(p.rows[1]!.warningDetails).toHaveLength(0);
    expect(p.problems).toEqual([]);
    expect(p.rows[0]!.status).toBe('create');
    expect(p.rows[0]!.cells.find((c) => c.raw === '10/09/2026')!.display).toContain('2026');
  });
  it('colonne non ambiguë (jours > 12) : rien', () => {
    expect(dateWarnings(plan('Titre;Échéance\nA;25/09/2026\nB;13/01/2026\nC;10/10/2026'))).toEqual([]);
  });
  it('AAAA-MM-JJ : rien', () => {
    expect(dateWarnings(plan('Titre;Échéance\nA;2026-09-10\nB;2026-01-02'))).toEqual([]);
  });
});
