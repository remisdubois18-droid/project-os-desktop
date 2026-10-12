/**
 * Lot transport-flux (REP-20261009-2100-K-TRANSPORT-FLUX) : contenus des fichiers gérés transférés en
 * flux, jamais entiers en mémoire — sur la chaîne réelle « poste → point → poste » (applications backend
 * réelles, `PointAuthority` + serveur HTTP en boucle locale) et au niveau du serveur :
 * - PUT écrit en flux dans un temporaire du dossier des contenus du point (borne `CONTENT_MAX_BYTES`,
 *   `413` et requête détruite au-delà ; coupure ou erreur : temporaire retiré, rien rangé) ;
 * - GET servi par flux de fichier avec `content-length` ;
 * - réception écrite en flux dans un temporaire, empreinte et taille vérifiées au fil de l'eau, rien de
 *   rangé sinon, aucun descripteur laissé ;
 * - dossier `contenus-du-point/` hors de l'espace du point : absent de l'état initial et des sauvegardes.
 * La mesure mémoire des trois tailles (≈ 1 Kio, ≈ 10 Mio, ≈ 99 Mio) est dans `sync-flux-memoire.test.ts`.
 */
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs';
import { request as httpRequest, type IncomingMessage, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { plainLocalhostFetch } from '../../src/backend/modules/sync/service';
import { openPointWorkspace, PointAuthority } from '../../src/backend/sync-server/authority';
import { createSyncServer } from '../../src/backend/sync-server/server';
import { StreamZipReader } from '../../src/backend/modules/backup/stream-zip';
import { ZipReader } from '../../src/backend/util/zip';
import { CONTENT_MAX_BYTES } from '../../src/core/sync';
import { boundedFetch, TransportError } from '../../src/core/providers/transport';
import { testEnv, type TestEnv } from '../helpers/backend';

const BOOT = 'jeton-d-amorcage-du-point-0123456789-abcdef';
const EN_ATTENTE_DEPOT = /en attente du dépôt du contenu partagé/;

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

/** Chaîne réelle : poste A (Camille administratrice, Bob lecteur d'Alpha), point, serveur HTTP, poste B joint. */
async function chain() {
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
  const { meeting } = await a.call('meetings.schedule', { projectId: alpha.id, title: 'Copil', date: '2026-10-12' });

  const archive = join(root, 'etat-initial.zip');
  await a.call('backup.create', { destination: archive });
  const p = app('Point');
  const pointDir = join(root, 'point');
  await openPointWorkspace(p, pointDir, archive);
  authority = new PointAuthority(p, pointDir);
  const port = await listen(authority);
  const url = `http://127.0.0.1:${port}`;

  await a.call('sync.configure', { url, profile: 'poste' });
  const camilleToken = (await a.call('sync.issueAccountToken', { accountId: camille.id, bootstrapToken: BOOT })).token;
  await a.call('sync.setToken', { token: camilleToken });
  await a.call('sync.register');
  const tokBob = (await a.call('sync.issueAccountToken', { accountId: bob.id, bootstrapToken: BOOT })).token;

  const b = app('Bob');
  const wsB = join(root, 'espaces', 'B');
  await b.call('sync.join', { url, profile: 'poste', token: tokBob, directory: wsB });
  await b.call('access.selectAccount', { accountId: bob.id });
  // Réunion synchronisée jusqu'à B avant les pièces jointes.
  expect(await a.call('sync.syncNow')).toMatchObject({ ok: true });
  expect(await b.call('sync.syncNow')).toMatchObject({ ok: true });

  const authCamille = { accountId: camille.id, accountName: 'Camille', active: true };
  return { root, a, wsA, alpha, meeting, camille, camilleToken, bob, p, b, wsB, pointDir, url, authCamille };
}

/** Pièce jointe posée sur A : fichier source écrit, `addAttachment` en forme `sourcePath`. */
async function attach(a: BackendApp, meetingId: string, root: string, name: string, bytes: Uint8Array | string) {
  const src = join(root, name);
  writeFileSync(src, bytes);
  const data = typeof bytes === 'string' ? new TextEncoder().encode(bytes) : bytes;
  const sha = createHash('sha256').update(data).digest('hex');
  await a.call('meetings.addAttachment', { meetingId, sourcePath: src });
  return sha;
}

/** Dossier des octets du magasin v2 du point. */
const storeDir = (pointDir: string) => join(pointDir, 'contenus-du-point');

/** Aucun temporaire ni fichier de cette empreinte dans le dossier des contenus du point. */
function storeDirClean(pointDir: string, sha256: string): string[] {
  if (!existsSync(storeDir(pointDir))) return [];
  return readdirSync(storeDir(pointDir)).filter((n) => n === sha256 || n.startsWith('.tmp-'));
}

/** Lignes du magasin du point pour une empreinte (base lue en lecture seule). */
function storeRows(pointDir: string, sha256: string): number {
  const db = new DatabaseSync(join(pointDir, 'contenus-du-point.sqlite'), { readOnly: true });
  try {
    return Number((db.prepare('SELECT COUNT(*) AS n FROM contents WHERE sha256 = ?').get(sha256) as { n: number }).n);
  } finally {
    db.close();
  }
}

/** Requête HTTP brute au point (corps écrit à la main — coupure simulée possible). */
function rawPut(port: number, token: string, sha256: string, projectId: string) {
  return httpRequest({
    host: '127.0.0.1',
    port,
    path: `/v1/contents/${sha256}?projectId=${projectId}`,
    method: 'PUT',
    headers: { authorization: `Bearer ${token}`, 'content-type': 'application/octet-stream' },
  });
}

describe('transport en flux des fichiers gérés (REP-20261009-2100-TRANSPORT-FLUX)', () => {
  it('envois successifs sur la chaîne réelle : octets identiques, GET servi par flux avec content-length, rien laissé', async () => {
    const { root, a, alpha, meeting, camilleToken, b, wsB, p, pointDir, url, authCamille } = await chain();
    const sha1 = await attach(a, meeting.id, root, 'annexe-1.txt', 'PIECE-FLUX-1');
    expect(await a.call('sync.syncNow')).toMatchObject({ ok: true });
    const sha2 = await attach(a, meeting.id, root, 'annexe-2.txt', 'PIECE-FLUX-2'.repeat(4000)); // ~48 Kio
    expect(await a.call('sync.syncNow')).toMatchObject({ ok: true });
    expect(await b.call('sync.syncNow')).toMatchObject({ ok: true });

    // Les deux fichiers sont arrivés dans l'espace de B, octets à l'identique.
    for (const [sha, bytes] of [
      [sha1, 'PIECE-FLUX-1'],
      [sha2, 'PIECE-FLUX-2'.repeat(4000)],
    ] as const) {
      const row = b.requireSession().db.get<{ relative_path: string }>('SELECT relative_path FROM meeting_attachments WHERE sha256 = ?', sha);
      expect(row).toBeTruthy();
      expect(readFileSync(join(wsB, row!.relative_path), 'utf8')).toBe(bytes);
    }
    // Magasin v2 : deux fichiers nommés par leur empreinte, aucun temporaire.
    expect(readdirSync(storeDir(pointDir)).sort()).toEqual([sha1, sha2].sort());
    expect(storeRows(pointDir, sha1)).toBe(1);

    // GET servi par flux de fichier : `content-length` annoncé, octets identiques.
    const get = await fetch(`${url}/v1/contents/${sha1}?projectId=${alpha.id}`, { headers: { authorization: `Bearer ${camilleToken}` } });
    expect(get.status).toBe(200);
    expect(get.headers.get('content-length')).toBe(String('PIECE-FLUX-1'.length));
    expect(await get.text()).toBe('PIECE-FLUX-1');

    // Le dossier des contenus est hors de l'espace du point : absent de l'état initial servi et des sauvegardes.
    const snap = await authority!.snapshot(authCamille);
    const names = ZipReader.fromBytes(new Uint8Array(readFileSync(snap.file))).entries.map((e) => e.name);
    unlinkSync(snap.file); // temporaire du point : consommé par le lecteur dans les essais, par le serveur en réel
    expect(names.some((n) => n.includes('contenus-du-point') || n.includes(sha1))).toBe(false);
    const pointBackup = join(root, 'sauvegarde-point.zip');
    await p.call('backup.create', { destination: pointBackup });
    const zip = StreamZipReader.open(pointBackup);
    expect(zip.entries.some((e) => e.name.includes('contenus-du-point') || e.name.includes(sha1))).toBe(false);
    zip.close();
  });

  it('coupure pendant l’envoi réel : contenu en attente sur le poste, rien rangé ni laissé au point, renvoyé au cycle suivant', async () => {
    const { root, a, alpha, meeting, b, wsB, pointDir, authCamille } = await chain();
    // Pièce assez grande pour que la fenêtre de coupure soit certaine (90 Mio < borne pièce jointe).
    const data = Buffer.alloc(90 * 1024 * 1024, 0x62);
    const sha = await attach(a, meeting.id, root, 'grosse-piece.bin', data);

    // Dès que le point commence à écrire son temporaire, la connexion est coupée.
    const watcher = setInterval(() => {
      if (existsSync(storeDir(pointDir)) && readdirSync(storeDir(pointDir)).some((n) => n.startsWith('.tmp-'))) {
        clearInterval(watcher);
        server!.closeAllConnections?.();
      }
    }, 2);
    const syncA = (await a.call('sync.syncNow')) as { ok: boolean; message: string };
    clearInterval(watcher);
    expect(syncA).toMatchObject({ ok: true });

    // Rien rangé ni laissé au point : pas de fichier final, pas de temporaire, pas de ligne.
    // La réponse/socket peut précéder la fin de fermeture et nettoyage du fichier sur un disque chargé.
    await expect.poll(() => storeDirClean(pointDir, sha), { timeout: 10_000, interval: 25 }).toEqual([]);
    expect(storeRows(pointDir, sha)).toBe(0);

    // Le contenu était en attente côté poste : l'opération est restée (pas envoyée sans son fichier).
    expect(syncA.message).toMatch(EN_ATTENTE_DEPOT);
    // Cycle suivant : dépôt refait entier (HEAD puis PUT), l'opération part, B reçoit le fichier.
    expect(await a.call('sync.syncNow')).toMatchObject({ ok: true });
    expect((await authority!.content(authCamille, 'HEAD', sha, alpha.id, null)).status).toBe(200);
    expect(await b.call('sync.syncNow')).toMatchObject({ ok: true });
    const row = b.requireSession().db.get<{ relative_path: string }>('SELECT relative_path FROM meeting_attachments WHERE sha256 = ?', sha);
    expect(row).toBeTruthy();
    expect(readFileSync(join(wsB, row!.relative_path)).equals(data)).toBe(true);
  }, 120_000);

  it('coupure brute du socket pendant l’envoi : temporaire retiré, aucune ligne au point', async () => {
    const { alpha, camilleToken, pointDir, url } = await chain();
    const port = Number(new URL(url).port);
    const sha = 'c'.repeat(64);
    const req = rawPut(port, camilleToken, sha, alpha.id);
    req.on('error', () => undefined); // la destruction du socket produit ECONNRESET — attendue
    req.write(Buffer.alloc(1024 * 1024, 0x63));
    await new Promise((r) => setTimeout(r, 150));
    req.destroy();
    // La réponse/socket peut précéder la fin de fermeture et nettoyage du fichier sur un disque chargé.
    await expect.poll(() => storeDirClean(pointDir, sha), { timeout: 10_000, interval: 25 }).toEqual([]);
    expect(storeRows(pointDir, sha)).toBe(0);
  });

  it('borne dépassée : 413 too_large, requête détruite, rien rangé ni laissé ; annonce trop grande refusée de même', async () => {
    const { alpha, camilleToken, pointDir, url, authCamille } = await chain();
    const port = Number(new URL(url).port);
    const sha = 'd'.repeat(64);
    // Corps réel au-delà de CONTENT_MAX_BYTES : le point répond 413 et détruit la requête.
    const res = await new Promise<{ status: number; error: string | null }>((done) => {
      const req = rawPut(port, camilleToken, sha, alpha.id);
      const chunk = Buffer.alloc(4 * 1024 * 1024, 0x64);
      let sent = 0;
      let seen: { status: number; error: string | null } | null = null;
      const target = CONTENT_MAX_BYTES + 1;
      const pump = () => {
        while (sent < target && !req.destroyed) {
          sent += chunk.length;
          // Terminer le dernier fragment sans attendre un « drain » supplémentaire : après le 413
          // anticipé, cet événement peut ne plus venir et laisser le corps HTTP inachevé.
          if (sent >= target) {
            req.end(chunk);
            return;
          }
          if (!req.write(chunk)) {
            req.once('drain', pump);
            return;
          }
        }
      };
      req.on('response', (r) => {
        seen = { status: r.statusCode ?? 0, error: (r.headers['x-pos-error'] as string | undefined) ?? null };
        r.resume();
        r.once('end', () => done(seen!));
      });
      req.on('error', () => undefined);
      // La réponse 413 est écrite puis la requête détruite : `close` peut suivre `end` — on garde la réponse vue.
      req.on('close', () => done(seen ?? { status: -1, error: null }));
      pump();
    });
    expect(res).toEqual({ status: 413, error: 'too_large' });
    // La réponse/socket peut précéder la fin de fermeture et nettoyage du fichier sur un disque chargé.
    await expect.poll(() => storeDirClean(pointDir, sha), { timeout: 10_000, interval: 25 }).toEqual([]);
    expect(storeRows(pointDir, sha)).toBe(0);

    // Taille annoncée au-delà de la borne : refusée par l'autorité avant toute lecture (temporaire retiré).
    const tmp = authority!.contentTempFile();
    writeFileSync(tmp, 'x');
    const refused = await authority!.content(authCamille, 'PUT', sha, alpha.id, { file: tmp, size: CONTENT_MAX_BYTES + 1 });
    expect(refused.status).toBe(413);
    expect(existsSync(tmp)).toBe(false);
    expect(storeRows(pointDir, sha)).toBe(0);
  }, 120_000);

  it('413 avec corps laissé ouvert : temporaire retiré avant toute fermeture du client, aucune ligne', async () => {
    const { alpha, camilleToken, pointDir, url } = await chain();
    const port = Number(new URL(url).port);
    const sha = 'a'.repeat(64);
    const incoming = new Promise<IncomingMessage>((resolve) => server!.once('request', resolve));
    const req = rawPut(port, camilleToken, sha, alpha.id);
    const response = new Promise<{ status: number; error: string | null }>((resolve, reject) => {
      req.once('response', (r) => {
        const result = { status: r.statusCode ?? 0, error: (r.headers['x-pos-error'] as string | undefined) ?? null };
        r.once('error', reject);
        r.once('end', () => resolve(result));
        r.resume();
      });
      req.on('error', reject);
      const chunk = Buffer.alloc(4 * 1024 * 1024, 0x61);
      const target = CONTENT_MAX_BYTES + 1;
      let sent = 0;
      const pump = () => {
        while (sent < target && !req.destroyed) {
          const bytes = chunk.subarray(0, Math.min(chunk.length, target - sent));
          sent += bytes.length;
          const accepted = req.write(bytes);
          // Client adversarial : assez d’octets pour le 413, mais jamais de fin du corps HTTP.
          if (sent === target) return;
          if (!accepted) {
            req.once('drain', pump);
            return;
          }
        }
      };
      pump();
    });
    try {
      const [res, received] = await Promise.all([response, incoming]);
      expect(res).toEqual({ status: 413, error: 'too_large' });
      expect(req.writableEnded).toBe(false);
      expect(received.complete).toBe(false);
      // Le retrait ne doit pas attendre end(), la déconnexion du client ni l’expiration du socket.
      await expect.poll(() => storeDirClean(pointDir, sha), { timeout: 10_000, interval: 25 }).toEqual([]);
      expect(storeRows(pointDir, sha)).toBe(0);
      expect(req.writableEnded).toBe(false);
      expect(received.complete).toBe(false);
    } finally {
      req.destroy(); // nettoyage du témoin seulement après toutes les assertions, ou après leur échec
    }
  }, 120_000);

  it('empreinte fausse : 400 sha_mismatch, rien rangé ni laissé', async () => {
    const { alpha, camilleToken, pointDir, url } = await chain();
    const port = Number(new URL(url).port);
    const sha = 'e'.repeat(64);
    const status = await new Promise<number>((done) => {
      const req = rawPut(port, camilleToken, sha, alpha.id);
      req.on('response', (r) => {
        expect(r.headers['x-pos-error']).toBe('sha_mismatch');
        r.resume();
        r.once('end', () => done(r.statusCode ?? 0));
      });
      req.end('des octets dont l’empreinte n’est pas celle annoncée');
    });
    expect(status).toBe(400);
    await new Promise((r) => setTimeout(r, 200));
    expect(storeDirClean(pointDir, sha)).toEqual([]);
    expect(storeRows(pointDir, sha)).toBe(0);
  });

  it('erreur de lecture du flux pendant l’envoi (poste) : requête détruite, rien rangé ni laissé au point', async () => {
    const { alpha, camilleToken, pointDir, url } = await chain();
    const sha = 'f'.repeat(64);
    const stream = new ReadableStream<Uint8Array>({
      start(c) {
        c.enqueue(new Uint8Array(64));
        c.error(new Error('lecture du fichier impossible'));
      },
    });
    await expect(
      boundedFetch(
        plainLocalhostFetch,
        {
          method: 'PUT',
          url: `${url}/v1/contents/${sha}?projectId=${alpha.id}`,
          headers: { authorization: `Bearer ${camilleToken}`, 'content-type': 'application/octet-stream' },
          bodyStream: stream,
          bodyLength: 64,
        },
        { timeoutMs: 15_000, maxBytes: 1024 },
      ),
    ).rejects.toBeInstanceOf(TransportError);
    // La réponse/socket peut précéder la fin de fermeture et nettoyage du fichier sur un disque chargé.
    await expect.poll(() => storeDirClean(pointDir, sha), { timeout: 10_000, interval: 25 }).toEqual([]);
    expect(storeRows(pointDir, sha)).toBe(0);
  });

  it('réception altérée : rien rangé au poste, temporaire et descripteur fermés (aucun reliquat pos-managed-*)', async () => {
    const { root, a, alpha, meeting, b, pointDir } = await chain();
    const sha = await attach(a, meeting.id, root, 'annexe-alteree.txt', 'PIECE-FLUX-ALTEREE');
    expect(await a.call('sync.syncNow')).toMatchObject({ ok: true });

    // Octets du point altérés sur disque (même taille) : l'empreinte reçue ne peut plus correspondre.
    const alt = Buffer.from('PIECE-FLUX-ALTERED!');
    writeFileSync(join(storeDir(pointDir), sha), alt);

    const before = readdirSync(tmpdir()).filter((n) => n.startsWith('pos-managed-')).length;
    const syncB = (await b.call('sync.syncNow')) as { ok: boolean; message: string };
    expect(syncB).toMatchObject({ ok: true });
    // Contenu non conforme : jamais gardé, l'opération attend (ordre gardé), rien de matérialisé.
    expect(b.requireSession().db.get('SELECT 1 AS x FROM meeting_attachments WHERE sha256 = ?', sha)).toBeFalsy();
    const after = readdirSync(tmpdir()).filter((n) => n.startsWith('pos-managed-')).length;
    expect(after).toBe(before);
  });
});
