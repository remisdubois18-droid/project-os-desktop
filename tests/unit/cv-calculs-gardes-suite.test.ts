/**
 * Suite de `cv-calculs-gardes` (audit de la version 2, CV-06 ; D-668) : calculs qui n'avaient aucun essai à eux, ou dont une faute glissée
 * exprès laissait les essais proches verts.
 */
import { describe, expect, it } from 'vitest';
import type { AxisEffect, ChangeEffect } from '../../src/core/changes/follow-up';
import type { ImportRowPreview } from '../../src/core/contracts/api/imports';
import { REPORT_SNAPSHOT_MAX, REPORT_TITLE_MAX } from '../../src/core/contracts/api/reports';
import type { Item } from '../../src/core/contracts/entities';
import type { Condition, Expression, FieldDef } from '../../src/core/contracts/method';
import { civilIn, isTimeZone } from '../../src/core/connectors/agenda/civil-time';
import { chartSvg, type ChartModel } from '../../src/core/documents/chart-svg';
import { changesTables } from '../../src/core/documents/register-print';
import { newId, withIds } from '../../src/core/domain/ids';
import { assignScheduling, constraintCode, constraintFromFile, SCHEDULING_CHANGE_LABEL, schedulingText } from '../../src/core/imports/scheduling';
import type { CsvTable } from '../../src/core/imports/csv';
import { simpleMethod } from '../../src/core/methods/builtin/simple';
import { fieldClosure, planFields, remapCondition, remapExpression } from '../../src/core/packs/remap';
import { arbitrationRef, detailWithoutProjects, isReadablePortfolioRow, requestRef, rowWithoutProjects } from '../../src/core/portfolio/shared-rows';
import { allReserveLines } from '../../src/core/quality/reserve-lines';
import { buildReportFrozen, buildReportSnapshot, readableSnapshot } from '../../src/core/reports/snapshot';

const element = (id: string, over: Partial<Item> = {}): Item =>
  ({ id, ref: id.toUpperCase(), typeKey: 'action', title: `Élément ${id}`, state: null, phase: null, fields: {}, deletedAt: null, parentId: null, ...over }) as unknown as Item;

describe('identifiants d’un geste mené deux fois', () => {
  it('ceux de la première fois resservent, puis des neufs sont ajoutés', () => {
    const ids = ['a', 'b'];
    const rendus = withIds(ids, () => [newId(), newId(), newId()]);
    expect(rendus.slice(0, 2)).toEqual(['a', 'b']);
    expect(rendus[2]).toMatch(/^[0-9a-f-]{36}$/);
    expect(ids).toEqual(rendus);
    expect(withIds(ids, () => [newId(), newId(), newId()])).toEqual(rendus);
  });
});

describe('graphique en barres : place des valeurs', () => {
  const modele = (values: (number | null)[]): ChartModel => ({
    title: 'T',
    categoryHeader: 'C',
    categoryNoun: ['cas', 'cas'],
    categories: values.map((_, i) => `C${i}`),
    unit: { kind: 'count', label: 'jours' },
    series: [{ key: 's', label: 'S', tone: 'planned', values }],
  });
  /** Ordonnées des valeurs écrites, et celle de l'axe. */
  const places = (values: (number | null)[]) => {
    const { svg } = chartSvg(modele(values));
    return { axe: Number(/<line[^>]* y1="([\d.]+)"/.exec(svg)![1]), textes: [...svg.matchAll(/<text[^>]* y="([\d.]+)"[^>]*font-size="11"[^>]*>/g)].map((m) => Number(m[1])) };
  };
  it('zéro s’écrit au-dessus de l’axe, comme une valeur positive ; une valeur négative, sous sa barre', () => {
    const { axe, textes } = places([0, 5, -5]);
    expect(textes[0]).toBeLessThan(axe);
    expect(textes.some((y) => y > axe)).toBe(true);
  });
});

