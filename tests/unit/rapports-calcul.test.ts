/** D-577 — calcul des rapports : filtres, rangements, « Autres », mois, devises, valeurs absentes, détail d'une valeur, composition valide. */
import { describe, expect, it } from 'vitest';
import { reportDefinitionSchema, type ReportDefinition, type ReportReading, type ReportWidget } from '../../src/core/contracts/api/portfolio-reports';
import { reportPrintDocument } from '../../src/core/documents/report-print';
import { emptyReport, REPORT_TEMPLATES } from '../../src/core/portfolio/report-templates';
import { filterLabel, OTHERS_KEY, reportRows, runReport, widgetTitle, type ReportFact, type ReportLookup } from '../../src/core/portfolio/reporting';

const k = (key: string, label = key) => ({ key, label });
const item = (id: string, over: Partial<ReportFact> = {}, dims: ReportFact['dims'] = {}): ReportFact => ({
  source: 'items', id, projectId: 'P1', ref: id, title: `Titre ${id}`, project: 'Portail', due: null, late: 0, blocked: 0, done: 0, counted: 1, nums: {}, currency: null, ...over,
  dims: { project: k('P1', 'Portail'), person: null, category: k('todo', 'À faire'), situation: k('nodate'), ...dims },
});
const project = (id: string, planned: number | null, currency = '€', dims: ReportFact['dims'] = {}): ReportFact => ({
  ...item(id), source: 'projects', projectId: id, nums: { planned, actual: null }, currency, dims: { project: k(id), program: null, ...dims },
});
const w = (over: Partial<ReportWidget> = {}): ReportWidget => ({ id: 'a', title: '', kind: 'bar', source: 'items', measures: ['count'], group: 'person', split: null, filters: [], wide: false, ...over });
const def = (...widgets: ReportWidget[]): ReportDefinition => emptyReport('€', widgets);
const one = (facts: ReportFact[], widget: ReportWidget, reading: ReportReading[] = []) => runReport(facts, def(widget), reading).widgets[0]!;
const table = (r: ReturnType<typeof one>) => r.groups.map((g) => [g.label, ...g.values]);

