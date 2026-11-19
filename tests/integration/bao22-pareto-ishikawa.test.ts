/**
 * BAO-22 (D-259), étape 2 — Pareto et Ishikawa par l'API réelle (SQLite temporaire) : création, contenu vide de chaque sorte (six
 * familles proposées d'office pour l'Ishikawa), mise à jour, refus expliqués du schéma strict, origine du comptage gardée,
 * persistance après réouverture.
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

describe('Pareto', () => {
  it('se crée vide, garde des catégories saisies puis comptées (origine datée), se relit après réouverture', async () => {
    const p = await app.call('analysis.create', { projectId: alpha, kind: 'pareto', title: 'Causes des retards' });
    expect(p.data).toEqual({ source: null, categories: [] });
    const manual = await app.call('analysis.update', { projectId: alpha, id: p.id, rev: p.rev, title: p.title, data: { source: null, categories: [{ label: '  Fournisseur ', count: 12 }, { label: 'Météo', count: 3 }] } });
    expect(manual.data).toEqual({ source: null, categories: [{ label: 'Fournisseur', count: 12 }, { label: 'Météo', count: 3 }] });
    const source = { typeKey: 'action', typeLabel: 'Actions', fieldKey: 'priorite', fieldLabel: 'Priorité', countedAt: '2026-11-19T10:00:00.000Z' };
    const counted = await app.call('analysis.update', { projectId: alpha, id: p.id, rev: manual.rev, title: p.title, data: { source, categories: [{ label: 'Haute', count: 2 }, { label: 'Sans valeur', count: 1 }] } });
    expect(counted.data).toEqual({ source, categories: [{ label: 'Haute', count: 2 }, { label: 'Sans valeur', count: 1 }] });
    await app.call('workspace.close');
    await app.call('workspace.open', { directory: wsDir });
    expect((await app.call('analysis.get', { projectId: alpha, id: p.id })).data).toEqual(counted.data);
  });

  it('refus expliqués du schéma strict : nombre négatif ou décimal, catégorie en double, origine incomplète, clé inconnue', async () => {
    const p = await app.call('analysis.create', { projectId: alpha, kind: 'pareto', title: 'P' });
    const msg = async (data: unknown) => {
      const e = await failure(app.call('analysis.update', { projectId: alpha, id: p.id, rev: p.rev, title: 'P', data }));
      expect(e.code).toBe('VALIDATION');
      return e.message;
    };
    expect(await msg({ source: null, categories: [{ label: 'A', count: -2 }] })).toBe('Pareto : un nombre est un entier de 0 à 1 000 000 000.');
    expect(await msg({ source: null, categories: [{ label: 'A', count: 0.5 }] })).toBe('Pareto : un nombre est un entier de 0 à 1 000 000 000.');
    expect(await msg({ source: null, categories: [{ label: 'A', count: 1 }, { label: 'a', count: 1 }] })).toBe('Pareto : la catégorie « a » est écrite deux fois ; regroupez-la en une seule ligne.');
    expect(await msg({ source: { typeKey: 'action' }, categories: [] })).toBe('Pareto : origine du comptage illisible.');
    expect(await msg({ categories: [] })).toBe('Pareto : origine du comptage illisible.');
    expect(await msg({ source: null, categories: [], autre: 1 })).toBe('Contenu de la Pareto illisible : une origine et des catégories attendues.');
    expect((await app.call('analysis.get', { projectId: alpha, id: p.id })).rev).toBe(1);
  });
});

describe('Ishikawa', () => {
  it('se crée avec six familles proposées d’office, modifiables ; effet et causes gardés', async () => {
    const i = await app.call('analysis.create', { projectId: alpha, kind: 'ishikawa', title: 'Pourquoi les retards ?' });
    expect(i.data).toEqual({
      effect: '',
      families: ['Main-d’œuvre', 'Méthodes', 'Matériel', 'Matières', 'Milieu', 'Mesure'].map((label) => ({ label, causes: [] })),
    });
    const data = { effect: ' Retards de livraison ', families: [{ label: 'Méthodes', causes: ['Procédure floue', ' Validation tardive '] }, { label: 'Fournisseurs', causes: [] }] };
    const edited = await app.call('analysis.update', { projectId: alpha, id: i.id, rev: i.rev, title: i.title, data });
    expect(edited.data).toEqual({ effect: 'Retards de livraison', families: [{ label: 'Méthodes', causes: ['Procédure floue', 'Validation tardive'] }, { label: 'Fournisseurs', causes: [] }] });
    const e = await failure(app.call('analysis.update', { projectId: alpha, id: i.id, rev: edited.rev, title: i.title, data: { effect: '', families: [{ label: 'Milieu', causes: [''] }] } }));
    expect(e.message).toBe('Ishikawa, cause : une ligne vide n’est pas gardée ; écrivez un texte ou retirez la ligne.');
  });

  it('une Ishikawa n’accepte pas le contenu d’une autre sorte', async () => {
    const i = await app.call('analysis.create', { projectId: alpha, kind: 'ishikawa', title: 'I' });
    const e = await failure(app.call('analysis.update', { projectId: alpha, id: i.id, rev: i.rev, title: 'I', data: { strengths: [], weaknesses: [], opportunities: [], threats: [] } }));
    expect(e.code).toBe('VALIDATION');
    expect(e.message).toMatch(/^Contenu de l’Ishikawa illisible|Ishikawa/);
  });
});
