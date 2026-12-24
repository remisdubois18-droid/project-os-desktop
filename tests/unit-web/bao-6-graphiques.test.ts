/**
 * BAO-6 — enveloppe commune des graphiques et trois graphiques d'écran : logique pure (modèle → description, tableau
 * équivalent, option ECharts), lecture des couleurs par jetons, rendu statique (`react-dom/server`) qui produit tableau
 * et description sans appeler ECharts, montage dans l'onglet Budget, l'encart du tableau de bord et le portefeuille.
 * Le dessin réel est couvert par `tests/unit-web/bao-6-echarts-rendu.test.ts` (rendu SVG côté serveur) et
 * `tests/e2e/bao-6-graphiques.spec.ts` (application construite).
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe as group, expect, it } from 'vitest';
import type { BudgetGroup, BudgetSummary } from '../../src/core/contracts/api/finance';
import type { Indicator, PortfolioOverview, PortfolioProjectRow } from '../../src/core/contracts/api/portfolio';
import { CHART_FAILED_TEXT, ChartView, startChart } from '../../src/renderer/components/chart/Chart';
import { readChartColors } from '../../src/renderer/components/chart/colors';
import { describe, tableRows, valueText, type ChartModel } from '../../src/renderer/components/chart/model';
import { buildOption } from '../../src/renderer/components/chart/option';
import { BudgetChart, budgetChartModel } from '../../src/renderer/features/finance/BudgetChart';
import { budgetCockpitChartModel } from '../../src/core/documents/chart-svg';
import { IndicatorsPanel } from '../../src/renderer/features/portfolio/IndicatorsPanel';
import { progressChartModel } from '../../src/renderer/features/portfolio/ProgressChart';
import { NavigationContext } from '../../src/renderer/shell/navigation';
import { setThemeChoice, subscribeTheme } from '../../src/renderer/shell/theme';
import { cheminDe } from './chemin-fichier';

const nodeFs = 'node:fs';
const fs = (await import(nodeFs)) as { readFileSync(p: string, e: string): string; readdirSync(p: string): string[] };

const COLORS = readChartColors((name) => `valeur(${name})`);

const model = (over: Partial<ChartModel> = {}): ChartModel => ({
  title: 'Budget par catégorie',
  categoryHeader: 'Catégorie',
  categoryNoun: ['catégorie', 'catégories'],
  categories: ['Matériel', 'Prestations', 'Logiciels'],
  series: [
    { key: 'planned', label: 'Prévu', tone: 'planned', values: [12000, 5000, 0] },
    { key: 'committed', label: 'Engagé', tone: 'committed', values: [13500, null, 0] },
  ],
  unit: { kind: 'amount', currency: 'EUR' },
  notes: ['dépassement', null, null],
  ...over,
});

group('modèle neutre : description et tableau', () => {
  it('description écrite par le produit, en français, montants suivis de la devise', () => {
    expect(describe(model())).toBe(
      'Budget par catégorie : 3 catégories. Matériel : prévu 12\u00a0000,00 EUR, engagé 13\u00a0500,00 EUR ; dépassement. Prestations : prévu 5\u00a0000,00 EUR, engagé non renseigné. Logiciels : prévu 0,00 EUR, engagé 0,00 EUR.',
    );
  });
  it('valeur absente : jamais 0, « — » dans le tableau, dite dans la description', () => {
    const rows = tableRows(model());
    expect(rows[1]!.cells).toEqual(['5\u00a0000,00 EUR', '—']);
    expect(rows[2]!.cells).toEqual(['0,00 EUR', '0,00 EUR']);
    expect(rows[0]!.note).toBe('dépassement');
  });
  it('texte d’absence propre à l’écran (« Sans objet »)', () => {
    const m = model({ series: [{ key: 'p', label: 'Part', tone: 'progress', values: [40, null, null] }], unit: { kind: 'percent' }, missing: [null, 'Sans objet', 'Aucun objet de travail'], notes: [] });
    expect(tableRows(m).map((r) => r.cells[0])).toEqual(['40 %', 'Sans objet', 'Aucun objet de travail']);
    expect(describe(m)).toContain('Prestations : sans objet.');
    expect(describe(m)).toContain('Logiciels : aucun objet de travail.');
  });
  it('repère (enveloppe) dit dans la description ; aucune donnée → phrase explicite', () => {
    expect(describe(model({ marker: { label: 'Enveloppe', value: 20000 } }))).toMatch(/Enveloppe : 20\u00a0000,00 EUR\.$/);
    expect(describe(model({ categories: [] }))).toBe('Budget par catégorie : aucune donnée.');
    expect(describe(model({ categories: ['Seule'], notes: [], series: [{ key: 'a', label: 'Prévu', tone: 'planned', values: [1] }] }))).toBe('Budget par catégorie : 1 catégorie. Seule : 1,00 EUR.');
  });
  it('pour cent arrondi à l’entier', () => {
    expect(valueText({ kind: 'percent' }, 66.66)).toBe('67 %');
  });
});

group('option ECharts (fonction pure)', () => {
  const option = buildOption(model({ marker: { label: 'Enveloppe', value: 20000 } }), COLORS) as Record<string, any>;
  it('valeur absente : marque « - » d’ECharts, jamais 0', () => {
    expect(option.series[1].data).toEqual([13500, '-', 0]);
  });
  it('description générée par ECharts coupée, motifs activés, animation coupée', () => {
    expect(option.aria).toEqual({ enabled: true, label: { enabled: false }, decal: { show: true } });
    expect(option.animation).toBe(false);
    expect(option.series[0].itemStyle.decal).toEqual({ symbol: 'none' });
    expect(option.series[1].itemStyle.decal.symbol).toBe('rect');
  });
  it('couleurs lues dans les jetons --chart-… (aucune couleur écrite en dur)', () => {
    expect(option.color).toEqual(['valeur(--chart-planned)', 'valeur(--chart-committed)']);
    expect(option.xAxis.axisLabel.color).toBe('valeur(--chart-text)');
    expect(option.yAxis.splitLine.lineStyle.color).toBe('valeur(--chart-grid)');
    expect(option.series[0].markLine.lineStyle.color).toBe('valeur(--chart-envelope)');
    expect(JSON.stringify(option)).not.toMatch(/#[0-9a-f]{3,8}\b|rgba?\(/i);
  });
  it('info-bulle sans formatter HTML ; classe pour l’impression ; valeurs avec devise', () => {
    expect(option.tooltip.formatter).toBeUndefined();
    expect(option.tooltip.className).toBe('chart-tooltip');
    expect(option.tooltip.valueFormatter(1500)).toBe('1\u00a0500,00 EUR');
    expect(option.tooltip.valueFormatter('-')).toBe('—');
    expect(option.yAxis.axisLabel.formatter(2000)).toBe('2\u00a0000,00 EUR');
  });
  it('repère de l’enveloppe en ligne sur la première série seulement', () => {
    expect(option.series[0].markLine.data).toEqual([{ yAxis: 20000 }]);
    // Relance 1 : formatter fonction (une chaîne interpréterait `{a}`, `{b}`… d'un libellé).
    expect(typeof option.series[0].markLine.label.formatter).toBe('function');
    expect(option.series[0].markLine.label.formatter()).toBe('Enveloppe : 20\u00a0000,00 EUR');
    const brut = buildOption(model({ marker: { label: '{a} {b} {c}', value: 1 } }), COLORS) as any;
    expect(brut.series[0].markLine.label.formatter()).toBe('{a} {b} {c} : 1,00 EUR');
    expect(option.series[1].markLine).toBeUndefined();
    expect(option.yAxis.max({ max: 13500 })).toBe(20000);
    expect(option.yAxis.max({ max: 25000 })).toBe(25000);
  });
  it('relance 1 : montant négatif (avoir) non rogné, axe à 0 au moins pour les montants positifs', () => {
    expect(option.yAxis.min({ min: -500, max: 13500 })).toBe(-500);
    expect(option.yAxis.min({ min: 300, max: 13500 })).toBe(0);
  });
  it('légende pour deux séries et plus, pas pour une seule', () => {
    expect(option.legend.show).toBe(true);
    expect((buildOption(model({ series: [model().series[0]!] }), COLORS) as any).legend.show).toBe(false);
  });
  it('barres horizontales : catégories sur l’axe vertical, 0 à 100 %', () => {
    const o = buildOption(model({ horizontal: true, unit: { kind: 'percent' } }), COLORS) as any;
    expect(o.yAxis.type).toBe('category');
    expect(o.yAxis.inverse).toBe(true);
    expect(o.xAxis).toMatchObject({ type: 'value', min: 0, max: 100 });
    expect(o.series[0].label.formatter({ value: 45 })).toBe('45 %');
    expect(o.series[0].label.formatter({ value: '-' })).toBe('');
  });
  it('une couleur par catégorie (graphique à une série)', () => {
    const o = buildOption(model({ series: [{ key: 'a', label: 'Montant', tone: 'planned', values: [1, 2, null] }], categoryTones: ['planned', 'committed', 'envelope'] }), COLORS) as any;
    expect(o.series[0].data[0].itemStyle.color).toBe('valeur(--chart-planned)');
    expect(o.series[0].data[1].itemStyle.color).toBe('valeur(--chart-committed)');
    expect(o.series[0].data[2]).toBe('-');
  });
});

group('jetons de couleur des graphiques dans jetons.css', () => {
  const css = fs.readFileSync(cheminDe(new URL('../../src/renderer/jetons.css', import.meta.url)), 'utf8');
  const lightBlock = css.slice(css.indexOf(':root {'), css.indexOf('\n}', css.indexOf(':root {')));
  const darkBlock = css.slice(css.indexOf(":root[data-theme='dark'] {"), css.indexOf('\n}', css.indexOf(":root[data-theme='dark'] {")));
  const names = ['--chart-planned', '--chart-committed', '--chart-actual', '--chart-envelope', '--chart-progress', '--chart-text', '--chart-axis', '--chart-grid', '--chart-surface', '--chart-border', '--chart-decal'];
  it.each(names)('%s défini en clair et en sombre, et lu par l’enveloppe', (name) => {
    expect(lightBlock).toContain(`${name}:`);
    expect(darkBlock).toContain(`${name}:`);
  });
  it('lecture : chaque jeton lu par son nom', () => {
    expect(COLORS.tones.actual).toBe('valeur(--chart-actual)');
    expect(COLORS.decal).toBe('valeur(--chart-decal)');
    expect(COLORS.font).toBe('valeur(font-family)');
  });
});

group('rendu statique de l’enveloppe (sans ECharts)', () => {
  const html = renderToStaticMarkup(createElement(ChartView, { model: model(), name: 'essai', status: 'loading', height: 200 }));
  it('zone du dessin : role="img", nom court, description liée', () => {
    expect(html).toMatch(/role="img" aria-label="Graphique : Budget par catégorie" aria-describedby="([^"]+)"/);
    const id = /aria-describedby="([^"]+)"/.exec(html)![1]!;
    // Relance 1 : cachée de la lecture linéaire (lue par aria-describedby seulement, pas deux fois).
    expect(html).toContain(`id="${id}" class="sr-only" aria-hidden="true" data-chart-description="">Budget par catégorie : 3 catégories.`);
  });
  it('tableau équivalent : légende, en-têtes de colonne et de ligne, remarque, repli fermé', () => {
    expect(html).toContain('<details class="chart-data"><summary>Voir les données du graphique</summary>');
    expect(html).toContain('<caption>Budget par catégorie</caption>');
    expect(html).toContain('<th scope="col">Catégorie</th><th scope="col" class="chart-num">Prévu</th><th scope="col" class="chart-num">Engagé</th><th scope="col">Remarque</th>');
    expect(html).toContain('<th scope="row">Matériel</th><td class="chart-num">12\u00a0000,00 EUR</td><td class="chart-num">13\u00a0500,00 EUR</td><td>dépassement</td>');
    expect(html).not.toContain(CHART_FAILED_TEXT);
  });
  it('échec du chargement : message simple, tableau ouvert, pas de zone de dessin vide', () => {
    const failed = renderToStaticMarkup(createElement(ChartView, { model: model(), name: 'essai', status: 'failed', height: 200 }));
    expect(failed).toContain(CHART_FAILED_TEXT);
    expect(failed).toContain('<details class="chart-data" open="">');
    expect(failed).not.toContain('role="img"');
  });
  it('sans zone de dessin (échec, aucune catégorie) : la description reste lisible (pas d’aria-hidden) — relecture de suivi de D-256', () => {
    const failed = renderToStaticMarkup(createElement(ChartView, { model: model(), name: 'essai', status: 'failed', height: 200 }));
    expect(failed).toMatch(/class="sr-only" data-chart-description="">Budget par catégorie : 3 catégories\./);
    expect(failed).not.toContain('aria-hidden');
    const empty = renderToStaticMarkup(createElement(ChartView, { model: model({ categories: [] }), name: 'essai', status: 'ready', height: 200 }));
    expect(empty).toContain('class="sr-only" data-chart-description="">Budget par catégorie : aucune donnée.');
    expect(empty).not.toContain('aria-hidden');
  });
  it('libellé hostile : texte échappé, aucun élément créé', () => {
    const h = renderToStaticMarkup(createElement(ChartView, { model: model({ categories: ['<img src=x onerror=alert(1)>', 'B', 'C'] }), name: 'essai', status: 'loading', height: 200 }));
    expect(h).not.toContain('<img');
    expect(h).toContain('&lt;img src=x onerror=alert(1)&gt;');
  });
  it('repère dans le pied du tableau', () => {
    const h = renderToStaticMarkup(createElement(ChartView, { model: model({ marker: { label: 'Enveloppe', value: 20000 } }), name: 'essai', status: 'ready', height: 200 }));
    expect(h).toContain('<tfoot><tr><th scope="row">Enveloppe</th><td class="chart-num" colSpan="3">20\u00a0000,00 EUR</td></tr></tfoot>');
  });
});

group('relance 1 : erreur de création, de dessin ou de clic → état « échec », jamais « chargement » muet', () => {
  type Fake = { draw: (o: Record<string, unknown>) => void; resize: () => void; onClick: (l: (i: number) => void) => void; dispose: () => void };
  const fake = (over: Partial<Fake> = {}): Fake & { disposed: number; click?: (i: number) => void } => {
    const f: Fake & { disposed: number; click?: (i: number) => void } = {
      disposed: 0,
      draw: () => {},
      resize: () => {},
      onClick: (l) => {
        f.click = l;
      },
      dispose: () => {
        f.disposed += 1;
      },
      ...over,
    };
    return f;
  };
  const el = {} as HTMLElement;
  const deps = (failed: () => void, select: (i: number) => void = () => {}) => ({ option: () => ({}), select, subscribe: subscribeTheme, failed });
  it('création qui lève : échec signalé, aucun graphique', () => {
    let failed = 0;
    const h = startChart(() => {
      throw new Error('init');
    }, el, deps(() => (failed += 1)));
    expect(h).toBeNull();
    expect(failed).toBe(1);
  });
  it('premier dessin qui lève : échec signalé, instance libérée', () => {
    let failed = 0;
    const f = fake({
      draw: () => {
        throw new Error('setOption');
      },
    });
    expect(startChart(() => f, el, deps(() => (failed += 1)))).toBeNull();
    expect(failed).toBe(1);
    expect(f.disposed).toBe(1);
  });
  it('branchement du clic qui lève : échec signalé', () => {
    let failed = 0;
    const f = fake({
      onClick: () => {
        throw new Error('on');
      },
    });
    expect(startChart(() => f, el, deps(() => (failed += 1)))).toBeNull();
    expect(failed).toBe(1);
  });
  it('geste du clic qui lève : échec signalé, l’erreur ne remonte pas dans ECharts', () => {
    let failed = 0;
    const f = fake();
    const h = startChart(() => f, el, deps(() => (failed += 1), () => {
      throw new Error('ouvrir');
    }));
    expect(h).not.toBeNull();
    expect(() => f.click!(0)).not.toThrow();
    expect(failed).toBe(1);
    h!.dispose();
  });
  it('dessin qui lève au changement de thème : échec signalé, les autres abonnés au thème servis', () => {
    let failed = 0;
    let calls = 0;
    const f = fake({
      draw: () => {
        calls += 1;
        if (calls > 1) throw new Error('thème');
      },
    });
    const h = startChart(() => f, el, deps(() => (failed += 1)));
    expect(h).not.toBeNull();
    let other = 0;
    const off = subscribeTheme(() => (other += 1));
    expect(() => setThemeChoice('sombre')).not.toThrow();
    expect(failed).toBe(1);
    expect(other).toBe(1);
    off();
    h!.dispose();
    setThemeChoice('clair');
  });
  it('redessin après changement des données qui lève : échec signalé, aucune exception', () => {
    let failed = 0;
    let calls = 0;
    const f = fake({
      draw: () => {
        calls += 1;
        if (calls > 1) throw new Error('données');
      },
    });
    const h = startChart(() => f, el, deps(() => (failed += 1)))!;
    expect(() => h.draw()).not.toThrow();
    expect(failed).toBe(1);
    h.dispose();
  });
  it('cas normal : aucun échec, clic transmis avec le rang', () => {
    let failed = 0;
    const got: number[] = [];
    const f = fake();
    const h = startChart(() => f, el, deps(() => (failed += 1), (i) => got.push(i)))!;
    f.click!(2);
    expect(got).toEqual([2]);
    expect(failed).toBe(0);
    h.dispose();
    expect(f.disposed).toBe(1);
  });
});

/* ------------------------------------------------------------------ Écrans */

