import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process';
import { once } from 'node:events';
import { closeSync, existsSync, fstatSync, mkdtempSync, openSync, readFileSync, readSync, readdirSync, rmSync, writeFileSync, writeSync } from 'node:fs';
import { hostname, tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { buildSync } from 'esbuild';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { WorkspaceLock } from '../../src/backend/workspace/lock';

let dir: string;
let path: string;
let bundle: string;
const children: ChildProcessWithoutNullStreams[] = [];
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'audit-data-lock-'));
  path = join(dir, '.project-os.lock');
  bundle = join(dir, 'lock.cjs');
  buildSync({ entryPoints: [resolve('src/backend/workspace/lock.ts')], outfile: bundle, bundle: true, platform: 'node', format: 'cjs', logLevel: 'silent' });
});
afterEach(async () => {
  await Promise.all(children.splice(0).map(async (child) => {
    if (child.exitCode !== null || child.signalCode !== null) return;
    const stopped = once(child, 'exit');
    child.kill('SIGKILL');
    await stopped;
  }));
  rmSync(dir, { recursive: true, force: true });
});

function start(code: string, ...args: string[]) {
  const child = spawn(process.execPath, ['-e', code, bundle, path, ...args]);
  children.push(child);
  let output = '';
  let errors = '';
  child.stdout.on('data', (bytes: Buffer) => { output += bytes.toString(); });
  child.stderr.on('data', (bytes: Buffer) => { errors += bytes.toString(); });
  const waitFor = (line: string) => new Promise<void>((yes, no) => {
    const check = () => { if (output.includes(`${line}\n`)) { clean(); yes(); } };
    const ended = () => { check(); clean(); if (!output.includes(`${line}\n`)) no(new Error(`Enfant arrêté : ${output} ${errors}`)); };
    const timeout = setTimeout(() => { clean(); no(new Error(`Enfant bloqué : ${output} ${errors}`)); }, 5000);
    const clean = () => { clearTimeout(timeout); child.stdout.off('data', check); child.off('exit', ended); };
    child.stdout.on('data', check); child.on('exit', ended); check();
  });
  return { child, waitFor };
}
const hold = `
  const { WorkspaceLock } = require(process.argv[1]);
  const lock = WorkspaceLock.acquire(process.argv[2], 'test', new Date().toISOString());
  console.log('ACQUIRED');
  process.stdin.once('data', () => { lock.release(); process.exit(0); });
  process.stdin.resume();
`;
// Sémantique de rename sous Windows : libuv appelle MoveFileExW(MOVEFILE_REPLACE_EXISTING), qui laisse un répertoire
// REMPLACER un fichier ordinaire là où POSIX répond ENOTDIR (déduit du code de libuv 1.52 et des échecs observés sur
// windows-2022, Node 24 ; le remplacement lui-même n'a pas été observé directement). Émulée
// dans l'enfant : Linux exerce ainsi le contrôle explicite de lock.ts. (Un fichier ouvert n'est pas remplacé par Windows ;
// l'émulation ne le reproduit pas et n'est donc pas utilisée pour le fichier tenu ouvert.)
const windowsRename = `
  const fs = require('node:fs');
  const rename = fs.renameSync;
  fs.renameSync = (from, to) => {
    try { if (!fs.lstatSync(to).isDirectory()) fs.unlinkSync(to); } catch (e) { if (e.code !== 'ENOENT') throw e; }
    return rename(from, to);
  };
  const { WorkspaceLock } = require(process.argv[1]);
  try { WorkspaceLock.acquire(process.argv[2], 'moderne', 'maintenant').release(); console.log('ACQUIRED'); }
  catch (e) { console.log(e.code + ' ' + (/ancienne version/.test(e.message) ? 'ANCIEN' : /incomplet ou illisible/.test(e.message) ? 'ILLISIBLE' : e.message)); }
`;

