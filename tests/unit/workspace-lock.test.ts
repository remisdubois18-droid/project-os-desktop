/**
 * Écart EC-24 (réponse A-6) : verrou nonce d'ouverture d'un espace. Verrou orphelin du même poste repris comme avant ;
 * verrou d'un autre poste repris seulement sur confirmation qui cite ce verrou (poste et date), jamais s'il a changé ;
 * instance vivante du même poste jamais reprise ; chemins réseau reconnus sans rien refuser.
 */
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { hostname, tmpdir, uptime } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { WorkspaceLock } from '../../src/backend/workspace/lock';
import { isNetworkDirectory, isUncPath } from '../../src/backend/workspace/network';

let dir: string;
let path: string;
const NOW = '2026-09-27T08:00:00.000Z';
const foreign = { nonce: '01234567-89ab-cdef-0123-456789abcdef', pid: 4242, host: 'poste-bureau-2', since: '2026-09-26T17:30:00.000Z', appVersion: '0.4.0', user: 'Camille' };

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'pos-lock-'));
  path = join(dir, '.project-os.lock');
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

function modernLock(info: typeof foreign | Omit<typeof foreign, 'user'>): void {
  mkdirSync(path);
  writeFileSync(join(path, `${info.nonce}.json`), JSON.stringify(info));
}
const readOwner = () => JSON.parse(readFileSync(join(path, readdirSync(path)[0]!), 'utf8'));


describe('verrou d’un autre poste (EC-24)', () => {
  it('refusé sans confirmation, avec poste, personne et date ; rien n’est modifié', () => {
    modernLock(foreign);
    let error: unknown;
    try {
      WorkspaceLock.acquire(path, '0.5.0', NOW, { user: 'Alex' });
    } catch (e) {
      error = e;
    }
    expect(error).toMatchObject({
      code: 'WORKSPACE_LOCKED',
      message: 'Cet Espace de travail est ouvert sur un autre poste par « Camille ».', // FDP-15 : jamais le nom de l'ordinateur (verrou ancien : nom du profil)
      details: { host: 'poste-bureau-2', since: foreign.since, user: 'Camille', otherHost: true },
    });
    expect(readOwner()).toEqual(foreign);
  });

  it('repris sur confirmation qui cite le verrou affiché ; le nouveau verrou porte ce poste et cette personne', () => {
    modernLock(foreign);
    const lock = WorkspaceLock.acquire(path, '0.5.0', NOW, { user: 'Alex', takeOver: { host: foreign.host, since: foreign.since } });
    expect(lock.takenOver).toEqual(foreign);
    expect(readOwner()).toMatchObject({ host: hostname(), user: 'Alex', since: NOW, pid: process.pid });
    lock.release();
    expect(existsSync(path)).toBe(false);
  });

  it('jamais repris si le verrou a changé depuis son affichage (autre date ou autre poste)', () => {
    modernLock({ ...foreign, since: '2026-09-27T07:59:00.000Z' });
    expect(() => WorkspaceLock.acquire(path, '0.5.0', NOW, { takeOver: { host: foreign.host, since: foreign.since } })).toThrow(
      /Le verrou de l’Espace de travail a changé depuis son affichage : il est maintenant posé sur un autre poste, par « Camille »\. Rien n’a été repris\./,
    );
    expect(() => WorkspaceLock.acquire(path, '0.5.0', NOW, { takeOver: { host: 'autre', since: '2026-09-27T07:59:00.000Z' } })).toThrow(/a changé/);
    expect(readOwner().since).toBe('2026-09-27T07:59:00.000Z');
  });

  it('verrou nonce sans personne : message sans nom, reprise possible', () => {
    const { user: _u, ...old } = foreign;
    modernLock(old);
    expect(() => WorkspaceLock.acquire(path, '0.5.0', NOW)).toThrow('Cet Espace de travail est ouvert sur un autre poste.');
    expect(WorkspaceLock.acquire(path, '0.5.0', NOW, { takeOver: { host: old.host, since: old.since } }).takenOver).toEqual(old);
  });
});

