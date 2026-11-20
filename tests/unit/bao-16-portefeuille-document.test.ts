/**
 * BAO-16, étape 2 (UC-21) — règle pure `portfolioPrintDocument` sur des lignes construites : montant non renseigné écrit
 * « — » (jamais 0), devise de chaque projet gardée, indicateur sans objet écrit avec sa raison, jalon non planifié dit.
 */
import { describe, expect, it } from 'vitest';
import type { PortfolioOverview, PortfolioProjectRow } from '../../src/core/contracts/api/portfolio';
import { portfolioPrintDocument } from '../../src/core/documents/portfolio-print';

const tabs = Object.fromEntries(['phase', 'nextMilestone', 'progress', 'overdue', 'blocked', 'pendingDecisions', 'risks', 'budget', 'dependencies', 'lastActivity'].map((k) => [k, 'cockpit'])) as PortfolioProjectRow['tabs'];
const row = (over: Partial<PortfolioProjectRow>): PortfolioProjectRow => ({
  projectId: 'p1',
  code: 'P1',
  name: 'Projet',
  status: 'active',
  methodKey: 'm',
  methodName: 'Méthode',
  methodVersion: '1.0.0',
  phase: { applicable: false, reason: 'Sans objet : la méthode n’a pas d’étapes.' },
  nextMilestone: { applicable: true, value: { label: 'Recette', date: null, late: false, item: null, source: 'item' } },
  progress: { applicable: true, value: { done: 0, counted: 0, ratio: null, byType: [] } },
  overdue: { applicable: true, value: [] },
  blocked: { applicable: false, reason: 'La méthode ne connaît pas d’état bloqué.' },
  pendingDecisions: { applicable: true, value: [] },
  risks: { applicable: false, reason: 'Sans objet : la méthode n’a pas de registre des risques.' },
  budget: { applicable: true, value: { currency: 'CHF', planned: null, committed: 250, actual: null, overrun: false, alerts: [] } },
  dependencyConflicts: 0,
  lastActivity: null,
  tabs,
  ...over,
});
const overview = (rows: PortfolioProjectRow[]): PortfolioOverview => ({ today: '2031-02-01', includeClosed: false, rows, totals: [], excluded: { count: 0, statuses: [] }, rules: ['Règle A'] });

describe('BAO-16 — indicateurs du portefeuille en document imprimable', () => {
  it('montant non renseigné : « — », jamais 0 ; montant renseigné : avec la devise du projet', () => {
    const r = row({});
    const doc = portfolioPrintDocument({ overview: overview([r]), rows: [r], footer: 'f' });
    const detail = doc.tables[1]!.rows[0]!;
    expect(detail.slice(5, 9)).toEqual(['—', '250 CHF', '—', 'Non']);
    expect(JSON.stringify(doc)).not.toMatch(/\b0 CHF/);
  });

  it('avancement sans objet de travail « — » ; jalon sans date « non planifié » ; sans objet avec sa raison, sans doublon', () => {
    const r = row({});
    const doc = portfolioPrintDocument({ overview: overview([r]), rows: [r], footer: 'f' });
    const priority = doc.tables[0]!.rows[0]!;
    expect(priority[2]).toBe('—');
    expect(priority[4]).toBe('Sans objet (La méthode ne connaît pas d’état bloqué.)');
    expect(priority[7]).toBe('Recette (non planifié)');
    expect(doc.tables[1]!.rows[0]![2]).toBe('Sans objet : la méthode n’a pas d’étapes.');
    expect(doc.orientation).toBe('landscape');
  });

  it('sous-titre : projets affichés sur retenus ; projets exclus par le filtre dits', () => {
    const a = row({ projectId: 'a', name: 'A', code: null });
    const b = row({ projectId: 'b', name: 'B', code: null });
    const ov = { ...overview([a, b]), excluded: { count: 2, statuses: ['closed' as const] } };
    expect(portfolioPrintDocument({ overview: ov, rows: [a], footer: 'f' }).subtitle).toBe('Situation au 01/02/2031 — 1 projet affiché sur 2 (actifs) ; 2 projets clôturés ou archivés exclus par le filtre');
    expect(portfolioPrintDocument({ overview: overview([a, b]), rows: [a, b], footer: 'f' }).subtitle).toBe('Situation au 01/02/2031 — 2 projets (actifs)');
  });
});
