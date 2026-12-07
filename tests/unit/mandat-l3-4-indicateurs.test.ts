/**
 * MANDAT-AUTONOMIE, tranche l3-4 (D-288 ; L3.7-b, L3.8-d, S31, L2bis-B9) — noyau pur.
 * - L3.7-b : `committeeIndicators`, seule mise en indicateurs de comité des mesures de l'encart « Avancement » (valeur, unité, date
 *   d'arrêté, règle, exclusions, sources lisibles) ; donnée absente dite, jamais 0 ; lecteur partiel dit ; auteur partiel « à compléter ».
 * - Valeurs figées : mesures de la charge et pièces gardées par `buildReportFrozen` (schéma du contrat), réduites au lecteur par
 *   `readableFrozen` (mesures tues à qui ne lit pas chaque élément, pièces non lues retirées).
 * - L2bis-B9 et diaporama d'un point : options de `reportDeckSlides` (retards inconnus, colonne « Responsable », décisions figées
 *   reliées, indicateurs, pièces) composées par `pointDeckInput` ; plus aucune adaptation après coup par le titre.
 * - Fichiers Word et PDF : `pointAnnexBlocks` (indicateurs et pièces à la suite du texte).
 */
import { describe, expect, it } from 'vitest';
import { buildCommunicationContext } from '../../src/core/communications/context';
import { reportFrozenSchema, type ReportFrozen, type ReportFrozenMeasures, type ReportSnapshotItem } from '../../src/core/contracts/api/reports';
import type { Item } from '../../src/core/contracts/entities';
import { computeProgressMeasures, type TypeProgress } from '../../src/core/domain/cockpit';
import { WBS_NO_LOAD_TEXT } from '../../src/core/domain/wbs-rollup';
import {
  buildReportFrozen,
  committeeIndicatorLine,
  committeeIndicators,
  INDICATOR_AUTHOR_PARTIAL,
  INDICATOR_MEASURES_NOT_KEPT,
  INDICATOR_MEASURES_WITHHELD,
  frozenCockpit,
  pieceLines,
  pointAnnexBlocks,
  pointDeckInput,
  pointIndicators,
  readableFrozen,
  readableSnapshot,
  reportDeckSlides,
} from '../../src/core/reports';
import { unknownRemainingText } from '../../src/core/timesheets';
import { pilotageSimpleMethod } from '../fixtures/example-methods';

const actions: TypeProgress = { typeKey: 'action', label: 'Actions', done: 1, open: 1, cancelled: 0, total: 2, ratio: 0.5 } as TypeProgress;
const loadMeasures: ReportFrozenMeasures = {
  unit: 'j',
  scope: 'actions',
  loadShare: { status: 'ok', ratio: 0.1, doneLoad: 1, plannedLoad: 10 },
  unloaded: 0,
  actual: { status: 'ok', value: 0, noTimes: true },
  remaining: { status: 'ok', value: 9, unknown: 0 },
  notes: [],
};

