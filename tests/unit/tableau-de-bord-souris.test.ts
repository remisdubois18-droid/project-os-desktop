/** Tableau de bord composé à la souris (D-698 à D-701) : mise en place des encarts, gestes, graphiques d'un projet et lignes d'exemple. */
import { describe, expect, it } from 'vitest';
import { chartChoices, projectChartSchema, REPORT_SOURCES, reportWidgetSchema, reportWidgetSize, type ProjectChart } from '../../src/core/contracts/api/portfolio-reports';
import { DashboardSchema } from '../../src/core/contracts/method';
import { CHART_STARTERS, exampleFacts, freeChartId, runExample } from '../../src/core/portfolio/project-charts';
import { BLOCK_GAP, dropInto, dropSpot, placeBlocks, shownWidth, sizeText, stepBlock, stretched, type BlockBox } from '../../src/core/ui/block-layout';
import { applyOverlay, ownChartId, heldIds } from '../../src/core/ui/dashboard';
import { DashboardOverlaySchema, dashboardOverlayOf, documentFitsScope, projectDashboardScope, uiScopeSchema, type DashboardOverlay } from '../../src/core/ui/layout';
import { simpleMethod as SIMPLE_METHOD } from '../../src/core/methods/builtin/simple';

const box = (id: string, w: number, height: number, fixed = false): BlockBox => ({ id, w, height, fixed });
const at = (boxes: BlockBox[]) => Object.fromEntries(placeBlocks(boxes).blocks.map((b) => [b.id, [b.x, b.y, b.height]]));

describe('mise en place des encarts', () => {
  it('range de gauche à droite, puis à la bande suivante ; les bas d’une bande s’alignent', () => {
    expect(at([box('a', 6, 100), box('b', 6, 180), box('c', 12, 50)])).toEqual({ a: [0, 0, 180], b: [6, 0, 180], c: [0, 180 + BLOCK_GAP, 50] });
  });

  it('un petit encart se glisse sous un autre s’il y tient en entier', () => {
    expect(at([box('grand', 6, 300), box('n1', 3, 80), box('n2', 3, 80), box('n3', 6, 100)])).toEqual({ grand: [0, 0, 300], n1: [6, 0, 80], n2: [9, 0, 80], n3: [6, 80 + BLOCK_GAP, 300 - 80 - BLOCK_GAP] });
  });

  it('une hauteur choisie n’est jamais étirée', () => {
    expect(at([box('a', 6, 120, true), box('b', 6, 200)])).toEqual({ a: [0, 0, 120], b: [6, 0, 200] });
  });

  it('jamais deux encarts l’un sur l’autre, jamais hors de la page, hauteur totale juste', () => {
    let seed = 7;
    const rnd = (n: number) => (seed = (seed * 48_271) % 2_147_483_647) % n;
    for (let run = 0; run < 200; run += 1) {
      const boxes = Array.from({ length: 1 + rnd(12) }, (_, i) => box(`b${i}`, 3 + rnd(10), 40 + rnd(400), rnd(3) === 0));
      const { blocks, height } = placeBlocks(boxes);
      expect(blocks.map((b) => b.id)).toEqual(boxes.map((b) => b.id));
      for (const [i, a] of blocks.entries()) {
        expect(a.x).toBeGreaterThanOrEqual(0);
        expect(a.x + a.w).toBeLessThanOrEqual(12);
        expect(a.height).toBeGreaterThanOrEqual(boxes[i]!.height);
        for (const b of blocks.slice(i + 1)) expect(a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y, JSON.stringify([boxes, a, b])).toBe(true);
      }
      expect(height).toBe(Math.max(...blocks.map((b) => b.y + b.height)));
    }
  });

  it('page étroite : deux par ligne, puis un seul', () => {
    expect([shownWidth(3, 1000), shownWidth(3, 700), shownWidth(6, 700), shownWidth(3, 400)]).toEqual([3, 6, 12, 12]);
  });
});