describe('verrou nonce du même poste', () => {
  it('orphelin (processus disparu) repris automatiquement, sans reprise tracée', () => {
    modernLock({ ...foreign, host: hostname(), pid: 2 ** 22 + 12345 });
    const lock = WorkspaceLock.acquire(path, '0.5.0', NOW);
    expect(lock.takenOver).toBeNull();
    lock.release();
  });

  it('numéro vivant sans repère (ancien verrou) : refusé sans confirmation, repris après confirmation (DATA-N02)', () => {
    const live = { ...foreign, host: hostname(), pid: process.ppid };
    modernLock(live);
    let error: unknown;
    try {
      WorkspaceLock.acquire(path, '0.5.0', NOW);
    } catch (e) {
      error = e;
    }
    expect(error).toMatchObject({
      code: 'WORKSPACE_LOCKED',
      message: 'Cet Espace de travail est déjà ouvert par une autre fenêtre ou instance du logiciel.',
      details: { otherHost: false, canTakeOver: true, host: hostname(), since: live.since },
    });
    expect(() => WorkspaceLock.acquire(path, '0.5.0', NOW, { takeOver: { host: live.host, since: '2026-01-01T00:00:00.000Z' } })).toThrow(
      'Le verrou de l’Espace de travail a changé depuis son affichage. Rien n’a été repris.',
    );
    const lock = WorkspaceLock.acquire(path, '0.5.0', NOW, { takeOver: { host: live.host, since: live.since } });
    expect(lock.takenOver).toEqual(live);
    lock.release();
  });

  it('verrou d’une session du système antérieure (uptime plus grand que l’actuel) : repris sans question, même si son numéro est vivant (DATA-N02)', () => {
    modernLock({ ...foreign, host: hostname(), pid: process.ppid, uptimeAt: uptime() + 3600 } as typeof foreign);
    const lock = WorkspaceLock.acquire(path, '0.5.0', NOW);
    expect(lock.takenOver).toBeNull();
    expect(readOwner()).toMatchObject({ pid: process.pid, uptimeAt: expect.any(Number) });
    lock.release();
  });

  it.runIf(process.platform === 'linux')('autre identifiant de démarrage du système : repris sans question', () => {
    modernLock({ ...foreign, host: hostname(), pid: process.ppid, uptimeAt: 0, bootId: '00000000-0000-0000-0000-000000000000' } as typeof foreign);
    const lock = WorkspaceLock.acquire(path, '0.5.0', NOW);
    expect(lock.takenOver).toBeNull();
    expect(readOwner().bootId).toBe(readFileSync('/proc/sys/kernel/random/boot_id', 'utf8').trim());
    lock.release();
  });

  it.runIf(process.platform === 'linux')('processus prouvé vivant : jamais libéré, même si le verrou semble d’un autre démarrage (heure du poste changée)', () => {
    const start = readFileSync(`/proc/${process.ppid}/stat`, 'utf8');
    const procStart = start.slice(start.lastIndexOf(')') + 2).split(' ')[19]!;
    const live = { ...foreign, host: hostname(), pid: process.ppid, uptimeAt: uptime() + 3600, bootId: 'x', procStart };
    modernLock(live as typeof foreign);
    expect(() => WorkspaceLock.acquire(path, '0.5.0', NOW)).toThrow('Cet Espace de travail est déjà ouvert');
    expect(readOwner()).toEqual(live);
  });

  it.runIf(process.platform === 'linux')('numéro réattribué à un autre programme (heure de lancement différente) : repris sans question', () => {
    modernLock({ ...foreign, host: hostname(), pid: process.ppid, uptimeAt: 0, procStart: '1' } as typeof foreign);
    const lock = WorkspaceLock.acquire(path, '0.5.0', NOW);
    expect(lock.takenOver).toBeNull();
    lock.release();
  });

  it.runIf(process.platform === 'linux')('instance réellement en cours (même numéro, même heure de lancement) : jamais reprise, même avec une confirmation', () => {
    const start = readFileSync(`/proc/${process.ppid}/stat`, 'utf8');
    const procStart = start.slice(start.lastIndexOf(')') + 2).split(' ')[19]!;
    const live = { ...foreign, host: hostname(), pid: process.ppid, uptimeAt: 0, procStart };
    modernLock(live as typeof foreign);
    let error: unknown;
    try {
      WorkspaceLock.acquire(path, '0.5.0', NOW, { takeOver: { host: live.host, since: live.since } });
    } catch (e) {
      error = e;
    }
    expect(error).toMatchObject({ message: 'Cet Espace de travail est déjà ouvert par une autre fenêtre ou instance du logiciel.', details: { canTakeOver: false } });
    expect(readOwner()).toEqual(live);
  });

  it('verrou de ce processus même : jamais repris, même avec une confirmation', () => {
    const own = WorkspaceLock.acquire(path, '0.5.0', NOW);
    const info = readOwner();
    expect(() => WorkspaceLock.acquire(path, '0.5.0', NOW, { takeOver: { host: info.host, since: info.since } })).toThrow(/déjà ouvert par une autre fenêtre/);
    own.release();
  });

  it('verrou illisible : conservé, reprise automatique refusée', () => {
    writeFileSync(path, '{pas du json');
    expect(() => WorkspaceLock.acquire(path, '0.5.0', NOW)).toThrow(/incomplet ou illisible/);
    expect(readFileSync(path, 'utf8')).toBe('{pas du json');
  });
});

describe('dossier réseau (signalé, jamais refusé)', () => {
  it('chemins UNC reconnus ; chemins locaux et chemins de périphérique non', () => {
    expect(isUncPath('\\\\serveur\\partage\\Espace')).toBe(true);
    expect(isUncPath('//serveur/partage/Espace')).toBe(true);
    expect(isUncPath('C:\\Users\\moi\\Espace')).toBe(false);
    expect(isUncPath('/home/moi/Espace')).toBe(false);
    expect(isUncPath('\\\\?\\C:\\Espace')).toBe(false);
    expect(isUncPath('\\\\serveur')).toBe(false);
    expect(isNetworkDirectory('\\\\serveur\\partage\\Espace', 'win32')).toBe(true);
  });

  it('dossier local : non signalé ; dossier absent : non signalé, sans exception', () => {
    expect(isNetworkDirectory(dir)).toBe(false);
    expect(isNetworkDirectory(join(dir, 'absent'))).toBe(false);
  });
});
