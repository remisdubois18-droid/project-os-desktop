/**
 * Registre unique des décisions (audit du 2026-12-11, FUN-07, D-317) : règles pures du registre (tri, filtres, sources, mise en
 * forme des jalons et des visas) et retrait de la vue de liste « Décisions » de la méthode quand l'onglet du registre est là.
 */
import { describe, expect, it } from 'vitest';
import type { MilestoneDecision } from '../../src/core/contracts/entities';
import {
  decisionSources,
  filterDecisions,
  isDecisionListView,
  milestoneDecisionEntries,
  sortDecisions,
  visaDecisionEntry,
  type DecisionEntry,
} from '../../src/core/decisions';
import { simpleMethod } from '../../src/core/methods/builtin/simple';
import { blankMethod } from '../../src/core/methods/builtin/blank';
import type { ProjectTab } from '../../src/renderer/features/types';
import { projectNavGroups } from '../../src/renderer/features/projects/projectNavAdapter';
import { decisionsAvailable } from '../../src/renderer/features/decisions';

const entry = (over: Partial<DecisionEntry> & { key: string }): DecisionEntry => ({
  source: 'item',
  sourceLabel: 'Décision',
  projectIds: ['p1'],
  date: null,
  at: null,
  ref: null,
  title: over.key,
  outcome: 'taken',
  outcomeLabel: 'Prise',
  decidedBy: null,
  reason: null,
  reserves: null,
  meetings: [],
  target: null,
  ...over,
});

describe('tri du registre', () => {
  it('à prendre sans date d’abord, puis du plus récent au plus ancien (jour, horodatage, référence), enfin les prises sans date', () => {
    const sorted = sortDecisions([
      entry({ key: 'f', date: null, outcome: 'taken' }),
      entry({ key: 'a', date: '2026-01-10', ref: 'D-2' }),
      entry({ key: 'b', date: null, ref: 'D-9', outcome: 'pending' }),
      entry({ key: 'c', date: '2026-03-01', at: '2026-03-01T08:00:00Z' }),
      entry({ key: 'd', date: '2026-03-01', at: '2026-03-01T17:00:00Z' }),
      entry({ key: 'e', date: '2026-01-10', ref: 'D-10' }),
    ]);
    expect(sorted.map((e) => e.key)).toEqual(['b', 'd', 'c', 'a', 'e', 'f']);
  });
});

describe('filtres du registre', () => {
  const all = [
    entry({ key: 'item:1', ref: 'D-1', title: 'Retenir l’hébergeur', date: '2026-11-20', reason: 'Coût', decidedBy: 'Élodie', meetings: [{ id: 'm', ref: 'R-3', title: 'COPIL n° 3' }] }),
    entry({ key: 'milestone:1', source: 'milestone', sourceLabel: 'Jalon', title: 'Jalon « Cadrage »', date: '2026-10-01', outcome: 'reserves', reserves: 'Planning à revoir' }),
    entry({ key: 'visa:1', source: 'visa', sourceLabel: 'Visa de document', title: 'Visa de « Cahier »', date: null, outcome: 'refused', projectIds: ['p2'] }),
    entry({ key: 'arbitrage:1', source: 'arbitrage', sourceLabel: 'Arbitrage de portefeuille', title: 'Gel du lot 2', projectIds: [] }),
  ];
  const keys = (f: Parameters<typeof filterDecisions>[1]) => filterDecisions(all, f).map((e) => e.key);

  it('texte sans accents ni casse, sur le titre, le pourquoi, les réserves, le décideur et la réunion', () => {
    expect(keys({ text: 'HEBERGEUR' })).toEqual(['item:1']);
    expect(keys({ text: 'elodie' })).toEqual(['item:1']);
    expect(keys({ text: 'copil' })).toEqual(['item:1']);
    expect(keys({ text: 'planning revoir' })).toEqual(['milestone:1']);
    expect(keys({ text: '' })).toHaveLength(4);
  });

  it('origine, issue, projet, période (une décision non datée sort dès qu’une borne est posée) et réunion', () => {
    expect(keys({ sources: ['milestone', 'visa'] })).toEqual(['milestone:1', 'visa:1']);
    expect(keys({ outcomes: ['refused'] })).toEqual(['visa:1']);
    expect(keys({ projectId: 'p2' })).toEqual(['visa:1']);
    expect(keys({ from: '2026-11-01' })).toEqual(['item:1']);
    expect(keys({ to: '2026-10-31' })).toEqual(['milestone:1']);
    expect(keys({ inMeeting: true })).toEqual(['item:1']);
  });

  it('sources proposées au filtre, dans l’ordre d’apparition', () => {
    expect(decisionSources(all)).toEqual([
      { key: 'item', label: 'Décisions' },
      { key: 'milestone', label: 'Jalons et points de validation' },
      { key: 'visa', label: 'Visa de document' },
      { key: 'arbitrage', label: 'Arbitrage de portefeuille' },
    ]);
  });
});