describe('effet des demandes de changement imprimé', () => {
  it('zéro n’a pas de signe ; une hausse et une baisse ont le leur', () => {
    const effet = (approved: number, pending: number): AxisEffect => ({ approved, pending, unrated: 0 }) as AxisEffect;
    const effect = { cost: effet(0, 1200), delay: effet(-3, 3) } as unknown as ChangeEffect;
    const [table] = changesTables({ def: simpleMethod, rows: [], follow: new Map(), effect, envelope: null, currency: '€', today: '2027-01-04' }).tables;
    const net = (rows: readonly (readonly string[])[]) => rows.map((r) => r.map((c) => c.replace(/\s/g, ' ')));
    expect(net(table!.rows)[0]!.slice(1, 4)).toEqual([expect.stringMatching(/^0/), expect.stringMatching(/^\+1 200/), expect.stringMatching(/^\+1 200/)]);
    expect(net(table!.rows)[1]!.slice(1, 4)).toEqual(['−3 j', '+3 j', '0 j']);
  });
});

describe('heure lue dans un fuseau', () => {
  const instant = Date.UTC(2027, 0, 4, 23, 30, 5);
  it('le jour et l’heure sont ceux du fuseau, minuit s’écrit 00', () => {
    expect(civilIn(instant, 'UTC')).toBe('2027-01-04T23:30:05');
    expect(civilIn(instant, 'Europe/Paris')).toBe('2027-01-05T00:30:05');
    expect(civilIn(Date.UTC(2027, 6, 4, 10), 'Europe/Paris')).toBe('2027-07-04T12:00:00');
  });
  it('fuseau inconnu ou instant illisible : rien', () => {
    expect(isTimeZone('Europe/Paris')).toBe(true);
    expect(isTimeZone('')).toBe(false);
    expect(isTimeZone('Nulle/Part')).toBe(false);
    expect(civilIn(instant, 'Nulle/Part')).toBeNull();
    expect(civilIn(Number.NaN, 'UTC')).toBeNull();
  });
});