describe('rangements et mesures', () => {
  it('du plus grand au plus petit, sans valeur à la fin ; la part terminée ignore les annulés', () => {
    const facts = [item('1', {}, { person: k('Ana') }), item('2'), item('3'), item('4', { done: 1 }, { person: k('Luc') }), item('5', {}, { person: k('Luc') }), item('6', { counted: 0 }, { person: k('Luc') })];
    expect(table(one(facts, w()))).toEqual([['Luc', 3], ['Ana', 1], ['Sans responsable', 2]]);
    expect(table(one(facts, w({ measures: ['done_share'] })))).toEqual([['Luc', 50], ['Ana', 0], ['Sans responsable', 0]]);
    expect(one([item('6', { counted: 0 })], w({ kind: 'number', group: null, measures: ['done_share'] })).totals).toEqual([null]);
  });

  it('ce qui bloque avant ce qui est en retard, quel que soit le nombre', () => {
    const facts = [item('1', {}, { situation: k('late', 'En retard') }), item('2', {}, { situation: k('late', 'En retard') }), item('3', {}, { situation: k('blocked', 'Bloqué') }), item('4', {}, { situation: k('closed', 'Terminé') })];
    expect(one(facts, w({ group: 'situation' })).groups.map((g) => g.key)).toEqual(['blocked', 'late', 'closed']);
  });

  it('au-delà de douze barres, « Autres » réunit les plus petites sans rien perdre', () => {
    const facts = Array.from({ length: 20 }, (_, p) => Array.from({ length: 20 - p }, (_, i) => item(`${p}-${i}`, {}, { person: k(`P${String(p).padStart(2, '0')}`) }))).flat();
    const r = one(facts, w());
    expect(r.groups).toHaveLength(12);
    expect(r.groups[11]).toMatchObject({ key: OTHERS_KEY, label: 'Autres (9)', others: true });
    expect(r.groups.reduce((n, g) => n + g.values[0]!, 0)).toBe(facts.length);
    expect(reportRows(facts, def(w()), [], 'a', OTHERS_KEY)!.total).toBe(r.groups[11]!.values[0]);
    expect(one(facts, w({ kind: 'table' })).groups).toHaveLength(20);
  });

  it('« Sans responsable » garde sa ligne au-delà de douze ; à égalité, la mesure suivante départage', () => {
    const many = Array.from({ length: 20 }, (_, p) => item(String(p), {}, { person: k(`P${p}`) }));
    const r = one([...many, item('x')], w());
    expect(r.groups.slice(-2).map((g) => [g.label, g.values[0]])).toEqual([['Autres (10)', 10], ['Sans responsable', 1]]);
    const projects = Array.from({ length: 30 }, (_, i) => ({ ...project(`P${i}`, null), late: i === 29 ? 50 : 0 }));
    expect(one(projects, w({ source: 'projects', group: 'project', measures: ['blocked', 'late'] })).groups[0]).toMatchObject({ key: 'P29', values: [0, 50] });
  });

  it('détail : une série par valeur, cinq au plus ; la somme reste celle du groupe', () => {
    const facts = Array.from({ length: 40 }, (_, i) => item(String(i), {}, { person: k(i % 2 ? 'Ana' : 'Luc'), type: k(`T${i % 8}`) }));
    const r = one(facts, w({ split: 'type' }));
    expect(r.series).toHaveLength(5);
    expect(r.series[4]!.label).toBe('Autres (4)');
    expect(r.groups.map((g) => g.values.reduce((n: number, v) => n + v!, 0))).toEqual([20, 20]);
    expect(reportRows(facts, def(w({ split: 'type' })), [], 'a', 'Ana', OTHERS_KEY)!.total).toBe(r.groups.find((g) => g.key === 'Ana')!.values[4]);
  });
});

describe('mois', () => {
  const due = (id: string, m: string | null) => item(id, { due: m && `${m}-05` }, { due_month: m ? k(m) : null });
  it('mois vides montrés, sans date hors de la courbe et dit', () => {
    const r = one([due('1', '2030-11'), due('2', '2031-02'), due('3', '2031-02'), due('4', null)], w({ kind: 'line', group: 'due_month' }));
    expect(table(r)).toEqual([['nov. 2030', 1], ['déc. 2030', 0], ['janv. 2031', 0], ['févr. 2031', 2]]);
    expect(r.notes).toEqual(['1 élément sans date, hors de la courbe.']);
  });
  it('période longue : par année, et le détail d’une année rend ses mois', () => {
    const facts = [due('1', '2028-01'), due('2', '2030-05'), due('3', '2030-12')];
    const widget = w({ kind: 'line', group: 'due_month' });
    expect(table(one(facts, widget))).toEqual([['2028', 1], ['2029', 0], ['2030', 2]]);
    expect(reportRows(facts, def(widget), [], 'a', '2030')!.rows.map((x) => x.id)).toEqual(['2', '3']);
  });
});

