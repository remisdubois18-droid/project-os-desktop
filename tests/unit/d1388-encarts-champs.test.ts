/**
 * D-1388 — un encart range par un champ de la méthode et compte un champ ou le temps passé : règles pures, sur de vraies méthodes. Deux méthodes différentes se
 * rejoignent sur la même clé et la même sorte de champ ; le reste est laissé de côté et dit.
 */
import { describe, expect, it } from 'vitest';
import { projectChartSchema, reportWidgetSchema, type ProjectChart, type ReportField, type ReportFieldChoice, type ReportWidget } from '../../src/core/contracts/api/portfolio-reports';
import type { LiveChart } from '../../src/core/contracts/api/documents-live';
import type { FieldValues, Item } from '../../src/core/contracts/entities';
import type { FieldDef, MethodDefinition } from '../../src/core/contracts/method';
import { liveChartXml, readLiveChart } from '../../src/core/documents/live-chart';
import { livePrintChart } from '../../src/core/documents/live-flat';
import { parseXml } from '../../src/core/documents/xml';
import { checkDashboard } from '../../src/core/domain/dashboard';
import { validateMethodDefinition } from '../../src/core/domain/method-validation';
import { chartUnitOf, isStacked, seriesText } from '../../src/core/portfolio/chart-look';
import { chosenMeasure, dimFields, filterValues, fitting, measureFields, pickDim, pickMeasure } from '../../src/core/portfolio/chart-options';
import { runExample } from '../../src/core/portfolio/project-charts';
import { fieldsContext, itemKits, projectKit, type ReportFieldsContext } from '../../src/core/portfolio/report-fields';
import { emptyReport } from '../../src/core/portfolio/report-templates';
import { reportRows, runReport, type ReportFact } from '../../src/core/portfolio/reporting';
import { settle } from '../../src/core/portfolio/settle-chart';
import type { SpentByItem } from '../../src/core/timesheets';
import { PROJECT_VAT, vatOf, type Vat } from '../../src/core/vat';
import { assistanceMethod, plainMethod, relationsMethod } from '../fixtures/encarts-champs';

const F = {
  service: { key: 'service', type: 'enum', label: 'Service' },
  domaines: { key: 'domaines', type: 'multienum', label: 'Domaines' },
  urgent: { key: 'urgent', type: 'boolean', label: 'Urgent' },
  relais: { key: 'relais', type: 'person', label: 'Relais' },
  recu: { key: 'recu_le', type: 'date', label: 'Reçu le' },
  lot: { key: 'lot', type: 'reference', label: 'Lot' },
  prevu: { key: 'montant_prevu', type: 'number', label: 'Montant prévu', unit: '€' },
  trajet: { key: 'trajet', type: 'number', label: 'Trajet', unit: 'km' },
  note: { key: 'satisfaction', type: 'number', label: 'Satisfaction', unit: 'sur 5' },
} as const satisfies Record<string, ReportField>;

let seq = 0;
const item = (typeKey: string, title: string, fields: FieldValues = {}): Item => {
  seq += 1;
  return { id: `i${seq}`, projectId: '', typeKey, ref: `${typeKey === 'lot' ? 'LOT' : 'X'}-${seq}`, title, state: null, fields, phase: null, origin: { kind: 'manual' }, createdAt: '', createdBy: '', updatedAt: '', updatedBy: '', rev: 1, deletedAt: null };
};
const NAMES = new Map([['alex martin', 'Alex Martin']]);
const person = (name: string) => ({ key: NAMES.get(name.toLowerCase()) ?? name, label: NAMES.get(name.toLowerCase()) ?? name });

