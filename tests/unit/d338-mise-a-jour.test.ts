/**
 * D-338 (audit du 2026-12-11, SEC-04, US-006) — mise à jour de l'application : règles pures (versions, noms, adresses), avis de
 * version signé (Ed25519) et ses refus, parcours du processus principal (vérifier, télécharger, contrôler, confirmer, lancer à la
 * fin), source dossier et adresse https, signature Windows exigée quand un éditeur est posé, outils de publication
 * (`update:keygen`, `update:sign`), réglage du poste dans `settings.json` et méthodes `shell.*`.
 */
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { createHash, createPrivateKey, generateKeyPairSync, randomBytes, sign, type KeyObject } from 'node:crypto';
import { EventEmitter } from 'node:events';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { AppSettingsStore } from '../../src/backend/app/settings';
import { shellParams } from '../../src/core/contracts/api/shell';
import { compareVersions, installerUrlOf, isSafeInstallerName, manifestUrlOf, parseUpdatePayload, UPDATE_MANIFEST_NAME, UPDATE_NOTICE_VALID_DAYS } from '../../src/core/updates/manifest';
import { SecretClipboard } from '../../src/main/secret-clipboard';
import { createShellHandlers } from '../../src/main/shell-handlers';
import type { TrustedUpdateKey } from '../../src/main/updates/trusted-keys';
import { TRUSTED_UPDATE_KEYS, TRUSTED_WINDOWS_CERT_THUMBPRINTS } from '../../src/main/updates/trusted-keys';
import { cannotInstallReason, NSIS_UPDATE_ARGS } from '../../src/main/updates/electron-ports';
import { bodyOf, writeChunks } from '../../src/main/updates/download';
import { AppUpdater, sha256OfFileSync, storedUpdateSettingsOf, type StoredUpdateSettings, type UpdaterDeps } from '../../src/main/updates/updater';
import { keyExpired, updateKeyIdOf, verifyUpdateManifest } from '../../src/main/updates/verify';

const tmp = (p: string) => mkdtempSync(join(tmpdir(), `pos-d338-${p}-`));

function keyPair(): { privateKey: KeyObject; trusted: TrustedUpdateKey } {
  const { publicKey, privateKey } = generateKeyPairSync('ed25519');
  return { privateKey, trusted: { id: updateKeyIdOf(publicKey), publicKeyPem: publicKey.export({ type: 'spki', format: 'pem' }).toString(), label: 'essai' } };
}

const sha = (b: Uint8Array) => createHash('sha256').update(b).digest('hex');

/** Avis signé pour `installer` (octets), version et clé données ; `mutate` modifie le contenu avant signature. */
function manifestFor(privateKey: KeyObject, keyId: string, installer: Uint8Array, version: string, opts: { file?: string; mutate?: (p: Record<string, unknown>) => void } = {}): string {
  const file = opts.file ?? `Project-OS-Setup-${version}.exe`;
  const p: Record<string, unknown> = { product: 'project-os', version, publishedAt: '2026-12-15', expiresAt: '2099-12-31', notes: 'Corrections.\nNouveautés.', platform: 'win32-x64', installers: { leger: { file, size: installer.byteLength, sha256: sha(installer) } } };
  opts.mutate?.(p);
  const payload = JSON.stringify(p);
  return JSON.stringify({ format: 1, keyId, payload, signature: sign(null, Buffer.from(payload), privateKey).toString('base64') });
}

/** Dossier de mise à jour : installateur + avis. */
function publishFolder(privateKey: KeyObject, keyId: string, version: string, bytes = Buffer.from(`installateur ${version} `.repeat(5000))) {
  const dir = tmp('source');
  const file = `Project-OS-Setup-${version}.exe`;
  writeFileSync(join(dir, file), bytes);
  writeFileSync(join(dir, UPDATE_MANIFEST_NAME), manifestFor(privateKey, keyId, bytes, version));
  return { dir, file, bytes };
}

function harness(over: Partial<UpdaterDeps> & { stored?: StoredUpdateSettings } = {}) {
  let stored: StoredUpdateSettings = over.stored ?? { source: null, autoCheck: true, lastCheckDay: null };
  const launched: string[] = [];
  const sources: string[] = [];
  const confirms: { version: string; notes: string; windowsSigned: boolean }[] = [];
  let quits = 0;
  const downloads = tmp('telechargements');
  const problem = join(tmp('reglages-poste'), 'update-problem.txt');
  const deps: UpdaterDeps = {
    currentVersion: '0.9.0',
    keys: [],
    windowsThumbprints: [],
    platform: 'win32-x64',
    edition: 'leger',
    cannotInstall: null,
    read: () => stored,
    write: (n) => void (stored = n),
    today: () => '2026-12-15',
    now: () => new Date('2026-12-15T08:00:00Z'),
    fetchText: () => Promise.reject(new Error('réseau non prévu')),
    openUrl: () => {
      throw new Error('réseau non prévu');
    },
    downloadsDir: () => downloads,
    problemFile: () => problem,
    confirmSource: async (location) => {
      sources.push(location);
      return true;
    },
    confirm: async (info) => {
      confirms.push(info);
      return true;
    },
    requestQuit: () => void quits++,
    launchInstaller: (p) => void launched.push(p),
    ...over,
  };
  /** L'application rouverte sur le même poste, dans cette version. */
  const reopened = (currentVersion: string) => new AppUpdater({ ...deps, currentVersion });
  return { u: new AppUpdater(deps), reopened, stored: () => stored, launched, confirms, sources, quits: () => quits, downloads };
}

describe('règles pures', () => {
  it('compare les versions X.Y.Z par nombres, refuse les autres formes', () => {
    expect(compareVersions('0.10.0', '0.9.0')).toBeGreaterThan(0);
    expect(compareVersions('1.0.0', '1.0.0')).toBe(0);
    expect(compareVersions('0.9.1', '0.10.0')).toBeLessThan(0);
    for (const bad of ['1.0', '1.0.0-beta', 'v1.0.0', '01.0.0', '1.0.0.0']) expect(() => compareVersions(bad, '1.0.0'), bad).toThrow();
  });
  it('nom d’installateur : un nom simple en .exe, aucun dossier ni « .. »', () => {
    expect(isSafeInstallerName('Project-OS-Setup-0.10.0.exe')).toBe(true);
    expect(isSafeInstallerName('Project OS Setup (1).exe')).toBe(true);
    for (const bad of ['CON.exe', 'nul.exe', 'COM1.exe', 'lpt9.exe', '../x.exe', 'a/b.exe', 'a\\b.exe', 'x.msi', 'x..exe', '.exe', 'C:x.exe', '-x.exe']) expect(isSafeInstallerName(bad), bad).toBe(false);
  });
  it('adresse : https seule, sans identifiant ; dossier ou avis ; installateur à côté de l’avis', () => {
    expect(manifestUrlOf('https://exemple.fr/versions')).toBe('https://exemple.fr/versions/project-os-update.json');
    expect(manifestUrlOf('https://github.com/o/r/releases/latest/download/')).toBe('https://github.com/o/r/releases/latest/download/project-os-update.json');
    expect(manifestUrlOf('https://exemple.fr/a/avis.json')).toBe('https://exemple.fr/a/avis.json');
    for (const bad of ['http://exemple.fr/', 'file:///C:/x', 'https://moi:secret@exemple.fr/', 'pas une adresse', 'javascript:alert(1)']) expect(manifestUrlOf(bad), bad).toBeNull();
    expect(installerUrlOf('https://exemple.fr/v/project-os-update.json', 'Project OS Setup 1.0.0.exe')).toBe('https://exemple.fr/v/Project%20OS%20Setup%201.0.0.exe');
    expect(installerUrlOf('https://exemple.fr/v/project-os-update.json', '../x.exe')).toBeNull();
  });
  it('contenu signé : forme stricte (produit, plateforme, empreinte, champ inconnu)', () => {
    const inst = { file: 'Project-OS-Setup-1.0.0.exe', size: 10, sha256: 'a'.repeat(64) };
    const ok = { product: 'project-os', version: '1.0.0', publishedAt: '2026-12-15', expiresAt: '2027-01-14', notes: '', platform: 'win32-x64', installers: { leger: inst } };
    expect(parseUpdatePayload(JSON.stringify(ok)).version).toBe('1.0.0');
    expect(parseUpdatePayload(JSON.stringify({ ...ok, installers: { complet: inst } })).installers.complet).toEqual(inst);
    for (const bad of [
      { ...ok, product: 'autre' },
      { ...ok, platform: 'linux-x64' },
      { ...ok, installers: { leger: { ...inst, sha256: 'A'.repeat(64) } } },
      { ...ok, extra: 1 },
      { ...ok, expiresAt: undefined },
      { ...ok, expiresAt: '14/01/2027' },
      { ...ok, installers: { leger: { ...inst, size: 0 } } },
      { ...ok, installers: {} },
      { ...ok, installers: { autre: inst } },
    ]) {
      expect(() => parseUpdatePayload(JSON.stringify(bad))).toThrow(/refusé/);
    }
  });
});