describe('mandat-l3-4 — L3.7-b : indicateurs de comité (fonction unique)', () => {
  it('recette 1 j / 9 j : 50 % des actions, 10 % de la charge ; chaque indicateur a unité, date d’arrêté, règle, exclusions et sources', () => {
    const set = committeeIndicators({ asOf: '2027-01-14', progress: [actions], measures: loadMeasures, readerPartial: false });
    expect(set.asOf).toBe('2027-01-14');
    expect(set.indicators.map((i) => i.key)).toEqual(['termines:action', 'part-charge', 'charge-realisee', 'reste']);
    const [done, share, actual, rest] = set.indicators;
    expect(done).toMatchObject({ value: '50 %', detail: '1 sur 2', unit: '% des éléments (en nombre)', asOf: '2027-01-14', missing: null, exclusions: [] });
    expect(done!.sources).toEqual(['éléments « Actions » du projet (2)']);
    expect(share).toMatchObject({ label: 'Part de la charge prévue portée par les actions terminées', value: '10 %', detail: '1 j sur 10 j prévus', unit: '% de la charge prévue (j)' });
    expect(actual).toMatchObject({ value: 'Aucun temps saisi', unit: 'j' });
    expect(rest).toMatchObject({ value: '9 j', unit: 'j', exclusions: [] });
    for (const i of set.indicators) {
      expect(i.asOf, i.key).toBe('2027-01-14');
      expect(i.rule, i.key).toMatch(/\S/);
      expect(i.sources.length, i.key).toBeGreaterThan(0);
    }
    expect(committeeIndicatorLine(share!)).toBe(
      'Part de la charge prévue portée par les actions terminées : 10 % (1 j sur 10 j prévus) · unité : % de la charge prévue (j) · arrêté au 14/01/2027 · règle : charge prévue des éléments terminés sur charge prévue des éléments suivis (un parent dont des sous-éléments sont chargés compte pour eux) · exclusions : éléments annulés ou supprimés · sources : charge prévue des éléments du projet',
    );
  });

  it('même fonction que l’encart : les mesures de `computeProgressMeasures` donnent les mêmes indicateurs que leur forme figée', () => {
    const def = pilotageSimpleMethod();
    const items = [
      { id: 'a1', projectId: 'p', typeKey: 'action', ref: 'A-1', title: 'Cadrer', state: 'terminee', fields: { charge: 1 }, parentId: null, rank: 'a' },
      { id: 'a2', projectId: 'p', typeKey: 'action', ref: 'A-2', title: 'Réaliser', state: 'a_faire', fields: { charge: 9 }, parentId: null, rank: 'b' },
    ] as unknown as Item[];
    const live = computeProgressMeasures(def, items, null);
    const frozen = buildReportFrozen(def, items, { reportDate: '2027-01-14', phase: null, risks: null, baselineGaps: null, author: { scope: null, everyItem: true }, measures: live });
    expect(reportFrozenSchema.parse(frozen)).toEqual(frozen);
    const a = committeeIndicators({ asOf: '2027-01-14', progress: live.done, measures: live, readerPartial: false });
    const b = pointIndicators(frozen, items.map((i) => ({ id: i.id, ref: i.ref, title: i.title, typeKey: i.typeKey, category: i.state === 'terminee' ? 'done' : 'todo', due: null })) as ReportSnapshotItem[], false);
    expect(b).toEqual(a);
    // Tableau « Temps » non lu : réalisé et reste dits non lus, jamais « 0 j ».
    const unread = a.indicators.find((i) => i.key === 'charge-realisee')!;
    expect(unread.value).toBeNull();
    expect(unread.missing).toMatch(/n’ont pas pu être lus/);
  });

  it('données absentes : méthode sans charge, mesures non conservées (point ancien), mesures tues au lecteur partiel ; reste inconnu dit', () => {
    const noLoad = committeeIndicators({ asOf: '2027-01-14', progress: [actions], measures: { ...loadMeasures, unit: null, loadShare: { status: 'na', reason: WBS_NO_LOAD_TEXT } }, readerPartial: false });
    expect(noLoad.indicators.map((i) => i.key)).toEqual(['termines:action']);
    expect(noLoad.notes).toEqual([WBS_NO_LOAD_TEXT]);
    const old = committeeIndicators({ asOf: '2027-01-14', progress: [actions], measures: undefined, readerPartial: false });
    expect(old.indicators.map((i) => i.key)).toEqual(['termines:action']);
    expect(old.notes).toEqual([INDICATOR_MEASURES_NOT_KEPT]);
    const withheld = committeeIndicators({ asOf: '2027-01-14', progress: [actions], measures: null, readerPartial: true });
    expect(withheld.notes).toEqual([INDICATOR_MEASURES_WITHHELD]);
    expect(JSON.stringify(withheld)).not.toContain('10 j');
    // Lecteur partiel : les sources le disent.
    expect(withheld.indicators[0]!.sources).toEqual(['éléments « Actions » que votre compte lit (2)']);
    // Reste inconnu : exclusion dite ; tous annulés : raison, jamais « 0 % ».
    const unknown = committeeIndicators({ asOf: '2027-01-14', progress: [{ ...actions, done: 0, cancelled: 2, open: 0, ratio: null }], measures: { ...loadMeasures, remaining: { status: 'ok', value: 9, unknown: 1 } }, readerPartial: false });
    expect(unknown.indicators.find((i) => i.key === 'reste')!.exclusions).toEqual([unknownRemainingText(1)]);
    expect(unknown.indicators[0]).toMatchObject({ value: null, exclusions: ['2 éléments annulés'] });
    expect(unknown.indicators[0]!.missing).toMatch(/annulés/);
  });

  it('auteur qui ne lisait pas tout (R1) : toutes les valeurs « à compléter », aucune phrase de ses mesures', () => {
    const set = committeeIndicators({ asOf: '2027-01-14', progress: [actions], measures: { ...loadMeasures, notes: ['phrase de l’auteur'] }, readerPartial: false, authorPartial: true });
    for (const i of set.indicators) expect(i, i.key).toMatchObject({ value: null, detail: null, missing: INDICATOR_AUTHOR_PARTIAL });
    expect(set.notes).toEqual([]);
  });
});

