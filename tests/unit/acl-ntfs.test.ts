/**
 * CH-102 / SEC-D-5 — utilitaire de durcissement NTFS sous Windows (`src/backend/util/acl.ts`).
 * Les essais de DACL lisent la **vraie** ACL posée par le système (`icacls /save`, SDDL) — jamais une
 * affirmation sur ce que le code aurait voulu poser. La forme choisie : héritage retiré, deux
 * attributions explicites — compte courant (par SID) et SYSTEM (`S-1-5-18`) —, propagation NTFS pour
 * la descendance. Non-NTFS (FAT32/exFAT) : aucun volume de ce type sur la machine de recette — la
 * décision `unsupported` est vérifiée au niveau des fonctions pures et reste à confirmer sur support
 * réel (consigné dans `docs/securite/SEC102_ACL_NTFS.md`).
 *
 * Les principaux de la DACL sont comparés **résolus en SID**, jamais comme chaînes : Windows écrit la SDDL
 * avec des alias (`SY`, `BA`, `LA`…) et le compte administrateur intégré (RID 500, celui du poste hébergé
 * de recette) devient `LA` à la place de son SID complet. Les alias relatifs au poste sont résolus par
 * Windows lui-même (`RawSecurityDescriptor`) ; les alias universels le sont par une table propre à l'essai,
 * indépendante de celle du produit. L'exigence reste stricte : exactement le compte courant et SYSTEM.
 *
 * Les essais « flux simulé » rejouent, sous POSIX, la séquence d'appels d'`icacls` du produit contre un faux
 * poste : ils prouvent la logique (relecture, retrait, échec dit), jamais le comportement de Windows — c'est
 * le rôle des essais sous Windows réel, au-dessus.
 */
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  ACL_MARKER_FILE,
  SYSTEM_SID,
  aclJournalAction,
  aclStatusMessage,
  aclSupportedFileSystem,
  currentUserSid,
  foreignTrustees,
  hardenDirectory,
  hardenFile,
  hardenStationStorage,
  isCurrentUserTrustee,
  isWellFormedSid,
  parseDacl,
  parseWhoamiUserSid,
  readAclMarker,
  trusteeSid,
  volumeDriveLetter,
  volumeFileSystem,
} from '../../src/backend/util/acl';
import { systemFailure } from '../../src/backend/workspace/fs-failure';

/** Faux poste des essais « flux simulé » : quand `spawn` est posé, il remplace `spawnSync` (sinon, le vrai). */
interface FakeSpawnResult {
  status: number | null;
  stdout: string;
  stderr: string;
  error?: Error;
}
const sim = vi.hoisted(() => ({ spawn: null as null | ((cmd: string, args: string[]) => FakeSpawnResult) }));
vi.mock('node:child_process', async (importOriginal) => {
  const actual = await importOriginal<typeof import('node:child_process')>();
  return {
    ...actual,
    spawnSync: (cmd: string, args?: readonly string[], opts?: unknown) =>
      sim.spawn ? sim.spawn(cmd, [...(args ?? [])]) : actual.spawnSync(cmd, args as string[], opts as never),
  };
});

const WIN = process.platform === 'win32';

// SDDL RÉELLES relevées dans le journal de la recette Windows hébergée (windows-2022, compte administrateur
// `runneradmin`, RID 500 écrit `LA`) : le dossier durci, puis un fichier qui en hérite ; compte standard fictif.
const RUNNER_SID = 'S-1-5-21-1000861503-3182281758-1041194900-500';
const RUNNER_DIR = 'D:PAI(A;OICI;FA;;;SY)(A;OICI;FA;;;BA)(A;OICI;FA;;;LA)';
const RUNNER_CHILD = 'D:AI(A;ID;FA;;;SY)(A;ID;FA;;;BA)(A;ID;FA;;;LA)';
const STANDARD_SID = 'S-1-5-21-1111111111-2222222222-3333333333-1001';

/** Outil de `System32` par chemin absolu (comme le produit : un `icacls`/`whoami` POSIX en tête de `PATH` n'est pas le bon). */
const system32 = (...parts: string[]) => join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', ...parts);

/**
 * Supprime un dossier d'essai. Sous Windows, les ACL sont d'abord réinitialisées (héritage du parent rétabli,
 * `icacls /reset /T`) : un dossier durci par le produit — héritage retiré, compte courant + SYSTEM — doit rester
 * supprimable quel que soit l'état exact de sa DACL (compte standard ou administrateur). Meilleur effort ;
 * la suppression elle-même, avec reprises, dit toute erreur restante.
 */
