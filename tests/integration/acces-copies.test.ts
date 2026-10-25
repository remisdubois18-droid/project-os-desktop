/**
 * Permission dérivée « copie partielle » (lot L5-3b — arbitrage REP-20261009-1330 §2 ; M111-2,
 * Q-10 (ii)) : en mode équipe, `access.check` accordait `FORBIDDEN` à un compte restreint avant que
 * la ligne réelle ne manque — la copie reçue ne pouvait jamais être lue. Désormais une capacité de
 * **lecture** de la liste `COPY_READ_METHODS` dont la cible est **absente des tables réelles**
 * (`unresolved`) mais **détenue en copie** (`stationCopies`, port du module `sync`) est accordée :
 * `projects.get`/`projects.list` du projet copié, `items.get`/`items.list`/`items.availableTransitions`
 * des objets copiés, `links.list`/`history.list` bornées ensuite par `filterResult`.
 * Jamais accordée : écriture, méthode hors liste, cible **résolue** (le réel prime — une copie du même
 * identifiant qu'une ligne réelle n'ouvre rien : la décision ordinaire a tranché), identifiant ni réel
 * ni copié. Sans port `stationCopies` : comportement antérieur (refus).
 * Lignes de copie posées directement ici (leur remise au tirage relève de `copies-partielles.test.ts`).
 */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { Db } from '../../src/backend/db/sqlite';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import { PosError } from '../../src/core/contracts/errors';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
let alpha: { id: string; methodVersion: string };
let lou: { id: string };
let camille: { id: string };
let i1: { id: string };
let i2: { id: string };

const P_COPIE = 'p-copie';
const P_AUTRE = 'p-autre'; // projet jamais copié, dont un objet seul est détenu en copie

const PROJET_COPIE = { projectId: P_COPIE, name: 'Projet copié', methodPart: { key: 'builtin.simple' } };
const OBJET_C1 = { id: 'itm-c1', projectId: P_COPIE, ref: 'C-1', typeKey: 'action', title: 'Objet copié un', fields: { note: 'valeur copiée' }, rev: 4, updatedAt: '2026-10-09T08:00:00Z' };
const OBJET_C2 = { id: 'itm-c2', projectId: P_COPIE, ref: 'C-2', typeKey: 'action', title: 'Objet copié deux', fields: {}, rev: 2, updatedAt: '2026-10-09T09:00:00Z' };
const OBJET_AUTRE = { id: 'itm-a1', projectId: P_AUTRE, ref: 'A-9', typeKey: 'action', title: 'Objet sans projet copié', fields: {}, rev: 1, updatedAt: '2026-10-09T07:00:00Z' };

function poseCopie(db: Db, kind: 'item' | 'project', id: string, document: unknown, seq = 1) {
  db.run('INSERT INTO sync_copy_documents (kind, id, seq, document, received_at) VALUES (?, ?, ?, ?, ?)', kind, id, seq, JSON.stringify(document), '2026-10-09T10:00:00Z');
}

async function forbidden(p: Promise<unknown>): Promise<PosError> {
  try {
    await p;
  } catch (e) {
    expect(e).toBeInstanceOf(PosError);
    expect((e as PosError).code).toBe('FORBIDDEN');
    return e as PosError;
  }
  throw new Error('Refus FORBIDDEN attendu');
}

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
  alpha = await app.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
  camille = (await app.call('access.enableTeam', { confirm: true, accountName: 'Camille' })).currentAccount!;
  lou = await app.call('access.createAccount', { name: 'Lou' });
  i1 = await app.call('items.create', { projectId: alpha.id, typeKey: 'action', title: 'Objet de Lou', fields: { responsable: 'Lou' } });
  i2 = await app.call('items.create', { projectId: alpha.id, typeKey: 'action', title: 'Objet de Zoé', fields: { responsable: 'Zoé' } });
  // Lou : lecture sous règle « seulement mes éléments » — rien sur le projet, ses objets filtrés.
  const role = await app.call('access.createRole', {
    name: 'Mes objets',
    permissions: [{ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'workspace' }, rule: { op: 'eq', field: 'responsable', value: '@moi' } }],
  });
  await app.call('access.assign', { accountId: lou.id, roleId: role.id, scope: { kind: 'workspace' } });
  const db = app.requireSession().db;
  poseCopie(db, 'project', P_COPIE, PROJET_COPIE);
  poseCopie(db, 'item', OBJET_C1.id, OBJET_C1);
  poseCopie(db, 'item', OBJET_C2.id, OBJET_C2);
  poseCopie(db, 'item', OBJET_AUTRE.id, OBJET_AUTRE);
  await app.call('access.selectAccount', { accountId: lou.id });
});
afterEach(() => env?.cleanup());