describe('mise en forme des sources', () => {
  it('décisions de jalon, de point et de clôture : lieu en toutes lettres, issue, motif et réserves', () => {
    const def = simpleMethod;
    const phase = def.phases[0];
    const base: MilestoneDecision = { id: 'm1', projectId: 'p1', phaseKey: phase?.key ?? null, kind: 'approved_with_reserves', comment: '  ', reserves: 'Recette partielle', checks: [], decidedBy: 'Lou', decidedAt: '2026-12-01T10:00:00.000Z' };
    const [withReserves, closure] = milestoneDecisionEntries(def, 'p1', [base, { ...base, id: 'm2', phaseKey: null, kind: 'rejected', comment: 'Budget dépassé', reserves: null }]);
    expect(withReserves).toMatchObject({ key: 'milestone:m1', outcome: 'reserves', outcomeLabel: 'Validé avec réserves', reason: null, reserves: 'Recette partielle', decidedBy: 'Lou' });
    expect(withReserves!.date).toMatch(/^2026-12-0[12]$/);
    expect(closure).toMatchObject({ sourceLabel: 'Clôture', title: 'Clôture du projet', outcome: 'refused', reason: 'Budget dépassé' });
    // D-332 : la ligne s'ouvre sur la décision elle-même (repère), la clôture dans « Fiche projet ».
    expect(withReserves!.target).toEqual({ kind: 'tab', tab: phase ? 'phases' : 'sheet', anchor: 'milestone:m1' });
    expect(closure!.target).toEqual({ kind: 'tab', tab: 'sheet', anchor: 'milestone:m2' });
    const [atPhase] = milestoneDecisionEntries(def, 'p1', [{ ...base, id: 'm3', phaseKey: 'etude' }]);
    expect(atPhase!.target).toEqual({ kind: 'tab', tab: 'phases', anchor: 'milestone:m3' });
  });

  it('visa : le motif d’un avis « avec réserves » devient les réserves ; date déclarée d’un visa reçu prioritaire', () => {
    const v = { reviewerId: 'r1', projectId: 'p1', documentId: 'd1', documentRef: 'DOC-1', documentTitle: 'Cahier', version: 2, reviewerName: 'Lucie', reason: 'Dater l’annexe', givenAt: '2026-12-10T09:00:00.000Z', receivedOn: '2026-12-08' };
    expect(visaDecisionEntry({ ...v, verdict: 'favorable_with_reserves' })).toMatchObject({ outcome: 'reserves', reserves: 'Dater l’annexe', reason: null, date: '2026-12-08', title: 'Visa de « Cahier » (version 2)', target: { kind: 'item', itemId: 'd1' } });
    expect(visaDecisionEntry({ ...v, verdict: 'unfavorable', receivedOn: null })).toMatchObject({ outcome: 'refused', outcomeLabel: 'Défavorable', reason: 'Dater l’annexe', reserves: null });
  });
});

describe('un seul écran pour les décisions', () => {
  const tab = (key: string): ProjectTab => ({ key, label: key, order: 0, group: 'pilotage', isAvailable: () => true, render: () => null });
  const viewKeys = (moduleTabs: ProjectTab[]) =>
    projectNavGroups({ def: simpleMethod, items: [], moduleTabs, baselines: false, proposals: false, copy: false })
      .flatMap((g) => g.tabs)
      .map((t) => t.key);

  it('la vue de liste « Décisions » de la méthode est retirée quand l’onglet du registre est là, et seulement alors', () => {
    const decisionsView = simpleMethod.views.find((v) => v.key === 'decisions')!;
    expect(isDecisionListView(simpleMethod, decisionsView)).toBe(true);
    expect(simpleMethod.views.filter((v) => v.key !== 'decisions').some((v) => isDecisionListView(simpleMethod, v))).toBe(false);
    expect(viewKeys([])).toContain('view:decisions');
    const withRegister = viewKeys([tab('decisions')]);
    expect(withRegister).not.toContain('view:decisions');
    expect(withRegister).toContain('tab:decisions');
    expect(withRegister).toContain('view:actions');
  });

  it('onglet du registre : présent si la méthode a des décisions, des étapes ou des documents', () => {
    expect(decisionsAvailable(simpleMethod)).toBe(true);
    expect(decisionsAvailable(blankMethod)).toBe(blankMethod.phases.length > 0 || blankMethod.objectTypes.some((t) => t.traits.includes('decision') || t.traits.includes('document')));
  });
});