describe('avis de version signé', () => {
  const { privateKey, trusted } = keyPair();
  const bytes = Buffer.from('installateur');
  it('accepté : signé par une clé connue', () => {
    expect(verifyUpdateManifest(manifestFor(privateKey, trusted.id, bytes, '1.0.0'), [trusted]).installers.leger?.sha256).toBe(sha(bytes));
  });
  it('refusé : contenu modifié après signature (empreinte remplacée)', () => {
    const env = JSON.parse(manifestFor(privateKey, trusted.id, bytes, '1.0.0')) as { payload: string };
    env.payload = env.payload.replace(sha(bytes), 'b'.repeat(64));
    expect(() => verifyUpdateManifest(JSON.stringify(env), [trusted])).toThrow(/signature .* fausse/);
  });
  it('refusé : clé inconnue de cette version, ou aucune clé', () => {
    const other = keyPair();
    expect(() => verifyUpdateManifest(manifestFor(other.privateKey, other.trusted.id, bytes, '1.0.0'), [trusted])).toThrow(/ne connaît pas/);
    expect(() => verifyUpdateManifest(manifestFor(privateKey, trusted.id, bytes, '1.0.0'), [])).toThrow(/ne connaît pas/);
  });
  it('refusé : signature d’une autre clé sous l’empreinte de la clé connue', () => {
    const other = keyPair();
    expect(() => verifyUpdateManifest(manifestFor(other.privateKey, trusted.id, bytes, '1.0.0'), [trusted])).toThrow(/signature .* fausse/);
  });
  it('refusé : clé enregistrée dont l’empreinte ne correspond pas', () => {
    const other = keyPair();
    expect(() => verifyUpdateManifest(manifestFor(privateKey, trusted.id, bytes, '1.0.0'), [{ ...other.trusted, id: trusted.id }])).toThrow(/incohérente/);
  });
  it('refusé : forme illisible', () => {
    expect(() => verifyUpdateManifest('{', [trusted])).toThrow(/JSON/);
    expect(() => verifyUpdateManifest(JSON.stringify({ format: 2 }), [trusted])).toThrow(/illisible/);
  });
});

describe('la version livrée', () => {
  it('ne connaît encore aucune clé (mises à jour désactivées) et n’exige pas encore de signature Windows', () => {
    expect(TRUSTED_UPDATE_KEYS).toEqual([]);
    expect(TRUSTED_WINDOWS_CERT_THUMBPRINTS).toEqual([]);
  });
});

describe('vérifier', () => {
  const { privateKey, trusted } = keyPair();
  it('sans clé : désactivé, rien n’est lu ; sans source : rien n’est lu', async () => {
    expect((await harness().u.check('manual')).outcome).toBe('disabled');
    expect((await harness({ keys: [trusted] }).u.check('manual')).outcome).toBe('no_source');
  });
  it('dossier : version plus récente annoncée, même version à jour, plus ancienne à jour', async () => {
    for (const [v, outcome] of [
      ['0.10.0', 'available'],
      ['0.9.0', 'up_to_date'],
      ['0.8.5', 'up_to_date'],
    ] as const) {
      const src = publishFolder(privateKey, trusted.id, v);
      const h = harness({ keys: [trusted], stored: { source: { kind: 'folder', path: src.dir }, autoCheck: true, lastCheckDay: null } });
      const c = await h.u.check('manual');
      expect(c.outcome, v).toBe(outcome);
      if (outcome === 'available') expect(c.available).toEqual({ version: v, publishedAt: '2026-12-15', notes: 'Corrections.\nNouveautés.', size: src.bytes.byteLength });
      expect(h.u.state().lastCheck).toEqual(c);
    }
  });
  it('dossier vide ou avis falsifié : échec dit en clair, jamais « disponible »', async () => {
    const empty = tmp('vide');
    const h = harness({ keys: [trusted], stored: { source: { kind: 'folder', path: empty }, autoCheck: true, lastCheckDay: null } });
    const c = await h.u.check('manual');
    expect(c.outcome).toBe('failed');
    expect(c.message).toMatch(/Aucun avis de version/);
    const other = keyPair();
    const src = publishFolder(other.privateKey, trusted.id, '0.10.0');
    const h2 = harness({ keys: [trusted], stored: { source: { kind: 'folder', path: src.dir }, autoCheck: true, lastCheckDay: null } });
    expect(await h2.u.check('manual')).toMatchObject({ outcome: 'failed', message: expect.stringMatching(/signature/) });
  });
  it('au lancement : seulement si activé et une fois par jour ; jour noté même si la source est injoignable', async () => {
    const off = harness({ keys: [trusted], stored: { source: { kind: 'folder', path: tmp('x') }, autoCheck: false, lastCheckDay: null } });
    expect((await off.u.check('startup')).outcome).toBe('skipped');
    expect(off.stored().lastCheckDay).toBeNull();
    const on = harness({ keys: [trusted], stored: { source: { kind: 'folder', path: join(tmp('x'), 'absent') }, autoCheck: true, lastCheckDay: null } });
    expect((await on.u.check('startup')).outcome).toBe('failed');
    expect(on.stored().lastCheckDay).toBe('2026-12-15');
    expect((await on.u.check('startup')).outcome).toBe('skipped');
    // « Vérifier maintenant » ne dépend pas du jour.
    expect((await on.u.check('manual')).outcome).toBe('failed');
  });
  it('adresse https : avis lu par le port réseau, à l’adresse calculée', async () => {
    const bytes = Buffer.from('x'.repeat(1000));
    const asked: string[] = [];
    const h = harness({
      keys: [trusted],
      stored: { source: { kind: 'url', url: 'https://exemple.fr/versions/' }, autoCheck: true, lastCheckDay: null },
      fetchText: async (url) => {
        asked.push(url);
        return manifestFor(privateKey, trusted.id, bytes, '1.2.3');
      },
    });
    expect((await h.u.check('manual')).available?.version).toBe('1.2.3');
    expect(asked).toEqual(['https://exemple.fr/versions/project-os-update.json']);
  });
});