interface Side { vat?: Vat; name: string; def: MethodDefinition; items: Item[]; time?: Partial<SpentByItem>; fields?: FieldValues }
/** Les lignes que le poste donne au calcul : le projet, puis ses éléments ; ceux sans statut ni échéance sont marqués. */
function lines(sides: readonly Side[]): { facts: ReportFact[]; ctx: ReportFieldsContext } {
  const facts: ReportFact[] = [];
  const known = sides.map(({ name, def, items, time, vat, fields = {} }) => {
    const spent: SpentByItem | null = time ? { unit: 'j', typeKeys: new Set(['action']), byItem: new Map(), otherUnitEntries: 0, ...time } : null;
    const source = { def, items, vat: vat ?? null, person, time: () => spent };
    const base = { projectId: name, project: name, due: null, late: 0, blocked: 0, done: 0, counted: 1, nums: {}, currency: null };
    facts.push({ ...base, source: 'projects', id: name, ref: null, title: name, kit: projectKit(source), row: { id: name, typeKey: '', fields }, dims: { project: { key: name, label: name } } });
    const kits = itemKits(source);
    for (const i of items) {
      const type = def.objectTypes.find((t) => t.key === i.typeKey)!;
      facts.push({ ...base, source: 'items', id: i.id, ref: i.ref, title: i.title, kit: kits.get(i.typeKey)!, row: i, ...(type.workflow || type.roles?.due ? {} : { untracked: true as const }), dims: { project: { key: name, label: name }, type: { key: type.label, label: type.label } } });
    }
    return { id: name, def, time: () => spent };
  });
  return { facts, ctx: fieldsContext(known) };
}
const w = (over: Partial<ReportWidget> = {}): ReportWidget => reportWidgetSchema.parse({ id: 'a', title: '', kind: 'bar', source: 'items', measures: ['count'], group: 'field:enum:service', split: null, filters: [], wide: false, fields: [F.service], ...over });
const run = (sides: Side[], widget: ReportWidget, reading: Parameters<typeof runReport>[2] = [], elsewhere?: ReportFieldsContext['elsewhere']) => {
  const { facts, ctx } = lines(sides);
  return runReport(facts, emptyReport('€', [widget]), reading, () => null, { ...ctx, ...(elsewhere ? { elsewhere } : {}) }).widgets[0]!;
};
const table = (r: ReturnType<typeof run>) => r.groups.map((g) => [g.label, ...g.values]);

const assistance = (): Side => ({
  name: 'Assistance',
  def: assistanceMethod(),
  items: [
    item('action', 'Un', { service: 'accueil', domaines: ['reseau', 'poste'], urgent: true, relais: 'alex martin', recu_le: '2031-01-04', trajet: 12, satisfaction: 5 }),
    item('action', 'Deux', { service: 'accueil', domaines: ['reseau'], relais: 'Alex Martin', recu_le: '2031-03-20', trajet: 8, satisfaction: 2 }),
    item('action', 'Trois', { service: 'technique' }),
    item('action', 'Quatre'),
    item('decision', 'Sans le champ'),
  ],
});

