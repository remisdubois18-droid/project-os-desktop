/**
 * BAO-16, relance D-264/D-265, étape E5 (UC-15) — graphique du budget dans le PDF du tableau de bord.
 * - Modèle du noyau (`core/documents/chart-svg.ts`) : validation stricte (nombres finis, libellés courts sans balise ni
 *   `]]>`, tons d'une liste fermée, séries et points bornés, champs inconnus refusés), copie neuve.
 * - Écrivain SVG : balises et attributs fixés par le code, attributs entre guillemets doubles, aucun `<script>`, `href`,
 *   `url(`, `foreignObject`, `on*=` ; texte hostile échappé (même appelé sans validation).
 * - Figure « graphique » de `printHtml` : modèle revalidé, SVG en ligne puis tableau équivalent ; `PRINT_CSP` inchangée ;
 *   borne du nombre de figures ; classeur : les valeurs en tableau, sans formule.
 * - Tableau de bord : section `budgetChart`, figure par `budgetCockpitChartModel` (la règle de l'écran) ; sans lecture du
 *   budget, aucune figure ni tableau du graphique.
 */
import { describe, expect, it } from 'vitest';
import type { BudgetSummary } from '../../src/core/contracts/api/finance';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { computeCockpit } from '../../src/core/domain/cockpit';
import { budgetCockpitChartModel, CHART_LIMITS, chartSvg, chartTable, checkChartModel, type ChartModel } from '../../src/core/documents/chart-svg';
import { dashboardExportPlan, dashboardPrintDocument, type DashboardPrintInput } from '../../src/core/documents/dashboard-print';
import { PRINT_CSP, PRINT_MAX_FIGURES, printHtml, type PrintDocument } from '../../src/core/documents/print-html';
import { printWorkbook, printWorkbookRows } from '../../src/core/documents/print-workbook';
import { withRecommendedFinance } from '../../src/core/finance';
import { formatAmount } from '../../src/core/finance/format';
import { simpleMethod } from '../../src/core/methods/builtin';
import type { DashboardOverlay } from '../../src/core/ui/layout';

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
  byCategory: [],
  byState: [],
  alerts: [],
  explanations: [],
  types: [],
  ...over,
});

const model = (over: Record<string, unknown> = {}): ChartModel =>
  ({
    title: 'Totaux du budget',
    categoryHeader: 'Mesure',
    categoryNoun: ['montant', 'montants'],
    categories: ['Prévu', 'Engagé'],
    series: [{ key: 'amount', label: 'Montant', tone: 'planned', values: [17000, 13500] }],
    unit: { kind: 'amount', currency: 'EUR' },
    ...over,
  }) as ChartModel;
const series = (over: Record<string, unknown> = {}) => [{ key: 'amount', label: 'Montant', tone: 'planned', values: [17000, 13500], ...over }];

const refused = (input: unknown) => {
  try {
    checkChartModel(input);
  } catch (e) {
    return (e as { code?: string }).code;
  }
  return 'accepté';
};

/** Chaque balise du SVG : nom fixe, attributs `nom="valeur"` seulement, sans guillemet ni chevron dans une valeur. */
const TAG = /^<\/?[a-z]+( [a-zA-Z0-9:-]+="[^"<>]*")*\/?>$/;
const tags = (svg: string) => svg.match(/<[^>]*>/g) ?? [];

const HOSTILE = `R&D < 5 "x" 'y'`;

