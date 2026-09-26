/**
 * Verrou d'ouverture d'un espace : empêche deux instances d'écrire en même temps.
 * Un verrou orphelin (processus disparu sur le même poste) est repris automatiquement.
 */
import { closeSync, openSync, readFileSync, rmSync, writeSync } from 'node:fs';
import { hostname } from 'node:os';
import { PosError } from '../../core/contracts/errors';

interface LockInfo {
  pid: number;
  host: string;
  since: string;
  appVersion: string;
}

function processAlive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (e) {
    return (e as NodeJS.ErrnoException).code === 'EPERM';
  }
}

export class WorkspaceLock {
  private constructor(private readonly path: string) {}

  static acquire(path: string, appVersion: string, now: string): WorkspaceLock {
    const info: LockInfo = { pid: process.pid, host: hostname(), since: now, appVersion };
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const fd = openSync(path, 'wx');
        writeSync(fd, JSON.stringify(info));
        closeSync(fd);
        return new WorkspaceLock(path);
      } catch (e) {
        if ((e as NodeJS.ErrnoException).code !== 'EEXIST') throw e;
        let existing: LockInfo | null = null;
        try {
          existing = JSON.parse(readFileSync(path, 'utf8')) as LockInfo;
        } catch {
          existing = null; // verrou illisible : considéré comme orphelin
        }
        const stale =
          !existing ||
          (existing.host === info.host && (existing.pid === process.pid || !processAlive(existing.pid)));
        if (!stale) {
          throw new PosError(
            'WORKSPACE_LOCKED',
            existing!.host === info.host
              ? 'Cet espace est déjà ouvert par une autre fenêtre ou instance du logiciel.'
              : `Cet espace est ouvert sur le poste « ${existing!.host} ».`,
            { host: existing!.host, since: existing!.since },
          );
        }
        rmSync(path, { force: true });
      }
    }
    throw new PosError('WORKSPACE_LOCKED', 'Impossible de verrouiller l’espace.');
  }

  release(): void {
    rmSync(this.path, { force: true });
  }
}
