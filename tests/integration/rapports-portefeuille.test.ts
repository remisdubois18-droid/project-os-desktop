/** D-577 — rapports sur la partie locale réelle : mêmes nombres que la synthèse, enregistrement, effacement d'un projet. */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { emptyReport, REPORT_TEMPLATES } from '../../src/core/portfolio/report-templates';
import { groupTotals } from '../../src/core/portfolio/programs';
import { testEnv, type TestEnv } from '../helpers/backend';
import { fakePrinter } from '../helpers/print';

const TODAY = '2031-03-10';
let env: TestEnv;
afterEach(() => env?.cleanup());

async function world() {
  env = testEnv();
  const printer = fakePrinter();
  const app = env.makeApp({ printer });
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  const program = await app.call('portfolio.saveProgram', { name: 'Relation clients' });
  const project = async (name: string, budget: number | null) => {
    const p = await app.call('projects.create', { name, methodKey: 'builtin.simple' });
    if (budget !== null) await app.call('items.create', { projectId: p.id, typeKey: 'ligne_budgetaire', title: 'Ligne', fields: { montant_prevu: budget } } as never);
    return p.id;
  };
  const a = await project('Portail', 6000);
  const b = await project('Téléphonie', null);
  await app.call('portfolio.classifyProject', { projectId: a, programId: program.id, direction: 'Support' } as never);
  await app.call('items.create', { projectId: a, typeKey: 'action', title: 'En retard', fields: { echeance: '2031-02-01' } } as never);
  await app.call('items.create', { projectId: b, typeKey: 'action', title: 'À l’heure', fields: { echeance: '2031-05-01' } } as never);
  await app.call('portfolio.createRequest', { title: 'Archivage', cost: 4000, loadDays: 10, owner: 'Ana', answerBy: '2031-03-01' });
  return { app, printer, a, b, program: program.id };
}
type App = ReturnType<TestEnv['makeApp']>;
const close = async (app: App, id: string) => {
  const { project } = await app.call('projects.get', { id });
  await app.call('projects.close', { id, rev: project.rev, kind: 'approved', comment: 'Fin de l’essai.' });
};
const template = (key: string) => emptyReport('€', REPORT_TEMPLATES.find((t) => t.key === key)!.widgets);