describe('dates imposées reprises d’un planning', () => {
  it('chaque sorte de contrainte a son code, dans les deux sens', () => {
    for (const type of ['alap', 'mso', 'mfo', 'snet', 'snlt', 'fnet', 'fnlt'] as const) {
      expect(constraintFromFile(String(constraintCode(type)), '2027-03-01', null)).toEqual({ type, date: type === 'alap' ? null : '2027-03-01' });
    }
    expect(['0', '8', '', 'x', '44'].map((c) => constraintFromFile(c, '2027-03-01', null))).toEqual([null, null, null, null, null]);
  });
  it('sans date, ou « Ne pas commencer avant » posé sur le début de la tâche : rien n’est repris', () => {
    expect(constraintFromFile('7', null, null)).toBeNull();
    expect(constraintFromFile('4', '2027-03-01', '2027-03-01')).toBeNull();
    expect(constraintFromFile('4', '2027-03-02', '2027-03-01')).toEqual({ type: 'snet', date: '2027-03-02' });
    expect(constraintFromFile('6', '2027-03-01', '2027-03-01')).toEqual({ type: 'fnet', date: '2027-03-01' });
  });
  it('phrase d’une contrainte, d’une date limite, ou de rien', () => {
    expect(schedulingText({ constraint: { type: 'fnlt', date: '2029-03-12' }, deadline: '2029-03-15' })).toBe('Finir au plus tard le 12/03/2029, date limite le 15/03/2029');
    expect(schedulingText({ constraint: { type: 'alap', date: null }, deadline: null })).toBe('Le plus tard possible');
    expect(schedulingText({ constraint: null, deadline: null })).toBe('—');
  });

  type Ligne = Parameters<typeof assignScheduling>[0][number];
  const ligne = (status: ImportRowPreview['status'], over: Partial<Ligne> = {}): Ligne =>
    ({ status, decision: status === 'create' ? 'create' : 'skip', changes: [], warnings: [], warningDetails: [], ...(status === 'create' ? {} : { match: { itemId: 'i1' } }), ...over }) as unknown as Ligne;
  const snlt = { type: 'snlt', date: '2027-03-01' } as const;
  const poser = (rows: Ligne[], lu: unknown[], item: Partial<Item> = {}, enfants = false, tenu: string | null = null) => {
    assignScheduling(rows, { planningScheduling: lu } as unknown as CsvTable, () => element('i1', item), () => enfants, () => tenu);
    return rows;
  };
  it('ligne inchangée jusque-là : elle devient une mise à jour qui dit l’avant et l’après', () => {
    const [r] = poser([ligne('unchanged')], [{ constraint: snlt, deadline: null }]);
    expect(r).toMatchObject({ status: 'update', decision: 'update', scheduling: { constraint: snlt, deadline: null } });
    expect(r!.changes).toEqual([{ label: SCHEDULING_CHANGE_LABEL, before: '—', after: 'Commencer au plus tard le 01/03/2027' }]);
  });
  it('ligne nouvelle : la contrainte est posée, sans « avant » ; ligne écartée : rien', () => {
    const [a, b] = poser([ligne('create'), ligne('error' as ImportRowPreview['status'])], [{ constraint: snlt, deadline: null }, { constraint: snlt, deadline: null }]);
    expect(a).toMatchObject({ status: 'create', scheduling: { constraint: snlt }, changes: [] });
    expect(b!.scheduling).toBeUndefined();
  });
  it('case vide du fichier : ce qui est déjà saisi reste, et rien ne change', () => {
    const [r] = poser([ligne('unchanged')], [{ constraint: null, deadline: null }], { constraint: snlt, deadline: '2027-04-01' } as Partial<Item>);
    expect(r).toMatchObject({ status: 'unchanged', changes: [] });
    expect(r!.scheduling).toBeUndefined();
  });
  it('tâche parente, ici ou déjà dans le projet : une date limite, jamais une contrainte', () => {
    const lu = [{ constraint: snlt, deadline: '2027-04-01' }, null];
    expect(poser([ligne('create'), ligne('create', { parentIndex: 0 })], lu)[0]!.scheduling).toEqual({ constraint: null, deadline: '2027-04-01' });
    expect(poser([ligne('unchanged')], lu, {}, true)[0]!.scheduling).toEqual({ constraint: null, deadline: '2027-04-01' });
  });
  it('« Ne pas commencer avant » posé par notre propre export : pas un choix, donc pas repris', () => {
    const lu = [{ constraint: { type: 'snet', date: '2027-03-01' }, deadline: null }];
    expect(poser([ligne('unchanged')], lu, {}, false, '2027-03-01')[0]!.scheduling).toBeUndefined();
    expect(poser([ligne('unchanged')], lu, {}, false, '2027-03-02')[0]!.scheduling).toBeDefined();
  });
  it('date hors limites : non reprise, et la ligne le dit', () => {
    const [r] = poser([ligne('unchanged')], [{ constraint: null, deadline: '1990-01-01' }]);
    expect(r!.scheduling).toBeUndefined();
    expect(r!.status).toBe('unchanged');
    expect(r!.warnings).toEqual([expect.stringMatching(/^Dates imposées non reprises/)]);
  });
});

