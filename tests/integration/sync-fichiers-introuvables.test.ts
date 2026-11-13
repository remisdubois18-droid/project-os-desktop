/**
 * Lot L4.7b (arbitrage REP-20261009-1920-K-L4-7B) : le canal des fichiers gérés (C5, L4.7) ne fige
 * **jamais** la synchronisation — l'attente « ordre gardé » n'est légitime que tant que le contenu est
 * récupérable. Trois cas sur la chaîne réelle « poste → point → poste » (applications backend réelles,
 * `PointAuthority` + serveur HTTP en boucle locale) :
 * - T1 (D1) : pièce jointe ajoutée puis retirée avant la synchronisation — son contenu est déposé quand
 *   même (référence portée par l'opération en attente), le tirage du lecteur n'est pas arrêté ;
 * - T2 (D2) : contenu balayé au point (orphelin marqué, délai de grâce écoulé, retiré — lot L8 : durée
 *   réelle injectée par `{ now, graceMs }`) avant le tirage d'un
 *   lecteur en retard — `404 unknown_content` / `410` ne retient pas l'opération : rejeu tolérant, ligne
 *   écrite sans le fichier ;
 * - T3 (D3) : contenu absent du magasin local **et** du point — l'envoi n'attend pas (`filesPending`
 *   seul retient, `cycle.filesMissing` présenté au bilan).
 * Écrits et exécutés d'abord sur le code non corrigé (reproduction des figeages D1–D3 consignée).
 */
import { createHash } from 'node:crypto';
import { unlinkSync, writeFileSync } from 'node:fs';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { openPointWorkspace, PointAuthority } from '../../src/backend/sync-server/authority';
import { createSyncServer } from '../../src/backend/sync-server/server';
import { testEnv, type TestEnv } from '../helpers/backend';

const BOOT = 'jeton-d-amorcage-du-point-0123456789-abcdef';
const INTROUVABLES = /fichier(?:s|\(s\))? joint(?:s|\(s\))? introuvable(?:s|\(s\))? au point et sur ce poste : écriture(?:s|\(s\))? synchronisée(?:s|\(s\))? sans le fichier/;
const EN_ATTENTE_FICHIER = /en attente de leur fichier/;

let env: TestEnv;
let server: Server | null = null;
let authority: PointAuthority | null = null;
afterEach(async () => {
  if (server) {
    server.closeAllConnections?.();
    await new Promise<void>((r) => server!.close(() => r()));
  }
  server = null;
  authority?.close();
  authority = null;
  env?.cleanup();
});

function app(name: string): BackendApp {
  return env.makeApp({
    settingsDir: join(env.root, `reglages-${name}`),
    defaultWorkspacesDir: join(env.root, 'espaces'),
    defaultUserName: name,
  });
}

async function listen(a: PointAuthority): Promise<number> {
  server = createSyncServer({ token: BOOT, host: '127.0.0.1', authority: a });
  server.keepAliveTimeout = 120_000;
  await new Promise<void>((r) => server!.listen(0, '127.0.0.1', () => r()));
  return (server.address() as AddressInfo).port;
}

/**
 * Chaîne réelle : poste A (Camille administratrice, Bob lecteur d'Alpha), point ouvert sur l'archive de
 * l'espace de A, serveur HTTP ; A inscrite au point, poste B joint sous le jeton de Bob.
 */
async function chain(sweep?: { now?: () => number; graceMs?: number }) {
  env = testEnv();
  const root = env.root;
  const a = app('Camille');
  const wsA = join(root, 'espaces', 'A');
  await a.call('workspace.create', { directory: wsA, name: 'Équipe' });
  const alpha = await a.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
  const camille = (await a.call('access.enableTeam', { confirm: true, accountName: 'Camille' })).currentAccount!;
  const bob = await a.call('access.createAccount', { name: 'Bob' });
  const lecture = await a.call('access.createRole', { name: 'Lecture', permissions: [{ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'workspace' } }] });
  await a.call('access.assign', { accountId: bob.id, roleId: lecture.id, scope: { kind: 'project', projectId: alpha.id } });

  const archive = join(root, 'etat-initial.zip');
  await a.call('backup.create', { destination: archive });
  const p = app('Point');
  const pointDir = join(root, 'point');
  await openPointWorkspace(p, pointDir, archive);
  authority = new PointAuthority(p, pointDir, undefined, sweep);
  const url = `http://127.0.0.1:${await listen(authority)}`;

  await a.call('sync.configure', { url, profile: 'poste' });
  await a.call('sync.setToken', { token: (await a.call('sync.issueAccountToken', { accountId: camille.id, bootstrapToken: BOOT })).token });
  await a.call('sync.register');
  const tokBob = (await a.call('sync.issueAccountToken', { accountId: bob.id, bootstrapToken: BOOT })).token;

  const b = app('Bob');
  const wsB = join(root, 'espaces', 'B');
  await b.call('sync.join', { url, profile: 'poste', token: tokBob, directory: wsB });
  await b.call('access.selectAccount', { accountId: bob.id });

  const auth = (accountId: string, accountName: string) => ({ accountId, accountName, active: true });
  return { root, a, wsA, alpha, camille, bob, p, b, wsB, auth };
}

