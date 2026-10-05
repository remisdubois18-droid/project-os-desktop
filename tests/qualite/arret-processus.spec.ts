/**
 * Chantier Q — garde de l'aide d'arrêt des processus lancés par Q (`arreterProcessus`, MC38-Q-4, MC55-Q-5, MC56-Q-2) :
 * enfants contrôlés (Node seul, aucune application, aucun trousseau). A : enfant vivant, arrêté et attendu, sans
 * attendre le secours (MC57-Q-1) ; B : enfant déjà sorti, retour immédiat ; C : enfant qui ignore SIGTERM, arrêté par le
 * SIGKILL de secours (sous Windows, `kill()` termine le processus sans signal interceptable : seule la fin est
 * vérifiée) ; D : enfant déjà terminé par un signal, retour immédiat (MC57-Q-2). E : point de synchronisation qui ne
 * démarre pas : `startPoint` rejette et le processus n'existe plus (MC56-Q-1, MC57-Q-3).
 */
import { expect, test } from '@playwright/test';
import { spawn, type ChildProcess } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { arreterProcessus, sandbox, startPoint } from './aides';

/** Enfants lancés par ce fichier : arrêtés de force à la fin de chaque essai, même en échec (aucun orphelin). */
const lances: ChildProcess[] = [];
test.afterEach(() => {
  for (const proc of lances.splice(0)) if (proc.exitCode === null && proc.signalCode === null) proc.kill('SIGKILL');
});

function enfant(code: string): Promise<ChildProcess> {
  const proc = spawn(process.execPath, ['-e', code], { stdio: ['ignore', 'pipe', 'ignore'] });
  lances.push(proc);
  // Prêt quand l'enfant l'écrit (gestionnaires installés), jamais après un délai fixe.
  return new Promise((res, rej) => {
    proc.stdout!.once('data', () => res(proc));
    proc.once('error', rej);
  });
}

const ATTENTE = "process.stdout.write('pret'); setInterval(() => {}, 1000);";

test('A : enfant vivant arrêté puis attendu', async () => {
  const proc = await enfant(ATTENTE);
  const debut = Date.now();
  await arreterProcessus(proc);
  expect(proc.exitCode !== null || proc.signalCode !== null).toBe(true);
  // Arrêté par l'arrêt ordinaire, bien avant le secours de 10 s (MC57-Q-1).
  expect(Date.now() - debut).toBeLessThan(5_000);
});

test('B : enfant déjà sorti : retour immédiat', async () => {
  // Délai court : une garde défaillante attendrait une fin déjà passée ; l'échec doit le dire vite (MC59-Q-1).
  test.setTimeout(15_000);
  const proc = await enfant("process.stdout.write('pret'); setTimeout(() => process.exit(0), 50);");
  await new Promise((r) => proc.once('exit', r));
  const debut = Date.now();
  await arreterProcessus(proc);
  expect(Date.now() - debut).toBeLessThan(1_000);
  expect(proc.exitCode).toBe(0);
});

test('C : enfant qui ignore SIGTERM : arrêté par le SIGKILL de secours', async () => {
  test.setTimeout(60_000);
  const proc = await enfant("process.on('SIGTERM', () => {}); " + ATTENTE);
  const debut = Date.now();
  await arreterProcessus(proc);
  const duree = Date.now() - debut;
  expect(proc.exitCode !== null || proc.signalCode !== null).toBe(true);
  if (process.platform !== 'win32') {
    expect(proc.signalCode).toBe('SIGKILL');
    expect(duree).toBeGreaterThanOrEqual(9_500);
  }
  expect(duree).toBeLessThan(20_000);
});

test('D : enfant déjà terminé par un signal : retour immédiat', async () => {
  // Délai court, comme B (MC59-Q-1).
  test.setTimeout(15_000);
  const proc = await enfant(ATTENTE);
  const fin = new Promise((r) => proc.once('exit', r));
  proc.kill('SIGKILL');
  await fin;
  expect(proc.signalCode).toBe('SIGKILL');
  expect(proc.exitCode).toBeNull();
  const debut = Date.now();
  await arreterProcessus(proc);
  expect(Date.now() - debut).toBeLessThan(1_000);
});

/** Vrai si un processus de ce numéro existe encore (signal 0 : aucun effet). */
function existe(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

test('E : point qui ne démarre pas : startPoint rejette après avoir arrêté son processus', async () => {
  test.setTimeout(90_000);
  const s = sandbox();
  const dossier = join(s.root, 'point');
  mkdirSync(dossier, { recursive: true });
  const numero = join(s.root, 'numero-du-point');
  // Module chargé par `--require` dans le seul processus `point.cjs` : il écrit son numéro puis bloque le fil
  // principal avant `main`, donc jamais de `LISTENING` (méthode de la sonde du relecteur, MC57-Q-3 ; ni `src/` ni
  // `aides.ts` modifiés).
  const crochet = join(s.root, 'crochet.cjs');
  writeFileSync(
    crochet,
    `if (/point\\.cjs$/.test(process.argv[1] || '')) {
  require('node:fs').writeFileSync(${JSON.stringify(numero)}, String(process.pid));
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 120000);
}
`,
  );
  const avant = process.env.NODE_OPTIONS;
  process.env.NODE_OPTIONS = `${avant ? `${avant} ` : ''}--require ${JSON.stringify(crochet)}`;
  let pid = 0;
  try {
    await expect(startPoint(dossier, join(s.root, 'archive-absente.zip'))).rejects.toThrow('point non démarré');
  } finally {
    if (avant === undefined) delete process.env.NODE_OPTIONS;
    else process.env.NODE_OPTIONS = avant;
    pid = Number(readFileSync(numero, 'utf8'));
  }
  expect(pid).toBeGreaterThan(0);
  const vivant = existe(pid);
  // Nettoyage par numéro si la garde échoue (aucun orphelin).
  if (vivant) process.kill(pid, 'SIGKILL');
  expect(vivant).toBe(false);
});
