/**
 * BAO-24, étape 2b (UC-18 ; D-274 ; niveau 3, règle des fuites D-267) — écran : section « Valeur acquise » de l'onglet Budget,
 * rendue (`react-dom/server`) à partir du vrai calcul (`computeEarnedValue`, cas chiffré de la fiche) et des vraies réponses sans
 * chiffre (`earnedValueHidden`). Seuls `useQuery` et l'appel au serveur sont remplacés.
 *
 * - la section n'est lue que si l'aperçu des droits (`permissionFor`, sans trace) rend `'yes'` ; `'partial'` vaut un refus ;
 *   la lecture passe par `callIfAllowed`, jamais par `call` ;
 * - chiffres seulement si `status === 'shown'` et `peopleReason !== 'no_right'` ; sinon la phrase de `message`, seule ;
 * - aucun chiffre gardé après une relecture en échec, un droit perdu, ou pour un autre projet ;
 * - aucun calcul à l'écran : les valeurs, les explications et les notes du serveur, telles quelles.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { EarnedValueSummary } from '../../src/core/contracts/api/finance';

let query: { data: unknown; error: unknown } = { data: undefined, error: null };
const queryArgs: unknown[][] = [];
vi.mock('../../src/renderer/api/hooks', () => ({
  useQuery: (...args: unknown[]) => {
    queryArgs.push(args);
    return { ...query, loading: false, reload: () => undefined };
  },
}));
(globalThis as unknown as { window: object }).window = { addEventListener: () => undefined, removeEventListener: () => undefined };

const nodeFs = 'node:fs';
const fs = (await import(nodeFs)) as { readFileSync(p: string, e: string): string; readdirSync(p: string): string[] };
const { EARNED_VALUE_TEXT, computeEarnedValue, earnedValueHidden, earnedValueShown } = await import('../../src/core/finance');
const { EARNED_VALUE_FAILED, EarnedValueSection, EarnedValueView, earnedValueChartModel, loadEarnedValue } = await import('../../src/renderer/features/finance/EarnedValueSection');

/** Cas chiffré de la fiche au 31/03/2026 : VP 5 000, VA 3 500, CR 4 300, CPI 0,81, SPI 0,70, budget 6 000, projection 7 371,43. */
const NOTE = 'Note d’essai : le temps passé et les taux sont ceux d’aujourd’hui.';
const result = () =>
  computeEarnedValue({
    asOf: '2026-03-31',
    periodKind: 'month',
    calendar: null,
    tasks: [
      { cost: 3000, shares: { '2026-01': 1000, '2026-02': 1000, '2026-03': 1000 }, done: true, actuals: [{ date: '2026-01-31', amount: 1100 }, { date: '2026-02-27', amount: 1100 }, { date: '2026-03-10', amount: 1100 }] },
      { cost: 2000, shares: { '2026-03': 1000, '2026-04': 1000 }, done: false, spent: 1, remaining: 3, actuals: [{ date: '2026-03-05', amount: 300 }, { date: '2026-03-25', amount: 300 }] },
      // T3 annulée (D-264) : hors de la valeur acquise, son réalisé valorisé daté compté au coût réel dans un second jeu seulement.
    ],
    lines: [{ planned: 1000, actual: 400, date: '2026-02-15', done: false }],
  });
const shown = (peopleReason: 'counted' | 'no_rate' | 'no_load' = 'counted'): EarnedValueSummary =>
  earnedValueShown(result(), { peopleReason, linesCounted: true, currency: '€', notes: [{ key: 'note.progress', text: NOTE }] });
const load = (summary: EarnedValueSummary | null, right: 'yes' | 'no' | 'partial' = 'yes', projectId = 'p') => ({ projectId, right, summary });
const plain = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/&#x27;/g, '’').replace(/\s+/g, ' ');
const view = (data: unknown, error: unknown = null, projectId = 'p') => renderToStaticMarkup(createElement(EarnedValueView, { projectId, state: { data, error } } as never)).replace(/\s/g, ' ');
/** Un montant suivi de sa devise, ou un indice « 0,81 » : ce qu'aucun état sans chiffre ne doit montrer. */
const FIGURE = /\d\s?€|\d,\d\d/;

