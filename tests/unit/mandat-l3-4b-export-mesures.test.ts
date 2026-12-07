/**
 * MANDAT-AUTONOMIE, tranche l3-4b (D-288 ; suites de l3-3 et l3-4, complète L3.7-b) — document imprimable du tableau de bord
 * (`dashboardPrintDocument`, noyau pur) : sous le tableau « Avancement », les quatre mesures en indicateurs de comité
 * (`committeeIndicators`, la fonction unique), un tableau sans titre aux colonnes du diaporama (`DECK_INDICATOR_COLUMNS`, cellules
 * `committeeIndicatorCells`), puis les remarques. Recette du mandat : 1 j / 9 j, 2 j saisis → 50 %, 10 %, 2 j, 7 j.
 * Méthode sans charge : PDF et classeur identiques à l'octet à ceux d'avant (aucun indicateur passé, ou seulement les comptes).
 */
import { describe, expect, it } from 'vitest';
import type { FieldValues, Item } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { computeCockpit, computeProgressMeasures, MEASURE_DISTINCT_TEXT, MEASURE_TIMES_UNREAD_TEXT } from '../../src/core/domain/cockpit';
import { dashboardExportPlan, dashboardPrintDocument, DASHBOARD_REMARKS_COLUMN, type DashboardPrintInput } from '../../src/core/documents/dashboard-print';
import { printHtml } from '../../src/core/documents/print-html';
import { printWorkbook } from '../../src/core/documents/print-workbook';
import { withRecommendedFinance } from '../../src/core/finance';
import { resolveFinanceConfig } from '../../src/core/finance/config';
import { simpleMethod_1_3_0 as simpleMethod } from '../../src/core/methods/builtin';
import { committeeIndicatorCells, committeeIndicators, DECK_INDICATOR_COLUMNS, showsLoadIndicators } from '../../src/core/reports';
import { summarize, type TimeEntry } from '../../src/core/timesheets';

const TODAY = '2027-01-14';
const withLoad: MethodDefinition = withRecommendedFinance({ ...simpleMethod, key: 'test.l34b', version: '1.0.0' });
const noLoad: MethodDefinition = { ...simpleMethod, key: 'test.l34b-sans', version: '1.0.0' };
const workload = resolveFinanceConfig(withLoad).config!.workload!;

const item = (id: string, state: string, fields: FieldValues): Item =>
  ({ id, projectId: 'p', typeKey: 'action', ref: `A-${id}`, title: `Action ${id}`, state, fields, phase: null, origin: { kind: 'manual' }, createdAt: '', createdBy: '', updatedAt: '', updatedBy: '', rev: 1, deletedAt: null }) as Item;
const entry = (itemId: string, quantity: number): TimeEntry => ({ itemId, personId: 'claire', day: '2027-01-11', quantity, unit: 'j' });
const recette = () => [item('1', 'terminee', { charge: 1 }), item('2', 'a_faire', { charge: 9 })];

function input(def: MethodDefinition, items: Item[], extra: Partial<DashboardPrintInput> = {}): DashboardPrintInput {
  const plan = dashboardExportPlan({ def, moduleData: {}, overlay: null, methodVersion: def.version });
  return { projectName: 'Tablettes', projectCode: null, today: TODAY, projectActive: true, def, cockpit: computeCockpit(def, items, TODAY), items, cards: plan.cards, omitted: plan.omitted, footer: 'Produit par Project OS', ...extra };
}

/** Indicateurs tels que le serveur les fait (`exportDashboard`) : mesures du jour, comptes du tableau de bord. */
function indicatorsOf(def: MethodDefinition, items: Item[], entries: TimeEntry[] | null, readerPartial = false) {
  const times = entries === null ? null : summarize(def, workload, items, entries, []);
  return committeeIndicators({ asOf: TODAY, progress: computeCockpit(def, items, TODAY).progress, measures: computeProgressMeasures(def, items, times), readerPartial });
}