describe('gestes', () => {
  const rects = [
    { id: 'a', left: 0, top: 0, right: 490, bottom: 200 },
    { id: 'b', left: 506, top: 0, right: 1000, bottom: 200 },
    { id: 'c', left: 0, top: 216, right: 1000, bottom: 300 },
  ];
  it('se pose à côté de l’encart le plus proche', () => {
    expect(dropSpot(rects, 'c', 700, 100, 1000)).toEqual({ id: 'b', side: 'before', line: 'vertical' });
    expect(dropSpot(rects, 'c', 980, 100, 1000)).toEqual({ id: 'b', side: 'after', line: 'vertical' });
    expect(dropSpot(rects, 'a', 300, 220, 1000)).toEqual({ id: 'c', side: 'before', line: 'horizontal' });
    expect(dropSpot(rects, 'a', 300, 900, 1000)).toEqual({ id: 'c', side: 'after', line: 'horizontal' });
    expect(dropSpot(rects.slice(0, 1), 'a', 0, 0, 1000)).toBeNull();
  });
  it('déplace un encart, ou l’avance d’un rang', () => {
    expect(dropInto(['a', 'b', 'c'], 'a', { id: 'c', side: 'after' })).toEqual(['b', 'c', 'a']);
    expect(dropInto(['a', 'b', 'c'], 'c', { id: 'a', side: 'before' })).toEqual(['c', 'a', 'b']);
    expect(stepBlock(['a', 'b'], 'a', 1)).toEqual(['b', 'a']);
    expect(stepBlock(['a', 'b'], 'a', -1)).toEqual(['a', 'b']);
  });
  it('étire : la hauteur ne se fixe que si l’on tire vers le bas ou le haut', () => {
    expect(stretched({ w: 6 }, 200, 170, 5, 85)).toEqual({ w: 8 });
    expect(stretched({ w: 6 }, 200, 0, 90, 85)).toEqual({ w: 6, h: 7 });
    expect(stretched({ w: 6, h: 5 }, 200, -9999, -9999, 85)).toEqual({ w: 3, h: 3 });
    expect(sizeText({ w: 4 })).toBe('Largeur : un tiers. Hauteur : selon le contenu.');
    expect(sizeText({ w: 7, h: 5 })).toBe('Largeur : 7 douzièmes. Hauteur : 5 crans.');
  });
});

const chart = (patch: Partial<ProjectChart> = {}): ProjectChart => ({ id: 'g1', title: '', kind: 'bar', source: 'items', measures: ['count'], group: 'state', split: null, filters: [], ...patch });
const PROJECT = '018f0000-0000-7000-8000-000000000001';
const overlay = (patch: Partial<DashboardOverlay> = {}): DashboardOverlay => ({ format: 'project-os/ui-dashboard', version: 1, methodKey: 'simple', seenMethodVersion: '1.0.0', order: [], hidden: [], known: [], ...patch });

describe('graphiques d’un projet', () => {
  it('refuse ce qui n’a pas de sens dans un seul projet', () => {
    const ok = (c: ProjectChart) => projectChartSchema.safeParse(c).success;
    expect(ok(chart())).toBe(true);
    expect(ok(chart({ kind: 'number', source: 'projects', measures: ['planned'], group: null }))).toBe(true);
    expect(ok(chart({ kind: 'number', source: 'projects', measures: ['count'], group: null }))).toBe(false);
    expect(ok(chart({ source: 'projects', measures: ['planned'], group: 'phase' }))).toBe(false);
    expect(ok(chart({ source: 'requests' }))).toBe(false);
    expect(ok(chart({ group: 'project' }))).toBe(false);
    expect(ok(chart({ filters: [{ dim: 'person', keys: ['Alex'] }] }))).toBe(false);
  });
  it('les choix proposés sont ceux que le contrôle accepte', () => {
    for (const source of REPORT_SOURCES.filter((s) => s !== 'requests')) {
      const { measures, dims, kinds } = chartChoices(source, true);
      for (const m of measures) for (const kind of kinds) for (const group of kind === 'number' ? [null] : dims) if (kind !== 'line' || group?.endsWith('_month')) expect(projectChartSchema.safeParse(chart({ source, kind, measures: [m], group })).success, `${source} ${m} ${kind} ${group}`).toBe(m !== 'spent' || group !== 'person');
    }
  });
  it('les graphiques tout prêts sont valables et montrent quelque chose sur les lignes d’exemple', () => {
    const charts = CHART_STARTERS.map((c, i) => ({ id: `g${i}`, ...c }));
    for (const c of charts) projectChartSchema.parse(c);
    const run = runExample(SIMPLE_METHOD, '2026-12-27', charts);
    expect(run.widgets.every((w) => w.count > 0)).toBe(true);
    expect(run.filterNames.filter((n) => n.why !== null)).toEqual([]);
  });
  it('les lignes d’exemple connaissent chaque statut de la méthode', () => {
    const states = new Set(exampleFacts(SIMPLE_METHOD, '2026-12-27').map((f) => f.dims.state?.label));
    for (const w of SIMPLE_METHOD.workflows.filter((x) => SIMPLE_METHOD.objectTypes.some((t) => t.workflow === x.key))) for (const s of w.states) expect(states).toContain(s.label);
  });
  it('identifiant libre', () => expect(freeChartId(['g1', 'g3'])).toBe('g2'));
  it('Studio : deux listes d’une même vue gardent chacune leur identifiant quand elles changent de place ou de réglage', () => {
    const [a, b] = [{ kind: 'view' as const, view: 'x', label: 'A' }, { kind: 'view' as const, view: 'x', label: 'B' }];
    const first = heldIds({ cards: [], ids: [] }, [a, b]);
    expect(first.ids).toEqual(['view:x#1', 'view:x#2']);
    const swapped = heldIds(first, [b, a]);
    expect(swapped.ids).toEqual(['view:x#2', 'view:x#1']);
    expect(heldIds(swapped, [{ ...b, limit: 3 }, a]).ids).toEqual(['view:x#2', 'view:x#1']);
    expect(new Set(heldIds(heldIds(swapped, [b]), [b, { ...a }]).ids).size).toBe(2);
  });
});

