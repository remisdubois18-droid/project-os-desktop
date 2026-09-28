/**
 * Extensions à code (R-17, R-29 ; lot X2 du chantier N) : logique pure — manifeste additif, catalogue et portée des
 * permissions, format de signature — et sonde de l'isolation du processus principal (lecture de `/proc` simulée).
 */
import { generateKeyPairSync } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { signExtensionManifest, verifyExtensionSignature } from '../../src/backend/modules/extensions/signature';
import {
  allowedTypes,
  capabilityPermission,
  checkArchive,
  formatFingerprint,
  parseManifest,
  parseSignatureFile,
  scopeAllows,
  scopeText,
} from '../../src/core/extensions';
import { PLATFORM_ACTIVATION, linuxChecks, parseProcStatus, platformStatus, report, windowsChecks } from '../../src/main/extension-host/probe';

const SHA = 'b'.repeat(64);
const base = (extra: Record<string, unknown> = {}) =>
  JSON.stringify({
    format: 'project-os/extension',
    formatVersion: 1,
    id: 'exemple.code',
    name: 'Code',
    version: '1.0.0',
    compatibility: { minAppVersion: '0.0.0', formats: {} },
    permissions: ['data.read'],
    contributions: [],
    execution: { entry: 'code/main.js', sha256: SHA, api: 1 },
    ...extra,
  });
const blocking = (text: string) => parseManifest(text).findings.filter((f) => f.severity === 'blocking').map((f) => f.code);

describe('manifeste additif', () => {
  it('extension à code valide : `execution` conservé, aucune alerte « vide », permission du catalogue acceptée', () => {
    const { manifest, findings } = parseManifest(base());
    expect(findings).toEqual([]);
    expect(manifest.execution).toEqual({ entry: 'code/main.js', sha256: SHA, api: 1 });
  });

  it('déclaration du code invalide ou d’une interface plus récente : refus', () => {
    expect(blocking(base({ execution: { entry: 'code/../main.js', sha256: SHA, api: 1 } }))).toEqual(['execution']);
    expect(blocking(base({ execution: { entry: 'main.js', sha256: SHA, api: 1 } }))).toEqual(['execution']);
    expect(blocking(base({ execution: { entry: 'code/main.js', sha256: 'x', api: 1 } }))).toEqual(['execution']);
    expect(blocking(base({ execution: { entry: 'code/main.js', sha256: SHA, api: 1, main: 'x' } }))).toEqual(['execution']);
    expect(blocking(base({ execution: { entry: 'code/main.js', sha256: SHA, api: 2 } }))).toEqual(['compatibility']);
  });

  it('archive : seul le fichier de code déclaré et `extension.sig` sont admis ; code altéré ou absent refusé', () => {
    const { manifest } = parseManifest(base());
    const entry = (name: string, sha: string | null = SHA) => ({ name, size: 1, sha256: sha });
    expect(checkArchive(manifest, [entry('extension.json'), entry('code/main.js'), entry('extension.sig')])).toEqual([]);
    expect(checkArchive(manifest, [entry('extension.json'), entry('code/main.js', 'c'.repeat(64))]).map((f) => f.code)).toEqual(['checksum']);
    expect(checkArchive(manifest, [entry('extension.json')]).map((f) => f.code)).toEqual(['missing_file']);
    expect(checkArchive(manifest, [entry('extension.json'), entry('code/main.js'), entry('code/autre.js')]).map((f) => f.code)).toEqual(['executable']);
    // Extension déclarative : un `.js` reste refusé.
    const { manifest: decl } = parseManifest(base({ execution: undefined, permissions: [] }));
    expect(checkArchive(decl, [entry('extension.json'), entry('code/main.js')]).map((f) => f.code)).toEqual(['executable']);
  });
});

describe('catalogue et portée des permissions', () => {
  it('capacités de lecture seulement ; toute autre capacité inconnue', () => {
    expect(capabilityPermission('items.list')).toBe('data.read');
    expect(capabilityPermission('items.create')).toBeNull();
    expect(capabilityPermission('toString')).toBeNull();
    expect(capabilityPermission('__proto__')).toBeNull();
  });

  it('portée : projet et types', () => {
    const p1 = { projectId: 'p1', objectTypes: ['action'] };
    expect(scopeAllows(p1, { projectId: 'p1', typeKey: 'action' })).toBe(true);
    expect(scopeAllows(p1, { projectId: 'p1', typeKey: 'decision' })).toBe(false);
    expect(scopeAllows(p1, { projectId: 'p2', typeKey: 'action' })).toBe(false);
    expect(scopeAllows({ projectId: null, objectTypes: null }, { projectId: 'p9', typeKey: 'x' })).toBe(true);
    expect(allowedTypes([p1], 'p1')).toEqual(['action']);
    expect(allowedTypes([p1], 'p2')).toEqual([]);
    expect(allowedTypes([p1, { projectId: null, objectTypes: null }], 'p1')).toBeNull();
    expect(scopeText(p1, 'Projet A')).toBe('le projet « Projet A », types « action »');
  });
});

