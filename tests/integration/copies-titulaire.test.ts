/**
 * Copies partielles réservées au titulaire du jeton (fiche `uc08-visibilite`, tranche T1e, manque M1-e).
 *
 * Règle appliquée (R-48 Q-4 [D] : « Poste partagé par plusieurs comptes » → « seulement ce que lit le compte qui
 * synchronise » ; même règle que les copies de réunion, revue CTRL nº 9, M109-1, `meetings.guestCopies`) : le port
 * `stationCopies` (`sync/copies.ts`) ne rend les copies `item` et `project` détenues par le poste qu'au titulaire du
 * jeton (`sync_state.token_account`) ou quand aucun compte n'est choisi (auteur = profil du poste). Un autre compte de
 * l'espace choisi sur ce poste n'en voit aucune : ses lectures sont refusées comme celles d'un compte sans lecture.
 *
 * Effet voulu sur la garde d'écriture « copie reçue, en lecture seule » (`core/handlers.ts`) : un autre compte choisi
 * qui écrit sur l'identifiant d'une copie reçoit `NOT_FOUND` (l'identifiant n'existe pas pour lui sur ce poste), et non
 * plus `FORBIDDEN` « copie reçue » ; rien n'est écrit, avant comme après. Le titulaire et le poste sans compte choisi
 * gardent `FORBIDDEN` « copie reçue ».
 *
 * Lignes de copie posées directement ici (leur remise au tirage relève de `copies-partielles.test.ts`) ; titulaire
 * du jeton posé dans `sync_state` comme à l'inscription confirmée (`copies-v2.test.ts`).
 */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { Db } from '../../src/backend/db/sqlite';
import { stationCopiesPorts } from '../../src/backend/modules/sync/copies';
import { PosError } from '../../src/core/contracts/errors';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
let lou: { id: string };
let yan: { id: string };
let wanda: { id: string };
let camille: { id: string };
let ecrit: { id: string };

const P_COPIE = 'p-copie';
const PROJET_COPIE = { projectId: P_COPIE, name: 'Projet copié', methodPart: { key: 'builtin.simple' } };
const OBJET_C1 = { id: 'itm-c1', projectId: P_COPIE, ref: 'C-1', typeKey: 'action', title: 'Objet copié un', fields: { note: 'valeur copiée' }, rev: 4, updatedAt: '2026-10-09T08:00:00Z' };
const OBJET_C2 = { id: 'itm-c2', projectId: P_COPIE, ref: 'C-2', typeKey: 'action', title: 'Objet copié deux', fields: {}, rev: 2, updatedAt: '2026-10-09T09:00:00Z' };

function poseCopie(db: Db, kind: 'item' | 'project', id: string, document: unknown, seq = 1) {
  db.run('INSERT INTO sync_copy_documents (kind, id, seq, document, received_at) VALUES (?, ?, ?, ?, ?)', kind, id, seq, JSON.stringify(document), '2026-10-09T10:00:00Z');
}

function poseTitulaire(db: Db, account: { id: string; name: string } | null) {
  if (!account) {
    db.run(`DELETE FROM sync_state WHERE key = 'token_account'`);
    return;
  }
  db.run(`INSERT INTO sync_state (key, value) VALUES ('token_account', ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value`, JSON.stringify(account));
}

async function refus(p: Promise<unknown>, code: 'FORBIDDEN' | 'NOT_FOUND'): Promise<PosError> {
  try {
    await p;
  } catch (e) {
    expect(e).toBeInstanceOf(PosError);
    expect((e as PosError).code).toBe(code);
    return e as PosError;
  }
  throw new Error(`Refus ${code} attendu`);
}

/** Refus de la garde « copie reçue, en lecture seule » du noyau (`core/handlers.ts`), reconnu à son détail. */
async function copieRecue(p: Promise<unknown>, id: string): Promise<void> {
  const e = await refus(p, 'FORBIDDEN');
  expect(e.details).toMatchObject({ copy: id });
  expect(e.message).toMatch(/copie reçue, en lecture seule/);
}