describe('ranger par un champ', () => {
  it('les méthodes d’essai sont valables', () => {
    for (const def of [assistanceMethod(), relationsMethod(), plainMethod()]) expect(validateMethodDefinition(def)).toMatchObject({ ok: true });
  });

  it('un choix : son nom, « Non renseigné » à la fin, les types sans ce champ laissés de côté', () => {
    const r = run([assistance()], w());
    expect(table(r)).toEqual([['Accueil', 2], ['Technique', 1], ['Non renseigné', 1]]);
    expect([r.title, r.count, r.notes]).toEqual(['Éléments par service', 4, ['Type compté : Action.']]);
  });

  it('plusieurs choix : compté dans chacun, sans gonfler le total, et c’est dit', () => {
    const r = run([assistance()], w({ group: 'field:multienum:domaines', fields: [F.domaines] }));
    expect(table(r)).toEqual([['Réseau', 2], ['Poste', 1], ['Non renseigné', 2]]);
    expect([r.totals, r.notes[1]]).toEqual([[4], 'Un élément qui a plusieurs valeurs de « Domaines » compte dans chacune.']);
  });

  it('case, personne et mois', () => {
    expect(table(run([assistance()], w({ group: 'field:boolean:urgent', fields: [F.urgent] })))).toEqual([['Oui', 1], ['Non', 3]].sort((a, b) => Number(b[1]) - Number(a[1])));
    // Deux écritures du même nom ne font qu'une personne.
    expect(table(run([assistance()], w({ group: 'field:person:relais', fields: [F.relais] })))).toEqual([['Alex Martin', 2], ['Non renseigné', 2]]);
    const months = run([assistance()], w({ kind: 'line', group: 'field:date:recu_le', fields: [F.recu] }));
    expect(table(months)).toEqual([['janv. 2031', 1], ['févr. 2031', 0], ['mars 2031', 1]]);
    expect(months.notes).toContain('2 éléments sans date, hors de la courbe.');
  });

  it('lien : le nom de l’élément lié ; le même nom dans deux projets est distingué', () => {
    const side = (name: string, amount: number): Side => {
      const lot = { ...item('lot', 'Gros œuvre'), ref: 'LOT-1' };
      return { name, def: assistanceMethod(), items: [lot, item('ligne_budgetaire', 'Béton', { lot: lot.id, montant_prevu: amount }), item('ligne_budgetaire', 'Divers', { montant_prevu: 5 })] };
    };
    const total = w({ group: 'field:reference:lot', measures: ['sum:montant_prevu'], fields: [F.prevu, F.lot] });
    expect(table(run([side('Nord', 100)], total))).toEqual([['LOT-1 — Gros œuvre', 100], ['Non renseigné', 5]]);
    expect(table(run([side('Nord', 100), side('Sud', 40)], total))).toEqual([['LOT-1 — Gros œuvre (Nord)', 100], ['LOT-1 — Gros œuvre (Sud)', 40], ['Non renseigné', 10]]);
  });
});