describe('signature', () => {
  it('format lu strictement ; empreinte groupée', () => {
    expect('error' in parseSignatureFile('pas du json')).toBe(true);
    expect('error' in parseSignatureFile('{"format":"project-os/extension-signature","formatVersion":1,"algorithm":"rsa"}')).toBe(true);
    expect(formatFingerprint('ab12cd34')).toBe('AB12 CD34');
  });

  it('Ed25519 : valide, octet modifié, autre clé, clé non Ed25519', () => {
    const { privateKey } = generateKeyPairSync('ed25519');
    const bytes = Buffer.from(base(), 'utf8');
    const sig = signExtensionManifest(bytes, privateKey, 'Éditeur');
    expect(verifyExtensionSignature(bytes, sig)).toMatchObject({ status: 'valid', publisher: 'Éditeur' });
    const altered = Buffer.from(bytes);
    altered[10] = altered[10]! ^ 1;
    expect(verifyExtensionSignature(altered, sig).status).toBe('invalid');
    const other = JSON.parse(sig);
    other.publicKey = Buffer.from(generateKeyPairSync('ed25519').publicKey.export({ format: 'der', type: 'spki' })).toString('base64');
    expect(verifyExtensionSignature(bytes, JSON.stringify(other)).status).toBe('invalid');
    const rsa = JSON.parse(sig);
    rsa.publicKey = Buffer.from(generateKeyPairSync('ec', { namedCurve: 'P-256' }).publicKey.export({ format: 'der', type: 'spki' })).toString('base64');
    expect(verifyExtensionSignature(bytes, JSON.stringify(rsa))).toMatchObject({ status: 'invalid', message: expect.stringContaining('Ed25519') });
    expect(verifyExtensionSignature(bytes, null).status).toBe('unsigned');
  });
});

describe('sonde de l’isolation (processus principal)', () => {
  const env = { platform: 'linux', noSandboxSwitch: false, uid: 1001 };

  it('disponibilité : plateformes non activées, --no-sandbox, root → indisponible, sans repli', () => {
    expect(platformStatus(env).available).toBe(true);
    expect(platformStatus({ ...env, noSandboxSwitch: true })).toMatchObject({ available: false, reason: expect.stringContaining('--no-sandbox') });
    expect(platformStatus({ ...env, uid: 0 })).toMatchObject({ available: false, reason: expect.stringContaining('root') });
    expect(platformStatus({ ...env, platform: 'win32', uid: undefined })).toMatchObject({ available: false, reason: expect.stringContaining('recette Windows') });
    expect(platformStatus({ ...env, platform: 'darwin' }).available).toBe(false);
    expect(platformStatus({ ...env, platform: 'freebsd' }).available).toBe(false);
    expect(PLATFORM_ACTIVATION.win32!.active).toBe(false);
  });

  it('Linux : bac à sable actif (valeurs mesurées) → vérifié ; --no-sandbox (valeurs mesurées) → non vérifié', () => {
    const io = (status: string, net: string) => ({
      read: () => status,
      link: (p: string) => (p === '/proc/self/ns/net' ? 'net:[4026531833]' : net),
    });
    const sandboxed = linuxChecks(855, io('Uid:\t1001\nNSpid:\t855\t4\t1\nNoNewPrivs:\t1\nSeccomp:\t2\n', 'net:[4026532266]'));
    expect(report('linux', sandboxed).verified).toBe(true);
    const open = linuxChecks(763, io('Uid:\t0\nNSpid:\t763\nNoNewPrivs:\t1\nSeccomp:\t0\n', 'net:[4026531833]'));
    const r = report('linux', open);
    expect(r.verified).toBe(false);
    expect(open.filter((c) => !c.ok).map((c) => c.name)).toEqual(['Filtre seccomp-bpf actif', 'Espace de noms PID propre', 'Espace de noms réseau distinct (aucune socket vers l’extérieur)']);
    // Illisible : non vérifié.
    const unreadable = linuxChecks(1, { read: () => { throw new Error('EACCES'); }, link: () => '' });
    expect(report('linux', unreadable).verified).toBe(false);
    expect(parseProcStatus('Seccomp:\t2\n')).toEqual({ seccomp: '2', noNewPrivs: null, nspid: [] });
  });

  it('Windows : bac à sable et niveau d’intégrité exigés', () => {
    expect(report('win32', windowsChecks({ sandboxed: true, integrityLevel: 'untrusted' })).verified).toBe(true);
    expect(report('win32', windowsChecks({ sandboxed: false, integrityLevel: 'medium' })).verified).toBe(false);
    expect(report('win32', windowsChecks(undefined)).verified).toBe(false);
    expect(report('win32', []).verified).toBe(false);
  });
});
