/**
 * CH-102 / SEC-D-5 — durcissement NTFS de l'espace de travail sous Windows (pan Windows du constat).
 * Recette honnête sur Windows réel : les ACL sont relues dans la SDDL réelle (`icacls /save`), jamais
 * affirmées ; les événements du journal sont lus dans la base. Sous POSIX, les modes 0700/0600 jouent
 * le rôle équivalent (vérifiés dans `workspace-droits.test.ts`) — ce fichier ne joue rien hors Windows.
 *
 * Les principaux de la DACL sont comparés **résolus en SID**, jamais comme chaînes : Windows écrit la SDDL
 * avec des alias (`SY`, `BA`, `LA`…), et le compte administrateur intégré (RID 500, celui du poste hébergé de
 * recette) devient `LA` à la place de son SID complet. Les alias relatifs au poste sont résolus par Windows
 * lui-même (`RawSecurityDescriptor`) ; les alias universels par une table propre à l'essai. L'exigence reste
 * stricte : exactement le compte courant et SYSTEM, que le compte soit standard ou administrateur.
 */
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ACL_MARKER_FILE, ACL_MARKER_VERSION, SYSTEM_SID, currentUserSid, readAclMarker } from '../../src/backend/util/acl';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { testEnv, type TestEnv } from '../helpers/backend';

const WIN = process.platform === 'win32';
let env: TestEnv;
const dirs: string[] = [];

/** Outil de `System32` par chemin absolu (un `icacls` POSIX en tête de `PATH` ne serait pas le bon). */
const system32 = (...parts: string[]) => join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', ...parts);

/**
 * Supprime un dossier d'essai durci par le produit. La suppression (`attempt`, par défaut un `rmSync` à reprises
 * courtes) est d'abord tentée telle quelle : un refus n'est jamais avalé — sous Windows, son code et son chemin sont
 * imprimés (`[workspace-acl:nettoyage]`, pour savoir si l'EPERM de la recette hébergée se reproduit), puis les ACL
 * sont réinitialisées (héritage du parent rétabli, `icacls /reset /T`) et la suppression reprise ; elle dit alors
 * toute erreur restante. Ailleurs, le refus est rendu tel quel.
 */