describe('réglage de la source', () => {
  it('dossier complet exigé, adresse https exigée ; changer de source oublie la dernière vérification', async () => {
    const { trusted } = keyPair();
    const h = harness({ keys: [trusted] });
    await expect(h.u.setSettings({ source: { kind: 'folder', path: 'relatif/dossier' } })).rejects.toThrow(/dossier complet/);
    await expect(h.u.setSettings({ source: { kind: 'url', url: 'http://exemple.fr' } })).rejects.toThrow(/https/);
    const dir = tmp('src');
    expect((await h.u.setSettings({ source: { kind: 'folder', path: ` ${dir} ` } })).settings).toEqual({ source: { kind: 'folder', path: dir }, autoCheck: true });
    expect(h.sources).toEqual([dir]);
    await h.u.check('manual');
    expect(h.u.state().lastCheck).not.toBeNull();
    expect((await h.u.setSettings({ autoCheck: false })).lastCheck).not.toBeNull();
    // Même source redonnée : aucune nouvelle confirmation.
    await h.u.setSettings({ source: { kind: 'folder', path: dir } });
    expect(h.sources).toEqual([dir]);
    expect((await h.u.setSettings({ source: null })).lastCheck).toBeNull();
    expect(h.stored()).toEqual({ source: null, autoCheck: false, lastCheckDay: null });
  });
  it('nouvelle source refusée à la confirmation native : rien ne change', async () => {
    const { trusted } = keyPair();
    const h = harness({ keys: [trusted], confirmSource: async () => false });
    const st = await h.u.setSettings({ source: { kind: 'folder', path: tmp('refus') } });
    expect(st.settings.source).toBeNull();
    expect(h.stored().source).toBeNull();
  });
});

describe('installer', () => {
  const { privateKey, trusted } = keyPair();
  const folderHarness = (version = '0.10.0', over: Partial<UpdaterDeps> = {}) => {
    const src = publishFolder(privateKey, trusted.id, version);
    return { src, ...harness({ keys: [trusted], stored: { source: { kind: 'folder', path: src.dir }, autoCheck: true, lastCheckDay: null }, ...over }) };
  };

  it('parcours complet : copie contrôlée, confirmation, fermeture demandée, lancement à la fin après contrôle de l’empreinte', async () => {
    const h = folderHarness();
    expect(await h.u.install('0.10.0')).toEqual({ outcome: 'restarting' });
    expect(h.confirms).toEqual([{ version: '0.10.0', notes: 'Corrections.\nNouveautés.', windowsSigned: false }]);
    expect(h.quits()).toBe(1);
    const dest = join(h.downloads, '0.10.0', h.src.file);
    expect(readFileSync(dest)).toEqual(h.src.bytes);
    expect(existsSync(`${dest}.part`)).toBe(false);
    expect(h.u.hasPending()).toBe(true);
    expect(h.u.launchPendingAtQuit()).toBe(true);
    expect(h.launched).toEqual([dest]);
    expect(h.u.hasPending()).toBe(false);
  });

  it('installateur remplacé après le contrôle : il n’est pas lancé', async () => {
    const h = folderHarness();
    await h.u.install('0.10.0');
    const dest = join(h.downloads, '0.10.0', h.src.file);
    writeFileSync(dest, Buffer.from('autre programme'));
    expect(h.u.launchPendingAtQuit()).toBe(false);
    expect(h.launched).toEqual([]);
    // Dit au lancement suivant, puis effacé par la prochaine installation prévue.
    expect(h.u.state().installProblem).toMatch(/modifié avant d’être lancé/);
  });

  it('installateur disparu ou lancement impossible : raison gardée pour le lancement suivant', async () => {
    const gone = folderHarness();
    await gone.u.install('0.10.0');
    rmSync(join(gone.downloads, '0.10.0', gone.src.file));
    expect(gone.u.launchPendingAtQuit()).toBe(false);
    expect(gone.u.state().installProblem).toMatch(/disparu/);
    const broken = folderHarness('0.10.0', {
      launchInstaller: () => {
        throw new Error('accès refusé');
      },
    });
    await broken.u.install('0.10.0');
    expect(broken.u.launchPendingAtQuit()).toBe(false);
    expect(broken.u.state().installProblem).toMatch(/accès refusé/);
    expect(await broken.u.install('0.10.0')).toEqual({ outcome: 'restarting' });
    expect(broken.u.state().installProblem).toBeNull();
  });

  it('empreinte lue par morceaux, identique à celle des octets', () => {
    const f = join(tmp('empreinte'), 'x.bin');
    const big = Buffer.alloc(3 * 1024 * 1024 + 17, 7);
    writeFileSync(f, big);
    expect(sha256OfFileSync(f)).toBe(sha(big));
  });

  it('plateforme différente annoncée : refusé ; dossier de téléchargement qui est un lien : refusé', async () => {
    const h = folderHarness('0.10.0', { platform: 'win32-arm64' });
    expect(await h.u.install('0.10.0')).toMatchObject({ outcome: 'failed', message: expect.stringMatching(/prévue pour win32-x64/) });
    const target = tmp('cible');
    writeFileSync(join(target, 'precieux.txt'), 'à garder');
    const linkRoot = join(tmp('lien'), 'updates');
    symlinkSync(target, linkRoot, 'dir');
    const l = folderHarness('0.10.0', { downloadsDir: () => linkRoot });
    expect(await l.u.install('0.10.0')).toMatchObject({ outcome: 'failed', message: expect.stringMatching(/pas un vrai dossier/) });
    expect(readFileSync(join(target, 'precieux.txt'), 'utf8')).toBe('à garder');
  });

  it('« Plus tard » : rien n’est prévu ; « pas maintenant » à la fermeture : l’installation prévue est oubliée', async () => {
    const h = folderHarness('0.10.0', { confirm: async () => false });
    expect(await h.u.install('0.10.0')).toEqual({ outcome: 'cancelled' });
    expect(h.quits()).toBe(0);
    expect(h.u.hasPending()).toBe(false);
    const h2 = folderHarness();
    await h2.u.install('0.10.0');
    h2.u.cancelPending();
    expect(h2.u.launchPendingAtQuit()).toBe(false);
  });

  it('installateur modifié dans le dossier (empreinte différente) : refusé, rien n’est gardé ni lancé', async () => {
    const h = folderHarness();
    const tampered = Buffer.from(h.src.bytes);
    tampered[10] = tampered[10]! ^ 0xff;
    writeFileSync(join(h.src.dir, h.src.file), tampered);
    const r = await h.u.install('0.10.0');
    expect(r).toMatchObject({ outcome: 'failed', message: expect.stringMatching(/empreinte/) });
    expect(h.confirms).toEqual([]);
    expect(readdirSync(join(h.downloads, '0.10.0'))).toEqual([]);
  });

  it('installateur plus gros ou incomplet : refusé', async () => {
    const big = folderHarness();
    writeFileSync(join(big.src.dir, big.src.file), Buffer.concat([big.src.bytes, Buffer.from('en plus')]));
    expect(await big.u.install('0.10.0')).toMatchObject({ outcome: 'failed', message: expect.stringMatching(/plus gros/) });
    const small = folderHarness();
    writeFileSync(join(small.src.dir, small.src.file), small.src.bytes.subarray(0, 100));
    expect(await small.u.install('0.10.0')).toMatchObject({ outcome: 'failed', message: expect.stringMatching(/incomplet/) });
  });

  it('refus : version changée entre-temps, version pas plus récente, application non installée, installateur absent', async () => {
    expect(await folderHarness().u.install('0.11.0')).toMatchObject({ outcome: 'failed', message: expect.stringMatching(/a changé/) });
    expect(await folderHarness('0.9.0').u.install('0.9.0')).toMatchObject({ outcome: 'failed', message: expect.stringMatching(/pas plus récente/) });
    expect(await folderHarness('0.10.0', { cannotInstall: 'Lancez l’installateur à la main.' }).u.install('0.10.0')).toMatchObject({ outcome: 'failed', message: 'Lancez l’installateur à la main.' });
    const gone = folderHarness();
    rmSync(join(gone.src.dir, gone.src.file));
    expect(await gone.u.install('0.10.0')).toMatchObject({ outcome: 'failed', message: expect.stringMatching(/absent/) });
  });

  it('téléchargements d’autres versions retirés ; un installateur déjà contrôlé est réutilisé', async () => {
    const h = folderHarness();
    mkdirSync(join(h.downloads, '0.9.5'), { recursive: true });
    writeFileSync(join(h.downloads, '0.9.5', 'vieux.exe'), 'x');
    await h.u.install('0.10.0');
    expect(readdirSync(h.downloads)).toEqual(['0.10.0']);
  });

  it('adresse https : installateur lu à côté de l’avis par le port réseau', async () => {
    const bytes = Buffer.from('y'.repeat(70_000));
    const opened: string[] = [];
    const h = harness({
      keys: [trusted],
      stored: { source: { kind: 'url', url: 'https://exemple.fr/v' }, autoCheck: true, lastCheckDay: null },
      fetchText: async () => manifestFor(privateKey, trusted.id, bytes, '1.0.0'),
      openUrl: (url) => {
        opened.push(url);
        return (async function* () {
          for (let i = 0; i < bytes.length; i += 16_384) yield bytes.subarray(i, i + 16_384);
        })();
      },
    });
    expect(await h.u.install('1.0.0')).toEqual({ outcome: 'restarting' });
    expect(opened).toEqual(['https://exemple.fr/v/Project-OS-Setup-1.0.0.exe']);
  });

  it('signature Windows exigée : certificat épinglé (empreinte) et statut « Valid », sinon refus', async () => {
    const thumb = 'AB'.repeat(20);
    const bad = folderHarness('0.10.0', { windowsThumbprints: [thumb], windowsSignatureOf: async () => ({ status: 'NotSigned', thumbprint: '' }) });
    expect(await bad.u.install('0.10.0')).toMatchObject({ outcome: 'failed', message: expect.stringMatching(/pas signé par le certificat attendu/) });
    expect(bad.confirms).toEqual([]);
    // Certificat homonyme d'une autre autorité : empreinte différente, refusé.
    const wrong = folderHarness('0.10.0', { windowsThumbprints: [thumb], windowsSignatureOf: async () => ({ status: 'Valid', thumbprint: 'CD'.repeat(20) }) });
    expect((await wrong.u.install('0.10.0')).outcome).toBe('failed');
    const missing = folderHarness('0.10.0', { windowsThumbprints: [thumb], windowsSignatureOf: undefined });
    expect((await missing.u.install('0.10.0')).outcome).toBe('failed');
    const ok = folderHarness('0.10.0', { windowsThumbprints: [thumb.toLowerCase()], windowsSignatureOf: async () => ({ status: 'Valid', thumbprint: thumb }) });
    expect(await ok.u.install('0.10.0')).toEqual({ outcome: 'restarting' });
    expect(ok.confirms[0]?.windowsSigned).toBe(true);
    expect(ok.u.state().windowsSignature).toBe('required');
  });

  it('édition du poste : un poste « complet » prend l’installateur complet ; édition non publiée : refus dit en clair', async () => {
    const dir = tmp('deux');
    const leger = Buffer.from('léger '.repeat(1000));
    const complet = Buffer.from('complet '.repeat(3000));
    writeFileSync(join(dir, 'Project-OS-Setup-0.10.0.exe'), leger);
    writeFileSync(join(dir, 'Project-OS-Setup-0.10.0-complet.exe'), complet);
    writeFileSync(
      join(dir, UPDATE_MANIFEST_NAME),
      manifestFor(privateKey, trusted.id, leger, '0.10.0', {
        mutate: (p) => void ((p.installers as Record<string, unknown>).complet = { file: 'Project-OS-Setup-0.10.0-complet.exe', size: complet.length, sha256: sha(complet) }),
      }),
    );
    const h = harness({ keys: [trusted], edition: 'complet', stored: { source: { kind: 'folder', path: dir }, autoCheck: true, lastCheckDay: null } });
    expect((await h.u.check('manual')).available?.size).toBe(complet.length);
    expect(await h.u.install('0.10.0')).toEqual({ outcome: 'restarting' });
    expect(readFileSync(join(h.downloads, '0.10.0', 'Project-OS-Setup-0.10.0-complet.exe'))).toEqual(complet);
    const onlyLeger = folderHarness('0.10.0', { edition: 'complet' });
    expect(await onlyLeger.u.check('manual')).toMatchObject({ outcome: 'failed', message: expect.stringMatching(/pas publiée en installateur complet/) });
    expect(await onlyLeger.u.install('0.10.0')).toMatchObject({ outcome: 'failed', message: expect.stringMatching(/pas publiée en installateur complet/) });
  });

  it('une seule installation à la fois', async () => {
    const h = folderHarness();
    await h.u.install('0.10.0');
    expect(await h.u.install('0.10.0')).toMatchObject({ outcome: 'failed', message: expect.stringMatching(/déjà en cours/) });
  });
});

