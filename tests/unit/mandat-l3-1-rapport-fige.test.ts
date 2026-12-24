/**
 * MANDAT-AUTONOMIE, tranche l3-1 (D-288) — noyau pur du rapport d'un point.
 * - S07-b : un jalon glissé de deux semaines (lundi au lundi) se lit « +10 jours de travail » dans l'onglet « Références »
 *   (`workdayGap` sur le calendrier de l'équipe) **et** dans le rapport ; une fermeture de l'équipe compte de même des deux côtés.
 * - L3.8-b : les valeurs figées d'un point ne gardent aucun nom ; relues, elles sont réduites aux éléments et aux sections que le
 *   lecteur lit ; une prochaine action illisible n'est jamais remplacée par une autre.
 * - L3.8-g, L3.8-h : le contexte d'un point ne lit rien du jour ; sans valeurs figées, les parties du jour restent « à compléter ».
 * - Relecture du 2026-12-07, R1 : un auteur qui ne lisait qu'une partie du projet laisse « à compléter » les parties qu'il ne
 *   pouvait pas voir entières ; R5 : aucun nom gardé, donc ni « retards du responsable » ni colonne « Responsable » dans le
 *   diaporama d'un point ; tableau des retards « à compléter » quand la liste l'est.
 */
import { describe, expect, it } from 'vitest';
import { reportFrozenSchema, type ReportFrozen, type ReportSnapshotItem } from '../../src/core/contracts/api/reports';
import type { Item } from '../../src/core/contracts/entities';
import { workdayGap } from '../../src/core/domain/workday-spans';
import { calendarFor } from '../../src/core/domain/workcal-resolve';
import { renderCommunication, standardCommunication } from '../../src/core/communications';
import {
  AUTHOR_PARTIAL_SCOPE,
  baselineGapLines,
  buildReportFrozen,
  frozenBaselineGaps,
  gapLinesOf,
  HISTORY_INCOMPLETE,
  pointCommunicationContext,
  pointDeckInput,
  readableFrozen,
  reportDeckSlides,
} from '../../src/core/reports';
import { simpleMethod } from '../../src/core/methods/builtin';
import { withRecommendedRisks } from '../../src/core/risks';

const team = calendarFor(null, { team: null, people: [], project: null }).calendar;
const comparison = (baseline: string, current: string) => ({
  baseline: { number: 1 } as never,
  milestones: [{ phaseKey: 'p1', label: 'Recette', baseline, current, days: 14 }],
  changed: [{ id: 'a', ref: 'A-1', title: 'Livrer', changes: [{ field: 'due', label: 'Échéance', baseline, current, days: 14 }] }],
});

describe('mandat-l3-1 — S07-b : même écart dans « Références » et dans le rapport', () => {
  it('deux semaines du lundi au vendredi : +10 jours de travail des deux côtés (et non « +14 jours » au rapport)', () => {
    const screen = workdayGap(team, '2026-11-30', '2026-12-14');
    expect(screen).toBe(10);
    const lines = baselineGapLines(comparison('2026-11-30', '2026-12-14'), new Set(['a']), team);
    expect(lines).toEqual([
      'Jalon « Recette » : du 30/11/2026 au 14/12/2026 (+10 jours de travail), référence n° 1',
      'Échéance : A-1 — Livrer, du 30/11/2026 au 14/12/2026 (+10 jours de travail), référence n° 1',
    ]);
    expect(lines.join(' ')).not.toContain('14 jours');
  });

  it('équipe fermée un jour de la période : le même compte des deux côtés (9)', () => {
    const closed = calendarFor(null, {
      team: { rhythm: null, closed: [{ from: '2026-12-08', to: '2026-12-08', part: 'day' }], worked: [], alsaceMoselle: false, holidaysOff: [] } as never,
      people: [],
      project: null,
    }).calendar;
    const screen = workdayGap(closed, '2026-11-30', '2026-12-14');
    expect(screen).toBe(9);
    expect(baselineGapLines(comparison('2026-11-30', '2026-12-14'), new Set(['a']), closed)[0]).toContain(`(+${screen} jours de travail)`);
  });

  it('élément illisible pour le lecteur : sa ligne est retirée ; le jalon reste ; repli « jours du calendrier » dit seulement s’il reste une ligne', () => {
    const g = frozenBaselineGaps(comparison('2026-11-30', '2026-12-14'), null);
    expect(g.unit).toBe('calendar');
    expect(gapLinesOf(g, new Set())).toHaveLength(2);
    expect(gapLinesOf({ unit: 'calendar', lines: g.lines.filter((l) => l.id !== null) }, new Set())).toEqual([]);
  });
});