describe('ce qui est laissé de côté est dit', () => {
  it('dates très éloignées : les années vides ne sont pas dessinées', () => {
    const at = (m: string) => item(m, {}, { due_month: k(m) });
    const r = one([at('2020-03'), at('2031-05'), at('2999-01')], w({ kind: 'line', group: 'due_month' }));
    expect(table(r)).toEqual([['2020', 1], ['2031', 1], ['2999', 1]]);
    expect(r.notes).toEqual(['Dates très éloignées : les années vides ne sont pas montrées.']);
  });
  it('filtre d’un cadre sans titre, filtre de page inconnu du cadre : à l’écran comme dans le fichier', () => {
    const own = w({ filters: [{ dim: 'category', keys: ['todo', 'done'] }] });
    // « Terminé » existe toujours : aucun élément n'y est, ce n'est pas une valeur absente.
    expect(one([item('1')], own).notes).toEqual(['Seulement : À faire, Terminé.']);
    expect(one([item('1')], { ...own, title: 'Mon titre' }).notes).toEqual([]);
    const definition = { ...def(w({ kind: 'number', source: 'requests', group: null, measures: ['count'] }), w({ kind: 'table', measures: ['count', 'late'] })), includeClosed: true, filters: [{ dim: 'project' as const, keys: ['P1'] }] };
    const run = runReport([item('1', { late: 1 }, { person: k('Ana') }), item('2')], definition, []);
    expect(run.widgets.map((x) => x.ignored)).toEqual([['project'], []]);
    const doc = reportPrintDocument({ name: 'R', definition: { ...definition, widgets: [definition.widgets[0]!, { ...definition.widgets[1]!, id: 'b' }] }, run: { ...run, widgets: [run.widgets[0]!, { ...run.widgets[1]!, id: 'b' }] }, filters: ['Projet : Portail'], today: '2031-03-10', footer: '' });
    expect(doc.subtitle).toContain('Projet : Portail ; Projets clôturés et archivés compris');
    expect(doc.tables![0]!.rows[0]![2]).toBe('Non filtré par : projet.');
    expect(doc.tables![1]!.rows.at(-1)).toEqual(['Ensemble', '2', '1']);
  });
});

describe('valeur filtrée qui ne compte plus rien (relecture de la version 2)', () => {
  const lookup: ReportLookup = (dim, key) => (dim === 'project' ? { label: 'Paie (clôturé)', why: 'closed' } : key === 'En pause' ? { label: key, why: null } : null);
  it('le projet clôturé est nommé, avec la raison, sur la page et dans le cadre', () => {
    const d = { ...def(w({ kind: 'number', group: null, title: 'Mes actions', filters: [{ dim: 'project', keys: ['P9'] }] })), filters: [{ dim: 'project' as const, keys: ['P9', 'P1'] }] };
    const run = runReport([item('1')], d, [], lookup);
    expect(run.filterNames).toEqual([{ dim: 'project', key: 'P9', label: 'Paie (clôturé)', why: 'closed' }]);
    expect(['P9', 'P1'].map((key) => filterLabel(run, 'project', key))).toEqual(['Paie (clôturé)', 'Portail']);
    expect(run.widgets[0]!.notes).toEqual(['Filtre à revoir : Paie (clôturé).']);
  });
  it('statut disparu dit ; statut prévu mais sans élément, statut de demande : rien à redire', () => {
    const state = (source: 'items' | 'requests', key: string) => runReport([item('1', {}, { state: k('À faire') })], def(w({ kind: 'number', group: null, source, title: 'T', filters: [{ dim: 'state', keys: [key] }] })), [], lookup).widgets[0]!.notes;
    expect([state('items', 'En cours'), state('items', 'En pause'), state('requests', 'rejected')]).toEqual([['Filtre à revoir : Valeur absente.'], [], []]);
  });
});

describe('ce que la méthode ne suit pas n’est pas zéro', () => {
  it('ni 0 bloqué, ni 0 en retard : pas de valeur, et le cadre le dit', () => {
    const facts = [{ ...project('A', null), late: 2 }, { ...project('B', null), late: null, blocked: null }];
    const r = one(facts, w({ source: 'projects', group: 'project', measures: ['blocked', 'late'] }));
    expect(table(r)).toEqual([['A', 0, 2], ['B', null, null]]);
    expect([r.totals, r.notes]).toEqual([[0, 2], ['Blocages non suivis par la méthode : 1 projet.', 'Retards non suivis par la méthode : 1 projet.']]);
    expect(one([], w({ kind: 'number', group: null, measures: ['late'] })).totals).toEqual([0]);
  });
});