/* ------------------------------------------------------------------ valeurs figées d'un point */

const entry = (id: string, title: string, extra: Partial<{ stateLabel: string; date: string }> = {}) => ({ id, ref: id.toUpperCase(), title, typeLabel: 'T', stateLabel: extra.stateLabel ?? null, date: extra.date ?? null });
const frozenPoint: ReportFrozen = {
  asOf: '2027-01-14',
  phase: null,
  progressTypes: [{ typeKey: 'action', label: 'Actions' }],
  overdue: [entry('a1', 'Relancer', { date: '2027-01-02' })],
  blocked: [],
  pendingDecisions: [entry('d1', 'Choisir l’hébergeur', { stateLabel: 'À décider', date: '2027-01-20' })],
  nextAction: null,
  nextMeeting: null,
  risks: null,
  baselineGaps: null,
  incompleteParts: [],
  measures: loadMeasures,
  pieces: [{ id: 'doc', ref: 'DOC-1', title: 'Plan', version: 1 }],
};
const snapshot: ReportSnapshotItem[] = [
  { id: 'a1', ref: 'A1', title: 'Relancer', typeKey: 'action', category: 'todo', due: '2027-01-02' },
  { id: 'a2', ref: 'A2', title: 'Cadrer', typeKey: 'action', category: 'done', due: null },
];

