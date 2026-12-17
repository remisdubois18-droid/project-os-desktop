/**
 * D-362 — Méthode simple 1.10.0 et Méthode par phases 1.8.0 : seuls des textes changent (navigation en cinq parties). Par l'API
 * réelle du produit, un projet resté en 1.9.0 (simple) ou en 1.7.0 (par phases), avec une fiche remplie et des éléments, passe
 * à la nouvelle version sans ligne bloquante, sans perte annoncée, sans correspondance d'état à choisir et sans type ajouté ni
 * retiré ; ses éléments, ses valeurs et son historique sont gardés, et le projet neuf prend la nouvelle version.
 * Valeurs attendues écrites à la main.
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
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Espace fictif' });
});
afterEach(() => env.cleanup());

describe('D-362 — passage aux versions « cinq parties » sans perte', () => {
  for (const [label, key, from, to] of [
    ['Méthode simple', 'builtin.simple', '1.9.0', '1.10.0'],
    ['Méthode par phases', 'builtin.phases', '1.7.0', '1.8.0'],
  ] as const) {
    it(`${label} ${from} → ${to} : plan vide, éléments, valeurs et historique gardés`, async () => {
      // D-386 : la version courante a avancé (simple 1.11.0, phases 1.9.0) ; le passage de ces versions reste vérifié ici.
      expect((await app.call('methods.get', { key, version: to })).definition.version).toBe(to);

      const p0 = await app.call('projects.create', { name: 'Ancien', code: 'ANC', methodKey: key, methodVersion: from });
      const p1 = await app.call('projects.update', { id: p0.id, rev: p0.rev, fields: { objectifs: 'Un objectif', contexte: 'Un contexte' } });
      await app.call('items.create', { projectId: p0.id, typeKey: 'action', title: 'Préparer la réunion' });
      await app.call('items.create', { projectId: p0.id, typeKey: 'hypothese', title: 'Les données sont reprenables' });
      await app.call('items.create', { projectId: p0.id, typeKey: 'partie_prenante', title: 'Services techniques', fields: { influence: 'forte', interet: 'fort' } });
      const itemsBefore = await app.call('items.list', { projectId: p0.id });
      const historyBefore = await app.call('history.list', { projectId: p0.id, limit: 1000 });

      const plan = await app.call('projects.migrationPlan', { id: p0.id, toVersion: to });
      expect(plan.blocking).toEqual([]);
      expect(plan.dataLoss).toEqual([]);
      expect(plan.stateMappings).toEqual([]);
      expect(plan.types.filter((t) => t.change !== 'kept')).toEqual([]);
      expect(plan.fields).toEqual([]);
      expect(plan.lostTraits).toEqual([]);

      const { project } = await app.call('projects.migrate', { id: p0.id, rev: (await app.call('projects.get', { id: p0.id })).project.rev, toVersion: to });
      expect(project.methodVersion).toBe(to);
      expect(project.fields).toMatchObject({ objectifs: 'Un objectif', contexte: 'Un contexte' });
      expect(p1.fields).toMatchObject({ objectifs: 'Un objectif' });
      const strip = (items: typeof itemsBefore) => items.map((i) => ({ id: i.id, ref: i.ref, title: i.title, state: i.state, fields: i.fields }));
      expect(strip(await app.call('items.list', { projectId: p0.id }))).toEqual(strip(itemsBefore));
      const historyAfter = await app.call('history.list', { projectId: p0.id, limit: 1000 });
      for (const e of historyBefore) expect(historyAfter).toContainEqual(e);
    });
  }
});