describe('téléchargement figé, annulé, disque plein, mise à jour qui n’aboutit pas (D-1306)', () => {
  const { privateKey, trusted } = keyPair();
  const bytes = Buffer.from('z'.repeat(40_000));
  /** Source https ; `body` donne les morceaux de l'installateur. */
  const urlHarness = (body: (signal: AbortSignal) => AsyncIterable<Uint8Array>, over: Partial<UpdaterDeps> = {}) =>
    harness({
      keys: [trusted],
      stored: { source: { kind: 'url', url: 'https://exemple.fr/v' }, autoCheck: true, lastCheckDay: null },
      fetchText: async () => manifestFor(privateKey, trusted.id, bytes, '1.0.0'),
      openUrl: (_url, signal) => body(signal),
      ...over,
    });
  const whole = async function* () {
    yield bytes;
  };
  const partial = () => {
    const seen: { signal?: AbortSignal } = {};
    const body = async function* (signal: AbortSignal) {
      seen.signal = signal;
      yield bytes.subarray(0, 10_000);
      await new Promise(() => {}); // Plus rien, sans fin ni erreur.
    };
    return { seen, body };
  };
  const leftovers = (h: { downloads: string }) => readdirSync(join(h.downloads, '1.0.0'));

  it('source figée en cours de route : arrêt après le silence permis, rien ne reste, un nouvel essai est possible', async () => {
    const { seen, body } = partial();
    let frozen = true;
    const h = urlHarness((signal) => (frozen ? body(signal) : whole()), { silenceMs: 80 });
    expect(await h.u.install('1.0.0')).toMatchObject({ outcome: 'failed', message: expect.stringMatching(/ne répond plus/) });
    expect(seen.signal?.aborted).toBe(true);
    expect(leftovers(h)).toEqual([]);
    expect(h.u.state().download).toBeNull();
    frozen = false;
    expect(await h.u.install('1.0.0')).toEqual({ outcome: 'restarting' });
  });

  it('avancement visible, puis « Annuler » : rien n’est installé et la connexion est fermée', async () => {
    const { seen, body } = partial();
    const h = urlHarness(body);
    const done = h.u.install('1.0.0');
    await expect.poll(() => h.u.state().download).toEqual({ received: 10_000, total: 40_000 });
    h.u.cancelDownload();
    expect(await done).toEqual({ outcome: 'cancelled' });
    expect(seen.signal?.aborted).toBe(true);
    expect(leftovers(h)).toEqual([]);
    expect(h.quits()).toBe(0);
    h.u.cancelDownload(); // Plus rien en cours : sans effet.
  });

  it('place insuffisante : dite avant de télécharger ; place inconnue : le téléchargement est tenté', async () => {
    const h = urlHarness(() => {
      throw new Error('rien ne devait être téléchargé');
    }, { freeBytes: async () => 3 * 1024 * 1024 });
    expect(await h.u.install('1.0.0')).toMatchObject({ outcome: 'failed', message: expect.stringMatching(/faut 51 Mo libres, il en reste 3/) });
    expect(await urlHarness(whole, { freeBytes: async () => null }).u.install('1.0.0')).toEqual({ outcome: 'restarting' });
  });

  it.skipIf(!existsSync('/dev/full'))('disque plein pendant l’écriture : l’erreur revient à l’appelant', async () => {
    await expect(writeChunks(whole(), '/dev/full')).rejects.toMatchObject({ code: 'ENOSPC' });
  });

  it('réponse https : morceaux dans l’ordre, erreur dite, arrêt demandé qui ferme la connexion', async () => {
    const read = async (play: (e: EventEmitter, stop: AbortController) => void) => {
      const e = new EventEmitter();
      const stop = new AbortController();
      let cuts = 0;
      const got: string[] = [];
      setTimeout(() => play(e, stop), 5);
      let error: string | null = null;
      try {
        for await (const c of bodyOf(e, stop.signal, () => void cuts++)) got.push(Buffer.from(c).toString());
      } catch (x) {
        error = (x as Error).message;
      }
      return { got, error, cut: cuts > 0 };
    };
    expect(await read((e) => (e.emit('data', Buffer.from('a')), e.emit('data', Buffer.from('b')), e.emit('end')))).toEqual({ got: ['a', 'b'], error: null, cut: false });
    expect(await read((e) => e.emit('aborted'))).toEqual({ got: [], error: 'téléchargement interrompu', cut: true });
    expect(await read((_e, stop) => stop.abort(new Error('délai dépassé')))).toEqual({ got: [], error: 'délai dépassé', cut: true });
  });

  it('version attendue absente au lancement suivant : dite une fois en bandeau, gardée dans l’écran, oubliée une fois installée', async () => {
    const h = urlHarness(whole);
    await h.u.install('1.0.0');
    expect(h.u.launchPendingAtQuit()).toBe(true);
    expect(h.u.state().installProblem).toBeNull();
    const first = h.reopened('0.9.0').state();
    expect(first.installProblem).toMatch(/vers la version 1\.0\.0 n’a pas abouti : la version 0\.9\.0 est toujours là/);
    expect(first.installProblemIsNew).toBe(true);
    expect(h.reopened('0.9.0').state()).toMatchObject({ installProblem: first.installProblem, installProblemIsNew: false });
    expect(h.reopened('1.0.0').state()).toMatchObject({ installProblem: null, installProblemIsNew: false });
    expect(h.reopened('0.9.0').state().installProblem).toBeNull();
  });

  it('version attendue là au lancement suivant : dite une fois, jamais après un échec ni sans mise à jour (D-1427)', async () => {
    const h = urlHarness(whole);
    expect(h.u.state().justUpdated).toBe(false);
    await h.u.install('1.0.0');
    h.u.launchPendingAtQuit();
    expect(h.reopened('0.9.0').state().justUpdated).toBe(false);
    expect(h.reopened('1.0.0').state()).toMatchObject({ justUpdated: true, currentVersion: '1.0.0' });
    expect(h.reopened('1.0.0').state().justUpdated).toBe(false);
  });

  it('première donnée lente (proxy qui lit le fichier entier) : attendue trois fois plus longtemps que les suivantes', async () => {
    const slow = async function* () {
      await new Promise((r) => setTimeout(r, 250));
      yield bytes;
    };
    expect(await urlHarness(slow, { silenceMs: 150 }).u.install('1.0.0')).toEqual({ outcome: 'restarting' });
  });

  it('application fermée pendant un téléchargement : le fichier entamé est retiré au lancement suivant, pas l’installateur gardé', async () => {
    const h = urlHarness(whole);
    await h.u.install('1.0.0');
    writeFileSync(join(h.downloads, '1.0.0', 'Project-OS-Setup-1.0.0.exe.part'), 'entamé');
    h.reopened('0.9.0');
    expect(leftovers(h)).toEqual(['Project-OS-Setup-1.0.0.exe']);
  });

  it('application rouverte pendant que l’installateur travaille : rien n’est encore jugé, le lancement suivant le fera', async () => {
    const h = urlHarness(whole);
    await h.u.install('1.0.0');
    h.u.launchPendingAtQuit();
    const running = join(h.downloads, '1.0.0', 'Project-OS-Setup-1.0.0.exe');
    rmSync(running);
    copyFileSync(process.execPath, running);
    const child = spawn(running, ['-e', 'process.stdout.write("pret"); setInterval(Date.now, 1000)'], { stdio: ['ignore', 'pipe', 'ignore'] });
    try {
      await new Promise((r) => child.stdout.once('data', r));
      expect(h.reopened('0.9.0').state()).toMatchObject({ installProblem: null, installProblemIsNew: false });
    } finally {
      const ended = new Promise((r) => child.once('exit', r));
      child.kill();
      await ended;
    }
    expect(h.reopened('0.9.0').state().installProblemIsNew).toBe(true);
  });
});