describe('mandat-l3-4 — valeurs figées réduites au lecteur (L3.7-b, L3.8-d)', () => {
  it('schéma du contrat : mesures et pièces acceptées ; mesure abîmée refusée ; point sans elles toujours valide', () => {
    expect(reportFrozenSchema.parse(frozenPoint)).toEqual(frozenPoint);
    const { measures: _m, pieces: _p, ...older } = frozenPoint;
    expect(reportFrozenSchema.safeParse(older).success).toBe(true);
    expect(reportFrozenSchema.safeParse({ ...frozenPoint, measures: { ...loadMeasures, loadShare: { status: 'ok', ratio: 'beaucoup' } } }).success).toBe(false);
    expect(reportFrozenSchema.safeParse({ ...frozenPoint, pieces: [{ id: 'doc', ref: '', title: 'Plan', version: 1, contenu: 'copie' }] }).success).toBe(false);
  });

  it('lecteur qui ne lit pas chaque élément : mesures tues (null) ; méthode sans charge : rien à taire ; pièce non lue retirée', () => {
    const all = new Set(['a1', 'a2', 'd1', 'doc']);
    expect(readableFrozen(frozenPoint, all, { risks: true, baseline: true, whole: { snapshot } }).measures).toEqual(loadMeasures);
    const partial = readableFrozen(frozenPoint, new Set(['a1', 'a2']), { risks: true, baseline: true });
    expect(partial.measures).toBeNull();
    expect(partial.pieces).toEqual([]);
    const noLoad = { ...frozenPoint, measures: { ...loadMeasures, unit: null } };
    expect(readableFrozen(noLoad, all, { risks: true, baseline: true }).measures).toEqual(noLoad.measures);
    // Point d'avant la tranche : pas de clé ajoutée (mesures « non conservées »).
    const { measures: _m, pieces: _p, ...older } = frozenPoint;
    const r = readableFrozen(older, all, { risks: true, baseline: true, whole: { snapshot } });
    expect('measures' in r).toBe(false);
    expect('pieces' in r).toBe(false);
    expect('piecesRemoved' in r).toBe(false);
  });

  it('relecture R2, R3 : lecteur de tout le projet, supprimés compris — comptes sur le cliché entier, pièce supprimée comptée (sans titre) ; autre lecteur : comptes réduits, rien dit', () => {
    // Après le point, « a2 » (terminée) et le document sont supprimés : ils ne sont plus dans la liste du lecteur.
    const live = new Set(['a1', 'd1']);
    const whole = readableFrozen(frozenPoint, live, { risks: true, baseline: true, whole: { snapshot } });
    expect(whole.wholeProgress).toEqual([{ typeKey: 'action', label: 'Actions', total: 2, done: 1, cancelled: 0, open: 1, ratio: 0.5 }]);
    expect(whole.pieces).toEqual([]);
    expect(whole.piecesRemoved).toBe(1);
    const reduced = readableSnapshot(snapshot, live);
    expect(frozenCockpit(whole, reduced).progress).toEqual(whole.wholeProgress);
    expect(pointIndicators(whole, reduced, false)!.indicators[0]).toMatchObject({ value: '50 %', detail: '1 sur 2' });
    expect(pieceLines(whole.pieces, whole.piecesRemoved)).toEqual(['1 pièce supprimée depuis le point']);
    // Rien de supprimé : aucune clé ajoutée (réponse d'avant), les comptes réduits sont les mêmes.
    expect('wholeProgress' in readableFrozen(frozenPoint, new Set(['a1', 'a2', 'd1', 'doc']), { risks: true, baseline: true, whole: { snapshot } })).toBe(false);
    const other = readableFrozen(frozenPoint, live, { risks: true, baseline: true });
    expect('wholeProgress' in other).toBe(false);
    expect('piecesRemoved' in other).toBe(false);
    expect(pointIndicators(other, reduced, true)!.indicators[0]).toMatchObject({ value: '0 %', detail: '0 sur 1', sources: ['éléments « Actions » que votre compte lit (1)'] });
  });

  it('valeurs rendues seulement : `wholeProgress` et `piecesRemoved` ne sont jamais gardées (schéma enregistré strict)', () => {
    expect(reportFrozenSchema.safeParse({ ...frozenPoint, piecesRemoved: 1 }).success).toBe(false);
    expect(reportFrozenSchema.safeParse({ ...frozenPoint, wholeProgress: [] }).success).toBe(false);
  });
});

/* ------------------------------------------------------------------ diaporama d'un point (L2bis-B9) */

const context = buildCommunicationContext({ projectName: 'Alpha', today: '2027-01-14', calendarOf: null, cockpit: { progress: [], overdue: [], blocked: [], nextAction: null, pendingDecisions: [], nextMeeting: null } });

