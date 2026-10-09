/**
 * Lot L8b — transport des fichiers gérés en flux (REP-20261009-2100-K-TRANSPORT-FLUX) : harnais de mesure
 * mémoire de la chaîne réelle « poste → point → poste ».
 *
 * Le point tourne dans un **processus enfant** (bundle esbuild de `sync-server/main.ts`, enveloppé d'un
 * échantillonneur de `process.memoryUsage()`) — la mesure du poste n'y est donc pas mélangée ; le pic du
 * point est rapporté à part (écrit à l'arrêt dans un fichier JSON). Postes A et B tournent dans le
 * processus de l'essai ; les pics `rss` / `external` / `arrayBuffers` sont échantillonnés (toutes les 4 ms)
 * séparément pendant l'envoi (`syncNow` de A, dépôt `PUT`) et la réception (`syncNow` de B, `GET`).
 *
 * Trois tailles : ~1 Kio, ~10 Mio, ~99 Mio (borne pièce jointe 100 Mio ; borne contenu `CONTENT_MAX_BYTES`
 * 128 Mio). L'assertion de borne est ajoutée avec la mise en œuvre du flux (REP §assertion de régression).
 */
import { spawn, type ChildProcess } from 'node:child_process';
import { createHash } from 'node:crypto';
import v8 from 'node:v8';
import vm from 'node:vm';
import { closeSync, createReadStream, existsSync, mkdirSync, openSync, readFileSync, writeFileSync, writeSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { testEnv, type TestEnv } from '../helpers/backend';

const BOOT = 'jeton-d-amorcage-du-point-0123456789-abcdef';
const SIZES: readonly { label: string; bytes: number }[] = [
  { label: '1 Kio', bytes: 1024 },
  { label: '10 Mio', bytes: 10 * 1024 * 1024 },
  { label: '99 Mio', bytes: 99 * 1024 * 1024 },
];
/**
 * Borne de régression (lot transport-flux) : les pics `arrayBuffers` du poste ne croissent plus avec la taille
 * du fichier. Avant : ~88 Mio à 10 Mio de pièce, ~400 Mio à 99 Mio ; en flux : quelques Mio quelle que soit la
 * taille (morceaux de ~64 Kio). 64 Mio échoue donc sur l'ancien code dès 10 Mio, avec marge pour le bruit du
 * processus de l'essai (deux applications backend y tournent).
 */
const POST_PEAK_LIMIT_BYTES = 64 * 1024 * 1024;

let env: TestEnv;
let child: ChildProcess | null = null;
afterEach(async () => {
  child?.kill('SIGTERM');
  await new Promise<void>((r) => setTimeout(r, 400));
  child = null;
  env?.cleanup();
});

/** Ramasse-miettes forcé (activé à l'exécution : `arrayBuffers` compte aussi les tampons morts non encore repris). */
const gc = (() => {
  try {
    v8.setFlagsFromString('--expose_gc');
    const g = vm.runInNewContext('gc') as (opts?: { execution?: string; type?: string }) => void;
    v8.setFlagsFromString('--noexpose_gc');
    return typeof g === 'function' ? g : null;
  } catch {
    return null;
  }
})();

/**
 * Pic de `process.memoryUsage()` échantillonné pendant `fn()` : un `gc` mineur (scavenge, peu coûteux) précède
 * chaque relevé pour que les tampons morts — morceaux déjà remis, jamais retenus — ne comptent pas. Ce qui reste
 * est la mémoire **vivante** : un fichier entier en mémoire y est visible entier.
 */
async function peakDuring<T>(fn: () => Promise<T>): Promise<{ result: T; peak: { rss: number; external: number; arrayBuffers: number } }> {
  const peak = { rss: 0, external: 0, arrayBuffers: 0 };
  const tick = () => {
    gc?.({ execution: 'sync', type: 'minor' });
    const m = process.memoryUsage();
    peak.rss = Math.max(peak.rss, m.rss);
    peak.external = Math.max(peak.external, m.external);
    peak.arrayBuffers = Math.max(peak.arrayBuffers, m.arrayBuffers);
  };
  const timer = setInterval(tick, 4);
  tick();
  try {
    return { result: await fn(), peak };
  } finally {
    clearInterval(timer);
    tick();
  }
}

/** Enveloppe du point enfant : échantillonne sa propre mémoire (gc mineur avant chaque relevé, `--expose-gc`
 *  à l'invocation — même règle que `peakDuring`), écrit le pic JSON périodiquement (arrêt Windows sans 'exit'). */
const RUNNER = `
const peak = { rss: 0, external: 0, arrayBuffers: 0 };
const out = process.env.POS_PEAK_OUT;
const t = setInterval(() => {
  if (typeof globalThis.gc === 'function') globalThis.gc({ execution: 'sync', type: 'minor' });
  const m = process.memoryUsage();
  peak.rss = Math.max(peak.rss, m.rss);
  peak.external = Math.max(peak.external, m.external);
  peak.arrayBuffers = Math.max(peak.arrayBuffers, m.arrayBuffers);
}, 4);
t.unref();
// Windows : l'arrêt est un TerminateProcess sans événement 'exit' — le pic est écrit périodiquement.
setInterval(() => require('node:fs').writeFileSync(out, JSON.stringify(peak)), 500).unref();
require(process.env.POS_POINT_BUNDLE);
`;

/**
 * Chaîne réelle : poste A (Camille administratrice, Bob lecteur d'Alpha), point compilé par esbuild et
 * lancé dans un processus enfant (`POS_SYNC_DATA`, `POS_SYNC_ARCHIVE`), poste B joint sous le jeton de Bob.
 */
async function chain(size: number) {
  env = testEnv();
  const root = env.root;
  const a = env.makeApp({ settingsDir: join(root, 'reglages-Camille'), defaultWorkspacesDir: join(root, 'espaces'), defaultUserName: 'Camille' });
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

  // Point compilé (bundle CJS de main.ts) + enveloppe échantillonneuse, lancés dans un processus enfant.
  const { buildSync } = await import('esbuild');
  const bundle = join(root, 'point.cjs');
  buildSync({ entryPoints: [join(process.cwd(), 'src/backend/sync-server/main.ts')], bundle: true, platform: 'node', format: 'cjs', outfile: bundle, logLevel: 'error' });
  const runner = join(root, 'point-runner.cjs');
  writeFileSync(runner, RUNNER);
  const pointDir = join(root, 'point');
  mkdirSync(pointDir, { recursive: true });
  const peakOut = join(root, 'peak-point.json');
  const port = await new Promise<number>((done, fail) => {
    child = spawn(process.execPath, ['--expose-gc', runner], {
      env: { PATH: process.env.PATH ?? '', POS_SYNC_TOKEN: BOOT, POS_SYNC_DATA: pointDir, POS_SYNC_ARCHIVE: archive, POS_PEAK_OUT: peakOut, POS_POINT_BUNDLE: bundle },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let out = '';
    const on = (d: Buffer) => {
      out += String(d);
      const m = /LISTENING (\d+)/.exec(out);
      if (m) done(Number(m[1]));
    };
    child.stdout!.on('data', on);
    child.stderr!.on('data', on);
    child.on('exit', () => fail(new Error(`point arrêté avant l'écoute : ${out.slice(-400)}`)));
  });
  const url = `http://127.0.0.1:${port}`;

  await a.call('sync.configure', { url, profile: 'poste' });
  await a.call('sync.setToken', { token: (await a.call('sync.issueAccountToken', { accountId: camille.id, bootstrapToken: BOOT })).token });
  await a.call('sync.register');
  const tokBob = (await a.call('sync.issueAccountToken', { accountId: bob.id, bootstrapToken: BOOT })).token;

  const b = env.makeApp({ settingsDir: join(root, 'reglages-Bob'), defaultWorkspacesDir: join(root, 'espaces'), defaultUserName: 'Bob' });
  const wsB = join(root, 'espaces', 'B');
  await b.call('sync.join', { url, profile: 'poste', token: tokBob, directory: wsB });
  await b.call('access.selectAccount', { accountId: bob.id });
  // La réunion est synchronisée jusqu'à B avant la pièce jointe mesurée.
  expect((await a.call('sync.syncNow')) as { ok: boolean }).toMatchObject({ ok: true });
  expect((await b.call('sync.syncNow')) as { ok: boolean }).toMatchObject({ ok: true });

  // Pièce jointe de `size` octets posée sur A (contenu au magasin). Écriture et empreinte **en flux** : le harnais
  // ne doit jamais détenir le fichier entier, sinon il gonflerait les pics mesurés (postes A et B vivent ici).
  const src = join(root, `piece-${size}.bin`);
  {
    const fd = openSync(src, 'w');
    const block = Buffer.alloc(1024 * 1024, 0x61);
    try {
      for (let off = 0; off < size; off += block.length) writeSync(fd, block, 0, Math.min(block.length, size - off));
    } finally {
      closeSync(fd);
    }
  }
  const sha = await new Promise<string>((done, fail) => {
    const h = createHash('sha256');
    const rs = createReadStream(src);
    rs.on('data', (c) => h.update(c));
    rs.on('end', () => done(h.digest('hex')));
    rs.on('error', fail);
  });
  await a.call('meetings.addAttachment', { meetingId: meeting.id, sourcePath: src });

  const stopPoint = async () => {
    child?.kill('SIGTERM');
    await new Promise<void>((r) => setTimeout(r, 800));
    child = null;
    return existsSync(peakOut) ? (JSON.parse(readFileSync(peakOut, 'utf8')) as { rss: number; external: number; arrayBuffers: number }) : null;
  };
  return { a: a as BackendApp, b: b as BackendApp, alpha, wsA, wsB, sha, stopPoint };
}

const Mio = (n: number) => `${(n / 1024 / 1024).toFixed(1)} Mio`;

describe('mesure mémoire du transport des fichiers gérés (REP-20261009-2100-TRANSPORT-FLUX)', () => {
  for (const { label, bytes } of SIZES) {
    it(`~${label} : pics mémoire envoi (A) / réception (B) / point`, async () => {
      const { a, b, alpha, sha, wsB, stopPoint } = await chain(bytes);

      const envoi = await peakDuring(() => a.call('sync.syncNow'));
      expect(envoi.result).toMatchObject({ ok: true });

      const recep = await peakDuring(() => b.call('sync.syncNow'));
      expect(recep.result).toMatchObject({ ok: true });
      // Chaîne complète : le fichier est arrivé dans l'espace de B (empreinte revérifiée en flux).
      const row = b.requireSession().db.get<{ relative_path: string }>('SELECT relative_path FROM meeting_attachments WHERE sha256 = ?', sha);
      expect(row).toBeTruthy();
      const gotSha = await new Promise<string>((done, fail) => {
        const h = createHash('sha256');
        const rs = createReadStream(join(wsB, row!.relative_path));
        rs.on('data', (c) => h.update(c));
        rs.on('end', () => done(h.digest('hex')));
        rs.on('error', fail);
      });
      expect(gotSha).toBe(sha);

      const pointPeak = await stopPoint();
      console.info(
        `MESURE ${label} (${bytes} o) — poste envoi: rss=${Mio(envoi.peak.rss)} external=${Mio(envoi.peak.external)} arrayBuffers=${Mio(envoi.peak.arrayBuffers)}` +
          ` | poste réception: rss=${Mio(recep.peak.rss)} external=${Mio(recep.peak.external)} arrayBuffers=${Mio(recep.peak.arrayBuffers)}` +
          ` | point: ${pointPeak ? `rss=${Mio(pointPeak.rss)} external=${Mio(pointPeak.external)} arrayBuffers=${Mio(pointPeak.arrayBuffers)}` : 'pic non écrit'}`,
      );
      if (POST_PEAK_LIMIT_BYTES > 0) {
        // Borne du transport en flux (ajoutée avec l'implémentation) : échoue sur le code borné en mémoire.
        expect(envoi.peak.arrayBuffers).toBeLessThan(POST_PEAK_LIMIT_BYTES);
        expect(recep.peak.arrayBuffers).toBeLessThan(POST_PEAK_LIMIT_BYTES);
        // Le point aussi (gc forcé dans l'enveloppe) : sa mesure doit rester plate quelle que soit la pièce.
        if (pointPeak) expect(pointPeak.arrayBuffers).toBeLessThan(POST_PEAK_LIMIT_BYTES);
      }
    }, 180_000);
  }
});