describe('clés de champs remplacées à l’insertion d’un élément', () => {
  const cle = new Map([['cout', 'cout_2'], ['debut', 'debut_2'], ['title', 'jamais'], ['state', 'jamais']]);
  it('conditions : les deux champs comparés, à toute profondeur ; titre, statut et élément lié restent', () => {
    const c = { op: 'all', conditions: [{ op: 'not', condition: { op: 'lt', field: 'debut', otherField: 'cout' } }, { op: 'filled', field: 'title' }, { op: 'filled', field: 'state' }, { op: 'filled', field: 'autre' }] } as unknown as Condition;
    expect(remapCondition(c, cle)).toEqual({ op: 'all', conditions: [{ op: 'not', condition: { op: 'lt', field: 'debut_2', otherField: 'cout_2' } }, { op: 'filled', field: 'title' }, { op: 'filled', field: 'state' }, { op: 'filled', field: 'autre' }] });
    const lie = { op: 'linked', condition: { op: 'filled', field: 'cout' } } as unknown as Condition;
    expect(remapCondition(lie, cle)).toBe(lie);
  });
  it('formules : chaque place où un champ est cité', () => {
    const f = (field: string) => ({ field });
    const e = (x: unknown) => remapExpression(x as Expression, cle);
    expect(e({ value: 3 })).toEqual({ value: 3 });
    expect(e({ op: 'round', arg: f('cout'), digits: 2 })).toEqual({ op: 'round', arg: f('cout_2'), digits: 2 });
    expect(e({ op: 'days_between', from: f('debut'), to: f('cout') })).toEqual({ op: 'days_between', from: f('debut_2'), to: f('cout_2') });
    expect(e({ op: 'add_days', date: f('debut'), days: f('cout') })).toEqual({ op: 'add_days', date: f('debut_2'), days: f('cout_2') });
    expect(e({ op: 'if', condition: { op: 'filled', field: 'cout' }, then: f('cout'), else: f('debut') })).toEqual({ op: 'if', condition: { op: 'filled', field: 'cout_2' }, then: f('cout_2'), else: f('debut_2') });
    expect(e({ op: 'lookup', field: 'cout', table: [] })).toEqual({ op: 'lookup', field: 'cout_2', table: [] });
    expect(e({ op: 'add', args: [f('cout'), f('autre')] })).toEqual({ op: 'add', args: [f('cout_2'), f('autre')] });
  });

  const champ = (key: string, over: Partial<FieldDef> = {}): FieldDef => ({ key, label: key, type: 'number', ...over }) as FieldDef;
  const total = champ('total', { formula: { op: 'add', args: [{ field: 'a' }, { field: 'b' }] } as unknown as Expression });
  it('champs nécessaires : ceux dont une formule dépend, dans l’ordre de la source', () => {
    expect(fieldClosure(['total'], [champ('b'), champ('x'), total, champ('a')]).map((f) => f.key)).toEqual(['b', 'total', 'a']);
  });
  it('clé prise par un champ d’une autre nature : copie sous un autre nom, et la formule copiée suit', () => {
    const cible = { key: 't', fields: [champ('a', { type: 'text' } as Partial<FieldDef>), champ('b')] } as unknown as Parameters<typeof planFields>[1];
    const plan = planFields([champ('a'), champ('b'), total], cible, ['t']);
    expect(plan.reused).toEqual(['b']);
    expect(plan.added.map((f) => f.key)).toEqual(['a_2', 'total']);
    expect(plan.added[1]!.formula).toEqual({ op: 'add', args: [{ field: 'a_2' }, { field: 'b' }] });
  });
  it('un champ écarté écarte la copie dont la formule le cite, avec la raison', () => {
    const lien = champ('a', { type: 'reference', refType: 'absent' } as Partial<FieldDef>);
    const plan = planFields([lien, champ('b'), total], null, ['t']);
    expect(plan.added.map((f) => f.key)).toEqual(['b']);
    expect(plan.skipped.map((s) => s.key)).toEqual(['a', 'total']);
    expect(plan.skipped[1]!.reason).toBe('sa formule cite un champ non inséré (a)');
  });
});