const item = (id: string, typeKey: string, state: string, fields: Record<string, unknown>, title = `Titre ${id}`): Item =>
  ({ id, projectId: 'p', typeKey, ref: id.toUpperCase(), seq: 1, title, state, fields, phase: null, origin: 'manual', createdAt: '', createdBy: 'Camille', updatedAt: '', updatedBy: 'Camille', rev: 1, deletedAt: null }) as unknown as Item;

describe('mandat-l3-1 — L3.8-b : valeurs figées au jour du point', () => {
  const items = [
    item('a1', 'action', 'a_faire', { echeance: '2026-11-10', responsable: 'Zed Secret' }, 'Relancer le fournisseur'),
    item('a2', 'action', 'terminee', {}),
    item('d1', 'decision', 'a_instruire', { date_decision: '2026-11-25' }, 'Choisir l’hébergeur'),
  ];
  const frozen = buildReportFrozen(simpleMethod, items, {
    reportDate: '2026-11-19',
    phase: 'Réalisation',
    risks: [{ id: 'd1', ref: 'R-1', title: 'Risque lu', level: 'Fort', score: 9 }],
    baselineGaps: frozenBaselineGaps(comparison('2026-11-30', '2026-12-14'), team),
  });

  it('retards au jour du point, décisions attendues, aucun nom gardé', () => {
    expect(frozen.asOf).toBe('2026-11-19');
    expect(frozen.overdue.map((e) => e.ref)).toEqual(['A1']);
    expect(frozen.pendingDecisions.map((e) => e.ref)).toEqual(['D1']);
    // Tranche l3-5 (D-290 Q13) : le responsable d'un retard est gardé ; aucun autre nom.
    expect(frozen.overdue.map((e) => e.assignee)).toEqual(['Zed Secret']);
    expect(JSON.stringify({ ...frozen, overdue: [] })).not.toContain('Zed');
  });

  it('relecture : éléments, risques et écarts supprimés depuis retirés ; section non demandée absente ; prochaine action supprimée absente', () => {
    const r = readableFrozen(frozen, new Set(['a2']), { risks: true, baseline: true }, []);
    expect(r.overdue).toEqual([]);
    expect(r.pendingDecisions).toEqual([]);
    expect(r.nextAction).toBeNull();
    expect(r.risks).toEqual([]);
    expect(r.baselineGaps!.lines.map((l) => l.id)).toEqual([null]);
    const noSections = readableFrozen(frozen, new Set(['a1', 'a2', 'd1']), { risks: false, baseline: false }, []);
    expect(noSections.risks).toBeNull();
    expect(noSections.baselineGaps).toBeNull();
    expect(noSections.nextAction?.ref).toBe('A1');
  });

  it('contexte du point : date et retards du jour du point ; risques figés ; rien du jour', () => {
    const snapshot: ReportSnapshotItem[] = [
      { id: 'a1', ref: 'A1', title: 'Relancer le fournisseur', typeKey: 'action', category: 'todo', due: '2026-11-10' },
      { id: 'a2', ref: 'A2', title: 'Titre a2', typeKey: 'action', category: 'done', due: null },
    ];
    const ctx = pointCommunicationContext({ base: { projectName: 'Alpha', calendarOf: () => team }, reportDate: '2026-11-19', frozen, snapshot, report: null });
    expect(ctx.date).toEqual({ kind: 'text', value: '19/11/2026' });
    expect(ctx.phase).toEqual({ kind: 'text', value: 'Réalisation' });
    // Tranche l3-5 : le nom figé du responsable est dit ; ses jours de travail sont ceux de l'équipe (calendrier donné).
    expect(ctx.retards).toMatchObject({ items: ['A1 — Relancer le fournisseur (échéance 10/11/2026, 6 jours de travail de retard ; responsable : Zed Secret)'] }); // 11 novembre férié
    expect(ctx.avancement).toEqual({ kind: 'text', value: '50 % (1 élément terminé sur 2)' });
    expect(ctx.risques).toMatchObject({ items: ['R-1 — Risque lu (niveau : Fort)'] });
  });

  it('D-570 : la mention « opportunité » est gardée et relue ; un point enregistré sans elle se lit comme avant', () => {
    const chance = { id: 'd2', ref: 'R-2', title: 'Subvention possible', level: null, score: 16 };
    const stored = { ...frozen, risks: [...frozen.risks!, { ...chance, opportunity: true as const }] };
    const rebuilt = buildReportFrozen(simpleMethod, items, { reportDate: '2026-11-19', phase: null, risks: stored.risks, baselineGaps: null });
    expect(rebuilt.risks).toEqual(stored.risks);
    const lines = (f: ReportFrozen) => {
      const read = readableFrozen(reportFrozenSchema.parse(JSON.parse(JSON.stringify(f))), new Set(['d1', 'd2']), { risks: true, baseline: true }, []);
      const v = pointCommunicationContext({ base: { projectName: 'Alpha' }, reportDate: '2026-11-19', frozen: read, snapshot: [], report: null }).risques!;
      return v.kind === 'list' ? v.items : null;
    };
    expect(lines(stored)).toEqual(['R-1 — Risque lu (niveau : Fort)', 'Opportunité : R-2 — Subvention possible']);
    expect(lines({ ...stored, risks: [...frozen.risks!, chance] })).toEqual(['R-2 — Subvention possible', 'R-1 — Risque lu (niveau : Fort)']);
  });
});

