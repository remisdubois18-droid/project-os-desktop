/**
 * T12a — cycle de vie : projet supprimé puis restauré (A5, D-72) : règles et exécutions intactes, aucune exécution pendant la corbeille ; carte supprimée entre
 * le geste et l'effet : effet sauté ; carte restaurée : ne réveille aucune règle (la restauration ne publie aucun événement : essai statique des chemins) ;
 * projet archivé : écritures refusées ; tables déclarées répliquées et de portée projet (sauvegarde et fichier du projet les reprennent ensemble).
 */
import { afterEach, describe, expect, it } from 'vitest';
import { rulesModule } from '../../src/backend/modules/rules';
import { addRule, fire, runsOf, setup, type RulesWorld } from './t12-montage';

let w: RulesWorld | undefined;
afterEach(() => {
  w?.env.cleanup();
  w = undefined;
});
const rows = (x: RulesWorld, t: string) => JSON.stringify(x.app.requireSession().db.all(`SELECT * FROM ${t} ORDER BY 1`));

describe('T12a : cycle de vie', () => {
  it('projet supprimé puis restauré : règles et exécutions intactes, aucune exécution pendant la corbeille', async () => {
    w = await setup(1);
    const id = await addRule(w.app, w.projectId, 'R', { when: { kind: 'done' }, only: [], then: [{ kind: 'comment', text: 'x' }] });
    await w.app.call('board.setDone', { itemId: w.items[0]!.id, done: true });
    await fire(w, { kind: 'card.done', itemId: w.items[0]!.id });
    const before = [rows(w, 'automation_rules'), rows(w, 'rule_runs')];
    await w.app.call('projects.delete', { id: w.projectId, rev: (await w.app.call('projects.get', { id: w.projectId })).project.rev });
    await expect(w.app.call('rule.begin', { projectId: w.projectId, ruleId: id, cardId: w.items[0]!.id, station: 'p' })).rejects.toBeTruthy();
    await expect(w.app.call('rule.create', { projectId: w.projectId, viewKey: 'kanban', spec: { when: { kind: 'done' }, only: [], then: [{ kind: 'archive' }] } as never })).rejects.toBeTruthy();
    expect([rows(w, 'automation_rules'), rows(w, 'rule_runs')]).toEqual(before);
    await w.app.call('projects.restore', { id: w.projectId, rev: (await w.app.call('projects.get', { id: w.projectId })).project.rev });
    expect([rows(w, 'automation_rules'), rows(w, 'rule_runs')]).toEqual(before);
    expect((await w.app.call('rule.list', { projectId: w.projectId })).rules).toHaveLength(1);
    expect(runsOf(w.app)).toHaveLength(1); // la restauration n'a rien exécuté
  }, 300_000);

  it('carte supprimée entre le geste et l’effet : rien ne s’écrit sur elle, aucune exécution', async () => {
    w = await setup(1);
    const id = await addRule(w.app, w.projectId, 'R', { when: { kind: 'done' }, only: [], then: [{ kind: 'comment', text: 'x' }] });
    await w.app.call('board.setDone', { itemId: w.items[0]!.id, done: true });
    await w.app.call('items.delete', { id: w.items[0]!.id, rev: (await w.app.call('items.get', { id: w.items[0]!.id })).rev });
    expect((await fire(w, { kind: 'card.done', itemId: w.items[0]!.id })).outcomes).toEqual([]);
    await expect(w.app.call('rule.begin', { projectId: w.projectId, ruleId: id, cardId: w.items[0]!.id, station: 'p' })).rejects.toMatchObject({ code: 'IMMUTABLE' });
    expect(runsOf(w.app)).toEqual([]);
  }, 300_000);

  it('les tables sont déclarées répliquées et de portée projet : la sauvegarde et le fichier du projet les reprennent ensemble', () => {
    expect([...rulesModule.replication!.replicatedTables!].sort()).toEqual(['automation_rules', 'rule_fired', 'rule_runs', 'rule_settings']);
    for (const t of ['automation_rules', 'rule_fired', 'rule_runs', 'rule_settings']) expect(rulesModule.tableScopes![t]).toEqual({ kind: 'project', project: { column: 'project_id' } });
  });
});
