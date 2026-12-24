/**
 * Tranche l3-6 (D-293 Q28) : en mode « Oui », les contrôles de liste du service (`archiveColumnCards`, `moveAllCards`, `sortColumn`,
 * `setIntakeColumn`) suivent la liste **affichée** (règle unique `effectivePlacement`, la même que l'écran) : la liste d'une colonne-statut
 * est acceptée, l'ancienne liste (rangement brut) est refusée ; sans réponse, c'est le mode « Oui » (audit US-029). En mode « Non », rien
 * ne change (liste brute). Les gestes
 * groupés ne font que ranger (D-66) : aucun statut n'est écrit. Essai écrit avant le code (rouge sur la base).
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { PosError } from '../../src/core/contracts/errors';
import { L36_KEY, methodeL36 } from '../fixtures/mandat-l3-6/methode';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => env?.cleanup());

const VIEW = 'tableau_taches';
const call = (a: BackendApp, m: string, p?: unknown): Promise<any> => (a.call as (m: string, p?: unknown) => Promise<any>).call(a, m, p);

async function rejected(p: Promise<unknown>, code: string): Promise<void> {
  try {
    await p;
  } catch (e) {
    expect(e).toBeInstanceOf(PosError);
    expect((e as PosError).code, (e as PosError).message).toBe(code);
    return;
  }
  throw new Error(`Refus ${code} attendu`);
}

/** Trois tâches sans rangement : T-1 passe « En cours » par la fiche ; T-2 et T-3 restent « À faire ». */
async function setup(follows: boolean | null) {
  env = testEnv();
  const app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
  await app.call('methods.importDefinition', { definition: methodeL36() });
  const projet = await app.call('projects.create', { name: 'Refonte du site', methodKey: L36_KEY });
  const tache = async (title: string) => app.call('items.create', { projectId: projet.id, typeKey: 'tache', title });
  const t1 = await tache('Maquette');
  const t2 = await tache('Recette');
  const t3 = await tache('Mise en ligne');
  await app.call('items.transition', { id: t1.id, rev: t1.rev, to: 'en_cours' });
  if (follows !== null) await call(app, 'board.setStatusChoice', { projectId: projet.id, followsStatus: follows });
  const board = await call(app, 'board.get', { projectId: projet.id, viewKey: VIEW });
  const col = (stateKey: string): string => board.statusColumns.find((c: { stateKey: string }) => c.stateKey === stateKey).columnId;
  return { app, projet, t1, t2, t3, aFaire: col('a_faire'), enCours: col('en_cours'), bloquee: col('bloquee'), terminee: col('terminee') };
}

const states = (app: BackendApp) => app.requireSession().db.all<{ ref: string; state: string }>('SELECT ref, state FROM items ORDER BY ref');