describe('montants', () => {
  it('deux devises ne s’additionnent pas ; un montant absent n’est pas zéro ; les deux sont dits', () => {
    const facts = [project('A', 1000.1), project('B', 2000.2), project('C', 500, 'USD'), project('D', null)];
    const r = one(facts, w({ source: 'projects', measures: ['planned', 'actual'], group: 'project' }));
    expect(r.totals).toEqual([3000.3, null]);
    expect(table(r)).toEqual([['B', 2000.2, null], ['A', 1000.1, null], ['C', null, null], ['D', null, null]]);
    expect(r.notes).toEqual(['1 projet hors des montants : la devise n’est pas €.', '1 projet sans « Budget prévu ».', '4 projets sans « Payé ».']);
  });
});

describe('filtres', () => {
  const facts = [item('1', { late: 1 }, { person: k('Ana') }), item('2', { blocked: 1 }, { person: k('Ana') }), item('3', { projectId: 'P2' }, { project: k('P2'), person: k('Luc') }), project('P1', 10), project('P2', 20)];
  it('page, cadre et lecture se cumulent ; un cadre qui ne connaît pas un filtre le dit', () => {
    const d = { ...def(w(), w({ id: 'b', source: 'projects', group: 'project' })), filters: [{ dim: 'project' as const, keys: ['P1'] }] };
    const run = runReport(facts, d, [{ dim: 'person', keys: ['Ana'] }]);
    expect(run.widgets.map((x) => [x.count, x.ignored])).toEqual([[2, []], [1, ['person']]]);
    expect(run.options.person).toEqual([k('Ana'), k('Luc')]);
  });
  it('un statut choisi dans un cadre ne filtre que la même sorte de lignes', () => {
    const run = runReport(facts, def(w(), w({ id: 'b', source: 'projects', group: 'project' })), [{ dim: 'situation', keys: ['blocked'], source: 'projects' }]);
    expect(run.widgets.map((x) => [x.count, x.ignored])).toEqual([[3, ['situation']], [0, []]]);
  });
  it('détail d’une valeur « en retard » : seulement ce qu’elle compte, ce qui bloque d’abord sinon', () => {
    expect(reportRows(facts, def(w({ measures: ['late'] })), [], 'a', 'Ana')!.rows.map((r) => r.id)).toEqual(['1']);
    const all = reportRows(facts, def(w()), [], 'a', 'Ana')!;
    expect([all.title, ...all.rows.map((r) => r.id)]).toEqual(['Éléments par personne : Ana', '2', '1']);
    expect(reportRows(facts, def(w()), [], 'inconnu')).toBeNull();
  });
});

describe('composition', () => {
  const refuse = (over: Partial<ReportWidget>) => reportDefinitionSchema.safeParse(def(w(over))).error?.issues.map((i) => i.message);
  it('les modèles fournis sont valides et leurs titres lisibles', () => {
    for (const t of REPORT_TEMPLATES) expect(reportDefinitionSchema.safeParse(emptyReport('€', t.widgets)).error, t.key).toBeUndefined();
    expect(widgetTitle(w({ measures: ['late'], group: 'project' }))).toBe('Éléments en retard par projet');
    expect(widgetTitle(w({ source: 'projects', measures: ['planned', 'actual'], group: 'program' }))).toBe('Budget prévu et payé par programme');
  });
  it('refus en français : unités mêlées, mesure ou rangement étrangers, personne enregistrée', () => {
    expect(refuse({ source: 'projects', group: 'project', measures: ['count', 'planned'] })).toEqual(['Un même graphique ne mélange pas des unités différentes : choisissez un tableau.']);
    expect(refuse({ measures: ['planned'] })).toEqual(['Cette mesure n’existe pas pour « Tâches et autres éléments suivis ».']);
    expect(refuse({ group: 'urgency' })).toEqual(['Ce rangement n’existe pas pour « Tâches et autres éléments suivis ».']);
    expect(refuse({ kind: 'line' })).toEqual(['Une courbe suit les mois : rangez par mois.']);
    expect(refuse({ filters: [{ dim: 'person', keys: ['Ana'] }] })).toEqual(['Une personne se choisit à la lecture du rapport : elle ne s’enregistre pas.']);
  });
});
