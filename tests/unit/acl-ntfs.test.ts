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
 * cause d'`icacls` écrite en page OEM 850 décodée, compte courant SYSTEM ou de service, refus explicites), jamais le
 * comportement de Windows — c'est le rôle des essais sous Windows réel, au-dessus. Le faux vérifie les attributions
 * passées à `/grant:r` (code 87 sinon) au lieu de reconstruire la DACL sans les lire. La page de codes réellement
 * écrite par `icacls` n'y est pas éprouvée. Refus explicites : le faux suit le comportement constaté sur le poste hébergé
 * (SDDL relevée au run 38973630195) — la pose efface le refus des principaux qu'elle nomme (constaté pour le compte courant, étendu à
 * SYSTEM par analogie, à éprouver), garde celui des autres (constaté pour Invités) — et rejoue aussi la branche non observée où ce
 * refus survivrait (`grantKeepsNamedDenies`).
 *
 * Refus explicites sous Windows réel : les essais impriment la SDDL du seul dossier d'essai avant et après la pose
 * (`[acl-ntfs:refus-compte]`, `[acl-ntfs:refus-apres]`, `[acl-ntfs:refus-tous]`) et la citent quand un contrôle de refus
 * échoue : un refus du compte courant qui survivrait à la pose y est accompagné du statut rendu par le produit.
 *
 * Sous Windows, une sonde (pose d'`icacls` en deux temps sur un dossier neuf, SDDL du parent, propriétaire) est
 * imprimée par un essai dédié (`[acl-ntfs:sonde]`, visible avec le rapporteur par défaut de Vitest) et jointe au message de tout statut autre que `applied` ; les
 * principaux que le produit a dû retirer sont imprimés (`[acl-ntfs:retraits]`) : de quoi établir l'origine de
 * l'attribution Administrateurs observée sur le poste hébergé, même quand le produit l'a corrigée.
 */
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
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
  unhardenedVolumeVerdict,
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

/** Pose un refus explicite (`icacls /deny`, code 0 exigé). */
function denyAce(path: string, sid: string, rights: string): void {
  const r = spawnSync(system32('icacls.exe'), [path, '/deny', `*${sid}:${rights}`], { encoding: 'utf8', timeout: 20_000, windowsHide: true });
  expect(r.status, `icacls /deny ${sid} : ${r.stderr || r.stdout}`).toBe(0);
}

/** Refus (`D`, `OD`, `XD`) de la DACL dont le principal, résolu en SID, est celui-ci. */
const deniesOf = (d: Dacl, sid: string) => d.aces.filter((a) => ['D', 'OD', 'XD'].includes(a.type) && a.sid === sid);

/**
 * Diagnostic des essais de refus : la DACL du **seul** dossier d'essai (SDDL, principaux résolus en SID) — ni chemin, ni
 * parent, ni sonde : de quoi trancher entre un refus effacé par la pose et un refus qui survit sans être vu.
 */
const daclText = (d: Dacl) => `SDDL : ${d.sddl}\n  ACE (type:SID [drapeaux;droits]) : ${d.aces.map((a) => `${a.type}:${a.sid} [${a.flags || '-'};${a.rights}]`).join(' ')}`;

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

  it('hardenDirectory : refus explicite d’un tiers (Invités) conservé — seule son attribution est retirée (`/remove:g`), relecture croisée du 2026-10-16', () => {
    // Le retrait vise les seules attributions : un refus n'ouvre d'accès à personne et ne peut que restreindre.
    const dir = tmp('refus-tiers');
    const guests = 'S-1-5-32-546';
    for (const args of [['/grant', `*${guests}:(OI)(CI)R`], ['/deny', `*${guests}:(OI)(CI)(W)`]]) {
      const r = spawnSync(system32('icacls.exe'), [dir, ...args], { encoding: 'utf8', timeout: 20_000, windowsHide: true });
      expect(r.status, `icacls ${args.join(' ')} : ${r.stderr || r.stdout}`).toBe(0);
    }
    const removed = expectApplied(dir, hardenDirectory(dir));
    expect(removed.map(sidOfTrustee)).toContain(guests);
    const d = daclOf(dir);
    check(d.protected, () => `héritage non retiré\n  ${diagnose(dir, d)}`);
    const allowed = d.aces.filter((a) => a.type === 'A').map((a) => a.sid).sort();
    const want = [currentUserSid()!, SYSTEM_SID].sort();
    check(JSON.stringify(allowed) === JSON.stringify(want), () => `attributions attendues ${want.join(' + ')}, relevé ${allowed.join(' + ')}\n  ${diagnose(dir, d)}`);
    check(d.aces.some((a) => a.type === 'D' && a.sid === guests), () => `le refus explicite des Invités a disparu\n  ${diagnose(dir, d)}`);
    expect(readAclMarker(dir)?.v).toBe(ACL_MARKER_VERSION);
  });

  it('hardenDirectory : refus explicite pour le compte courant posé AVANT la pose (écriture des attributs étendus) — effacé par la pose (`/inheritance:r` et `/grant:r` en une commande, qui nomme le compte), DACL relue stricte, marqueur v:2 ; SDDL imprimée (essai décisif)', () => {
    // Run 38948936384 : la version précédente de cet essai attendait un échec (prémisse « un refus survit à /grant:r »)
    // et a reçu { kind: 'applied', removed: ['BA'] } — la relecture du produit n'a plus trouvé ce refus. Deux explications :
    // (a) la pose l'efface ; (b) il survit sans être vu. L'essai les départage sur la DACL qu'il relit lui-même
    // (principaux résolus en SID, indépendamment du produit) et imprime la SDDL du dossier avant et après la pose.
    const dir = tmp('refus-compte');
    const sid = currentUserSid()!;
    denyAce(dir, sid, '(OI)(CI)(WEA)');
    const before = daclOf(dir);
    // Précondition : le refus est bien posé (sinon l'essai ne prouverait rien).
    check(deniesOf(before, sid).length > 0, () => `refus du compte courant absent après icacls /deny\n  ${daclText(before)}`);
    const status = hardenDirectory(dir);
    const after = daclOf(dir);
    console.info(`[acl-ntfs:refus-compte] avant la pose : ${before.sddl}\n    après hardenDirectory (${JSON.stringify(status)}) : ${after.sddl}`);
    // (b) — ou refus vu mais non effacé : la SDDL relue est jointe, avec ce que le produit en a dit.
    check(deniesOf(after, sid).length === 0, () => {
      const seen =
        status.kind === 'applied'
          ? 'unverified' in status && status.unverified
            ? 'aucune relecture faite par le produit (unverified)'
            : 'NON vu par la relecture du produit'
          : status.kind === 'failed'
            ? `statut failed (motif : ${status.reason})`
            : `statut ${status.kind}`;
      return `le refus du compte courant a survécu à la pose (${seen}) — statut ${JSON.stringify(status)}\n  ${daclText(after)}`;
    });
    // (a) : la pose a effacé le refus ; la DACL relue est exactement celle du durcissement, et le produit le dit.
    expectApplied(dir, status);
    expectHardened(dir, 'dir');
    expect(readAclMarker(dir)?.v).toBe(ACL_MARKER_VERSION);
  });

  it('hardenDirectory : refus explicite pour le compte courant posé APRÈS la pose — vu par la relecture du produit sur la SDDL réelle (alias `LA` compris) ; sous un marqueur v:1, jamais promu sans nouvelle pose', () => {
    const dir = tmp('refus-apres');
    const sid = currentUserSid()!;
    expectApplied(dir, hardenDirectory(dir));
    expectHardened(dir, 'dir');
    // Marqueur v:1 écrit AVANT le refus : hérité par le marqueur, le refus d'écrire les attributs étendus en interdirait la
    // réécriture (une ouverture en écriture demande ce droit).
    writeFileSync(join(dir, ACL_MARKER_FILE), JSON.stringify({ v: 1, directory: dir, sid, at: '2026-10-01T00:00:00.000Z' }));
    denyAce(dir, sid, '(OI)(CI)(WEA)');
    const denied = daclOf(dir);
    check(deniesOf(denied, sid).length > 0, () => `refus du compte courant absent après icacls /deny\n  ${daclText(denied)}`);
    // Détection sans pose : la SDDL réelle, telle que Windows l'écrit, lue par le produit — non conforme.
    check(!isHardenedDacl(parseDacl(denied.sddl), sid), () => `refus du compte courant NON vu par la relecture du produit (parseDacl, isHardenedDacl)\n  ${daclText(denied)}`);
    // Marqueur v:1 : relecture unique ; le refus la rend non conforme → nouvelle pose, jamais un saut.
    const status = hardenDirectory(dir);
    const after = daclOf(dir);
    console.info(`[acl-ntfs:refus-apres] refus posé après la pose : ${denied.sddl}\n    après hardenDirectory sous marqueur v:1 (${JSON.stringify(status)}) : ${after.sddl}`);
    check(status.kind !== 'skipped', () => `marqueur v:1 promu sans nouvelle pose malgré le refus du compte courant\n  ${daclText(after)}`);
    check(deniesOf(after, sid).length === 0, () => `le refus du compte courant a survécu à la nouvelle pose — statut ${JSON.stringify(status)}\n  ${daclText(after)}`);
    expectApplied(dir, status);
    expectHardened(dir, 'dir');
    expect(readAclMarker(dir)?.v).toBe(ACL_MARKER_VERSION);
  });

  it('hardenDirectory : refus explicite pour Tout le monde (contient le compte courant et SYSTEM) — survit à la pose (`/grant:r` ne nomme pas ce groupe), DACL non conforme, échec dit, refus jamais retiré, aucun marqueur', () => {
    const dir = tmp('refus-tous');
    const everyone = 'S-1-1-0';
    denyAce(dir, everyone, '(OI)(CI)(WEA)');
    const status = hardenDirectory(dir);
    const after = daclOf(dir);
    console.info(`[acl-ntfs:refus-tous] après hardenDirectory (${JSON.stringify(status)}) : ${after.sddl}`);
    check(deniesOf(after, everyone).length > 0, () => `le refus de Tout le monde a disparu — statut ${JSON.stringify(status)}\n  ${daclText(after)}`);
    check(
      status.kind === 'failed' && status.reason.includes('refus explicite pour un groupe qui contient le compte courant et SYSTEM'),
      () => `échec « refus explicite pour un groupe… » attendu, reçu ${JSON.stringify(status)}\n  ${daclText(after)}`,
    );
    expect(readAclMarker(dir)).toBeNull();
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

  it('G1 : type du volume relevé seulement si la pose n’aboutit pas et qu’il n’est pas encore connu (PowerShell lente à froid)', () => {
    let lookups = 0;
    const lookup = (fs: string | null) => () => {
      lookups += 1;
      return fs;
    };
    const ok = { status: { kind: 'applied' as const }, conform: true };
    const failed = { status: { kind: 'failed' as const, reason: 'Fonction incorrecte.' }, conform: false };
    const unverified = { status: { kind: 'applied' as const, unverified: true as const }, conform: false };
    // Pose conforme (NTFS, cas courant) : aucune relève.
    expect(unhardenedVolumeVerdict(undefined, ok, lookup('NTFS'))).toBeNull();
    // Type déjà connu (sauté avant la pose s'il était sans ACL) : aucune relève.
    expect(unhardenedVolumeVerdict('NTFS', failed, lookup('NTFS'))).toBeNull();
    expect(unhardenedVolumeVerdict(null, failed, lookup('NTFS'))).toBeNull();
    expect(lookups).toBe(0);
    // Pose refusée sur un volume sans ACL : « unsupported », comme avant.
    expect(unhardenedVolumeVerdict(undefined, failed, lookup('exFAT'))).toEqual({ kind: 'unsupported', fileSystem: 'exFAT' });
    expect(unhardenedVolumeVerdict(undefined, unverified, lookup('FAT32'))).toEqual({ kind: 'unsupported', fileSystem: 'FAT32' });
    // Pose refusée sur NTFS, ou type indéterminable : l'échec de la pose est gardé.
    expect(unhardenedVolumeVerdict(undefined, failed, lookup('NTFS'))).toBeNull();
    expect(unhardenedVolumeVerdict(undefined, failed, lookup(null))).toBeNull();
    expect(lookups).toBe(4);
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

  it('isHardenedDacl : un refus explicite pour le compte courant ou SYSTEM rend la DACL non conforme ; le refus d’un tiers ne compte pas (relecture croisée du 2026-10-16)', () => {
    const base = `(A;OICI;FA;;;SY)(A;OICI;FA;;;${STANDARD_SID})`;
    expect(isHardenedDacl(parseDacl(`D:PAI(D;OICI;FA;;;${STANDARD_SID})${base}`), STANDARD_SID)).toBe(false);
    expect(isHardenedDacl(parseDacl(`D:PAI(D;OICI;WD;;;SY)${base}`), STANDARD_SID)).toBe(false);
    // Refus d'objet ou conditionnel : refus aussi.
    expect(isHardenedDacl(parseDacl(`D:PAI(XD;OICI;FA;;;${STANDARD_SID};(x))${base}`), STANDARD_SID)).toBe(false);
    // Compte RID 500 écrit `LA`, refusé sous cet alias.
    expect(isHardenedDacl(parseDacl('D:PAI(D;OICI;WD;;;LA)(A;OICI;FA;;;SY)(A;OICI;FA;;;LA)'), RUNNER_SID)).toBe(false);
    // Formes possibles d'un refus d'écriture des attributs étendus (`icacls /deny …:(WEA)`, 0x10) posé après la pose : droit
    // écrit par son alias SDDL (`RP`) ou en hexadécimal, attribution du compte amputée de ce droit par `/deny` (0x1f01ef).
    for (const rights of ['RP', '0x10']) {
      expect(isHardenedDacl(parseDacl(`D:PAI(D;OICI;${rights};;;LA)(A;OICI;FA;;;SY)(A;OICI;0x1f01ef;;;LA)`), RUNNER_SID), rights).toBe(false);
      expect(isHardenedDacl(parseDacl(`D:PAI(D;OICI;${rights};;;${STANDARD_SID})${base}`), STANDARD_SID), rights).toBe(false);
    }
    // Refus d'un tiers (Invités, Administrateurs) : n'ouvre d'accès à personne, ni étranger ni bloquant.
    expect(isHardenedDacl(parseDacl(`D:PAI(D;OICI;WD;;;BG)(D;OICI;FA;;;BA)${base}`), STANDARD_SID)).toBe(true);
    expect(foreignTrustees(parseDacl(`D:PAI(D;OICI;WD;;;WD)${base}`).entries, STANDARD_SID)).toEqual([]);
    // Refus pour Tout le monde ou Utilisateurs authentifiés : contiennent le compte courant ET SYSTEM — non conforme
    // (relecture du correctif du 2026-10-16), sans en faire un principal étranger.
    expect(isHardenedDacl(parseDacl(`D:PAI(D;OICI;WD;;;WD)${base}`), STANDARD_SID)).toBe(false);
    expect(isHardenedDacl(parseDacl(`D:PAI(D;OICI;FA;;;AU)${base}`), STANDARD_SID)).toBe(false);
    expect(isHardenedDacl(parseDacl(`D:PAI(D;OICI;FA;;;S-1-1-0)${base}`), STANDARD_SID)).toBe(false);
    // Un type d'ACE inconnu compte comme une attribution (choix prudent) : étranger.
    expect(foreignTrustees(parseDacl(`D:PAI(ZA;OICI;FA;;;BU)${base}`).entries, STANDARD_SID)).toEqual(['BU']);
  });

  it('isHardenedDacl : pleins droits exigés du compte courant et de SYSTEM — attribution réduite ou seulement héritable non conforme (SDDL relevée sous Windows, run 38973630195)', () => {
    // Forme écrite par la pose sous Windows (constatée) : conforme.
    expect(isHardenedDacl(parseDacl(`D:PAI(A;OICI;FA;;;SY)(A;OICI;FA;;;${STANDARD_SID})`), STANDARD_SID)).toBe(true);
    expect(isHardenedDacl(parseDacl('D:PAI(A;OICI;FA;;;SY)(A;OICI;FA;;;LA)'), RUNNER_SID)).toBe(true);
    // Masque équivalent ou générique : conforme ; fichier (sans héritage) : conforme.
    expect(isHardenedDacl(parseDacl(`D:PAI(A;OICI;0x1f01ff;;;SY)(A;OICI;GA;;;${STANDARD_SID})`), STANDARD_SID)).toBe(true);
    expect(isHardenedDacl(parseDacl(`D:PAI(A;;FA;;;SY)(A;;FA;;;${STANDARD_SID})`), STANDARD_SID, 'file')).toBe(true);
    // Dossier : la même DACL sans attribution héritable n'est pas conforme (ce qu'il contiendra ne l'hériterait pas) ;
    // attribution scindée (objet + héritable seulement) : conforme.
    expect(isHardenedDacl(parseDacl(`D:PAI(A;;FA;;;SY)(A;;FA;;;${STANDARD_SID})`), STANDARD_SID, 'dir')).toBe(false);
    expect(isHardenedDacl(parseDacl(`D:PAI(A;OICI;FA;;;SY)(A;;FA;;;${STANDARD_SID})(A;OICIIO;GA;;;${STANDARD_SID})`), STANDARD_SID, 'dir')).toBe(true);
    expect(isHardenedDacl(parseDacl(`D:PAI(A;OICI;FA;;;SY)(A;CI;FA;;;${STANDARD_SID})`), STANDARD_SID, 'dir')).toBe(false);
    // Attribution réduite par un refus puis son retrait (constaté : 0x1f01ef après `icacls /deny … (WEA)`) : non conforme.
    expect(isHardenedDacl(parseDacl('D:PAI(A;OICI;FA;;;SY)(A;OICI;0x1f01ef;;;LA)'), RUNNER_SID)).toBe(false);
    expect(isHardenedDacl(parseDacl(`D:PAI(A;OICI;0x1301bf;;;SY)(A;OICI;FA;;;${STANDARD_SID})`), STANDARD_SID)).toBe(false);
    // Lecture seule, ou pleins droits seulement hérités par les enfants (IO) : non conforme.
    expect(isHardenedDacl(parseDacl(`D:PAI(A;OICI;FA;;;SY)(A;OICI;FR;;;${STANDARD_SID})`), STANDARD_SID)).toBe(false);
    expect(isHardenedDacl(parseDacl(`D:PAI(A;OICI;FA;;;SY)(A;OICIIO;FA;;;${STANDARD_SID})`), STANDARD_SID)).toBe(false);
    // Une attribution pleine suffit, même accompagnée d'une autre plus étroite.
    expect(isHardenedDacl(parseDacl(`D:PAI(A;OICI;FA;;;SY)(A;OICI;FR;;;${STANDARD_SID})(A;OICI;FA;;;${STANDARD_SID})`), STANDARD_SID)).toBe(true);
  });

  it('compte courant écrit par un alias universel : SYSTEM (« SY »), Service local (« LS »), Service réseau (« NS ») — relecture croisée du 2026-10-16', () => {
    expect(isCurrentUserTrustee('SY', SYSTEM_SID)).toBe(true);
    expect(isCurrentUserTrustee('sy', SYSTEM_SID)).toBe(true);
    expect(isCurrentUserTrustee('LS', 'S-1-5-19')).toBe(true);
    expect(isCurrentUserTrustee('NS', 'S-1-5-20')).toBe(true);
    // Jamais pour un autre compte.
    expect(isCurrentUserTrustee('SY', STANDARD_SID)).toBe(false);
    expect(isCurrentUserTrustee('LS', STANDARD_SID)).toBe(false);
    expect(isCurrentUserTrustee('BA', STANDARD_SID)).toBe(false);
    // DACL d'un point lancé sous SYSTEM après la pose : conforme, rien d'étranger.
    expect(isHardenedDacl(parseDacl('D:PAI(A;OICI;FA;;;SY)'), SYSTEM_SID)).toBe(true);
    expect(foreignTrustees(parseDacl('D:PAI(A;OICI;FA;;;SY)(A;OICI;FA;;;BA)').entries, SYSTEM_SID)).toEqual(['BA']);
    // Service local : « LS » est le compte courant, pas un tiers.
    expect(foreignTrustees(parseDacl('D:PAI(A;OICI;FA;;;SY)(A;OICI;FA;;;LS)').entries, 'S-1-5-19')).toEqual([]);
    expect(isHardenedDacl(parseDacl('D:PAI(A;OICI;FA;;;SY)(A;OICI;FA;;;LS)'), 'S-1-5-19')).toBe(true);
    // Pour un compte ordinaire, « LS » reste un tiers.
    expect(foreignTrustees(parseDacl(`D:PAI(A;OICI;FA;;;SY)(A;OICI;FA;;;${STANDARD_SID})(A;OICI;FA;;;LS)`).entries, STANDARD_SID)).toEqual(['LS']);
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
    /**
     * Refus explicites (`(D;OICI;FA;;;…)`) du faux dossier, écrits en tête de la SDDL comme Windows les range.
     * `/inheritance:r` ne les touche pas (il ne retire que les ACE héritées) ; `/grant:r` efface ceux des principaux
     * qu'il **nomme** (compte courant, SYSTEM) et garde les autres (voir `grantKeepsNamedDenies`) ; `/remove` les
     * retire avec les attributions, `/remove:g` jamais.
     */
    denies: string[];
    /**
     * Branche **non observée** : `/grant:r` garde le refus d'un principal qu'il nomme. Par défaut (`false`), le faux suit
     * le comportement constaté sur le poste hébergé (SDDL relevée au run 38973630195 ; run 38948936384 : refus du compte courant posé avant la pose, statut
     * rendu `applied` — la relecture du produit n'y a plus trouvé ce refus ; essai « poste hébergé rejoué ») et cohérent
     * avec `SET_ACCESS` de `SetEntriesInAcl` (« discards any existing access control information for the trustee ») —
     * qu'`icacls /grant:r` passe par là est une hypothèse, sa documentation n'en dit rien. Gardée pour éprouver la
     * détection d'un refus qui survivrait sur un autre poste.
     */
    grantKeepsNamedDenies: boolean;
    /**
     * Retrait qui modifie la DACL **puis** rend une erreur (refus sur un descendant, délai de 60 s dépassé pendant la
     * propagation) : `status` = code 5 « Accès refusé. », `timeout` = `spawnSync` interrompu (ETIMEDOUT).
     */
    removeFailsAfterEffect: null | 'status' | 'timeout';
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
      denies: [],
      grantKeepsNamedDenies: false,
      removeFailsAfterEffect: null,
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
        // Les attributions passées à `/grant:r` sont VÉRIFIÉES (relecture croisée du 2026-10-16 : un faux qui les ignorait
        // laissait passer un SID faux, des drapeaux (OI)(CI) manquants ou `:F` sur un dossier) : exactement le compte
        // courant et SYSTEM, `(OI)(CI)F` pour un dossier, `F` pour un fichier, SYSTEM une seule fois quand il EST le
        // compte courant. Sinon : code 87, comme `icacls` devant un paramètre incorrect.
        const rights = statSync(args[0]!).isDirectory() ? '(OI)(CI)F' : 'F';
        const want = ['/grant:r', ...[...new Set([f.userSid, SYSTEM_SID])].map((sid) => `*${sid}:${rights}`)];
        if (JSON.stringify(args.slice(2)) !== JSON.stringify(want)) {
          return { status: 87, stdout: '', stderr: text(`Paramètre incorrect : ${args.slice(2).join(' ')} (attendu ${want.join(' ')})`) };
        }
        const token = (sid: string) => (sid === SYSTEM_SID ? 'SY' : sid === f.userSid ? f.userToken : sid);
        const named = want.slice(1).map((g) => g.slice(1, g.indexOf(':')));
        f.dacl = [...named.map(token), ...f.survivors];
        // `/grant:r` efface le refus des principaux qu'il nomme (écrits par alias ou par SID), jamais celui d'un autre.
        if (!f.grantKeepsNamedDenies) f.denies = f.denies.filter((t) => !named.some((sid) => t === sid || t === token(sid)));
        f.protectedDacl = f.inheritanceSticks;
        return ok('Traitement réussi de 1 fichiers');
      }
      if (op === '/save') {
        if (!f.saveWorks) return { status: 1, stdout: '', stderr: text('lecture refusée') };
        const sddl = `D:${f.protectedDacl ? 'P' : ''}AI${f.denies.map((t) => `(D;OICI;FA;;;${t})`).join('')}${f.dacl.map((t) => `(A;OICI;FA;;;${t})`).join('')}`;
        writeFileSync(args[2]!, `\uFEFF${basename(args[0]!)}\r\n${sddl}\r\n\r\n`, 'utf16le');
        return ok();
      }
      if (op === '/remove' || op === '/remove:g' || op === '/remove:d') {
        const sid = (args[2] ?? '').replace(/^\*/, '');
        if (f.removeDenied.includes(sid)) return { status: 5, stdout: '', stderr: text(`${args[0]!}: Accès refusé.\r\nTraitement réussi de 0 fichiers ; échec du traitement de 1 fichiers`) };
        const other = (t: string) => FAKE_ALIAS_SIDS[t] !== sid && t !== sid;
        // `/remove` sans suffixe retire attributions ET refus du principal ; `:g` les attributions, `:d` les refus.
        if (f.removeWorks && op !== '/remove:d') f.dacl = f.dacl.filter(other);
        if (f.removeWorks && op !== '/remove:g') f.denies = f.denies.filter(other);
        if (f.removeFailsAfterEffect === 'status') return { status: 5, stdout: '', stderr: text(`${args[0]!}\\files: Accès refusé.\r\nTraitement réussi de 1 fichiers ; échec du traitement de 1 fichiers`) };
        if (f.removeFailsAfterEffect === 'timeout') {
          return { status: null, stdout: '', stderr: '', error: Object.assign(new Error(`spawnSync ${cmd} ETIMEDOUT`), { code: 'ETIMEDOUT' }) };
        }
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
  const removals = (f: Fake) => f.calls.filter((c) => c[1]?.startsWith('/remove')).map((c) => `${c[1]} ${c[2]}`);
  const ops = (f: Fake) => f.calls.map((c) => c[1]);
  /** Marqueur tel que l'écrivait la version sans relecture de la DACL. */
  const writeMarkerV1 = (dir: string, sid: string) => writeFileSync(join(dir, ACL_MARKER_FILE), JSON.stringify({ v: 1, directory: dir, sid, at: '2026-10-01T00:00:00.000Z' }));

  it('compte administrateur RID 500 : l’attribution Administrateurs laissée par la pose est retirée, tracée, la DACL finale est conforme', async () => {
    const f = fake({ userSid: RUNNER_SID, userToken: 'LA', survivors: ['BA'] });
    const dir = tmp('sim-admin');
    const acl = await freshAcl();
    const status = asWindows(() => acl.hardenDirectory(dir));
    expect(status).toEqual({ kind: 'applied', removed: ['BA'] });
    expect(removals(f)).toEqual(['/remove:g *S-1-5-32-544']);
    expect(f.dacl).toEqual(['LA', 'SY']);
    expect(acl.readAclMarker(dir)).toMatchObject({ v: 2, sid: RUNNER_SID, directory: dir });
    // Pose, relecture, retrait, relecture de confirmation — dans cet ordre.
    expect(ops(f)).toEqual(['/inheritance:r', '/save', '/remove:g', '/save']);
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
    // Pose exacte (vérifiée aussi par le faux icacls) : héritage retiré, compte courant et SYSTEM héritables.
    expect(f.calls[0]).toEqual([dir, '/inheritance:r', '/grant:r', `*${STANDARD_SID}:(OI)(CI)F`, '*S-1-5-18:(OI)(CI)F']);
    // DACL relue et trouvée conforme : marqueur de la version courante.
    expect(acl.readAclMarker(dir)).toMatchObject({ v: 2, sid: STANDARD_SID, directory: dir });
  });

  it('plusieurs principaux étrangers (Administrateurs, Utilisateurs, Tout le monde) : chacun retiré, compte courant et SYSTEM jamais touchés', async () => {
    const f = fake({ survivors: ['BA', 'BU', 'WD'] });
    const dir = tmp('sim-multi');
    const acl = await freshAcl();
    expect(asWindows(() => acl.hardenDirectory(dir))).toEqual({ kind: 'applied', removed: ['BA', 'BU', 'WD'] });
    expect(removals(f)).toEqual(['/remove:g *S-1-5-32-544', '/remove:g *S-1-5-32-545', '/remove:g *S-1-1-0']);
    expect(f.dacl).toEqual([STANDARD_SID, 'SY']);
  });

  it('alias universels de la table complétée (Utilisateurs de gestion à distance, code à écriture restreinte) : retirés, pas d’échec évitable', async () => {
    const f = fake({ survivors: ['RM', 'WR'] });
    const dir = tmp('sim-table');
    const acl = await freshAcl();
    expect(asWindows(() => acl.hardenDirectory(dir))).toEqual({ kind: 'applied', removed: ['RM', 'WR'] });
    expect(removals(f)).toEqual(['/remove:g *S-1-5-32-580', '/remove:g *S-1-5-33']);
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
    expect(ops(f)).toEqual(['/inheritance:r', '/save', '/remove:g', '/save']);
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
    expect(removals(f)).toEqual(['/remove:g *S-1-5-32-544', '/remove:g *S-1-5-32-545']);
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
    expect(removals(f)).toEqual(['/remove:g *S-1-5-32-544', '/remove:g *S-1-5-32-545']);
    expect(status.kind).toBe('failed');
    if (status.kind !== 'failed') return;
    expect(status.removed).toEqual(['BU']);
    expect(status.reason).toContain('Administrateurs (BA)');
    expect(status.reason).toContain('Accès refusé');
    // Des retraits ont été lancés : la seconde relecture a lieu, elle fait foi.
    expect(ops(f)).toEqual(['/inheritance:r', '/save', '/remove:g', '/remove:g', '/save']);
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
    expect(removals(f)).toEqual(['/remove:g *S-1-5-32-544']);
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
    expect(ops(f)).toEqual(['/save', '/inheritance:r', '/save', '/remove:g', '/save']);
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
    expect(ops(f)).toEqual(['/inheritance:r', '/save', '/remove:g', '/save']);
    expect(acl.readAclMarker(dir)?.v).toBe(1);
  });

  it('fichier (coffre) : même relecture, mêmes retraits, même trace', async () => {
    const f = fake({ userSid: RUNNER_SID, userToken: 'LA', survivors: ['BA'] });
    const file = join(tmp('sim-fichier'), 'coffre.posvault');
    writeFileSync(file, 'coffre');
    const acl = await freshAcl();
    expect(asWindows(() => acl.hardenFile(file))).toEqual({ kind: 'applied', removed: ['BA'] });
    expect(removals(f)).toEqual(['/remove:g *S-1-5-32-544']);
    expect(f.dacl).toEqual(['LA', 'SY']);
    // Fichier : attributions non héritables (`F` seul).
    expect(f.calls[0]).toEqual([file, '/inheritance:r', '/grant:r', `*${RUNNER_SID}:F`, '*S-1-5-18:F']);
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
    expect(ops(f)).toEqual(['/save', '/inheritance:r', '/save', '/remove:g', '/save']);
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

  /* -------------------------------------------- relecture croisée du 2026-10-16 (constats confirmés, dimension ACL) */

  it('processus lancé sous SYSTEM (service WinSW du point) : compte courant écrit « SY », pose unique, conforme, marqueur v:2, sauté ensuite', async () => {
    const f = fake({ userSid: SYSTEM_SID, userToken: 'SY' });
    const dir = tmp('sim-system');
    const acl = await freshAcl();
    const status = asWindows(() => acl.hardenDirectory(dir));
    expect(status).toEqual({ kind: 'applied' });
    // SYSTEM est le compte courant : une seule attribution, jamais deux fois le même SID.
    expect(f.calls[0]).toEqual([dir, '/inheritance:r', '/grant:r', '*S-1-5-18:(OI)(CI)F']);
    expect(f.dacl).toEqual(['SY']);
    expect(ops(f)).toEqual(['/inheritance:r', '/save']);
    expect(acl.readAclMarker(dir)).toMatchObject({ v: 2, sid: SYSTEM_SID, directory: dir });
    expect(acl.aclJournalAction(status)).toBe('security.acl.hardened');
    // Démarrage suivant du point : aucune propagation refaite.
    f.calls.length = 0;
    expect(asWindows(() => acl.hardenDirectory(dir))).toEqual({ kind: 'skipped' });
    expect(f.calls).toEqual([]);
  });

  it('processus sous SYSTEM, point mis à jour (marqueur v:1) : une relecture, conforme, marqueur v:2 sans nouvelle pose', async () => {
    const f = fake({ userSid: SYSTEM_SID, userToken: 'SY', dacl: ['SY'], protectedDacl: true });
    const dir = tmp('sim-system-v1');
    writeMarkerV1(dir, SYSTEM_SID);
    const acl = await freshAcl();
    expect(asWindows(() => acl.hardenDirectory(dir))).toEqual({ kind: 'skipped' });
    expect(ops(f)).toEqual(['/save']);
    expect(acl.readAclMarker(dir)?.v).toBe(2);
  });

  it('processus sous SYSTEM et Administrateurs resté : Administrateurs retiré, SYSTEM jamais touché', async () => {
    const f = fake({ userSid: SYSTEM_SID, userToken: 'SY', survivors: ['BA'] });
    const dir = tmp('sim-system-ba');
    const acl = await freshAcl();
    expect(asWindows(() => acl.hardenDirectory(dir))).toEqual({ kind: 'applied', removed: ['BA'] });
    expect(removals(f)).toEqual(['/remove:g *S-1-5-32-544']);
    expect(f.dacl).toEqual(['SY']);
  });

  it('processus sous Service local (« LS ») ou Service réseau (« NS ») : le compte courant n’est jamais pris pour un tiers', async () => {
    for (const [userSid, userToken] of [['S-1-5-19', 'LS'], ['S-1-5-20', 'NS']] as const) {
      const f = fake({ userSid, userToken, survivors: ['BA'] });
      const dir = tmp('sim-service');
      const acl = await freshAcl();
      const status = asWindows(() => acl.hardenDirectory(dir));
      expect(status, userToken).toEqual({ kind: 'applied', removed: ['BA'] });
      expect(removals(f), userToken).toEqual(['/remove:g *S-1-5-32-544']);
      expect(f.dacl, userToken).toEqual([userToken, 'SY']);
      expect(acl.readAclMarker(dir), userToken).toMatchObject({ v: 2, sid: userSid });
    }
  });

  it('retrait qui modifie la racine puis rend une erreur (code 5 ou délai dépassé) : échec dit, retrait cité, aucun marqueur, pose refaite au passage suivant', async () => {
    for (const failure of ['status', 'timeout'] as const) {
      const f = fake({ userSid: RUNNER_SID, userToken: 'LA', survivors: ['BA'], removeFailsAfterEffect: failure });
      const dir = tmp('sim-retrait-erreur');
      const acl = await freshAcl();
      const status = asWindows(() => acl.hardenDirectory(dir));
      // La racine relue est propre…
      expect(f.dacl, failure).toEqual(['LA', 'SY']);
      // …mais icacls a signalé une erreur : la descendance n'est pas prouvée, rien n'est annoncé « durci ».
      expect(status, failure).toMatchObject({ kind: 'failed', removed: ['BA'] });
      if (status.kind !== 'failed') return;
      expect(status.reason, failure).toContain(failure === 'status' ? 'Accès refusé' : 'ETIMEDOUT');
      expect(status.reason, failure).toContain('l’effet sur son contenu n’est pas établi');
      const message = acl.aclStatusMessage(dir, status);
      expect(message, failure).toContain('a échoué');
      expect(message, failure).not.toContain('Droits NTFS durcis');
      expect(acl.aclJournalAction(status), failure).toBe('security.acl.failed');
      expect(acl.readAclMarker(dir), failure).toBeNull();
      // Passage suivant, sans erreur : pose et propagation refaites, et seulement alors v:2.
      f.removeFailsAfterEffect = null;
      f.survivors = [];
      f.calls.length = 0;
      expect(asWindows(() => acl.hardenDirectory(dir)), failure).toEqual({ kind: 'applied' });
      expect(ops(f), failure).toEqual(['/inheritance:r', '/save']);
      expect(acl.readAclMarker(dir)?.v, failure).toBe(2);
    }
  });

  it('fichier (coffre) : erreur d’icacls au retrait mais DACL relue propre — la relecture du fichier fait foi (pas de descendance)', async () => {
    const f = fake({ userSid: RUNNER_SID, userToken: 'LA', survivors: ['BA'], removeFailsAfterEffect: 'status' });
    const file = join(tmp('sim-fichier-erreur'), 'coffre.posvault');
    writeFileSync(file, 'coffre');
    const acl = await freshAcl();
    expect(asWindows(() => acl.hardenFile(file))).toEqual({ kind: 'applied', removed: ['BA'] });
    expect(f.dacl).toEqual(['LA', 'SY']);
  });

  it('poste hébergé rejoué (run 38948936384) : compte RID 500 (« LA »), Administrateurs laissé, refus du compte posé avant la pose → statut observé sous Windows, seulement si `/grant:r` efface ce refus', async () => {
    // Statut rendu sous Windows : { kind: 'applied', removed: ['BA'] }. Le faux qui garde le refus (ancienne prémisse
    // « un refus survit à /grant:r ») rend un échec « refus explicite pour le compte courant » : la relecture du produit
    // voit bien un refus écrit sous l'alias `LA`. Seule la branche où la pose efface le refus reproduit l'observation.
    const f = fake({ userSid: RUNNER_SID, userToken: 'LA', survivors: ['BA'], denies: ['LA'] });
    const dir = tmp('sim-refus-runner');
    const acl = await freshAcl();
    expect(asWindows(() => acl.hardenDirectory(dir))).toEqual({ kind: 'applied', removed: ['BA'] });
    expect(f.denies).toEqual([]);
    expect(f.dacl).toEqual(['LA', 'SY']);
    // Le produit n'a rien demandé contre le refus : seule l'attribution d'Administrateurs est retirée.
    expect(removals(f)).toEqual(['/remove:g *S-1-5-32-544']);
    expect(ops(f)).toEqual(['/inheritance:r', '/save', '/remove:g', '/save']);
    expect(acl.readAclMarker(dir)).toMatchObject({ v: 2, sid: RUNNER_SID });

    // Branche non observée : le refus survit — non conforme, échec dit, Administrateurs retiré quand même, aucun marqueur.
    const g = fake({ userSid: RUNNER_SID, userToken: 'LA', survivors: ['BA'], denies: ['LA'], grantKeepsNamedDenies: true });
    const kept = tmp('sim-refus-runner-garde');
    const acl2 = await freshAcl();
    const status = asWindows(() => acl2.hardenDirectory(kept));
    expect(status).toMatchObject({ kind: 'failed', removed: ['BA'], reason: expect.stringContaining('refus explicite pour le compte courant') });
    expect(g.denies).toEqual(['LA']);
    expect(acl2.readAclMarker(kept)).toBeNull();
  });

  it('refus explicite pour le compte courant ou pour SYSTEM, posé avant la pose : effacé par la pose qui nomme ces deux comptes (constaté pour le compte courant, supposé pour SYSTEM), DACL conforme, marqueur v:2 — jamais retiré par une commande du produit', async () => {
    for (const denied of [STANDARD_SID, 'SY', SYSTEM_SID]) {
      const f = fake({ denies: [denied] });
      const dir = tmp('sim-refus-compte');
      const acl = await freshAcl();
      expect(asWindows(() => acl.hardenDirectory(dir)), denied).toEqual({ kind: 'applied' });
      expect(f.denies, denied).toEqual([]);
      expect(removals(f), denied).toEqual([]);
      expect(acl.readAclMarker(dir), denied).toMatchObject({ v: 2, sid: STANDARD_SID });
    }
  });

  it('refus explicite pour le compte courant ou pour SYSTEM qui survivrait à la pose (branche non observée) : DACL non conforme, échec dit, aucun marqueur, refus jamais retiré', async () => {
    for (const [denied, label] of [
      [STANDARD_SID, 'refus explicite pour le compte courant'],
      ['SY', 'refus explicite pour SYSTEM'],
    ] as const) {
      const f = fake({ denies: [denied], grantKeepsNamedDenies: true });
      const dir = tmp('sim-refus-compte-garde');
      const acl = await freshAcl();
      const status = asWindows(() => acl.hardenDirectory(dir));
      expect(status, label).toMatchObject({ kind: 'failed', reason: expect.stringContaining(label) });
      expect(acl.aclStatusMessage(dir, status), label).not.toContain('Droits NTFS durcis');
      expect(acl.readAclMarker(dir), label).toBeNull();
      // Le refus n'est jamais retiré par le produit : il appartient à qui l'a posé.
      expect(f.denies, label).toEqual([denied]);
      expect(removals(f), label).toEqual([]);
    }
  });

  it('refus explicite pour le compte courant posé SOUS un marqueur v:1 : la relecture le voit, jamais de promotion en v:2 sans nouvelle pose ; la pose l’efface (constaté au run 38973630195) — s’il survivait, échec dit et v:1 gardé', async () => {
    // Comportement constaté (SDDL relevée au run 38973630195) : la nouvelle pose efface le refus, la DACL relue est conforme, v:2 sur cette preuve.
    const f = fake({ dacl: [STANDARD_SID, 'SY'], protectedDacl: true, denies: [STANDARD_SID] });
    const dir = tmp('sim-refus-v1');
    writeMarkerV1(dir, STANDARD_SID);
    const acl = await freshAcl();
    expect(asWindows(() => acl.hardenDirectory(dir))).toEqual({ kind: 'applied' });
    // Relecture (refus vu : non conforme), puis pose complète et relecture de la DACL posée — jamais un saut.
    expect(ops(f)).toEqual(['/save', '/inheritance:r', '/save']);
    expect(f.denies).toEqual([]);
    expect(acl.readAclMarker(dir)?.v).toBe(2);

    // Branche non observée : le refus survit à la pose — échec dit, marqueur v:1 laissé.
    const g = fake({ dacl: [STANDARD_SID, 'SY'], protectedDacl: true, denies: [STANDARD_SID], grantKeepsNamedDenies: true });
    const kept = tmp('sim-refus-v1-garde');
    writeMarkerV1(kept, STANDARD_SID);
    const acl2 = await freshAcl();
    expect(asWindows(() => acl2.hardenDirectory(kept))).toMatchObject({ kind: 'failed', reason: expect.stringContaining('refus explicite pour le compte courant') });
    expect(ops(g)).toEqual(['/save', '/inheritance:r', '/save']);
    expect(acl2.readAclMarker(kept)?.v).toBe(1);
  });

  it('refus seul d’un tiers (Invités) : ni retiré ni cité (« Accès retiré » serait faux), DACL conforme, marqueur v:2', async () => {
    const f = fake({ denies: ['BG'] });
    const dir = tmp('sim-refus-tiers');
    const acl = await freshAcl();
    const status = asWindows(() => acl.hardenDirectory(dir));
    expect(status).toEqual({ kind: 'applied' });
    expect(removals(f)).toEqual([]);
    expect(f.denies).toEqual(['BG']);
    expect(acl.aclStatusMessage(dir, status)).not.toContain('retiré');
    expect(acl.readAclMarker(dir)?.v).toBe(2);
  });

  it('refus pour Tout le monde ou Utilisateurs authentifiés (contiennent le compte courant ET SYSTEM) : non conforme, aucun marqueur, refus jamais retiré', async () => {
    // Relecture du correctif (2026-10-16) : un tel refus était conservé et la DACL déclarée conforme (v:2 jamais revérifié).
    // `/grant:r` ne nomme ni l'un ni l'autre groupe : leur refus survit à la pose dans les deux branches du faux (comme
    // celui des Invités, constaté sous Windows — essai « refus explicite d'un tiers (Invités) conservé »).
    for (const [denied, grantKeepsNamedDenies] of ['WD', 'AU', 'S-1-1-0', 'S-1-5-11'].flatMap((d) => [[d, false], [d, true]] as const)) {
      const f = fake({ denies: [denied], grantKeepsNamedDenies });
      const dir = tmp('sim-refus-tous');
      const acl = await freshAcl();
      const status = asWindows(() => acl.hardenDirectory(dir));
      expect(status, denied).toMatchObject({ kind: 'failed', reason: expect.stringContaining('refus explicite pour un groupe qui contient le compte courant et SYSTEM') });
      expect(acl.readAclMarker(dir), denied).toBeNull();
      expect(f.denies, denied).toEqual([denied]);
      expect(removals(f), denied).toEqual([]);
    }
  });

  it('tiers à la fois attribué et refusé : seule l’attribution est retirée (/remove:g), le refus reste', async () => {
    const f = fake({ survivors: ['BU'], denies: ['BU'] });
    const dir = tmp('sim-refus-et-attribution');
    const acl = await freshAcl();
    expect(asWindows(() => acl.hardenDirectory(dir))).toEqual({ kind: 'applied', removed: ['BU'] });
    expect(removals(f)).toEqual(['/remove:g *S-1-5-32-545']);
    expect(f.dacl).toEqual([STANDARD_SID, 'SY']);
    expect(f.denies).toEqual(['BU']);
  });

  it('échec calculé pendant une ouverture qui échoue ensuite (jamais journalisé) : redit au passage suivant, puis tu une fois journalisé', async () => {
    fake({ survivors: ['DA'] });
    const dir = tmp('sim-echec-non-dit');
    const acl = await freshAcl();
    // Ouverture interrompue après le durcissement : `aclJournalAction` n'est jamais appelé pour ce statut.
    expect(asWindows(() => acl.hardenDirectory(dir))).toMatchObject({ kind: 'failed', repeat: false });
    // Ouverture suivante, même processus : l'échec n'a jamais été dit, il l'est maintenant.
    const second = asWindows(() => acl.hardenDirectory(dir));
    expect(second).toMatchObject({ kind: 'failed', repeat: false });
    expect(acl.aclJournalAction(second)).toBe('security.acl.failed');
    // Dit : le passage suivant est muet (aucun doublon au journal).
    const third = asWindows(() => acl.hardenDirectory(dir));
    expect(third).toMatchObject({ kind: 'failed', repeat: true });
    expect(acl.aclJournalAction(third)).toBeNull();
  });

  it('marqueur impossible à renommer (cible occupée) : aucun temporaire laissé à la racine du dossier durci', async () => {
    fake();
    const dir = tmp('sim-marqueur-reste');
    // Un dossier au nom du marqueur fait échouer le renommage du temporaire (EISDIR ici ; sous Windows, par exemple
    // un marqueur tenu ouvert sans partage de suppression — hypothèse, non observée).
    mkdirSync(join(dir, ACL_MARKER_FILE));
    const acl = await freshAcl();
    expect(asWindows(() => acl.hardenDirectory(dir))).toEqual({ kind: 'applied' });
    expect(readdirSync(dir).filter((n) => n.includes('.tmp-'))).toEqual([]);
  });

  it('faux icacls : une pose aux attributions erronées est refusée (code 87) — le faux vérifie la pose, il ne la reconstruit pas', async () => {
    const f = fake();
    const dir = tmp('sim-pose-erronee');
    const acl = await freshAcl();
    const before = [...f.dacl];
    // Pose fautive (Utilisateurs à la place du compte, sans (OI)(CI)) : refusée, DACL inchangée.
    expect(sim.spawn!('icacls.exe', [dir, '/inheritance:r', '/grant:r', '*S-1-5-32-545:F', '*S-1-5-18:F']).status).toBe(87);
    // Compte courant sans drapeaux d'héritage sur un dossier : refusée aussi.
    expect(sim.spawn!('icacls.exe', [dir, '/inheritance:r', '/grant:r', `*${STANDARD_SID}:F`, '*S-1-5-18:(OI)(CI)F']).status).toBe(87);
    expect(f.dacl).toEqual(before);
    // La pose du produit, elle, est acceptée.
    expect(asWindows(() => acl.hardenDirectory(dir))).toEqual({ kind: 'applied' });
  });
});

describe.skipIf(!WIN)("explication des refus système sous Windows (CH-102)", () => {
  it('EACCES/EPERM/CANTOPEN : l’indice « droits NTFS d’un autre poste » est donné', () => {
    for (const code of ['EACCES', 'EPERM']) {
      const f = systemFailure({ code }, 'C:\\espaces\\un', 'ouvert');
      expect(f?.reason).toContain('NTFS');
    }
    const sqlite = systemFailure({ name: 'SqliteError', code: 'SQLITE_CANTOPEN' }, 'C:\\espaces\\un', 'ouvert');
    expect(sqlite?.reason).toContain('NTFS');
    // Un code sans rapport avec les droits ne dit rien de tel.
    expect(systemFailure({ code: 'ENOSPC' }, 'C:\\espaces\\un', 'ouvert')?.reason).not.toContain('NTFS');
  });
});
