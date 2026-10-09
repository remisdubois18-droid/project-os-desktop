/**
 * Lecture des copies partielles par le noyau (lot L5-3, REP-20261009-0930 — C-7 option A) :
 * `projects.get`/`projects.list`/`items.get`/`items.list` rendent les documents `item`/`project` détenus dans
 * `sync_copy_documents` quand la ligne réelle est absente — le réel prime toujours (D4) ; `links.list` garde le
 * service de l'extrémité de remplacement (L5-1/L5-2) et `history.list` reste inchangé (les copies n'écrivent
 * aucun événement). Les copies sont en lecture seule : une écriture qui les vise est refusée `FORBIDDEN`,
 * sans port `stationCopies` le comportement antérieur (`NOT_FOUND`) revient, et une ligne corrompue refuse la
 * lecture (`INTERNAL`, fail-closed — même règle que `meetings.guestCopies`). Les lignes de copie sont posées
 * directement ici : leur remise au tirage relève de L2-f.
 */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { Db } from '../../src/backend/db/sqlite';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import type { Item } from '../../src/core/contracts/entities';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
let reel: { id: string; methodVersion: string };
let objet: { id: string };

const P_COPIE = 'p-copie';
const P_AUTRE = 'p-autre'; // projet jamais copié, dont un objet seul est détenu en copie
const P_VIDE = 'p-vide'; // projet copié dont la méthode n'est pas détenue (methodPart non résolvable)

const PROJET_COPIE = { projectId: P_COPIE, name: 'Projet copié', methodPart: { key: 'builtin.simple' } };
const PROJET_VIDE = { projectId: P_VIDE, name: 'Projet à méthode inconnue', methodPart: { key: 'm.inconnue', version: '9.9.9' } };
const OBJET_C1 = { id: 'itm-c1', projectId: P_COPIE, ref: 'C-1', typeKey: 'action', title: 'Objet copié un', fields: { note: 'valeur copiée' }, rev: 4, updatedAt: '2026-10-09T08:00:00Z' };
const OBJET_C2 = { id: 'itm-c2', projectId: P_COPIE, ref: 'C-2', typeKey: 'action', title: 'Objet copié deux', fields: {}, rev: 2, updatedAt: '2026-10-09T09:00:00Z' };
const OBJET_AUTRE = { id: 'itm-a1', projectId: P_AUTRE, ref: 'A-9', typeKey: 'action', title: 'Objet sans projet copié', fields: {}, rev: 1, updatedAt: '2026-10-09T07:00:00Z' };

function poseCopie(db: Db, kind: 'item' | 'project', id: string, document: unknown, seq = 1) {
  db.run('INSERT INTO sync_copy_documents (kind, id, seq, document, received_at) VALUES (?, ?, ?, ?, ?)', kind, id, seq, JSON.stringify(document), '2026-10-09T10:00:00Z');
}

/** Pose le jeu de copies de référence : deux projets, trois objets. */
function poseJeu(db: Db) {
  poseCopie(db, 'project', P_COPIE, PROJET_COPIE);
  poseCopie(db, 'project', P_VIDE, PROJET_VIDE);
  poseCopie(db, 'item', OBJET_C1.id, OBJET_C1);
  poseCopie(db, 'item', OBJET_C2.id, OBJET_C2);
  poseCopie(db, 'item', OBJET_AUTRE.id, OBJET_AUTRE);
}

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  reel = await app.call('projects.create', { name: 'Projet réel', methodKey: 'builtin.simple' });
  objet = await app.call('items.create', { projectId: reel.id, typeKey: 'action', title: 'Objet réel' });
  poseJeu(app.requireSession().db);
});
afterEach(() => env.cleanup());