/** Pièce jointe posée sur A : fichier source écrit, `addAttachment` en forme `sourcePath` (contenu au magasin). */
async function attach(a: BackendApp, meetingId: string, root: string, name: string, bytes: string) {
  const src = join(root, name);
  writeFileSync(src, bytes);
  const sha = createHash('sha256').update(bytes).digest('hex');
  const att = await a.call('meetings.addAttachment', { meetingId, sourcePath: src });
  return { att: att as { id: string; absolutePath: string }, sha };
}

describe('L4.7b — canal des fichiers gérés sans blocage définitif (REP-20261009-1920)', () => {
  it('T1 (D1) : pièce ajoutée puis retirée avant la synchronisation — contenu déposé, lecteur jamais figé', async () => {
    const { root, a, alpha, camille, auth, b } = await chain();
    const { meeting } = await a.call('meetings.schedule', { projectId: alpha.id, title: 'Copil', date: '2026-10-12' });
    await a.call('sync.syncNow');
    // La réunion est synchronisée jusqu'à B avant la pièce jointe.
    expect((await b.call('sync.syncNow')) as { ok: boolean }).toMatchObject({ ok: true });
    expect(b.requireSession().db.get<{ x: number }>('SELECT 1 AS x FROM meeting_details WHERE meeting_id = ?', meeting.id)).toBeTruthy();

    // A : pièce ajoutée puis retirée **avant** la synchronisation ; un élément X suit dans le journal.
    const { att, sha } = await attach(a, meeting.id, root, 'annexe-t1.txt', 'PIECE-L47B-D1');
    await a.call('meetings.removeAttachment', { id: att.id });
    const x = await a.call('items.create', { projectId: alpha.id, typeKey: 'action', title: 'Objet X' });
    expect(await a.call('sync.syncNow')).toMatchObject({ ok: true });

    // Sans correctif : `deposit` ne parcourt que les lignes présentes — le contenu n'est jamais déposé ;
    // le tirage de B s'arrête sur `addAttachment` (`404 unknown_content`), X n'arrive jamais.
    const syncB1 = (await b.call('sync.syncNow')) as { ok: boolean; message: string };
    const syncB2 = (await b.call('sync.syncNow')) as { ok: boolean; message: string };
    console.info(`T1 bilan B : « ${syncB1.message} » puis « ${syncB2.message} »`);
    expect(syncB1).toMatchObject({ ok: true });
    expect(b.requireSession().db.get('SELECT 1 AS x FROM items WHERE id = ?', x.id)).toBeTruthy();
    expect(b.requireSession().db.get<{ n: number }>('SELECT COUNT(*) AS n FROM meeting_attachments')!.n).toBe(0);
    expect(syncB1.message).not.toMatch(EN_ATTENTE_FICHIER);
    expect(syncB2.message).not.toMatch(EN_ATTENTE_FICHIER);
    // Côté envoi : le contenu de l'opération en attente a été déposé au point sous (empreinte, projet).
    expect((await authority!.content(auth(camille.id, 'Camille'), 'HEAD', sha, alpha.id, null)).status).toBe(200);
  });

  it('T2 (D2) : contenu balayé au point avant le tirage d’un lecteur en retard — rejeu tolérant, bilan « introuvable(s) »', async () => {
    // Horloge pilotée : délai de grâce d'une heure — marqué à `now`, retiré à `now + 1 h` (lot L8).
    let now = Date.parse('2026-10-09T12:00:00Z');
    const { root, a, alpha, camille, auth, b } = await chain({ now: () => now, graceMs: 3_600_000 });
    const { meeting } = await a.call('meetings.schedule', { projectId: alpha.id, title: 'Copil', date: '2026-10-12' });
    await a.call('sync.syncNow');
    expect((await b.call('sync.syncNow')) as { ok: boolean }).toMatchObject({ ok: true });

    // A : pièce ajoutée puis synchronisée (ligne et contenu au point), puis retirée et synchronisée.
    const { att, sha } = await attach(a, meeting.id, root, 'annexe-t2.txt', 'PIECE-L47B-D2');
    expect(await a.call('sync.syncNow')).toMatchObject({ ok: true });
    await a.call('meetings.removeAttachment', { id: att.id });
    expect(await a.call('sync.syncNow')).toMatchObject({ ok: true });
    // Le couple n'est plus désigné au point : orphelin marqué à `now`, retiré au passage suivant
    // une heure plus tard (délai de grâce réel écoulé) — `GET` répond `404`.
    expect(authority!.sweepContents()).toBe(0); // marqué (première observation)
    now += 3_600_000;
    expect(authority!.sweepContents()).toBe(1); // retiré (expiration exacte du délai)
    expect((await authority!.content(auth(camille.id, 'Camille'), 'GET', sha, alpha.id, null)).status).toBe(404);

    const x = await a.call('items.create', { projectId: alpha.id, typeKey: 'action', title: 'Objet X' });
    expect(await a.call('sync.syncNow')).toMatchObject({ ok: true });

    // Sans correctif : B s'arrête sur `addAttachment` (`404`) et reste figé à chaque cycle.
    const syncB = (await b.call('sync.syncNow')) as { ok: boolean; message: string };
    console.info(`T2 bilan B : « ${syncB.message} »`);
    expect(syncB).toMatchObject({ ok: true });
    expect(b.requireSession().db.get('SELECT 1 AS x FROM items WHERE id = ?', x.id)).toBeTruthy();
    expect(b.requireSession().db.get<{ n: number }>('SELECT COUNT(*) AS n FROM meeting_attachments')!.n).toBe(0);
    expect(syncB.message).toMatch(INTROUVABLES);
  });

  it('T3 (D3) : contenu absent du magasin local et du point — l’envoi n’attend pas, bilan « introuvable(s) »', async () => {
    const { root, a, wsA, alpha, p, b } = await chain();
    const { meeting } = await a.call('meetings.schedule', { projectId: alpha.id, title: 'Copil', date: '2026-10-12' });
    await a.call('sync.syncNow');
    expect((await b.call('sync.syncNow')) as { ok: boolean }).toMatchObject({ ok: true });

    // A : pièce ajoutée **sans synchroniser**, puis contenu retiré du magasin et fichier posé supprimé.
    const { att, sha } = await attach(a, meeting.id, root, 'annexe-t3.txt', 'PIECE-L47B-D3');
    unlinkSync(join(wsA, 'files', '.contents', sha));
    unlinkSync(att.absolutePath);

    const x = await a.call('items.create', { projectId: alpha.id, typeKey: 'action', title: 'Objet X' });
    // Sans correctif : `filesPending` + `blocksSend` retiennent toute la file — rien n'est envoyé.
    const syncA = (await a.call('sync.syncNow')) as { ok: boolean; message: string; sent: number };
    console.info(`T3 bilan A : « ${syncA.message} »`);
    expect(syncA).toMatchObject({ ok: true });
    expect(syncA.message).toMatch(INTROUVABLES);
    // Les deux opérations sont parties : la ligne de pièce jointe est au point (sans fichier), X aussi.
    expect(syncA.sent).toBeGreaterThanOrEqual(2);
    expect(p.requireSession().db.get('SELECT 1 AS x FROM meeting_attachments WHERE id = ?', att.id)).toBeTruthy();
    expect(p.requireSession().db.get('SELECT 1 AS x FROM items WHERE id = ?', x.id)).toBeTruthy();

    // B : tirage — `404` ne retient pas l'opération ; ligne sans fichier puis X, non figé.
    const syncB = (await b.call('sync.syncNow')) as { ok: boolean; message: string };
    expect(syncB).toMatchObject({ ok: true });
    expect(b.requireSession().db.get('SELECT 1 AS x FROM items WHERE id = ?', x.id)).toBeTruthy();
    const rowB = b.requireSession().db.get<{ relative_path: string; sha256: string }>('SELECT relative_path, sha256 FROM meeting_attachments WHERE id = ?', att.id);
    expect(rowB).toMatchObject({ sha256: sha });
    expect(syncB.message).toMatch(INTROUVABLES);
  });
});
