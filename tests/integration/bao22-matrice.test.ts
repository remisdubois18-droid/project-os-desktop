/**
 * BAO-22 (D-259), étape 1b — matrice de décision par l'API réelle (SQLite temporaire) : création vide (aucun critère proposé
 * d'office), critères, options et notes gardés, bornes de BAO-17 refusées avec une phrase, révision contrôlée, persistance après
 * réouverture. **La matrice est une aide, jamais une décision** : rien n'est écrit dans le registre des décisions, aucune option
 * n'est « retenue », le score n'est pas stocké (calculé sur le poste par l'aide de BAO-17).
 */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
let wsDir: string;
let alpha: string;

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp({ settingsDir: join(env.root, 'settings'), defaultWorkspacesDir: join(env.root, 'ws'), defaultUserName: 'Responsable', secrets: new MemorySecretStore() });
  wsDir = join(env.root, 'ws', 'espace');
  await app.call('workspace.create', { directory: wsDir, name: 'WS' });
  alpha = (await app.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' })).id;
});
afterEach(() => env.cleanup());

const failure = async (p: Promise<unknown>): Promise<{ code: string; message: string }> => {
  try {
    await p;
  } catch (e) {
    return e as { code: string; message: string };
  }
  throw new Error('un refus était attendu');
};

const DATA = {
  criteria: [
    { id: 'c1', label: '  Coût  ', weight: 3, direction: 'higher_worse' },
    { id: 'c2', label: 'Qualité', weight: 2, direction: 'higher_better' },
  ],
  options: [
    { id: 'o1', label: 'Logiciel A', scores: { c1: 2, c2: 5 } },
    { id: 'o2', label: ' Logiciel B ', scores: { c1: 4 } },
  ],
};

describe('matrice de décision', () => {
  it('se crée vide, garde critères, options et notes (textes rognés, note absente gardée absente), se relit après réouverture', async () => {
    const m = await app.call('analysis.create', { projectId: alpha, kind: 'decision_matrix', title: 'Choix du logiciel' });
    expect(m).toMatchObject({ kind: 'decision_matrix', rev: 1 });
    expect(m.data).toEqual({ criteria: [], options: [] });
    const saved = await app.call('analysis.update', { projectId: alpha, id: m.id, rev: m.rev, title: m.title, data: DATA });
    expect(saved.rev).toBe(2);
    expect(saved.data).toEqual({
      criteria: [
        { id: 'c1', label: 'Coût', weight: 3, direction: 'higher_worse' },
        { id: 'c2', label: 'Qualité', weight: 2, direction: 'higher_better' },
      ],
      options: [
        { id: 'o1', label: 'Logiciel A', scores: { c1: 2, c2: 5 } },
        { id: 'o2', label: 'Logiciel B', scores: { c1: 4 } },
      ],
    });
    // Le score n'est pas stocké : rien d'autre que critères et options dans le contenu.
    expect(Object.keys(saved.data).sort()).toEqual(['criteria', 'options']);
    await app.call('workspace.close');
    await app.call('workspace.open', { directory: wsDir });
    expect((await app.call('analysis.get', { projectId: alpha, id: m.id })).data).toEqual(saved.data);
    // Une révision dépassée est refusée, sans rien écrire.
    expect((await failure(app.call('analysis.update', { projectId: alpha, id: m.id, rev: 1, title: 'X', data: DATA }))).code).toBe('CONFLICT');
  });

  it('bornes de BAO-17 refusées avec une phrase : note hors 1 à 5, poids hors 1 à 10 ; clé inconnue refusée', async () => {
    const m = await app.call('analysis.create', { projectId: alpha, kind: 'decision_matrix', title: 'M' });
    const refuse = async (data: unknown) => {
      const e = await failure(app.call('analysis.update', { projectId: alpha, id: m.id, rev: 1, title: 'M', data }));
      expect(e.code).toBe('VALIDATION');
      return e.message;
    };
    expect(await refuse({ ...DATA, options: [{ id: 'o1', label: 'A', scores: { c1: 6 } }] })).toBe('Matrice : une note est un entier de 1 à 5 ; laissez la case vide si l’option n’est pas notée.');
    expect(await refuse({ ...DATA, criteria: [{ id: 'c1', label: 'Coût', weight: 0, direction: 'higher_worse' }], options: [] })).toBe('Matrice : le poids d’un critère est un entier de 1 à 10.');
    expect((await refuse({ ...DATA, retenue: 'o1' })).length).toBeGreaterThan(0);
    expect((await app.call('analysis.get', { projectId: alpha, id: m.id })).rev).toBe(1);
  });

  it('une aide, jamais une décision : aucune décision ni proposition créée, aucun autre événement que ceux de l’analyse', async () => {
    const db = app.requireSession().db;
    const before = db.get<{ n: number }>('SELECT MAX(rowid) AS n FROM events')?.n ?? 0;
    const m = await app.call('analysis.create', { projectId: alpha, kind: 'decision_matrix', title: 'M' });
    await app.call('analysis.update', { projectId: alpha, id: m.id, rev: 1, title: 'M', data: DATA });
    const tables = db.all<{ name: string }>("SELECT name FROM sqlite_master WHERE type = 'table' AND name LIKE '%decision%'").map((t) => t.name);
    for (const t of tables) expect(db.get<{ n: number }>(`SELECT COUNT(*) AS n FROM ${t}`)?.n, t).toBe(0);
    // Après la création de la matrice : ses deux événements seulement, dans tout l'espace.
    const actions = db.all<{ action: string }>('SELECT action FROM events WHERE rowid > ? ORDER BY rowid', before).map((e) => e.action);
    expect(actions).toEqual(['analysis.created', 'analysis.updated']);
  });
});