describe('projects.get / projects.list sur les copies (L5-3)', () => {
  it('projects.get rend la copie détenue : identité portée par le document, méthode résolue au catalogue local', async () => {
    const d = await app.call('projects.get', { id: P_COPIE });
    expect(d.project).toMatchObject({
      id: P_COPIE,
      name: 'Projet copié',
      status: 'active',
      methodKey: 'builtin.simple',
      methodVersion: reel.methodVersion,
      fields: {},
      currentPhase: null,
      rev: 1,
    });
    expect(d.method.key).toBe('builtin.simple');
    expect(d.moduleData).toEqual({});
  });

  it('projects.get rend la copie même sans méthode résolvable : définition synthétique, projet non masqué', async () => {
    const d = await app.call('projects.get', { id: P_VIDE });
    expect(d.project).toMatchObject({ id: P_VIDE, name: 'Projet à méthode inconnue', methodKey: 'm.inconnue', methodVersion: '9.9.9' });
    expect(d.method).toMatchObject({ key: 'm.inconnue', version: '9.9.9' });
  });

  it('projects.get sert toujours le réel quand la ligne existe — même avec une copie du même identifiant', async () => {
    poseCopie(app.requireSession().db, 'project', reel.id, { projectId: reel.id, name: 'Doublon copié', methodPart: null });
    const d = await app.call('projects.get', { id: reel.id });
    expect(d.project.name).toBe('Projet réel');
  });

  it('projects.get refuse NOT_FOUND sans ligne ni copie', async () => {
    await expect(app.call('projects.get', { id: 'p-rien' })).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });

  it('projects.list ajoute les copies aux projets réels, avec le compte des objets détenus en copie', async () => {
    const list = await app.call('projects.list');
    expect(list.map((p) => p.id).sort()).toEqual([P_COPIE, P_VIDE, reel.id].sort());
    const copie = list.find((p) => p.id === P_COPIE)!;
    expect(copie).toMatchObject({ name: 'Projet copié', status: 'active', methodKey: 'builtin.simple' });
    expect(copie.counts).toEqual({ total: 2, todo: 0, active: 0, done: 0, cancelled: 0, none: 2 });
    expect(list.find((p) => p.id === P_VIDE)!.counts.total).toBe(0);
    // Le filtre de statut s'applique aux copies comme aux projets réels (une copie s'affiche « active »).
    const closes = await app.call('projects.list', { status: ['closed'] });
    expect(closes.map((p) => p.id)).toEqual([]);
  });

  it('projects.list ne duplique pas le réel : une copie du même identifiant reste masquée', async () => {
    poseCopie(app.requireSession().db, 'project', reel.id, { projectId: reel.id, name: 'Doublon copié', methodPart: null });
    const list = await app.call('projects.list');
    expect(list.filter((p) => p.id === reel.id)).toHaveLength(1);
    expect(list.find((p) => p.id === reel.id)!.name).toBe('Projet réel');
  });
});

describe('items.get / items.list sur les copies (L5-3)', () => {
  it('items.get rend la copie : champs du document seuls — ni état, phase, auteur ni date de création', async () => {
    const i = await app.call('items.get', { id: 'itm-c1' });
    expect(i).toEqual({
      id: 'itm-c1',
      projectId: P_COPIE,
      copy: true,
      typeKey: 'action',
      ref: 'C-1',
      title: 'Objet copié un',
      state: null,
      fields: { note: 'valeur copiée' },
      phase: null,
      origin: { kind: 'manual' },
      createdAt: '',
      createdBy: '',
      updatedAt: '2026-10-09T08:00:00Z',
      updatedBy: '',
      rev: 4,
      deletedAt: null,
      copy: true,
    });
  });

  it('items.get sert toujours le réel quand la ligne existe — même avec une copie du même identifiant', async () => {
    poseCopie(app.requireSession().db, 'item', objet.id, { ...OBJET_C1, id: objet.id, projectId: reel.id, title: 'Doublon copié' });
    const i = await app.call('items.get', { id: objet.id });
    expect(i.title).toBe('Objet réel');
    expect(i.rev).toBe(1);
  });

  it('items.get refuse NOT_FOUND sans ligne ni copie', async () => {
    await expect(app.call('items.get', { id: 'itm-rien' })).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });

  it('items.list rend les copies du projet, avec les mêmes filtres typeKeys/ids et le tri du service', async () => {
    const all = await app.call('items.list', { projectId: P_COPIE });
    expect(all.map((i) => i.id)).toEqual(['itm-c1', 'itm-c2']);
    const filtres = await app.call('items.list', { projectId: P_COPIE, ids: ['itm-c2'] });
    expect(filtres.map((i) => i.id)).toEqual(['itm-c2']);
    const vide = await app.call('items.list', { projectId: P_COPIE, typeKeys: ['reunion'] });
    expect(vide).toEqual([]);
  });

  it('items.list rend les objets copiés d’un projet jamais copié, [] pour un projet copié sans objet', async () => {
    const autre = await app.call('items.list', { projectId: P_AUTRE });
    expect(autre.map((i: Item) => i.id)).toEqual(['itm-a1']);
    const vides = await app.call('items.list', { projectId: P_VIDE });
    expect(vides).toEqual([]);
  });

  it('items.list garde NOT_FOUND pour un projet ni réel ni copié ; le réel ne mélange pas les copies', async () => {
    await expect(app.call('items.list', { projectId: 'p-rien' })).rejects.toMatchObject({ code: 'NOT_FOUND' });
    const reels = await app.call('items.list', { projectId: reel.id });
    expect(reels.map((i) => i.id)).toEqual([objet.id]);
  });

  it('items.availableTransitions rend [] sur une copie (pas de workflow calculable), NOT_FOUND sur un inconnu', async () => {
    expect(await app.call('items.availableTransitions', { id: 'itm-c1' })).toEqual([]);
    await expect(app.call('items.availableTransitions', { id: 'itm-rien' })).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });
});