describe('compter un champ ou le temps passé', () => {
  it('somme et moyenne dans leur unité ; une valeur absente n’est pas zéro', () => {
    const sum = run([assistance()], w({ measures: ['sum:trajet'], fields: [F.trajet, F.service] }));
    expect([table(sum), sum.totals, sum.series[0]!.own]).toEqual([[['Accueil', 20], ['Technique', null], ['Non renseigné', null]], [20], { unit: 'other', text: 'km' }]);
    expect(sum.notes).toContain('2 éléments sans « Trajet ».');
    expect(seriesText(20, sum.series[0]!, '€')).toMatch(/^20\skm$/);
    const mean = run([assistance()], w({ kind: 'number', group: null, measures: ['avg:satisfaction'], fields: [F.note] }));
    expect([mean.totals, mean.series[0]!.own!.text, mean.title]).toEqual([[3.5], 'sur 5', 'Satisfaction (moyenne)']);
  });

  it('graphique à deux champs : celui qui est encore vide n’impose pas son unité à l’autre, dans les deux ordres', () => {
    const retour = { key: 'retour', type: 'number', label: 'Retour', unit: 'km' } as const;
    const side = (fields: FieldValues[]): Side => {
      const def = assistanceMethod();
      return { name: 'Nord', def: { ...def, objectTypes: def.objectTypes.map((t) => (t.key === 'action' ? { ...t, fields: [...t.fields, { key: 'retour', label: 'Retour', type: 'number' as const, unit: 'km' }] } : t)) }, items: fields.map((f) => item('action', 'T', f)) };
    };
    const both = (order: ReportWidget['measures'], over: Partial<ReportWidget> = {}) => run([side([{ retour: 12 }, { retour: 8 }])], w({ measures: order, fields: [F.trajet, retour, F.service], ...over }));
    const km = { unit: 'other', text: 'km' };
    const r = both(['sum:trajet', 'sum:retour']);
    expect([r.totals, r.series.map((s) => s.own)]).toEqual([[null, 20], [km, km]]);
    expect(r.notes.join(' ')).not.toContain('hors de');
    expect(both(['sum:retour', 'sum:trajet']).totals).toEqual([20, null]);
    expect(both(['sum:trajet', 'sum:retour'], { kind: 'table' }).totals).toEqual([null, 20]);
    // Les lignes d'une barre portent la même valeur.
    const { facts, ctx } = lines([side([{ retour: 12 }])]);
    const rows = reportRows(facts, emptyReport('€', [w({ measures: ['sum:trajet', 'sum:retour'], fields: [F.trajet, retour, F.service] })]), [], 'a', undefined, undefined, ctx)!;
    expect(rows.rows.map((x) => x.values)).toEqual([[null, 12]]);
  });

  it('un montant se compte dans la base suivie par le projet, comme les totaux d’une liste', () => {
    const side: Side = { name: 'Nord', def: assistanceMethod(), items: [item('ligne_budgetaire', 'Béton', { montant_prevu: 120 })], vat: vatOf({ [PROJECT_VAT.tracked]: 'ht', [PROJECT_VAT.entered]: 'ttc', [PROJECT_VAT.rate]: 20 })! };
    const r = run([side], w({ kind: 'number', group: null, measures: ['sum:montant_prevu'], fields: [F.prevu] }));
    expect([r.totals, r.series[0]!.own]).toEqual([[100], { unit: 'amount', text: '€ HT' }]);
  });

  it('temps passé : zéro compte, un type que la méthode ne suit pas reste dehors, une autre unité est dite', () => {
    const side = assistance();
    side.time = { byItem: new Map([[side.items[0]!.id, 1.5], [side.items[1]!.id, 0.5]]), otherUnitEntries: 3 };
    const r = run([side], w({ measures: ['spent'] }));
    expect([table(r), r.totals, r.series[0]!.own]).toEqual([[['Accueil', 2], ['Technique', 0], ['Non renseigné', 0]], [2], { unit: 'days', text: 'j' }]);
    expect(r.notes).toContain('3 temps saisis dans une autre unité ne sont pas comptés.');
    // Le projet entier donne la même somme.
    expect(run([side], w({ source: 'projects', kind: 'number', group: null, measures: ['spent'], fields: undefined })).totals).toEqual([2]);
  });

  it('jamais par personne : ni rangement, ni détail, ni choix à la lecture', () => {
    const bad = (over: Partial<ReportWidget>) => reportWidgetSchema.safeParse({ ...w(), ...over }).error?.issues.map((i) => i.message);
    const said = 'Le temps passé ne se compare pas entre personnes : rangez autrement.';
    expect(bad({ measures: ['spent'], group: 'person', fields: undefined })).toContain(said);
    expect(bad({ measures: ['spent'], split: 'field:person:relais', fields: [F.service, F.relais] })).toContain(said);
    const side = assistance();
    side.time = { byItem: new Map([[side.items[0]!.id, 2]]) };
    const r = run([side], w({ measures: ['spent'] }), [{ dim: 'person', keys: ['Alex Martin'] }]);
    expect([r.totals, r.ignored]).toEqual([[2], ['person']]);
  });

  it('un encart d’aujourd’hui ne compte pas plus de lignes : un lot n’y entre que si un champ est cité', () => {
    const side: Side = { name: 'Nord', def: assistanceMethod(), items: [item('lot', 'Gros œuvre', { surface: 30 }), item('action', 'Un')] };
    expect(run([side], w({ kind: 'number', group: null, fields: undefined })).totals).toEqual([1]);
    const surface = { key: 'surface', type: 'number', label: 'Surface', unit: 'm²' } as const;
    expect(run([side], w({ kind: 'number', group: null, measures: ['sum:surface'], fields: [surface] })).totals).toEqual([30]);
  });
});

