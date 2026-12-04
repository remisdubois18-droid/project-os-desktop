/**
 * FINITIONS-D280 F3, point 3 (BAO-7-D16 ; UC-21, UC-15) — colonne « Météo » juste après « Projet » dans « Détails par projet » de l'export du
 * portefeuille (un seul `PrintDocument` pour le PDF et le classeur) : mots de `weatherText` ; « — » sans point, sans lecture ou au-delà de la borne.
 */
import { describe, expect, it } from 'vitest';
import type { PortfolioOverview, PortfolioProjectRow } from '../../src/core/contracts/api/portfolio';
import { portfolioPrintDocument } from '../../src/core/documents/portfolio-print';
import { weatherText } from '../../src/core/reports/weather';

const tabs = Object.fromEntries(['phase', 'nextMilestone', 'progress', 'overdue', 'blocked', 'pendingDecisions', 'risks', 'budget', 'dependencies', 'lastActivity'].map((k) => [k, 'cockpit'])) as PortfolioProjectRow['tabs'];
const row = (projectId: string, name: string): PortfolioProjectRow => ({
  projectId,
  code: null,
  name,
  status: 'active',
  methodKey: 'm',
  methodName: 'Méthode',
  methodVersion: '1.0.0',
  phase: { applicable: false, reason: 'Sans objet : la méthode n’a pas d’étapes.' },
  nextMilestone: { applicable: true, value: null },
  progress: { applicable: true, value: { done: 0, counted: 0, ratio: null, byType: [] } },
  overdue: { applicable: true, value: [] },
  blocked: { applicable: true, value: [] },
  pendingDecisions: { applicable: true, value: [] },
  risks: { applicable: false, reason: 'Sans objet.' },
  budget: { applicable: false, reason: 'Sans objet.' },
  dependencyConflicts: 0,
  lastActivity: null,
  tabs,
}) as unknown as PortfolioProjectRow;
const rows = [row('a', 'Alpha'), row('b', 'Beta'), row('c', 'Gamma')];
const overview: PortfolioOverview = { today: '2031-02-01', includeClosed: false, rows, totals: [], excluded: { count: 0, statuses: [] }, rules: [] } as unknown as PortfolioOverview;

describe('F3 point 3 : colonne « Météo » de l’export du portefeuille', () => {
  it('juste après « Projet », dans « Détails par projet » seulement ; mots de weatherText ; « — » sans point', () => {
    const doc = portfolioPrintDocument({ overview, rows, footer: 'f', weather: new Map([['a', 'watch'], ['c', 'bad']]) });
    const detail = doc.tables[1]!;
    expect(detail.heading).toBe('Détails par projet');
    expect(detail.columns.slice(0, 3)).toEqual(['Projet', 'Météo', 'Méthode']);
    expect(detail.rows.map((r) => r.slice(0, 2))).toEqual([['Alpha', weatherText('watch')], ['Beta', '—'], ['Gamma', weatherText('bad')]]);
    expect(weatherText('watch')).toBe('⛅ À surveiller');
    for (const r of detail.rows) expect(r).toHaveLength(detail.columns.length);
    // Les autres tableaux n'ont pas de colonne « Météo ».
    expect(doc.tables.filter((t) => t.columns.includes('Météo')).map((t) => t.heading)).toEqual(['Détails par projet']);
  });

  it('sans météo lue (droit refusé, ou rien passé) : « — » partout, sans point final', () => {
    for (const weather of [undefined, null, new Map()]) {
      const doc = portfolioPrintDocument({ overview, rows, footer: 'f', ...(weather !== undefined ? { weather } : {}) });
      expect(doc.tables[1]!.rows.map((r) => r[1])).toEqual(['—', '—', '—']);
    }
  });
});