describe('copies en lecture seule (L5-3)', () => {
  it('toute écriture visant une copie est refusée FORBIDDEN « lecture seule » — rien n’est créé ni tracé', async () => {
    const avant = app.requireSession().db.get<{ n: number }>('SELECT COUNT(*) AS n FROM events')!.n;
    for (const call of [
      () => app.call('items.update', { id: 'itm-c1', rev: 4, title: 'X' }),
      () => app.call('items.transition', { id: 'itm-c1', rev: 4, to: 'en_cours' }),
      () => app.call('items.delete', { id: 'itm-c1', rev: 4 }),
      () => app.call('items.restore', { id: 'itm-c1', rev: 4 }),
      () => app.call('items.create', { projectId: P_COPIE, typeKey: 'action', title: 'X' }),
      () => app.call('projects.update', { id: P_COPIE, rev: 1, name: 'X' }),
      () => app.call('projects.close', { id: P_COPIE, rev: 1, kind: 'approved', comment: 'ok' }),
      () => app.call('links.create', { projectId: P_COPIE, fromId: 'itm-c1', toId: 'itm-c2', kind: 'depends_on' }),
      () => app.call('links.create', { projectId: reel.id, fromId: objet.id, toId: 'itm-c1', kind: 'depends_on' }),
    ]) {
      await expect(call()).rejects.toMatchObject({ code: 'FORBIDDEN', message: expect.stringContaining('lecture seule') });
    }
    const db = app.requireSession().db;
    expect(db.get<{ n: number }>('SELECT COUNT(*) AS n FROM items WHERE id IN (?, ?)', 'itm-c1', 'itm-c2')!.n).toBe(0);
    expect(db.get<{ n: number }>('SELECT COUNT(*) AS n FROM links')!.n).toBe(0);
    expect(db.get<{ n: number }>('SELECT COUNT(*) AS n FROM events')!.n).toBe(avant);
  });

  it('une absence sans copie garde le NOT_FOUND antérieur', async () => {
    await expect(app.call('items.update', { id: 'itm-rien', rev: 1, title: 'X' })).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await expect(app.call('items.create', { projectId: 'p-rien', typeKey: 'action', title: 'X' })).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await expect(app.call('projects.update', { id: 'p-rien', rev: 1, name: 'X' })).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });
});

