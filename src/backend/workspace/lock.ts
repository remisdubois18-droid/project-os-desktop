/**
 * Verrou d'ouverture d'un espace : empêche deux instances d'écrire en même temps.
 * Un verrou orphelin (processus disparu sur le même poste) est repris automatiquement. Un verrou posé par un autre
 * poste (espace sur un dossier réseau) n'est repris qu'après une confirmation explicite qui cite ce verrou tel qu'il a
 * été montré (poste et date) : écart EC-24, réponse A-6. La reprise est rendue à l'appelant pour être tracée.
 */
import { closeSync, openSync, readFileSync, rmSync, writeSync } from 'node:fs';
import { hostname } from 'node:os';
import { PosError } from '../../core/contracts/errors';

export interface LockInfo {
  pid: number;
  host: string;
  since: string;
  appVersion: string;
  /** Nom de la personne (profil) qui a ouvert l'espace ; absent des verrous posés avant l'écart EC-24. */
  user?: string;
}

/** Verrou d'un autre poste à reprendre : poste et date du verrou affiché à l'utilisateur, qui confirme. */
export interface LockTakeOver {
  host: string;
  since: string;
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
  private constructor(
    private readonly path: string,
    /** Verrou d'un autre poste repris sur confirmation, sinon `null`. */
    readonly takenOver: LockInfo | null,
  ) {}

  static acquire(path: string, appVersion: string, now: string, opts: { user?: string; takeOver?: LockTakeOver } = {}): WorkspaceLock {
    const info: LockInfo = { pid: process.pid, host: hostname(), since: now, appVersion, ...(opts.user ? { user: opts.user } : {}) };
    let takenOver: LockInfo | null = null;
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const fd = openSync(path, 'wx');
        writeSync(fd, JSON.stringify(info));
        closeSync(fd);
        return new WorkspaceLock(path, takenOver);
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
          const current = existing!;
          const otherHost = current.host !== info.host;
          const confirmed = otherHost && opts.takeOver !== undefined && opts.takeOver.host === current.host && opts.takeOver.since === current.since;
          if (!confirmed) {
            const by = current.user ? ` par « ${current.user} »` : '';
            throw new PosError(
              'WORKSPACE_LOCKED',
              !otherHost
                ? 'Cet espace est déjà ouvert par une autre fenêtre ou instance du logiciel.'
                : opts.takeOver
                  ? `Le verrou de l’espace a changé depuis son affichage : il est maintenant posé par le poste « ${current.host} »${by}. Rien n’a été repris.`
                  : `Cet espace est ouvert sur le poste « ${current.host} »${by}.`,
              { host: current.host, since: current.since, user: current.user ?? null, otherHost },
            );
          }
          takenOver = current;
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