/** Tables réelles et table des copies, relevées pour vérifier qu'aucune écriture n'a eu lieu. */
function releve(db: Db) {
  return {
    items: db.all<{ id: string; title: string; rev: number }>('SELECT id, title, rev FROM items ORDER BY id'),
    projects: db.all<{ id: string; name: string; rev: number }>('SELECT id, name, rev FROM projects ORDER BY id'),
    copies: db.all<{ kind: string; id: string; seq: number; document: string }>('SELECT kind, id, seq, document FROM sync_copy_documents ORDER BY kind, id'),
  };
}

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
  const alpha = await app.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
  camille = (await app.call('access.enableTeam', { confirm: true, accountName: 'Camille' })).currentAccount!;
  lou = await app.call('access.createAccount', { name: 'Lou' });
  yan = await app.call('access.createAccount', { name: 'Yan' });
  wanda = await app.call('access.createAccount', { name: 'Wanda' });
  await app.call('items.create', { projectId: alpha.id, typeKey: 'action', title: 'Objet de Lou', fields: { responsable: 'Lou' } });
  // Lou (titulaire du jeton) : lecture sous règle « seulement mes éléments » — lecteur partiel, comme sur un poste à copie.
  const mesObjets = await app.call('access.createRole', {
    name: 'Mes objets',
    permissions: [{ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'workspace' }, rule: { op: 'eq', field: 'responsable', value: '@moi' } }],
  });
  await app.call('access.assign', { accountId: lou.id, roleId: mesObjets.id, scope: { kind: 'workspace' } });
  // Wanda : rôle qui écrit (éléments et projets) sur tout l'espace ; Yan : aucun rôle.
  ecrit = await app.call('access.createRole', { name: 'Écrit', permissions: [{ grant: { kind: 'nature', nature: 'write' }, scope: { kind: 'workspace' } }] });
  await app.call('access.assign', { accountId: wanda.id, roleId: ecrit.id, scope: { kind: 'workspace' } });
  const db = app.requireSession().db;
  poseCopie(db, 'project', P_COPIE, PROJET_COPIE);
  poseCopie(db, 'item', OBJET_C1.id, OBJET_C1);
  poseCopie(db, 'item', OBJET_C2.id, OBJET_C2);
  poseTitulaire(db, { id: lou.id, name: 'Lou' });
});
afterEach(() => env?.cleanup());

