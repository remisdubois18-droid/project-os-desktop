/** D-577 — rapports sur la partie locale réelle : mêmes nombres que la synthèse, enregistrement, effacement d'un projet. */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { emptyReport, REPORT_TEMPLATES } from '../../src/core/portfolio/report-templates';
import { testEnv, type TestEnv } from '../helpers/backend';

const TODAY = '2031-03-10';
let env: TestEnv;
afterEach(() => env?.cleanup());

async function world() {
  env = testEnv();
  const app = env.makeApp({});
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
  return { app, a, b, program: program.id };
}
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
    expect(run.options.direction).toEqual([{ key: 'Support', label: 'Support' }, { key: '', label: 'Sans direction' }]);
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