describe('portefeuille partagé entre administrateurs', () => {
  const p = 'projet-1';
  const q = 'projet-2';
  const rangee = (id: string, score: number, cost: number) => ({ kind: 'project', id, name: id, kept: true, reason: 'best', score, cost, foreign: null, loadDays: 1 });
  const essai = { name: 'E', budget: 100, currency: '€', loadDays: null, outcome: { rows: [rangee(p, 5, 60), rangee(q, 3, 30)], kept: 2, cost: 90, loadDays: 2, keptWithoutCost: 0, keptWithoutLoad: 0, score: 8, scoreAll: 8, overBudget: false, overLoad: false, exact: true } };
  const priorite = (projectId: string) => ({ projectId, name: projectId, program: null, direction: null, score: 1, rank: 1, scores: { c1: 2 } });
  const entrees = { at: '2027-01-04', criteria: [{ id: 'c1', name: 'C', weight: 1 }], priorities: [priorite(p), priorite(q)], selection: essai };
  const choix = [{ kind: 'project', id: p, mode: 'auto', cost: null, loadDays: 3 }];

  it('références, et lignes que l’écran sait lire', () => {
    expect([requestRef(7), arbitrationRef(1234)]).toEqual(['DEM-007', 'ARB-1234']);
    const lisible = isReadablePortfolioRow;
    expect(lisible('portfolio_requests', { seq: 7, ref: 'DEM-007' })).toBe(true);
    expect(lisible('portfolio_requests', { seq: 8, ref: 'DEM-007' })).toBe(false);
    expect(lisible('portfolio_arbitrations', { seq: 1, ref: 'ARB-001', inputs: JSON.stringify(entrees) })).toBe(true);
    expect(lisible('portfolio_arbitrations', { seq: 2, ref: 'ARB-001', inputs: JSON.stringify(entrees) })).toBe(false);
    expect(lisible('portfolio_arbitrations', { seq: 1, ref: 'ARB-001', inputs: '{' })).toBe(false);
    expect(lisible('portfolio_selections', { entries: JSON.stringify(choix) })).toBe(true);
    expect(lisible('portfolio_criteria', { quoi: 1 })).toBe(true);
  });
  it.each([
    ['mode inconnu', { mode: 'peut-être' }],
    ['coût en texte', { cost: '3' }],
    ['identifiant absent', { id: undefined }],
  ])('choix refusé : %s', (_nom, faute) => {
    expect(isReadablePortfolioRow('portfolio_selections', { entries: JSON.stringify([{ ...choix[0], ...faute }]) })).toBe(false);
  });
  it('projet effacé pour de bon : il quitte l’arbitrage, et les totaux sont refaits', () => {
    const apres = JSON.parse(detailWithoutProjects('portfolio_arbitrations', 'inputs', JSON.stringify(entrees), new Set([p]))) as typeof entrees;
    expect(JSON.stringify(apres)).not.toContain(p);
    expect(apres.priorities.map((x) => x.projectId)).toEqual([q]);
    expect(apres.selection.outcome).toMatchObject({ kept: 1, cost: 30, score: 3, loadDays: 1 });
  });
  it('contenu sans ce projet, ou colonne sans détail : rendu tel quel', () => {
    const texte = ` ${JSON.stringify(entrees)}`;
    expect(detailWithoutProjects('portfolio_arbitrations', 'inputs', texte, new Set(['ailleurs']))).toBe(texte);
    expect(detailWithoutProjects('portfolio_arbitrations', 'title', `Pour ${p}`, new Set([p]))).toBe(`Pour ${p}`);
  });
  it('lignes : la demande redevient acceptée, le lien part, le reste ne bouge pas', () => {
    const ids = new Set([p]);
    const demande = { ref: 'DEM-001', status: 'converted', project_id: p, converted_at: '2027-01-04' };
    expect(rowWithoutProjects('portfolio_requests', demande, ids)).toEqual({ ref: 'DEM-001', status: 'accepted', project_id: null, converted_at: null });
    expect(rowWithoutProjects('portfolio_requests', { ...demande, project_id: q }, ids)).toMatchObject({ status: 'converted', project_id: q });
    expect(rowWithoutProjects('portfolio_arbitration_projects', { project_id: p }, ids)).toBeNull();
    expect(rowWithoutProjects('portfolio_arbitration_projects', { project_id: q }, ids)).toEqual({ project_id: q });
    expect(rowWithoutProjects('portfolio_selections', { entries: JSON.stringify(choix) }, ids)).toEqual({ entries: '[]' });
    expect(rowWithoutProjects('portfolio_requests', demande, new Set())).toBe(demande);
  });
});