describe('lectures dérivées des copies détenues (L5-3b)', () => {
  it('projet et objets copiés lisibles par le compte restreint ; liste bornée aux copies', async () => {
    const detail = await app.call('projects.get', { id: P_COPIE });
    expect(detail.project).toMatchObject({ id: P_COPIE, name: 'Projet copié', methodKey: 'builtin.simple', methodVersion: alpha.methodVersion });
    expect((await app.call('projects.list')).map((p: { id: string }) => p.id)).toEqual([P_COPIE]);
    const got = await app.call('items.get', { id: OBJET_C1.id });
    expect(got).toMatchObject({ id: OBJET_C1.id, projectId: P_COPIE, title: 'Objet copié un', fields: { note: 'valeur copiée' }, rev: 4 });
    expect((await app.call('items.list', { projectId: P_COPIE })).map((x: { id: string }) => x.id)).toEqual([OBJET_C1.id, OBJET_C2.id]);
    // Un objet copié seul (projet jamais copié) se lit aussi — la copie est l'autorisation.
    expect((await app.call('items.get', { id: OBJET_AUTRE.id })).title).toBe('Objet sans projet copié');
    expect((await app.call('items.list', { projectId: P_AUTRE })).map((x: { id: string }) => x.id)).toEqual([OBJET_AUTRE.id]);
    expect(await app.call('items.availableTransitions', { id: OBJET_C1.id })).toEqual([]);
    expect(await app.call('links.list', { projectId: P_COPIE })).toEqual([]);
    expect(await app.call('history.list', { projectId: P_COPIE })).toEqual([]);
  });

  it('le dérivé exige la copie détenue : identifiants inconnus ou sans copie refusés', async () => {
    await forbidden(app.call('projects.get', { id: P_AUTRE }));
    await forbidden(app.call('projects.get', { id: 'p-rien' }));
    await forbidden(app.call('items.get', { id: 'itm-rien' }));
    await forbidden(app.call('items.availableTransitions', { id: 'itm-rien' }));
    await forbidden(app.call('items.list', { projectId: 'p-rien' }));
    await forbidden(app.call('links.list', { projectId: 'p-rien' }));
  });

  it('le réel prime : une copie du même identifiant ne ré-ouvre ni ne détourne la ligne réelle', async () => {
    const db = app.requireSession().db;
    // Copie d'un objet réel que Lou lit déjà : le service rend le réel (jamais le document copié).
    poseCopie(db, 'item', i1.id, { ...OBJET_C1, id: i1.id, projectId: alpha.id, title: 'Doublon copié' });
    expect((await app.call('items.get', { id: i1.id })).title).toBe('Objet de Lou');
    // Copie d'un objet réel que Lou ne lit pas : la cible est résolue — le dérivé ne s'applique pas.
    poseCopie(db, 'item', i2.id, { ...OBJET_C1, id: i2.id, projectId: alpha.id, title: 'Doublon copié' });
    await forbidden(app.call('items.get', { id: i2.id }));
    // Copie du projet réel : `projects.get` reste refusé par la règle (cible résolue), copie inerte.
    poseCopie(db, 'project', alpha.id, { projectId: alpha.id, name: 'Doublon copié', methodPart: null });
    await forbidden(app.call('projects.get', { id: alpha.id }));
    await forbidden(app.call('items.list', { projectId: alpha.id }));
    // Ni le réel ni les autres dans la liste du compte.
    expect((await app.call('projects.list')).map((p: { id: string }) => p.id)).toEqual([P_COPIE]);
  });

  it('jamais une écriture ni une méthode hors liste — copie détenue ou non', async () => {
    await forbidden(app.call('items.update', { id: OBJET_C1.id, rev: 4, title: 'X' }));
    await forbidden(app.call('items.transition', { id: OBJET_C1.id, rev: 4, to: 'en_cours' }));
    await forbidden(app.call('items.delete', { id: OBJET_C1.id, rev: 4 }));
    await forbidden(app.call('items.create', { projectId: P_COPIE, typeKey: 'action', title: 'X' }));
    await forbidden(app.call('projects.update', { id: P_COPIE, rev: 1, name: 'X' }));
    await forbidden(app.call('links.create', { projectId: P_COPIE, fromId: OBJET_C1.id, toId: OBJET_C2.id, kind: 'depends_on' }));
    // Lecture aussi, mais hors de la liste positive des copies (surface de la réunion, jamais dérivée).
    await forbidden(app.call('meetings.get', { meetingId: OBJET_C1.id }));
  });

  it('history.list sans paramètre : accordé par la copie détenue, filtré aux événements lisibles', async () => {
    const events = await app.call('history.list');
    expect(events.length).toBeGreaterThan(0);
    // Seuls les événements de l'objet réel que la règle lui laisse lire (i1, « responsable : Lou ») ;
    // ni ceux d'i2 ni les événements d'espace (comptes, rôles) — jamais d'événement de copie.
    expect(events.every((e: { entityId: string }) => e.entityId === i1.id)).toBe(true);
  });

  it('sans port `stationCopies` : comportement antérieur — refus partout, copies ignorées', async () => {
    const sansPort = env.makeApp({ modules: BACKEND_MODULES.map((m) => (m.id === 'sync' ? { ...m, stationCopies: undefined } : m)) });
    await sansPort.call('workspace.create', { directory: join(env.workspacesDir, 'ws2'), name: 'Équipe2' });
    await sansPort.call('projects.create', { name: 'Réel 2', methodKey: 'builtin.simple' });
    const admin = (await sansPort.call('access.enableTeam', { confirm: true, accountName: 'Camille' })).currentAccount!;
    const lou2 = await sansPort.call('access.createAccount', { name: 'Lou' });
    const role = await sansPort.call('access.createRole', {
      name: 'Mes objets',
      permissions: [{ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'workspace' }, rule: { op: 'eq', field: 'responsable', value: '@moi' } }],
    });
    await sansPort.call('access.assign', { accountId: lou2.id, roleId: role.id, scope: { kind: 'workspace' } });
    const db = sansPort.requireSession().db;
    poseCopie(db, 'project', P_COPIE, PROJET_COPIE);
    poseCopie(db, 'item', OBJET_C1.id, OBJET_C1);
    await sansPort.call('access.selectAccount', { accountId: lou2.id });
    await forbidden(sansPort.call('projects.get', { id: P_COPIE }));
    await forbidden(sansPort.call('items.get', { id: OBJET_C1.id }));
    // P1a (RC-16) : `projects.list` est permise à tout compte actif, mais filtrée — sans port, ni la copie reçue ni le
    // projet réel (aucun objet lu par la règle « @moi ») n'y paraissent : liste vide, jamais une fuite.
    expect(await sansPort.call('projects.list')).toEqual([]);
    // Le port est aussi celui du repli du gestionnaire : sans lui, même l'administratrice obtient NOT_FOUND.
    await sansPort.call('access.selectAccount', { accountId: admin.id });
    await expect(sansPort.call('projects.get', { id: P_COPIE })).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });
});
