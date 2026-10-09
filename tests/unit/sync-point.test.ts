/**
 * Point de synchronisation — règles pures (relance 2 de la mission 2 de K, M2R1-K-2 à M2R1-K-4) : adresse du point
 * (http seulement vers un littéral de boucle locale, message propre), limiteur purgé, adresse réellement liée, compteur
 * local contrôlé par `receive`.
 */
import { describe, expect, it } from 'vitest';
import { checkPointEndpoint, plainLocalhostTarget, POINT_HTTPS_REQUIRED } from '../../src/backend/modules/sync/service';
import { classifyAddress } from '../../src/core/extensions/addresses';
import { checkBoundAddress, checkServerOptions, listenHost, pruneFailures } from '../../src/backend/sync-server/server';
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

  it('boucle locale en clair (M2R2-K-2, étendue aux littéraux au lot transport-flux) : localhost par 127.0.0.1, littéraux tels quels, en-tête Host inchangé ; aucun autre cas', () => {
    expect(plainLocalhostTarget('http://LOCALHOST:4000/v1/health')).toEqual({ host: '127.0.0.1', port: 4000, path: '/v1/health', hostHeader: 'localhost:4000' });
    expect(plainLocalhostTarget('http://localhost/v1/health')).toMatchObject({ host: '127.0.0.1', port: 80, hostHeader: 'localhost' });
    // Littéraux de boucle (même règle `isLoopbackHost` que `checkPointEndpoint`) : adresse écrite, `Host` saisi.
    expect(plainLocalhostTarget('http://127.0.0.1:4000/v1/health')).toEqual({ host: '127.0.0.1', port: 4000, path: '/v1/health', hostHeader: '127.0.0.1:4000' });
    expect(plainLocalhostTarget('http://[::1]:4000/')).toEqual({ host: '::1', port: 4000, path: '/', hostHeader: '[::1]:4000' });
    for (const other of ['https://localhost:4000/v1/health', 'https://127.0.0.1:4000/v1/health', 'http://point.localhost:4000/', 'http://192.0.2.2:4000/', 'illisible']) {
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

  it('M2R4-K-1 (essai Y2) : sans TLS, adresse liée acceptée si et seulement si addresses.ts la classe « loopback »', () => {
    for (const x of ['10.0.0.1', '192.168.1.10', '8.8.8.8', 'fe80::1', 'fd00::1', '169.254.169.254', '100.64.0.1']) {
      expect(checkBoundAddress(x, false), x).toMatch(/sans HTTPS refusée/);
    }
    const addresses = ['127.0.0.1', '127.0.0.2', '127.255.255.254', '::1', '0:0:0:0:0:0:0:1', '::ffff:127.0.0.1', '::ffff:7f00:1', '0.0.0.0', '::', '10.0.0.1', '172.16.0.1', '192.168.1.10', '100.64.0.1', '169.254.169.254', 'fe80::1', 'fe80::1%eth0', 'fd00::1', '8.8.8.8', '2a00:1450::1', '192.0.2.2', '::ffff:192.0.2.2', '::ffff:10.0.0.1', 'localhost', '', '127.0.0.1%lo'];
    for (const x of addresses) {
      expect(checkBoundAddress(x, false) === null, x).toBe(classifyAddress(x) === 'loopback');
      expect(checkBoundAddress(x, true), x).toBeNull();
    }
    for (const x of ['127.0.0.1', '::1', '0:0:0:0:0:0:0:1', '::ffff:7f00:1']) expect(checkBoundAddress(x, false), x).toBeNull();
  });

  it('M2R4-K-2 : sans TLS, localhost → 127.0.0.1, [::1] → ::1 ; tout hôte qui n’est ni localhost ni une adresse IP littérale refusé avant l’écoute', () => {
    expect(listenHost('LocalHost', false)).toBe('127.0.0.1');
    expect(listenHost('[::1]', false)).toBe('::1');
    // Sous TLS aussi (M2R5-K-2) ; `localhost` sous TLS reste un nom (certificat au nom de l'hôte).
    expect(listenHost('[::1]', true)).toBe('::1');
    expect(listenHost('[2001:db8::1]', true)).toBe('2001:db8::1');
    expect(listenHost('localhost', true)).toBe('localhost');
    // M2R6-K-1 : contenu vide jamais retiré ; hôte vide ou crochets mal formés refusés, avec ou sans TLS.
    expect(listenHost('[]', true)).toBe('[]');
    // M2R7-K-1 (mission 3) : entre crochets, seule une adresse IPv6 ; `[0]` (sinon toutes les interfaces), `[127.0.0.1]`,
    // `[localhost]` restent tels quels et sont refusés.
    for (const host of ['[0]', '[127.0.0.1]', '[localhost]', '[0.0.0.0]']) expect(listenHost(host, true), host).toBe(host);
    expect(listenHost('[::]', true)).toBe('::');
    for (const host of ['[]', '[::1', '::1]', '[ ]', '', '[0]', '[127.0.0.1]', '[localhost]']) {
      for (const tls of [false, true]) {
        expect(() => checkServerOptions({ token: 'jeton-du-point-0123456789-abcdef', host, ...(tls ? { tls: { cert: 'c', key: 'k' } } : {}) }), `${host} ${tls}`).toThrow(/hôte vide ou crochets mal formés|adresse IP de ce poste/);
      }
    }
    expect(listenHost('127.0.0.1', false)).toBe('127.0.0.1');
    const token = 'jeton-du-point-0123456789-abcdef';
    for (const host of ['localhost', '127.0.0.1', '127.8.9.10', '::1', '[::1]']) expect(() => checkServerOptions({ token, host }), host).not.toThrow();
    for (const host of ['127.300.0.1', '127.0.0.08']) {
      expect(() => checkServerOptions({ token, host }), host).toThrow(/ni une adresse IP|adresse IP de ce poste écrite en chiffres/);
      expect(() => checkServerOptions({ token, host, tls: { cert: 'c', key: 'k' } }), host).not.toThrow();
    }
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