describe('E5 — modèle de graphique du noyau : validation', () => {
  it('modèle valide accepté et copié (l’objet reçu n’est plus relu)', () => {
    const input = model();
    const out = checkChartModel(input);
    expect(out).toEqual(input);
    expect(out).not.toBe(input);
    (input.series[0]!.values as number[])[0] = Number.POSITIVE_INFINITY;
    input.categories[0] = '<script>';
    expect(out.series[0]!.values[0]).toBe(17000);
    expect(out.categories[0]).toBe('Prévu');
  });

  it('le modèle du graphique du budget (règle de l’écran) passe la validation', () => {
    const m = budgetCockpitChartModel(summary());
    expect(m.categories).toEqual(['Prévu', 'Engagé', 'Enveloppe']);
    expect(m.categoryTones).toEqual(['planned', 'committed', 'envelope']);
    expect(checkChartModel(m)).toEqual(m);
  });

  it('nombres : infini, NaN, texte, hors bornes refusés ; valeur absente (`null`) admise', () => {
    for (const v of [Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY, Number.NaN, '12', undefined, CHART_LIMITS.maxAbsValue * 10]) {
      expect(refused(model({ series: series({ values: [v, 1] }) })), String(v)).toBe('VALIDATION');
    }
    expect(checkChartModel(model({ series: series({ values: [null, -5] }) })).series[0]!.values).toEqual([null, -5]);
  });

  it('libellés : balise, `]]>`, contrôle, vide, trop long refusés (titre, catégorie, série, devise) ; `& < " \'` admis', () => {
    for (const bad of ['<b>Prévu</b>', 'Prévu</x', '<!-- x -->', '<?xml?>', 'a ]]> b', 'ligne\nsuite', '   ', 'x'.repeat(CHART_LIMITS.maxLabelSigns + 1)]) {
      expect(refused(model({ title: bad })), `titre ${bad}`).toBe('VALIDATION');
      expect(refused(model({ categories: [bad, 'Engagé'] })), `catégorie ${bad}`).toBe('VALIDATION');
      expect(refused(model({ series: series({ label: bad }) })), `série ${bad}`).toBe('VALIDATION');
      expect(refused(model({ unit: { kind: 'amount', currency: bad } })), `devise ${bad}`).toBe('VALIDATION');
    }
    expect(checkChartModel(model({ categories: [HOSTILE, 'Engagé'] })).categories[0]).toBe(HOSTILE);
  });

  it('tons : liste fermée (série et catégories)', () => {
    expect(refused(model({ series: series({ tone: 'red' }) }))).toBe('VALIDATION');
    expect(refused(model({ series: series({ tone: 'url(#x)' }) }))).toBe('VALIDATION');
    expect(refused(model({ categoryTones: ['planned', '#ff0000'] }))).toBe('VALIDATION');
    expect(refused(model({ categoryTones: ['planned'] }))).toBe('VALIDATION');
    expect(checkChartModel(model({ categoryTones: ['planned', 'committed'] })).categoryTones).toEqual(['planned', 'committed']);
  });

  it('bornes : trop de séries, trop de points, série vide, valeurs en nombre faux', () => {
    const many = Array.from({ length: CHART_LIMITS.maxSeries + 1 }, (_, i) => ({ key: `s${i}`, label: `S${i}`, tone: 'planned', values: [1, 2] }));
    expect(refused(model({ series: many }))).toBe('VALIDATION');
    expect(refused(model({ series: many.slice(0, CHART_LIMITS.maxSeries) }))).toBe('accepté');
    const cats = Array.from({ length: CHART_LIMITS.maxCategories + 1 }, (_, i) => `C${i}`);
    expect(refused(model({ categories: cats, series: series({ values: cats.map(() => 1) }) }))).toBe('VALIDATION');
    expect(refused(model({ series: [] }))).toBe('VALIDATION');
    expect(refused(model({ categories: [], series: series({ values: [] }) }))).toBe('VALIDATION');
    expect(refused(model({ series: series({ values: [1] }) }))).toBe('VALIDATION');
    expect(refused(model({ series: series({ values: [1, 2, 3] }) }))).toBe('VALIDATION');
  });

  it('champs inconnus et formes fausses refusés : jamais du SVG ni une image fournie', () => {
    expect(refused(model({ svg: '<svg/>' }))).toBe('VALIDATION');
    expect(refused(model({ series: series({ shape: 'line' }) }))).toBe('VALIDATION');
    expect(refused('<svg onload="x"/>')).toBe('VALIDATION');
    expect(refused(null)).toBe('VALIDATION');
    expect(refused([model()])).toBe('VALIDATION');
    expect(refused(model({ unit: { kind: 'image' } }))).toBe('VALIDATION');
    expect(refused(model({ unit: { kind: 'percent', href: 'x' } }))).toBe('VALIDATION');
    expect(refused(model({ categoryNoun: ['montant'] }))).toBe('VALIDATION');
  });

  // Relance 3 (relecture de niveau 3 d'E5, m1) : la borne est contrôlée sur la longueur, puis la liste est copiée ; une
  // copie par l'itérateur passerait la borne (tableau de 2 éléments dont l'itérateur en rend 5 000).
  it('m1 — itérateur piégé : la borne vaut pour la copie (copie par index, jamais par l’itérateur)', () => {
    const trapped = <T,>(shown: T[], yielded: T[]): T[] => {
      const a = [...shown];
      Object.defineProperty(a, Symbol.iterator, { value: function* () { yield* yielded; } });
      return a;
    };
    const many = Array.from({ length: 5000 }, (_, i) => `C${i}`);
    // Constat de la relecture : catégories piégées et 5 000 valeurs → 5 000 catégories admises (SVG de 2,3 Mo). Refusé.
    expect(refused(model({ categories: trapped(['Prévu', 'Engagé'], many), series: series({ values: many.map(() => 1) }) }))).toBe('VALIDATION');
    // Valeurs piégées : seules les deux valeurs comptées sont copiées.
    const out = checkChartModel(model({ series: series({ values: trapped([1, 2], many.map(() => 1)) }) }));
    expect(out.categories).toEqual(['Prévu', 'Engagé']);
    expect(out.series[0]!.values).toEqual([1, 2]);
    expect(chartSvg(out).svg.length).toBeLessThan(20_000);
    const fifty = Array.from({ length: 50 }, (_, i) => ({ key: `s${i}`, label: `S${i}`, tone: 'planned', values: [1, 2] }));
    expect(checkChartModel(model({ series: trapped(series(), fifty) })).series).toHaveLength(1);
    // Longueur qui n'est pas un entier (liste mandataire) : refusée, jamais lue comme 0 (borne basse contournée).
    const liar = new Proxy(['Prévu', 'Engagé'], { get: (t, k, r) => (k === 'length' ? 'beaucoup' : Reflect.get(t, k, r)) });
    expect(refused(model({ categories: liar, series: series({ values: [] }) }))).toBe('VALIDATION');
  });

  // Relance 3 (m2) : caractères invisibles ou trompeurs refusés dans tout libellé, famille par famille (même liste que le
  // noyau : `CONTROL_CHARS` de `domain/board-print.ts`, marques de direction de `domain/project-relay.ts`, largeur nulle de
  // `domain/board-paste.ts`, non-caractères et moitiés isolées de `documents/xml.ts`).
  const FAMILIES: [string, string[]][] = [
    ['contrôles C0', ['\u0000', '\u0001', '\t', '\r', '\u001f']],
    ['contrôles C1', ['\u007f', '\u0080', '\u0085', '\u009b', '\u009f']],
    ['marques bidirectionnelles', ['‪', '‫', '‬', '‭', '‮', '⁦', '⁧', '⁨', '⁩', '‎', '‏', '؜']],
    ['largeur nulle', ['​', '‌', '‍', '⁠', '﻿']],
    ['séparateur de ligne U+2028', [' ']],
    ['séparateur de paragraphe U+2029', [' ']],
    ['non-caractères U+FFFE et U+FFFF', ['￾', '￿']],
    ['moitiés isolées de paire', ['\ud800', '\udbff', '\udc00', '\udfff', '\udc00\ud800']],
  ];
  it.each(FAMILIES)('m2 — %s : refusés (titre, catégorie, série, devise)', (_family, chars) => {
    for (const c of chars) {
      const bad = `Pré${c}vu`;
      const at = `U+${c.codePointAt(0)!.toString(16).toUpperCase().padStart(4, '0')}`;
      expect(refused(model({ title: bad })), `titre ${at}`).toBe('VALIDATION');
      expect(refused(model({ categories: [bad, 'Engagé'] })), `catégorie ${at}`).toBe('VALIDATION');
      expect(refused(model({ series: series({ label: bad }) })), `série ${at}`).toBe('VALIDATION');
      expect(refused(model({ unit: { kind: 'amount', currency: `E${c}` } })), `devise ${at}`).toBe('VALIDATION');
    }
  });
  it('m2 — texte ordinaire admis : accents, apostrophe typographique, tiret, espace insécable, paire complète (emoji)', () => {
    for (const ok of ['Réalisé', 'l’été', 'Enveloppe – 2026', '17 000', '17 000', 'Prévu 💶', 'Montant 𝔸']) {
      expect(refused(model({ categories: [ok, 'Engagé'] })), ok).toBe('accepté');
    }
  });
  it('D12 — emoji composés admis (D-267, réponse 1) : famille (ZWJ entre pictogrammes), cœur rouge (sélecteur après un pictogramme)', () => {
    for (const ok of ['Équipe \u{1f468}\u200d\u{1f469}\u200d\u{1f467}', 'Budget ❤\ufe0f']) {
      expect(refused(model({ title: ok })), `titre ${ok}`).toBe('accepté');
      expect(refused(model({ categories: [ok, 'Engagé'] })), `catégorie ${ok}`).toBe('accepté');
    }
    for (const bad of ['a\u200db', 'a\ufe0f', '\u200d\u{1f468}']) expect(refused(model({ title: bad })), JSON.stringify(bad)).toBe('VALIDATION');
  });

  it('le message de refus ne recopie jamais le texte reçu', () => {
    try {
      checkChartModel(model({ title: '<script>alert(1)</script>' }));
      expect.unreachable();
    } catch (e) {
      expect((e as Error).message).not.toContain('script');
      expect((e as Error).message).toContain('Graphique refusé');
    }
  });
});

