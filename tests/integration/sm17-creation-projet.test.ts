/**
 * SM-17 (6) — la création du projet est inchangée (ARB-R-05) : une méthode qui demande des documents ne crée aucun document, aucune ligne
 * d'obligation, aucune ligne de plus que la même méthode sans document. Les obligations sont calculées, jamais stockées.
 */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { phasesMethod } from '../../src/core/methods/builtin';
import { testEnv, type TestEnv } from '../helpers/backend';

type Souple = any; // eslint-disable-line @typescript-eslint/no-explicit-any
let env: TestEnv;
let app: BackendApp;
beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
});
afterEach(() => env.cleanup());

function methode(key: string, avecDocuments: boolean): MethodDefinition {
  const d: Souple = structuredClone(phasesMethod);
  d.key = key;
  d.version = '1.0.0';
  d.formatVersion = 2;
  d.phases = [{ key: 'cadrage', label: 'Cadrage', exit: { id: 'sortie_cadrage', label: 'Validation du cadrage', checks: [] } }];
  d.deliverableCategories = avecDocuments ? [{ id: 'cat_x', label: 'Pilotage' }] : [];
  d.deliverables = avecDocuments ? [{ id: 'doc_a', label: 'Document A', phase: 'cadrage', category: 'cat_x', typeKey: 'livrable', obligation: 'required' }] : [];
  return d as MethodDefinition;
}

/** Nombre de lignes de chaque table de l'espace (hors table des méthodes, qui porte la définition elle-même). */
function lignes(a: BackendApp): Record<string, number> {
  const db = a.requireSession().db;
  const tables = db.all<{ name: string }>("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' AND name NOT IN ('method_versions') ORDER BY name").map((t) => t.name);
  return Object.fromEntries(tables.map((t) => [t, Number(db.get<{ n: number }>(`SELECT COUNT(*) AS n FROM "${t}"`)!.n)]));
}

describe('SM-17 (6) — création du projet : aucun document créé, aucune obligation stockée', () => {
  it('même nombre de lignes dans chaque table qu’avec la même méthode sans document ; aucun élément', async () => {
    await app.call('methods.importDefinition', { definition: methode('user.sm17_sans', false) });
    await app.call('methods.importDefinition', { definition: methode('user.sm17_avec', true) });
    const avant = lignes(app);
    const sans = (await app.call('projects.create', { name: 'Sans', methodKey: 'user.sm17_sans' })).id;
    const apresSans = lignes(app);
    const avec = (await app.call('projects.create', { name: 'Avec', methodKey: 'user.sm17_avec' })).id;
    const apresAvec = lignes(app);
    const delta = (a: Record<string, number>, b: Record<string, number>) => Object.fromEntries(Object.keys(b).map((k) => [k, b[k]! - (a[k] ?? 0)]).filter(([, n]) => n !== 0));
    expect(delta(apresSans, apresAvec)).toEqual(delta(avant, apresSans));
    expect(await app.call('items.list', { projectId: avec })).toEqual([]);
    expect(await app.call('items.list', { projectId: sans })).toEqual([]);
  });

  it('même suite d’événements du Journal à la création', async () => {
    await app.call('methods.importDefinition', { definition: methode('user.sm17_sans', false) });
    await app.call('methods.importDefinition', { definition: methode('user.sm17_avec', true) });
    const actions = (id: string) => app.requireSession().db.all<{ action: string }>('SELECT action FROM events WHERE project_id = ? ORDER BY rowid', id).map((e) => e.action);
    const sans = (await app.call('projects.create', { name: 'Sans', methodKey: 'user.sm17_sans' })).id;
    const avec = (await app.call('projects.create', { name: 'Avec', methodKey: 'user.sm17_avec' })).id;
    expect(actions(avec)).toEqual(actions(sans));
  });
});
