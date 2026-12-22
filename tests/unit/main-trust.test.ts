/**
 * SEC-A-1, SEC-A-3, SEC-A-6 et SEC-A-8 (CH-78) : confiance des origines du canal privilégié (page chargée,
 * permissions, IPC), borne de charge utile et relevé des options de lancement affaiblissantes. Logique pure,
 * sans Electron (`src/main/trust.ts`).
 */
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';
import { LOCAL_STT_MAX_WAV_BYTES } from '../../src/core/providers/localStt';
import {
  APP_WEAKENING_SWITCHES,
  devUrlOk,
  IPC_PARAMS_MAX_BYTES,
  isTrustedSender,
  measureIpcBytes,
  noNetworkProxy,
  packagedLaunchRefusal,
  pageRequestRefused,
  RECETTE_DEBUG_SWITCHES,
  weakeningSwitchesPresent,
} from '../../src/main/trust';
import { readFileSync } from 'node:fs';

const APP = 'app://project-os/index.html';
/** Fichier de l'interface elle-même, tel qu'il était ouvert avant SAP-11 : plus jamais de confiance. */
const interfaceFile = pathToFileURL(join(__dirname, '../../dist/renderer/index.html')).href;
/** Contexte « développement » (serveur Vite local) et « empaqueté » (aucune origine distante). */
const dev = { devOrigin: 'http://localhost:5173' };
const prod = { devOrigin: null };

describe('URL de développement (SEC-A-1)', () => {
  it('accepte http(s) sur une boucle locale avec un port explicite', () => {
    for (const u of ['http://localhost:5173', 'https://localhost:8443/chemin', 'http://127.0.0.1:5173', 'http://[::1]:5173']) {
      expect(devUrlOk(u), u).toBe(true);
    }
  });

  it('refuse toute autre origine : distant, suffixe trompeur, identifiant, autre protocole, port absent', () => {
    for (const u of [
      'https://good.dev.evil.fr:443',
      'http://localhost.evil.fr:5173',
      'http://127.0.0.1:5173.evil.fr',
      'http://dev:secret@localhost.evil.fr:5173',
      'http://localhost',
      'https://127.0.0.1',
      'file:///C:/app/index.html',
      'ftp://localhost:21',
      'pas une url',
      '',
    ]) {
      expect(devUrlOk(u), u).toBe(false);
    }
  });
});

describe('session sans réseau (SAP-10, V-21)', () => {
  it('installée : tout passe par un relais mort, boucle locale comprise ; en développement, seul le serveur local y échappe', () => {
    expect(noNetworkProxy(null)).toEqual({ mode: 'fixed_servers', proxyRules: 'socks5://127.0.0.1:9', proxyBypassRules: '<-loopback>' });
    expect(noNetworkProxy('http://localhost:5173').proxyBypassRules).toBe('<-loopback>;localhost:5173');
  });
});

describe('origine de confiance du canal privilégié (SEC-A-3)', () => {
  it('en développement : origine exacte du serveur local et de l’interface, jamais « file: »', () => {
    expect(isTrustedSender('http://localhost:5173/', dev)).toBe(true);
    expect(isTrustedSender('http://localhost:5173/page?q=1#x', dev)).toBe(true);
    expect(isTrustedSender(APP, dev)).toBe(true);
    for (const bad of [
      'https://good.dev.evil.fr',
      'http://localhost:5173.evil.fr',
      'http://localhost:5173.attaque.fr/page',
      'http://localhost:5174/',
      // Même début que l'origine de confiance, port différent : seule une comparaison exacte le refuse (mutation M01).
      'http://localhost:51730/',
      'http://localhost:51731/page',
      'https://localhost:5173/',
      interfaceFile,
      'file:///etc/passwd',
      'about:blank',
      'data:text/html,<b>x</b>',
      'pas une url',
      '',
    ]) {
      expect(isTrustedSender(bad, dev), bad).toBe(false);
    }
  });

  it('en empaqueté : l’origine exacte de l’interface, ni « file: » ni origine distante', () => {
    expect(isTrustedSender(APP, prod)).toBe(true);
    for (const bad of ['app://project-os.evil/', 'app://evil/index.html', 'app://x@project-os/', 'app://project-os:80/', 'app:project-os', 'apps://project-os/', interfaceFile]) expect(isTrustedSender(bad, prod), bad).toBe(false);
    expect(isTrustedSender('http://localhost:5173/', prod)).toBe(false);
    expect(isTrustedSender('https://anything.example/', prod)).toBe(false);
    expect(isTrustedSender('file:///etc/passwd', prod)).toBe(false);
  });
});