describe('mandat-l3-1 — L3.8-h : historique incomplet', () => {
  it('sans valeurs figées : les parties du jour restent « à compléter », la mention est rendue dans les écarts', () => {
    const ctx = pointCommunicationContext({
      base: { projectName: 'Alpha' },
      reportDate: '2026-11-01',
      frozen: null,
      snapshot: [],
      report: { weather: '☀ Bon (point du 01/11/2026)', weatherNote: null, since: null, sinceEmpty: '', gaps: [HISTORY_INCOMPLETE] },
    });
    for (const name of ['phase', 'avancement', 'retards', 'blocages', 'decisions_attendues', 'prochaine_action', 'prochaine_reunion', 'risques']) {
      const v = ctx[name]!;
      expect(v.kind === 'list' ? v.items : v.kind === 'text' ? v.value : v.sections, name).toBeNull();
    }
    const text = renderCommunication(standardCommunication('rapport_comite')!, ctx, 'text').body;
    expect(text).toContain(HISTORY_INCOMPLETE);
    expect(text).not.toContain('Aucun élément en retard.');
    expect(text).not.toContain('Aucune décision en attente.');
    expect(ctx.date).toEqual({ kind: 'text', value: '01/11/2026' });
  });

  it('valeurs figées présentes : rien n’est mis « à compléter » (témoin)', () => {
    const empty: ReportFrozen = { asOf: '2026-11-01', phase: null, progressTypes: [], overdue: [], blocked: [], pendingDecisions: [], nextAction: null, nextMeeting: null, risks: null, baselineGaps: null, incompleteParts: [] };
    const ctx = pointCommunicationContext({ base: { projectName: 'Alpha' }, reportDate: '2026-11-01', frozen: empty, snapshot: [], report: null });
    expect(ctx.retards).toMatchObject({ items: [], empty: 'Aucun élément en retard.' });
  });
});

