/** D-578 — fiche d'un programme et objectifs sur la partie locale réelle : versions, mesures, refus, journal, effacement d'un projet. */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { testEnv, type TestEnv } from '../helpers/backend';
import { fakePrinter } from '../helpers/print';

let env: TestEnv;
afterEach(() => env?.cleanup());

async function world() {
  env = testEnv();
  const printer = fakePrinter();
  const app = env.makeApp({ printer });
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  const program = await app.call('portfolio.saveProgram', { name: 'Relation clients' });
  const a = await app.call('projects.create', { name: 'Portail', methodKey: 'builtin.simple' });
  const b = await app.call('projects.create', { name: 'Téléphonie', methodKey: 'builtin.simple' });
  const base = { programId: program.id, title: 'Dossiers en ligne', owner: 'Ana', kind: 'number' as const, unit: '%', start: 20, target: 80, startsOn: '2031-01-01', dueOn: '2031-12-31', projectIds: [a.id, b.id] };
  return { app, printer, program, a: a.id, b: b.id, base };
}

describe('programmes et objectifs (D-578)', () => {
  it('fiche d’un programme : chaque champ, la version, les dates, et rien d’autre ne change', async () => {
    const { app, program } = await world();
    expect(program).toMatchObject({ rev: 1, sponsor: '', envelope: null, currency: '€' });
    const p = await app.call('portfolio.saveProgram', { id: program.id, rev: 1, name: 'Relation clients', description: 'Mieux répondre', sponsor: 'Lina', owner: 'Ana', startsOn: '2031-01-01', endsOn: '2031-12-31', envelope: 0, currency: 'CHF' });
    expect(p).toMatchObject({ rev: 2, description: 'Mieux répondre', sponsor: 'Lina', envelope: 0, currency: 'CHF' });
    expect(await app.call('portfolio.saveProgram', { id: program.id, name: 'Clients' })).toMatchObject({ rev: 3, sponsor: 'Lina', endsOn: '2031-12-31', envelope: 0 });
    await expect(app.call('portfolio.saveProgram', { id: program.id, rev: 1, name: 'X' })).rejects.toMatchObject({ code: 'CONFLICT' });
    await expect(app.call('portfolio.saveProgram', { id: program.id, name: 'Clients', startsOn: '2032-01-01' })).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(app.call('portfolio.saveProgram', { id: program.id, name: 'Clients', endsOn: '2031-02-31' })).rejects.toMatchObject({ code: 'VALIDATION' });
  });

  it('objectif : créer, mesurer, corriger, retirer, modifier, mettre de côté', async () => {
    const { app, base, a } = await world();
    const g = await app.call('portfolio.saveGoal', base);
    await app.call('portfolio.measureGoal', { id: g.id, on: '2031-06-01', value: 50, note: 'Relevé' });
    await app.call('portfolio.measureGoal', { id: g.id, on: '2031-03-01', value: 30 });
    const fixed = await app.call('portfolio.measureGoal', { id: g.id, on: '2031-06-01', value: 55 });
    expect(fixed.measures).toEqual([{ on: '2031-03-01', value: 30, note: '' }, { on: '2031-06-01', value: 55, note: 'Relevé' }]);
    const less = await app.call('portfolio.measureGoal', { id: g.id, on: '2031-03-01', value: null });
    expect(less.measures).toHaveLength(1);
    await expect(app.call('portfolio.saveGoal', { ...base, id: g.id, rev: 1 })).rejects.toMatchObject({ code: 'CONFLICT' });
    await expect(app.call('portfolio.saveGoal', { ...base, id: g.id, rev: less.rev, kind: 'fact' })).rejects.toMatchObject({ code: 'VALIDATION' });
    const kept = await app.call('portfolio.saveGoal', { ...base, id: g.id, rev: less.rev, title: 'Dossiers', projectIds: [a] });
    expect([kept.title, kept.projectIds, kept.measures.length]).toEqual(['Dossiers', [a], 1]);
    await app.call('portfolio.archiveGoal', { id: g.id, archived: true });
    await expect(app.call('portfolio.measureGoal', { id: g.id, on: '2031-07-01', value: 60 })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    const list = await app.call('portfolio.goals', undefined);
    expect(list).toEqual([await app.call('portfolio.archiveGoal', { id: g.id, archived: true })]);
  });

  it('un fait se constate ; date impossible, projet ou programme inconnu refusés sans rien écrire', async () => {
    const { app, base, program } = await world();
    const fact = await app.call('portfolio.saveGoal', { ...base, kind: 'fact', unit: 'ignorée', start: 3, target: 3 });
    expect([fact.unit, fact.start, fact.target]).toEqual(['', 0, 1]);
    await expect(app.call('portfolio.measureGoal', { id: fact.id, on: '2031-06-01', value: 0.5 })).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(app.call('portfolio.measureGoal', { id: fact.id, on: '2031-02-30', value: 1 })).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(app.call('portfolio.saveGoal', { ...base, projectIds: ['inconnu'] })).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await app.call('portfolio.archiveProgram', { id: program.id, archived: true });
    await expect(app.call('portfolio.saveGoal', base)).rejects.toMatchObject({ code: 'VALIDATION' });
    // Un objectif déjà rattaché reste modifiable quand son programme est mis de côté.
    await app.call('portfolio.saveGoal', { ...base, kind: 'fact', id: fact.id, rev: fact.rev, title: 'Ouvert' });
    expect(await app.call('portfolio.goals', undefined)).toHaveLength(1);
  });

  it('export de la fiche : chiffres, objectifs et projets, projet clôturé compris', async () => {
    const { app, printer, base, program, a, b } = await world();
    for (const projectId of [a, b]) await app.call('portfolio.classifyProject', { projectId, programId: program.id, direction: null });
    await app.call('items.create', { projectId: a, typeKey: 'ligne_budgetaire', title: 'Licences', fields: { montant_prevu: 1500 } } as never);
    await app.call('portfolio.saveProgram', { id: program.id, name: 'Relation <clients>', sponsor: 'Lina', envelope: 1000 });
    const g = await app.call('portfolio.saveGoal', base);
    await app.call('portfolio.measureGoal', { id: g.id, on: '2031-06-01', value: 82.5 });
    const { project } = await app.call('projects.get', { id: b });
    await app.call('projects.close', { id: b, rev: project.rev, kind: 'approved', comment: 'Fini.' });
    const out = await app.call('documents.exportSheet', { sheet: { kind: 'program', id: program.id }, today: '2031-06-10', format: 'pdf', targetPath: join(env.root, 'programme.pdf') });
    expect(out.count).toBe(2);
    const html = printer.calls[0]!.html;
    expect(html).toContain('Programme : Relation &lt;clients&gt;');
    expect(html).toMatch(/dépassée de 500,00/);
    expect(html).toMatch(/<td>Dossiers en ligne<\/td><td>Atteint<\/td><td class="n">82,5 %<\/td><td>01\/06\/2031<\/td><td class="n">80 %<\/td>/);
    expect(html).toContain('<td>Téléphonie</td><td>Clôturé</td>');
  });

  it('effacement définitif d’un projet : il quitte les objectifs qui le citent', async () => {
    const { app, base, a, b } = await world();
    await app.call('portfolio.saveGoal', base);
    const { project } = await app.call('projects.get', { id: a });
    await app.call('projects.delete', { id: a, rev: project.rev });
    await app.call('trash.purgeProject', { projectId: a, confirmName: 'Portail' });
    expect((await app.call('portfolio.goals', undefined))[0]!.projectIds).toEqual([b]);
    const second = await app.call('projects.get', { id: b });
    await app.call('projects.delete', { id: b, rev: second.project.rev });
    await expect(app.call('portfolio.saveGoal', base)).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await expect(app.call('portfolio.saveGoal', { ...base, projectIds: [b] })).rejects.toMatchObject({ code: 'VALIDATION' });
  });
});