function removeTestTree(path: string, attempt = () => rmSync(path, { recursive: true, force: true, maxRetries: 2, retryDelay: 100 })): void {
  try {
    attempt();
  } catch (e) {
    if (!WIN) throw e;
    const err = e as NodeJS.ErrnoException;
    console.warn(`[workspace-acl:nettoyage] suppression refusée (${err.code ?? err.message}) : ${err.path ?? path} — droits réinitialisés (icacls /reset /T), puis reprise`);
    if (existsSync(path)) spawnSync(system32('icacls.exe'), [path, '/reset', '/T', '/C', '/Q'], { timeout: 60_000, windowsHide: true });
    // Reprises à délai croissant (≈ 3 s au plus ; effectives sur EPERM à partir de Node 24.21 seulement).
    rmSync(path, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
}

beforeEach(() => {
  env = testEnv();
});
// Délai du crochet : la tentative, la réinitialisation et la reprise doivent pouvoir s'enchaîner sans que
// l'expiration du crochet ne masque le refus imprimé.
afterEach(() => {
  // L'espace de l'essai peut être resté ouvert (assertion échouée avant `workspace.close`) : `cleanup` ferme les
  // sessions avant de supprimer — c'est la première tentative.
  if (env) removeTestTree(env.root, () => env.cleanup());
  for (const d of dirs.splice(0)) removeTestTree(d);
}, 30_000);

/** SDDL réelle d'un chemin, lue par `icacls /save` (ligne 2 du fichier UTF-16LE). */
function sddlOf(path: string): string {
  const out = join(tmpdir(), `pos-acl-save-${randomBytes(4).toString('hex')}.txt`);
  const r = spawnSync(system32('icacls.exe'), [path, '/save', out], { encoding: 'utf8', timeout: 20_000, windowsHide: true });
  expect(r.status, `icacls /save sur ${path} : ${r.stderr || r.stdout}`).toBe(0);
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

/** Pièces utiles à l'analyse d'un écart (SDDL brute, SID résolus, compte courant, DACL du parent d'où vient l'héritage). */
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

/** Racine durcie : héritage retiré, exactement le compte courant et SYSTEM en pleins droits héritables. */
function expectHardened(path: string): void {
  const d = daclOf(path);
  check(d.protected, () => `héritage non retiré\n  ${diagnose(path, d)}`);
  expectOnlyOwnerAndSystem(path, d);
  check(d.aces.every((a) => a.type === 'A' && a.rights === 'FA' && a.flags === 'OICI'), () => `attributions attendues (A;OICI;FA)\n  ${diagnose(path, d)}`);
}

/** Descendant d'une racine durcie : les mêmes deux principaux, reçus en héritage (`ID`), héritage non bloqué. */
function expectInherited(path: string): void {
  const d = daclOf(path);
  check(!d.protected, () => `héritage bloqué sur un descendant\n  ${diagnose(path, d)}`);
  expectOnlyOwnerAndSystem(path, d);
  check(d.aces.every((a) => a.type === 'A' && a.rights === 'FA' && a.flags.includes('ID')), () => `attributions héritées attendues (A;…ID;FA)\n  ${diagnose(path, d)}`);
}

/** Événements `security.acl.*` du journal de l'espace ouvert, dans l'ordre. */
function aclEvents(app: BackendApp): { action: string; data: string }[] {
  const session = app.currentSession as unknown as { db: { all<T>(sql: string): T[] } } | null;
  expect(session, 'un espace est ouvert').toBeTruthy();
  return session!.db.all<{ action: string; data: string }>("SELECT action, data FROM events WHERE action LIKE 'security.acl.%' ORDER BY seq");
}

// Délai large : la résolution des alias SDDL relatifs au poste (PowerShell, démarrage à froid) et les relectures
// `icacls /save` s'ajoutent à la création de l'espace ; un poste hébergé lent ne doit pas échouer pour un délai.
describe.skipIf(!WIN)('espace de travail : durcissement NTFS (CH-102, SEC-D-5)', { timeout: 60_000 }, () => {
  it('à la création : racine limitée au compte courant et à SYSTEM ; files/, base et sauvegardes héritent', async () => {
    const dir = join(env.workspacesDir, 'espace');
    const app = env.makeApp();
    await app.call('workspace.create', { directory: dir, name: 'Espace' });

    // Racine : héritage retiré (D:P), exactement les deux attributions attendues (SID résolus).
    expectHardened(dir);

    // Descendance héritée : données structurées, fichiers gérés — et `files/backup/` (SEC-D-5) dès qu'il existe.
    for (const p of [join(dir, 'files'), join(dir, 'workspace.sqlite')]) expectInherited(p);
    mkdirSync(join(dir, 'files', 'backup', 'auto'), { recursive: true });
    writeFileSync(join(dir, 'files', 'backup', 'auto', 'sauvegarde.posbackup'), 'archive');
    for (const p of [join(dir, 'files', 'backup'), join(dir, 'files', 'backup', 'auto', 'sauvegarde.posbackup')]) expectInherited(p);

    // Marqueur lié au chemin et au compte, version courante ; événement tracé au journal.
    expect(existsSync(join(dir, ACL_MARKER_FILE))).toBe(true);
    expect(readAclMarker(dir)).toMatchObject({ v: ACL_MARKER_VERSION, directory: dir });
    const events = aclEvents(app);
    expect(events).toHaveLength(1);
    expect(events[0]!.action).toBe('security.acl.hardened');
    expect(events[0]!.data).toContain('durcis');
    // Un retrait fait par le produit après la pose (attribution Administrateurs du poste hébergé) est cité au journal ;
    // imprimé ici pour rester observable dans le journal de la recette.
    if (events[0]!.data.includes('retiré')) console.warn(`[workspace-acl:retraits] ${dir} : ${events[0]!.data}`);

    await app.call('workspace.close');
  });

  it('à la réouverture : déjà durci → marqueur sauté, aucun doublon au journal', async () => {
    const dir = join(env.workspacesDir, 'espace');
    const app = env.makeApp();
    await app.call('workspace.create', { directory: dir, name: 'Espace' });
    await app.call('workspace.close');
    await app.call('workspace.open', { directory: dir });
    expect(aclEvents(app)).toHaveLength(1);
    await app.call('workspace.close');
  });

  it('espace durci par la version sans relecture (marqueur v:1) : DACL relue une fois à l’ouverture ; une attribution Administrateurs restée est retirée et journalisée', async () => {
    const dir = join(env.workspacesDir, 'espace');
    const app = env.makeApp();
    await app.call('workspace.create', { directory: dir, name: 'Espace' });
    await app.call('workspace.close');
    const markV1 = () => writeFileSync(join(dir, ACL_MARKER_FILE), JSON.stringify({ v: 1, directory: dir, sid: currentUserSid(), at: '2026-10-01T00:00:00.000Z' }));

    // DACL conforme sous un marqueur v:1 : aucune nouvelle pose, rien au journal, marqueur à jour.
    markV1();
    await app.call('workspace.open', { directory: dir });
    expect(aclEvents(app)).toHaveLength(1);
    expect(readAclMarker(dir)?.v).toBe(ACL_MARKER_VERSION);
    await app.call('workspace.close');

    // État d'un espace durci par l'ancienne version sur le poste hébergé : Administrateurs attribué sur la racine.
    const r = spawnSync(system32('icacls.exe'), [dir, '/grant', '*S-1-5-32-544:(OI)(CI)F'], { encoding: 'utf8', timeout: 20_000, windowsHide: true });
    expect(r.status, `icacls /grant : ${r.stderr || r.stdout}`).toBe(0);
    markV1();
    await app.call('workspace.open', { directory: dir });
    expectHardened(dir);
    expectInherited(join(dir, 'workspace.sqlite'));
    const events = aclEvents(app);
    expect(events).toHaveLength(2);
    expect(events[1]!.action).toBe('security.acl.hardened');
    expect(events[1]!.data).toContain('Administrateurs');
    expect(readAclMarker(dir)?.v).toBe(ACL_MARKER_VERSION);
    await app.call('workspace.close');
  });

  it('rattrapage : un espace d’avant CH-102 (sans marqueur) est durci au premier accès', async () => {
    const dir = join(env.workspacesDir, 'espace');
    const app = env.makeApp();
    await app.call('workspace.create', { directory: dir, name: 'Espace' });
    await app.call('workspace.close');
    // Simule l'espace d'une version antérieure : pas de marqueur, droits par défaut du parent.
    rmSync(join(dir, ACL_MARKER_FILE), { force: true });
    await app.call('workspace.open', { directory: dir });
    expectHardened(dir);
    const events = aclEvents(app);
    expect(events).toHaveLength(2);
    expect(events[1]!.action).toBe('security.acl.hardened');
    // L'accès à l'espace fonctionne normalement après le durcissement.
    expect(app.currentSession?.info.name).toBe('Espace');
    await app.call('workspace.close');
  });

  it('espace copié : la copie est re-durcie à l’ouverture (marqueur lié à l’ancien chemin)', async () => {
    const src = join(env.workspacesDir, 'original');
    const app = env.makeApp();
    await app.call('workspace.create', { directory: src, name: 'Original' });
    await app.call('workspace.close');
    const destRoot = mkdtempSync(join(tmpdir(), 'pos-acl-copy-'));
    dirs.push(destRoot);
    const copy = join(destRoot, 'copie');
    cpSync(src, copy, { recursive: true });
    // La copie porte le marqueur de l'original — lié à un autre chemin : redurcissement à l'ouverture.
    await app.call('workspace.open', { directory: copy });
    expectHardened(copy);
    const marker = JSON.parse(readFileSync(join(copy, ACL_MARKER_FILE), 'utf8')) as { directory: string };
    expect(marker.directory).toBe(copy);
    await app.call('workspace.close');
  });
});