function removeTestTree(path: string): void {
  if (WIN && existsSync(path)) spawnSync(system32('icacls.exe'), [path, '/reset', '/T', '/C', '/Q'], { timeout: 60_000, windowsHide: true });
  // 5 reprises à délai croissant (≈ 3 s au plus) : sous la limite des crochets de vitest (10 s).
  rmSync(path, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}

const dirs: string[] = [];
const tmp = (name: string) => {
  const d = mkdtempSync(join(tmpdir(), `pos-acl-${name}-`));
  dirs.push(d);
  return d;
};
afterEach(() => {
  sim.spawn = null;
  for (const d of dirs.splice(0)) removeTestTree(d);
});

/** SDDL réelle d'un chemin, lue par `icacls /save` (ligne 2 du fichier UTF-16LE). */
function sddlOf(path: string): string {
  const out = join(tmpdir(), `pos-acl-save-${randomBytes(4).toString('hex')}.txt`);
  const r = spawnSync(system32('icacls.exe'), [path, '/save', out], { encoding: 'utf8', timeout: 20_000, windowsHide: true });
  expect(r.error, 'icacls doit être disponible').toBeUndefined();
  expect(r.status).toBe(0);
  const text = readFileSync(out, 'utf16le').replace(/^\uFEFF/, '');
  rmSync(out, { force: true });
  return text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean)[1] ?? '';
}

/** Alias SDDL universels (norme SDDL, identiques sur tous les postes) → SID. Table de l'essai, pas celle du produit. */
const SDDL_UNIVERSAL: Record<string, string> = {
  SY: 'S-1-5-18',
  BA: 'S-1-5-32-544',
  BU: 'S-1-5-32-545',
  PU: 'S-1-5-32-547',
  WD: 'S-1-1-0',
  AU: 'S-1-5-11',
  IU: 'S-1-5-4',
  CO: 'S-1-3-0',
  OW: 'S-1-3-4',
};
const resolvedAliases = new Map<string, string>();

/**
 * SID d'un principal de SDDL. Un alias relatif au poste (`LA` : administrateur local, RID 500 ; `LG`) est résolu
 * par Windows lui-même — jamais deviné à partir du SID du compte courant, ce qui rendrait l'essai circulaire.
 */
function sidOfTrustee(token: string): string {
  if (/^S-1-/.test(token)) return token;
  const known = SDDL_UNIVERSAL[token] ?? resolvedAliases.get(token);
  if (known) return known;
  expect(token, 'alias SDDL à résoudre').toMatch(/^[A-Z]{2}$/);
  const command = `(New-Object System.Security.AccessControl.RawSecurityDescriptor 'D:(A;;FA;;;${token})').DiscretionaryAcl[0].SecurityIdentifier.Value`;
  const r = spawnSync(system32('WindowsPowerShell', 'v1.0', 'powershell.exe'), ['-NoProfile', '-NonInteractive', '-Command', command], {
    encoding: 'utf8',
    timeout: 30_000,
    windowsHide: true,
  });
  const sid = (r.stdout ?? '').trim();
  expect(sid, `l’alias SDDL « ${token} » n’a pas été résolu en SID par Windows : ${r.stderr || r.error?.message || r.stdout}`).toMatch(/^S-1-\d+(-\d+)+$/);
  resolvedAliases.set(token, sid);
  return sid;
}

/** Attribution d'une DACL, principal résolu en SID. */
interface Ace {
  type: string;
  flags: string;
  rights: string;
  sid: string;
}
interface Dacl {
  sddl: string;
  protected: boolean;
  aces: Ace[];
}

/** DACL réelle d'un chemin : SDDL de `icacls /save`, principaux résolus en SID. */
function daclOf(path: string): Dacl {
  const sddl = sddlOf(path);
  const controls = /^D:([A-Z]*)/.exec(sddl);
  expect(controls, `SDDL inattendue pour ${path} : ${sddl}`).not.toBeNull();
  const aces = [...sddl.matchAll(/\((\w+);([^;()]*);([^;()]*);[^;()]*;[^;()]*;([^;()]+)\)/g)].map((m) => ({
    type: m[1]!,
    flags: m[2]!,
    rights: m[3]!,
    sid: sidOfTrustee(m[4]!),
  }));
  return { sddl, protected: controls![1]!.includes('P'), aces };
}

/**
 * Rejoue la pose d'`icacls` en deux temps sur un dossier neuf (SDDL après chaque étape, propriétaire) : indice sur
 * l'origine d'une attribution inattendue — héritée, explicite ou convertie. N'est appelée qu'à l'échec d'un essai.
 */
function probeStages(): string {
  const probe = mkdtempSync(join(tmpdir(), 'pos-acl-probe-'));
  try {
    const run = (args: string[]) => spawnSync(system32('icacls.exe'), [probe, ...args], { encoding: 'utf8', timeout: 20_000, windowsHide: true }).status;
    const stages = [`neuf : ${sddlOf(probe)}`];
    const inheritance = run(['/inheritance:r']);
    stages.push(`après /inheritance:r (code ${String(inheritance)}) : ${sddlOf(probe)}`);
    const grant = run(['/grant:r', `*${currentUserSid()!}:(OI)(CI)F`, `*${SYSTEM_SID}:(OI)(CI)F`]);
    stages.push(`après /grant:r (code ${String(grant)}) : ${sddlOf(probe)}`);
    const owner = spawnSync(system32('WindowsPowerShell', 'v1.0', 'powershell.exe'), ['-NoProfile', '-NonInteractive', '-Command', `(Get-Acl -LiteralPath '${probe.replace(/'/g, "''")}').Owner`], {
      encoding: 'utf8',
      timeout: 30_000,
      windowsHide: true,
    });
    stages.push(`propriétaire : ${(owner.stdout ?? '').trim() || (owner.stderr ?? '').trim()}`);
    return stages.join('\n    ');
  } catch (e) {
    return `sonde impossible : ${e instanceof Error ? e.message : String(e)}`;
  } finally {
    removeTestTree(probe);
  }
}