describe('avis périmé ou remis en arrière (SAP-14)', () => {
  const { privateKey, trusted } = keyPair();
  const bytes = Buffer.from('installateur');
  const notice = (version: string, expiresAt: string) => manifestFor(privateKey, trusted.id, bytes, version, { mutate: (p) => void (p['expiresAt'] = expiresAt) });
  /** Poste réglé sur une adresse dont l'essai choisit l'avis. */
  const station = (over: Partial<UpdaterDeps> & { stored?: StoredUpdateSettings } = {}) => {
    const served = { text: '' };
    const h = harness({ keys: [trusted], stored: { source: { kind: 'url', url: 'https://exemple.fr/v' }, autoCheck: true, lastCheckDay: null }, fetchText: async () => served.text, ...over });
    return { ...h, serve: (t: string) => void (served.text = t) };
  };

  it('dernier jour encore valable, lendemain refusé, date impossible refusée', () => {
    const read = (expiresAt: string, now: Date) => verifyUpdateManifest(notice('1.0.0', expiresAt), [trusted], now);
    expect(read('2027-01-14', new Date(2027, 0, 14, 23, 59)).version).toBe('1.0.0');
    expect(() => read('2027-01-14', new Date(2027, 0, 15, 0, 0))).toThrow(/n’est plus valable depuis le 14\/01\/2027/);
    expect(() => read('2027-02-30', new Date(2027, 0, 1))).toThrow(/n’est plus valable/);
  });

  it('avis périmé : ni proposé, ni installé, et sa version n’est pas retenue', async () => {
    const h = station();
    h.serve(notice('0.10.0', '2026-12-14'));
    const c = await h.u.check('manual');
    expect(c).toMatchObject({ outcome: 'failed', message: expect.stringContaining('n’est plus valable') as string });
    expect(c.alert).toBe(true);
    expect(await h.u.install('0.10.0')).toMatchObject({ outcome: 'failed', message: expect.stringContaining('n’est plus valable') as string });
    expect(h.stored().highestVersion).toBeUndefined();
    expect(h.launched).toEqual([]);
  });

  it('avis plus ancien que le plus haut déjà lu : refusé et signalé, à la vérification comme à l’installation', async () => {
    const h = station();
    h.serve(notice('0.11.0', '2027-01-14'));
    expect((await h.u.check('manual')).outcome).toBe('available');
    expect(h.stored().highestVersion).toBe('0.11.0');
    h.serve(notice('0.10.0', '2027-01-14'));
    expect(await h.u.check('startup')).toMatchObject({ outcome: 'failed', alert: true, message: expect.stringMatching(/version 0\.10\.0.*déjà lu un avis pour la version 0\.11\.0/) as string });
    expect(await h.u.install('0.10.0')).toMatchObject({ outcome: 'failed', message: expect.stringContaining('remise en arrière') as string });
    expect(h.stored()).toMatchObject({ highestVersion: '0.11.0', lastCheckDay: '2026-12-15' });
    // Avis renouvelé de la même version, puis version suivante : acceptés.
    h.serve(notice('0.11.0', '2027-02-14'));
    expect((await h.u.check('manual')).outcome).toBe('available');
    h.serve(notice('0.12.0', '2027-02-14'));
    expect((await h.u.check('manual')).outcome).toBe('available');
    expect(h.stored().highestVersion).toBe('0.12.0');
  });

  it('changer de source garde le repère, même si une vérification l’a noté pendant la confirmation', async () => {
    const h: ReturnType<typeof station> = station({
      confirmSource: async () => {
        await h.u.check('manual');
        return true;
      },
    });
    h.serve(notice('0.11.0', '2027-01-14'));
    await h.u.setSettings({ source: { kind: 'url', url: 'https://autre.fr/v' } });
    expect(h.stored()).toEqual({ source: { kind: 'url', url: 'https://autre.fr/v' }, autoCheck: true, lastCheckDay: null, highestVersion: '0.11.0', highestVersionKey: trusted.id });
  });

  it('clé volée et numéro démesuré : la version de remplacement signée par la clé de secours passe, puis le repère de la clé retirée ne compte plus', async () => {
    const rescue = keyPair();
    const next = keyPair();
    const signedBy = (k: typeof rescue, version: string) => manifestFor(k.privateKey, k.trusted.id, bytes, version, { mutate: (p) => void (p['expiresAt'] = '2027-01-14') });
    const h = station({ keys: [trusted, { ...rescue.trusted, role: 'secours' }] });
    h.serve(notice('999999.0.0', '2027-01-14'));
    expect((await h.u.check('manual')).outcome).toBe('available');
    h.serve(signedBy(rescue, '0.12.0'));
    expect(await h.u.check('manual')).toMatchObject({ outcome: 'available', available: { version: '0.12.0' } });
    expect(h.stored()).toMatchObject({ highestVersion: '0.12.0', highestVersionKey: rescue.trusted.id });
    // Même poste, version de remplacement installée à la main : l'ancienne clé n'y est plus.
    const after = station({ keys: [next.trusted], stored: { source: { kind: 'url', url: 'https://exemple.fr/v' }, autoCheck: true, lastCheckDay: null, highestVersion: '999999.0.0', highestVersionKey: trusted.id } });
    after.serve(signedBy(next, '0.13.0'));
    expect(await after.u.check('manual')).toMatchObject({ outcome: 'available', available: { version: '0.13.0' } });
    expect(after.stored()).toMatchObject({ highestVersion: '0.13.0', highestVersionKey: next.trusted.id });
  });

  it('avis plus ancien que l’application installée à la main : « à jour », mais la source en retard est dite', async () => {
    const h = station({ currentVersion: '0.12.0' });
    h.serve(notice('0.11.0', '2027-01-14'));
    expect(await h.u.check('manual')).toMatchObject({ outcome: 'up_to_date', message: expect.stringContaining('version 0.11.0, plus ancienne') as string });
    h.serve(notice('0.12.0', '2027-01-14'));
    expect((await h.u.check('manual')).message).toBeUndefined();
  });
});

