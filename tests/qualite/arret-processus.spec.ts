/**
 * Chantier Q — garde de l'aide d'arrêt des processus lancés par Q (`arreterProcessus`, MC38-Q-4, MC55-Q-5, MC56-Q-2) :
 * enfants contrôlés (Node seul, aucune application, aucun trousseau). A : enfant vivant, arrêté et attendu ; B : enfant
 * déjà sorti, retour immédiat ; C : enfant qui ignore SIGTERM, arrêté par le SIGKILL de secours (sous Windows, `kill()`
 * termine le processus sans signal interceptable : seule la fin est vérifiée).
 */
import { expect, test } from '@playwright/test';
import { spawn, type ChildProcess } from 'node:child_process';
import { arreterProcessus } from './aides';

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
  await arreterProcessus(proc);
  expect(proc.exitCode !== null || proc.signalCode !== null).toBe(true);
});

test('B : enfant déjà sorti : retour immédiat', async () => {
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