/** Pièces utiles à l'analyse d'un écart (SDDL brute, SID résolus, compte courant, DACL du parent d'où vient l'héritage, sonde). */
function diagnose(path: string, d: Dacl): string {
  let parent = 'illisible';
  try {
    parent = sddlOf(dirname(path));
  } catch {
    /* le parent n'est qu'un indice */
  }
  return [
    `chemin : ${path}`,
    `SDDL : ${d.sddl}`,
    `SID résolus : ${d.aces.map((a) => `${a.sid} [${a.flags || '-'};${a.rights}]`).join(' ')}`,
    `compte courant : ${String(currentUserSid())}`,
    `SDDL du parent : ${parent}`,
    `sonde icacls sur un dossier neuf :\n    ${probeStages()}`,
  ].join('\n  ');
}

function check(ok: boolean, message: () => string): void {
  if (!ok) throw new Error(message());
}

/** Les SID de la DACL sont exactement ceux attendus (ordre indifférent) : le compte courant et SYSTEM. */
function expectOnlyOwnerAndSystem(path: string, d: Dacl): void {
  const got = d.aces.map((a) => a.sid).sort();
  const want = [currentUserSid()!, SYSTEM_SID].sort();
  check(got.length === want.length && got.every((s, i) => s === want[i]), () => `attendu exactement ${want.join(' + ')}, relevé ${got.join(' + ')}\n  ${diagnose(path, d)}`);
}

/** Racine durcie : héritage retiré, exactement le compte courant et SYSTEM en pleins droits (héritables pour un dossier). */
function expectHardened(path: string, kind: 'dir' | 'file'): void {
  const d = daclOf(path);
  check(d.protected, () => `héritage non retiré\n  ${diagnose(path, d)}`);
  expectOnlyOwnerAndSystem(path, d);
  const flags = kind === 'dir' ? 'OICI' : '';
  check(d.aces.every((a) => a.type === 'A' && a.rights === 'FA' && a.flags === flags), () => `attributions attendues (A;${flags};FA)\n  ${diagnose(path, d)}`);
}

/** Descendant d'une racine durcie : les mêmes deux principaux, reçus en héritage (`ID`), héritage non bloqué. */
function expectInherited(path: string): void {
  const d = daclOf(path);
  check(!d.protected, () => `héritage bloqué sur un descendant\n  ${diagnose(path, d)}`);
  expectOnlyOwnerAndSystem(path, d);
  check(d.aces.every((a) => a.type === 'A' && a.rights === 'FA' && a.flags.includes('ID')), () => `attributions héritées attendues (A;…ID;FA)\n  ${diagnose(path, d)}`);
}