describe('ARCH-003 : publication et libération par génération', () => {
  it('ne reprend jamais le fichier vide d’une ancienne publication suspendue', () => {
    const fd = openSync(path, 'wx+');
    try {
      expect(() => WorkspaceLock.acquire(path, 'test', new Date().toISOString())).toThrow(/incomplet ou illisible/);
      writeSync(fd, JSON.stringify({ pid: process.pid, host: hostname(), since: 'avant', appVersion: 'ancien' }));
      const written = Buffer.alloc(fstatSync(fd).size);
      readSync(fd, written, 0, written.length, 0);
      expect(JSON.parse(written.toString('utf8'))).toMatchObject({ since: 'avant' });
    } finally { closeSync(fd); }
  });

  it('une libération tardive après reprise distante ne retire pas le nouveau propriétaire', () => {
    const old = WorkspaceLock.acquire(path, 'test', 'ancien');
    const token = readdirSync(path)[0]!;
    const first = JSON.parse(readFileSync(join(path, token), 'utf8'));
    writeFileSync(join(path, token), JSON.stringify({ ...first, host: 'poste-distant' }));
    const successor = WorkspaceLock.acquire(path, 'test', 'nouveau', { takeOver: { host: 'poste-distant', since: 'ancien' } });
    const nextToken = readdirSync(path)[0]!;
    expect(nextToken).not.toBe(token);
    old.release();
    expect(readdirSync(path)).toEqual([nextToken]);
    expect(() => WorkspaceLock.acquire(path, 'test', 'autre')).toThrow(/déjà ouvert/);
    successor.release();
    expect(existsSync(path)).toBe(false);
    old.release(); // idempotente même après disparition du chemin
  });

  it.each([hostname(), 'poste-ancien-distant'])('conserve le verrou fichier ancien de %s même périmé et confirmé', (host) => {
    const legacy = JSON.stringify({ pid: 2 ** 22 + 12345, host, since: 'ancien', appVersion: 'avant-nonce' });
    writeFileSync(path, legacy);
    expect(() => WorkspaceLock.acquire(path, 'test', 'nouveau', { takeOver: { host, since: 'ancien' } }))
      .toThrow(/ancienne version.*reprise automatique est refusée/);
    expect(readFileSync(path, 'utf8')).toBe(legacy);
  });

  it('deux processus mixtes : le verrou legacy vivant publié après lecture ne peut pas être retiré', async () => {
    writeFileSync(path, JSON.stringify({ pid: 2 ** 22 + 12345, host: hostname(), since: 'périmé', appVersion: 'ancien' }));
    const barrier = join(dir, 'lecture-terminee');
    const modern = start(`
      const fs = require('node:fs');
      const read = fs.readFileSync;
      fs.readFileSync = (p, ...args) => {
        const data = read(p, ...args);
        if (typeof p === "number") { // le verrou se lit par son fichier ouvert
          console.log('READ');
          while (!fs.existsSync(process.argv[3])) Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 10);
        }
        return data;
      };
      const { WorkspaceLock } = require(process.argv[1]);
      try { WorkspaceLock.acquire(process.argv[2], 'moderne', 'maintenant'); console.log('ACQUIRED'); }
      catch (e) { console.log(e.code); }
    `, barrier);
    await modern.waitFor('READ');
    // Ancien protocole : reprend le fichier périmé pendant la suspension du nouveau.
    const legacy = start(`
      const fs = require('node:fs');
      fs.unlinkSync(process.argv[2]);
      fs.writeFileSync(process.argv[2], JSON.stringify({ pid: process.pid, host: require('node:os').hostname(), since: 'vivant', appVersion: 'ancien' }), { flag: 'wx' });
      console.log('ACQUIRED');
      process.stdin.once('data', () => { fs.unlinkSync(process.argv[2]); process.exit(0); }); process.stdin.resume();
    `);
    await legacy.waitFor('ACQUIRED');
    writeFileSync(barrier, 'go');
    await modern.waitFor('WORKSPACE_LOCKED');
    expect(JSON.parse(readFileSync(path, 'utf8'))).toMatchObject({ pid: legacy.child.pid, since: 'vivant' });
    const closed = once(legacy.child, 'exit'); legacy.child.stdin.write('release'); await closed;
    expect(existsSync(path)).toBe(false);
  });

  it('deux processus réels : le vivant exclut le second, le mort est repris', async () => {
    const first = start(hold);
    await first.waitFor('ACQUIRED');
    expect(() => WorkspaceLock.acquire(path, 'test', 'second')).toThrow(/déjà ouvert/);
    const closed = once(first.child, 'exit');
    first.child.kill('SIGKILL');
    await closed;
    const next = WorkspaceLock.acquire(path, 'test', 'après-crash');
    next.release();
    expect(existsSync(path)).toBe(false);
  });

  it('deux repreneurs suspendus avant unlink : le retardataire ne supprime pas le gagnant', async () => {
    // Verrou moderne abandonné ; barrière exacte entre lecture d'identité et retrait.
    const abandoned = WorkspaceLock.acquire(path, 'test', 'abandonné');
    const token = readdirSync(path)[0]!;
    const owner = JSON.parse(readFileSync(join(path, token), 'utf8'));
    writeFileSync(join(path, token), JSON.stringify({ ...owner, pid: 2 ** 22 + 12345 }));
    const worker = `
      const fs = require('node:fs');
      const original = fs.unlinkSync;
      let stopped = false;
      fs.unlinkSync = (p) => {
        if (!stopped && p.endsWith(process.argv[3])) {
          stopped = true; console.log('BARRIER');
          while (!fs.existsSync(process.argv[4])) Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 10);
        }
        return original(p);
      };
      const { WorkspaceLock } = require(process.argv[1]);
      try {
        const lock = WorkspaceLock.acquire(process.argv[2], 'test', new Date().toISOString());
        console.log('ACQUIRED');
        process.stdin.once('data', () => { lock.release(); process.exit(0); }); process.stdin.resume();
      } catch (e) { console.log(e.code); process.exit(0); }
    `;
    const aBarrier = join(dir, 'a'); const bBarrier = join(dir, 'b');
    const a = start(worker, token, aBarrier); const b = start(worker, token, bBarrier);
    await Promise.all([a.waitFor('BARRIER'), b.waitFor('BARRIER')]);
    writeFileSync(aBarrier, 'go');
    await a.waitFor('ACQUIRED');
    const winner = readdirSync(path)[0]!;
    writeFileSync(bBarrier, 'go');
    await b.waitFor('WORKSPACE_LOCKED');
    expect(readdirSync(path)).toEqual([winner]);
    abandoned.release();
    expect(readdirSync(path)).toEqual([winner]);
    const closed = once(a.child, 'exit'); a.child.stdin.write('release'); await closed;
    expect(existsSync(path)).toBe(false);
  });
});

