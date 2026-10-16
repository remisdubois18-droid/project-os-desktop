/**
 * `ownPointLock` (point-admin/lock.ts) : verrou écrit par le processus de ce pid, quels que soient son âge et la vie du
 * processus — jamais celui d'un autre processus (relecture du correctif du verrou après un démarrage lent, 2026-10-16).
 */
import { mkdtempSync, rmSync, utimesSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { heldPointLock, newLockNonce, ownPointLock, POINT_LOCK, STALE_MS, writePointLock } from '../../src/backend/point-admin/lock';

const dirs: string[] = [];
afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});
function dir(): string {
  const d = mkdtempSync(join(tmpdir(), 'pos-point-lock-'));
  dirs.push(d);
  return d;
}

describe('ownPointLock : verrou de ce processus seulement', () => {
  it('verrou d’un autre pid : rien ; du même pid : rendu', () => {
    const d = dir();
    const lock = { pid: process.pid, nonce: newLockNonce(), startedAt: new Date().toISOString() };
    writePointLock(d, lock);
    expect(ownPointLock(d, process.pid)).toEqual(lock);
    expect(ownPointLock(d, process.pid + 1)).toBeNull();
  });

  it('verrou du même pid au battement périmé : rendu (heldPointLock le jugerait non tenu)', () => {
    const d = dir();
    const lock = { pid: process.pid, nonce: newLockNonce(), startedAt: new Date().toISOString() };
    writePointLock(d, lock);
    const old = new Date(Date.now() - STALE_MS - 5_000);
    utimesSync(join(d, POINT_LOCK), old, old);
    expect(heldPointLock(d)).toBeNull();
    expect(ownPointLock(d, process.pid)).toEqual(lock);
  });

  it('verrou d’un processus mort : rendu pour son pid (nonce relu après un arrêt inattendu), jamais pour un autre', () => {
    const d = dir();
    const dead = 2 ** 22 + 12_345; // pid hors de la plage usuelle : processus absent
    const lock = { pid: dead, nonce: newLockNonce(), startedAt: new Date().toISOString() };
    writePointLock(d, lock);
    expect(heldPointLock(d)).toBeNull();
    expect(ownPointLock(d, dead)).toEqual(lock);
    expect(ownPointLock(d, process.pid)).toBeNull();
  });

  it('verrou absent ou illisible : rien', () => {
    expect(ownPointLock(dir(), process.pid)).toBeNull();
  });
});