describe('mandat-l3-4 — diaporama d’un point par options (L2bis-B9)', () => {
  it('décisions figées du point reliées à leurs objets ; retards sans colonne « Responsable » ; indicateurs et pièces', () => {
    const indicators = pointIndicators(frozenPoint, snapshot, false);
    const slides = reportDeckSlides({ projectLabel: 'Alpha', reportDate: '2027-01-14', context, ...pointDeckInput(frozenPoint, snapshot, indicators) });
    const decision = slides.find((s) => s.title === 'Décisions attendues')!;
    expect(decision).toMatchObject({ kind: 'decision', decisions: [{ id: 'd1', ref: 'D1', label: 'Choisir l’hébergeur', status: 'À décider', date: '2027-01-20', decider: null }] });
    const table = slides.find((s) => s.title === 'Retards')!;
    expect(table).toMatchObject({ kind: 'table', columns: ['Réf.', 'Titre', 'Échéance'], rows: [['A1', 'Relancer', '02/01/2027']] });
    const ind = slides.find((s) => s.title === 'Indicateurs du comité')!;
    expect(ind.kind).toBe('table');
    expect(ind.kind === 'table' && ind.rows.map((r) => r[1])).toEqual(['50 % (1 sur 2)', '10 % (1 j sur 10 j prévus)', 'Aucun temps saisi', '9 j']);
    expect(ind.kind === 'table' && ind.rows.every((r) => r[3] === '14/01/2027')).toBe(true);
    // Ordre : la diapositive des indicateurs suit la tuile « Avancement » ; les pièces viennent en dernier.
    const titles = slides.map((s) => s.title);
    expect(titles.indexOf('Indicateurs du comité')).toBe(titles.indexOf('Avancement') + 1);
    expect(slides.at(-1)).toMatchObject({ kind: 'bullets', title: 'Pièces du point', items: ['DOC-1 — Plan (version 1)'] });
    // Aucune note par défaut (choix B-2 gardé).
    expect(slides.every((s) => s.notes === undefined)).toBe(true);
  });

  it('point sans valeurs figées, ou retards et décisions que l’auteur ne voyait pas entiers : « à compléter », jamais « aucun »', () => {
    for (const f of [null, { ...frozenPoint, incompleteParts: ['overdue', 'pendingDecisions'] as const }] as const) {
      const input = pointDeckInput(f as ReportFrozen | null, snapshot, null);
      expect(input.overdue).toBeNull();
      expect(input.decisions).toBeUndefined();
      const slides = reportDeckSlides({ projectLabel: 'Alpha', reportDate: '2027-01-14', context, ...input });
      expect(slides.find((s) => s.title === 'Retards')).toMatchObject({ kind: 'bullets', items: ['à compléter'] });
      expect(slides.some((s) => s.title === 'Indicateurs du comité')).toBe(false);
    }
  });

  it('rapport du jour (sans option) : forme d’avant gardée — colonne « Responsable », aucune diapositive d’indicateurs ni de pièces', () => {
    const slides = reportDeckSlides({ projectLabel: 'Alpha', reportDate: '2027-01-14', context, overdue: [{ id: 'a1', ref: 'A1', title: 'Relancer', typeLabel: 'Action', stateLabel: null, date: '2027-01-02', assignee: 'Claire' }] });
    expect(slides).toHaveLength(10);
    expect(slides.find((s) => s.title === 'Retards')).toMatchObject({ columns: ['Réf.', 'Titre', 'Échéance', 'Responsable'], rows: [['A1', 'Relancer', '02/01/2027', 'Claire']] });
  });

  it('méthode sans charge : la tuile porte l’avancement, aucune diapositive d’indicateurs de plus', () => {
    const f = { ...frozenPoint, measures: { ...loadMeasures, unit: null, loadShare: { status: 'na' as const, reason: WBS_NO_LOAD_TEXT } }, pieces: [] };
    const slides = reportDeckSlides({ projectLabel: 'Alpha', reportDate: '2027-01-14', context, ...pointDeckInput(f, snapshot, pointIndicators(f, snapshot, false)) });
    expect(slides).toHaveLength(10);
  });
});

describe('mandat-l3-4 — Word et PDF d’un point : indicateurs et pièces à la suite du texte', () => {
  it('photographie datée du jour du point, une ligne par indicateur, puis les pièces ; rien pour un point à l’historique incomplet', () => {
    const blocks = pointAnnexBlocks(pointIndicators(frozenPoint, snapshot, false), frozenPoint);
    expect(blocks[0]).toEqual({ type: 'heading', text: 'Indicateurs du comité — photographie du 14/01/2027' });
    expect(blocks[1]).toMatchObject({ type: 'bullets' });
    expect(blocks[1]!.type === 'bullets' && blocks[1]!.items[0]).toBe(
      'Actions : éléments terminés : 50 % (1 sur 2) · unité : % des éléments (en nombre) · arrêté au 14/01/2027 · règle : éléments terminés sur éléments du type, annulés exclus · exclusions : aucune · sources : éléments « Actions » du projet (2)',
    );
    expect(blocks.slice(-2)).toEqual([
      { type: 'heading', text: 'Pièces du point' },
      { type: 'bullets', items: ['DOC-1 — Plan (version 1)'] },
    ]);
    expect(pointAnnexBlocks(null, null)).toEqual([]);
    expect(pointAnnexBlocks(null, { pieces: [], piecesRemoved: 2 })).toEqual([{ type: 'heading', text: 'Pièces du point' }, { type: 'bullets', items: ['2 pièces supprimées depuis le point'] }]);
  });
});