describe('installation possible ici', () => {
  it('seulement l’application installée pour ce compte sous Windows 64 bits ; arguments NSIS sans élévation', () => {
    const env = { ProgramFiles: 'C:\\Program Files', 'ProgramFiles(x86)': 'C:\\Program Files (x86)' };
    expect(cannotInstallReason(true, 'win32', 'x64', 'C:\\Users\\r\\AppData\\Local\\Programs\\Project OS\\Project OS.exe', env)).toBeNull();
    expect(cannotInstallReason(true, 'win32', 'x64', 'C:\\Program Files\\Project OS\\Project OS.exe', env)).toMatch(/tous les utilisateurs/);
    expect(cannotInstallReason(true, 'win32', 'x64', 'c:\\program files (x86)\\Project OS\\Project OS.exe', env)).toMatch(/tous les utilisateurs/);
    expect(cannotInstallReason(false, 'win32', 'x64', 'C:\\x.exe', env)).toMatch(/à la main/);
    expect(cannotInstallReason(true, 'linux', 'x64', '/opt/p', env)).toMatch(/à la main/);
    expect(cannotInstallReason(true, 'win32', 'arm64', 'C:\\x.exe', env)).toMatch(/à la main/);
    expect(NSIS_UPDATE_ARGS).toEqual(['/S', '--updated', '/currentuser', '--force-run']);
  });
});