// Délai large : la résolution des alias SDDL relatifs au poste (PowerShell, démarrage à froid) et les relectures
// `icacls /save` s'ajoutent à la pose ; un poste hébergé lent ne doit pas faire échouer l'essai pour un délai.
describe.skipIf(!WIN)('acl.ts — icacls réel sous Windows (CH-102, SEC-D-5)', { timeout: 60_000 }, () => {
  it('currentUserSid : SID du compte courant (whoami)', () => {
    expect(isWellFormedSid(currentUserSid() ?? '')).toBe(true);
  });

  it('volumeDriveLetter : lettre du volume ; UNC indéterminable', () => {
    expect(volumeDriveLetter('C:\\')).toBe('C:');
    expect(volumeDriveLetter('c:\\dossier\\sous')).toBe('C:');
    expect(volumeDriveLetter('\\\\serveur\\partage\\dossier')).toBeNull();
  });

  it('volumeFileSystem : le volume temporaire de la recette est NTFS', () => {
    expect(volumeFileSystem(tmpdir())).toBe('NTFS');
  });

  it('hardenDirectory : DACL limitée au compte courant et à SYSTEM (SID résolus), héritage retiré, marqueur posé', () => {
    const dir = tmp('dir');
    writeFileSync(join(dir, 'deja-la.txt'), 'avant');
    const status = hardenDirectory(dir);
    expect(status).toEqual({ kind: 'applied' });
    const sid = currentUserSid()!;

    // Racine : héritage bloqué, exactement le compte courant et SYSTEM. Compte standard ou administrateur
    // (RID 500 : Windows écrit `LA` à la place du SID), le groupe Administrateurs n'a pas d'attribution.
    expectHardened(dir, 'dir');

    // Propagation NTFS : le fichier présent avant le durcissement a reçu les deux ACE en héritage.
    expectInherited(join(dir, 'deja-la.txt'));
    // Et un fichier créé après hérite pareil.
    writeFileSync(join(dir, 'apres.txt'), 'apres');
    expectInherited(join(dir, 'apres.txt'));

    // Marqueur : chemin et compte liés ; second appel sauté.
    const marker = readAclMarker(dir);
    expect(marker).toMatchObject({ sid, directory: dir });
    expect(existsSync(join(dir, ACL_MARKER_FILE))).toBe(true);
    expect(hardenDirectory(dir)).toEqual({ kind: 'skipped' });
  });

  it('hardenDirectory : une attribution explicite préexistante à un autre principal (Administrateurs, Utilisateurs) est retirée', () => {
    // `/inheritance:r` ne retire que les ACE héritées : des attributions explicites déjà posées sur la racine
    // (dossier repris ou déplacé) survivraient à `/grant:r`, qui ne remplace que les principaux nommés.
    const dir = tmp('explicite');
    for (const sid of ['S-1-5-32-544', 'S-1-5-32-545']) {
      const r = spawnSync(system32('icacls.exe'), [dir, '/grant', `*${sid}:(OI)(CI)F`], { encoding: 'utf8', timeout: 20_000, windowsHide: true });
      expect(r.status, `icacls /grant ${sid} : ${r.stderr || r.stdout}`).toBe(0);
    }
    const before = daclOf(dir);
    // Précondition de l'essai : les attributions explicites sont bien là (sinon l'essai ne prouverait rien).
    for (const sid of ['S-1-5-32-544', 'S-1-5-32-545']) {
      check(before.aces.some((a) => a.sid === sid && !a.flags.includes('ID')), () => `attribution explicite de ${sid} absente avant le durcissement\n  ${diagnose(dir, before)}`);
    }
    expect(hardenDirectory(dir)).toEqual({ kind: 'applied' });
    expectHardened(dir, 'dir');
  });

  it('hardenDirectory : un dossier copié est redurci (marqueur lié à l’ancien chemin)', () => {
    const src = tmp('src');
    hardenDirectory(src);
    const copy = join(tmp('copy-root'), 'espace-copie');
    mkdirSync(join(copy, '..'), { recursive: true });
    cpSync(src, copy, { recursive: true });
    // La copie porte le marqueur de l'original, lié à un autre chemin : re-durcissement.
    expect(hardenDirectory(copy)).toEqual({ kind: 'applied' });
    expect(readAclMarker(copy)?.directory).toBe(copy);
    expectHardened(copy, 'dir');
  });

  it('hardenFile : DACL limitée au compte courant et à SYSTEM sur le fichier (SID résolus)', () => {
    const dir = tmp('file-dir');
    const file = join(dir, 'coffre.posvault');
    writeFileSync(file, 'coffre');
    expect(hardenFile(file)).toEqual({ kind: 'applied' });
    expectHardened(file, 'file');
  });

  it('échecs lisibles, jamais silencieux : dossier ou fichier introuvable', () => {
    const missing = join(tmp('x'), 'inexistant');
    const d = hardenDirectory(missing);
    expect(d.kind).toBe('failed');
    if (d.kind === 'failed') expect(d.reason).toContain('introuvable');
    expect(aclStatusMessage(missing, d)).toContain('durcissement');
    const f = hardenFile(missing);
    expect(f.kind).toBe('failed');
  });

  it('hardenStationStorage : réglages durcis, fichiers sensibles héritent, coffre externe durci à part', () => {
    const root = tmp('settings');
    const secrets = join(root, 'secrets.json');
    const posvault = join(root, 'coffre.posvault');
    writeFileSync(secrets, '{}');
    writeFileSync(posvault, 'coffre');
    mkdirSync(join(root, 'hosting'), { recursive: true });
    writeFileSync(join(root, 'hosting', 'etat-initial-1.zip'), 'zip');
    // Coffre applicatif déclaré dans le dossier : couvert par l'héritage.
    writeFileSync(join(root, 'vault.json'), JSON.stringify({ vault: { path: posvault } }));
    let out = hardenStationStorage(root);
    expect(out).toHaveLength(1);
    expect(out[0]).toMatchObject({ path: root, kind: 'applied' });
    expectHardened(root, 'dir');
    expectInherited(secrets);
    expectInherited(posvault);
    expectInherited(join(root, 'hosting', 'etat-initial-1.zip'));

    // Coffre déclaré hors du dossier : durci lui-même, parent jamais touché.
    const outside = tmp('outside');
    const vaultFile = join(outside, 'coffre.posvault');
    writeFileSync(vaultFile, 'coffre');
    writeFileSync(join(root, 'vault.json'), JSON.stringify({ vault: { path: vaultFile } }));
    rmSync(join(root, ACL_MARKER_FILE), { force: true }); // marqueur posé : le dossier serait sauté
    out = hardenStationStorage(root);
    expect(out).toHaveLength(2);
    expect(out[1]).toMatchObject({ path: vaultFile, kind: 'applied' });
    expectHardened(vaultFile, 'file');
    // Le dossier voisin du coffre, choisi par l'utilisateur, garde ses droits : héritage non bloqué, ACE héritées
    // du parent encore là (jamais réduit au compte courant et à SYSTEM).
    const neighbour = daclOf(outside);
    check(!neighbour.protected && neighbour.aces.some((a) => a.flags.includes('ID')), () => `le dossier voisin a été touché\n  ${diagnose(outside, neighbour)}`);
    check(neighbour.aces.length > 2 || neighbour.aces.some((a) => a.sid !== currentUserSid() && a.sid !== SYSTEM_SID), () => `le dossier voisin a perdu ses droits hérités\n  ${diagnose(outside, neighbour)}`);

    // Sans coffre déclaré : seul le dossier est rendu.
    rmSync(join(root, 'vault.json'), { force: true });
    out = hardenStationStorage(root);
    expect(out).toHaveLength(1);
    expect(out[0]!.kind).toBe('skipped');
  });

  it('chemin relatif refusé', () => {
    expect(hardenDirectory('relatif\\dossier')).toMatchObject({ kind: 'failed' });
    expect(hardenFile('relatif\\fichier')).toMatchObject({ kind: 'failed' });
  });
});

