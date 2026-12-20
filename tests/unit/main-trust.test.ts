/**
 * SEC-A-1, SEC-A-3, SEC-A-6 et SEC-A-8 (CH-78) : confiance des origines du canal privilégié (page chargée,
 * permissions, IPC), borne de charge utile et relevé des options de lancement affaiblissantes. Logique pure,
 * sans Electron (`src/main/trust.ts`).
 */
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';
import { LOCAL_STT_MAX_WAV_BYTES } from '../../src/core/providers/localStt';
import {
  APP_WEAKENING_SWITCHES,
  DEBUG_SWITCHES,
  debugRefusalMessage,
  devUrlOk,
  IPC_PARAMS_MAX_BYTES,
  isAppFileUrl,
  isTrustedSender,
  localFileRequestAllowed,
  measureIpcBytes,
  refusedDebugSwitches,
  weakeningSwitchesPresent,
} from '../../src/main/trust';

const appDir = mkdtempSync(join(tmpdir(), 'pos-appdir-'));
const fileUrl = (p: string) => pathToFileURL(p).href;
/** Contexte « développement » (serveur Vite local) et « empaqueté » (aucune origine distante). */
const dev = { devOrigin: 'http://localhost:5173', appDir };
const prod = { devOrigin: null, appDir };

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

describe('URL « file: » de l’application (SEC-A-3)', () => {
  it('accepte les fichiers sous le dossier applicatif (index.html et ressources)', () => {
    expect(isAppFileUrl(fileUrl(join(appDir, 'renderer', 'index.html')), join(appDir, 'renderer'))).toBe(true);
    expect(isAppFileUrl(fileUrl(join(appDir, 'renderer', 'assets', 'index.js')), join(appDir, 'renderer'))).toBe(true);
  });

  it('refuse tout fichier hors de l’application, les remontées et les autres protocoles', () => {
    for (const u of [
      fileUrl(join(tmpdir(), 'evil.html')),
      fileUrl(join(appDir, '..', 'evil.html')),
      'file:///etc/passwd',
      `${fileUrl(appDir)}/../evil.html`,
      `${fileUrl(appDir)}/%2e%2e/evil.html`,
      'file://',
      'pas une url',
    ]) {
      expect(isAppFileUrl(u, appDir), u).toBe(false);
    }
    expect(isAppFileUrl('https://localhost:5173/', appDir)).toBe(false);
  });
});