describe('outils de publication', () => {
  it('keygen puis sign : l’avis produit est accepté par l’application avec la clé affichée ; garde sur le nom', () => {
    const dir = tmp('publication');
    const keyFile = join(dir, 'cle', 'update-signing-key.pem');
    // EFC-12 : phrase de passe générée par l'essai, donnée par la variable (aucun clavier ici).
    const passphrase = `essai ${randomBytes(12).toString('hex')}`;
    const keyEnv = { ...process.env, PROJECT_OS_UPDATE_KEY_PASSPHRASE: passphrase };
    const out = execFileSync(process.execPath, ['scripts/update/keygen.mjs', '--out', keyFile], { encoding: 'utf8', env: keyEnv });
    const id = /id: '([0-9a-f]{16})'/.exec(out)![1]!;
    const pem = JSON.parse(/publicKeyPem: (".*"),/.exec(out)![1]!) as string;
    expect(out).toMatch(/role: 'principale'/);
    expect(out).toMatch(/expiresAt: '\d{4}-\d{2}-\d{2}'/);
    // Clé privée chiffrée : illisible sans la phrase de passe.
    expect(readFileSync(keyFile, 'utf8')).toContain('-----BEGIN ENCRYPTED PRIVATE KEY-----');
    expect(() => createPrivateKey(readFileSync(keyFile))).toThrow();
    expect(createPrivateKey({ key: readFileSync(keyFile), format: 'pem', passphrase }).asymmetricKeyType).toBe('ed25519');
    expect(() => execFileSync(process.execPath, ['scripts/update/keygen.mjs', '--out', keyFile], { stdio: 'pipe', env: keyEnv })).toThrow();
    const installer = join(dir, 'Project-OS-Setup-0.10.0.exe');
    writeFileSync(installer, Buffer.from('installateur de test'));
    writeFileSync(join(dir, 'notes.txt'), 'Ligne 1\r\nLigne 2\r\n');
    // Sources des logiciels libres (D-361) : signature refusée sans le dossier sources-tierces à côté des installateurs.
    const refused = spawnSync(process.execPath, ['scripts/update/sign-release.mjs', installer, '--key', keyFile, '--version', '0.10.0'], { encoding: 'utf8', env: keyEnv });
    expect(refused.status).toBe(1);
    expect(refused.stderr).toMatch(/Sources des logiciels libres incomplètes[\s\S]*dossier des sources tierces absent/);
    expect(existsSync(join(dir, UPDATE_MANIFEST_NAME))).toBe(false);
    // Dossier d'essai : une archive factice exigée à la place des archives épinglées (aiguillage réservé aux essais).
    const sources = join(dir, 'sources-tierces');
    mkdirSync(join(sources, 'java'), { recursive: true });
    writeFileSync(join(sources, 'java', 'jdk-src.tar.gz'), 'sources');
    writeFileSync(join(sources, 'SOURCES-TIERCES.txt'), 'index');
    writeFileSync(join(sources, 'SHA256SUMS'), `${sha(Buffer.from('sources'))}  java/jdk-src.tar.gz\n`);
    const pins = join(dir, 'pins.json');
    writeFileSync(pins, JSON.stringify([{ path: 'java/jdk-src.tar.gz', sha256: sha(Buffer.from('sources')) }]));
    const signEnv = { ...keyEnv, PROJECT_OS_SOURCES_TIERCES_TEST_PINS: pins };
    // Phrase de passe fausse : rien n'est signé.
    const wrong = spawnSync(process.execPath, ['scripts/update/sign-release.mjs', installer, '--key', keyFile, '--version', '0.10.0'], {
      encoding: 'utf8',
      env: { ...signEnv, PROJECT_OS_UPDATE_KEY_PASSPHRASE: 'pas la bonne phrase de passe' },
    });
    expect(wrong.status).toBe(1);
    expect(wrong.stderr).toContain('Phrase de passe fausse');
    expect(existsSync(join(dir, UPDATE_MANIFEST_NAME))).toBe(false);
    const signed = execFileSync(process.execPath, ['scripts/update/sign-release.mjs', installer, '--key', keyFile, '--notes', join(dir, 'notes.txt'), '--version', '0.10.0', '--date', '2026-12-15'], { encoding: 'utf8', stdio: 'pipe', env: signEnv });
    expect(signed).toMatch(/Avis de version écrit/);
    const p = verifyUpdateManifest(readFileSync(join(dir, UPDATE_MANIFEST_NAME), 'utf8'), [{ id, publicKeyPem: pem, label: 'essai' }]);
    // SAP-14 : 30 jours de validité par défaut.
    const inDays = (n: number) => {
      const d = new Date();
      d.setDate(d.getDate() + n);
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    };
    expect(p.expiresAt).toBe(inDays(UPDATE_NOTICE_VALID_DAYS));
    // Renouvellement : même contenu, nouvelle date de fin ; un avis modifié ou d'une autre clé n'est pas renouvelé.
    const notice = join(dir, UPDATE_MANIFEST_NAME);
    execFileSync(process.execPath, ['scripts/update/sign-release.mjs', '--renouveler', notice, '--key', keyFile, '--valable', '45'], { stdio: 'pipe', env: keyEnv });
    const keys = [{ id, publicKeyPem: pem, label: 'essai' }];
    expect(verifyUpdateManifest(readFileSync(notice, 'utf8'), keys)).toEqual({ ...p, expiresAt: inDays(45) });
    const good = readFileSync(notice, 'utf8');
    writeFileSync(notice, good.replace('Ligne 1', 'Piège'));
    const forged = spawnSync(process.execPath, ['scripts/update/sign-release.mjs', '--renouveler', notice, '--key', keyFile], { encoding: 'utf8', env: keyEnv });
    expect(forged.status).toBe(1);
    expect(forged.stderr).toContain('rien n’a été renouvelé');
    expect(readFileSync(notice, 'utf8')).toBe(good.replace('Ligne 1', 'Piège'));
    for (const bad of ['0', '91', 'x']) expect(spawnSync(process.execPath, ['scripts/update/sign-release.mjs', '--renouveler', notice, '--key', keyFile, '--valable', bad], { encoding: 'utf8', env: keyEnv }).stderr).toContain('Durée de validité refusée');
    expect(p).toMatchObject({ version: '0.10.0', notes: 'Ligne 1\nLigne 2', installers: { leger: { file: 'Project-OS-Setup-0.10.0.exe', sha256: sha(readFileSync(installer)) } } });
    expect(p.installers.complet).toBeUndefined();
    // Les deux installateurs (D-334) : chacun dans son édition.
    const complet = join(dir, 'Project-OS-Setup-0.10.0-complet.exe');
    writeFileSync(complet, Buffer.from('installateur complet de test'));
    execFileSync(process.execPath, ['scripts/update/sign-release.mjs', installer, complet, '--key', keyFile, '--version', '0.10.0'], { stdio: 'pipe', env: signEnv });
    // Une archive altérée après préparation : refusée.
    writeFileSync(join(sources, 'java', 'jdk-src.tar.gz'), 'sources modifiées');
    const altered = spawnSync(process.execPath, ['scripts/update/sign-release.mjs', installer, '--key', keyFile, '--version', '0.10.0'], { encoding: 'utf8', env: signEnv });
    expect(altered.status).toBe(1);
    expect(altered.stderr).toContain('java/jdk-src.tar.gz : empreinte différente de SHA256SUMS.');
    writeFileSync(join(sources, 'java', 'jdk-src.tar.gz'), 'sources');
    const both = verifyUpdateManifest(readFileSync(join(dir, UPDATE_MANIFEST_NAME), 'utf8'), [{ id, publicKeyPem: pem, label: 'essai' }]);
    expect(both.installers.leger?.file).toBe('Project-OS-Setup-0.10.0.exe');
    expect(both.installers.complet).toEqual({ file: 'Project-OS-Setup-0.10.0-complet.exe', size: readFileSync(complet).length, sha256: sha(readFileSync(complet)) });
    const wrongName = join(dir, 'Project-OS-Setup-0.8.0.exe');
    writeFileSync(wrongName, 'x');
    expect(() => execFileSync(process.execPath, ['scripts/update/sign-release.mjs', wrongName, '--key', keyFile, '--version', '0.10.0'], { stdio: 'pipe', env: keyEnv })).toThrow();
  });

  it('keygen (EFC-12) : phrase de passe exigée et assez longue, rôle et date de fin contrôlés, rien d’écrit en cas de refus', () => {
    const dir = tmp('publication-refus');
    const run = (args: string[], env: Record<string, string | undefined>) =>
      spawnSync(process.execPath, ['scripts/update/keygen.mjs', ...args], { encoding: 'utf8', env: { ...process.env, PROJECT_OS_UPDATE_KEY_PASSPHRASE: undefined, ...env }, input: '' });
    const keyFile = join(dir, 'cle.pem');
    // Sans clavier ni variable : refus.
    const noTty = run(['--out', keyFile], {});
    expect(noTty.status).toBe(1);
    expect(noTty.stderr).toContain('PROJECT_OS_UPDATE_KEY_PASSPHRASE');
    expect(run(['--out', keyFile], { PROJECT_OS_UPDATE_KEY_PASSPHRASE: 'trop courte' }).stderr).toContain('Phrase de passe trop courte');
    const long = 'girafe cartable orage velours';
    expect(run(['--out', keyFile, '--role', 'autre'], { PROJECT_OS_UPDATE_KEY_PASSPHRASE: long }).stderr).toContain('Rôle « autre » refusé');
    expect(run(['--out', keyFile, '--expires', '2020-01-01'], { PROJECT_OS_UPDATE_KEY_PASSPHRASE: long }).stderr).toContain('dans le futur');
    expect(run(['--out', keyFile, '--expires', '01/01/2030'], { PROJECT_OS_UPDATE_KEY_PASSPHRASE: long }).stderr).toContain('Date de fin refusée');
    // Un jour qui n'existe pas au calendrier (que les postes tiendraient pour périmé) : refusé.
    expect(run(['--out', keyFile, '--expires', '2030-02-30'], { PROJECT_OS_UPDATE_KEY_PASSPHRASE: long }).stderr).toContain('un jour qui existe au calendrier');
    expect(run(['--out', keyFile, '--expires', '2031-02-29'], { PROJECT_OS_UPDATE_KEY_PASSPHRASE: long }).stderr).toContain('un jour qui existe au calendrier');
    expect(existsSync(keyFile)).toBe(false);
    const secours = run(['--out', keyFile, '--role', 'secours', '--expires', '2031-06-30'], { PROJECT_OS_UPDATE_KEY_PASSPHRASE: long });
    expect(secours.status).toBe(0);
    expect(secours.stdout).toMatch(/role: 'secours'/);
    expect(secours.stdout).toContain("expiresAt: '2031-06-30'");
    expect(secours.stdout).toContain('hors ligne');
  });

  it('date de fin d’une clé de confiance (EFC-12) : le dernier jour passe, le lendemain l’avis est refusé', () => {
    const { publicKey, privateKey } = generateKeyPairSync('ed25519');
    const pem = publicKey.export({ type: 'spki', format: 'pem' }).toString();
    const id = updateKeyIdOf(publicKey);
    const payload = JSON.stringify({ product: 'project-os', version: '0.10.0', publishedAt: '2026-12-15', expiresAt: '2099-12-31', notes: '', platform: 'win32-x64', installers: { leger: { file: 'Project-OS-Setup-0.10.0.exe', size: 3, sha256: sha(Buffer.from('abc')) } } });
    const text = JSON.stringify({ format: 1, keyId: id, payload, signature: sign(null, Buffer.from(payload, 'utf8'), privateKey).toString('base64') });
    const key: TrustedUpdateKey = { id, publicKeyPem: pem, label: 'essai', role: 'principale', expiresAt: '2027-03-31' };
    expect(verifyUpdateManifest(text, [key], new Date(2027, 2, 31, 23, 59)).version).toBe('0.10.0');
    expect(() => verifyUpdateManifest(text, [key], new Date(2027, 3, 1, 0, 0))).toThrow(/date de fin/);
    // Sans date de fin (clé d'avant la règle) : acceptée ; date illisible ou impossible : tenue pour périmée.
    expect(keyExpired({ ...key, expiresAt: undefined } as TrustedUpdateKey, new Date(2099, 0, 1))).toBe(false);
    expect(keyExpired({ ...key, expiresAt: '2027-02-30' }, new Date(2026, 0, 1))).toBe(true);
    expect(keyExpired({ ...key, expiresAt: 'bientôt' }, new Date(2026, 0, 1))).toBe(true);
  });
});

