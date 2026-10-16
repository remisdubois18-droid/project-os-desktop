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
 * poste : ils prouvent la logique (relecture, retrait, échec dit, marqueur v:1 relu et jamais v:2 sans relecture,
 * cause d'`icacls` écrite en page OEM 850 décodée), jamais le comportement de Windows — c'est le rôle des essais
 * sous Windows réel, au-dessus. La page de codes réellement écrite par `icacls` n'y est pas éprouvée.
 *
 * Sous Windows, une sonde (pose d'`icacls` en deux temps sur un dossier neuf, SDDL du parent, propriétaire) est
 * imprimée par un essai dédié (`[acl-ntfs:sonde]`, visible avec le rapporteur par défaut de Vitest) et jointe au message de tout statut autre que `applied` ; les
 * principaux que le produit a dû retirer sont imprimés (`[acl-ntfs:retraits]`) : de quoi établir l'origine de
 * l'attribution Administrateurs observée sur le poste hébergé, même quand le produit l'a corrigée.
 */
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  ACL_MARKER_FILE,
  ACL_MARKER_VERSION,
  SYSTEM_SID,
  aclJournalAction,
  aclStatusMessage,
  aclSupportedFileSystem,
  currentUserSid,
  decodeToolOutput,
  foreignTrustees,
  hardenDirectory,
  hardenFile,
  hardenStationStorage,
  isCurrentUserTrustee,
  isHardenedDacl,
  isWellFormedSid,
  parseDacl,
  parseWhoamiUserSid,
  readAclMarker,
  stationAclNotices,
  trusteeLabel,
  trusteeSid,
  volumeDriveLetter,
  volumeFileSystem,
  type AclStatus,
} from '../../src/backend/util/acl';
import { systemFailure } from '../../src/backend/workspace/fs-failure';

/**
 * Faux poste des essais « flux simulé » : quand `spawn` est posé, il remplace `spawnSync` (sinon, le vrai). Les sorties
 * sont rendues comme Node les rend : décodées selon l'option `encoding` de l'appelant (octets invalides compris : un
 * `Buffer` de la page OEM lu en `utf8` donne des caractères de remplacement), en `Buffer` sans elle.
 */
interface FakeSpawnResult {
  status: number | null;
  stdout: string | Buffer;
  stderr: string | Buffer;
  error?: Error;
}
const sim = vi.hoisted(() => ({ spawn: null as null | ((cmd: string, args: string[]) => FakeSpawnResult) }));
vi.mock('node:child_process', async (importOriginal) => {
  const actual = await importOriginal<typeof import('node:child_process')>();
  return {
    ...actual,
    spawnSync: (cmd: string, args?: readonly string[], opts?: unknown) => {
      if (!sim.spawn) return actual.spawnSync(cmd, args as string[], opts as never);
      const r = sim.spawn(cmd, [...(args ?? [])]);
      const encoding = (opts as { encoding?: BufferEncoding | 'buffer' } | undefined)?.encoding;
      const asNode = (v: string | Buffer) =>
        encoding && encoding !== 'buffer' ? (Buffer.isBuffer(v) ? v.toString(encoding) : v) : Buffer.isBuffer(v) ? v : Buffer.from(v, 'utf8');
      return { ...r, stdout: asNode(r.stdout), stderr: asNode(r.stderr) };
    },
  };
});

/**
 * Octets de la page OEM 850 (poste français) pour les quelques lettres accentuées des messages d'`icacls` simulés :
 * table propre à l'essai, indépendante de celle du produit (valeurs de la page 850 publiée par Microsoft).
 */
const CP850_TEST: Record<string, number> = { 'à': 0x85, 'ç': 0x87, 'é': 0x82, 'è': 0x8a, 'ê': 0x88, 'É': 0x90 };
function cp850(text: string): Buffer {
  return Buffer.from(
    [...text].map((c) => {
      if (c.charCodeAt(0) < 0x80) return c.charCodeAt(0);
      const b = CP850_TEST[c];
      if (b === undefined) throw new Error(`caractère absent de la table d’essai cp850 : ${c}`);
      return b;
    }),
  );
}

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
 * Supprime un dossier d'essai. La suppression est d'abord tentée telle quelle : un refus n'est jamais avalé — sous
 * Windows, son code et son chemin sont imprimés (`[acl-ntfs:nettoyage]`), puis les ACL sont réinitialisées
 * (héritage du parent rétabli, `icacls /reset /T`) et la suppression reprise ; elle dit alors toute erreur restante.
 * Ailleurs, le refus est rendu tel quel.
 */
function removeTestTree(path: string): void {
  try {
    rmSync(path, { recursive: true, force: true, maxRetries: 2, retryDelay: 100 });
  } catch (e) {
    if (!WIN) throw e;
    const err = e as NodeJS.ErrnoException;
    console.warn(`[acl-ntfs:nettoyage] suppression refusée (${err.code ?? err.message}) : ${err.path ?? path} — droits réinitialisés (icacls /reset /T), puis reprise`);
    if (existsSync(path)) spawnSync(system32('icacls.exe'), [path, '/reset', '/T', '/C', '/Q'], { timeout: 60_000, windowsHide: true });
    // Reprises à délai croissant (≈ 3 s au plus ; effectives sur EPERM à partir de Node 24.21 seulement).
    rmSync(path, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
}

const dirs: string[] = [];
const tmp = (name: string) => {
  const d = mkdtempSync(join(tmpdir(), `pos-acl-${name}-`));
  dirs.push(d);
  return d;
};
// Délai du crochet : plusieurs dossiers peuvent passer par la reprise (≈ 4 s chacun au pire) sans que l'expiration
// du crochet ne masque le refus imprimé.
afterEach(() => {
  sim.spawn = null;
  for (const d of dirs.splice(0)) removeTestTree(d);
}, 30_000);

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

/**
 * DACL réelle d'un chemin : SDDL de `icacls /save`, principaux résolus en SID. Une ACE conditionnelle
 * (`(XA;…;SID;(condition))`) est comptée comme les autres : son principal est suivi de `;` et non de `)`.
 */
function daclOf(path: string): Dacl {
  const sddl = sddlOf(path);
  const controls = /^D:([A-Z]*)/.exec(sddl);
  expect(controls, `SDDL inattendue pour ${path} : ${sddl}`).not.toBeNull();
  const aces = [...sddl.matchAll(/\((\w+);([^;()]*);([^;()]*);[^;()]*;[^;()]*;([^;()]+)(?=[;)])/g)].map((m) => ({
    type: m[1]!,
    flags: m[2]!,
    rights: m[3]!,
    sid: sidOfTrustee(m[4]!),
  }));
  return { sddl, protected: controls![1]!.includes('P'), aces };
}

/**
 * Rejoue la pose d'`icacls` en deux temps sur un dossier neuf (SDDL du parent, puis après chaque étape ;
 * propriétaire) : indice sur l'origine d'une attribution inattendue — héritée, explicite ou convertie. Jointe au
 * message de tout écart, et imprimée une fois sans condition par l'essai « sonde de diagnostic ».
 */
function probeStages(): string {
  const probe = mkdtempSync(join(tmpdir(), 'pos-acl-probe-'));
  try {
    const run = (args: string[]) => spawnSync(system32('icacls.exe'), [probe, ...args], { encoding: 'utf8', timeout: 20_000, windowsHide: true }).status;
    const stages = [`parent : ${sddlOf(dirname(probe))}`, `neuf : ${sddlOf(probe)}`];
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

/**
 * Exige le statut `applied` ; sinon l'erreur emporte le diagnostic complet (SDDL, SID résolus, parent, sonde) —
 * c'est précisément quand le produit rend `failed` que la sonde doit s'imprimer. Rend les principaux retirés par
 * le produit, imprimés quand il y en a (`[acl-ntfs:retraits]`) : l'attribution inattendue du poste hébergé reste
 * observable même corrigée.
 */
function expectApplied(path: string, status: AclStatus): string[] {
  if (status.kind !== 'applied') {
    let detail: string;
    try {
      detail = diagnose(path, daclOf(path));
    } catch (e) {
      detail = `DACL illisible (${e instanceof Error ? e.message : String(e)})\n  sonde icacls sur un dossier neuf :\n    ${probeStages()}`;
    }
    throw new Error(`statut attendu « applied », reçu ${JSON.stringify(status)}\n  ${detail}`);
  }
  const removed = status.removed ?? [];
  if (removed.length > 0) console.warn(`[acl-ntfs:retraits] ${path} : ${removed.join(', ')} retiré(s) par le produit après la pose`);
  return removed;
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

  it('sonde de diagnostic, imprimée à chaque passage : pose icacls en deux temps sur un dossier neuf', () => {
    // Observation, pas exigence : la sonde dit d'où viendrait une attribution inattendue (héritée du parent,
    // explicite dès la création, ou apparue à la pose) — hypothèses (a)/(b) de la recette hébergée du 2026-10-15.
    const text = probeStages();
    console.info(`[acl-ntfs:sonde] compte ${String(currentUserSid())}\n    ${text}`);
    expect(text, text).toContain('neuf :');
  });

  it('hardenDirectory : DACL limitée au compte courant et à SYSTEM (SID résolus), héritage retiré, marqueur posé', () => {
    const dir = tmp('dir');
    writeFileSync(join(dir, 'deja-la.txt'), 'avant');
    // Un retrait éventuel (attribution apparue à la pose, cas du poste hébergé) est admis mais imprimé ;
    // la DACL finale, elle, est exigée stricte ci-dessous.
    expectApplied(dir, hardenDirectory(dir));
    const sid = currentUserSid()!;

    // Racine : héritage bloqué, exactement le compte courant et SYSTEM. Compte standard ou administrateur
    // (RID 500 : Windows écrit `LA` à la place du SID), le groupe Administrateurs n'a pas d'attribution.
    expectHardened(dir, 'dir');

    // Propagation NTFS : le fichier présent avant le durcissement a reçu les deux ACE en héritage.
    expectInherited(join(dir, 'deja-la.txt'));
    // Et un fichier créé après hérite pareil.
    writeFileSync(join(dir, 'apres.txt'), 'apres');
    expectInherited(join(dir, 'apres.txt'));

    // Marqueur : chemin et compte liés, version courante ; second appel sauté.
    const marker = readAclMarker(dir);
    expect(marker).toMatchObject({ v: ACL_MARKER_VERSION, sid, directory: dir });
    expect(existsSync(join(dir, ACL_MARKER_FILE))).toBe(true);
    expect(hardenDirectory(dir)).toEqual({ kind: 'skipped' });
  });

  it('hardenDirectory : une attribution explicite préexistante à un autre principal (Administrateurs, Utilisateurs) est retirée et citée', () => {
    // `/inheritance:r` ne retire que les ACE héritées : des attributions explicites déjà posées sur la racine
    // (dossier repris ou déplacé) survivraient à `/grant:r`, qui ne remplace que les principaux nommés.
    const dir = tmp('explicite');
    // Fichier présent : il hérite des attributions posées ci-dessous, et doit les perdre avec la racine (le retrait
    // `/remove` est propagé par NTFS à la descendance — hypothèse du produit, éprouvée ici).
    writeFileSync(join(dir, 'present.txt'), 'avant');
    for (const sid of ['S-1-5-32-544', 'S-1-5-32-545']) {
      const r = spawnSync(system32('icacls.exe'), [dir, '/grant', `*${sid}:(OI)(CI)F`], { encoding: 'utf8', timeout: 20_000, windowsHide: true });
      expect(r.status, `icacls /grant ${sid} : ${r.stderr || r.stdout}`).toBe(0);
    }
    const before = daclOf(dir);
    // Précondition de l'essai : les attributions explicites sont bien là (sinon l'essai ne prouverait rien).
    for (const sid of ['S-1-5-32-544', 'S-1-5-32-545']) {
      check(before.aces.some((a) => a.sid === sid && !a.flags.includes('ID')), () => `attribution explicite de ${sid} absente avant le durcissement\n  ${diagnose(dir, before)}`);
    }
    const status = hardenDirectory(dir);
    const removed = expectApplied(dir, status);
    expectHardened(dir, 'dir');
    expectInherited(join(dir, 'present.txt'));
    // Le retrait est tracé : principaux rendus dans le statut, nommés lisiblement dans le résumé du journal.
    expect(removed.map(sidOfTrustee)).toEqual(expect.arrayContaining(['S-1-5-32-544', 'S-1-5-32-545']));
    expect(aclStatusMessage(dir, status)).toMatch(/Accès retiré à : .*Administrateurs/);
  });

  it('hardenDirectory : marqueur v:1 (version sans relecture) — DACL relue une fois ; conforme : marqueur mis à jour sans nouvelle pose ; sinon redurcie', () => {
    const dir = tmp('v1');
    expectApplied(dir, hardenDirectory(dir));
    const sid = currentUserSid()!;
    const markV1 = () => writeFileSync(join(dir, ACL_MARKER_FILE), JSON.stringify({ v: 1, directory: dir, sid, at: '2026-10-01T00:00:00.000Z' }));
    // Conforme : sauté, marqueur passé à la version courante.
    markV1();
    expect(hardenDirectory(dir)).toEqual({ kind: 'skipped' });
    expect(readAclMarker(dir)?.v).toBe(ACL_MARKER_VERSION);
    // Administrateurs attribué sous un marqueur v:1 (état d'un dossier durci par l'ancienne version sur le poste
    // hébergé) : redurci, Administrateurs retiré et cité, marqueur à jour.
    const r = spawnSync(system32('icacls.exe'), [dir, '/grant', '*S-1-5-32-544:(OI)(CI)F'], { encoding: 'utf8', timeout: 20_000, windowsHide: true });
    expect(r.status, `icacls /grant : ${r.stderr || r.stdout}`).toBe(0);
    markV1();
    const removed = expectApplied(dir, hardenDirectory(dir));
    expect(removed.map(sidOfTrustee)).toContain('S-1-5-32-544');
    expectHardened(dir, 'dir');
    expect(readAclMarker(dir)?.v).toBe(ACL_MARKER_VERSION);
  });

  it('hardenDirectory : un dossier copié est redurci (marqueur lié à l’ancien chemin)', () => {
    const src = tmp('src');
    hardenDirectory(src);
    const copy = join(tmp('copy-root'), 'espace-copie');
    mkdirSync(join(copy, '..'), { recursive: true });
    cpSync(src, copy, { recursive: true });
    // La copie porte le marqueur de l'original, lié à un autre chemin : re-durcissement.
    expectApplied(copy, hardenDirectory(copy));
    expect(readAclMarker(copy)?.directory).toBe(copy);
    expectHardened(copy, 'dir');
  });

  it('hardenFile : DACL limitée au compte courant et à SYSTEM sur le fichier (SID résolus)', () => {
    const dir = tmp('file-dir');
    const file = join(dir, 'coffre.posvault');
    writeFileSync(file, 'coffre');
    expectApplied(file, hardenFile(file));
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
    expect(out[0]!.path).toBe(root);
    expectApplied(root, out[0]!);
    expectHardened(root, 'dir');
    expectInherited(secrets);
    expectInherited(posvault);
    expectInherited(join(root, 'hosting', 'etat-initial-1.zip'));

    // Coffre déclaré hors du dossier : durci lui-même, parent jamais touché.
    // Dossier voisin du coffre, choisi par l'utilisateur : ses droits doivent rester **exactement** ceux d'avant le
    // durcissement du coffre (DACL relue avant et après, SDDL identique). On ne présume pas de leur forme : sur la machine
    // hébergée, un dossier créé par Node (`mkdtempSync` comme `mkdirSync`) porte d'emblée des ACE **explicites** SY, BA et
    // compte courant, sans aucune ACE héritée (sonde des runs 38866734044 et 38888241556 : « parent » et « neuf » tous deux
    // `D:(A;OICI;FA;;;SY)(A;OICI;FA;;;BA)(A;OICI;FA;;;LA)`) ; l'ancien contrôle « ACE héritées présentes » échouait donc
    // sans que rien n'ait été touché.
    const outside = join(tmp('outside'), 'voisin');
    mkdirSync(outside);
    const vaultFile = join(outside, 'coffre.posvault');
    writeFileSync(vaultFile, 'coffre');
    const neighbourBefore = daclOf(outside);
    writeFileSync(join(root, 'vault.json'), JSON.stringify({ vault: { path: vaultFile } }));
    rmSync(join(root, ACL_MARKER_FILE), { force: true }); // marqueur posé : le dossier serait sauté
    out = hardenStationStorage(root);
    expect(out).toHaveLength(2);
    expect(out[1]!.path).toBe(vaultFile);
    expectApplied(vaultFile, out[1]!);
    expectHardened(vaultFile, 'file');
    const neighbour = daclOf(outside);
    check(neighbour.sddl === neighbourBefore.sddl, () => `le dossier voisin a été touché (avant : ${neighbourBefore.sddl})\n  ${diagnose(outside, neighbour)}`);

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

  it('aclJournalAction : un échec déjà dit mais qui a retiré un accès à ce passage est journalisé quand même (retrait jamais tu)', () => {
    // Attribution rajoutée entre deux ouvertures, reliquat non désignable toujours là : l'échec est répété, le retrait est neuf.
    expect(aclJournalAction({ kind: 'failed', reason: 'x', repeat: true, removed: ['BA'] })).toBe('security.acl.failed');
    expect(aclJournalAction({ kind: 'failed', reason: 'x', repeat: true, removed: [] })).toBeNull();
    expect(aclJournalAction({ kind: 'unavailable', reason: 'x', repeat: true })).toBeNull();
  });

  it('aclStatusMessage : le repli hors NTFS est dit honnêtement', () => {
    expect(aclStatusMessage('x', { kind: 'unsupported', fileSystem: 'exFAT' })).toContain('exFAT');
    expect(aclStatusMessage('x', { kind: 'unsupported', fileSystem: 'exFAT' })).toContain('emplacement');
    expect(aclStatusMessage('x', { kind: 'applied' })).toContain('durcis');
  });

  it('aclStatusMessage : un retrait n’est jamais muet — principaux retirés cités en clair (résumé du journal security.acl.*)', () => {
    expect(aclStatusMessage('x', { kind: 'applied' })).not.toContain('retiré');
    expect(aclStatusMessage('x', { kind: 'applied', removed: ['BA', 'WD'] })).toBe(
      'Droits NTFS durcis (accès limité au compte courant et à SYSTEM). Accès retiré à : Administrateurs (BA), Tout le monde (WD).',
    );
    const failed = aclStatusMessage('C:\\espace', { kind: 'failed', reason: 'l’accès reste ouvert à Admins du domaine (DA)', removed: ['BU'] });
    expect(failed).toContain('a échoué');
    expect(failed).toContain('Accès retiré à : Utilisateurs (BU).');
  });

  it('aclStatusMessage : pose dont la DACL n’a pas pu être relue — dite comme telle, jamais « durcis » affirmé sans réserve', () => {
    const message = aclStatusMessage('x', { kind: 'applied', unverified: true });
    expect(message).toContain('n’a pas pu être relue');
    expect(message).not.toContain('Droits NTFS durcis');
    expect(aclJournalAction({ kind: 'applied', unverified: true })).toBe('security.acl.hardened');
  });

  it('decodeToolOutput : UTF-8 valide lu tel quel ; page OEM du poste (850, 858, 437) décodée ; jamais de caractère de remplacement', () => {
    const fr = 'C:\\espace: Accès refusé.';
    // Octets UTF-8 (poste réglé en UTF-8, ou sortie ASCII) : rendus tels quels, quelle que soit la page annoncée.
    expect(decodeToolOutput(Buffer.from(fr, 'utf8'), 850)).toBe(fr);
    expect(decodeToolOutput(Buffer.from('Successfully processed 0 files', 'utf8'), null)).toBe('Successfully processed 0 files');
    // Page OEM d'un poste français (850) : « Accès refusé. » s'y écrit 0x8A et 0x82, octets invalides en UTF-8.
    const oem = cp850(fr);
    expect(oem.toString('utf8')).toContain('\uFFFD'); // ce que rendait l'ancien décodage
    expect(decodeToolOutput(oem, 850)).toBe(fr);
    expect(decodeToolOutput(oem, 858)).toBe(fr);
    expect(decodeToolOutput(oem, 437)).toBe(fr); // mêmes octets pour è et é dans la page 437
    const summary = 'Traitement réussi de 0 fichiers ; échec du traitement de 1 fichiers';
    expect(decodeToolOutput(cp850(summary), 850)).toBe(summary);
    // Page ANSI (1252), par le décodeur WHATWG.
    expect(decodeToolOutput(Buffer.from([0x41, 0x63, 0x63, 0xe8, 0x73]), 1252)).toBe('Accès');
    // Aucun octet d'une page à table (437, 850, 858) ne donne un caractère de remplacement.
    const all = Buffer.from(Array.from({ length: 256 }, (_, i) => i));
    for (const cp of [437, 850, 858]) {
      const text = decodeToolOutput(all, cp);
      expect(text, String(cp)).not.toBeNull();
      expect(text!, String(cp)).not.toContain('\uFFFD');
      expect([...text!], String(cp)).toHaveLength(256);
    }
    expect(decodeToolOutput(all, 858)!.charAt(0xd5)).toBe('€');
    expect(decodeToolOutput(all, 850)!.charAt(0xd5)).toBe('ı');
  });

  it('decodeToolOutput : page indéterminée, inconnue, ou octets invalides pour la page → null (rien plutôt qu’un caractère de remplacement)', () => {
    const oem = cp850('Accès refusé.');
    expect(decodeToolOutput(oem, null)).toBeNull();
    expect(decodeToolOutput(oem, 1234)).toBeNull();
    // Shift_JIS : 0x82 ouvre un caractère sur deux octets, tronqué ici.
    expect(decodeToolOutput(Buffer.from([0x41, 0x82]), 932)).toBeNull();
    expect(decodeToolOutput(Buffer.alloc(0), null)).toBe('');
  });

  it('stationAclNotices : console du poste pour toute anomalie et tout retrait (chemin cité) ; bannière pour les anomalies seulement', () => {
    const settings = 'C:\\Users\\x\\AppData\\Roaming\\Project OS';
    const vault = 'D:\\coffres\\poste.posvault';
    // Posé et relu sans retrait, ou déjà durci : rien à dire.
    expect(stationAclNotices([{ path: settings, kind: 'applied' }, { path: vault, kind: 'skipped' }])).toEqual({ console: [], warnings: [] });
    // Retrait sur le dossier des réglages : ligne `[securite]` sur la console (le poste n'a pas de journal), pas de bannière.
    const removal = stationAclNotices([{ path: settings, kind: 'applied', removed: ['BA'] }]);
    expect(removal.warnings).toEqual([]);
    expect(removal.console).toHaveLength(1);
    expect(removal.console[0]).toMatch(/^\[securite\] /);
    expect(removal.console[0]).toContain(settings);
    expect(removal.console[0]).toContain('Accès retiré à : Administrateurs (BA).');
    // DACL non relue : dite sur la console.
    expect(stationAclNotices([{ path: settings, kind: 'applied', unverified: true }]).console[0]).toContain('n’a pas pu être relue');
    // Échec (avec retrait partiel) : console et bannière, comme avant.
    const failed = stationAclNotices([{ path: vault, kind: 'failed', reason: 'refus', removed: ['BU'] }]);
    expect(failed.warnings).toHaveLength(1);
    expect(failed.warnings[0]).toContain('a échoué');
    expect(failed.warnings[0]).toContain('Accès retiré à : Utilisateurs (BU).');
    expect(failed.console).toEqual([`[securite] ${failed.warnings[0]!}`]);
    expect(stationAclNotices([{ path: vault, kind: 'unsupported', fileSystem: 'exFAT' }]).warnings).toHaveLength(1);
  });

  it('trusteeLabel : alias universels et relatifs traduits, SID connu nommé, SID inconnu cité tel quel', () => {
    expect(trusteeLabel('BA')).toBe('Administrateurs (BA)');
    expect(trusteeLabel('BU')).toBe('Utilisateurs (BU)');
    expect(trusteeLabel('WD')).toBe('Tout le monde (WD)');
    expect(trusteeLabel('AU')).toBe('Utilisateurs authentifiés (AU)');
    expect(trusteeLabel('DA')).toBe('Admins du domaine (DA)');
    expect(trusteeLabel('LA')).toBe('Administrateur local du poste (LA)');
    expect(trusteeLabel('S-1-5-32-544')).toBe('Administrateurs (S-1-5-32-544)');
    expect(trusteeLabel(STANDARD_SID)).toBe(`compte ou groupe ${STANDARD_SID}`);
    expect(trusteeLabel('ZZ')).toBe('« ZZ »');
  });

  it('readAclMarker : absent, illisible ou version inconnue → null (jamais une erreur) ; v:1 et v:2 lus avec leur version', () => {
    const dir = mkdtempSync(join(tmpdir(), 'pos-acl-marker-'));
    dirs.push(dir);
    expect(readAclMarker(dir)).toBeNull();
    writeFileSync(join(dir, ACL_MARKER_FILE), 'pas du json');
    expect(readAclMarker(dir)).toBeNull();
    writeFileSync(join(dir, ACL_MARKER_FILE), JSON.stringify({ v: 1, directory: dir, sid: 'S-1-5-18', at: 'x' }));
    expect(readAclMarker(dir)).toMatchObject({ v: 1, sid: 'S-1-5-18' });
    writeFileSync(join(dir, ACL_MARKER_FILE), JSON.stringify({ v: 2, directory: dir, sid: 'S-1-5-18', at: 'x' }));
    expect(readAclMarker(dir)).toMatchObject({ v: 2, sid: 'S-1-5-18' });
    expect(ACL_MARKER_VERSION).toBe(2);
    writeFileSync(join(dir, ACL_MARKER_FILE), JSON.stringify({ v: 3, directory: dir, sid: 'S-1-5-18', at: 'x' }));
    expect(readAclMarker(dir)).toBeNull();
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

  it('foreignTrustees : compte de DOMAINE de RID 500 écrit en SID littéral → LA (administrateur local, autre compte) est étranger', () => {
    const domainAdmin = 'S-1-5-21-9-8-7-500';
    // Le SID du compte figure en toutes lettres : `LA` ne peut pas le désigner (Windows écrit un SID toujours pareil).
    expect(foreignTrustees(parseDacl(`D:PAI(A;OICI;FA;;;SY)(A;OICI;FA;;;${domainAdmin})(A;OICI;FA;;;LA)`).entries, domainAdmin)).toEqual(['LA']);
    // Compte local de RID 500 (poste hébergé) : écrit `LA`, aucun SID littéral — `LA` reste le compte courant.
    expect(foreignTrustees(parseDacl(RUNNER_DIR).entries, RUNNER_SID)).toEqual(['BA']);
  });

  it('isHardenedDacl : héritage bloqué, ni plus ni moins que le compte courant et SYSTEM autorisés', () => {
    expect(isHardenedDacl(parseDacl('D:PAI(A;OICI;FA;;;SY)(A;OICI;FA;;;LA)'), RUNNER_SID)).toBe(true);
    expect(isHardenedDacl(parseDacl(`D:PAI(A;OICI;FA;;;SY)(A;OICI;FA;;;${STANDARD_SID})`), STANDARD_SID)).toBe(true);
    // Attribution Administrateurs restée (dossier durci par la version sans relecture, poste hébergé).
    expect(isHardenedDacl(parseDacl(RUNNER_DIR), RUNNER_SID)).toBe(false);
    // Héritage rétabli depuis.
    expect(isHardenedDacl(parseDacl(`D:AI(A;OICI;FA;;;SY)(A;OICI;FA;;;${STANDARD_SID})`), STANDARD_SID)).toBe(false);
    // Compte courant ou SYSTEM absent, ou seulement refusé.
    expect(isHardenedDacl(parseDacl('D:PAI(A;OICI;FA;;;SY)'), STANDARD_SID)).toBe(false);
    expect(isHardenedDacl(parseDacl(`D:PAI(A;OICI;FA;;;${STANDARD_SID})`), STANDARD_SID)).toBe(false);
    expect(isHardenedDacl(parseDacl(`D:PAI(D;OICI;FA;;;${STANDARD_SID})(A;OICI;FA;;;SY)`), STANDARD_SID)).toBe(false);
    expect(isHardenedDacl(parseDacl(''), STANDARD_SID)).toBe(false);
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

  it('trusteeSid : table des alias universels complète (groupes intégrés S-1-5-32-5xx récents, code restreint, identités déclarées)', () => {
    // Valeurs de la norme SDDL (sddl.h), recopiées ici indépendamment de la table du produit.
    const expected: Record<string, string> = {
      AA: 'S-1-5-32-579',
      AO: 'S-1-5-32-548',
      AS: 'S-1-18-1',
      CD: 'S-1-5-32-574',
      CY: 'S-1-5-32-569',
      ER: 'S-1-5-32-573',
      ES: 'S-1-5-32-576',
      HA: 'S-1-5-32-578',
      IS: 'S-1-5-32-568',
      LU: 'S-1-5-32-559',
      MS: 'S-1-5-32-577',
      RA: 'S-1-5-32-575',
      RM: 'S-1-5-32-580',
      SS: 'S-1-18-2',
      UD: 'S-1-5-84-0-0-0-0-0',
      WR: 'S-1-5-33',
    };
    for (const [alias, sid] of Object.entries(expected)) expect(trusteeSid(alias), alias).toBe(sid);
    // Les alias relatifs au poste ou au domaine restent sans SID : jamais désignés à l'aveugle.
    for (const alias of ['LA', 'LG', 'DA', 'DU', 'DG', 'DC', 'DD', 'CA', 'EA', 'SA', 'PA', 'RS', 'RO', 'CN', 'AP', 'KA', 'EK']) expect(trusteeSid(alias), alias).toBeNull();
  });
});

/**
 * Flux de durcissement rejoué sous POSIX contre un FAUX poste Windows (`spawnSync` et `process.platform`
 * remplacés) : prouve la logique de relecture / retrait / échec dit / marqueur v:1 relu, pas le comportement de
 * Windows.
 */
describe.skipIf(WIN)('acl.ts — flux de relecture de la DACL, poste Windows simulé', () => {
  /** Alias universels que le faux `icacls /remove` sait désigner (valeurs de la norme SDDL). */
  const FAKE_ALIAS_SIDS: Record<string, string> = { BA: 'S-1-5-32-544', BU: 'S-1-5-32-545', WD: 'S-1-1-0', RM: 'S-1-5-32-580', WR: 'S-1-5-33' };

  interface Fake {
    userSid: string;
    /** Principal du compte courant tel que la SDDL l'écrit (`LA` pour le RID 500 local, SID sinon). */
    userToken: string;
    /** Attributions qui survivent à `/inheritance:r /grant:r` (le défaut observé sur le poste hébergé). */
    survivors: string[];
    removeWorks: boolean;
    /** SID dont le retrait est refusé par le faux `icacls` (code 5, « Accès refusé. »). */
    removeDenied: string[];
    saveWorks: boolean;
    /**
     * Sortie des messages d'`icacls` : UTF-8, ou page OEM 850 comme un outil Windows redirigé sur un poste français.
     * `chcp` : réponse de `chcp.com` (page de la console d'un outil lancé caché), `null` = outil en échec.
     */
    output: 'utf8' | 'cp850';
    chcp: string | null;
    /** DACL courante du faux dossier, principaux en alias SDDL. */
    dacl: string[];
    /** Héritage bloqué (`D:PAI`) ou non (`D:AI`) dans la SDDL relue. */
    protectedDacl: boolean;
    /** `/inheritance:r` bloque réellement l'héritage (faux : poste où la pose ne prend pas, DACL relue non conforme). */
    inheritanceSticks: boolean;
    calls: string[][];
  }
  const fake = (over: Partial<Fake> = {}): Fake => {
    const f: Fake = {
      userSid: STANDARD_SID,
      userToken: STANDARD_SID,
      survivors: [],
      removeWorks: true,
      removeDenied: [],
      saveWorks: true,
      output: 'utf8',
      chcp: 'Page de codes active : 850\r\n',
      dacl: ['SY', 'BA', 'LA'],
      protectedDacl: false,
      inheritanceSticks: true,
      calls: [],
      ...over,
    };
    sim.spawn = (cmd, args) => {
      /** Message d'icacls dans le codage de sortie du faux poste. */
      const text = (s: string) => (f.output === 'cp850' ? cp850(s) : s);
      const ok = (stdout = ''): FakeSpawnResult => ({ status: 0, stdout: text(stdout), stderr: '' });
      const tool = basename(cmd).toLowerCase();
      if (tool.startsWith('whoami')) return ok(`\r\nINFORMATIONS SUR L'UTILISATEUR\r\n\r\nNom d'utilisateur SID\r\n======= =====\r\nposte\\essai ${f.userSid}\r\n`);
      if (tool.startsWith('powershell')) return ok('NTFS');
      if (tool.startsWith('chcp')) return f.chcp === null ? { status: 1, stdout: '', stderr: '' } : ok(f.chcp);
      if (!tool.startsWith('icacls')) return { status: 1, stdout: '', stderr: `outil inattendu : ${cmd}` };
      f.calls.push(args);
      const op = args[1] ?? '';
      if (op === '/inheritance:r') {
        f.dacl = [f.userToken, 'SY', ...f.survivors];
        f.protectedDacl = f.inheritanceSticks;
        return ok('Traitement réussi de 1 fichiers');
      }
      if (op === '/save') {
        if (!f.saveWorks) return { status: 1, stdout: '', stderr: text('lecture refusée') };
        const sddl = `D:${f.protectedDacl ? 'P' : ''}AI${f.dacl.map((t) => `(A;OICI;FA;;;${t})`).join('')}`;
        writeFileSync(args[2]!, `\uFEFF${basename(args[0]!)}\r\n${sddl}\r\n\r\n`, 'utf16le');
        return ok();
      }
      if (op === '/remove') {
        const sid = (args[2] ?? '').replace(/^\*/, '');
        if (f.removeDenied.includes(sid)) return { status: 5, stdout: '', stderr: text(`${args[0]!}: Accès refusé.\r\nTraitement réussi de 0 fichiers ; échec du traitement de 1 fichiers`) };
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
  const ops = (f: Fake) => f.calls.map((c) => c[1]);
  /** Marqueur tel que l'écrivait la version sans relecture de la DACL. */
  const writeMarkerV1 = (dir: string, sid: string) => writeFileSync(join(dir, ACL_MARKER_FILE), JSON.stringify({ v: 1, directory: dir, sid, at: '2026-10-01T00:00:00.000Z' }));

  it('compte administrateur RID 500 : l’attribution Administrateurs laissée par la pose est retirée, tracée, la DACL finale est conforme', async () => {
    const f = fake({ userSid: RUNNER_SID, userToken: 'LA', survivors: ['BA'] });
    const dir = tmp('sim-admin');
    const acl = await freshAcl();
    const status = asWindows(() => acl.hardenDirectory(dir));
    expect(status).toEqual({ kind: 'applied', removed: ['BA'] });
    expect(removals(f)).toEqual(['*S-1-5-32-544']);
    expect(f.dacl).toEqual(['LA', 'SY']);
    expect(acl.readAclMarker(dir)).toMatchObject({ v: 2, sid: RUNNER_SID, directory: dir });
    // Pose, relecture, retrait, relecture de confirmation — dans cet ordre.
    expect(ops(f)).toEqual(['/inheritance:r', '/save', '/remove', '/save']);
    // Le retrait figure au résumé journalisé (`data.summary` de security.acl.hardened), en clair.
    expect(acl.aclJournalAction(status)).toBe('security.acl.hardened');
    expect(acl.aclStatusMessage(dir, status)).toContain('Accès retiré à : Administrateurs (BA).');
  });

  it('compte standard : DACL déjà conforme → relue une fois, rien n’est retiré (aucun appel de trop), rien à tracer', async () => {
    const f = fake();
    const dir = tmp('sim-standard');
    const acl = await freshAcl();
    expect(asWindows(() => acl.hardenDirectory(dir))).toEqual({ kind: 'applied' });
    expect(removals(f)).toEqual([]);
    expect(f.dacl).toEqual([STANDARD_SID, 'SY']);
    expect(ops(f)).toEqual(['/inheritance:r', '/save']);
    // DACL relue et trouvée conforme : marqueur de la version courante.
    expect(acl.readAclMarker(dir)).toMatchObject({ v: 2, sid: STANDARD_SID, directory: dir });
  });

  it('plusieurs principaux étrangers (Administrateurs, Utilisateurs, Tout le monde) : chacun retiré, compte courant et SYSTEM jamais touchés', async () => {
    const f = fake({ survivors: ['BA', 'BU', 'WD'] });
    const dir = tmp('sim-multi');
    const acl = await freshAcl();
    expect(asWindows(() => acl.hardenDirectory(dir))).toEqual({ kind: 'applied', removed: ['BA', 'BU', 'WD'] });
    expect(removals(f)).toEqual(['*S-1-5-32-544', '*S-1-5-32-545', '*S-1-1-0']);
    expect(f.dacl).toEqual([STANDARD_SID, 'SY']);
  });

  it('alias universels de la table complétée (Utilisateurs de gestion à distance, code à écriture restreinte) : retirés, pas d’échec évitable', async () => {
    const f = fake({ survivors: ['RM', 'WR'] });
    const dir = tmp('sim-table');
    const acl = await freshAcl();
    expect(asWindows(() => acl.hardenDirectory(dir))).toEqual({ kind: 'applied', removed: ['RM', 'WR'] });
    expect(removals(f)).toEqual(['*S-1-5-32-580', '*S-1-5-33']);
  });

  it('reliquat qui résiste au retrait : échec DIT en clair (jamais « durci »), aucun marqueur, journal security.acl.failed', async () => {
    const f = fake({ userSid: RUNNER_SID, userToken: 'LA', survivors: ['BA'], removeWorks: false });
    const dir = tmp('sim-resiste');
    const acl = await freshAcl();
    const status = asWindows(() => acl.hardenDirectory(dir));
    expect(status.kind).toBe('failed');
    if (status.kind === 'failed') {
      expect(status.reason).toContain('Administrateurs (BA)');
      expect(status.removed).toBeUndefined();
    }
    expect(acl.readAclMarker(dir)).toBeNull();
    expect(acl.aclJournalAction(status)).toBe('security.acl.failed');
    expect(acl.aclStatusMessage(dir, status)).toContain('a échoué');
    expect(ops(f)).toEqual(['/inheritance:r', '/save', '/remove', '/save']);
  });

  it('principal étranger relatif au poste (alias sans SID fixe) : rien n’est retiré à l’aveugle, échec dit en clair', async () => {
    const f = fake({ userSid: STANDARD_SID, userToken: STANDARD_SID, survivors: ['DA'] });
    const dir = tmp('sim-relatif');
    const acl = await freshAcl();
    const status = asWindows(() => acl.hardenDirectory(dir));
    expect(status).toMatchObject({ kind: 'failed' });
    if (status.kind === 'failed') expect(status.reason).toContain('Admins du domaine (DA)');
    expect(removals(f)).toEqual([]);
    expect(acl.readAclMarker(dir)).toBeNull();
    // Aucun `/remove` lancé : la DACL n'a pas pu changer, pas de seconde relecture (appel inutile à chaque ouverture).
    expect(ops(f)).toEqual(['/inheritance:r', '/save']);
  });

  it('alias sans SID AVANT un principal désignable : tout ce qui est désignable est retiré d’abord, puis l’échec porte sur le seul reliquat', async () => {
    const f = fake({ survivors: ['DA', 'BA', 'BU'] });
    const dir = tmp('sim-mixte');
    const acl = await freshAcl();
    const status = asWindows(() => acl.hardenDirectory(dir));
    expect(removals(f)).toEqual(['*S-1-5-32-544', '*S-1-5-32-545']);
    expect(f.dacl).toEqual([STANDARD_SID, 'SY', 'DA']);
    expect(status.kind).toBe('failed');
    if (status.kind !== 'failed') return;
    expect(status.removed).toEqual(['BA', 'BU']);
    expect(status.reason).toContain('Admins du domaine (DA)');
    expect(status.reason).not.toContain('(BA)');
    const message = acl.aclStatusMessage(dir, status);
    expect(message).toContain('a échoué');
    expect(message).toContain('Accès retiré à : Administrateurs (BA), Utilisateurs (BU).');
    expect(acl.readAclMarker(dir)).toBeNull();
  });

  it('retrait refusé par icacls pour un principal : les suivants sont retirés quand même, l’échec cite icacls et le reliquat', async () => {
    const f = fake({ survivors: ['BA', 'BU'], removeDenied: ['S-1-5-32-544'] });
    const dir = tmp('sim-refus');
    const acl = await freshAcl();
    const status = asWindows(() => acl.hardenDirectory(dir));
    expect(removals(f)).toEqual(['*S-1-5-32-544', '*S-1-5-32-545']);
    expect(status.kind).toBe('failed');
    if (status.kind !== 'failed') return;
    expect(status.removed).toEqual(['BU']);
    expect(status.reason).toContain('Administrateurs (BA)');
    expect(status.reason).toContain('Accès refusé');
    // Des retraits ont été lancés : la seconde relecture a lieu, elle fait foi.
    expect(ops(f)).toEqual(['/inheritance:r', '/save', '/remove', '/remove', '/save']);
  });

  it('refus d’icacls écrit dans la page OEM du poste (850, poste français) : cause citée en clair, sans caractère de remplacement', async () => {
    const f = fake({ survivors: ['BA'], removeDenied: ['S-1-5-32-544'], output: 'cp850' });
    const dir = tmp('sim-oem');
    const acl = await freshAcl();
    const status = asWindows(() => acl.hardenDirectory(dir));
    expect(status.kind).toBe('failed');
    if (status.kind !== 'failed') return;
    expect(status.reason).toContain(`(icacls : ${dir}: Accès refusé. | Traitement réussi de 0 fichiers ; échec du traitement de 1 fichiers)`);
    expect(status.reason).not.toContain('\uFFFD');
    expect(acl.aclStatusMessage(dir, status)).not.toContain('\uFFFD');
    expect(removals(f)).toEqual(['*S-1-5-32-544']);
  });

  it('refus d’icacls dans une page de codes inconnue ou indéterminable : code de retour seul, jamais de caractère de remplacement', async () => {
    for (const chcp of ['Page de codes active : 1234\r\n', null]) {
      fake({ survivors: ['BA'], removeDenied: ['S-1-5-32-544'], output: 'cp850', chcp });
      const dir = tmp('sim-oem-inconnue');
      const acl = await freshAcl();
      const status = asWindows(() => acl.hardenDirectory(dir));
      expect(status.kind).toBe('failed');
      if (status.kind !== 'failed') return;
      expect(status.reason, String(chcp)).toContain('(icacls a retourné le code 5)');
      expect(status.reason, String(chcp)).not.toContain('\uFFFD');
    }
  });

  it('échec répété dans le processus (reliquat non désignable), attribution rajoutée entre deux passages : le nouveau retrait est journalisé', async () => {
    const f = fake({ survivors: ['DA'] });
    const dir = tmp('sim-repete');
    const acl = await freshAcl();
    const first = asWindows(() => acl.hardenDirectory(dir));
    expect(first).toMatchObject({ kind: 'failed', repeat: false });
    expect(acl.aclJournalAction(first)).toBe('security.acl.failed');
    // Même échec redit : muet (déjà journalisé).
    const second = asWindows(() => acl.hardenDirectory(dir));
    expect(second).toMatchObject({ kind: 'failed', repeat: true });
    expect(acl.aclJournalAction(second)).toBeNull();
    // Administrateurs rajouté entre deux ouvertures : retiré à ce passage, l'échec (DA) est répété mais le retrait est neuf.
    f.survivors = ['DA', 'BA'];
    const third = asWindows(() => acl.hardenDirectory(dir));
    expect(third).toMatchObject({ kind: 'failed', repeat: true, removed: ['BA'] });
    expect(acl.aclJournalAction(third)).toBe('security.acl.failed');
    expect(acl.aclStatusMessage(dir, third)).toContain('Accès retiré à : Administrateurs (BA).');
  });

  it('compte de DOMAINE de RID 500 (SID littéral) : l’administrateur local LA est étranger, jamais pris pour le compte courant', async () => {
    const domainAdmin = 'S-1-5-21-9-8-7-500';
    const f = fake({ userSid: domainAdmin, userToken: domainAdmin, survivors: ['LA'] });
    const dir = tmp('sim-domaine');
    const acl = await freshAcl();
    const status = asWindows(() => acl.hardenDirectory(dir));
    expect(status).toMatchObject({ kind: 'failed' });
    if (status.kind === 'failed') expect(status.reason).toContain('Administrateur local du poste (LA)');
    expect(removals(f)).toEqual([]);
    expect(ops(f)).toEqual(['/inheritance:r', '/save']);
  });

  it('relecture impossible : pose dite non relue (aucun échec inventé, aucun retrait), marqueur v:1 — relue au prochain accès', async () => {
    const f = fake({ saveWorks: false });
    const dir = tmp('sim-illisible');
    const acl = await freshAcl();
    const status = asWindows(() => acl.hardenDirectory(dir));
    expect(status).toEqual({ kind: 'applied', unverified: true });
    expect(acl.aclJournalAction(status)).toBe('security.acl.hardened');
    expect(acl.aclStatusMessage(dir, status)).toContain('n’a pas pu être relue');
    expect(removals(f)).toEqual([]);
    // Jamais un marqueur v:2 sans relecture : v:1 (« pose faite, DACL non relue »).
    expect(acl.readAclMarker(dir)).toMatchObject({ v: 1, sid: STANDARD_SID, directory: dir });
    // Relecture possible au passage suivant : une seule relecture, conforme → v:2, sans nouvelle pose.
    f.saveWorks = true;
    f.calls.length = 0;
    expect(asWindows(() => acl.hardenDirectory(dir))).toEqual({ kind: 'skipped' });
    expect(ops(f)).toEqual(['/save']);
    expect(acl.readAclMarker(dir)?.v).toBe(2);
  });

  it('marqueur v:1, Administrateurs resté et relecture en échec ponctuel : pas de v:2 non vérifié — Administrateurs retiré au passage suivant (relecture acl-suite)', async () => {
    const f = fake({ userSid: RUNNER_SID, userToken: 'LA', dacl: ['SY', 'BA', 'LA'], protectedDacl: true, survivors: ['BA'], saveWorks: false });
    const dir = tmp('sim-v1-ponctuel');
    writeMarkerV1(dir, RUNNER_SID);
    const acl = await freshAcl();
    // Relecture impossible : pose refaite, rien d'inventé, mais la revérification n'est pas consommée.
    expect(asWindows(() => acl.hardenDirectory(dir))).toEqual({ kind: 'applied', unverified: true });
    expect(f.dacl).toContain('BA');
    expect(acl.readAclMarker(dir)?.v).toBe(1);
    // Passage suivant, relecture rétablie : Administrateurs trouvé, retiré, tracé ; v:2 seulement maintenant.
    f.saveWorks = true;
    f.calls.length = 0;
    const status = asWindows(() => acl.hardenDirectory(dir));
    expect(status).toEqual({ kind: 'applied', removed: ['BA'] });
    expect(ops(f)).toEqual(['/save', '/inheritance:r', '/save', '/remove', '/save']);
    expect(f.dacl).toEqual(['LA', 'SY']);
    expect(acl.readAclMarker(dir)).toMatchObject({ v: 2, sid: RUNNER_SID });
  });

  it('retraits faits mais seconde relecture impossible : retrait tracé, pose dite non relue, marqueur v:1', async () => {
    const f = fake({ survivors: ['BA'] });
    // Relecture possible une fois (avant le retrait), puis plus : la confirmation manque.
    let saves = 0;
    const base = sim.spawn!;
    sim.spawn = (cmd, args) => {
      if (args[1] === '/save' && ++saves > 1) {
        f.calls.push(args);
        return { status: 1, stdout: '', stderr: 'lecture refusée' };
      }
      return base(cmd, args);
    };
    const dir = tmp('sim-confirmation');
    const acl = await freshAcl();
    expect(asWindows(() => acl.hardenDirectory(dir))).toEqual({ kind: 'applied', removed: ['BA'], unverified: true });
    expect(ops(f)).toEqual(['/inheritance:r', '/save', '/remove', '/save']);
    expect(acl.readAclMarker(dir)?.v).toBe(1);
  });

  it('fichier (coffre) : même relecture, mêmes retraits, même trace', async () => {
    const f = fake({ userSid: RUNNER_SID, userToken: 'LA', survivors: ['BA'] });
    const file = join(tmp('sim-fichier'), 'coffre.posvault');
    writeFileSync(file, 'coffre');
    const acl = await freshAcl();
    expect(asWindows(() => acl.hardenFile(file))).toEqual({ kind: 'applied', removed: ['BA'] });
    expect(removals(f)).toEqual(['*S-1-5-32-544']);
    expect(f.dacl).toEqual(['LA', 'SY']);
  });

  it('marqueur v:2 au même chemin et pour le même compte : sauté sans aucun appel à icacls', async () => {
    const f = fake();
    const dir = tmp('sim-v2');
    const acl = await freshAcl();
    expect(asWindows(() => acl.hardenDirectory(dir))).toEqual({ kind: 'applied' });
    f.calls.length = 0;
    expect(asWindows(() => acl.hardenDirectory(dir))).toEqual({ kind: 'skipped' });
    expect(f.calls).toEqual([]);
  });

  it('marqueur v:1 et DACL conforme : une seule relecture, aucune nouvelle pose, marqueur passé en v:2', async () => {
    const f = fake({ dacl: [STANDARD_SID, 'SY'], protectedDacl: true });
    const dir = tmp('sim-v1-conforme');
    writeMarkerV1(dir, STANDARD_SID);
    const acl = await freshAcl();
    expect(asWindows(() => acl.hardenDirectory(dir))).toEqual({ kind: 'skipped' });
    expect(ops(f)).toEqual(['/save']);
    expect(acl.readAclMarker(dir)).toMatchObject({ v: 2, sid: STANDARD_SID, directory: dir });
    // Plus de relecture ensuite : le marqueur v:2 fait foi.
    f.calls.length = 0;
    expect(asWindows(() => acl.hardenDirectory(dir))).toEqual({ kind: 'skipped' });
    expect(f.calls).toEqual([]);
  });

  it('marqueur v:1 et Administrateurs resté (dossier durci par l’ancienne version, poste hébergé) : redurci, Administrateurs retiré et tracé', async () => {
    const f = fake({ userSid: RUNNER_SID, userToken: 'LA', dacl: ['SY', 'BA', 'LA'], protectedDacl: true, survivors: ['BA'] });
    const dir = tmp('sim-v1-ba');
    writeMarkerV1(dir, RUNNER_SID);
    const acl = await freshAcl();
    const status = asWindows(() => acl.hardenDirectory(dir));
    expect(status).toEqual({ kind: 'applied', removed: ['BA'] });
    expect(ops(f)).toEqual(['/save', '/inheritance:r', '/save', '/remove', '/save']);
    expect(f.dacl).toEqual(['LA', 'SY']);
    expect(acl.readAclMarker(dir)).toMatchObject({ v: 2, sid: RUNNER_SID });
  });

  it('marqueur v:1 et héritage rétabli depuis : redurci (héritage de nouveau retiré)', async () => {
    const f = fake({ dacl: [STANDARD_SID, 'SY', 'BU'], protectedDacl: false });
    const dir = tmp('sim-v1-herite');
    writeMarkerV1(dir, STANDARD_SID);
    const acl = await freshAcl();
    expect(asWindows(() => acl.hardenDirectory(dir))).toEqual({ kind: 'applied' });
    expect(ops(f)).toEqual(['/save', '/inheritance:r', '/save']);
    expect(f.protectedDacl).toBe(true);
    expect(acl.readAclMarker(dir)?.v).toBe(2);
  });

  it('DACL relue sans principal étranger mais non conforme (héritage non bloqué) : échec dit, jamais « durcis », aucun marqueur', async () => {
    const f = fake({ dacl: [STANDARD_SID, 'SY'], inheritanceSticks: false });
    const dir = tmp('sim-non-conforme');
    const acl = await freshAcl();
    const status = asWindows(() => acl.hardenDirectory(dir));
    expect(status).toMatchObject({ kind: 'failed', reason: expect.stringContaining('héritage du dossier parent non bloqué') });
    expect(acl.aclStatusMessage(dir, status)).not.toContain('durcis (accès limité');
    expect(acl.readAclMarker(dir)).toBeNull();
  });

  it('marqueur v:1 et DACL illisible : durcissement complet plutôt qu’un saut non vérifié ; marqueur laissé en v:1', async () => {
    const f = fake({ dacl: [STANDARD_SID, 'SY'], protectedDacl: true, saveWorks: false });
    const dir = tmp('sim-v1-illisible');
    writeMarkerV1(dir, STANDARD_SID);
    const acl = await freshAcl();
    expect(asWindows(() => acl.hardenDirectory(dir))).toEqual({ kind: 'applied', unverified: true });
    expect(ops(f)).toEqual(['/save', '/inheritance:r', '/save']);
    // La revérification unique n'est pas consommée par une relecture impossible.
    expect(acl.readAclMarker(dir)?.v).toBe(1);
  });

  it('marqueur v:1 d’un autre compte : durcissement complet, comme avant', async () => {
    const f = fake({ dacl: [STANDARD_SID, 'SY'], protectedDacl: true });
    const dir = tmp('sim-v1-autre');
    writeMarkerV1(dir, 'S-1-5-21-1-2-3-1002');
    const acl = await freshAcl();
    expect(asWindows(() => acl.hardenDirectory(dir))).toEqual({ kind: 'applied' });
    expect(ops(f)).toEqual(['/inheritance:r', '/save']);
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
