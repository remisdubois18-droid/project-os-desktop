/**
 * Point de synchronisation — règles pures (relance 2 de la mission 2 de K, M2R1-K-2 à M2R1-K-4) : adresse du point
 * (http seulement vers un littéral de boucle locale, message propre), limiteur purgé, adresse réellement liée, compteur
 * local contrôlé par `receive`.
 */
import { describe, expect, it } from 'vitest';
import { checkPointEndpoint, plainLocalhostTarget, POINT_HTTPS_REQUIRED } from '../../src/backend/modules/sync/service';
import { checkBoundAddress, pruneFailures } from '../../src/backend/sync-server/server';
import { receive, tick } from '../../src/core/sync';

describe('adresse du point', () => {
  it('http seulement vers localhost, 127.x.x.x ou [::1] ; jamais un nom *.localhost ; message propre au point', () => {
    for (const ok of ['http://localhost:4000', 'http://127.0.0.1:9', 'http://[::1]:8080', 'https://point.exemple', 'https://point-equipe.localhost']) {
      expect(checkPointEndpoint(ok).ok, ok).toBe(true);
    }
    for (const ko of ['http://point-equipe.localhost:4000', 'http://serveur.exemple', 'http://192.0.2.2:80']) {
      const c = checkPointEndpoint(ko);
      expect(c.ok, ko).toBe(false);
      expect(c.problems).toEqual([POINT_HTTPS_REQUIRED]);
      expect(c.problems.join(' ')).not.toMatch(/cochez/);
    }
    expect(checkPointEndpoint('http://point-equipe.localhost').loopback).toBe(false);
  });

  it('règle unique « ce poste » (M2R2-K-5, M2R2-K-1) : motif 127 ancré, nom qui commence par 127 hors du poste', () => {
    for (const ko of ['http://127.evil.exemple:4000', 'http://127.0.0.1.nip.io:4000', 'http://127.0.0.1.exemple', 'http://localhost.exemple:9']) {
      const c = checkPointEndpoint(ko);
      expect(c.ok, ko).toBe(false);
      expect(c.loopback, ko).toBe(false);
      expect(c.problems, ko).toEqual([POINT_HTTPS_REQUIRED]);
    }
    expect(checkPointEndpoint('http://127.8.9.10:4000').ok).toBe(true);
  });

  it('localhost en clair (M2R2-K-2) : contacté par 127.0.0.1, en-tête Host inchangé ; aucun autre cas', () => {
    expect(plainLocalhostTarget('http://LOCALHOST:4000/v1/health')).toEqual({ host: '127.0.0.1', port: 4000, path: '/v1/health', hostHeader: 'localhost:4000' });
    expect(plainLocalhostTarget('http://localhost/v1/health')).toMatchObject({ host: '127.0.0.1', port: 80, hostHeader: 'localhost' });
    for (const other of ['https://localhost:4000/v1/health', 'http://127.0.0.1:4000/v1/health', 'http://[::1]:4000/', 'http://point.localhost:4000/', 'illisible']) {
      expect(plainLocalhostTarget(other), other).toBeNull();
    }
  });
});

describe('processus du point', () => {
  it('limiteur purgé : une adresse sans échec récent est retirée', () => {
    const failures = new Map<string, number[]>([
      ['a', [0, 10]],
      ['b', [0, 70_000]],
    ]);
    pruneFailures(failures, 80_000, 60_000);
    expect([...failures.entries()]).toEqual([['b', [70_000]]]);
  });

  it('adresse réellement liée : hors boucle locale sans TLS refusée', () => {
    expect(checkBoundAddress('127.0.0.1', false)).toBeNull();
    expect(checkBoundAddress('::1', false)).toBeNull();
    expect(checkBoundAddress('::ffff:127.0.0.1', false)).toBeNull();
    expect(checkBoundAddress('192.0.2.2', false)).toMatch(/sans HTTPS refusée/);
    expect(checkBoundAddress('0.0.0.0', false)).toMatch(/sans HTTPS refusée/);
    expect(checkBoundAddress('192.0.2.2', true)).toBeNull();
  });
});

describe('horodatage', () => {
  it('receive contrôle aussi l’horloge locale (compteur, temps)', () => {
    const remote = { wall: 1000, counter: 0, node: 'b' };
    expect(() => receive({ wall: 0, counter: Number.NaN, node: 'a' }, remote, 1000)).toThrow(/Compteur invalide/);
    expect(() => receive({ wall: -1, counter: 0, node: 'a' }, remote, 1000)).toThrow(/Temps physique invalide/);
    expect(() => tick({ wall: 0, counter: -1, node: 'a' }, 1000)).toThrow(/Compteur invalide/);
  });
});
