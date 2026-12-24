/** D-576 — essais de choix sur la partie locale réelle : enregistrement, chiffres relus, arbitrage figé, export, effacement d'un projet. */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { solveSelection } from '../../src/core/portfolio/selection';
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
  const valeur = await app.call('portfolio.saveCriterion', { name: 'Valeur', weight: 1, direction: 'higher_better', position: 0 });
  const project = async (name: string, planned: number | null, score: number | null) => {
    const p = await app.call('projects.create', { name, methodKey: 'builtin.simple' });
    if (planned !== null) await app.call('items.create', { projectId: p.id, typeKey: 'ligne_budgetaire', title: 'Ligne', fields: { montant_prevu: planned } } as never);
    if (score !== null) await app.call('portfolio.setScore', { projectId: p.id, criterionId: valeur.id, score });
    return p.id;
  };
  const a = await project('Portail', 6000, 5);
  const b = await project('Téléphonie', 5000, 4);
  const sans = await project('Sans budget', null, 5);
  const r = await app.call('portfolio.createRequest', { title: 'Archivage', cost: 4000, loadDays: 10 });
  await app.call('portfolio.setRequestScore', { id: r.id, criterionId: valeur.id, score: 4 });
  await app.call('portfolio.createRequest', { title: 'Refusée', cost: 1 }).then((x) => app.call('portfolio.decideRequest', { id: x.id, rev: x.rev, outcome: 'rejected', note: 'Non.' }));
  const base = { budget: 9000, currency: '€', loadDays: null, entries: [] };
  return { app, printer, a, b, sans, r, base };
}