describe('plusieurs méthodes', () => {
  const relations = (): Side => ({ name: 'Relations', def: relationsMethod(), items: [item('action', 'A', { service: 'acc', urgent: 'tres' }), item('action', 'B', { service: 'pre' })] });
  const plain = (): Side => ({ name: 'Sobre', def: plainMethod(), items: [item('action', 'C')] });

  it('même clé, même sorte : les valeurs du même nom se rejoignent ; un projet sans le champ est laissé de côté et compté', () => {
    const r = run([assistance(), relations(), plain()], w());
    expect(table(r)).toEqual([['Accueil', 3], ['Presse', 1], ['Technique', 1], ['Non renseigné', 1]]);
    expect(r.notes).toContain('1 projet n’a pas le champ « Service » : rien n’y est compté.');
    // Un filtre sur le projet : celui qui n'est pas lu n'est pas nommé.
    expect(run([assistance(), plain()], w(), [{ dim: 'project', keys: ['Assistance'] }]).notes).toEqual(['Type compté : Action.']);
  });

  it('même clé, autre sorte : ce n’est pas le même champ', () => {
    const r = run([assistance(), relations()], w({ group: 'field:boolean:urgent', fields: [F.urgent] }));
    expect([r.count, r.notes[0]]).toEqual([4, '1 projet n’a pas le champ « Urgent » : rien n’y est compté.']);
  });

  it('deux unités ne s’additionnent pas : la plus fréquente gagne, le reste est dit', () => {
    const other = relations();
    other.def = { ...assistanceMethod(), key: 'exemple.miles', objectTypes: assistanceMethod().objectTypes.map((t) => ({ ...t, fields: t.fields.map((f) => (f.key === 'trajet' ? { ...f, unit: 'mi' } : f)) })) };
    other.items = [item('action', 'M', { trajet: 100 })];
    const r = run([assistance(), other], w({ kind: 'number', group: null, measures: ['sum:trajet'], fields: [F.trajet] }));
    expect([r.totals, r.notes.at(-1)]).toEqual([[20], '1 élément hors de « Trajet » : l’unité n’est pas « km ».']);
  });

  it('un champ que plus aucune méthode n’a : l’encart reste, vide, et le dit', () => {
    const gone = { key: 'ancien', type: 'enum', label: 'Ancien service' } as const;
    const r = run([assistance()], w({ group: 'field:enum:ancien', fields: [gone] }));
    expect([r.groups, r.notes, r.title]).toEqual([[], ['Le champ « Ancien service » n’existe plus dans la méthode : choisissez-en un autre dans « Régler… ».'], 'Éléments par ancien service']);
    expect(run([assistance()], w({ measures: ['sum:ancien'], fields: [F.service, { ...gone, type: 'number' }] })).totals).toEqual([null]);
  });

  it('sans projet compté, ou quand un projet laissé de côté l’a encore : le champ n’est pas dit disparu', () => {
    expect(run([], w()).notes).toEqual([]);
    const seen: unknown[] = [];
    const closed = (...field: unknown[]) => seen.push(field) > 0;
    expect(run([plain()], w(), [], closed).notes).toEqual(['1 projet n’a pas le champ « Service » : rien n’y est compté.']);
    expect(seen).toEqual([['items', 'service', 'enum']]);
    // Un champ que les projets comptés ont ne se cherche pas ailleurs.
    run([assistance()], w(), [], closed);
    expect(seen).toHaveLength(1);
    expect(run([plain()], w(), [], () => false).notes[0]).toContain('n’existe plus dans la méthode');
  });

  it('un champ renommé depuis se dit sous son nom d’aujourd’hui', () => {
    expect(run([assistance()], w({ fields: [{ ...F.service, label: 'Équipe' }] })).title).toBe('Éléments par service');
  });
});

