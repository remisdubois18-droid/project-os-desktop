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
 * Quatrième cas (recette Windows 38948936384) : ~99 Mio reçus sur un **disque lent** (imitation par l'essai,
 * le produit n'est pas touché) — la contre-pression de la réception est éprouvée, ce que le disque en mémoire
 * des essais Linux ne fait jamais.
 */
import { spawn, type ChildProcess } from 'node:child_process';
import { createHash } from 'node:crypto';
import { syncBuiltinESMExports } from 'node:module';
import v8 from 'node:v8';
import vm from 'node:vm';
import fs, { closeSync, createReadStream, existsSync, mkdirSync, openSync, readFileSync, writeFileSync, writeSync } from 'node:fs';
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
 * du fichier ; en flux : quelques Mio quelle que soit la taille (morceaux de ~64 Kio). La borne porte sur la mémoire
 * **vivante** (voir `CONFIRM_BYTES`). Ancien transport (af6975a8, parent du lot L8b), rejoué le 2026-10-16 avec le
 * relevé confirmé sous Node 24.21.0 : à 99 Mio, envoi 396,4 Mio et réception 99,5 Mio vivants — **la borne le détecte
 * par le cas 99 Mio** (mémoire vivante ≥ taille du fichier) ; à 10 Mio, 40,4 et 11,4 Mio vivants, sous la borne. Les
 * « ~88 Mio à 10 Mio » relevés à l'origine étaient un relevé brut qui comptait des tampons morts : la détection à
 * 10 Mio n'a jamais reposé sur de la mémoire vivante (relecture du correctif). Marge pour le bruit du processus de
 * l'essai (deux applications backend y tournent).
 */
const POST_PEAK_LIMIT_BYTES = 64 * 1024 * 1024;

/**
 * Seuil de confirmation d'un relevé (recette Windows 38948936384 : réception ~99 Mio relevée à 67,1 Mio, pour
 * 11,7 et 21,6 Mio aux deux recettes précédentes — commits différents, transport inchangé ; durées du cas 99 Mio
 * comparables, 27 à 31 s : l'échec est intermittent, il dépend du moment où V8 lance de lui-même son gc majeur ; le
 * mécanisme ci-dessous est vérifié sous Linux, **déduit** pour Windows, où rien n'a été mesuré). Un gc **mineur** ne reprend que les tampons morts
 * encore en jeune génération : un morceau resté vivant pendant deux gc mineurs (lecture ou écriture disque lente,
 * relevés toutes les 4 ms) est promu en ancienne génération et y reste compté, mort, jusqu'au gc majeur que V8
 * déclenche de lui-même quand la mémoire externe a crû de ~64 Mio depuis le précédent. Le relevé « gc mineur
 * seul » plafonne donc vers fond + 64 Mio **quoi que le produit retienne** : mesuré sous Node 24.21.0 (Linux,
 * disque ralenti par `slowDisk`) 67 387 837 octets relevés — au-delà de la borne, comme la recette — pour 0,5 Mio
 * vivants. Au-delà de ce seuil, le relevé est refait après un gc majeur **suivi d'un gc mineur** (le majeur seul
 * laisse compter les tampons dont le balayage concurrent n'est pas fini : 44 à 49 Mio sur 56 sous Node 22.22.2 et
 * 24.21.0, 0,3 Mio après le mineur) : le relevé confirmé est la mémoire vivante, qu'aucun gc ne reprend — un
 * fichier entier en mémoire y reste entier. En dessous du seuil, le relevé brut (≥ vivant) est gardé tel quel : la
 * borne n'est jamais relâchée.
 */
const CONFIRM_BYTES = 16 * 1024 * 1024;

/**
 * Disque lent imité **dans le processus de l'essai** (postes A et B ; le point, processus enfant, garde son disque) :
 * une horloge unique du disque avance de `ms` par appel — `writeSync` attend son tour (attente synchrone, comme un
 * disque bloquant), `read`/`write` asynchrones rendent la main à leur tour (file sérialisée comme un disque réel).
 * Débit moyen : un morceau par `ms`, même quand le minuteur du système est grossier (Windows : ~15,6 ms ; le
 * dépassement d'une attente est rattrapé sur les appels suivants, crédit borné à `CREDIT_MS`). Les exports nommés de
 * `node:fs` des modules du produit suivent (`syncBuiltinESMExports`). `calls` compte les appels ralentis : l'essai
 * vérifie que l'imitation a bien porté, dont `receiveWrites` : écritures appelées par le flux de réception.
 */
const RECEIVE_SINK = /[\\/]modules[\\/]sync[\\/]contents\.[cm]?[jt]s/;
function slowDisk(ms: number) {
  const CREDIT_MS = 20;
  const orig = { read: fs.read, write: fs.write, writeSync: fs.writeSync };
  const gate = new Int32Array(new SharedArrayBuffer(4));
  const calls = { reads: 0, writes: 0, receiveWrites: 0 };
  let free = performance.now();
  /** Délai jusqu'au tour de cet appel (≤ 0 : son tour est passé). */
  const turn = () => {
    const now = performance.now();
    free = Math.max(free, now - CREDIT_MS) + ms;
    return free - now;
  };
  const slowAsync = (fn: (...a: unknown[]) => unknown, kind: 'reads' | 'writes') =>
    function (this: unknown, ...args: unknown[]) {
      const last = args.length - 1;
      if (typeof args[last] === 'function') {
        calls[kind] += 1;
        const cb = args[last] as (...a: unknown[]) => void;
        args[last] = (...a: unknown[]) => {
          const wait = turn();
          if (wait > 0) setTimeout(() => cb(...a), wait);
          else setImmediate(() => cb(...a));
        };
      }
      return fn.apply(this, args);
    };
  const patched = fs as unknown as Record<'read' | 'write' | 'writeSync', unknown>;
  patched.read = slowAsync(orig.read as (...a: unknown[]) => unknown, 'reads');
  patched.write = slowAsync(orig.write as (...a: unknown[]) => unknown, 'writes');
  patched.writeSync = function (this: unknown, ...args: unknown[]) {
    calls.writes += 1;
    // Écriture du flux de réception (`modules/sync/contents.ts`), le point de contre-pression éprouvé : comptée à part
    // (relecture du correctif : le rangement au magasin suffisait seul à remplir le contrôle « l'imitation a porté »).
    if (RECEIVE_SINK.test(new Error().stack ?? '')) calls.receiveWrites += 1;
    const wait = turn();
    if (wait > 0) Atomics.wait(gate, 0, 0, wait);
    return (orig.writeSync as (...a: unknown[]) => unknown).apply(this, args);
  };
  syncBuiltinESMExports();
  return {
    calls,
    restore() {
      patched.read = orig.read;
      patched.write = orig.write;
      patched.writeSync = orig.writeSync;
      syncBuiltinESMExports();
    },
  };
}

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

/** Pic relevé : `arrayBuffers` est la mémoire **vivante** (relevé confirmé au-delà de `CONFIRM_BYTES`). */
interface Peak {
  rss: number;
  external: number;
  arrayBuffers: number;
  /** Plus haut relevé brut (gc mineur seul), avant confirmation : diagnostic des tampons morts promus. */
  rawArrayBuffers: number;
  /** Relevés refaits après un gc majeur et un gc mineur (`CONFIRM_BYTES` atteint). */
  confirmations: number;
  /** Plus haut relevé confirmé (après gc majeur) : la mémoire vivante quand le brut a atteint le seuil. */
  confirmedArrayBuffers: number;
}

/**
 * Pic de `process.memoryUsage()` échantillonné pendant `fn()` : un `gc` mineur (scavenge, peu coûteux) précède
 * chaque relevé pour que les tampons morts de la jeune génération — morceaux déjà remis, jamais retenus — ne
 * comptent pas ; un relevé qui atteint `CONFIRM_BYTES` est refait après un gc majeur puis un gc mineur (morts
 * promus en ancienne génération repris, balayage fini). Ce qui reste est la mémoire **vivante** : un fichier entier
 * en mémoire y est visible entier.
 */
async function peakDuring<T>(fn: () => Promise<T>): Promise<{ result: T; peak: Peak }> {
  const peak: Peak = { rss: 0, external: 0, arrayBuffers: 0, rawArrayBuffers: 0, confirmations: 0, confirmedArrayBuffers: 0 };
  const tick = () => {
    gc?.({ execution: 'sync', type: 'minor' });
    let m = process.memoryUsage();
    peak.rawArrayBuffers = Math.max(peak.rawArrayBuffers, m.arrayBuffers);
    if (gc && m.arrayBuffers >= CONFIRM_BYTES) {
      gc({ execution: 'sync', type: 'major' });
      gc({ execution: 'sync', type: 'minor' });
      m = process.memoryUsage();
      peak.confirmations += 1;
      peak.confirmedArrayBuffers = Math.max(peak.confirmedArrayBuffers, m.arrayBuffers);
    }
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

/** Enveloppe du point enfant : échantillonne sa propre mémoire (`--expose-gc` à l'invocation — même règle que
 *  `peakDuring`, confirmation comprise), écrit le pic JSON périodiquement (arrêt Windows sans 'exit'). */
const RUNNER = `
const peak = { rss: 0, external: 0, arrayBuffers: 0, rawArrayBuffers: 0, confirmations: 0, confirmedArrayBuffers: 0 };
const out = process.env.POS_PEAK_OUT;
const confirm = ${CONFIRM_BYTES};
const t = setInterval(() => {
  const gc = typeof globalThis.gc === 'function' ? globalThis.gc : null;
  if (gc) gc({ execution: 'sync', type: 'minor' });
  let m = process.memoryUsage();
  peak.rawArrayBuffers = Math.max(peak.rawArrayBuffers, m.arrayBuffers);
  if (gc && m.arrayBuffers >= confirm) {
    gc({ execution: 'sync', type: 'major' });
    gc({ execution: 'sync', type: 'minor' });
    m = process.memoryUsage();
    peak.confirmations += 1;
    peak.confirmedArrayBuffers = Math.max(peak.confirmedArrayBuffers, m.arrayBuffers);
  }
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
    return existsSync(peakOut) ? (JSON.parse(readFileSync(peakOut, 'utf8')) as Peak) : null;
  };
  return { a: a as BackendApp, b: b as BackendApp, alpha, wsA, wsB, sha, stopPoint };
}

const Mio = (n: number) => `${(n / 1024 / 1024).toFixed(1)} Mio`;
/**
 * `arrayBuffers` vivant, puis le brut (gc mineur seul) et les relevés confirmés — diagnostic de recette : un brut haut
 * et un confirmé bas disent des tampons morts promus (mesure) ; un confirmé haut, de la mémoire retenue (produit).
 */
const ab = (p: Peak) =>
  `arrayBuffers=${Mio(p.arrayBuffers)} (brut ${Mio(p.rawArrayBuffers)} ; ${p.confirmations} relevé(s) confirmé(s) par gc majeur${p.confirmations > 0 ? `, au plus ${Mio(p.confirmedArrayBuffers)}` : ''})`;

/** Contenu reçu dans l'espace de B : empreinte relue en flux (le harnais ne détient jamais le fichier entier). */
async function receivedSha(b: BackendApp, wsB: string, sha: string): Promise<string> {
  const row = b.requireSession().db.get<{ relative_path: string }>('SELECT relative_path FROM meeting_attachments WHERE sha256 = ?', sha);
  expect(row).toBeTruthy();
  return new Promise<string>((done, fail) => {
    const h = createHash('sha256');
    const rs = createReadStream(join(wsB, row!.relative_path));
    rs.on('data', (c) => h.update(c));
    rs.on('end', () => done(h.digest('hex')));
    rs.on('error', fail);
  });
}

/** Lenteur imitée du disque de B : ms par morceau de ~64 Kio (~21 Mo/s), bien moins que la boucle locale. */
const SLOW_DISK_MS = 3;
/**
 * Borne du cas « disque lent » : une réception réglée sur le disque ne tient que quelques morceaux (0,5 Mio vivants
 * mesurés sous Node 24.21.0 avec un relevé confirmé à chaque pas) ; une réception **sans** contre-pression tient ce
 * que le réseau a livré d'avance sur le disque — mutant mesuré (écritures asynchrones non attendues), Node 24.21.0 :
 * de 49 Mio (2 ms par morceau) à 56–64 Mio vivants (3 ms) selon la machine, au voisinage de la borne générale de
 * 64 Mio, qui ne le détecte donc pas toujours. Deux fois `CONFIRM_BYTES` : un relevé brut non confirmé
 * (< `CONFIRM_BYTES`) ne peut jamais la franchir, seuls des tampons vivants le peuvent. Portée de la preuve rouge :
 * l'ancienne mesure (relevé brut seul) ne franchit la borne générale sur ce cas que lancé seul (`-t`) — 67 387 837
 * octets ; dans le fichier entier, elle n'y relevait que 11,8 Mio bruts.
 */
const SLOW_DISK_PEAK_LIMIT_BYTES = 2 * CONFIRM_BYTES;

describe('mesure mémoire du transport des fichiers gérés (REP-20261009-2100-TRANSPORT-FLUX)', () => {
  for (const { label, bytes } of SIZES) {
    it(`~${label} : pics mémoire envoi (A) / réception (B) / point`, async () => {
      const { a, b, sha, wsB, stopPoint } = await chain(bytes);

      const envoi = await peakDuring(() => a.call('sync.syncNow'));
      expect(envoi.result).toMatchObject({ ok: true });

      const recep = await peakDuring(() => b.call('sync.syncNow'));
      expect(recep.result).toMatchObject({ ok: true });
      // Chaîne complète : le fichier est arrivé dans l'espace de B (empreinte revérifiée en flux).
      expect(await receivedSha(b, wsB, sha)).toBe(sha);

      const pointPeak = await stopPoint();
      console.info(
        `MESURE ${label} (${bytes} o) — poste envoi: rss=${Mio(envoi.peak.rss)} external=${Mio(envoi.peak.external)} ${ab(envoi.peak)}` +
          ` | poste réception: rss=${Mio(recep.peak.rss)} external=${Mio(recep.peak.external)} ${ab(recep.peak)}` +
          ` | point: ${pointPeak ? `rss=${Mio(pointPeak.rss)} external=${Mio(pointPeak.external)} ${ab(pointPeak)}` : 'pic non écrit'}`,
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

  it('~99 Mio reçus sur un disque lent (imitation) : la réception suit le disque (contre-pression), mémoire vivante bornée', async () => {
    // Réseau (boucle locale) bien plus rapide que le disque de B : une réception sans contre-pression accumulerait
    // en mémoire les morceaux arrivés et pas encore écrits. Recette Windows 38948936384 : le cas des essais Linux
    // (disque en mémoire) ne l'éprouvait pas.
    const bytes = 99 * 1024 * 1024;
    const { a, b, sha, wsB, stopPoint } = await chain(bytes);
    expect(await a.call('sync.syncNow')).toMatchObject({ ok: true });

    const disk = slowDisk(SLOW_DISK_MS);
    const t0 = performance.now();
    let recep: { result: unknown; peak: Peak };
    try {
      recep = await peakDuring(() => b.call('sync.syncNow'));
    } finally {
      disk.restore();
    }
    const seconds = (performance.now() - t0) / 1000;
    expect(recep.result).toMatchObject({ ok: true });
    expect(await receivedSha(b, wsB, sha)).toBe(sha);
    await stopPoint();
    console.info(
      `MESURE disque lent ${SLOW_DISK_MS} ms/morceau (${bytes} o) — poste réception: rss=${Mio(recep.peak.rss)} external=${Mio(recep.peak.external)} ${ab(recep.peak)}` +
        ` | appels ralentis: lectures=${disk.calls.reads} écritures=${disk.calls.writes} (réception ${disk.calls.receiveWrites}) | durée ${seconds.toFixed(1)} s`,
    );
    // L'imitation a porté sur la réception elle-même : le flux de réception a écrit tout le fichier par le disque
    // ralenti (morceaux ≤ 64 Kio) — si son écriture passait par une autre interface (fs.promises, writev), ce contrôle
    // échouerait au lieu de laisser passer un scénario qui n'éprouverait plus rien.
    expect(disk.calls.receiveWrites).toBeGreaterThanOrEqual(bytes / (64 * 1024));
    expect(recep.peak.arrayBuffers).toBeLessThan(SLOW_DISK_PEAK_LIMIT_BYTES);
  }, 300_000);
});