describe('rapports sur tous les projets (D-577)', () => {
  it('mêmes nombres que la synthèse, et le détail remonte aux éléments', async () => {
    const { app, a, program } = await world();
    const definition = template('sante');
    const run = await app.call('portfolio.runReport', { today: TODAY, definition, reading: [] });
    const { rows } = await app.call('portfolio.overview', { today: TODAY });
    const sum = (f: (r: (typeof rows)[number]) => number) => rows.reduce((n, r) => n + f(r), 0);
    expect(run.widgets.slice(0, 3).map((x) => x.totals[0])).toEqual([2, sum((r) => (r.blocked.applicable ? r.blocked.value.length : 0)), sum((r) => (r.overdue.applicable ? r.overdue.value.length : 0))]);
    expect(run.widgets[2]!.totals[0]).toBe(1);
    // Part terminée : la même par les éléments et par les projets, budget et demandes hors du compte.
    const share = await app.call('portfolio.runReport', { today: TODAY, definition: emptyReport('€', [{ ...definition.widgets[3]!, id: 'a' }, { ...definition.widgets[3]!, id: 'b', source: 'projects' }]), reading: [] });
    expect(share.widgets[0]!.totals).toEqual(share.widgets[1]!.totals);
    const late = await app.call('portfolio.reportRows', { today: TODAY, definition, reading: [], widgetId: 'c3' });
    expect(late.rows.map((r) => [r.title, r.projectId, r.due, r.late])).toEqual([['En retard', a, '2031-02-01', true]]);
    const only = await app.call('portfolio.runReport', { today: TODAY, definition, reading: [{ dim: 'program', keys: [program] }] });
    expect(only.widgets[0]!.totals).toEqual([1]);
    expect(run.options.direction).toEqual([{ key: 'support', label: 'Support' }, { key: '', label: 'Sans direction' }]);
  });

  it('budget vide non compté pour zéro ; coût des demandes ; relu après une écriture', async () => {
    const { app, b } = await world();
    const definition = template('budget');
    const read = async () => (await app.call('portfolio.runReport', { today: TODAY, definition, reading: [] })).widgets;
    const first = await read();
    expect([first[0]!.totals, first[0]!.notes, first[2]!.totals]).toEqual([[6000], ['1 projet sans « Budget prévu ».'], [4000]]);
    // Rien de payé n'a été saisi : ce n'est pas « 0 € ».
    expect([first[1]!.totals, first[1]!.notes]).toEqual([[null], ['2 projets sans « Payé ».']]);
    await app.call('items.create', { projectId: b, typeKey: 'ligne_budgetaire', title: 'Ligne', fields: { montant_prevu: 500 } } as never);
    expect((await read())[0]!.totals).toEqual([6500]);
  });

  it('enregistrer, modifier avec contrôle de version, mettre de côté, remettre ; refus d’une composition fausse', async () => {
    const { app } = await world();
    const r = await app.call('portfolio.saveReport', { name: 'Comité', definition: template('sante') });
    const m = await app.call('portfolio.saveReport', { id: r.id, rev: r.rev, name: 'Comité mensuel', definition: template('budget') });
    expect([m.rev, m.name, m.definition.widgets.length]).toEqual([2, 'Comité mensuel', 6]);
    await expect(app.call('portfolio.saveReport', { id: r.id, rev: 1, name: 'X', definition: template('sante') })).rejects.toMatchObject({ code: 'CONFLICT' });
    const put = await app.call('portfolio.archiveReport', { id: r.id, archived: true });
    await expect(app.call('portfolio.saveReport', { id: r.id, rev: put.rev, name: 'X', definition: template('sante') })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect((await app.call('portfolio.archiveReport', { id: r.id, archived: false })).archivedAt).toBeNull();
    const w = template('sante').widgets[0]!;
    await expect(app.call('portfolio.saveReport', { name: 'X', definition: emptyReport('€', [{ ...w, group: 'project' }]) })).rejects.toMatchObject({ code: 'VALIDATION' });
    expect(await app.call('portfolio.reports', undefined)).toHaveLength(1);
  });

  it('une direction écrite autrement est la même, dans les projets, les demandes et les filtres déjà gardés', async () => {
    const { app, b, program } = await world();
    await app.call('portfolio.classifyProject', { projectId: b, programId: program, direction: 'SUPPORT ' } as never);
    await app.call('portfolio.createRequest', { title: 'Écrans', direction: 'support' });
    const saved = await app.call('portfolio.saveReport', { name: 'R', definition: { ...template('sante'), filters: [{ dim: 'direction', keys: ['Support', 'SUPPORT'] }] } });
    expect(saved.definition.filters).toEqual([{ dim: 'direction', keys: ['support'] }]);
    const run = await app.call('portfolio.runReport', { today: TODAY, definition: saved.definition, reading: [] });
    expect([run.widgets[0]!.totals, run.options.direction]).toEqual([[2], [{ key: 'support', label: 'Support' }, { key: '', label: 'Sans direction' }]]);
    const requests = await app.call('portfolio.runReport', { today: TODAY, definition: template('budget'), reading: [{ dim: 'direction', keys: ['support'], source: 'requests' }] });
    expect(requests.widgets.find((x) => x.id === 'c5')!.count).toBe(1);
  });

  it('projet clôturé : plus rien en retard, comme dans son programme ; un tableau libre n’a pas « 0 en retard »', async () => {
    const { app, a, program } = await world();
    const definition = { ...template('sante'), includeClosed: true };
    const read = async () => (await app.call('portfolio.runReport', { today: TODAY, definition, reading: [] })).widgets;
    expect((await read())[2]!.totals).toEqual([1]);
    await close(app, a);
    const after = await read();
    const { rows } = await app.call('portfolio.overview', { today: TODAY, includeClosed: true });
    expect([after[2]!.totals, after[6]!.groups.find((g) => g.key === program)!.values[3], groupTotals(rows, 'program').find((g) => g.key === program)!.overdue]).toEqual([[0], 0, 0]);
    const situations = await app.call('portfolio.runReport', { today: TODAY, definition: { ...definition, widgets: [{ ...definition.widgets[4]!, source: 'items', measures: ['count'], group: 'situation' }] }, reading: [{ dim: 'project', keys: [a] }] });
    // Ni « En retard », ni « Dans les temps » : le projet est fini.
    expect(situations.widgets[0]!.groups.map((g) => g.label)).not.toContain('Dans les temps');
    expect(situations.widgets[0]!.groups.map((g) => g.label)).toContain('Projet clôturé ou archivé');

    const libre = await app.call('projects.create', { name: 'Idées', methodKey: 'builtin.board' });
    const row = (await app.call('portfolio.overview', { today: TODAY })).rows.find((r) => r.projectId === libre.id)!;
    const bars = (await read())[4]!;
    expect(bars.groups.find((g) => g.key === libre.id)!.values).toEqual([row.blocked.applicable ? 0 : null, row.overdue.applicable ? 0 : null]);
    expect(row.blocked.applicable && row.overdue.applicable).toBe(false);
    expect(bars.notes.some((n) => n.endsWith('non suivis par la méthode : 1 projet.'))).toBe(true);
  });

  it('un filtre dit toujours ce qu’il vise : projet clôturé, à la corbeille, effacé ; statut prévu, statut disparu ; même nom à l’export', async () => {
    const { app, printer, a, b } = await world();
    const one = template('sante').widgets[0]!;
    const { id } = await app.call('portfolio.saveReport', { name: 'Suivi', definition: { ...emptyReport('€', [one]), filters: [{ dim: 'project', keys: [a] }] } });
    const names = async () => (await app.call('portfolio.runReport', { today: TODAY, definition: (await app.call('portfolio.reports', undefined)).find((r) => r.id === id)!.definition, reading: [] })).filterNames.map((n) => [n.label, n.why]);
    expect(await names()).toEqual([]);
    await close(app, a);
    expect(await names()).toEqual([['Portail (clôturé)', 'closed']]);
    await app.call('documents.exportSheet', { sheet: { kind: 'report', id, reading: [] }, today: TODAY, format: 'pdf', targetPath: join(env.root, 'r.pdf') });
    expect(printer.calls[0]!.html).toContain('Projet : Portail (clôturé)');
    const closed = await app.call('projects.get', { id: a });
    const { rev } = await app.call('projects.reopen', { id: a, rev: closed.project.rev, reason: 'Essai.' });
    await app.call('projects.delete', { id: a, rev });
    expect(await names()).toEqual([['Portail (à la corbeille)', 'trash']]);
    await app.call('trash.purgeProject', { projectId: a, confirmName: 'Portail' });
    expect(await names()).toEqual([['Projet effacé', 'gone']]);

    const def = (await app.call('projects.get', { id: b })).method.definition;
    const used = new Set((await app.call('items.list', { projectId: b })).map((i) => i.state));
    const unused = def.workflows.find((x) => x.key === def.objectTypes.find((t) => t.key === 'action')!.workflow)!.states.find((x) => !used.has(x.key))!.label;
    const state = (key: string) => app.call('portfolio.runReport', { today: TODAY, definition: emptyReport('€', [{ ...one, source: 'items', title: 'T', filters: [{ dim: 'state', keys: [key] }] }]), reading: [] });
    expect([(await state(unused)).widgets[0]!.notes, (await state('Ancien statut')).widgets[0]!.notes]).toEqual([[], ['Filtre à revoir : Ancien statut (n’existe plus).']]);
  });

  it('une valeur qu’un projet actif porte ou que sa méthode prévoit n’est pas dite « clôturée », même sans ligne dans le cadre', async () => {
    const { app, a, b, program } = await world();
    const widget = { ...template('sante').widgets[0]!, title: 'T' };
    // Cadre « Demandes », filtré sur un programme et une direction que seuls des projets portent.
    const notes = async (dim: 'program' | 'direction' | 'state' | 'type', key: string, source: 'requests' | 'items') =>
      (await app.call('portfolio.runReport', { today: TODAY, definition: emptyReport('€', [{ ...widget, source, filters: [{ dim, keys: [key] }] }]), reading: [] })).widgets[0]!.notes;
    expect([await notes('program', program, 'requests'), await notes('direction', 'support', 'requests')]).toEqual([[], []]);
    // Seul le projet clôturé porte ce programme et cette direction ; sa méthode est aussi celle d'un projet actif.
    await close(app, a);
    expect([await notes('direction', 'support', 'requests'), await notes('type', 'Action', 'items')]).toEqual([['Filtre à revoir : Support (projets clôturés).'], []]);
    // Plus aucun projet actif ne suit cette méthode : ses statuts ne sont prévus que chez les clôturés.
    await close(app, b);
    expect(await notes('state', 'En cours', 'items')).toEqual(['Filtre à revoir : En cours (projets clôturés).']);
  });

  it('projet clôturé sans élément, clôturés comptés : rien à revoir dans le filtre', async () => {
    const { app } = await world();
    const vide = await app.call('projects.create', { name: 'Vide', methodKey: 'builtin.simple' });
    await close(app, vide.id);
    const notes = async (includeClosed: boolean) => {
      const widget = { ...template('sante').widgets[0]!, title: 'T', source: 'items' as const, filters: [{ dim: 'project' as const, keys: [vide.id] }] };
      return (await app.call('portfolio.runReport', { today: TODAY, definition: { ...emptyReport('€', [widget]), includeClosed }, reading: [] })).widgets[0]!.notes;
    };
    expect([await notes(false), await notes(true)]).toEqual([['Filtre à revoir : Vide (clôturé).'], []]);
  });

  it('un type sans échéance ou sans statut « bloqué » n’est pas « 0 » : le cadre le dit là où la valeur manque', async () => {
    const { app, a } = await world();
    await app.call('items.create', { projectId: a, typeKey: 'decision', title: 'Choisir' } as never);
    const widget = { ...template('sante').widgets[0]!, title: 'T', kind: 'table' as const, source: 'items' as const, group: 'type' as const, measures: ['late' as const, 'blocked' as const] };
    const r = (await app.call('portfolio.runReport', { today: TODAY, definition: emptyReport('€', [widget]), reading: [] })).widgets[0]!;
    const { def } = await app.call('projects.get', { id: a }).then((x) => ({ def: x.method.definition }));
    for (const g of r.groups) {
      const type = def.objectTypes.find((t) => t.label === g.label)!;
      expect(g.values[0] === null, g.label).toBe(!type.roles?.due);
      expect(g.values[1] === null, g.label).toBe(!def.workflows.find((x) => x.key === type.workflow)?.states.some((x) => x.blocked));
    }
    expect(r.notes.some((n) => n.includes('non suivi'))).toBe(r.groups.some((g) => g.values.includes(null)));
    expect(r.groups.some((g) => g.values.includes(null))).toBe(true);
  });

  it('deux rapports n’ont pas le même nom : ni à la création, ni en renommant, ni en remettant', async () => {
    const { app } = await world();
    const definition = template('sante');
    const one = await app.call('portfolio.saveReport', { name: 'Comité', definition });
    const refused = { code: 'VALIDATION', message: 'Un rapport porte déjà le nom « comite ».' };
    await expect(app.call('portfolio.saveReport', { name: 'comite', definition })).rejects.toMatchObject(refused);
    const two = await app.call('portfolio.saveReport', { name: 'Autre', definition });
    await expect(app.call('portfolio.saveReport', { id: two.id, rev: two.rev, name: 'comite', definition })).rejects.toMatchObject(refused);
    await app.call('portfolio.archiveReport', { id: one.id, archived: true });
    await app.call('portfolio.saveReport', { name: 'comite', definition });
    await expect(app.call('portfolio.archiveReport', { id: one.id, archived: false })).rejects.toMatchObject({ code: 'VALIDATION' });
  });

  it('effacement définitif d’un projet : retiré des filtres, et le filtre ne s’ouvre pas à tous les projets', async () => {
    const { app, a, b } = await world();
    const save = (name: string, keys: string[]) => app.call('portfolio.saveReport', { name, definition: { ...template('sante'), filters: [{ dim: 'project', keys }] } });
    await save('Deux', [a, b]);
    await save('Un seul', [a]);
    const { project } = await app.call('projects.get', { id: a });
    await app.call('projects.delete', { id: a, rev: project.rev });
    await app.call('trash.purgeProject', { projectId: a, confirmName: 'Portail' });
    const after = await app.call('portfolio.reports', undefined);
    expect(JSON.stringify(after)).not.toContain(a);
    expect(after[0]!.definition.filters).toEqual([{ dim: 'project', keys: [b] }]);
    const run = await app.call('portfolio.runReport', { today: TODAY, definition: after[1]!.definition, reading: [] });
    expect(run.widgets[0]!.totals).toEqual([0]);
  });
});