describe('acl.ts — décisions pures (toute plateforme)', () => {
  // Sorties `whoami /user` reconstituées (comptes fictifs) : tableau Windows, en français et en anglais.
  const whoami = (name: string, sid: string, fr = true) =>
    fr
      ? `\r\nINFORMATIONS SUR L'UTILISATEUR\r\n------------------------------\r\n\r\nNom d'utilisateur        SID\r\n======================== =============================================\r\n${name} ${sid}\r\n`
      : `\nUSER INFORMATION\n----------------\n\nUser Name        SID\n================ ==============================================\n${name} ${sid}\n`;

  it('parseWhoamiUserSid : compte local ou de domaine (S-1-5-21-…) et compte Entra ID (S-1-12-1-…) — revue zone 1 M-3', () => {
    expect(parseWhoamiUserSid(whoami('poste-07\\utilisateur.test', 'S-1-5-21-1111111111-2222222222-3333333333-1001'))).toBe('S-1-5-21-1111111111-2222222222-3333333333-1001');
    expect(parseWhoamiUserSid(whoami('azuread\\camille.essai', 'S-1-12-1-1234567890-1234567890-1234567890-1234567890', false))).toBe('S-1-12-1-1234567890-1234567890-1234567890-1234567890');
    // Nom avec espaces et chiffres : seule la dernière colonne est lue, jamais un fragment du nom.
    expect(parseWhoamiUserSid(whoami('poste 07\\essai S-1-5-21 2024', 'S-1-5-21-10-20-30-500'))).toBe('S-1-5-21-10-20-30-500');
    // Forme CSV (`/fo csv`) : guillemets retirés.
    expect(parseWhoamiUserSid('"azuread\\camille.essai","S-1-12-1-1-2-3-4"\r\n')).toBe('S-1-12-1-1-2-3-4');
  });

  it('parseWhoamiUserSid : aucune ligne terminée par un SID bien formé → null (le durcissement se refuse)', () => {
    expect(parseWhoamiUserSid('')).toBeNull();
    expect(parseWhoamiUserSid('ERREUR : option non valide « /user ».')).toBeNull();
    expect(parseWhoamiUserSid(whoami('poste\\x', 'S-1-5'))).toBeNull();
    expect(parseWhoamiUserSid(whoami('poste\\x', 'S-2-5-21-1'))).toBeNull();
  });

  it('isWellFormedSid : révision 1, autorité ≤ 2^48 − 1, 1 à 15 sous-autorités ≤ 2^32 − 1', () => {
    for (const ok of ['S-1-5-18', 'S-1-5-21-1-2-3-1001', 'S-1-12-1-4294967295-1-2-3', 'S-1-281474976710655-1']) expect(isWellFormedSid(ok)).toBe(true);
    for (const bad of ['S-1-5', 'S-1-5-', 'S-1-5-4294967296', 'S-1-281474976710656-1', `S-1-5${'-1'.repeat(16)}`, 's-1-5-18', 'S-1-5-18 ', 'S-1-5-21-a']) {
      expect(isWellFormedSid(bad)).toBe(false);
    }
  });

  it('aclSupportedFileSystem : NTFS/ReFS durcissables ; FAT/exFAT/UDF non ; inconnu : tentative', () => {
    expect(aclSupportedFileSystem('NTFS')).toBe(true);
    expect(aclSupportedFileSystem('ReFS')).toBe(true);
    expect(aclSupportedFileSystem('FAT32')).toBe(false);
    expect(aclSupportedFileSystem('exFAT')).toBe(false);
    expect(aclSupportedFileSystem('UDF')).toBe(false);
    expect(aclSupportedFileSystem(null)).toBe(true);
  });

  it('aclJournalAction : posé → hardened ; non-NTFS → unsupported ; échec/indisponible → failed ; sauté/déjà dit → rien', () => {
    expect(aclJournalAction({ kind: 'applied' })).toBe('security.acl.hardened');
    expect(aclJournalAction({ kind: 'unsupported', fileSystem: 'exFAT' })).toBe('security.acl.unsupported');
    expect(aclJournalAction({ kind: 'failed', reason: 'x' })).toBe('security.acl.failed');
    expect(aclJournalAction({ kind: 'unavailable', reason: 'x' })).toBe('security.acl.failed');
    expect(aclJournalAction({ kind: 'skipped' })).toBeNull();
    expect(aclJournalAction({ kind: 'failed', reason: 'x', repeat: true })).toBeNull();
  });

  it('aclStatusMessage : le repli hors NTFS est dit honnêtement', () => {
    expect(aclStatusMessage('x', { kind: 'unsupported', fileSystem: 'exFAT' })).toContain('exFAT');
    expect(aclStatusMessage('x', { kind: 'unsupported', fileSystem: 'exFAT' })).toContain('emplacement');
    expect(aclStatusMessage('x', { kind: 'applied' })).toContain('durcis');
  });

  it('readAclMarker : absent ou illisible → null (jamais une erreur)', () => {
    const dir = mkdtempSync(join(tmpdir(), 'pos-acl-marker-'));
    dirs.push(dir);
    expect(readAclMarker(dir)).toBeNull();
    writeFileSync(join(dir, ACL_MARKER_FILE), 'pas du json');
    expect(readAclMarker(dir)).toBeNull();
    writeFileSync(join(dir, ACL_MARKER_FILE), JSON.stringify({ v: 1, directory: dir, sid: 'S-1-5-18', at: 'x' }));
    expect(readAclMarker(dir)).toMatchObject({ sid: 'S-1-5-18' });
  });

  it('parseDacl : SDDL du poste hébergé — héritage bloqué ou non, principaux dans l’ordre, alias conservés', () => {
    const dir = parseDacl(RUNNER_DIR);
    expect(dir.protected).toBe(true);
    expect(dir.entries).toEqual([
      { type: 'A', flags: 'OICI', rights: 'FA', trustee: 'SY' },
      { type: 'A', flags: 'OICI', rights: 'FA', trustee: 'BA' },
      { type: 'A', flags: 'OICI', rights: 'FA', trustee: 'LA' },
    ]);
    const child = parseDacl(RUNNER_CHILD);
    expect(child.protected).toBe(false);
    expect(child.entries.map((e) => `${e.flags}:${e.trustee}`)).toEqual(['ID:SY', 'ID:BA', 'ID:LA']);
    // Forme du poste du propriétaire (compte standard) : SID littéral, dernière attribution.
    expect(parseDacl(`D:PAI(A;OICI;FA;;;SY)(A;OICI;FA;;;${STANDARD_SID})`).entries.at(-1)?.trustee).toBe(STANDARD_SID);
    // Refus, SACL ignorée, texte sans DACL, vide : jamais d’exception.
    expect(parseDacl('D:P(D;;FA;;;WD)(A;;FA;;;SY)S:(AU;SA;FA;;;WD)').entries.map((e) => `${e.type}:${e.trustee}`)).toEqual(['D:WD', 'A:SY']);
    expect(parseDacl('')).toEqual({ protected: false, entries: [] });
    expect(parseDacl('pas une SDDL')).toEqual({ protected: false, entries: [] });
  });

  it('foreignTrustees : le compte administrateur RID 500 (alias LA) est le compte courant ; Administrateurs (BA) est étranger', () => {
    const entries = parseDacl(RUNNER_DIR).entries;
    // Ancienne hypothèse des essais : chercher la chaîne « S-1-5-21-…-500 » — absente, Windows écrit « LA ».
    expect(RUNNER_DIR).not.toContain(RUNNER_SID);
    expect(isCurrentUserTrustee('LA', RUNNER_SID)).toBe(true);
    expect(foreignTrustees(entries, RUNNER_SID)).toEqual(['BA']);
    // Les deux seuls principaux voulus : plus rien d'étranger.
    expect(foreignTrustees(parseDacl('D:PAI(A;OICI;FA;;;SY)(A;OICI;FA;;;LA)').entries, RUNNER_SID)).toEqual([]);
    // Compte standard (poste du propriétaire) : SID littéral, aucun alias.
    expect(foreignTrustees(parseDacl(`D:PAI(A;OICI;FA;;;SY)(A;OICI;FA;;;${STANDARD_SID})`).entries, STANDARD_SID)).toEqual([]);
    expect(foreignTrustees(parseDacl(`D:PAI(A;OICI;FA;;;SY)(A;OICI;FA;;;BA)(A;OICI;FA;;;${STANDARD_SID})`).entries, STANDARD_SID)).toEqual(['BA']);
    // SYSTEM par son SID littéral ; Entra ID (S-1-12-1-…) sans alias.
    expect(foreignTrustees(parseDacl('D:P(A;;FA;;;S-1-5-18)(A;;FA;;;S-1-12-1-1-2-3-4)').entries, 'S-1-12-1-1-2-3-4')).toEqual([]);
  });

  it('foreignTrustees : LA/LG ne désignent le compte courant que pour un compte de RID 500/501 ; chaque étranger une seule fois', () => {
    expect(isCurrentUserTrustee('LA', STANDARD_SID)).toBe(false);
    expect(isCurrentUserTrustee('LG', 'S-1-5-21-1-2-3-501')).toBe(true);
    expect(isCurrentUserTrustee('LA', 'S-1-12-1-1-2-3-500')).toBe(false);
    expect(isCurrentUserTrustee(STANDARD_SID.toLowerCase(), STANDARD_SID)).toBe(true);
    const entries = parseDacl(`D:P(A;;FA;;;SY)(A;;FA;;;${STANDARD_SID})(A;;FA;;;LA)(D;;FA;;;BA)(A;;FA;;;BA)(A;;FA;;;WD)`).entries;
    expect(foreignTrustees(entries, STANDARD_SID)).toEqual(['LA', 'BA', 'WD']);
  });

  it('trusteeSid : alias universels → SID ; SID littéral conservé ; alias relatif au poste ou SYSTEM → null (jamais retirés)', () => {
    expect(trusteeSid('BA')).toBe('S-1-5-32-544');
    expect(trusteeSid('ba')).toBe('S-1-5-32-544');
    expect(trusteeSid('BU')).toBe('S-1-5-32-545');
    expect(trusteeSid('WD')).toBe('S-1-1-0');
    expect(trusteeSid('AU')).toBe('S-1-5-11');
    expect(trusteeSid('S-1-5-21-1-2-3-1001')).toBe('S-1-5-21-1-2-3-1001');
    expect(trusteeSid('LA')).toBeNull();
    expect(trusteeSid('DA')).toBeNull();
    expect(trusteeSid('SY')).toBeNull();
    expect(trusteeSid('')).toBeNull();
  });
});