describe('copies partielles réservées au titulaire du jeton (T1e, M1-e)', () => {
  it('Lou, titulaire du jeton : lectures des copies inchangées (garde)', async () => {
    await app.call('access.selectAccount', { accountId: lou.id });
    expect((await app.call('projects.list')).map((p: { id: string }) => p.id)).toEqual([P_COPIE]);
    expect((await app.call('projects.get', { id: P_COPIE })).project).toMatchObject({ id: P_COPIE, name: 'Projet copié' });
    expect(await app.call('items.get', { id: OBJET_C1.id })).toMatchObject({ id: OBJET_C1.id, title: 'Objet copié un', fields: { note: 'valeur copiée' } });
    expect((await app.call('items.list', { projectId: P_COPIE })).map((x: { id: string }) => x.id)).toEqual([OBJET_C1.id, OBJET_C2.id]);
    expect(await app.call('history.list', { projectId: P_COPIE })).toEqual([]);
    await app.call('history.list');
    const apercu = await app.call('access.myPermissions', { projectId: P_COPIE });
    expect(apercu.capabilities.find((c) => c.method === 'projects.list')?.decision).toBe('granted');
  });

  it('Yan, autre compte choisi sans rôle : copies du titulaire refusées, comme un compte sans lecture', async () => {
    await app.call('access.selectAccount', { accountId: yan.id });
    // `projects.list` est accordée à tout compte actif (RC-16) : le refus se déplace sur ce qui reste interdit,
    // la liste ne montre pas la copie du titulaire (sonde : Lou, lui, la voit — voir la garde ci-dessus).
    expect(await app.call('projects.list')).toEqual([]);
    await refus(app.call('projects.get', { id: P_COPIE }), 'FORBIDDEN');
    await refus(app.call('items.get', { id: OBJET_C1.id }), 'FORBIDDEN');
    await refus(app.call('items.list', { projectId: P_COPIE }), 'FORBIDDEN');
    await refus(app.call('items.availableTransitions', { id: OBJET_C1.id }), 'FORBIDDEN');
    await refus(app.call('links.list', { projectId: P_COPIE }), 'FORBIDDEN');
    await refus(app.call('history.list', { projectId: P_COPIE }), 'FORBIDDEN');
    await refus(app.call('history.list'), 'FORBIDDEN');
    // Mêmes réponses qu'un identifiant que le poste ne détient pas du tout.
    await refus(app.call('items.get', { id: 'itm-rien' }), 'FORBIDDEN');
    await refus(app.call('projects.get', { id: 'p-rien' }), 'FORBIDDEN');
  });

  it('aperçu de Yan : `projects.list` accordée (RC-16) mais sans la copie ; `projects.get` refusé ; le projet copié est inconnu pour lui', async () => {
    await app.call('access.selectAccount', { accountId: yan.id });
    const apercu = await app.call('access.myPermissions');
    expect(apercu.capabilities.find((c) => c.method === 'projects.list')?.decision).toBe('granted');
    expect(apercu.capabilities.find((c) => c.method === 'projects.get')?.decision).toBe('denied');
    expect(apercu.capabilities.find((c) => c.method === 'items.get')?.decision).toBe('denied');
    // Aperçu ciblé sur le projet copié : même réponse qu'un projet que le poste ne détient pas. COORD-FUITES-D268, fuite 2 :
    // en vue du compte lui-même, cette réponse est l'aperçu d'un projet « (projet non visible) », et non plus `NOT_FOUND`.
    const copie = await app.call('access.myPermissions', { projectId: P_COPIE });
    const rien = await app.call('access.myPermissions', { projectId: 'p-rien' });
    expect(copie.target).toEqual({ kind: 'project', projectId: P_COPIE, projectName: '(projet non visible)' });
    expect(rien.target).toEqual({ kind: 'project', projectId: 'p-rien', projectName: '(projet non visible)' });
    expect({ ...copie, target: null }).toEqual({ ...rien, target: null });
  });

  it('garde d’écriture : Wanda (autre compte choisi, rôle qui écrit) reçoit le refus « LIRE » sur un élément et NOT_FOUND sur un projet, comme pour un identifiant inconnu ; rien n’est écrit', async () => {
    const db = app.requireSession().db;
    const avant = releve(db);
    await app.call('access.selectAccount', { accountId: wanda.id });
    // COORD-FUITES-D268, fuite 4 (B3) : Wanda écrit sur tout l'espace sans le lire ; sur un élément absent des tables réelles, elle
    // reçoit le refus « LIRE » (et non plus « introuvable » du gestionnaire). Les projets gardent `NOT_FOUND` (règle de cible « projet »).
    const copie = await refus(app.call('items.update', { id: OBJET_C1.id, rev: 4, title: 'Écrit par Wanda' }), 'FORBIDDEN');
    expect(copie.details).toMatchObject({ readRequired: true, projectId: null });
    await refus(app.call('projects.update', { id: P_COPIE, rev: 1, name: 'Écrit par Wanda' }), 'NOT_FOUND');
    // Même réponse qu'un identifiant inconnu : rien ne révèle la copie du titulaire.
    const rien = await refus(app.call('items.update', { id: 'itm-rien', rev: 1, title: 'X' }), 'FORBIDDEN');
    expect({ message: rien.message, details: rien.details }).toEqual({ message: copie.message, details: copie.details });
    await refus(app.call('projects.update', { id: 'p-rien', rev: 1, name: 'X' }), 'NOT_FOUND');
    expect(releve(db)).toEqual(avant);
  });

  it('garde d’écriture : Lou (titulaire, avec un rôle qui écrit) garde FORBIDDEN « copie reçue » ; rien n’est écrit', async () => {
    await app.call('access.assign', { accountId: lou.id, roleId: ecrit.id, scope: { kind: 'workspace' } });
    const db = app.requireSession().db;
    const avant = releve(db);
    await app.call('access.selectAccount', { accountId: lou.id });
    await copieRecue(app.call('items.update', { id: OBJET_C1.id, rev: 4, title: 'Écrit par Lou' }), OBJET_C1.id);
    await copieRecue(app.call('projects.update', { id: P_COPIE, rev: 1, name: 'Écrit par Lou' }), P_COPIE);
    expect(releve(db)).toEqual(avant);
  });

  it('aucun compte choisi (profil du poste) : copies du titulaire rendues, écritures toujours refusées (garde)', async () => {
    // Ici, le profil qui a créé l'espace est le compte de Camille : pour un poste sans compte choisi dont le profil
    // n'est aucun compte de l'espace (cas d'un poste rejoint par `sync.join`), l'espace est rouvert sous un autre profil.
    const directory = join(env.workspacesDir, 'ws');
    await app.call('workspace.close');
    const poste = env.makeApp({ settingsDir: join(env.root, 'reglages-poste'), defaultUserName: 'Poste de Lou' });
    await poste.call('workspace.open', { directory });
    expect((await poste.call('access.status')).currentAccount).toBeNull();
    const session = poste.requireSession();
    expect(session.db.get<{ x: number }>('SELECT 1 AS x FROM access_accounts WHERE id = ?', session.actor.id)).toBeUndefined();
    expect(stationCopiesPorts.projectCopies(session).map((d) => d.projectId)).toEqual([P_COPIE]);
    expect(stationCopiesPorts.projectCopy(session, P_COPIE)?.name).toBe('Projet copié');
    expect(stationCopiesPorts.itemCopy(session, OBJET_C1.id)?.title).toBe('Objet copié un');
    expect(stationCopiesPorts.itemCopies(session, P_COPIE).map((d) => d.id)).toEqual([OBJET_C1.id, OBJET_C2.id]);
    // Écriture : en mode équipe sans compte choisi, le contrôle d'accès refuse d'abord (`FORBIDDEN`, avant la garde
    // « copie reçue » du noyau, qui lit le même port et trouverait donc la copie, ci-dessus) ; rien n'est écrit.
    const avant = releve(session.db);
    const e1 = await refus(poste.call('items.update', { id: OBJET_C1.id, rev: 4, title: 'Écrit par le poste' }), 'FORBIDDEN');
    const e2 = await refus(poste.call('projects.update', { id: P_COPIE, rev: 1, name: 'Écrit par le poste' }), 'FORBIDDEN');
    expect([e1.details, e2.details]).toMatchObject([{ capability: 'items.update' }, { capability: 'projects.update' }]);
    expect(releve(session.db)).toEqual(avant);
  });

  it('le port : rien pour un autre compte choisi, tout pour le titulaire, tout sans titulaire confirmé', async () => {
    const session = app.requireSession();
    const port = () => ({
      projets: stationCopiesPorts.projectCopies(session).map((d) => d.projectId),
      projet: stationCopiesPorts.projectCopy(session, P_COPIE)?.projectId ?? null,
      objet: stationCopiesPorts.itemCopy(session, OBJET_C1.id)?.id ?? null,
      objets: stationCopiesPorts.itemCopies(session, P_COPIE).map((d) => d.id),
    });
    const tout = { projets: [P_COPIE], projet: P_COPIE, objet: OBJET_C1.id, objets: [OBJET_C1.id, OBJET_C2.id] };
    const rien = { projets: [], projet: null, objet: null, objets: [] };
    for (const [compte, attendu] of [
      [yan, rien],
      [wanda, rien],
      [camille, rien],
      [lou, tout],
    ] as const) {
      await app.call('access.selectAccount', { accountId: compte.id });
      expect(port()).toEqual(attendu);
    }
    // Titulaire non encore confirmé (`token_account` absent) : pas de tri ici, comme `meetings.guestCopies`.
    poseTitulaire(session.db, null);
    await app.call('access.selectAccount', { accountId: yan.id });
    expect(port()).toEqual(tout);
  });

  it('Camille, administratrice choisie sur le poste de Lou : les copies de Lou ne lui sont pas servies', async () => {
    await app.call('access.selectAccount', { accountId: camille.id });
    // Elle lit tout l'espace réel ; le projet copié n'y est pas.
    expect((await app.call('projects.list')).map((p: { id: string }) => p.id)).not.toContain(P_COPIE);
    await refus(app.call('projects.get', { id: P_COPIE }), 'NOT_FOUND');
    await refus(app.call('items.get', { id: OBJET_C1.id }), 'NOT_FOUND');
    await refus(app.call('items.update', { id: OBJET_C1.id, rev: 4, title: 'X' }), 'NOT_FOUND');
  });
});