const group_ = (key: string, label: string, planned: number, committed: number, actual: number, overrun = false): BudgetGroup => ({ key, label, count: 1, totals: { planned, committed, actual }, overrun });

const summary = (over: Partial<BudgetSummary> = {}): BudgetSummary => ({
  configured: true,
  issues: [],
  currency: 'EUR',
  measures: [
    { key: 'planned', label: 'Prévu', available: true },
    { key: 'committed', label: 'Engagé', available: true },
    { key: 'actual', label: 'Réalisé', available: false },
  ],
  totals: { planned: 17000, committed: 13500, actual: 0 },
  variances: { committed: 3500, actual: 17000 },
  envelope: { label: 'Enveloppe', value: 20000 },
  lines: [],
  byCategory: [group_('mat', 'Matériel', 12000, 13500, 0, true), group_('presta', 'Prestations', 5000, 0, 0)],
  byState: [group_('todo', 'À engager', 17000, 13500, 0)],
  alerts: [],
  explanations: [],
  types: [],
  ...over,
});

group('onglet Budget', () => {
  it('par catégorie, seules les mesures disponibles, enveloppe en repère, dépassement noté', () => {
    const m = budgetChartModel(summary());
    expect(m.title).toBe('Budget par catégorie');
    expect(m.categories).toEqual(['Matériel', 'Prestations']);
    expect(m.series.map((s) => [s.key, s.tone, s.values])).toEqual([
      ['planned', 'planned', [12000, 5000]],
      ['committed', 'committed', [13500, 0]],
    ]);
    expect(m.marker).toEqual({ label: 'Enveloppe', value: 20000 });
    expect(m.notes).toEqual(['dépassement', null]);
  });
  it('sans catégorie : par état ; enveloppe nulle ou absente : pas de repère', () => {
    const m = budgetChartModel(summary({ byCategory: [], envelope: { label: 'Enveloppe', value: null } }));
    expect(m.title).toBe('Budget par statut');
    expect(m.categories).toEqual(['À engager']);
    expect(m.marker).toBeNull();
    expect(budgetChartModel(summary({ envelope: null })).marker).toBeNull();
  });
  it('rendu : section titrée, graphique « budget », tableau équivalent ; rien si aucune mesure', () => {
    const html = renderToStaticMarkup(createElement(BudgetChart, { summary: summary() }));
    expect(html).toContain('<h2 id="finance-chart-title">Budget par catégorie</h2>');
    expect(html).toContain('data-chart="budget"');
    expect(html).not.toMatch(/data-finance=/);
    expect(renderToStaticMarkup(createElement(BudgetChart, { summary: summary({ measures: summary().measures.map((m) => ({ ...m, available: false })) }) }))).toBe('');
  });
});