describe('cliché d’un point d’avancement', () => {
  it('sans la corbeille ni les champs ; un titre trop long est coupé', () => {
    const lu = buildReportSnapshot(simpleMethod, [element('a', { title: 'x'.repeat(REPORT_TITLE_MAX + 5), fields: { secret: 'non' } }), element('b', { deletedAt: '2027-01-01' })]);
    if (!lu.ok) throw new Error(lu.message);
    expect(lu.snapshot.map((s) => s.id)).toEqual(['a']);
    expect(lu.snapshot[0]!.title).toHaveLength(REPORT_TITLE_MAX);
    expect(JSON.stringify(lu.snapshot)).not.toContain('secret');
    expect(readableSnapshot([...lu.snapshot, { ...lu.snapshot[0]!, id: 'z' }], new Set(['a'])).map((s) => s.id)).toEqual(['a']);
  });
  it('au plus 5 000 éléments : au-delà, refus qui dit le compte', () => {
    const n = (k: number) => Array.from({ length: k }, (_, i) => element(`e${i}`));
    expect(buildReportSnapshot(simpleMethod, n(REPORT_SNAPSHOT_MAX)).ok).toBe(true);
    expect(buildReportSnapshot(simpleMethod, n(REPORT_SNAPSHOT_MAX + 1))).toMatchObject({ ok: false, message: expect.stringContaining(`${REPORT_SNAPSHOT_MAX + 1} éléments`) });
  });
  it('valeurs figées : le nom n’y est que pour un retard, et une édition inconnue n’est pas gardée', () => {
    const type = simpleMethod.objectTypes.find((t) => t.key === 'action')!;
    const wf = simpleMethod.workflows.find((w) => w.key === type.workflow)!;
    const champs = { [type.roles!.due!]: '2027-01-01', [type.roles!.assignee!]: 'Camille' };
    const items = [element('a', { state: wf.initial, fields: champs }), element('b', { state: wf.initial, fields: { ...champs, [type.roles!.due!]: '2027-02-01' } })];
    const f = buildReportFrozen(simpleMethod, items, { reportDate: '2027-01-15', phase: null, risks: null, baselineGaps: null, progressExcluded: new Set(['b', 'ailleurs']) });
    expect(f.overdue).toMatchObject([{ id: 'a', assignee: 'Camille' }]);
    expect(f.nextAction).toMatchObject({ id: 'b' });
    expect(f.nextAction).not.toHaveProperty('assignee');
    expect(f.progressExcluded).toEqual(['b']);
  });
});

describe('texte de réserves découpé en lignes', () => {
  it('puces et numéros retirés, vides et doublons écartés', () => {
    expect(allReserveLines('- Peinture à refaire ;\r\n\r\n1) Porte\n(2) porte \n• Câblage')).toEqual(['Peinture à refaire', 'Porte', 'Câblage']);
  });
  it('un nombre négatif n’est pas une puce', () => {
    expect(allReserveLines('-5 % de débit')).toEqual(['-5 % de débit']);
  });
  it('« ; » ne découpe qu’une ligne seule ; jamais la virgule', () => {
    expect(allReserveLines('Porte, serrure ; Câblage')).toEqual(['Porte, serrure', 'Câblage']);
    expect(allReserveLines('Porte ; serrure\nCâblage')).toEqual(['Porte ; serrure', 'Câblage']);
    expect(allReserveLines(' ;; ')).toEqual([]);
  });
});