describe('choix selon le budget (D-576)', () => {
  it('chiffres du moment : budget des projets, coût des demandes ouvertes ; les terminées n’y sont pas', async () => {
    const { app, a, b, r, base } = await world();
    const s = await app.call('portfolio.saveSelection', { ...base, name: 'Essai 1' });
    const { selections, candidates } = await app.call('portfolio.selections', { today: TODAY });
    expect(selections).toEqual([s]);
    expect(candidates.map((c) => [c.name, c.cost, c.score, c.kind])).toEqual([
      ['Portail', 6000, 100, 'project'],
      ['Sans budget', null, 100, 'project'],
      ['Téléphonie', 5000, 75, 'project'],
      ['Archivage', 4000, 75, 'request'],
    ]);
    expect(solveSelection(s, candidates).rows.filter((x) => x.kept).map((x) => x.id)).toEqual([b, r.id]);
    expect(solveSelection({ ...s, budget: 10_000 }, candidates).rows.filter((x) => x.kept).map((x) => x.id)).toEqual([a, r.id]);
  });

  it('modifier : version contrôlée, choix sans effet non gardés, mis de côté puis remis', async () => {
    const { app, a, b, base } = await world();
    const s = await app.call('portfolio.saveSelection', { ...base, name: 'Essai 1' });
    await expect(app.call('portfolio.saveSelection', { ...base, id: s.id, name: 'X' })).rejects.toMatchObject({ code: 'CONFLICT' });
    const m = await app.call('portfolio.saveSelection', {
      ...base, id: s.id, rev: s.rev, name: 'Prudent', budget: 5000.5,
      entries: [{ kind: 'project', id: a, mode: 'in', cost: null, loadDays: null }, { kind: 'project', id: b, mode: 'auto', cost: null, loadDays: null }],
    });
    expect([m.name, m.budget, m.rev, m.entries.map((e) => e.id)]).toEqual(['Prudent', 5000.5, 2, [a]]);
    // Rien ne change : ni version, ni ligne au Journal.
    expect((await app.call('portfolio.saveSelection', { ...base, id: s.id, rev: 2, name: 'Prudent', budget: 5000.5, entries: m.entries })).rev).toBe(2);
    expect((await app.call('history.list', { entityId: s.id })).map((e) => e.action).sort()).toEqual(['portfolio.selection_created', 'portfolio.selection_updated']);
    const put = await app.call('portfolio.archiveSelection', { id: s.id, archived: true });
    expect(put.archivedAt).not.toBeNull();
    await expect(app.call('portfolio.saveSelection', { ...base, id: s.id, rev: put.rev, name: 'Y' })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect((await app.call('portfolio.archiveSelection', { id: s.id, archived: false })).archivedAt).toBeNull();
    const twice = [{ kind: 'project' as const, id: a, mode: 'in' as const, cost: null, loadDays: null }];
    await expect(app.call('portfolio.saveSelection', { ...base, name: 'Z', entries: [...twice, ...twice] })).rejects.toMatchObject({ code: 'VALIDATION' });
  });

  it('arbitrage : l’essai y est figé ; le modifier ensuite n’y change rien', async () => {
    const { app, a, b, r, base } = await world();
    const s = await app.call('portfolio.saveSelection', { ...base, name: 'Comité de mars' });
    const arb = await app.call('portfolio.recordArbitration', { title: 'Comité', decidedOn: TODAY, decision: 'Téléphonie et archivage.', projects: [{ projectId: a, note: 'Non retenu' }, { projectId: b, note: 'Retenu' }], selection: { id: s.id, today: TODAY } });
    await app.call('portfolio.saveSelection', { ...base, id: s.id, rev: s.rev, name: 'Autre', budget: 1 });
    const kept = (await app.call('portfolio.arbitrations', {}))[0]!;
    expect(kept.id).toBe(arb.id);
    expect([kept.inputs.selection!.name, kept.inputs.selection!.budget, kept.inputs.selection!.outcome.cost]).toEqual(['Comité de mars', 9000, 9000]);
    expect(kept.inputs.selection!.outcome.rows.filter((x) => x.kept).map((x) => x.id)).toEqual([b, r.id]);
    const without = await app.call('portfolio.recordArbitration', { title: 'Sans essai', decidedOn: TODAY, decision: 'Rien.', projects: [] });
    expect(without.inputs.selection).toBeUndefined();
    await expect(app.call('portfolio.recordArbitration', { title: 'X', decidedOn: TODAY, decision: 'Y', projects: [], selection: { id: 'inconnu', today: TODAY } })).rejects.toMatchObject({ code: 'NOT_FOUND' });
    expect(await app.call('portfolio.arbitrations', {})).toHaveLength(2);
  });

  it('demande devenue projet : ses notes, son coût, ses jours et le choix de chaque essai la suivent', async () => {
    const { app, a, r, base } = await world();
    const forced = (kind: 'project' | 'request', id: string, mode: 'in' | 'out') => ({ kind, id, mode, cost: null, loadDays: null });
    const s = await app.call('portfolio.saveSelection', { ...base, name: 'E', entries: [forced('request', r.id, 'in'), forced('project', a, 'out')] });
    const read = async () => {
      const { selections, candidates } = await app.call('portfolio.selections', { today: TODAY });
      return { selection: selections[0]!, candidates, outcome: solveSelection(selections[0]!, candidates) };
    };
    const before = await read();
    const live = (await app.call('portfolio.requests', undefined)).requests.find((x) => x.id === r.id)!;
    const accepted = await app.call('portfolio.decideRequest', { id: r.id, rev: live.rev, outcome: 'accepted', note: 'Oui.' });
    const project = await app.call('projects.create', { name: 'Archivage', methodKey: 'builtin.simple' });
    await app.call('portfolio.convertRequest', { id: r.id, rev: accepted.rev, projectId: project.id });
    const after = await read();
    expect(after.candidates.find((c) => c.id === project.id)).toMatchObject({ kind: 'project', score: 75, cost: 4000, currency: '€', loadDays: 10, costFrom: accepted.ref });
    expect([after.outcome.cost, after.outcome.score, after.outcome.kept]).toEqual([before.outcome.cost, before.outcome.score, before.outcome.kept]);
    expect(after.selection.entries).toEqual([forced('project', project.id, 'in'), forced('project', a, 'out')]);
    expect(after.selection.rev).toBe(s.rev + 1);
    // Le budget saisi dans le projet prend la place du coût de la demande ; les jours restent les siens.
    await app.call('items.create', { projectId: project.id, typeKey: 'ligne_budgetaire', title: 'Ligne', fields: { montant_prevu: 4500 } } as never);
    const own = (await read()).candidates.find((c) => c.id === project.id)!;
    expect([own.cost, own.loadDays, own.costFrom]).toEqual([4500, 10, undefined]);
  });

  it('demande devenue projet : une note ou un choix déjà donnés au projet restent les siens', async () => {
    const { app, r, base } = await world();
    const live = (await app.call('portfolio.requests', undefined)).requests.find((x) => x.id === r.id)!;
    const accepted = await app.call('portfolio.decideRequest', { id: r.id, rev: live.rev, outcome: 'accepted', note: 'Oui.' });
    const project = await app.call('projects.create', { name: 'Archivage', methodKey: 'builtin.simple' });
    await app.call('portfolio.setScore', { projectId: project.id, criterionId: Object.keys(live.scores)[0]!, score: 1 });
    await app.call('portfolio.saveSelection', { ...base, name: 'E', entries: [{ kind: 'request', id: r.id, mode: 'in', cost: 1, loadDays: null }, { kind: 'project', id: project.id, mode: 'out', cost: null, loadDays: null }] });
    await app.call('portfolio.convertRequest', { id: r.id, rev: accepted.rev, projectId: project.id });
    const { selections, candidates } = await app.call('portfolio.selections', { today: TODAY });
    expect(candidates.find((c) => c.id === project.id)!.score).toBe(0);
    expect(selections[0]!.entries).toEqual([{ kind: 'project', id: project.id, mode: 'out', cost: null, loadDays: null }]);
  });

  it('deux essais n’ont pas le même nom : ni à la création, ni en renommant, ni en remettant', async () => {
    const { app, base } = await world();
    const one = await app.call('portfolio.saveSelection', { ...base, name: 'Été prudent' });
    const refused = { code: 'VALIDATION', message: 'Un essai porte déjà le nom « ete PRUDENT ».' };
    await expect(app.call('portfolio.saveSelection', { ...base, name: 'ete PRUDENT' })).rejects.toMatchObject(refused);
    const two = await app.call('portfolio.saveSelection', { ...base, name: 'Autre' });
    await expect(app.call('portfolio.saveSelection', { ...base, id: two.id, rev: two.rev, name: 'ete PRUDENT' })).rejects.toMatchObject(refused);
    // Le sien, écrit autrement, reste permis ; un nom mis de côté est libre, et ne revient pas en double.
    expect((await app.call('portfolio.saveSelection', { ...base, id: one.id, rev: one.rev, name: 'ÉTÉ PRUDENT' })).name).toBe('ÉTÉ PRUDENT');
    await app.call('portfolio.archiveSelection', { id: one.id, archived: true });
    await app.call('portfolio.saveSelection', { ...base, name: 'Été prudent' });
    await expect(app.call('portfolio.archiveSelection', { id: one.id, archived: false })).rejects.toMatchObject({ code: 'VALIDATION' });
  });

  it('projet né d’une demande puis effacé : l’essai rend le choix à la demande, sans les nombres saisis pour le projet', async () => {
    const { app, a, r, base } = await world();
    const live = (await app.call('portfolio.requests', undefined)).requests.find((x) => x.id === r.id)!;
    const accepted = await app.call('portfolio.decideRequest', { id: r.id, rev: live.rev, outcome: 'accepted', note: 'Oui.' });
    const born = await app.call('projects.create', { name: 'Archivage', methodKey: 'builtin.simple' });
    await app.call('portfolio.convertRequest', { id: r.id, rev: accepted.rev, projectId: born.id });
    const other = { kind: 'project' as const, id: a, mode: 'out' as const, cost: null, loadDays: null };
    await app.call('portfolio.saveSelection', { ...base, name: 'E', entries: [{ kind: 'project', id: born.id, mode: 'in', cost: 7777, loadDays: 3 }, other] });
    const { project } = await app.call('projects.get', { id: born.id });
    await app.call('projects.delete', { id: born.id, rev: project.rev });
    await app.call('trash.purgeProject', { projectId: born.id, confirmName: 'Archivage' });
    const { selections } = await app.call('portfolio.selections', { today: TODAY });
    expect(selections[0]!.entries).toEqual([{ kind: 'request', id: r.id, mode: 'in', cost: null, loadDays: null }, other]);
  });

  it('export de l’essai : mêmes valeurs que le calcul', async () => {
    const { app, printer, base } = await world();
    const s = await app.call('portfolio.saveSelection', { ...base, name: 'Essai <1>' });
    const out = await app.call('documents.exportSheet', { sheet: { kind: 'selection', id: s.id }, today: TODAY, format: 'pdf', targetPath: join(env.root, 'choix.pdf') });
    expect(out.count).toBe(4);
    const html = printer.calls[0]!.html;
    expect(html).toContain('Essai &lt;1&gt;');
    expect(html).toContain('2 éléments retenus sur 4');
    expect(html).toMatch(/<td>Non<\/td><td>—<\/td><td>Sans budget<\/td><td>Projet<\/td><td class="n">100 %<\/td><td>—<\/td><td>—<\/td><td>Coût à renseigner<\/td>/);
  });

  it('effacement définitif d’un projet : retiré des essais et des arbitrages', async () => {
    const { app, a, b, base } = await world();
    const s = await app.call('portfolio.saveSelection', { ...base, name: 'E', entries: [a, b].map((id) => ({ kind: 'project' as const, id, mode: 'in' as const, cost: null, loadDays: null })) });
    await app.call('portfolio.recordArbitration', { title: 'T', decidedOn: TODAY, decision: 'D', projects: [], selection: { id: s.id, today: TODAY } });
    const p = await app.call('projects.get', { id: a });
    await app.call('projects.delete', { id: a, rev: p.project.rev });
    await app.call('trash.purgeProject', { projectId: a, confirmName: 'Portail' });
    const after = await app.call('portfolio.selections', { today: TODAY });
    expect(after.selections[0]!.entries.map((e) => e.id)).toEqual([b]);
    const arb = (await app.call('portfolio.arbitrations', {}))[0]!;
    expect(JSON.stringify(arb)).not.toContain(a);
    // Les totaux gardés suivent les lignes restantes : le coût du projet effacé ne se retrouve pas par différence.
    const o = arb.inputs.selection!.outcome;
    expect([o.rows.length, o.kept, o.cost]).toEqual([3, 1, 5000]);
  });
});