describe('lignes d’origine, filtres enregistrés', () => {
  it('chaque valeur remonte à ses lignes, avec son unité', () => {
    const { facts, ctx } = lines([assistance()]);
    const widget = w({ measures: ['sum:trajet'], fields: [F.trajet, F.service] });
    const rows = reportRows(facts, emptyReport('€', [widget]), [], 'a', 'Accueil', undefined, ctx)!;
    expect([rows.rows.map((r) => [r.title, r.values]), rows.columns]).toEqual([[['Un', [12]], ['Deux', [8]]], [{ label: 'Trajet', measure: 'sum:trajet', own: { unit: 'other', text: 'km' } }]]);
  });

  it('une valeur de liste ou de case s’enregistre ; une personne, un lien ou un mois se choisit à la lecture', () => {
    const kept = run([assistance()], w({ filters: [{ dim: 'field:boolean:urgent', keys: ['true'] }], fields: [F.service, F.urgent] }));
    expect([kept.count, table(kept)]).toEqual([1, [['Accueil', 1]]]);
    const refused = (dim: string, f: ReportField) => reportWidgetSchema.safeParse({ ...w(), filters: [{ dim, keys: ['x'] }], fields: [F.service, f] }).success;
    expect([refused('field:person:relais', F.relais), refused('field:reference:lot', F.lot), refused('field:date:recu_le', F.recu)]).toEqual([false, false, false]);
  });

  it('un encart d’avant reste valable tel quel ; des champs qui ne vont pas avec les réglages sont refusés', () => {
    const before = { id: 'a', title: '', kind: 'bar', source: 'items', measures: ['count'], group: 'state', split: null, filters: [] };
    expect(projectChartSchema.parse(before)).toEqual(before);
    for (const bad of [{ ...before, fields: [F.service] }, { ...before, group: 'field:enum:service' }, { ...before, group: 'field:text:service', fields: [F.service] }, { ...before, source: 'requests', group: 'field:enum:service', fields: [F.service] }]) expect(projectChartSchema.safeParse(bad).success).toBe(false);
  });
});

