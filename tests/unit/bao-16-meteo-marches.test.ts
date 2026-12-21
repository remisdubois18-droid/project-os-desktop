/**
 * BAO-16, relance D-264/D-265, étapes E3 et E4 (UC-15) — « Météo du projet » et « Marchés et achats » dans le fichier du
 * tableau de bord.
 * - E3 : texte par la règle du noyau de BAO-7 (`weatherCardText`, Demande BAO-16-R2) : les lignes du fichier sont celles de
 *   l'encart ; sans point, ou compte qui ne lit pas les points, la phrase de l'écran.
 * - E4 : chiffres par la règle du noyau de BAO-10 (`procurementCockpitFigures`, Demande BAO-16-R3) : marchés ouverts,
 *   consommé, facturé, alertes (« danger » d'abord, liste entière) ; non lu, non configuré : la phrase de l'écran.
 * - Plan : les deux encarts sont repris (jamais dans `omitted`), leur lecture n'est demandée que s'ils sont affichés ;
 *   « Marchés et achats » absent d'une méthode sans bloc `modules.procurement`.
 * - m3 : le tableau des risques s'intitule « Risques principaux », comme l'écran.
 * - Échappement : texte hostile dans la météo et les marchés, jamais une balise dans le HTML, jamais une formule dans le
 *   classeur.
 */
import { describe, expect, it } from 'vitest';
import type { ProcurementSummary } from '../../src/core/contracts/api/procurement';
import type { RiskRegister } from '../../src/core/contracts/api/risks';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { computeCockpit } from '../../src/core/domain/cockpit';
import { dashboardExportPlan, dashboardPrintDocument, type DashboardPrintInput } from '../../src/core/documents/dashboard-print';
import { printHtml } from '../../src/core/documents/print-html';
import { printWorkbook } from '../../src/core/documents/print-workbook';
import { withRecommendedFinance } from '../../src/core/finance';
import { formatAmount } from '../../src/core/finance/format';
import { simpleMethod } from '../../src/core/methods/builtin';
import { procurementCockpitFigures } from '../../src/core/procurement/screen';
import { WEATHER_CARD_EMPTY, WEATHER_CARD_UNREAD, weatherCardText, type WeatherCardSource } from '../../src/core/reports/weather';
import { withRecommendedRisks } from '../../src/core/risks/recommended';
import type { DashboardOverlay } from '../../src/core/ui/layout';

const TODAY = '2031-02-01';
const base = withRecommendedRisks(withRecommendedFinance(simpleMethod));
const withBlock: MethodDefinition = { ...base, modules: { ...(base.modules ?? {}), procurement: {} } };
const overlay = (over: Partial<DashboardOverlay>): DashboardOverlay => ({ format: 'project-os/ui-dashboard', version: 1, methodKey: 'm', seenMethodVersion: '1', order: [], hidden: [], known: [], ...over });
const planOf = (def: MethodDefinition, o: DashboardOverlay | null = null) => dashboardExportPlan({ def, moduleData: {}, overlay: o, methodVersion: '1' });
const doc = (def: MethodDefinition, extra: Partial<DashboardPrintInput> = {}) => {
  const plan = planOf(def);
  return dashboardPrintDocument({ projectName: 'P', projectCode: null, today: TODAY, projectActive: true, def, cockpit: computeCockpit(def, [], TODAY), items: [], cards: plan.cards, omitted: plan.omitted, footer: 'f', ...extra });
};
const table = (d: ReturnType<typeof doc>, prefix: string) => d.tables.find((t) => t.heading?.startsWith(prefix));

const point: WeatherCardSource = { weather: 'watch', reportDate: '2031-01-28', updatedBy: 'Camille', weatherNote: 'Recette décalée d’une semaine.' };