describe('arrangement gardé', () => {
  it('un document d’avant reste valable ; tailles et graphiques s’y ajoutent', () => {
    expect(DashboardOverlaySchema.safeParse(overlay()).success).toBe(true);
    expect(DashboardOverlaySchema.safeParse(overlay({ sizes: { 'builtin:retards': { w: 6, h: 8 } }, charts: [chart()] })).success).toBe(true);
    expect(DashboardOverlaySchema.safeParse(overlay({ sizes: { a: { w: 2 } } })).success).toBe(false);
    expect(DashboardOverlaySchema.safeParse(overlay({ charts: [chart(), chart()] })).success).toBe(false);
  });
  it('le choix d’un projet l’emporte sur celui de sa méthode, et ne touche pas les autres', () => {
    const scope = projectDashboardScope(PROJECT);
    expect(uiScopeSchema.safeParse(scope).success).toBe(true);
    expect(documentFitsScope(scope, overlay())).toBe(true);
    const entries = [{ scope: 'dashboard:simple', data: overlay({ hidden: ['a'] }) }, { scope, data: overlay({ hidden: ['b'] }) }];
    expect(dashboardOverlayOf(entries, PROJECT, 'simple')?.hidden).toEqual(['b']);
    expect(dashboardOverlayOf(entries, PROJECT.replace(/1$/, '2'), 'simple')?.hidden).toEqual(['a']);
    expect(dashboardOverlayOf([], PROJECT, 'simple')).toBeNull();
  });
  it('un graphique à soi se range avec les encarts, sans passer pour une nouveauté de la méthode', () => {
    const mine = ownChartId('g1');
    const a = applyOverlay(['builtin:retards', 'chart:g1'], overlay({ charts: [chart()], order: [mine, 'builtin:retards'], known: ['builtin:retards'] }), '1.0.0');
    expect(a.shown).toEqual([mine, 'builtin:retards', 'chart:g1']);
    expect(a.added).toEqual(['chart:g1']);
  });
  it('un encart de méthode garde sa taille et ses graphiques', () => {
    expect(DashboardSchema.safeParse({ cards: [{ kind: 'builtin', key: 'retards', size: { w: 8 } }, { kind: 'chart', chart: chart(), size: { w: 4, h: 6 } }] }).success).toBe(true);
  });
  it('un encart de rapport : la taille tirée l’emporte sur la largeur cochée', () => {
    const w = reportWidgetSchema.parse({ ...chart(), wide: true });
    expect(reportWidgetSize(w)).toEqual({ w: 12 });
    expect(reportWidgetSize({ ...w, size: { w: 5 } })).toEqual({ w: 5 });
    expect(reportWidgetSize({ ...w, wide: false, kind: 'number' })).toEqual({ w: 3 });
  });
});