describe('borne de charge utile IPC (SEC-A-6)', () => {
  it('couvre la plus grande entrée contractuelle (audio décodé de la transcription locale)', () => {
    expect(IPC_PARAMS_MAX_BYTES).toBeGreaterThan(LOCAL_STT_MAX_WAV_BYTES);
  });

  it('mesure le JSON et les octets binaires (ArrayBuffer, vues), pas seulement le texte', () => {
    expect(measureIpcBytes({ method: 'x.y', params: { a: 1, b: 'texte' } })).toBeLessThan(1024);
    expect(measureIpcBytes({ s: 'é'.repeat(100) })).toBeGreaterThanOrEqual(200);
    const tenMb = 10 * 1024 * 1024;
    expect(measureIpcBytes({ wav: new Uint8Array(tenMb) })).toBeGreaterThanOrEqual(tenMb);
    expect(measureIpcBytes({ buf: new ArrayBuffer(2048) })).toBeGreaterThanOrEqual(2048);
    expect(measureIpcBytes({ v: new DataView(new ArrayBuffer(512)) })).toBeGreaterThanOrEqual(512);
    expect(measureIpcBytes('x')).toBe(1);
    expect(measureIpcBytes(null)).toBeGreaterThan(0);
  });

  it('mesure au-delà de la borne de l’appel (le refus se lit par comparaison)', () => {
    expect(measureIpcBytes({ s: 'x'.repeat(2000) })).toBeGreaterThan(1024);
    expect(measureIpcBytes({ wav: new Uint8Array(1500) })).toBeGreaterThan(1024);
  });

  it('borne la profondeur et survit aux structures cycliques', () => {
    let deep: unknown = { v: 1 };
    for (let i = 0; i < 200; i++) deep = { next: deep };
    expect(measureIpcBytes(deep)).toBe(Infinity);
    const cyclic: Record<string, unknown> = { a: 1 };
    cyclic.self = cyclic;
    expect(Number.isFinite(measureIpcBytes(cyclic))).toBe(true);
  });
});

describe('options de lancement affaiblissantes (SEC-A-8)', () => {
  it('relève bac à sable, protections de contenu et débogage — même liste que l’hôte des extensions', () => {
    const present = new Set(['no-sandbox', 'disable-web-security', 'remote-debugging-port', 'inspect', 'inspect-brk']);
    const found = weakeningSwitchesPresent((s) => present.has(s));
    expect(found).toEqual(expect.arrayContaining(['no-sandbox', 'disable-web-security', 'remote-debugging-port', 'inspect', 'inspect-brk']));
    // La liste de l'hôte des extensions est réutilisée, pas dupliquée.
    for (const s of ['no-sandbox', 'disable-site-isolation-trials', 'single-process']) {
      expect(APP_WEAKENING_SWITCHES).toContain(s);
    }
    expect(weakeningSwitchesPresent(() => false)).toEqual([]);
  });
});