group('encart Budget du tableau de bord', () => {
  it('une barre par mesure disponible et l’enveloppe, mêmes chiffres que la liste', () => {
    const m = budgetCockpitChartModel(summary());
    expect(m.categories).toEqual(['Prévu', 'Engagé', 'Enveloppe']);
    expect(m.series[0]!.values).toEqual([17000, 13500, 20000]);
    expect(m.categoryTones).toEqual(['planned', 'committed', 'envelope']);
    expect(describe(m)).toBe('Totaux du budget : 3 montants. Prévu : 17\u00a0000,00 EUR. Engagé : 13\u00a0500,00 EUR. Enveloppe : 20\u00a0000,00 EUR.');
  });
  it('enveloppe nulle : pas de barre d’enveloppe', () => {
    expect(budgetCockpitChartModel(summary({ envelope: { label: 'Enveloppe', value: null } })).categories).toEqual(['Prévu', 'Engagé']);
  });
});

const ok = <T,>(value: T): Indicator<T> => ({ applicable: true, value });
const row = (name: string, progress: PortfolioProjectRow['progress'], code: string | null = null): PortfolioProjectRow =>
  ({
    projectId: `p-${name}`,
    code,
    name,
    status: 'active',
    methodKey: 'm',
    methodName: 'M',
    methodVersion: '1',
    phase: ok({ key: null, label: '—', position: null, count: 0 }),
    nextMilestone: ok(null),
    progress,
    overdue: ok([]),
    blocked: ok([]),
    pendingDecisions: ok([]),
    risks: ok({ open: 0, highest: null, unrated: 0, items: [] }),
    budget: ok({ currency: name === 'Beta' ? 'USD' : 'EUR', planned: 1000, committed: 0, actual: 0, overrun: false, alerts: [] }),
    dependencyConflicts: 0,
    lastActivity: null,
    tabs: { phase: 'phases', nextMilestone: 'phases', progress: 'cockpit', overdue: 'cockpit', blocked: 'cockpit', pendingDecisions: 'cockpit', risks: 'tab:risks', budget: 'tab:finance', dependencies: 'tab:dependencies', lastActivity: 'history' },
  }) as PortfolioProjectRow;