describe('liens et historique (L5-3, compatibilité L5-1/L5-2)', () => {
  it('links.list sert toujours l’extrémité D8 d’une cible absente — y compris quand elle n’est détenue qu’en copie', async () => {
    const db = app.requireSession().db;
    db.run(`INSERT INTO links (id, project_id, from_id, to_id, kind, created_at, created_by) VALUES ('l-c', ?, ?, 'itm-c1', 'depends_on', '2026-10-09T00:00:00Z', 'Point')`, reel.id, objet.id);
    db.run(
      `INSERT INTO link_ends (link_id, item_id, project_id, ref, title, state_label, category, deleted, computed_at)
       VALUES ('l-c', 'itm-c1', ?, 'C-1', 'Objet copié un', null, null, 0, '2026-10-09T12:00:00Z')`,
      P_COPIE,
    );
    const links = await app.call('links.list', { projectId: reel.id });
    expect(links).toHaveLength(1);
    expect(links[0]!.toEnd).toEqual({
      itemId: 'itm-c1',
      projectId: P_COPIE,
      ref: 'C-1',
      title: 'Objet copié un',
      stateLabel: null,
      category: null,
      deleted: false,
      computedAt: '2026-10-09T12:00:00Z',
    });
  });

  it('links.list rend [] sur un projet en copie (aucune ligne `links` ne peut s’y rattacher)', async () => {
    expect(await app.call('links.list', { projectId: P_COPIE })).toEqual([]);
  });

  it('history.list est inchangé : les copies n’écrivent aucun événement — [] pour leurs identifiants', async () => {
    const reelEvents = await app.call('history.list', { projectId: reel.id });
    expect(reelEvents.length).toBeGreaterThan(0);
    expect(await app.call('history.list', { projectId: P_COPIE })).toEqual([]);
    expect(await app.call('history.list', { entityId: 'itm-c1' })).toEqual([]);
    const tout = await app.call('history.list');
    expect(tout.some((e) => e.projectId === P_COPIE || e.entityId === 'itm-c1')).toBe(false);
  });
});

describe('robustesse des copies détenues (L5-3)', () => {
  it('une copie corrompue refuse la lecture en INTERNAL — jamais une absence silencieuse', async () => {
    const db = app.requireSession().db;
    db.run(`INSERT INTO sync_copy_documents (kind, id, seq, document, received_at) VALUES ('item', 'itm-bad', 1, '{cassé', 't')`);
    db.run(`INSERT INTO sync_copy_documents (kind, id, seq, document, received_at) VALUES ('project', 'p-bad', 1, ?, 't')`, JSON.stringify({ projectId: 'autre', name: 'clé incohérente', methodPart: null }));
    await expect(app.call('items.get', { id: 'itm-bad' })).rejects.toMatchObject({ code: 'INTERNAL' });
    await expect(app.call('projects.get', { id: 'p-bad' })).rejects.toMatchObject({ code: 'INTERNAL' });
    // Fail-closed aussi en liste : la corruption n'est jamais masquée (règle `meetings.guestCopies`).
    await expect(app.call('items.list', { projectId: P_COPIE })).rejects.toMatchObject({ code: 'INTERNAL' });
    await expect(app.call('projects.list')).rejects.toMatchObject({ code: 'INTERNAL' });
  });
});

describe('sans le port `stationCopies` (L5-3)', () => {
  it('comportement antérieur : NOT_FOUND partout, copies ignorées, écritures NOT_FOUND (pas de FORBIDDEN)', async () => {
    const sansPort = env.makeApp({ modules: BACKEND_MODULES.map((m) => (m.id === 'sync' ? { ...m, stationCopies: undefined } : m)) });
    await sansPort.call('workspace.create', { directory: join(env.workspacesDir, 'ws2'), name: 'WS2' });
    await sansPort.call('projects.create', { name: 'Projet réel 2', methodKey: 'builtin.simple' });
    poseJeu(sansPort.requireSession().db);
    const list = await sansPort.call('projects.list');
    expect(list.map((p) => p.id)).toHaveLength(1);
    await expect(sansPort.call('projects.get', { id: P_COPIE })).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await expect(sansPort.call('items.get', { id: 'itm-c1' })).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await expect(sansPort.call('items.list', { projectId: P_COPIE })).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await expect(sansPort.call('items.update', { id: 'itm-c1', rev: 4, title: 'X' })).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });
});
