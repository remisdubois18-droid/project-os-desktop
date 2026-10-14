/**
 * CH-102 / SEC-D-5 — utilitaire de durcissement NTFS sous Windows (`src/backend/util/acl.ts`).
 * Les essais de DACL lisent la **vraie** ACL posée par le système (`icacls /save`, SDDL) — jamais une
 * affirmation sur ce que le code aurait voulu poser. La forme choisie : héritage retiré, deux
 * attributions explicites — compte courant (par SID) et SYSTEM (`S-1-5-18`) —, propagation NTFS pour
 * la descendance. Non-NTFS (FAT32/exFAT) : aucun volume de ce type sur la machine de recette — la
 * décision `unsupported` est vérifiée au niveau des fonctions pures et reste à confirmer sur support
 * réel (consigné dans `docs/securite/SEC102_ACL_NTFS.md`).
 */
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { afterEach, describe, expect, it } from 'vitest';
import {
  ACL_MARKER_FILE,
  SYSTEM_SID,
  aclJournalAction,
  aclStatusMessage,
  aclSupportedFileSystem,
  currentUserSid,
  hardenDirectory,
  hardenFile,
  hardenStationStorage,
  isWellFormedSid,
  parseWhoamiUserSid,
  readAclMarker,
  volumeDriveLetter,
  volumeFileSystem,
} from '../../src/backend/util/acl';
import { systemFailure } from '../../src/backend/workspace/fs-failure';

const dirs: string[] = [];
const tmp = (name: string) => {
  const d = mkdtempSync(join(tmpdir(), `pos-acl-${name}-`));
  dirs.push(d);
  return d;
};
afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true, maxRetries: 3 });
});

const WIN = process.platform === 'win32';

/** SDDL réelle d'un chemin, lue par `icacls /save` (ligne 2 du fichier UTF-16LE). */
function sddlOf(path: string): string {
  const out = join(tmpdir(), `pos-acl-save-${randomBytes(4).toString('hex')}.txt`);
  const r = spawnSync('icacls', [path, '/save', out], { encoding: 'utf8', timeout: 20_000, windowsHide: true });
  expect(r.error, 'icacls doit être disponible').toBeUndefined();
  expect(r.status).toBe(0);
  const text = readFileSync(out, 'utf16le').replace(/^﻿/, '');
  rmSync(out, { force: true });
  return text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean)[1] ?? '';
}

/** Attributions `(A;…)` de la DACL. */
const aces = (sddl: string) => sddl.match(/\([A-Z];[^()]*\)/g) ?? [];

describe.skipIf(!WIN)('acl.ts — icacls réel sous Windows (CH-102, SEC-D-5)', () => {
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

  it('hardenDirectory : DACL limitée au compte courant et à SYSTEM, héritage retiré, marqueur posé', () => {
    const dir = tmp('dir');
    writeFileSync(join(dir, 'deja-la.txt'), 'avant');
    const status = hardenDirectory(dir);
    expect(status).toEqual({ kind: 'applied' });

    const sddl = sddlOf(dir);
    const sid = currentUserSid()!;
    expect(sddl.startsWith('D:P'), `héritage retiré sur la racine : ${sddl}`).toBe(true);
    const ace = aces(sddl);
    expect(ace, `exactement deux attributions : ${sddl}`).toHaveLength(2);
    expect(sddl).toContain(`FA;;;${SYSTEM_SID === 'S-1-5-18' ? 'SY' : SYSTEM_SID}`);
    expect(sddl).toContain(`FA;;;${sid}`);

    // Propagation NTFS : le fichier présent avant le durcissement a reçu les deux ACE en héritage.
    const child = sddlOf(join(dir, 'deja-la.txt'));
    expect(child).toContain('ID');
    expect(child).toContain(`FA;;;SY`);
    expect(child).toContain(`FA;;;${sid}`);
    // Et un fichier créé après hérite pareil.
    writeFileSync(join(dir, 'apres.txt'), 'apres');
    expect(sddlOf(join(dir, 'apres.txt'))).toContain(`FA;;;${sid}`);

    // Marqueur : chemin et compte liés ; second appel sauté.
    const marker = readAclMarker(dir);
    expect(marker).toMatchObject({ sid, directory: dir });
    expect(existsSync(join(dir, ACL_MARKER_FILE))).toBe(true);
    expect(hardenDirectory(dir)).toEqual({ kind: 'skipped' });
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
    expect(aces(sddlOf(copy))).toHaveLength(2);
  });

  it('hardenFile : DACL limitée au compte courant et à SYSTEM sur le fichier', () => {
    const dir = tmp('file-dir');
    const file = join(dir, 'coffre.posvault');
    writeFileSync(file, 'coffre');
    expect(hardenFile(file)).toEqual({ kind: 'applied' });
    const sddl = sddlOf(file);
    expect(sddl.startsWith('D:P'), `héritage retiré : ${sddl}`).toBe(true);
    expect(aces(sddl)).toHaveLength(2);
    expect(sddl).toContain('(A;;FA;;;SY)');
    expect(sddl).toContain(`(A;;FA;;;${currentUserSid()!})`);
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
    const sid = currentUserSid()!;
    expect(sddlOf(secrets)).toContain(`FA;;;${sid}`);
    expect(sddlOf(posvault)).toContain(`FA;;;${sid}`);
    expect(sddlOf(join(root, 'hosting', 'etat-initial-1.zip'))).toContain(`FA;;;SY`);

    // Coffre déclaré hors du dossier : durci lui-même, parent jamais touché.
    const outside = tmp('outside');
    const vaultFile = join(outside, 'coffre.posvault');
    writeFileSync(vaultFile, 'coffre');
    writeFileSync(join(root, 'vault.json'), JSON.stringify({ vault: { path: vaultFile } }));
    rmSync(join(root, ACL_MARKER_FILE), { force: true }); // marqueur posé : le dossier serait sauté
    out = hardenStationStorage(root);
    expect(out).toHaveLength(2);
    expect(out[1]).toMatchObject({ path: vaultFile, kind: 'applied' });
    expect(aces(sddlOf(vaultFile))).toHaveLength(2);
    // Le dossier voisin du coffre, choisi par l'utilisateur, garde ses droits.
    expect(aces(sddlOf(outside)).length).toBeGreaterThan(2);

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
