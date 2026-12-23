/**
 * Restauration (UC-03) face aux contenus en lecture seule : constats M1 et M2 de l'audit des retraits récursifs.
 *
 * Constaté sous Windows réel (recette du 2026-10-15, export XLSB) : dans le processus principal d'Electron 44.7.0 (et, déduit, le
 * point lancé par son binaire en mode Node), `rmSync` a levé EPERM sur un dossier de fichiers en lecture seule (cause déduite des sources, non exécutée : l'attribut lecture seule) ; déduit aussi : `node`
 * (STL de Microsoft) supprime ces fichiers, les essais lancés sous `node` ne le voient pas.
 * Déduit du code, non exécuté sous Windows : une restauration extrait les contenus du magasin en 0o400 (`archive.ts`,
 * extraction) ; le `catch` de `restoreArchive` retirait la préparation par `rmSync` : toute erreur survenue après
 * l'extraction (migrations inconnues, annulation, empreinte, intégrité, renommage) était remplacée par cet EPERM brut,
 * levé avant son explication, et la préparation (copie complète des données) restait à côté de la cible ;
 * `cleanStaleTemps` avalait le même refus sur les restes d'une restauration interrompue.
 *
 * Panne injectée à la frontière du système de fichiers (aucun NTFS sous Linux) :
 * - `libcxx` imite ce `rmSync` : EPERM tant que l'arborescence visée contient un fichier sans droit d'écriture ;
 * - `locked` : verrou durable (antivirus, indexation) sur les chemins qui lui correspondent, pour `fs.promises.rm` comme
 *   pour `unlinkSync` (EBUSY) ;
 * - `sorted` : `readdirSync` rend les noms triés (ordre d'énumération fixé, le marqueur `.operation-…` en premier).
 * Essais « réels » (aucune panne injectée, l'enveloppe délègue au vrai `node:fs`) : vrais fichiers 0o400, à rejouer sous
 * Windows avec le Node d'Electron (`ELECTRON_RUN_AS_NODE=1`), seul à montrer le défaut.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { hostname, tmpdir } from 'node:os';
import { createHash } from 'node:crypto';
import { dirname, join } from 'node:path';

const fault = vi.hoisted(() => ({ libcxx: false, locked: null as RegExp | null, sorted: false, refusals: 0, lockedCalls: 0 }));
vi.mock('node:fs', async (importOriginal) => {
  const real = await importOriginal<typeof import('node:fs')>();
  const readOnly = (path: string): boolean => {
    try {
      const st = real.lstatSync(path);
      return st.isFile() && (st.mode & 0o200) === 0;
    } catch {
      return false;
    }
  };
  const readOnlyInside = (path: string): boolean => {
    if (readOnly(path)) return true;
    try {
      return (real.readdirSync(path, { recursive: true }) as string[]).some((name) => readOnly(`${path}/${name}`));
    } catch {
      return false;
    }
  };
  const rmSync: typeof real.rmSync = (path, options) => {
    if (fault.libcxx && readOnlyInside(String(path))) {
      fault.refusals++;
      throw Object.assign(new Error(`EPERM, Permission denied: ${String(path)}`), { code: 'EPERM', syscall: 'rm', path: String(path) });
    }
    return real.rmSync(path, options);
  };
  const unlinkSync: typeof real.unlinkSync = (path) => {
    if (fault.locked?.test(String(path))) {
      fault.lockedCalls++;
      throw Object.assign(new Error(`EBUSY: resource busy or locked, unlink '${String(path)}'`), { code: 'EBUSY', syscall: 'unlink', path: String(path) });
    }
    return real.unlinkSync(path);
  };
  const readdirSync = ((path: Parameters<typeof real.readdirSync>[0], options?: unknown) => {
    const names = real.readdirSync(path, options as never) as unknown[];
    return fault.sorted && names.every((n) => typeof n === 'string') ? [...(names as string[])].sort() : names;
  }) as typeof real.readdirSync;
  return { ...real, default: { ...real, rmSync, unlinkSync, readdirSync }, rmSync, unlinkSync, readdirSync };
});
vi.mock('node:fs/promises', async (importOriginal) => {
  const real = await importOriginal<typeof import('node:fs/promises')>();
  const rm: typeof real.rm = async (path, options) => {
    if (fault.locked?.test(String(path))) {
      fault.lockedCalls++;
      throw Object.assign(new Error(`EBUSY: resource busy or locked, rm '${String(path)}'`), { code: 'EBUSY', syscall: 'rm', path: String(path) });
    }
    return real.rm(path, options);
  };
  return { ...real, default: { ...real, rm }, rm };
});

import { BackendApp } from '../../src/backend/app/backend-app';
import { restoreArchive } from '../../src/backend/modules/backup/archive';
import { keptDbKey } from '../helpers/backend';
import { cleanStaleTemps, finishTemp, MARKER_FILE, writeMarker } from '../../src/backend/modules/backup/operation';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import type { BackendModule } from '../../src/backend/modules/types';
import { removeTreeSync, WORK_DIRECTORY_REMOVAL_ATTEMPTS } from '../../src/backend/util/files';
import { ZipReader, ZipWriter } from '../../src/backend/util/zip';
import { PosError } from '../../src/core/contracts/errors';

const KNOWN = BACKEND_MODULES.flatMap((m) => m.migrations.map((x) => x.id));
const PREPARATION = /\.espace\.restauration-/;
const LEFTOVER = /Le dossier de préparation de la restauration n’a pas pu être supprimé : il contient une copie des données de la sauvegarde, supprimez-le \(.*\.espace\.restauration-/;

const roots: string[] = [];
/** D-315 : base sauvegardée chiffrée ; sa clé est celle gardée sur le poste d'essai qui l'a sauvegardée. */
const restoreKept = (path: string, directory: string, known: string[], modules?: Parameters<typeof restoreArchive>[3], ctl?: Parameters<typeof restoreArchive>[4]) =>
  restoreArchive(path, directory, known, modules, ctl, undefined, undefined, undefined, keptDbKey(roots));