const ROWS = [
  row('Alpha', ok({ done: 4, counted: 10, ratio: 0.4, byType: [] }), 'P1'),
  row('Beta', { applicable: false, reason: 'Sans objet : la méthode ne suit pas d’objets de travail' }),
  row('Gamma', ok({ done: 0, counted: 0, ratio: null, byType: [] })),
  row('Delta', ok({ done: 0, counted: 3, ratio: 0, byType: [] })),
];

group('avancement du portefeuille', () => {
  const m = progressChartModel(ROWS);
  it('part terminée en pour cent ; sans objet et sans objet de travail : pas de barre (jamais 0)', () => {
    expect(m.categories).toEqual(['P1 — Alpha', 'Beta', 'Gamma', 'Delta']);
    expect(m.series[0]!.values).toEqual([40, null, null, 0]);
    expect(buildOption(m, COLORS) as any).toMatchObject({ series: [{ data: [40, '-', '-', 0] }] });
    expect(tableRows(m).map((r) => r.cells[0])).toEqual(['40 %', 'Sans objet', 'Aucun objet de travail', '0 %']);
  });
  it('aucun montant ni devise dans ce graphique', () => {
    expect(m.unit).toEqual({ kind: 'percent' });
    expect(JSON.stringify(m)).not.toMatch(/EUR|USD/);
  });
  it('description : chaque projet nommé, raison du « sans objet » dite', () => {
    expect(describe(m)).toBe(
      'Avancement par projet : 4 projets. P1 — Alpha : 40 % ; 4 sur 10 terminés. Beta : sans objet ; la méthode ne suit pas d’objets de travail. Gamma : aucun objet de travail. Delta : 0 % ; 0 sur 3 terminés.',
    );
  });
  const overview: PortfolioOverview = { today: '2026-11-18', includeClosed: false, rows: ROWS, totals: [], excluded: { count: 0, statuses: [] }, rules: [] };
  const render = (initialQuery = '') =>
    renderToStaticMarkup(
      createElement(NavigationContext.Provider, { value: { route: { kind: 'section', key: 'portfolio' }, navigate: () => undefined } }, createElement(IndicatorsPanel, { data: overview, initialQuery })),
    );
  it('monté dans le panneau, après la synthèse, avant les détails (D-516)', () => {
    const html = render();
    const toolbar = html.indexOf('data-portfolio="compteur"');
    const chart = html.indexOf('data-chart="avancement"');
    const synth = html.indexOf('id="portfolio-priorites-title"');
    expect(toolbar).toBeGreaterThan(0);
    expect(synth).toBeGreaterThan(toolbar);
    expect(chart).toBeGreaterThan(synth);
    expect(html.indexOf('data-portfolio="projets"')).toBeGreaterThan(chart);
  });
  it('suit la même recherche que la synthèse', () => {
    const html = render('alpha');
    const table = html.slice(html.indexOf('data-chart="avancement"'), html.indexOf('data-portfolio="projets"'));
    expect(table).toContain('P1 — Alpha');
    expect(table).not.toContain('Gamma');
    expect(render('zzz')).not.toContain('data-chart="avancement"');
  });
});