const summary = (over: Partial<ProcurementSummary> = {}): ProcurementSummary =>
  ({
    configured: true,
    issues: [],
    currency: 'EUR',
    today: TODAY,
    contracts: [
      { id: 'c1', open: true, consumed: 1234.5, invoiced: 400 },
      { id: 'c2', open: true, consumed: 100.255, invoiced: 0.1 },
      { id: 'c3', open: false, consumed: 9999, invoiced: 9999 },
    ],
    amendments: [],
    pieces: [],
    suppliers: [],
    alerts: [
      { level: 'warning', kind: 'threshold', itemId: 'c2', message: 'MC-2 : seuil d’alerte atteint.' },
      { level: 'danger', kind: 'ceiling', itemId: 'c1', message: 'MC-1 : plafond dépassé.' },
      ...[3, 4, 5, 6].map((n) => ({ level: 'warning' as const, kind: 'notice' as const, itemId: `c${n}`, message: `MC-${n} : préavis proche.` })),
    ],
    explanations: [],
    types: { contracts: [], amendments: [], pieces: [], suppliers: [] },
    budgetLinked: false,
    ...over,
  }) as unknown as ProcurementSummary;

describe('étape E3 : « Météo du projet »', () => {
  it('plan : encart repris, jamais « non repris » ; lecture demandée seulement s’il est affiché', () => {
    const plan = planOf(base);
    expect(plan.cards.map((c) => c.id)).toContain('module:reports');
    expect(plan.omitted.map((o) => o.label)).not.toContain('Météo du projet');
    expect(plan.sections).toContain('weather');
    const hidden = planOf(base, overlay({ hidden: ['module:reports'] }));
    expect(hidden.cards.map((c) => c.id)).not.toContain('module:reports');
    expect(hidden.sections).not.toContain('weather');
  });

  it('point publié : les lignes de l’encart (`weatherCardText`), dans son ordre ; commentaire compris', () => {
    const t = table(doc(base, { weather: point }), 'Météo du projet')!;
    expect(t.heading).toBe('Météo du projet');
    expect(t.rows).toEqual(weatherCardText(point).lines.map((l) => [l]));
    expect(t.rows).toEqual([['⛅ À surveiller'], ['Point du 28/01/2031 · Camille'], ['Recette décalée d’une semaine.']]);
    // Sans commentaire : deux lignes, comme l'encart.
    expect(table(doc(base, { weather: { ...point, weather: 'good', weatherNote: '' } }), 'Météo du projet')!.rows).toEqual([['☀ Bon'], ['Point du 28/01/2031 · Camille']]);
  });

  it('aucun point : la phrase de l’écran', () => {
    expect(table(doc(base, { weather: null }), 'Météo du projet')!.rows).toEqual([[WEATHER_CARD_EMPTY]]);
  });

  // BAO-7, relance D-267, constat n1 (passage borné CH-153) : section non lue (`undefined`) ≠ aucun point (`null`).
  it('compte qui ne lit pas les points (section non lue) : la phrase « non lu » de la règle du noyau, jamais « aucun point »', () => {
    const rows = table(doc(base), 'Météo du projet')!.rows;
    expect(rows).toEqual(weatherCardText('unread').lines.map((l) => [l]));
    expect(rows).toEqual([[WEATHER_CARD_UNREAD]]);
    expect(JSON.stringify(rows)).not.toContain(WEATHER_CARD_EMPTY);
  });

  it('place de l’encart : celle de la disposition (premier encart de module, rang 5)', () => {
    const h = doc(base).tables.map((t) => t.heading);
    // ERG-11 (audit du 21/12) : « À vérifier » et « Propositions à valider » passent avant les modules (deux encarts de plus devant).
    expect(h.indexOf('Météo du projet')).toBe(9);
    expect(h[10]?.startsWith('Risques principaux')).toBe(true);
  });
});

