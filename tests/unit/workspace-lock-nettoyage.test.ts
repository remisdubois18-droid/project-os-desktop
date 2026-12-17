/**
 * Verrou d'espace (D-414) : quand l'ouverture échoue et que le dossier préparé `<verrou>.<nonce>.pending` ne peut pas être
 * retiré, une ligne est écrite au journal technique (code système seulement, ni chemin ni nom) et l'erreur d'origine reste
 * celle que voit l'appelant.
 */
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const etat = vi.hoisted(() => ({ refuserRmdir: false, journal: [] as unknown[] }));

vi.mock('node:fs', async (original) => {
  const fs = await original<typeof import('node:fs')>();
  return {
    ...fs,
    rmdirSync: (p: import('node:fs').PathLike, ...rest: unknown[]) => {
      if (etat.refuserRmdir && String(p).endsWith('.pending')) throw Object.assign(new Error(`EBUSY: ${String(p)}`), { code: 'EBUSY' });
      return (fs.rmdirSync as (...a: unknown[]) => void)(p, ...rest);
    },
  };
});
vi.mock('../../src/backend/app/tech-log', async (original) => {
  const mod = await original<typeof import('../../src/backend/app/tech-log')>();
  return { ...mod, logTech: (e: unknown) => { etat.journal.push(e); } };
});

const { WorkspaceLock } = await import('../../src/backend/workspace/lock');

let dir: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'lock-nettoyage-'));
  etat.journal.length = 0;
  etat.refuserRmdir = false;
});
afterEach(() => {
  etat.refuserRmdir = false;
  rmSync(dir, { recursive: true, force: true });
});

describe('verrou : dossier préparé impossible à retirer', () => {
  it('écrit LOCK_PENDING_LEFT au journal sans chemin, et garde le refus d’origine', () => {
    const path = join(dir, '.project-os.lock');
    const premier = WorkspaceLock.acquire(path, '0.9.1', '2026-12-17T10:00:00.000Z');
    etat.refuserRmdir = true;
    let erreur: unknown;
    try {
      WorkspaceLock.acquire(path, '0.9.1', '2026-12-17T10:00:01.000Z');
    } catch (e) {
      erreur = e;
    }
    expect((erreur as { code?: string }).code).toBe('WORKSPACE_LOCKED');
    expect(etat.journal).toEqual([{ code: 'LOCK_PENDING_LEFT', systemCode: 'EBUSY' }]);
    expect(JSON.stringify(etat.journal)).not.toContain(dir);
    etat.refuserRmdir = false;
    premier.release();
  });

  it('nettoyage réussi : rien au journal', () => {
    const path = join(dir, '.project-os.lock');
    const premier = WorkspaceLock.acquire(path, '0.9.1', '2026-12-17T10:00:00.000Z');
    expect(() => WorkspaceLock.acquire(path, '0.9.1', '2026-12-17T10:00:01.000Z')).toThrow();
    expect(etat.journal).toEqual([]);
    premier.release();
  });
});