group('montage dans les écrans existants : ajout seulement', () => {
  const read = (p: string) => fs.readFileSync(cheminDe(new URL(`../../src/renderer/features/${p}`, import.meta.url)), 'utf8');
  it('onglet Budget : après les alertes et les lignes, sous « Détail des calculs » (NOV-12, audit du 21/12)', () => {
    const s = read('finance/BudgetTab.tsx');
    expect(s.indexOf('<BudgetChart summary={s} />')).toBeGreaterThan(s.indexOf('data-finance="alertes"'));
    expect(s.indexOf('<BudgetChart summary={s} />')).toBeGreaterThan(s.indexOf('aria-labelledby="finance-lines-title" data-finance="lignes"'));
    expect(s.indexOf('<BudgetChart summary={s} />')).toBeGreaterThan(s.indexOf('data-finance="detail-calculs"'));
  });
  it('encart du tableau de bord : sous la liste cockpit-figures, qui reste', () => {
    const s = read('finance/BudgetCockpitCard.tsx');
    expect(s).toContain('<dl className="cockpit-figures">');
    expect(s.indexOf('<BudgetCockpitChart summary={s} />')).toBeGreaterThan(s.indexOf('</dl>'));
  });
  it('seul echarts-setup.ts importe ECharts ; aucun écran ne le connaît', () => {
    const chartDir = cheminDe(new URL('../../src/renderer/components/chart/', import.meta.url));
    for (const f of fs.readdirSync(chartDir)) {
      const text = fs.readFileSync(chartDir + f, 'utf8');
      if (f === 'echarts-setup.ts' || f.endsWith('.d.ts')) continue;
      expect(text, f).not.toMatch(/from 'echarts/);
    }
    for (const p of ['finance/BudgetChart.tsx', 'finance/BudgetCockpitChart.tsx', 'portfolio/ProgressChart.tsx']) expect(read(p), p).not.toMatch(/echarts/i);
    expect(fs.readFileSync(chartDir + 'loader.ts', 'utf8')).toContain("import('./echarts-setup')");
  });
});