describe('mandat-l3-1 — relecture R1 : point ancien dont l’auteur ne lisait qu’une partie du projet', () => {
  const method = withRecommendedRisks(simpleMethod);

  it('contexte du point : parties limitées « à compléter », jamais « Aucune décision en attente. »', () => {
    const items = [item('a1', 'action', 'a_faire', { echeance: '2026-11-10' }, 'Relancer le fournisseur')];
    const built = buildReportFrozen(method, items, { reportDate: '2026-11-19', phase: null, risks: [], baselineGaps: null });
    expect(built.incompleteParts).toEqual([]);
    const frozen: ReportFrozen = { ...built, incompleteParts: ['progress', 'overdue', 'blocked', 'pendingDecisions', 'nextMeeting', 'risks'] };
    const snapshot: ReportSnapshotItem[] = [{ id: 'a1', ref: 'A1', title: 'Relancer le fournisseur', typeKey: 'action', category: 'todo', due: '2026-11-10' }];
    const ctx = pointCommunicationContext({ base: { projectName: 'Alpha' }, reportDate: '2026-11-19', frozen, snapshot, report: { weather: 'x', weatherNote: null, since: null, sinceEmpty: '', gaps: [AUTHOR_PARTIAL_SCOPE] } });
    for (const name of ['decisions_attendues', 'risques', 'retards', 'blocages', 'avancement']) {
      const v = ctx[name]!;
      expect(v.kind === 'list' ? v.items : v.kind === 'text' ? v.value : v.sections, name).toBeNull();
    }
    expect(ctx.prochaine_action).toMatchObject({ value: expect.stringContaining('Relancer le fournisseur') });
    const text = renderCommunication(standardCommunication('rapport_comite')!, ctx, 'text').body;
    for (const t of ['Aucune décision en attente.', 'Aucun risque ouvert.', 'Aucun élément en retard.']) expect(text, t).not.toContain(t);
    expect(text).toContain(AUTHOR_PARTIAL_SCOPE);
  });
});

describe('mandat-l3-1 — relecture R5 : aucun nom dans le rapport d’un point', () => {
  const items = [item('a1', 'action', 'a_faire', { echeance: '2026-11-10', responsable: 'Zed Secret' }, 'Relancer le fournisseur')];
  const frozen = buildReportFrozen(simpleMethod, items, { reportDate: '2026-11-19', phase: null, risks: null, baselineGaps: null });
  const snapshot: ReportSnapshotItem[] = [{ id: 'a1', ref: 'A1', title: 'Relancer le fournisseur', typeKey: 'action', category: 'todo', due: '2026-11-10' }];
  // Tranche l3-5 (D-290 Q13) : les points créés depuis gardent le responsable de leurs retards (essais mandat-l3-5-responsable) ; ces
  // attentes valent désormais pour un point plus ancien, sans ce nom (comportement d'avant gardé, S31).
  const ancien = { ...frozen, progressExcluded: undefined, overdue: frozen.overdue.map(({ assignee: _a, ...e }) => e) };

  it('« retards du responsable » à compléter, même si une personne est choisie (jamais « Aucun élément en retard pour … »)', () => {
    const ctx = pointCommunicationContext({ base: { projectName: 'Alpha', assignee: 'Zed Secret' }, reportDate: '2026-11-19', frozen: ancien, snapshot, report: null });
    expect(ctx.retards_responsable).toMatchObject({ kind: 'list', items: null });
  });

  it('diaporama d’un point : tableau des retards sans colonne « Responsable » ; liste limitée ou point sans valeurs : « à compléter »', () => {
    const ctx = pointCommunicationContext({ base: { projectName: 'Alpha' }, reportDate: '2026-11-19', frozen: ancien, snapshot, report: null });
    const table = reportDeckSlides({ projectLabel: 'Alpha', reportDate: '2026-11-19', context: ctx, ...pointDeckInput(ancien, snapshot, null) }).find((s) => s.title === 'Retards')!;
    expect(table).toMatchObject({ kind: 'table', columns: ['Réf.', 'Titre', 'Échéance'] });
    expect(table.kind === 'table' && table.rows.every((r) => r.length === 3)).toBe(true);
    for (const f of [null, { ...frozen, incompleteParts: ['overdue' as const] }]) {
      const slide = reportDeckSlides({ projectLabel: 'Alpha', reportDate: '2026-11-19', context: ctx, ...pointDeckInput(f, snapshot, null) }).find((s) => s.title === 'Retards')!;
      expect(slide).toEqual({ kind: 'bullets', title: 'Retards', items: ['à compléter'] });
    }
  });
});
