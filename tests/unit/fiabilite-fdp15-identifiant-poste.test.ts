/**
 * FDP-15 (audit du 21/12/2026, chantier Fiabilité des données ; choix du propriétaire du 21/12/2026) — le verrou d'un espace ne
 * porte plus le nom de l'ordinateur, mais un identifiant de poste jamais montré. Relecture : le dossier des réglages suit le compte
 * (profil itinérant) ; l'identifiant est donc l'empreinte d'un secret gardé là ET du nom de l'ordinateur : deux ordinateurs du même
 * agent n'ont jamais le même identifiant, et un verrou vivant de l'un n'est jamais repris sans question par l'autre.
 */
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { hostname, tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { removeTreeSync } from '../../src/backend/util/files';
import { STATION_ID_FILE, stationIdIn, WorkspaceLock } from '../../src/backend/workspace/lock';

const dirs: string[] = [];
afterEach(() => {
  for (const d of dirs.splice(0)) removeTreeSync(d);
});
const dir = () => {
  const d = mkdtempSync(join(tmpdir(), 'pos-fdp15-'));
  dirs.push(d);
  return d;
};
const NOW = '2026-12-21T10:00:00.000Z';

describe('FDP-15 — identifiant de poste', () => {
  it('stable pour un même ordinateur ; différent sur un autre ordinateur avec le même dossier de réglages (profil itinérant)', () => {
    const settings = dir();
    const here = stationIdIn(settings, 'PC-COMPTA-01');
    expect(here).toMatch(/^poste-[a-f0-9]{32}$/);
    expect(stationIdIn(settings, 'PC-COMPTA-01')).toBe(here);
    expect(stationIdIn(settings, 'PC-ACCUEIL-07')).not.toBe(here);
    // Le nom de l'ordinateur n'est écrit nulle part.
    expect(readFileSync(join(settings, STATION_ID_FILE), 'utf8')).not.toContain('PC-COMPTA');
    expect(readdirSync(settings)).toEqual([STATION_ID_FILE]);
  });

  it('fichier abîmé : remplacé par un secret neuf, lisible ensuite', () => {
    const settings = dir();
    writeFileSync(join(settings, STATION_ID_FILE), '{"id":');
    const id = stationIdIn(settings, 'PC-1');
    expect(stationIdIn(settings, 'PC-1')).toBe(id);
    expect(readdirSync(settings)).toEqual([STATION_ID_FILE]);
  });

  it('verrou vivant au même secret mais d’un autre ordinateur : « autre poste », refus sans confirmation', () => {
    const settings = dir();
    const ws = dir();
    const path = join(ws, '.project-os.lock');
    const nonce = '01234567-89ab-cdef-0123-456789abcdef';
    // Poste 1 du même agent : même dossier de réglages (itinérant), autre ordinateur ; numéro de processus inconnu ici.
    mkdirSync(path);
    writeFileSync(join(path, `${nonce}.json`), JSON.stringify({ nonce, pid: 2 ** 22 + 99, host: stationIdIn(settings, 'PC-1'), since: NOW, appVersion: '0.9.2', user: 'agent', account: true }));
    expect(() => WorkspaceLock.acquire(path, '0.9.2', NOW, { user: 'agent', account: true, station: stationIdIn(settings, 'PC-2') })).toThrow(
      'Cet Espace de travail est ouvert sur un autre poste par le compte « agent ».',
    );
  });

  it('verrou de ce poste (même identifiant) resté après un arrêt brutal : repris sans question ; verrou ancien au nom de l’ordinateur : aussi « ce poste »', () => {
    const settings = dir();
    const station = stationIdIn(settings);
    for (const host of [station, hostname()]) {
      const ws = dir();
      const path = join(ws, '.project-os.lock');
      const nonce = '01234567-89ab-cdef-0123-456789abcdef';
      mkdirSync(path);
      writeFileSync(join(path, `${nonce}.json`), JSON.stringify({ nonce, pid: 2 ** 22 + 99, host, since: NOW, appVersion: '0.9.1', user: 'Camille' }));
      const lock = WorkspaceLock.acquire(path, '0.9.2', NOW, { user: 'agent', account: true, station });
      expect(lock.takenOver).toBeNull();
      lock.release();
    }
  });
});