const apps: BackendApp[] = [];
beforeEach(() => Object.assign(fault, { libcxx: false, locked: null, sorted: false, refusals: 0, lockedCalls: 0 }));
afterEach(() => {
  Object.assign(fault, { libcxx: false, locked: null, sorted: false });
  for (const a of apps.splice(0)) a.dispose();
  for (const r of roots.splice(0)) removeTreeSync(r);
});

function root(): string {
  const r = mkdtempSync(join(tmpdir(), 'pos-restauration-ro-'));
  roots.push(r);
  return r;
}

function makeApp(r: string, installation: string, modules: BackendModule[] = BACKEND_MODULES): BackendApp {
  const app = new BackendApp({ rememberWithoutProtection: true,
    settingsDir: join(r, `reglages-${installation}`),
    appName: 'Project OS',
    appVersion: '0.0.0-test',
    platform: process.platform,
    desktop: false,
    defaultWorkspacesDir: join(r, 'espaces'),
    defaultUserName: 'Testeur',
    modules,
  });
  apps.push(app);
  return app;
}

/**
 * Archive héritée en clair (`.zip`) d'un espace dont le magasin contient un contenu : extrait en 0o400 à la restauration.
 * `modules` : version du logiciel qui sauvegarde (un module de plus = version « plus récente »).
 */