describe('lancement de l’application installée avec des options affaiblissantes (SAP-04)', () => {
  it('refuse toute option affaiblissante, débogage distant compris, avec un message qui la nomme', () => {
    for (const s of APP_WEAKENING_SWITCHES) {
      const message = packagedLaunchRefusal([s], false);
      expect(message, s).toContain(`--${s}`);
      expect(message).toContain('ne démarre donc pas');
    }
    expect(packagedLaunchRefusal(['remote-debugging-port', 'no-sandbox'], false)).toContain('--remote-debugging-port, --no-sandbox');
    // Posée par Electron lui-même à chaque lancement (relevé sur le paquet Linux) : jamais refusée.
    expect(weakeningSwitchesPresent((s) => s === 'allow-file-access-from-files')).toEqual([]);
  });
  it('laisse démarrer sans option affaiblissante', () => {
    expect(packagedLaunchRefusal([], false)).toBeNull();
    expect(packagedLaunchRefusal([], true)).toBeNull();
  });
  it('paquet de recette : seul le débogage de Playwright passe, jamais le bac à sable ni webSecurity', () => {
    expect(packagedLaunchRefusal(['inspect', 'remote-debugging-port'], true)).toBeNull();
    expect(packagedLaunchRefusal(['inspect', 'no-sandbox'], true)).toContain('--no-sandbox');
    expect(packagedLaunchRefusal(['inspect', 'no-sandbox'], true)).not.toContain('--inspect');
    expect(packagedLaunchRefusal(['disable-web-security'], true)).toContain('--disable-web-security');
    for (const s of RECETTE_DEBUG_SWITCHES) expect(APP_WEAKENING_SWITCHES as readonly string[]).toContain(s);
  });
  it('le processus principal refuse avant toute fenêtre, et la recette est fixée à la construction', () => {
    const main = readFileSync(join(__dirname, '../../src/main/main.ts'), 'utf8');
    // Refus avant le verrou d'instance unique et la construction de la fenêtre ; plus de simple avertissement.
    expect(main.indexOf('app.exit(1)')).toBeLessThan(main.indexOf('requestSingleInstanceLock'));
    expect(main).toMatch(/if \(launchRefused !== null \|\| !app\.requestSingleInstanceLock\(\)\)/);
    expect(main).not.toContain('options de lancement affaiblissantes détectées');
    expect(main).not.toMatch(/POS_DIST_RECETTE/);
    const build = readFileSync(join(__dirname, '../../scripts/build.mjs'), 'utf8');
    expect(build).toContain("__POS_RECETTE__: JSON.stringify(process.env.POS_DIST_RECETTE === '1')");
  });
});

describe('requêtes de la fenêtre principale (SAP-10)', () => {
  it('page installée : l’interface seulement, aucun fichier du poste (SEC-N01, SAP-11), aucune adresse réseau', () => {
    expect(pageRequestRefused(APP, true, prod)).toBe(false);
    for (const u of [interfaceFile, 'file:///etc/passwd', 'FILE:///etc/passwd', ' file:///etc/passwd', 'file://serveur/partage/x', 'app://autre/index.html']) expect(pageRequestRefused(u, true, prod), u).toBe(true);
    for (const u of ['https://exemple.fr/x', 'http://127.0.0.1:8080/', 'ws://localhost:5173/', 'wss://exemple.fr/', 'ftp://exemple.fr/', 'pos-inconnu://x', 'pas une adresse']) {
      expect(pageRequestRefused(u, true, prod), u).toBe(true);
    }
    for (const u of ['data:image/png;base64,AA==', 'blob:app://project-os/0b3c', 'devtools://devtools/bundled/x.html']) expect(pageRequestRefused(u, true, prod), u).toBe(false);
  });
  it('développement : l’origine exacte du serveur local (http et ws), rien d’autre', () => {
    expect(pageRequestRefused('http://localhost:5173/src/main.tsx', true, dev)).toBe(false);
    expect(pageRequestRefused('ws://localhost:5173/', true, dev)).toBe(false);
    expect(pageRequestRefused('http://localhost:5174/', true, dev)).toBe(true);
    expect(pageRequestRefused('https://localhost:5173/', true, dev)).toBe(true);
    expect(pageRequestRefused('https://exemple.fr/', true, dev)).toBe(true);
  });
  it('requête du processus principal (sans cadre ni origine) : laissée à ses règles, sauf un fichier du poste', () => {
    expect(pageRequestRefused('https://mises-a-jour.exemple.fr/latest.json', false, prod)).toBe(false);
    expect(pageRequestRefused('file:///etc/passwd', false, prod)).toBe(true);
  });
});