describe('origine de confiance du canal privilégié (SEC-A-3)', () => {
  it('en développement : origine exacte du serveur local ; « file: » confiné à l’application', () => {
    expect(isTrustedSender('http://localhost:5173/', dev)).toBe(true);
    expect(isTrustedSender('http://localhost:5173/page?q=1#x', dev)).toBe(true);
    expect(isTrustedSender(fileUrl(join(appDir, 'index.html')), dev)).toBe(true);
    for (const bad of [
      'https://good.dev.evil.fr',
      'http://localhost:5173.evil.fr',
      'http://localhost:5173.attaque.fr/page',
      'http://localhost:5174/',
      // Même début que l'origine de confiance, port différent : seule une comparaison exacte le refuse (mutation M01).
      'http://localhost:51730/',
      'http://localhost:51731/page',
      'https://localhost:5173/',
      fileUrl(join(tmpdir(), 'evil.html')),
      'file:///etc/passwd',
      'about:blank',
      'data:text/html,<b>x</b>',
      'pas une url',
      '',
    ]) {
      expect(isTrustedSender(bad, dev), bad).toBe(false);
    }
  });

  it('en empaqueté : aucune origine distante ; « file: » confiné à l’application', () => {
    expect(isTrustedSender(fileUrl(join(appDir, 'renderer', 'index.html')), prod)).toBe(true);
    expect(isTrustedSender('http://localhost:5173/', prod)).toBe(false);
    expect(isTrustedSender('https://anything.example/', prod)).toBe(false);
    expect(isTrustedSender(fileUrl(join(tmpdir(), 'evil.html')), prod)).toBe(false);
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

describe('options de mise au point refusées dans la version installée (audit du 18/12/2026, chantier S3)', () => {
  const only = (...names: string[]) => (s: string) => names.includes(s);
  it('version installée sans débogueur de Node actif : débogage à distance et débogueur refusés', () => {
    for (const sw of DEBUG_SWITCHES) {
      expect(refusedDebugSwitches({ packaged: true, hasSwitch: only(sw), nodeInspectorActive: false }), sw).toEqual([sw]);
    }
    // Lancement de Playwright (`--inspect=0 --remote-debugging-port=0`) sur le paquet remis : fusible coupé, débogueur inactif.
    expect(refusedDebugSwitches({ packaged: true, hasSwitch: only('inspect', 'remote-debugging-port'), nodeInspectorActive: false })).toEqual(['remote-debugging-port', 'inspect']);
  });
  it('lancement ordinaire, autres options et développement : admis', () => {
    expect(refusedDebugSwitches({ packaged: true, hasSwitch: () => false, nodeInspectorActive: false })).toEqual([]);
    // `--no-sandbox` et `--disable-web-security` restent seulement relevés (SEC-A-8), pas refusés ici.
    expect(refusedDebugSwitches({ packaged: true, hasSwitch: only('no-sandbox', 'disable-web-security'), nodeInspectorActive: false })).toEqual([]);
    expect(refusedDebugSwitches({ packaged: false, hasSwitch: only(...DEBUG_SWITCHES), nodeInspectorActive: false })).toEqual([]);
  });
  it('paquet de recette : débogueur de Node réellement actif (fusible gardé) → admis', () => {
    expect(refusedDebugSwitches({ packaged: true, hasSwitch: only('inspect', 'remote-debugging-port'), nodeInspectorActive: true })).toEqual([]);
  });
  it('toutes les options de mise au point sont aussi relevées par SEC-A-8', () => {
    for (const sw of DEBUG_SWITCHES) expect(APP_WEAKENING_SWITCHES).toContain(sw);
  });
  it('message en français simple : ce qui se passe, quoi faire, option nommée à la fin', () => {
    const m = debugRefusalMessage(['remote-debugging-port']);
    expect(m.title).toBe('Project OS ne peut pas démarrer');
    expect(m.content).toContain('option de mise au point');
    expect(m.content).toContain('Relancez-le depuis son raccourci habituel');
    expect(m.content.endsWith('Option refusée : --remote-debugging-port')).toBe(true);
  });
  it('processus principal : refus au chargement, avant le verrou d’instance unique et toute fenêtre', () => {
    const main = readFileSync(join(__dirname, '..', '..', 'src', 'main', 'main.ts'), 'utf8');
    const refusal = main.indexOf('refusedDebugSwitches({ packaged: app.isPackaged');
    expect(refusal).toBeGreaterThan(0);
    expect(main).toContain('nodeInspectorActive: inspectorUrl() !== undefined');
    expect(main.indexOf('app.exit(1);', refusal)).toBeGreaterThan(refusal);
    expect(refusal).toBeLessThan(main.indexOf('app.requestSingleInstanceLock()'));
    expect(refusal).toBeLessThan(main.indexOf('new BrowserWindow('));
  });
});

describe('lectures de fichiers locaux des fenêtres (SEC-N01, D-396)', () => {
  it('admet les fichiers du dossier de l’interface seulement', () => {
    expect(localFileRequestAllowed(fileUrl(join(appDir, 'index.html')), appDir)).toBe(true);
    expect(localFileRequestAllowed(fileUrl(join(appDir, 'assets', 'police.woff2')), appDir)).toBe(true);
  });
  it('refuse tout autre fichier : poste, remontées, encodages, adresse illisible', () => {
    for (const u of [
      'file:///etc/hostname',
      'file:///C:/Users/agent/Documents/note.docx',
      fileUrl(join(appDir, '..', 'secret.txt')),
      `${fileUrl(appDir)}/%2e%2e/secret.txt`,
      `${fileUrl(`${appDir}-voisin`)}/index.html`,
      'file://serveur/partage/fichier.txt',
      'FILE:///etc/passwd',
    ]) {
      expect(localFileRequestAllowed(u, appDir), u).toBe(false);
    }
  });
  it('ne décide pas des autres schémas (règle de la page et navigation)', () => {
    for (const u of ['https://example.com/', 'http://localhost:5173/index.html', 'data:image/png;base64,AAAA', 'devtools://devtools/bundled/inspector.html']) {
      expect(localFileRequestAllowed(u, appDir), u).toBeNull();
    }
  });
});