async function archiveWithContent(r: string, modules: BackendModule[] = BACKEND_MODULES): Promise<{ archive: string; sha256: string }> {
  const dir = join(r, 'espaces', 'source');
  const app = makeApp(r, 'poste1', modules);
  // Mot de passe de l'espace (D-315) : une archive en clair se restaure sur un autre poste avec lui.
  await app.call('workspace.create', { directory: dir, name: 'Espace', password: 'essai-chiffrement', rememberOnStation: true });
  const p = await app.call('projects.create', { name: 'Projet', methodKey: 'builtin.simple' });
  const item = await app.call('items.create', { projectId: p.id, typeKey: 'action', title: 'Avant restauration' });
  const source = join(r, 'piece-jointe.txt');
  writeFileSync(source, 'pièce jointe de la personne');
  await app.call('cardfile.add', { itemId: item.id, sourcePath: source });
  const archive = join(r, 'sauvegarde.zip');
  await app.call('backup.create', { destination: archive });
  app.dispose();
  return { archive, sha256: createHash('sha256').update(readFileSync(source)).digest('hex') };
}

/**
 * Copie de l'archive dont le contenu du magasin est remplacé à taille égale (CRC du ZIP recalculé) : extrait en entier,
 * en 0o400, puis refusé à la comparaison des empreintes du manifeste (archive invalide, UC-03).
 */
function tampered(archive: string, sha256: string): string {
  const out = join(dirname(archive), 'falsifiee.zip');
  const reader = ZipReader.open(archive);
  const writer = new ZipWriter(out);
  for (const e of reader.entries) {
    const data = reader.read(e);
    writer.add(e.name, e.name === `files/.contents/${sha256}` ? Buffer.alloc(data.length, 0x78) : data);
  }
  writer.finish();
  reader.close();
  expect(readFileSync(out).length).toBeGreaterThan(0);
  return out;
}

/**
 * PID qu'aucun processus ne porte : au-delà de `pid_max` sous Linux (2²² au plus), et non multiple de 4 sous Windows ;
 * `process.kill(pid, 0)` y rend ESRCH (marqueur d'un processus disparu).
 */
const DEAD_PID = 2147483646;

const preparations = (parent: string) => (existsSync(parent) ? readdirSync(parent).filter((n) => PREPARATION.test(n)) : []);
const failure = (p: Promise<unknown>) => p.then(() => null, (e: unknown) => e);
/** Panne levée dans la restauration, juste après l'extraction complète (contenus du magasin en 0o400 sur le disque). */
function abortAfterExtraction(): { signal: AbortSignal; onProgress: (p: { phase: string; doneBytes: number; totalBytes: number }) => void } {
  const controller = new AbortController();
  return {
    signal: controller.signal,
    onProgress: (p) => {
      if (p.phase === 'Extraction et contrôle' && p.doneBytes === p.totalBytes) controller.abort();
    },
  };
}