describe('régler un encart', () => {
  const { ctx } = lines([assistance(), { name: 'Relations', def: relationsMethod(), items: [] }]);
  const chart = (over = {}) => ({ id: 'a', title: '', kind: 'bar' as const, source: 'items' as const, measures: ['count' as const], group: 'state' as const, split: null, filters: [], ...over });

  it('propose les champs à valeurs ; ni un texte libre, ni le responsable et l’échéance déjà proposés', () => {
    const options = dimFields(chart(), ctx.choices);
    const labels = options.map((o) => o.label);
    expect(labels).toEqual(expect.arrayContaining(['Service', 'Domaines', 'Relais', 'Reçu le', 'Lot', 'Urgent (Action)']));
    for (const no of ['Responsable', 'Description', 'Échéance']) expect(labels).not.toContain(no);
    expect(new Set(labels).size).toBeGreaterThan(labels.length - 2);
    expect(dimFields(chart({ source: 'requests' }), ctx.choices)).toEqual([]);
  });

  it('une note ne propose que sa moyenne ; un champ que portent deux types donne un choix par type, avec son filtre', () => {
    const numbers = measureFields(chart(), ctx.choices);
    expect(numbers.sum.map((o) => o.label)).not.toContain('Satisfaction');
    expect(numbers.avg.map((o) => o.label)).toContain('Satisfaction (moyenne)');
    const twice: ReportFieldChoice[] = [{ source: 'items', key: 'montant', type: 'number', label: 'Montant', unit: '€', types: ['Commande', 'Facture'], apart: true }];
    const [order, bill] = measureFields(chart(), twice).sum;
    expect([order!.label, bill!.label]).toEqual(['Montant (Commande)', 'Montant (Facture)']);
    const picked = settle<ProjectChart>({ ...chart(), ...pickMeasure(chart(), order!, true, measureFields(chart(), twice), []) });
    expect([picked.measures, picked.filters, picked.fields]).toEqual([['sum:montant'], [{ dim: 'type', keys: ['Commande'] }], [{ key: 'montant', type: 'number', label: 'Montant', unit: '€' }]]);
    expect(chosenMeasure(picked, 'sum:montant', measureFields(picked, twice))).toEqual(order);
    // Deux méthodes, un seul type dans chacune : rien à séparer.
    expect(measureFields(chart(), [{ source: 'items', key: 'charge', type: 'number', label: 'Charge', types: ['Tâche', 'Carte'] }]).sum.map((o) => [o.label, o.only])).toEqual([['Charge', null]]);
    expect(reportWidgetSchema.safeParse({ ...picked, wide: false }).success).toBe(true);
  });

  it('un tableau garde les mesures d’avant à côté ; un filtre sur un type sans ce champ s’en va', () => {
    const o = measureFields(chart(), ctx.choices).sum.find((x) => x.label === 'Trajet')!;
    expect(pickMeasure(chart({ kind: 'table' }), o, true, measureFields(chart(), ctx.choices), []).measures).toEqual(['count', 'sum:trajet']);
    const only = chart({ filters: [{ dim: 'type', keys: ['Décision'] }] });
    const byService = dimFields(only, ctx.choices).find((x) => x.label === 'Service')!;
    expect([pickMeasure(only, o, false, measureFields(only, ctx.choices), []).filters, pickDim(only, 'group', byService).filters]).toEqual([[], []]);
  });

  it('compter un champ ne laisse que les rangements que ses éléments portent ; un champ d’autres éléments prend la place', () => {
    const numbers = measureFields(chart(), ctx.choices);
    const dims = dimFields(chart(), ctx.choices);
    const of = (label: string) => numbers.sum.find((x) => x.label === label)!;
    const money = settle<ProjectChart>({ ...chart(), ...pickMeasure(chart(), of('Montant prévu'), true, numbers, dims) });
    const labels = fitting(money, 'group', dims, numbers).map((x) => x.label);
    expect([labels.includes('Lot'), labels.includes('Service')]).toEqual([true, false]);
    const byLot = settle<ProjectChart>({ ...money, ...pickDim(money, 'group', dims.find((x) => x.label === 'Lot')!) });
    expect(fitting(byLot, 'split', dims, numbers).map((x) => x.label)).not.toContain('Lot');
    // Un budget et un trajet ne sont jamais sur le même élément : dans un tableau aussi, le dernier choisi reste seul.
    const next = settle<ProjectChart>({ ...byLot, kind: 'table', ...pickMeasure({ ...byLot, kind: 'table' }, of('Trajet'), true, numbers, dims) }, 'items', true);
    expect([next.measures, next.group, next.fields?.map((f) => f.key)]).toEqual([['sum:trajet'], 'person', ['trajet']]);
    expect(pickMeasure({ ...byLot, kind: 'table' }, numbers.sum.find((x) => x.id === 'sum:montant_engage')!, true, numbers, dims)).toMatchObject({ measures: ['sum:montant_prevu', 'sum:montant_engage'], group: 'field:reference:lot' });
  });

  it('une même clé pour deux champs différents d’une méthode : deux choix, chacun avec ses types et son nom', () => {
    const def = assistanceMethod();
    const nature = (label: string, option: string): FieldDef => ({ key: 'nature', label, type: 'enum', options: [{ key: 'a', label: option }] });
    def.objectTypes = def.objectTypes.map((t) => (t.key === 'action' ? { ...t, fields: [...t.fields, nature('Nature du ticket', 'Panne')] } : t));
    const side: Side = { name: 'Nord', def, items: [item('action', 'Un', { nature: 'a' }), item('ligne_budgetaire', 'Deux', { nature: 'investissement' })] };
    const own = lines([side]).ctx.choices;
    const options = dimFields(chart(), own).filter((o) => o.id === 'field:enum:nature');
    expect(options.map((o) => [o.label, o.only])).toEqual([['Nature', ['Ligne budgétaire']], ['Nature du ticket', ['Action']]]);
    const picked = settle<ProjectChart>({ ...chart(), ...pickDim(chart(), 'group', options[1]!) });
    expect([picked.filters, picked.fields]).toEqual([[{ dim: 'type', keys: ['Action'] }], [{ key: 'nature', type: 'enum', label: 'Nature du ticket' }]]);
    expect([run([side], w({ ...picked, wide: false })).title, table(run([side], w({ ...picked, wide: false })))]).toEqual(['Éléments par nature du ticket', [['Panne', 1]]]);
    expect(filterValues(picked, 'field:enum:nature', own).map((v) => v.label)).toEqual(['Panne', 'Non renseigné']);
  });

  it('chaque choix proposé est accepté par le contrôle, une fois l’encart remis d’aplomb', () => {
    const trajet = measureFields(chart(), ctx.choices).sum.find((x) => x.label === 'Trajet')!;
    for (const kind of ['bar', 'line', 'table', 'number'] as const) for (const d of dimFields(chart(), ctx.choices)) for (const m of ['count', 'spent', 'sum:trajet'] as const) {
      const next = settle<ProjectChart>({ ...chart({ kind }), group: d.id, measures: [m], fields: [d.field, trajet.field] }, 'items', true);
      expect(projectChartSchema.safeParse(next).error?.issues.map((i) => i.message), `${kind} ${d.id} ${m}`).toBeUndefined();
    }
  });

  it('valeurs d’un filtre : celles que prévoient les méthodes, avant qu’une ligne ne les porte', () => {
    expect(filterValues(chart(), 'field:enum:service', ctx.choices).map((v) => v.label)).toEqual(['Accueil', 'Technique', 'Juridique', 'Presse', 'Non renseigné']);
    expect(filterValues(chart(), 'field:boolean:urgent', ctx.choices).map((v) => v.label)).toEqual(['Oui', 'Non']);
  });

  it('un champ retiré que l’encart cite encore reste proposé, pour être remplacé', () => {
    const lost = chart({ group: 'field:enum:ancien', fields: [{ key: 'ancien', type: 'enum', label: 'Ancien' }] });
    expect(dimFields(lost, ctx.choices).map((o) => o.label)).toContain('Ancien');
  });
});

