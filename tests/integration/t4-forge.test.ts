/**
 * T4a, leçon 2 de l'audit croisé (D-60 (14)) : opérations **forgées** de l'archive d'une carte, **au point** (l'API). Une opération
 * qui contient une seule carte d'un autre projet, une forme hostile, une carte supprimée, 501 cartes ou une carte d'un type
 * hors de la vue est refusée **en entier** : rien n'est écrit, aucune ligne au Journal. Au rejeu chez un second poste :
 * `t4-deux-postes`. Essai écrit dans la même passe que le code (écart à la règle « essais d'abord », dit au journal de la fiche).
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { PosError } from '../../src/core/contracts/errors';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { newId } from '../../src/core/domain/ids';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => env?.cleanup());
const VIEW = 'kanban';

async function refused(p: Promise<unknown>): Promise<PosError> {
  try {
    await p;
  } catch (e) {
    expect(e).toBeInstanceOf(PosError);
    expect(['VALIDATION', 'NOT_FOUND', 'IMMUTABLE', 'FORBIDDEN']).toContain((e as PosError).code);
    return e as PosError;
  }
  throw new Error('Refus attendu');
}

async function publishFree(app: BackendApp): Promise<void> {
  const draft = await app.call('methods.createDraft', { from: { key: 'builtin.blank', version: '1.0.0' }, key: 'essai.libre', name: 'libre' });
  const def = structuredClone(draft.definition) as MethodDefinition;
  delete (def.objectTypes[0] as { workflow?: string }).workflow;
  def.workflows = [];
  def.objectTypes.push({ ...structuredClone(def.objectTypes[0]!), key: 'note', label: 'Note', pluralLabel: 'Notes', refPrefix: 'N' });
  await app.call('methods.updateDraft', { key: 'essai.libre', version: draft.version, definition: def });
  await app.call('methods.publish', { key: 'essai.libre', version: draft.version });
}

async function setup() {
  env = testEnv();
  const app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
  await publishFree(app);
  const libre = await app.call('projects.create', { name: 'Libre', methodKey: 'essai.libre' });
  const autre = await app.call('projects.create', { name: 'Autre', methodKey: 'essai.libre' });
  const card = async (projectId: string, title: string, typeKey = 'action') => (await app.call('items.create', { projectId, typeKey, title }))!;
  return { app, libre, autre, card, ok: await card(libre.id, 'Carte valable'), other: await card(autre.id, 'Carte d’un autre projet') };
}
const rows = (app: BackendApp) => app.requireSession().db.all<{ item_id: string }>('SELECT item_id FROM board_archived_cards');
const archiveEvents = (app: BackendApp) => app.requireSession().db.all<{ id: string }>(`SELECT id FROM events WHERE action IN ('board.cardArchived','board.cardRestored')`);
const call = (app: BackendApp, method: 'board.archiveCards' | 'board.restoreCards', params: unknown) => (app.call as (m: string, p: unknown) => Promise<unknown>)(method, params);

describe('T4a : opérations forgées au point', () => {
  it('carte d’un autre projet, seule puis mêlée à une carte valable : refusée en entier, rien d’écrit', async () => {
    const { app, libre, ok, other } = await setup();
    await refused(app.call('board.archiveCards', { projectId: libre.id, viewKey: VIEW, itemIds: [other.id] }));
    await refused(app.call('board.archiveCards', { projectId: libre.id, viewKey: VIEW, itemIds: [ok.id, other.id] }));
    await refused(app.call('board.archiveCards', { projectId: libre.id, viewKey: VIEW, itemIds: [other.id, ok.id] }));
    await refused(app.call('board.restoreCards', { projectId: libre.id, viewKey: VIEW, cards: [{ itemId: ok.id, columnId: null }, { itemId: other.id, columnId: null }] }));
    expect(rows(app)).toEqual([]);
    expect(archiveEvents(app)).toEqual([]);
  });

  it('carte d’un autre projet déjà archivée chez lui : sa ligne n’est pas touchée par une restauration forgée', async () => {
    const { app, autre, libre, ok, other } = await setup();
    await app.call('board.archiveCards', { projectId: autre.id, viewKey: VIEW, itemIds: [other.id] });
    await app.call('board.archiveCards', { projectId: libre.id, viewKey: VIEW, itemIds: [ok.id] });
    await refused(app.call('board.restoreCards', { projectId: libre.id, viewKey: VIEW, cards: [{ itemId: ok.id, columnId: null }, { itemId: other.id, columnId: null }] }));
    expect(rows(app).map((r) => r.item_id).sort()).toEqual([ok.id, other.id].sort());
  });

  it('formes hostiles : identifiant vide, __proto__, chemin, 10 000 signes, caractère nul, tableau géant, objet au lieu d’un texte, clé supplémentaire, doublon', async () => {
    const { app, libre, ok } = await setup();
    const hostile = ['', '__proto__', '../x', '..\\x', 'x'.repeat(10_000), 'a\u0000b', 'carte-inconnue', ok.id.toUpperCase().slice(0, 30)];
    for (const bad of hostile) {
      await refused(call(app, 'board.archiveCards', { projectId: libre.id, viewKey: VIEW, itemIds: [ok.id, bad] }));
      await refused(call(app, 'board.restoreCards', { projectId: libre.id, viewKey: VIEW, cards: [{ itemId: bad, columnId: null }] }));
      await refused(call(app, 'board.restoreCards', { projectId: libre.id, viewKey: VIEW, cards: [{ itemId: ok.id, columnId: bad }] }));
    }
    await refused(call(app, 'board.archiveCards', { projectId: libre.id, viewKey: VIEW, itemIds: Array.from({ length: 100_000 }, () => ok.id) }));
    await refused(call(app, 'board.archiveCards', { projectId: libre.id, viewKey: VIEW, itemIds: [{ toString: () => ok.id }] }));
    await refused(call(app, 'board.archiveCards', { projectId: libre.id, viewKey: VIEW, itemIds: ok.id }));
    await refused(call(app, 'board.archiveCards', { projectId: libre.id, viewKey: VIEW, itemIds: [ok.id], extra: true }));
    await refused(call(app, 'board.archiveCards', { projectId: libre.id, viewKey: VIEW, itemIds: [ok.id, ok.id] }));
    await refused(call(app, 'board.archiveCards', { projectId: libre.id, viewKey: VIEW, itemIds: [] }));
    await refused(call(app, 'board.archiveCards', { projectId: '__proto__', viewKey: VIEW, itemIds: [ok.id] }));
    await refused(call(app, 'board.archiveCards', { projectId: libre.id, viewKey: '', itemIds: [ok.id] }));
    expect(rows(app)).toEqual([]);
    expect(archiveEvents(app)).toEqual([]);
  });

  it('501 cartes : refusé ; 500 identifiants dont un inconnu : refusé en entier', async () => {
    const { app, libre, ok } = await setup();
    await refused(app.call('board.archiveCards', { projectId: libre.id, viewKey: VIEW, itemIds: Array.from({ length: 501 }, () => newId()) }));
    await refused(app.call('board.archiveCards', { projectId: libre.id, viewKey: VIEW, itemIds: [ok.id, ...Array.from({ length: 499 }, () => newId())] }));
    expect(rows(app)).toEqual([]);
  });

  it('carte supprimée mêlée à une carte valable, carte d’un type hors de la vue : refus en entier', async () => {
    const { app, libre, ok, card } = await setup();
    const gone = await card(libre.id, 'À supprimer');
    const note = await card(libre.id, 'Une note', 'note');
    const g = await app.call('items.get', { id: gone.id });
    await app.call('items.delete', { id: gone.id, rev: g.rev });
    await refused(app.call('board.archiveCards', { projectId: libre.id, viewKey: VIEW, itemIds: [ok.id, gone.id] }));
    await refused(app.call('board.archiveCards', { projectId: libre.id, viewKey: VIEW, itemIds: [ok.id, note.id] }));
    expect(rows(app)).toEqual([]);
  });

  it('colonne d’arrivée d’un autre projet : refusée en entier à la restauration, la carte reste archivée', async () => {
    const { app, libre, autre, ok } = await setup();
    const [foreign] = (await app.call('board.createColumns', { projectId: autre.id, viewKey: VIEW, columns: [{ label: 'Ailleurs', rank: '00000001V' }] })).columns;
    await app.call('board.archiveCards', { projectId: libre.id, viewKey: VIEW, itemIds: [ok.id] });
    await refused(app.call('board.restoreCards', { projectId: libre.id, viewKey: VIEW, cards: [{ itemId: ok.id, columnId: foreign!.id }] }));
    expect(rows(app).map((r) => r.item_id)).toEqual([ok.id]);
    expect((await app.call('board.get', { projectId: libre.id, viewKey: VIEW })).placements).toEqual([]);
  });

  it('une copie reçue de la liste n’est jamais appliquée : le seul projet annoncé compte, un tableau inconnu est refusé', async () => {
    const { app, libre, ok } = await setup();
    await refused(app.call('board.archiveCards', { projectId: libre.id, viewKey: 'liste', itemIds: [ok.id] }));
    await refused(app.call('board.archiveCards', { projectId: libre.id, viewKey: 'inexistant', itemIds: [ok.id] }));
    expect(rows(app)).toEqual([]);
  });
});