describe('M1 — restoreArchive : erreur d’origine jamais masquée par le retrait de la préparation (rmSync de libc++ imité)', () => {
  it('migrations inconnues (WORKSPACE_TOO_NEW) après l’extraction : refus expliqué, rien ne subsiste, aucun rmSync sur la préparation', async () => {
    const r = root();
    const { archive } = await archiveWithContent(r);
    fault.libcxx = true;
    const target = join(r, 'cibles', 'nouveau', 'espace');
    const err = await failure(restoreKept(archive, target, []));
    expect(PosError.is(err)).toBe(true);
    expect(err).toMatchObject({ code: 'WORKSPACE_TOO_NEW', message: expect.stringMatching(/version plus récente du logiciel/) });
    expect((err as PosError).message).not.toMatch(/supprimez-le/);
    expect(existsSync(join(r, 'cibles')), 'dossiers créés par la restauration retirés').toBe(false);
    expect(fault.refusals, 'aucun rmSync sur une arborescence en lecture seule').toBe(0);
  });

  it('par l’API du produit (sauvegarde d’une version plus récente) : WORKSPACE_TOO_NEW expliqué, aucune préparation laissée', async () => {
    const r = root();
    const future: BackendModule = { id: 'futur', migrations: [{ id: 'futur.0001_table', description: 'x', up: (db) => db.exec('CREATE TABLE futur_x (id TEXT)') }] };
    const { archive } = await archiveWithContent(r, [...BACKEND_MODULES, future]);
    fault.libcxx = true;
    const current = makeApp(r, 'poste2');
    const target = join(r, 'restaurations', 'espace');
    mkdirSync(dirname(target), { recursive: true });
    await expect(current.call('backup.restore', { path: archive, directory: target, workspacePassword: 'essai-chiffrement' })).rejects.toMatchObject({ code: 'WORKSPACE_TOO_NEW', details: { unknownMigrations: ['futur.0001_table'] } });
    expect(readdirSync(dirname(target))).toEqual([]);
    expect(fault.refusals).toBe(0);
  });

  it('archive invalide (empreinte non conforme d’un contenu extrait en 0o400) : refus expliqué WORKSPACE_INVALID, rien ne subsiste', async () => {
    const r = root();
    const { archive, sha256 } = await archiveWithContent(r);
    const bad = tampered(archive, sha256);
    fault.libcxx = true;
    const target = join(r, 'cibles', 'nouveau', 'espace');
    await expect(restoreKept(bad, target, KNOWN)).rejects.toMatchObject({ code: 'WORKSPACE_INVALID', message: expect.stringMatching(/^La sauvegarde a été modifiée ou est endommagée : .*(Empreinte|Taille) incorrecte/) });
    expect(existsSync(join(r, 'cibles'))).toBe(false);
    expect(fault.refusals).toBe(0);
  });

  it('annulation par la personne après l’extraction : CANCELLED rendu tel quel, rien ne subsiste', async () => {
    const r = root();
    const { archive } = await archiveWithContent(r);
    fault.libcxx = true;
    const parent = join(r, 'cibles');
    mkdirSync(parent);
    const err = await failure(restoreKept(archive, join(parent, 'espace'), KNOWN, undefined, abortAfterExtraction()));
    expect(err).toMatchObject({ code: 'CANCELLED', message: 'Opération annulée à votre demande. Aucun fichier partiel n’a été conservé.', details: { cancelled: true } });
    expect(readdirSync(parent)).toEqual([]);
    expect(fault.refusals).toBe(0);
  });

  it('retrait impossible (verrou durable) : erreur d’origine conservée suivie de l’avertissement qui nomme la préparation ; dossiers parents gardés', async () => {
    const r = root();
    const { archive } = await archiveWithContent(r);
    fault.libcxx = true;
    fault.locked = PREPARATION;
    const target = join(r, 'cibles', 'nouveau', 'espace');
    const err = (await failure(restoreKept(archive, target, []))) as PosError;
    expect(PosError.is(err)).toBe(true);
    expect(err.code).toBe('WORKSPACE_TOO_NEW');
    expect(err.message.startsWith('Cette sauvegarde provient d’une version plus récente du logiciel (migrations inconnues). Mettez le logiciel à jour pour la restaurer. ')).toBe(true);
    expect(err.message).toMatch(LEFTOVER);
    const left = preparations(dirname(target));
    expect(left).toHaveLength(1);
    const staging = join(dirname(target), left[0]!);
    expect(err.message).toContain(staging);
    expect(err.details).toMatchObject({ unknownMigrations: expect.any(Array), leftoverDirectory: staging });
    // Reprises bornées du contrat, sans rmSync ; le dossier parent créé n'est pas retiré (il contient la préparation).
    expect(fault.lockedCalls).toBe(WORK_DIRECTORY_REMOVAL_ATTEMPTS);
    expect(fault.refusals).toBe(0);
    expect(existsSync(target)).toBe(false);
    // Verrou levé : la restauration suivante vers la même cible réussit.
    fault.locked = null;
    await expect(restoreKept(archive, target, KNOWN)).resolves.toMatchObject({ directory: target });
  });

  it('annulation et retrait impossible : CANCELLED gardé, mais le message ne prétend plus que rien n’a été conservé', async () => {
    const r = root();
    const { archive } = await archiveWithContent(r);
    fault.libcxx = true;
    fault.locked = PREPARATION;
    const parent = join(r, 'cibles');
    mkdirSync(parent);
    const err = (await failure(restoreKept(archive, join(parent, 'espace'), KNOWN, undefined, abortAfterExtraction()))) as PosError;
    expect(err).toMatchObject({ code: 'CANCELLED', details: { cancelled: true, leftoverDirectory: expect.stringMatching(PREPARATION) } });
    expect(err.message.startsWith('Opération annulée à votre demande. ')).toBe(true);
    expect(err.message).not.toMatch(/Aucun fichier partiel/);
    expect(err.message).toMatch(LEFTOVER);
    expect(preparations(parent)).toHaveLength(1);
  });

  it('restauration réussie : contenus du magasin en lecture seule à la cible, aucune préparation laissée', async () => {
    const r = root();
    const { archive, sha256 } = await archiveWithContent(r);
    fault.libcxx = true;
    const target = join(r, 'cibles', 'espace');
    await expect(restoreKept(archive, target, KNOWN)).resolves.toMatchObject({ directory: target });
    expect(statSync(join(target, 'files', '.contents', sha256)).mode & 0o200).toBe(0);
    expect(preparations(dirname(target))).toEqual([]);
  });
});