describe('2b — lecture : l’aperçu des droits d’abord, puis `callIfAllowed`', () => {
  const deps = (right: 'yes' | 'no' | 'partial', answer: EarnedValueSummary | null = shown()) => {
    const asked: unknown[][] = [];
    const calls: unknown[][] = [];
    return {
      asked,
      calls,
      d: {
        permissionFor: async (...a: unknown[]) => {
          asked.push(a);
          return right;
        },
        callIfAllowed: (async (...a: unknown[]) => {
          calls.push(a);
          return answer;
        }) as never,
      },
    };
  };

  it('aperçu « no » : aucun appel `finance.earnedValue`, rien à montrer', async () => {
    const x = deps('no');
    expect(await loadEarnedValue('p', x.d)).toEqual({ projectId: 'p', right: 'no', summary: null });
    expect(x.asked).toEqual([['finance.earnedValue', 'p']]);
    expect(x.calls).toEqual([]);
  });

  it('aperçu « partial » : traité comme un refus, aucun appel', async () => {
    const x = deps('partial');
    expect(await loadEarnedValue('p', x.d)).toEqual({ projectId: 'p', right: 'partial', summary: null });
    expect(x.calls).toEqual([]);
    expect(view(await loadEarnedValue('p', x.d))).toBe('');
  });

  it('aperçu « yes » : un seul appel, par `callIfAllowed`, pour ce projet, sans date d’état (celle du jour, lue par le serveur)', async () => {
    const x = deps('yes');
    const out = await loadEarnedValue('p', x.d);
    expect(x.asked).toEqual([['finance.earnedValue', 'p']]);
    expect(x.calls).toEqual([['finance.earnedValue', { projectId: 'p' }, 'p']]);
    expect(out).toEqual({ projectId: 'p', right: 'yes', summary: shown() });
  });

  it('`callIfAllowed` qui s’abstient (droit perdu entre les deux lectures) : rien à montrer', async () => {
    const x = deps('yes', null);
    const out = await loadEarnedValue('p', x.d);
    expect(out).toEqual({ projectId: 'p', right: 'yes', summary: null });
    expect(view(out)).toBe('');
  });

  it('source : ni `call` ni `callFor` dans les fichiers de la section ; `permissionFor` puis `callIfAllowed` ; relecture à tout avis', () => {
    const dir = 'src/renderer/features/finance/';
    const files = fs.readdirSync(dir).filter((f) => /^EarnedValue.*\.tsx$/.test(f));
    expect(files).toEqual(['EarnedValueSection.tsx']);
    const src = fs.readFileSync(dir + files[0], 'utf8');
    expect(src).not.toMatch(/\bcall\(|\bcallFor\b|api\/client/);
    expect(src).toMatch(/permissionFor/);
    expect(src).toMatch(/callIfAllowed/);
    expect(src).not.toMatch(/asOf\s*:/);
  });
});

describe('2b — section « Valeur acquise » : chiffres du serveur, tels quels', () => {
  it('cas chiffré : quatre montants, CPI « 0,81 » et SPI « 0,70 » avec leur phrase, date d’état écrite d’après `asOf`', () => {
    const html = view(load(shown()));
    const text = plain(html);
    expect(html).toContain('data-finance="valeur-acquise"');
    expect(html).toContain('data-finance-ev="counted"');
    expect(text).toContain('Date d’état : 31/03/2026');
    const kpi = (key: string) => plain(html.match(new RegExp(`data-finance="valeur-acquise-${key}".*?</section>`))![0]);
    expect(kpi('plannedValue')).toMatch(/Valeur planifiée 5 000 €/);
    expect(kpi('earnedValue')).toMatch(/Valeur acquise 3 500 €/);
    expect(kpi('actualCost')).toMatch(/Coût réel 4 300 €/);
    expect(kpi('budgetAtCompletion')).toMatch(/Budget à l’achèvement 6 000 €/);
    expect(kpi('cpi')).toMatch(/Indice de coût \(CPI\) 0,81 .*moins de 1 : plus cher que prévu\./);
    expect(kpi('spi')).toMatch(/Indice de délai \(SPI\) 0,70 .*moins de 1 : en retard sur le prévu\./);
    expect(html).not.toContain('data-finance="valeur-acquise-message"');
  });

  it('règle de calcul : chaque explication du serveur, mot pour mot ; la projection est nommée « projection par la valeur acquise »', () => {
    const s = shown();
    const html = view(load(s));
    const rule = plain(html.match(/data-finance="valeur-acquise-regle".*?<\/ul>/)![0]);
    for (const e of s.explanations.filter((x) => !x.key.startsWith('note.') && x.key !== 'cpi' && x.key !== 'spi')) expect(rule, e.key).toContain(plain(e.text));
    expect(rule).toContain('Projection par la valeur acquise : 7 371,43');
    expect(rule).toContain('Écart de coût : −800');
    expect(plain(html)).not.toMatch(/coût final estimé/i);
  });

  it('notes `note.*` montrées sous la règle de calcul', () => {
    const html = view(load(shown()));
    expect(html).toContain('data-finance="valeur-acquise-notes"');
    expect(html.indexOf('data-finance="valeur-acquise-notes"')).toBeGreaterThan(html.indexOf('data-finance="valeur-acquise-regle"'));
    expect(plain(html.match(/data-finance="valeur-acquise-notes".*?<\/ul>/)![0])).toContain(NOTE);
  });

  it('tableau par période : prévu, cumuls et coût réel du serveur ; « — » pour une valeur absente ; colonne « Coût réel »', () => {
    const html = view(load(shown()));
    const table = html.match(/data-finance="valeur-acquise-periodes".*?<\/table>/)![0];
    const rows = [...table.matchAll(/<tr[^>]*>(.*?)<\/tr>/g)].map((m) => [...m[1]!.matchAll(/<t[hd][^>]*>(.*?)<\/t[hd]>/g)].map((c) => plain(c[1]!).trim()));
    expect(rows[0]).toEqual(['Période', 'Valeur planifiée', 'Valeur planifiée cumulée', 'Coût réel', 'Coût réel cumulé', 'Valeur acquise cumulée']);
    expect(rows.slice(1).map((r) => r.slice(1))).toEqual([
      ['1 000 €', '1 000 €', '1 100 €', '1 100 €', '—'],
      ['2 000 €', '3 000 €', '1 500 €', '2 600 €', '—'],
      ['2 000 €', '5 000 €', '1 700 €', '4 300 €', '3 500 €'],
      ['1 000 €', '6 000 €', '—', '—', '—'],
    ]);
    expect(rows[3]![0]).toMatch(/période de la date d’état/);
  });

  it('graphique : courbe en S des cumuls par période (BAO-24 étape 3 ; tons `planned`, `progress`, `actual`), valeurs du serveur, aucune barre', () => {
    const s = shown();
    const m = earnedValueChartModel(s);
    expect(m.title).toBe('Valeur acquise : courbe en S des cumuls par période');
    expect(m.series.map((x) => [x.label, x.tone, x.shape, x.dashed])).toEqual([
      ['Valeur planifiée cumulée', 'planned', 'line', true],
      ['Valeur acquise cumulée', 'progress', 'line', undefined],
      ['Coût réel cumulé', 'actual', 'line', undefined],
    ]);
    expect(m.categories).toEqual(s.periods.map((p) => p.label));
    expect(m.series.map((x) => x.values)).toEqual([
      [1000, 3000, 5000, 6000],
      [null, null, 3500, null],
      [1100, 2600, 4300, null],
    ]);
    expect(m.unit).toEqual({ kind: 'amount', currency: '€' });
    const html = view(load(s));
    expect(html).toContain('data-chart="valeur-acquise"');
    expect(html).not.toContain('data-chart="budget"');
  });

  it('éléments écartés : le texte du serveur, tel quel', () => {
    const r = computeEarnedValue({
      asOf: '2026-03-31',
      periodKind: 'month',
      calendar: null,
      tasks: [{ cost: 1000, shares: { '2026-02': 1000 }, done: false, cancelled: true, actuals: [{ date: '2026-02-10', amount: 500 }] }],
      lines: [],
    });
    const s = earnedValueShown(r, { peopleReason: 'counted', linesCounted: true, currency: '€', notes: [] });
    expect(s.excluded).toHaveLength(1);
    const html = view(load(s));
    expect(plain(html.match(/data-finance="valeur-acquise-ecartes".*?<\/ul>/)![0])).toContain(plain(s.excluded[0]!.text));
    expect(html).not.toContain('data-finance="valeur-acquise-notes"');
  });

  it('indice non calculable : « — » et la phrase du serveur, jamais 0', () => {
    const r = computeEarnedValue({ asOf: '2026-03-31', periodKind: 'month', calendar: null, tasks: [{ cost: 1000, shares: { '2026-03': 1000 }, done: true, actuals: [] }], lines: [] });
    expect(r.cpi).toBeNull();
    const html = view(load(earnedValueShown(r, { peopleReason: 'counted', linesCounted: true, currency: '€', notes: [] })));
    const cpi = plain(html.match(/data-finance="valeur-acquise-cpi".*?<\/section>/)![0]);
    expect(cpi).toMatch(/Indice de coût \(CPI\) — Comment c’est calculé Indice de coût \(CPI\) non calculable : le coût réel est nul\./);
    expect(cpi).not.toMatch(/0,00/);
  });

  it('`no_rate` et `no_load` : les chiffres **et** la phrase du serveur', () => {
    for (const [reason, phrase] of [
      ['no_rate', EARNED_VALUE_TEXT.noRate],
      ['no_load', EARNED_VALUE_TEXT.noLoad],
    ] as const) {
      const html = view(load(shown(reason)));
      expect(html).toContain(`data-finance-ev="${reason}"`);
      expect(plain(html.match(/data-finance="valeur-acquise-message".*?<\/p>/)![0])).toContain(phrase);
      expect(plain(html)).toMatch(/Valeur planifiée 5 000 €/);
    }
  });
});

describe('2b — états sans chiffre : la phrase du serveur, seule (D-267)', () => {
  const STATES = [
    ['partial_read', EARNED_VALUE_TEXT.partialRead],
    ['no_right', EARNED_VALUE_TEXT.noRight],
    ['not_configured', EARNED_VALUE_TEXT.notConfigured],
    ['unavailable', EARNED_VALUE_TEXT.unavailable],
  ] as const;

  it.each(STATES)('%s : la phrase de `message`, ni chiffre, ni « — », ni devise, ni tableau, ni graphique, ni notes, ni date', (state, phrase) => {
    const html = view(load(earnedValueHidden(state, '2026-03-31')));
    const text = plain(html);
    expect(html).toContain(`data-finance-ev="${state}"`);
    expect(text.trim()).toBe(`Valeur acquise ${phrase}`);
    expect(text).not.toMatch(FIGURE);
    expect(html).not.toMatch(/—|€|<table|data-chart|valeur-acquise-(notes|regle|periodes|ecartes|date)|finance-kpi/);
  });

  it('`no_right` qui porterait des chiffres par erreur : aucun n’est rendu (la section ne se fie pas qu’aux valeurs nulles)', () => {
    const forged: EarnedValueSummary = { ...shown(), peopleReason: 'no_right', message: EARNED_VALUE_TEXT.noRight };
    const html = view(load(forged));
    expect(plain(html).trim()).toBe(`Valeur acquise ${EARNED_VALUE_TEXT.noRight}`);
    expect(html).not.toMatch(/—|€|<table|data-chart|5 000|0,81/);
  });

  it.each(['partial_read', 'not_configured', 'unavailable'] as const)('%s qui porterait des chiffres par erreur : aucun n’est rendu', (status) => {
    const forged: EarnedValueSummary = { ...shown(), status, peopleReason: null, message: 'Phrase du serveur.' };
    const html = view(load(forged));
    expect(plain(html).trim()).toBe('Valeur acquise Phrase du serveur.');
    expect(html).not.toMatch(/—|€|<table|data-chart|5 000|0,81/);
  });

  it('état ou raison inconnus, `message` absent : rien', () => {
    expect(view(load({ ...shown(), status: 'autre' as never }))).toBe('');
    expect(view(load({ ...shown(), peopleReason: null }))).toBe('');
    expect(view(load({ ...shown(), peopleReason: 'autre' as never }))).toBe('');
    expect(view(load({ ...earnedValueHidden('partial_read', '2026-03-31'), message: null }))).toBe('');
  });

  it('la phrase ne dépend ni des taux ni du projet : deux réponses sans chiffre donnent le même rendu', () => {
    expect(view(load(earnedValueHidden('no_right', '2026-03-31')))).toBe(view(load(earnedValueHidden('no_right', '2026-03-31'), 'yes', 'q'), null, 'q'));
  });
});

describe('2b — aucun chiffre gardé (C4 : `useQuery` garde les données précédentes)', () => {
  it('sans le droit (`no`, `partial`), avant la première lecture, ou sans réponse : rien, pas même le titre', () => {
    expect(view(undefined)).toBe('');
    expect(view(load(null, 'no'))).toBe('');
    expect(view(load(shown(), 'no'))).toBe('');
    expect(view(load(shown(), 'partial'))).toBe('');
    expect(view(load(null, 'yes'))).toBe('');
  });

  it('relecture en échec après un affichage : plus aucun chiffre de la lecture précédente, une phrase fixe sans le texte de l’erreur', () => {
    const html = view(load(shown()), { code: 'INTERNAL', message: 'Taux de Paul illisible : 500 €' });
    expect(html).toContain('data-finance-ev="failed"');
    expect(plain(html).trim()).toBe(`Valeur acquise ${EARNED_VALUE_FAILED}`);
    expect(html).not.toMatch(/—|€|<table|data-chart|5 000|0,81|Paul/);
  });

  it('échec sans droit établi (première lecture, ou droit déjà perdu) : rien', () => {
    expect(view(undefined, { code: 'INTERNAL', message: 'x' })).toBe('');
    expect(view(load(null, 'no'), { code: 'INTERNAL', message: 'x' })).toBe('');
  });

  it('données d’un autre projet (changement de projet avant la relecture) : rien', () => {
    expect(view(load(shown(), 'yes', 'autre'))).toBe('');
    expect(view(load(shown(), 'yes', 'autre'), { code: 'INTERNAL', message: 'x' })).toBe('');
  });

  it('données d’une autre forme (résumé du budget, droit seul) : rien, sans lever', () => {
    expect(view({ configured: true, currency: '€', totals: { planned: 5000 }, explanations: [] })).toBe('');
    expect(view('yes')).toBe('');
    expect(view(null)).toBe('');
  });

  it('la section montée lit par `useQuery` sans filtre d’avis (relecture à tout avis) et suit ses données : affichage, puis droit perdu, puis échec', () => {
    const render = () => renderToStaticMarkup(createElement(EarnedValueSection, { projectId: 'p' })).replace(/\s/g, ' ');
    queryArgs.length = 0;
    query = { data: load(shown()), error: null };
    expect(plain(render())).toMatch(/Valeur planifiée 5 000 €/);
    expect(queryArgs).toHaveLength(1);
    expect(queryArgs[0]).toHaveLength(2);
    expect(queryArgs[0]![1]).toEqual(['p']);
    query = { data: load(null, 'no'), error: null };
    expect(render()).toBe('');
    query = { data: load(shown()), error: { code: 'INTERNAL', message: 'x' } };
    expect(render()).not.toMatch(/€|0,81/);
    query = { data: undefined, error: null };
  });
});

describe('2b — mots de l’outil, montage et styles', () => {
  /** Règle de `tests/unit/bao8-mots-outil.test.ts` (D-271, réponses 9 à 11), appliquée aux fichiers de BAO-24 étape 2b. */
  const EXCEPTIONS = /réalisés? valorisés?/giu;
  const FORBIDDEN = /(?<![\p{L}_])(engagé|engagée|engagés|engagées|reste à engager|réalisé|réalisés)(?![\p{L}_])/iu;
  const offending = (text: string) => text.replace(EXCEPTIONS, '').match(FORBIDDEN)?.[0] ?? null;
  const guide = () => {
    const g = fs.readFileSync('docs/guide/06-risques-budget.md', 'utf8');
    const start = g.indexOf('\n### Valeur acquise\n');
    expect(start).toBeGreaterThan(g.indexOf('\n### Coût des ressources au budget\n'));
    const end = g.indexOf('\n## ', start + 1);
    expect(end).toBe(g.indexOf('\n## Charge et capacité\n'));
    // Les retours à la ligne du fichier ne coupent ni un mot de l'outil ni une phrase de l'écran.
    return g.slice(start, end).replace(/\s+/g, ' ');
  };

  it('ni « réalisé » seul ni « engagé » dans la section, sa feuille et le rendu', () => {
    expect(offending('le réalisé du mois')).toBe('réalisé');
    expect(offending('le réalisé valorisé du mois')).toBeNull();
    expect(offending(fs.readFileSync('src/renderer/features/finance/EarnedValueSection.tsx', 'utf8'))).toBeNull();
    expect(offending(fs.readFileSync('src/renderer/features/finance/earned-value.css', 'utf8'))).toBeNull();
    expect(offending(plain(view(load(shown()))))).toBeNull();
  });

  it('guide : sous-section « Valeur acquise » après « Coût des ressources au budget » ; mots de l’outil ; ce que l’écran offre seulement', () => {
    const text = guide();
    expect(offending(text)).toBeNull();
    for (const needle of [
      'projection par la valeur acquise',
      'coût final estimé',
      '4 jours',
      '80 %',
      '1 600 €',
      '90 %',
      '1 800 €',
      // Relance 3 (D-274) : la borne de 90 % vaut avant le prévu ; un reste réestimé à 0 compte 100 %.
      'Tant que la tâche n’est pas terminée et que personne n’a réestimé son reste à faire, elle compte au plus 90 % ; quand le temps passé dépasse le prévu, au plus prévu ÷ passé.',
      '3,9 jours sur 4',
      'réestimé à 0 : 100 %',
      'réestim',
      'UTC',
      'moins de 1 : plus cher que prévu',
      // Application locale (D-313) : les phrases de lecture partielle et de droit manquant ne sont plus au guide.
      EARNED_VALUE_TEXT.notConfigured,
      EARNED_VALUE_TEXT.unavailable,
      EARNED_VALUE_FAILED,
    ])
      expect(text, needle).toContain(needle);
    // Décision C8 : aucun champ de choix de la date d'état en 2b ; le guide ne décrit pas un geste que l'écran n'offre pas.
    expect(text).not.toMatch(/choisi(r|ssez) (une|la) date d’état|saisi(r|ssez) (une|la) date d’état/i);
  });

  it('onglet Budget : un import et une ligne, juste après le coût des ressources ; le motif de BAO-8 reste intact', () => {
    const tab = fs.readFileSync('src/renderer/features/finance/BudgetTab.tsx', 'utf8');
    expect(tab).toMatch(/<BudgetOutlookSection summary=\{s\} \/>\s*<BudgetOutlookResources summary=\{s\} \/>\s*<EarnedValueSection projectId=\{ctx\.project\.id\} \/>/);
    expect(tab.match(/EarnedValue/g)).toHaveLength(3);
    expect(tab).toContain("import { EarnedValueSection } from './EarnedValueSection';");
  });

  it('feuille nouvelle `earned-value.css` : classes `finance-ev-` seulement, importée par la section ; rien dans `finance.css`', () => {
    const css = fs.readFileSync('src/renderer/features/finance/earned-value.css', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    const classes = [...css.matchAll(/\.([a-zA-Z][\w-]*)/g)].map((m) => m[1]!);
    expect(classes.length).toBeGreaterThan(0);
    expect(classes.filter((c) => !c.startsWith('finance-ev-'))).toEqual([]);
    expect(fs.readFileSync('src/renderer/features/finance/EarnedValueSection.tsx', 'utf8')).toContain("import './earned-value.css';");
    expect(fs.readFileSync('src/renderer/features/finance/finance.css', 'utf8')).not.toContain('finance-ev');
  });

  it('aucun calcul à l’écran : ni règle d’arrondi, ni calcul du noyau ; la courbe est la forme du modèle commun (aucun dessin propre)', () => {
    const src = fs.readFileSync('src/renderer/features/finance/EarnedValueSection.tsx', 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
    expect(src).not.toMatch(/computeEarnedValue|roundAmount|toFixed|Math\.|reduce\(|echarts|<svg|<path/);
    expect(src.match(/shape: 'line'/g)?.length).toBe(3);
    expect(src).toMatch(/formatIndex/);
  });
});