describe('ce qui relit un encart', () => {
  it('lignes d’exemple du Studio : chaque champ y montre quelque chose', () => {
    const def = assistanceMethod();
    const charts = [
      { group: 'field:enum:service', fields: [F.service] },
      { group: 'field:reference:lot', measures: ['sum:montant_prevu'], fields: [F.prevu, F.lot] },
      { group: 'field:enum:service', measures: ['spent'], fields: [F.service] },
    ].map((c, i) => projectChartSchema.parse({ id: `g${i}`, title: '', kind: 'bar', source: 'items', measures: ['count'], split: null, filters: [], ...c }));
    const example = runExample(def, '2031-03-10', charts);
    expect(example.widgets.map((x) => x.groups.length > 1 && x.groups.some((g) => (g.values[0] ?? 0) > 0))).toEqual([true, true, true]);
    expect([example.time, example.fields.some((f) => f.label === 'Service')]).toEqual([true, true]);
  });

  it('une méthode dont un encart cite un champ retiré le dit', () => {
    const chart = projectChartSchema.parse({ id: 'g1', title: 'Mes services', kind: 'bar', source: 'items', measures: ['count'], group: 'field:enum:service', split: null, filters: [], fields: [F.service] });
    const dashboard = { cards: [{ kind: 'chart' as const, chart }] };
    expect(checkDashboard({ ...assistanceMethod(), dashboard })).toEqual([]);
    expect(checkDashboard({ ...plainMethod(), dashboard }).map((i) => i.message)).toEqual(['L’encart « Mes services » cite le champ « Service », absent de la méthode : réglez cet encart ou retirez-le.']);
    expect(validateMethodDefinition({ ...plainMethod(), dashboard }).ok).toBe(false);
  });

  it('page Word : l’unité d’un champ fait l’aller et retour', () => {
    const chart: LiveChart = { form: 'bar', across: true, stacked: false, header: 'Service', unit: 'other', currency: 'km', names: ['Accueil'], series: [{ label: 'Trajet', tone: 'planned', values: [20] }] };
    expect(readLiveChart(parseXml(liveChartXml(chart)), 'Service')).toEqual(chart);
    expect(livePrintChart('Trajet', chart)?.unit).toEqual({ kind: 'count', label: 'km' });
  });

  it('une moyenne ne s’empile pas ; un montant se dessine comme un montant', () => {
    expect([isStacked(w({ measures: ['avg:trajet'], split: 'type', fields: [F.trajet, F.service] })), isStacked(w({ measures: ['sum:trajet'], split: 'type', fields: [F.trajet, F.service] }))]).toEqual([false, true]);
    expect(chartUnitOf({ unit: 'amount', text: '€ HT' })).toEqual({ kind: 'amount', currency: '€ HT' });
  });
});