describe('étape E4 : « Marchés et achats »', () => {
  it('plan : encart repris avec le bloc `modules.procurement`, absent sans lui ; lecture demandée seulement s’il est affiché', () => {
    const plan = planOf(withBlock);
    expect(plan.cards.map((c) => c.id)).toContain('module:procurement');
    expect(plan.omitted).toEqual([]);
    expect(plan.sections).toContain('procurement');
    const without = planOf(base);
    expect(without.cards.map((c) => c.id)).not.toContain('module:procurement');
    expect(without.sections).not.toContain('procurement');
    const hidden = planOf(withBlock, overlay({ hidden: ['module:procurement'] }));
    expect(hidden.sections).not.toContain('procurement');
  });

  it('chiffres de l’encart (`procurementCockpitFigures`) : marchés ouverts, consommé, facturé ; alertes « danger » d’abord, toutes', () => {
    const s = summary();
    const f = procurementCockpitFigures(s);
    const d = doc(withBlock, { procurement: s });
    const t = table(d, 'Marchés et achats')!;
    expect(t.heading).toBe('Marchés et achats');
    expect(t.rows).toEqual([
      ['Marchés ouverts', String(f.openContracts)],
      ['Consommé (marchés ouverts)', `${formatAmount(f.consumed)} ${f.currency}`],
      ['Facturé (marchés ouverts)', `${formatAmount(f.invoiced)} ${f.currency}`],
    ]);
    expect(t.rows[0]![1]).toBe('2');
    // Arrondi du noyau (1 334,76), jamais une somme recalculée ici.
    expect(t.rows[1]![1]).toBe(`${formatAmount(1334.76)} EUR`);
    const a = table(d, 'Alertes des marchés et achats')!;
    expect(a.heading).toBe('Alertes des marchés et achats (6)');
    expect(a.rows.map((r) => r[1])).toEqual(f.alerts.map((x) => x.message));
    // n2 (relecture de la relance 2) : mots neutres, ceux du budget seraient faux pour un préavis ou une facture sans commande.
    expect(a.rows[0]).toEqual(['Alerte forte', 'MC-1 : plafond dépassé.']);
    expect(a.rows.slice(1).map((r) => r[0])).toEqual(['Alerte', 'Alerte', 'Alerte', 'Alerte', 'Alerte']);
    expect(JSON.stringify(a.rows)).not.toMatch(/Dépassement|Seuil d’alerte/);
  });

  it('aucune alerte : la phrase de l’écran', () => {
    const a = table(doc(withBlock, { procurement: summary({ alerts: [] }) }), 'Alertes des marchés et achats')!;
    expect(a.rows).toEqual([['Aucune alerte sur les marchés et achats.']]);
  });

  it('non lu (compte sans droit) ; non configuré : la phrase de l’écran', () => {
    expect(table(doc(withBlock), 'Marchés et achats')!.rows).toEqual([['Lecture des marchés et achats non accordée à votre rôle.']]);
    const off = summary({ configured: false, explanations: [{ text: 'Les marchés et achats ne sont pas configurés.' }] as never });
    const d = doc(withBlock, { procurement: off });
    expect(table(d, 'Marchés et achats')!.rows).toEqual([['Les marchés et achats ne sont pas configurés.']]);
    expect(table(d, 'Alertes des marchés et achats')).toBeUndefined();
  });
});

describe('m3 : « Risques principaux », comme l’écran et la boîte', () => {
  it('lus, non lus, non configurés', () => {
    const r = { configured: true, rows: [], scoreLabel: 'Criticité', ownerLabel: null, explanations: [] } as unknown as RiskRegister;
    expect(table(doc(base, { risks: r }), 'Risques')!.heading).toBe('Risques principaux (0)');
    expect(table(doc(base), 'Risques')!.heading).toBe('Risques principaux');
    expect(doc(base).tables.some((t) => t.heading?.startsWith('Risques ouverts'))).toBe(false);
  });
});

describe('échappement : texte hostile dans la météo et les marchés', () => {
  const hostile = '<script>alert(1)</script><img src=x onerror=alert(2)> & "q" \' ]]> =HYPERLINK("http://x")';
  const d = doc(withBlock, {
    weather: { ...point, updatedBy: '<b>Camille</b>', weatherNote: hostile },
    procurement: summary({ currency: '<i>EUR</i>', alerts: [{ level: 'danger', kind: 'ceiling', itemId: 'c1', message: hostile }] }),
  });

  it('PDF (HTML imprimé) : aucune balise venue des données, texte relu échappé', () => {
    const html = printHtml(d);
    expect(html).not.toContain('<script>');
    expect(html).not.toContain('<img');
    expect(html).not.toContain('<b>Camille');
    expect(html).not.toContain('<i>EUR');
    expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
    expect(html).toContain('&amp; &quot;q&quot;');
  });

  it('classeur : toute valeur en texte, aucune formule', () => {
    const wb = printWorkbook(d);
    const sheet = wb.parts.find((p) => p.name === 'xl/worksheets/sheet1.xml')!.text;
    expect(sheet).not.toMatch(/<(?:\w+:)?f[\s>/]/);
    expect(sheet).not.toContain('<script>');
    expect(sheet).toContain('&lt;script&gt;');
    for (const c of sheet.match(/<c [^>]*>/g)!) expect(c).toContain('t="inlineStr"');
  });
});