describe('E5 — écrivain SVG', () => {
  it('balises et attributs fixés par le code ; aucun script, lien, ressource, style ni gestionnaire', () => {
    const { svg, width, height } = chartSvg(checkChartModel(budgetCockpitChartModel(summary())), { title: 'Graphique du budget' });
    expect(width).toBeGreaterThan(0);
    expect(height).toBeGreaterThan(0);
    expect(svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg"')).toBe(true);
    for (const t of tags(svg)) expect(t, t).toMatch(TAG);
    for (const t of tags(svg)) expect(t, t).not.toMatch(/\son[a-z]+=/i);
    expect(svg).not.toMatch(/<script|foreignObject|href|url\(|style=|<image|<use|<a[\s>]|javascript:/i);
    expect(svg).toContain('<title>Graphique du budget</title>');
    // Valeurs écrites comme à l'écran ; palette fixe (aucune autre couleur).
    expect(svg).toContain(`${formatAmount(17000)} EUR`);
    const fills = new Set([...svg.matchAll(/fill="([^"]*)"/g)].map((m) => m[1]));
    for (const f of fills) expect(['#ffffff', '#111111', '#4a5465', '#2b5797', '#c2620a', '#7a4fc4']).toContain(f);
    expect(fills).toContain('#c2620a');
  });

  it('texte hostile dans les libellés : échappé, jamais une balise ni un attribut', () => {
    const m = checkChartModel(model({ title: HOSTILE, categories: [HOSTILE, 'Engagé'], series: [{ key: 'a', label: HOSTILE, tone: 'planned', values: [1, 2] }, { key: 'b', label: 'B', tone: 'actual', values: [3, null] }], unit: { kind: 'count', label: '&"' } }));
    const { svg } = chartSvg(m);
    expect(svg).toContain('R&amp;D &lt; 5 &quot;x&quot; \'y\'');
    expect(svg).not.toContain('R&D');
    expect(svg).not.toContain('"x"');
    for (const t of tags(svg)) expect(t, t).toMatch(TAG);
  });

  it('défense en profondeur : appelé sans validation, `<script>`, `]]>`, `onload=` restent du texte', () => {
    const raw = model({ title: '<script>alert(1)</script>', categories: ['a ]]> b', '<img src=x onerror="y">'] });
    const { svg } = chartSvg(raw);
    expect(svg).not.toMatch(/<script|<img|]]>/);
    expect(svg).toContain('&lt;script&gt;');
    expect(svg).toContain(']]&gt;');
    for (const t of tags(svg)) expect(t, t).toMatch(TAG);
  });

  it('valeur absente : aucune barre, « — » écrit ; plusieurs séries : légende', () => {
    const m = checkChartModel(model({ series: [{ key: 'a', label: 'Prévu', tone: 'planned', values: [5, null] }, { key: 'b', label: 'Engagé', tone: 'committed', values: [4, 3] }] }));
    const { svg } = chartSvg(m);
    // Fond blanc, 3 barres, 2 carrés de légende.
    expect(svg.match(/<rect /g)).toHaveLength(1 + 3 + 2);
    expect(svg).toContain('>—</text>');
    expect(svg).toContain('>Engagé</text>');
  });

  it('tableau équivalent : en-tête des catégories puis séries ; valeurs avec unité ; « — » si absente', () => {
    expect(chartTable(checkChartModel(model({ series: series({ values: [17000, null] }) })))).toEqual({ columns: ['Mesure', 'Montant'], rows: [['Prévu', `${formatAmount(17000)} EUR`], ['Engagé', '—']] });
    expect(chartTable(checkChartModel(model({ unit: { kind: 'percent' }, series: series({ values: [12.4, 99.6] }) }))).rows).toEqual([['Prévu', '12 %'], ['Engagé', '100 %']]);
  });
});

const baseDoc = (figures: PrintDocument['figures']): PrintDocument => ({ title: 'T', tables: [{ heading: 'Budget', columns: ['Mesure', 'Montant'], rows: [['Prévu', '17 000 EUR']] }], footer: 'f', orientation: 'portrait', figures });
const chartFigure = (chart: unknown = budgetCockpitChartModel(summary()), heading = 'Graphique du budget') => ({ kind: 'chart', heading, chart }) as never;

describe('E5 — figure « graphique » de `printHtml`', () => {
  it('SVG en ligne après les tableaux, puis son tableau équivalent ; politique de contenu inchangée', () => {
    expect(PRINT_CSP).toBe("default-src 'none'; style-src 'unsafe-inline'; script-src 'none'; img-src 'none'; font-src 'none'; connect-src 'none'; base-uri 'none'; form-action 'none'");
    const html = printHtml(baseDoc([chartFigure()]));
    expect(html).toContain(`content="${PRINT_CSP.replace(/'/g, "'")}"`);
    const h2 = html.indexOf('<h2>Graphique du budget</h2>');
    const svg = html.indexOf('<svg ');
    const table = html.indexOf('<table>', svg);
    expect(h2).toBeGreaterThan(html.indexOf('<h2>Budget</h2>'));
    expect(svg).toBeGreaterThan(h2);
    expect(table).toBeGreaterThan(html.indexOf('</svg>'));
    const equivalent = html.slice(table, html.indexOf('</table>', table));
    expect(equivalent).toContain('<th>Mesure</th><th>Montant</th>');
    expect(equivalent).toContain(`<td>Enveloppe</td><td>${formatAmount(20000)} EUR</td>`);
    expect(html).not.toMatch(/<script|foreignObject|href=|url\(|<img/i);
    // Un document sans figure est inchangé.
    expect(printHtml(baseDoc(undefined))).toBe(printHtml(baseDoc([])));
  });

  it('le modèle est revalidé par `printHtml` : invalide, champ en plus, SVG fourni, type inconnu refusés', () => {
    const code = (d: PrintDocument) => {
      try {
        printHtml(d);
      } catch (e) {
        return (e as { code?: string }).code;
      }
      return 'imprimé';
    };
    expect(code(baseDoc([chartFigure(model({ series: series({ values: [Number.POSITIVE_INFINITY, 1] }) }))]))).toBe('VALIDATION');
    expect(code(baseDoc([chartFigure(model({ categories: ['<b>x</b>', 'y'] }))]))).toBe('VALIDATION');
    expect(code(baseDoc([chartFigure('<svg><script>alert(1)</script></svg>')]))).toBe('VALIDATION');
    expect(code(baseDoc([{ kind: 'chart', chart: model(), svg: '<svg/>' } as never]))).toBe('VALIDATION');
    expect(code(baseDoc([{ kind: 'image', model: model() } as never]))).toBe('VALIDATION');
    expect(code(baseDoc([chartFigure()]))).toBe('imprimé');
  });

  // Relance 3 (m4, mutation E2) : les cellules du tableau équivalent passent par l'échappement de `printHtml`.
  it('tableau équivalent : `&` et `<` d’une cellule échappés (libellé admis par la validation)', () => {
    const html = printHtml(baseDoc([chartFigure(model({ categories: ['R&D < 5', 'A<1'], unit: { kind: 'amount', currency: 'E&<2' } }))]));
    const svgEnd = html.indexOf('</svg>');
    const equivalent = html.slice(html.indexOf('<table>', svgEnd), html.indexOf('</table>', svgEnd));
    expect(equivalent).toContain('<td>R&amp;D &lt; 5</td>');
    expect(equivalent).toContain('<td>A&lt;1</td>');
    expect(equivalent).toContain(`<td>${formatAmount(17000)} E&amp;&lt;2</td>`);
    expect(equivalent).not.toMatch(/R&D|<1|&<2/);
  });

  it('titre de figure hostile : échappé', () => {
    const html = printHtml(baseDoc([chartFigure(model(), '<script>x</script>')]));
    expect(html).not.toContain('<script>');
    expect(html).toContain('<h2>&lt;script&gt;x&lt;/script&gt;</h2>');
  });

  it(`borne du nombre de figures : ${PRINT_MAX_FIGURES} admises, une de plus refusée`, () => {
    const figs = (n: number) => Array.from({ length: n }, () => chartFigure());
    expect(printHtml(baseDoc(figs(PRINT_MAX_FIGURES))).match(/<svg /g)).toHaveLength(PRINT_MAX_FIGURES);
    expect(() => printHtml(baseDoc(figs(PRINT_MAX_FIGURES + 1)))).toThrow(/plus de 20 figures/);
  });
});

describe('E5 — classeur : les valeurs du graphique en tableau, sans formule', () => {
  it('tableau équivalent après les tableaux ; cellules en texte ; schéma toujours ignoré', () => {
    const d = baseDoc([chartFigure(model({ categories: ['=1+1', '@SOMME(A1)'] }))]);
    const rows = printWorkbookRows(d);
    const at = rows.findIndex((r) => r[0] === 'Graphique du budget');
    expect(at).toBeGreaterThan(rows.findIndex((r) => r[0] === 'Budget'));
    expect(rows[at + 1]).toEqual(['Mesure', 'Montant']);
    expect(rows[at + 2]).toEqual(['=1+1', `${formatAmount(17000)} EUR`]);
    const wb = printWorkbook(d);
    expect(wb.ignoredFigures).toBe(0);
    const sheet = wb.parts.find((p) => p.name === 'xl/worksheets/sheet1.xml')!.text;
    expect(sheet).not.toContain('<f>');
    expect(sheet).toContain('=1+1');
    expect(printWorkbook(baseDoc([{ heading: 'Schéma', model: { kind: 'flow', nodes: [], edges: [] } } as never])).ignoredFigures).toBe(1);
    expect(() => printWorkbook(baseDoc([chartFigure(model({ title: '<b>' }))]))).toThrow(/Graphique refusé/);
  });
});

const TODAY = '2031-02-01';
const def: MethodDefinition = withRecommendedFinance(simpleMethod);
const overlay = (over: Partial<DashboardOverlay>): DashboardOverlay => ({ format: 'project-os/ui-dashboard', version: 1, methodKey: 'm', seenMethodVersion: '1', order: [], hidden: [], known: [], ...over });
const dash = (extra: Partial<DashboardPrintInput> = {}, o: DashboardOverlay | null = null) => {
  const plan = dashboardExportPlan({ def, moduleData: {}, overlay: o, methodVersion: '1' });
  return dashboardPrintDocument({ projectName: 'P', projectCode: null, today: TODAY, projectActive: true, def, cockpit: computeCockpit(def, [], TODAY), items: [], cards: plan.cards, omitted: plan.omitted, footer: 'f', ...extra });
};

describe('E5 — tableau de bord : le graphique du budget', () => {
  it('le plan demande `budgetChart` avec l’encart « Budget » affiché, jamais s’il est masqué', () => {
    expect(dashboardExportPlan({ def, moduleData: {}, overlay: null, methodVersion: '1' }).sections).toEqual(expect.arrayContaining(['budget', 'budgetChart']));
    const masked = dashboardExportPlan({ def, moduleData: {}, overlay: overlay({ hidden: ['module:finance'] }), methodVersion: '1' });
    expect(masked.sections).not.toContain('budgetChart');
    expect(masked.sections).not.toContain('budget');
  });

  it('budget lu et graphique demandé : figure par la règle de l’écran (`budgetCockpitChartModel`), validée', () => {
    const budget = summary();
    const d = dash({ budget, budgetChart: true });
    expect(d.figures).toEqual([{ kind: 'chart', heading: 'Graphique du budget', chart: budgetCockpitChartModel(budget) }]);
    const html = printHtml(d);
    expect(html).toContain('<h2>Graphique du budget</h2>');
    expect(html.match(/<svg /g)).toHaveLength(1);
  });

  it('droits : sans lecture du budget, ni figure, ni tableau du graphique, aucun signe d’existence', () => {
    for (const d of [dash({ budgetChart: true }), dash({})]) {
      expect(d.figures ?? []).toEqual([]);
      const html = printHtml(d);
      expect(html).not.toMatch(/<svg|Graphique|Totaux du budget/);
      expect(JSON.stringify(printWorkbookRows(d))).not.toMatch(/Graphique|Totaux du budget/);
    }
  });

  // Relance 3 (m4, mutation D3) : la figure suit l'encart « Budget » du plan, jamais le seul budget lu.
  it('encart « Budget » masqué : pas de figure, même budget lu et graphique demandé', () => {
    const hidden = overlay({ hidden: ['module:finance'] });
    const d = dash({ budget: summary(), budgetChart: true }, hidden);
    expect(d.figures ?? []).toEqual([]);
    expect(printHtml(d)).not.toMatch(/<svg|Graphique du budget/);
    expect(JSON.stringify(printWorkbookRows(d))).not.toMatch(/Graphique du budget|Totaux du budget/);
    // Témoin : même entrée, encart affiché.
    expect(dash({ budget: summary(), budgetChart: true }).figures).toHaveLength(1);
  });

  it('graphique non demandé, budget non configuré, aucune mesure : pas de figure (comme l’écran)', () => {
    expect(dash({ budget: summary() }).figures ?? []).toEqual([]);
    expect(dash({ budget: summary({ configured: false, explanations: [{ text: 'Non configuré.' } as never] }), budgetChart: true }).figures ?? []).toEqual([]);
    const none = summary({ measures: summary().measures.map((m) => ({ ...m, available: false })), envelope: null });
    expect(dash({ budget: none, budgetChart: true }).figures ?? []).toEqual([]);
  });

  it('libellé refusé par la validation : pas de figure, une phrase le dit à la place du graphique, l’export reste possible', () => {
    const odd = summary({ measures: [{ key: 'planned', label: 'Prévu <HT>', available: true }] });
    const d = dash({ budget: odd, budgetChart: true });
    expect(d.figures ?? []).toEqual([]);
    const t = d.tables.find((x) => x.heading === 'Graphique du budget')!;
    expect(t.rows[0]![0]).toMatch(/n’a pas pu être dessiné/);
    expect(t.rows[0]![0]).not.toContain('<HT>');
    expect(() => printHtml(d)).not.toThrow();
  });
});