describe('mode « Oui » : listes affichées', () => {
  it('archiver toutes les cartes d’une colonne-statut : la liste affichée passe, l’ancienne liste est refusée', async () => {
    const { app, projet, t1, t2, t3, aFaire, enCours } = await setup(true);
    await rejected(call(app, 'board.archiveColumnCards', { projectId: projet.id, viewKey: VIEW, columnId: aFaire, itemIds: [t1.id, t2.id, t3.id] }), 'VALIDATION');
    await rejected(call(app, 'board.archiveColumnCards', { projectId: projet.id, viewKey: VIEW, columnId: enCours, itemIds: [t2.id] }), 'VALIDATION');
    await call(app, 'board.archiveColumnCards', { projectId: projet.id, viewKey: VIEW, columnId: enCours, itemIds: [t1.id] });
    expect((await call(app, 'board.getArchive', { projectId: projet.id, viewKey: VIEW })).cards.map((c: { itemId: string }) => c.itemId)).toEqual([t1.id]);
  });

  it('déplacer toutes les cartes : la liste affichée passe ; le statut ne change pas (D-66 pour les gestes groupés)', async () => {
    const { app, projet, t1, t2, t3, aFaire, bloquee } = await setup(true);
    await rejected(call(app, 'board.moveAllCards', { projectId: projet.id, viewKey: VIEW, fromId: aFaire, toId: bloquee, cards: [t1, t2, t3].map((t, i) => ({ itemId: t.id, rank: `Z${i}` })) }), 'VALIDATION');
    const before = states(app);
    await call(app, 'board.moveAllCards', { projectId: projet.id, viewKey: VIEW, fromId: aFaire, toId: bloquee, cards: [t2, t3].map((t, i) => ({ itemId: t.id, rank: `Z${i}` })) });
    expect(states(app)).toEqual(before);
  });

  it('trier une colonne-statut : la liste affichée passe, l’ancienne est refusée', async () => {
    const { app, projet, t1, t2, t3, aFaire, enCours } = await setup(true);
    await rejected(call(app, 'board.sortColumn', { projectId: projet.id, viewKey: VIEW, columnId: aFaire, criterion: 'title', cards: [t1, t2, t3].map((t, i) => ({ itemId: t.id, rank: `Y${i}` })) }), 'VALIDATION');
    await call(app, 'board.sortColumn', { projectId: projet.id, viewKey: VIEW, columnId: aFaire, criterion: 'title', cards: [t3, t2].map((t, i) => ({ itemId: t.id, rank: `Y${i}` })) });
    await call(app, 'board.sortColumn', { projectId: projet.id, viewKey: VIEW, columnId: enCours, criterion: 'title', cards: [{ itemId: t1.id, rank: 'Y5' }] });
  });

  it('colonne des cartes nouvelles : seules les cartes neuves dont la colonne de départ est archivée sont envoyées', async () => {
    const { app, projet, t1, t2, t3, aFaire, enCours, bloquee } = await setup(true);
    const at = { projectId: projet.id, viewKey: VIEW };
    // « À faire » part avec T-2 et T-3, qu'elle montre ; une carte neuve n'a plus de colonne de départ : elle va aux cartes nouvelles.
    await rejected(call(app, 'board.setIntakeColumn', { ...at, columnId: enCours, previousId: aFaire, cardIds: [t1.id, t2.id, t3.id] }), 'VALIDATION');
    await call(app, 'board.setIntakeColumn', { ...at, columnId: enCours, previousId: aFaire, cardIds: [] });
    await call(app, 'board.archiveColumn', { ...at, id: aFaire });
    const t4 = await app.call('items.create', { projectId: projet.id, typeKey: 'tache', title: 'Relance' });
    await rejected(call(app, 'board.setIntakeColumn', { ...at, columnId: bloquee, previousId: enCours, cardIds: [t2.id, t3.id, t4.id] }), 'VALIDATION');
    await call(app, 'board.setIntakeColumn', { ...at, columnId: bloquee, previousId: enCours, cardIds: [t4.id] });
    expect((await call(app, 'board.get', at)).placements.map((p: { itemId: string; columnId: string }) => [p.itemId, p.columnId]).sort()).toEqual([[t2.id, aFaire], [t3.id, aFaire], [t4.id, enCours]].sort());
  });
});

describe('mode « Non » : la liste brute, comme avant', () => {
  it('« Non » : la colonne d’accueil montre les trois cartes, la liste brute passe', async () => {
    const { app, projet, t1, t2, t3, aFaire, enCours } = await setup(false);
    await rejected(call(app, 'board.archiveColumnCards', { projectId: projet.id, viewKey: VIEW, columnId: enCours, itemIds: [t1.id] }), 'VALIDATION');
    await call(app, 'board.sortColumn', { projectId: projet.id, viewKey: VIEW, columnId: aFaire, criterion: 'title', cards: [t1, t2, t3].map((t, i) => ({ itemId: t.id, rank: `Y${i}` })) });
  });
});

describe('sans réponse : le mode « Oui » (audit US-029)', () => {
  it('projet neuf : la liste affichée de la colonne-statut passe, la liste brute est refusée', async () => {
    const { app, projet, t1, t2, t3, aFaire, enCours } = await setup(null);
    await rejected(call(app, 'board.sortColumn', { projectId: projet.id, viewKey: VIEW, columnId: aFaire, criterion: 'title', cards: [t1, t2, t3].map((t, i) => ({ itemId: t.id, rank: `Y${i}` })) }), 'VALIDATION');
    await call(app, 'board.sortColumn', { projectId: projet.id, viewKey: VIEW, columnId: aFaire, criterion: 'title', cards: [t3, t2].map((t, i) => ({ itemId: t.id, rank: `Y${i}` })) });
    await call(app, 'board.archiveColumnCards', { projectId: projet.id, viewKey: VIEW, columnId: enCours, itemIds: [t1.id] });
  });
});