/**
 * Flux de durcissement rejoué sous POSIX contre un FAUX poste Windows (`spawnSync` et `process.platform`
 * remplacés) : prouve la logique de relecture / retrait / échec dit, pas le comportement de Windows.
 */
describe.skipIf(WIN)('acl.ts — flux de relecture de la DACL, poste Windows simulé', () => {
  /** Alias universels que le faux `icacls /remove` sait désigner. */
  const FAKE_ALIAS_SIDS: Record<string, string> = { BA: 'S-1-5-32-544', BU: 'S-1-5-32-545', WD: 'S-1-1-0' };

  interface Fake {
    userSid: string;
    /** Principal du compte courant tel que la SDDL l'écrit (`LA` pour le RID 500, SID sinon). */
    userToken: string;
    /** Attributions qui survivent à `/inheritance:r /grant:r` (le défaut observé sur le poste hébergé). */
    survivors: string[];
    removeWorks: boolean;
    saveWorks: boolean;
    /** DACL courante du faux dossier, principaux en alias SDDL. */
    dacl: string[];
    calls: string[][];
  }
  const fake = (over: Partial<Fake> = {}): Fake => {
    const f: Fake = { userSid: STANDARD_SID, userToken: STANDARD_SID, survivors: [], removeWorks: true, saveWorks: true, dacl: ['SY', 'BA', 'LA'], calls: [], ...over };
    sim.spawn = (cmd, args) => {
      const ok = (stdout = ''): FakeSpawnResult => ({ status: 0, stdout, stderr: '' });
      const tool = basename(cmd).toLowerCase();
      if (tool.startsWith('whoami')) return ok(`\r\nINFORMATIONS SUR L'UTILISATEUR\r\n\r\nNom d'utilisateur SID\r\n======= =====\r\nposte\\essai ${f.userSid}\r\n`);
      if (tool.startsWith('powershell')) return ok('NTFS');
      if (!tool.startsWith('icacls')) return { status: 1, stdout: '', stderr: `outil inattendu : ${cmd}` };
      f.calls.push(args);
      const op = args[1] ?? '';
      if (op === '/inheritance:r') {
        f.dacl = [f.userToken, 'SY', ...f.survivors];
        return ok('Traitement réussi de 1 fichiers');
      }
      if (op === '/save') {
        if (!f.saveWorks) return { status: 1, stdout: '', stderr: 'lecture refusée' };
        const sddl = `D:PAI${f.dacl.map((t) => `(A;OICI;FA;;;${t})`).join('')}`;
        writeFileSync(args[2]!, `﻿${basename(args[0]!)}\r\n${sddl}\r\n\r\n`, 'utf16le');
        return ok();
      }
      if (op === '/remove') {
        const sid = (args[2] ?? '').replace(/^\*/, '');
        if (f.removeWorks) f.dacl = f.dacl.filter((t) => FAKE_ALIAS_SIDS[t] !== sid && t !== sid);
        return ok('Traitement réussi de 1 fichiers');
      }
      return { status: 1, stdout: '', stderr: `option inattendue : ${op}` };
    };
    return f;
  };

  /** Module `acl` neuf (cache du SID, statuts déjà dits) pour chaque essai. */
  async function freshAcl() {
    vi.resetModules();
    return await import('../../src/backend/util/acl');
  }
  /** Joue `fn` comme si le poste était Windows (`process.platform` seul, rétabli aussitôt). */
  function asWindows<T>(fn: () => T): T {
    const original = Object.getOwnPropertyDescriptor(process, 'platform')!;
    Object.defineProperty(process, 'platform', { ...original, value: 'win32' });
    try {
      return fn();
    } finally {
      Object.defineProperty(process, 'platform', original);
    }
  }
  const removals = (f: Fake) => f.calls.filter((c) => c[1] === '/remove').map((c) => c[2]);

  it('compte administrateur RID 500 : l’attribution Administrateurs laissée par la pose est retirée, la DACL finale est conforme', async () => {
    const f = fake({ userSid: RUNNER_SID, userToken: 'LA', survivors: ['BA'] });
    const dir = tmp('sim-admin');
    const acl = await freshAcl();
    expect(asWindows(() => acl.hardenDirectory(dir))).toEqual({ kind: 'applied' });
    expect(removals(f)).toEqual(['*S-1-5-32-544']);
    expect(f.dacl).toEqual(['LA', 'SY']);
    expect(acl.readAclMarker(dir)).toMatchObject({ sid: RUNNER_SID, directory: dir });
    // Pose, relecture, retrait, relecture de confirmation — dans cet ordre.
    expect(f.calls.map((c) => c[1])).toEqual(['/inheritance:r', '/save', '/remove', '/save']);
  });

  it('compte standard : DACL déjà conforme → relue une fois, rien n’est retiré (aucun appel de trop)', async () => {
    const f = fake();
    const dir = tmp('sim-standard');
    const acl = await freshAcl();
    expect(asWindows(() => acl.hardenDirectory(dir))).toEqual({ kind: 'applied' });
    expect(removals(f)).toEqual([]);
    expect(f.dacl).toEqual([STANDARD_SID, 'SY']);
    expect(f.calls.map((c) => c[1])).toEqual(['/inheritance:r', '/save']);
  });

  it('plusieurs principaux étrangers (Administrateurs, Utilisateurs, Tout le monde) : chacun retiré, compte courant et SYSTEM jamais touchés', async () => {
    const f = fake({ survivors: ['BA', 'BU', 'WD'] });
    const dir = tmp('sim-multi');
    const acl = await freshAcl();
    expect(asWindows(() => acl.hardenDirectory(dir))).toEqual({ kind: 'applied' });
    expect(removals(f)).toEqual(['*S-1-5-32-544', '*S-1-5-32-545', '*S-1-1-0']);
    expect(f.dacl).toEqual([STANDARD_SID, 'SY']);
  });

  it('reliquat qui résiste au retrait : échec DIT (jamais « durci »), aucun marqueur, journal security.acl.failed', async () => {
    const f = fake({ userSid: RUNNER_SID, userToken: 'LA', survivors: ['BA'], removeWorks: false });
    const dir = tmp('sim-resiste');
    const acl = await freshAcl();
    const status = asWindows(() => acl.hardenDirectory(dir));
    expect(status.kind).toBe('failed');
    if (status.kind === 'failed') expect(status.reason).toContain('BA');
    expect(acl.readAclMarker(dir)).toBeNull();
    expect(acl.aclJournalAction(status)).toBe('security.acl.failed');
    expect(acl.aclStatusMessage(dir, status)).toContain('a échoué');
    expect(f.calls.map((c) => c[1])).toEqual(['/inheritance:r', '/save', '/remove', '/save']);
  });

  it('principal étranger relatif au poste (alias sans SID fixe) : rien n’est retiré à l’aveugle, échec dit', async () => {
    const f = fake({ userSid: STANDARD_SID, userToken: STANDARD_SID, survivors: ['DA'] });
    const dir = tmp('sim-relatif');
    const acl = await freshAcl();
    const status = asWindows(() => acl.hardenDirectory(dir));
    expect(status).toMatchObject({ kind: 'failed' });
    expect(removals(f)).toEqual([]);
  });

  it('relecture impossible : la pose reste annoncée telle quelle, aucun échec inventé, aucun retrait', async () => {
    const f = fake({ survivors: ['BA'], saveWorks: false });
    const dir = tmp('sim-illisible');
    const acl = await freshAcl();
    expect(asWindows(() => acl.hardenDirectory(dir))).toEqual({ kind: 'applied' });
    expect(removals(f)).toEqual([]);
  });

  it('fichier (coffre) : même relecture, mêmes retraits', async () => {
    const f = fake({ userSid: RUNNER_SID, userToken: 'LA', survivors: ['BA'] });
    const file = join(tmp('sim-fichier'), 'coffre.posvault');
    writeFileSync(file, 'coffre');
    const acl = await freshAcl();
    expect(asWindows(() => acl.hardenFile(file))).toEqual({ kind: 'applied' });
    expect(removals(f)).toEqual(['*S-1-5-32-544']);
    expect(f.dacl).toEqual(['LA', 'SY']);
  });
});

describe.skipIf(!WIN)("explication des refus système sous Windows (CH-102)", () => {
  it('EACCES/EPERM/CANTOPEN : l’indice « droits NTFS d’un autre poste » est donné', () => {
    for (const code of ['EACCES', 'EPERM']) {
      const f = systemFailure({ code }, 'C:\\espaces\\un', 'ouvert');
      expect(f?.reason).toContain('NTFS');
    }
    const sqlite = systemFailure({ code: 'ERR_SQLITE_ERROR', errcode: 14 }, 'C:\\espaces\\un', 'ouvert');
    expect(sqlite?.reason).toContain('NTFS');
    // Un code sans rapport avec les droits ne dit rien de tel.
    expect(systemFailure({ code: 'ENOSPC' }, 'C:\\espaces\\un', 'ouvert')?.reason).not.toContain('NTFS');
  });
});