describe('M2 — cleanStaleTemps : restes d’une restauration interrompue (contenus en 0o400)', () => {
  /** Reste d'une restauration interrompue brutalement : marqueur d'un processus disparu (ou aucun), contenu en 0o400. */
  function staleRestoration(parent: string, opts: { marker: boolean }): string {
    const dir = mkdtempSync(join(parent, '.espace.restauration-'));
    if (opts.marker) writeFileSync(join(dir, MARKER_FILE), JSON.stringify({ pid: DEAD_PID, host: hostname(), startedAt: new Date().toISOString(), kind: 'restauration' }));
    mkdirSync(join(dir, 'files', '.contents'), { recursive: true, mode: 0o700 });
    writeFileSync(join(dir, 'files', '.contents', 'a'.repeat(64)), 'contenu de la personne', { mode: 0o400 });
    writeFileSync(join(dir, 'workspace.sqlite'), 'base');
    return dir;
  }

  it('rmSync de libc++ imité : les restes sont retirés et comptés, sans rmSync', () => {
    const parent = root();
    fault.libcxx = true;
    const withMarker = staleRestoration(parent, { marker: true });
    const legacy = staleRestoration(parent, { marker: false });
    expect(cleanStaleTemps(parent, '.espace.restauration-', { legacyWithoutMarker: true }).sort()).toEqual([withMarker, legacy].sort());
    expect(readdirSync(parent)).toEqual([]);
    expect(fault.refusals).toBe(0);
  });

  it('verrou durable sur un contenu : reste laissé, non compté, marqueur gardé ; retiré à l’opération suivante, verrou levé', () => {
    const parent = root();
    fault.libcxx = true;
    fault.sorted = true; // marqueur énuméré avant le reste : il doit pourtant être retiré en dernier
    const dir = staleRestoration(parent, { marker: true });
    fault.locked = /\.contents[\\/]a{64}$/;
    expect(cleanStaleTemps(parent, '.espace.restauration-')).toEqual([]);
    expect(existsSync(join(dir, MARKER_FILE)), 'marqueur gardé : le reste est toujours reconnu').toBe(true);
    fault.locked = null;
    expect(cleanStaleTemps(parent, '.espace.restauration-')).toEqual([dir]);
    expect(existsSync(dir)).toBe(false);
  });

  it('fin d’une opération, contenu retenu : la marque reste, le dossier part même après un redémarrage', () => {
    const parent = root();
    fault.sorted = true;
    const dir = join(parent, '.espace.restauration-fini');
    mkdirSync(dir);
    writeMarker(dir, 'sauvegarde');
    writeFileSync(join(dir, 'retenu'), 'contenu de la personne');
    fault.locked = /retenu$/;
    finishTemp(dir);
    const marker = JSON.parse(readFileSync(join(dir, MARKER_FILE), 'utf8')) as Record<string, unknown>;
    // Redémarrage : le même reste, dont ce programme ne sait rien, marqué par un programme disparu.
    const after = join(parent, '.espace.restauration-redemarre');
    renameSync(dir, after);
    writeFileSync(join(after, MARKER_FILE), JSON.stringify({ ...marker, pid: DEAD_PID }));
    fault.locked = null;
    expect(cleanStaleTemps(parent, '.espace.restauration-')).toEqual([after]);
    expect(readdirSync(parent)).toEqual([]);
  });

  it('un lien au nom d’un reste est retiré lui-même, jamais suivi', () => {
    const parent = root();
    const outside = join(root(), 'dehors');
    mkdirSync(outside);
    writeFileSync(join(outside, MARKER_FILE), JSON.stringify({ pid: DEAD_PID, host: hostname(), startedAt: new Date().toISOString(), kind: 'restauration' }));
    writeFileSync(join(outside, 'temoin.txt'), 'témoin', { mode: 0o400 });
    // Lien posé dans le dossier parent ; sous Windows, jonction (aucun privilège requis).
    const link = join(parent, '.espace.restauration-lien');
    symlinkSync(outside, link, process.platform === 'win32' ? 'junction' : 'dir');
    expect(cleanStaleTemps(parent, '.espace.restauration-')).toEqual([link]);
    expect(existsSync(link)).toBe(false);
    expect(readdirSync(outside).sort()).toEqual([MARKER_FILE, 'temoin.txt'].sort());
  });
});