describe('mandat-l3-4b — quatre mesures dans l’export du tableau de bord (noyau)', () => {
  it('recette 1 j / 9 j, 2 j saisis : 50 %, 10 %, 2 j, 7 j ; tableau sans titre, puis remarques, juste après « Avancement »', () => {
    const items = recette();
    const set = indicatorsOf(withLoad, items, [entry('2', 2)]);
    const doc = dashboardPrintDocument(input(withLoad, items, { indicators: set }));
    const i = doc.tables.findIndex((t) => t.heading === 'Avancement');
    const table = doc.tables[i + 1]!;
    const remarks = doc.tables[i + 2]!;
    expect(table.heading).toBeUndefined();
    expect(table.columns).toEqual([...DECK_INDICATOR_COLUMNS]);
    expect(table.rows).toEqual(set.indicators.map(committeeIndicatorCells));
    const value = (label: string) => table.rows.find((r) => r[0] === label)![1];
    expect(value('Actions : éléments terminés')).toBe('50 % (1 sur 2)');
    expect(value('Part de la charge prévue portée par les actions terminées')).toBe('10 % (1 j sur 10 j prévus)');
    expect(value('Charge réalisée (temps saisis)')).toBe('2 j');
    expect(value('Reste à faire')).toBe('7 j');
    for (const r of table.rows) expect(r[3]).toBe('14/01/2027');
    expect(table.rows.find((r) => r[0] === 'Part de la charge prévue portée par les actions terminées')![5]).toBe('charge prévue des éléments du projet');
    expect(remarks.heading).toBeUndefined();
    expect(remarks.columns).toEqual([DASHBOARD_REMARKS_COLUMN]);
    expect(remarks.rows.at(-1)).toEqual([MEASURE_DISTINCT_TEXT]);
    // Titres des tableaux : ceux d'avant, dans le même ordre.
    const before = dashboardPrintDocument(input(withLoad, items));
    expect(doc.tables.filter((t) => t.heading).map((t) => t.heading)).toEqual(before.tables.map((t) => t.heading));
    expect(doc.tables).toHaveLength(before.tables.length + 2);
  });

  it('lecteur partiel (`readerPartial`) : sources « que votre compte lit » ; lecteur de tout le projet : « du projet »', () => {
    const items = recette();
    const sources = (partial: boolean) => dashboardPrintDocument(input(withLoad, items, { indicators: indicatorsOf(withLoad, items, [entry('2', 2)], partial) })).tables.flatMap((t) => (t.columns[5] === 'Sources' ? t.rows.map((r) => r[5]) : []));
    expect(sources(true).every((s) => s!.includes('que votre compte lit'))).toBe(true);
    expect(sources(false).every((s) => !s!.includes('que votre compte lit'))).toBe(true);
    expect(sources(false)).toContain('charge prévue des éléments du projet');
  });

  it('tableau « Temps » non lu : réalisé et reste « non disponibles » avec leur raison, jamais 0', () => {
    const items = recette();
    const doc = dashboardPrintDocument(input(withLoad, items, { indicators: indicatorsOf(withLoad, items, null) }));
    const rows = doc.tables.find((t) => t.columns[0] === 'Indicateur')!.rows;
    expect(rows.find((r) => r[0] === 'Charge réalisée (temps saisis)')![1]).toBe(MEASURE_TIMES_UNREAD_TEXT);
    expect(rows.find((r) => r[0] === 'Reste à faire')![1]).toBe(MEASURE_TIMES_UNREAD_TEXT);
  });

  it('méthode sans charge : PDF et classeur identiques à l’octet (aucun indicateur, ou seulement les comptes)', () => {
    const items = [item('1', 'terminee', {}), item('2', 'a_faire', {})];
    const set = indicatorsOf(noLoad, items, null);
    expect(showsLoadIndicators(set)).toBe(false);
    const without = dashboardPrintDocument(input(noLoad, items));
    const withSet = dashboardPrintDocument(input(noLoad, items, { indicators: set }));
    expect(printHtml(withSet)).toBe(printHtml(without));
    expect(JSON.stringify(printWorkbook(withSet, 'Tableau de bord').parts)).toBe(JSON.stringify(printWorkbook(without, 'Tableau de bord').parts));
    // Méthode qui suit la charge mais indicateurs non passés (encart masqué) : la forme d'avant aussi.
    expect(printHtml(dashboardPrintDocument(input(withLoad, recette())))).not.toContain(MEASURE_DISTINCT_TEXT);
  });

  it('prédicat unique `showsLoadIndicators` : vrai dès qu’une mesure de la charge est là (le diaporama et l’export suivent la même règle)', () => {
    expect(showsLoadIndicators(null)).toBe(false);
    expect(showsLoadIndicators(indicatorsOf(withLoad, recette(), null))).toBe(true);
  });
});
