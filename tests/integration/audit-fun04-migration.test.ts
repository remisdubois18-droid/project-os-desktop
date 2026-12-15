/**
 * Audit du 2026-12-11, FUN-04 (D-312), par l'API réelle : la Méthode par phases 1.5.0 renomme « objectif » en « objectifs » et
 * « responsable » en « chef_projet » pour que la note de cadrage se remplisse. Un projet resté en 1.4.0 qui passe en 1.5.0 voit
 * ces deux pertes annoncées par le plan, jamais en silence ; un projet neuf prend la 1.5.0 avec ses champs de cadrage et un
 * registre des risques.
 */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
});
afterEach(() => env.cleanup());

describe('Audit FUN-04 — passage de la Méthode par phases à la 1.5.0', () => {
  it('projet neuf en 1.5.0 (la 1.6.0 de D-335 garde ces champs), champs de cadrage enregistrés, risques créables', async () => {
    const p = await app.call('projects.create', { name: 'Neuf', methodKey: 'builtin.phases', methodVersion: '1.5.0' });
    expect(p.methodVersion).toBe('1.5.0');
    const u = await app.call('projects.update', { id: p.id, rev: p.rev, fields: { contexte: 'Messagerie vieillissante', perimetre: 'Services centraux', enveloppe_budgetaire: 12000 } });
    expect(u.fields).toMatchObject({ contexte: 'Messagerie vieillissante', perimetre: 'Services centraux', enveloppe_budgetaire: 12000 });
    const r = await app.call('items.create', { projectId: p.id, typeKey: 'risque', title: 'Retard du prestataire', fields: { probabilite: 'probable', impact: 'fort' } });
    expect(r.fields.criticite).toBe(9);
  });

  it('projet en 1.4.0 : le plan annonce les deux champs renommés, valeurs comprises', async () => {
    const p0 = await app.call('projects.create', { name: 'Ancien', methodKey: 'builtin.phases', methodVersion: '1.4.0' });
    const p1 = await app.call('projects.update', { id: p0.id, rev: p0.rev, fields: { objectif: 'Un objectif', responsable: 'Camille Exemple' } });
    const plan = await app.call('projects.migrationPlan', { id: p1.id, toVersion: '1.5.0' });
    expect(plan.blocking).toEqual([]);
    expect(plan.dataLoss.map((l) => [l.itemId, l.field, l.value]).sort()).toEqual([
      [null, 'objectif', 'Un objectif'],
      [null, 'responsable', 'Camille Exemple'],
    ]);
    expect(plan.types.find((t) => t.typeKey === 'risque')).toMatchObject({ change: 'added', itemCount: 0 });
  });
});