describe('essais réels (aucune panne injectée) : vrais fichiers en lecture seule, à rejouer sous Windows avec le Node d’Electron', () => {
  it('restauration refusée après l’extraction (migrations inconnues) : refus expliqué, aucune préparation ni dossier créé laissés', async () => {
    const r = root();
    const { archive } = await archiveWithContent(r);
    const target = join(r, 'cibles', 'nouveau', 'espace');
    await expect(restoreKept(archive, target, [])).rejects.toMatchObject({ code: 'WORKSPACE_TOO_NEW' });
    expect(existsSync(join(r, 'cibles'))).toBe(false);
  });

  it('archive invalide (empreinte non conforme d’un contenu extrait en 0o400) : WORKSPACE_INVALID, rien ne subsiste', async () => {
    const r = root();
    const { archive, sha256 } = await archiveWithContent(r);
    const target = join(r, 'cibles', 'nouveau', 'espace');
    await expect(restoreKept(tampered(archive, sha256), target, KNOWN)).rejects.toMatchObject({ code: 'WORKSPACE_INVALID', message: expect.stringMatching(/modifiée ou est endommagée/) });
    expect(existsSync(join(r, 'cibles'))).toBe(false);
  });

  it('annulation après l’extraction : CANCELLED, rien ne subsiste', async () => {
    const r = root();
    const { archive } = await archiveWithContent(r);
    const parent = join(r, 'cibles');
    mkdirSync(parent);
    await expect(restoreKept(archive, join(parent, 'espace'), KNOWN, undefined, abortAfterExtraction())).rejects.toMatchObject({ code: 'CANCELLED' });
    expect(readdirSync(parent)).toEqual([]);
  });

  it('restes d’une restauration interrompue (contenus en 0o400) : retirés et comptés', () => {
    const parent = root();
    const dir = mkdtempSync(join(parent, '.espace.restauration-'));
    mkdirSync(join(dir, 'files', '.contents'), { recursive: true, mode: 0o700 });
    writeFileSync(join(dir, 'files', '.contents', 'b'.repeat(64)), 'contenu', { mode: 0o400 });
    expect(cleanStaleTemps(parent, '.espace.restauration-', { legacyWithoutMarker: true })).toEqual([dir]);
    expect(readdirSync(parent)).toEqual([]);
  });
});
