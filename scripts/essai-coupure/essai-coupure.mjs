#!/usr/bin/env node
/**
 * Essai de coupure de courant (D-1033), à la demande seulement : `npm run essai:coupure`, ou `npm run essai:coupure -- 30` pour 30 tours.
 *
 * Arrêter le programme ne suffit pas à voir une perte : le système garde ce qui n'a pas encore atteint le disque. Ici, l'Espace de travail
 * est sur un disque d'essai (un fichier image, en ext4). À un instant quelconque, le programme est figé et l'image copiée telle quelle : c'est
 * ce que le disque aurait après la coupure. La copie est remontée, l'Espace de travail rouvert, et chaque geste confirmé y est cherché.
 *
 * Demande Linux et les droits de monter un disque (`root`) ; sinon, l'essai dit qu'il n'est pas joué et sort en 2. Ne touche qu'à son
 * dossier temporaire, retiré à la fin ; gardé après un échec, avec le journal des gestes.
 */
import { spawn, spawnSync } from 'node:child_process';
import { closeSync, ftruncateSync, mkdirSync, mkdtempSync, openSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { buildSync } from 'esbuild';

const here = dirname(fileURLToPath(import.meta.url));
const rounds = Number(process.argv[2] ?? 10);
const DISK_BYTES = 700 * 1024 * 1024;

const notPlayed = (why) => {
  console.log(`Essai non joué : ${why}`);
  process.exit(2);
};
if (!Number.isInteger(rounds) || rounds < 1) notPlayed('le nombre de tours est un entier, 1 au moins.');
if (process.platform !== 'linux') notPlayed('il demande Linux.');
if (process.getuid() !== 0) notPlayed('il monte un disque d’essai, il faut les droits d’administration (root).');

const run = (command, ...args) => spawnSync(command, args, { encoding: 'utf8' });
const must = (command, ...args) => {
  const r = run(command, ...args);
  if (r.status !== 0) throw new Error(`${command} : ${(r.stderr || r.error?.message || '').trim()}`);
};

const work = mkdtempSync(join(tmpdir(), 'project-os-coupure-'));
const image = join(work, 'disque.img');
const disk = join(work, 'disque');
const sources = join(work, 'sources');
const journal = join(work, 'gestes.jsonl');
const bundle = join(here, '../../node_modules/.cache/essai-coupure/application.cjs');
const gestures = () => readFileSync(journal, 'utf8').split('\n').length;
let writer = null;
let mounted = false;
const mount = () => (must('mount', '-o', 'loop', image, disk), (mounted = true));
const unmount = () => (must('umount', disk), (mounted = false));
const clean = (keep) => {
  writer?.kill('SIGKILL');
  if (mounted) run('umount', '-l', disk);
  if (keep) console.log(`Dossier gardé : ${work}`);
  else rmSync(work, { recursive: true, force: true });
};
process.on('SIGINT', () => (clean(false), process.exit(130)));

let failed = 0;
try {
  mkdirSync(disk);
  mkdirSync(sources);
  writeFileSync(journal, '');
  const fd = openSync(image, 'w');
  ftruncateSync(fd, DISK_BYTES);
  closeSync(fd);
  try {
    must('mkfs.ext4', '-q', '-F', image);
    mount();
    unmount();
  } catch (e) {
    clean(false);
    notPlayed(`le disque d’essai ne se monte pas ici (${e.message}).`);
  }
  buildSync({ entryPoints: [join(here, 'application.ts')], outfile: bundle, bundle: true, platform: 'node', format: 'cjs', external: ['better-sqlite3-multiple-ciphers'], logLevel: 'error' });

  for (let round = 1; round <= rounds; round++) {
    mount();
    const before = gestures();
    writer = spawn(process.execPath, [join(here, 'ecrire.cjs'), bundle, disk, journal, String(round), sources], { stdio: 'ignore' });
    const ended = new Promise((done) => writer.once('exit', done));
    for (let i = 0; i < 600 && gestures() === before; i++) await wait(50);
    if (gestures() === before) throw new Error('L’application ne s’est pas ouverte en 30 secondes.');
    await wait(20 + Math.random() * 2000);
    writer.kill('SIGSTOP');
    must('cp', '--sparse=always', image, `${image}.coupe`);
    writer.kill('SIGKILL');
    await ended;
    writer = null;
    unmount();
    renameSync(`${image}.coupe`, image);
    mount();
    const seen = spawnSync(process.execPath, [join(here, 'verifier.cjs'), bundle, disk, journal], { encoding: 'utf8', timeout: 120_000 });
    console.log(`Tour ${round} : ${(seen.stdout || seen.stderr || 'la vérification n’a rien rendu').trim()}`);
    if (seen.status !== 0) failed++;
    unmount();
  }
} catch (e) {
  console.error(e.message);
  failed++;
}
clean(failed > 0);
console.log(failed === 0 ? `${rounds} coupures, aucune perte.` : 'Des pertes, ou un essai interrompu : voir ci-dessus.');
process.exit(failed === 0 ? 0 : 1);