describe('réglage du poste et méthodes shell.*', () => {
  it('contrat : paramètres stricts', () => {
    expect(shellParams['shell.getUpdateState'].safeParse({}).success).toBe(true);
    const set = shellParams['shell.setUpdateSettings'];
    for (const ok of [{ source: 'none' }, { source: 'folder', folderPath: 'D:\\v' }, { source: 'url', url: 'https://x' }, { autoCheck: false }, {}]) expect(set.safeParse(ok).success, JSON.stringify(ok)).toBe(true);
    for (const bad of [{ source: 'ftp' }, { source: 'folder' }, { source: 'url' }, { folderPath: 'D:\\v' }, { source: 'url', url: 'https://x', folderPath: 'D:\\v' }, { source: { kind: 'folder', path: 'x' } }, { autoCheck: 'oui' }, { extra: 1 }]) expect(set.safeParse(bad).success, JSON.stringify(bad)).toBe(false);
    expect(shellParams['shell.checkForUpdate'].safeParse({ trigger: 'startup' }).success).toBe(true);
    expect(shellParams['shell.checkForUpdate'].safeParse({ trigger: 'souvent' }).success).toBe(false);
    expect(shellParams['shell.installUpdate'].safeParse({ version: '0.10.0' }).success).toBe(true);
    expect(shellParams['shell.installUpdate'].safeParse({}).success).toBe(false);
  });

  it('settings.json : absent = aucune source ; écrit puis relu ; illisible = aucune source sans perdre le reste', () => {
    const dir = tmp('reglages');
    const store = new AppSettingsStore(dir);
    expect(storedUpdateSettingsOf(store.get().updates)).toEqual({ source: null, autoCheck: true, lastCheckDay: null });
    store.update((d) => void (d.updates = { source: { kind: 'folder', path: '/v' }, autoCheck: false, lastCheckDay: '2026-12-15' }));
    expect(new AppSettingsStore(dir).get().updates).toEqual({ source: { kind: 'folder', path: '/v' }, autoCheck: false, lastCheckDay: '2026-12-15' });
    // SAP-14 : plus haute version lue, gardée ; illisible, elle est oubliée sans perdre la source.
    store.update((d) => void (d.updates = { ...d.updates!, highestVersion: '0.10.0' }));
    expect(new AppSettingsStore(dir).get().updates?.highestVersion).toBe('0.10.0');
    const damaged = JSON.parse(readFileSync(join(dir, 'settings.json'), 'utf8')) as { updates: Record<string, unknown> };
    writeFileSync(join(dir, 'settings.json'), JSON.stringify({ ...damaged, updates: { ...damaged.updates, highestVersion: 'dernière' } }));
    expect(new AppSettingsStore(dir).get().updates).toMatchObject({ source: { kind: 'folder', path: '/v' }, autoCheck: false });
    expect(new AppSettingsStore(dir).get().updates?.highestVersion).toBeUndefined();
    const raw = JSON.parse(readFileSync(join(dir, 'settings.json'), 'utf8')) as Record<string, unknown>;
    writeFileSync(join(dir, 'settings.json'), JSON.stringify({ ...raw, updates: { source: 42 } }));
    const again = new AppSettingsStore(dir).get();
    expect(again.updates).toBeUndefined();
    expect(again.desktopReminders).toBe(true);
  });

  it('les méthodes passent par le service du processus principal ; source refusée = VALIDATION ; sans service = UNSUPPORTED', async () => {
    const { trusted } = keyPair();
    const h = harness({ keys: [trusted] });
    const handlers = createShellHandlers(() => null, () => null, new SecretClipboard({ readText: () => '', writeText: () => undefined, clear: () => undefined }), undefined, () => null, undefined, undefined, h.u);
    expect(await handlers['shell.getUpdateState']!(undefined as never)).toMatchObject({ currentVersion: '0.9.0', enabled: true, canInstall: true, windowsSignature: 'not_yet' });
    await expect(Promise.resolve().then(() => handlers['shell.setUpdateSettings']!({ source: 'url', url: 'http://x' } as never))).rejects.toMatchObject({ code: 'VALIDATION' });
    expect(await handlers['shell.checkForUpdate']!({ trigger: 'manual' } as never)).toMatchObject({ outcome: 'no_source' });
    const dir = tmp('via-shell');
    expect(await handlers['shell.setUpdateSettings']!({ source: 'folder', folderPath: dir } as never)).toMatchObject({ settings: { source: { kind: 'folder', path: dir } } });
    expect(await handlers['shell.setUpdateSettings']!({ source: 'none' } as never)).toMatchObject({ settings: { source: null } });
    const bare = createShellHandlers(() => null, () => null, new SecretClipboard({ readText: () => '', writeText: () => undefined, clear: () => undefined }));
    expect(() => bare['shell.getUpdateState']!(undefined as never)).toThrow(/pas disponible/);
  });
});