describe('ARCH-003 : renommage Windows qui remplace un fichier (MoveFileExW)', () => {
  it.each([
    ['verrou fichier d’une ancienne version, périmé', JSON.stringify({ pid: 2 ** 22 + 12345, host: hostname(), since: 'ancien', appVersion: 'avant-nonce' }), 'WORKSPACE_LOCKED ANCIEN'],
    ['verrou fichier illisible', '{pas du json', 'WORKSPACE_LOCKED ILLISIBLE'],
  ])('%s : conservé, jamais remplacé par le répertoire de verrou', async (_nom, contenu, attendu) => {
    writeFileSync(path, contenu);
    await start(windowsRename).waitFor(attendu);
    expect(readFileSync(path, 'utf8')).toBe(contenu);
    expect(readdirSync(dir).sort()).toEqual(['.project-os.lock', 'lock.cjs']); // aucun répertoire .pending laissé
  });

  it('chemin libre et verrou moderne orphelin : acquis puis libéré comme sous POSIX', async () => {
    await start(windowsRename).waitFor('ACQUIRED');
    expect(existsSync(path)).toBe(false);
    const abandoned = WorkspaceLock.acquire(path, 'test', 'abandonné');
    const token = readdirSync(path)[0]!;
    const owner = JSON.parse(readFileSync(join(path, token), 'utf8'));
    writeFileSync(join(path, token), JSON.stringify({ ...owner, pid: 2 ** 22 + 12345 }));
    await start(windowsRename).waitFor('ACQUIRED');
    expect(existsSync(path)).toBe(false);
    abandoned.release(); // libération tardive : sans effet
  });
});
