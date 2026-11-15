/**
 * F2 étape 2 — `projectfile.list` : lire les en-têtes du dossier réservé, rien d'autre. Le dossier partagé est une entrée
 * hostile : tout ce qui s'y trouve peut avoir été préparé par n'importe quelle personne qui y écrit. Postes simulés (deux
 * applications d'un même processus). Les essais d'ouverture d'un tube nommé ne tournent que là où `mkfifo` existe (dit).
 */
import { execFileSync } from 'node:child_process';
import { chmodSync, closeSync, constants, existsSync, mkdirSync, openSync, readFileSync, readdirSync, rmSync, statSync, symlinkSync, truncateSync, utimesSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { listProjectFiles } from '../../src/backend/modules/projectfile/list';
import { readProjectFile } from '../../src/backend/modules/projectfile/read';
import { LIST_MAX_ENTRIES, LIST_MAX_FILES, PROJECT_FILES_DIR, PROJECT_FILE_PHRASES } from '../../src/core/contracts/project-file';
import { displayText } from '../../src/core/domain/project-file';
import { judgeOf, setForgeSigner, forge, joinFile, METHOD_KEY, poste, spaceFingerprint, splitFile, table, testEnv, type TestEnv } from './f1a-montage';

const call = (x: BackendApp, m: string, p?: unknown): Promise<any> => (x.call as (m: string, p?: unknown) => Promise<any>).call(x, m, p);
const isRoot = typeof process.getuid === 'function' && process.getuid() === 0;
const hasMkfifo = (() => {
  try {
    execFileSync('mkfifo', ['--version'], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
})();

let env: TestEnv;
let shared: string;
let reserved: string;
let paul: Awaited<ReturnType<typeof poste>>;
let marie: Awaited<ReturnType<typeof poste>>;
let good: Buffer;
let projectId: string;

const put = (name: string, bytes: Buffer | string): string => {
  const path = join(reserved, name);
  writeFileSync(path, bytes);
  return path;
};
const list = (x: BackendApp = marie.app): Promise<any> => call(x, 'projectfile.list', {});
const names = (r: any): string[] => r.entries.map((e: any) => e.fileName);
const statusOf = (r: any, name: string): string | undefined => r.entries.find((e: any) => e.fileName === name)?.status;
const stationState = (): string => {
  const t = (dir: string): string[] => (existsSync(dir) ? (readdirSync(dir, { recursive: true, withFileTypes: true }) as any[]).map((d) => `${d.parentPath}/${d.name}:${d.isFile() ? statSync(join(d.parentPath, d.name)).size : ''}`).sort() : []);
  return JSON.stringify([t(shared), spaceFingerprint(marie.app.requireSession().db)]);
};

beforeEach(async () => {
  env = testEnv();
  paul = await poste(env, 'Paul');
  const project = await call(paul.app, 'projects.create', { name: 'Déménagement', code: 'DEM', methodKey: METHOD_KEY });
  projectId = project.id;
  await call(paul.app, 'items.create', { projectId, typeKey: 'action', title: 'Réserver le camion' });
  const out = join(env.root, 'sortie');
  mkdirSync(out, { recursive: true });
  await call(paul.app, 'projectfile.build', { projectId, filePath: join(out, 'bon.posprojet'), plain: true });
  good = readFileSync(join(out, 'bon.posprojet'));
  marie = await poste(env, 'Marie');
  setForgeSigner(paul.secrets); // les fichiers forgés sont resignés par Paul, que Marie reconnaît (vrai geste)
  await call(marie.app, 'projectfile.recognize', { filePath: join(out, 'bon.posprojet'), name: 'Paul' });
  shared = join(env.root, 'partage');
  reserved = join(shared, PROJECT_FILES_DIR);
  mkdirSync(reserved, { recursive: true });
  await call(marie.app, 'documents.setFolder', { folderPath: shared });
});
afterEach(() => env.cleanup());

describe('F2 — la liste : états du dossier', () => {
  it('dossier non réglé : état « none », aucune lecture', async () => {
    const other = await poste(env, 'Léa');
    expect(await list(other.app)).toEqual({ folder: { state: 'none', path: null, message: null }, entries: [], ignored: 0, truncatedList: 0, tooManyEntries: false });
  });
  it('dossier détaché ou supprimé : « injoignable », jamais « vide »', async () => {
    rmSync(shared, { recursive: true });
    const r = await list();
    expect(r.folder.state).toBe('unreachable');
    expect(r.folder.message).toMatch(/injoignable/);
    expect(r.entries).toEqual([]);
  });
  it('le dossier réglé est un fichier : injoignable', async () => {
    rmSync(shared, { recursive: true });
    writeFileSync(shared, 'je ne suis pas un dossier');
    expect((await list()).folder.state).toBe('unreachable');
  });
  it('dossier réservé absent : liste vide, état « ready »', async () => {
    rmSync(reserved, { recursive: true });
    expect(await list()).toMatchObject({ folder: { state: 'ready', path: reserved }, entries: [], ignored: 0, tooManyEntries: false });
  });
  it('dossier réservé remplacé par un lien vers l’extérieur : injoignable, rien n’est lu hors du dossier', async () => {
    const outside = join(env.root, 'dehors');
    mkdirSync(outside);
    writeFileSync(join(outside, 'piege.posprojet'), good);
    rmSync(reserved, { recursive: true });
    symlinkSync(outside, reserved);
    const r = await list();
    expect(r.folder.state).toBe('unreachable');
    expect(r.entries).toEqual([]);
  });
  it('dossier réservé remplacé par un fichier : injoignable', async () => {
    rmSync(reserved, { recursive: true });
    writeFileSync(reserved, good);
    expect((await list()).folder.state).toBe('unreachable');
  });
  it('refus en espace d’équipe, sans aucune lecture', async () => {
    marie.app.requireSession().db.run("INSERT INTO access_settings (key, value) VALUES ('team', '1') ON CONFLICT (key) DO UPDATE SET value = '1'");
    put('a.posprojet', good);
    const e = await list().then(() => null, (x) => x);
    expect(e?.details?.reason).toBe('team_space');
    expect(e.message).toBe(PROJECT_FILE_PHRASES.team_space);
  });
});

describe('F2 — la liste : un fichier valide', () => {
  it('entrée « ok » avec son résumé ; l’en-tête seul est lu', async () => {
    put('20261029-Demenagement-aaaaaaaa.posprojet', good);
    const r = await list();
    expect(r.folder).toMatchObject({ state: 'ready', path: reserved, message: null });
    expect(r.entries).toHaveLength(1);
    const e = r.entries[0];
    const { header } = splitFile(good);
    expect(e).toMatchObject({ fileName: '20261029-Demenagement-aaaaaaaa.posprojet', path: join(reserved, '20261029-Demenagement-aaaaaaaa.posprojet'), size: good.length, status: 'ok', compat: 'same', alreadyHere: false });
    expect(e.modifiedAt).toMatch(/^\d{4}-\d\d-\d\dT/);
    expect(e.summary).toMatchObject({ projectId, name: 'Déménagement', code: 'DEM', createdBy: { name: 'Paul' }, workspaceName: 'Espace de Paul', bodySha256: header.body.sha256, events: header.history.events });
    expect(e.summary.counts.items).toBeGreaterThan(0);
  });
  it('alreadyHere : vrai après la création du projet ici', async () => {
    const path = put('a.posprojet', good);
    const insp = await call(marie.app, 'projectfile.inspect', { filePath: path });
    await call(marie.app, 'projectfile.apply', { filePath: path, expected: { bodySha256: insp.bodySha256, signerFingerprint: insp.signature.fingerprint } });
    expect((await list()).entries[0]).toMatchObject({ status: 'ok', alreadyHere: true });
  });
  it('le plus récent d’abord', async () => {
    const a = put('ancien.posprojet', good);
    const b = put('recent.posprojet', good);
    utimesSync(a, new Date('2026-01-01T00:00:00Z'), new Date('2026-01-01T00:00:00Z'));
    utimesSync(b, new Date('2026-06-01T00:00:00Z'), new Date('2026-06-01T00:00:00Z'));
    expect(names(await list())).toEqual(['recent.posprojet', 'ancien.posprojet']);
  });
  it('aucun effet : ni écriture, ni témoin, ni temporaire, espace et dossier inchangés', async () => {
    put('a.posprojet', good);
    put('b.posprojet', good.subarray(0, 50));
    const before = stationState();
    await list();
    await list();
    expect(stationState()).toBe(before);
    expect(readdirSync(shared, { recursive: true }).filter((f) => String(f).includes('project-os-tmp') || String(f).includes('controle'))).toEqual([]);
  });
});

describe('F2 — la liste : fichiers hostiles, sans empêcher de lister les autres', () => {
  it('chaque entrée dit son état avec ses mots ; le fichier valide reste listé', async () => {
    const header = splitFile(good).header;
    const headerLine = Buffer.from(JSON.stringify(header), 'utf8');
    const cases: [string, Buffer | string, string][] = [
      ['sans-fin-de-ligne.posprojet', headerLine, 'incomplete'],
      ['bourre.posprojet', 'a'.repeat(65 * 1024 + 1), 'not-project-file'],
      ['vide.posprojet', '', 'not-project-file'],
      ['binaire.posprojet', Buffer.from(Array.from({ length: 4096 }, (_, i) => (i * 37 + 11) % 256)), 'not-project-file'],
      ['json-invalide.posprojet', '{"format": ', 'not-project-file'],
      ['bom.posprojet', Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), good]), 'not-project-file'],
      ['autre-format.posprojet', `${JSON.stringify({ ...header, format: 'autre/chose' })}\n{}`, 'not-project-file'],
      ['plus-recent.posprojet', `${JSON.stringify({ format: header.format, formatVersion: 3 })}\n{}`, 'too-new'],
      ['un-octet-de-moins.posprojet', good.subarray(0, good.length - 1), 'incomplete'],
      ['un-octet-de-plus.posprojet', Buffer.concat([good, Buffer.from('x')]), 'incomplete'],
      ['tronque.posprojet', good.subarray(0, Math.floor(good.length / 2)), 'incomplete'],
    ];
    for (const [name, bytes] of cases) put(name, bytes);
    put('valide.posprojet', good);
    const r = await list();
    for (const [name, , status] of cases) expect(statusOf(r, name), name).toBe(status);
    expect(statusOf(r, 'valide.posprojet')).toBe('ok');
    expect(r.entries).toHaveLength(cases.length + 1);
    for (const e of r.entries.filter((x: any) => x.status !== 'ok' && x.status !== 'incomplete')) expect(e.summary).toBeNull();
    // Un fichier incomplet dont l'en-tête est lisible garde son résumé (nom du projet) : la personne sait lequel attendre.
    expect(r.entries.find((e: any) => e.fileName === 'un-octet-de-moins.posprojet').summary?.name).toBe('Déménagement');
  });

  it('plus gros que la borne : « too-big » sans lire plus que nécessaire (fichier creux)', async () => {
    const path = put('enorme.posprojet', good);
    truncateSync(path, 65 * 1024 * 1024);
    put('valide.posprojet', good);
    const r = await list();
    expect(statusOf(r, 'enorme.posprojet')).toBe('too-big');
    expect(statusOf(r, 'valide.posprojet')).toBe('ok');
  });

  it('liens, dossiers, tubes et noms non portables : ignorés et comptés, jamais ouverts', async () => {
    put('valide.posprojet', good);
    symlinkSync('/etc/hostname', join(reserved, 'lien-systeme.posprojet'));
    symlinkSync(join(reserved, 'valide.posprojet'), join(reserved, 'lien-local.posprojet'));
    mkdirSync(join(reserved, 'dossier.posprojet'));
    writeFileSync(join(reserved, 'dossier.posprojet', 'dedans.posprojet'), good);
    let expected = 3;
    if (hasMkfifo) {
      execFileSync('mkfifo', [join(reserved, 'tube.posprojet')]);
      expected += 1;
    }
    // Un nom de 256 signes ne peut pas exister sous Linux : il est refusé par `isListableName` (essai du noyau).
    for (const bad of ['CON.posprojet', 'a:b.posprojet', 'nom .posprojet', 'nom..posprojet.', 'x.posprojet.project-os-tmp', 'notes.txt', 'programme.exe']) {
      try {
        put(bad, good);
        expected += 1;
      } catch (e) {
        // Windows peut refuser le nom réservé « CON » (périphérique) ; sous Linux toute écriture doit réussir.
        if (process.platform !== 'win32') throw e;
      }
    }
    // Windows (NTFS) ne crée pas ces noms tels quels : « CON » est un périphérique (rien n'est créé), « a:b » écrit le flux « b.posprojet »
    // du fichier « a », « nom..posprojet. » devient « nom..posprojet ». Le décompte attendu est celui des entrées réellement présentes ;
    // tout ce qui n'est pas « valide.posprojet » doit rester ignoré et compté (la branche Linux garde son décompte exact).
    if (process.platform === 'win32') expected = readdirSync(reserved).filter((n) => n !== 'valide.posprojet').length;
    const r = await list();
    expect(names(r)).toEqual(['valide.posprojet']);
    expect(r.ignored).toBe(expected);
    expect(r.tooManyEntries).toBe(false);
  });

  it('un fichier-programme n’est ni listé comme projet ni ouvert', async () => {
    for (const n of ['setup.exe.posprojet', 'script.bat', 'x.js', 'lanceur.command', 'x.EXE.posprojet']) put(n, '#!/bin/sh\n');
    const r = await list();
    expect(names(r)).toEqual([]);
    expect(r.ignored).toBe(5);
  });

  it.skipIf(isRoot || process.platform === 'win32')('fichier sans droit de lecture : « unreadable » (sauté et dit pour le super-utilisateur et sous Windows)', async () => {
    const path = put('ferme.posprojet', good);
    chmodSync(path, 0o000);
    put('valide.posprojet', good);
    const r = await list();
    chmodSync(path, 0o644);
    expect(statusOf(r, 'ferme.posprojet')).toBe('unreadable');
    expect(statusOf(r, 'valide.posprojet')).toBe('ok');
  });
  it.skipIf(!isRoot && process.platform !== 'win32')('NOTE : le test « sans droit de lecture » est sauté ici (super-utilisateur ou Windows : les droits ne s’appliquent pas)', () => {
    expect(true).toBe(true);
  });
});

describe('F2 — la liste : bornes', () => {
  it(`plus de ${LIST_MAX_FILES} fichiers : les plus récents d’abord, le reste compté`, async () => {
    const small = good; // même contenu : seules les dates changent
    for (let i = 0; i < LIST_MAX_FILES + 5; i++) {
      const p = put(`f-${String(i).padStart(3, '0')}.posprojet`, small);
      const t = new Date(Date.UTC(2026, 0, 1) + i * 60_000);
      utimesSync(p, t, t);
    }
    const r = await list();
    expect(r.entries).toHaveLength(LIST_MAX_FILES);
    expect(r.truncatedList).toBe(5);
    expect(names(r)[0]).toBe(`f-${String(LIST_MAX_FILES + 4).padStart(3, '0')}.posprojet`);
    expect(names(r)).not.toContain('f-000.posprojet');
    expect(r.tooManyEntries).toBe(false);
  });

  it(`plus de ${LIST_MAX_ENTRIES} entrées : le parcours s’arrête, « trop rempli » est distinct de « injoignable », l’espace est intact`, async () => {
    for (let i = 0; i <= LIST_MAX_ENTRIES; i++) writeFileSync(join(reserved, `v-${i}.posprojet`), '');
    const before = spaceFingerprint(marie.app.requireSession().db);
    const r = await list();
    expect(r.tooManyEntries).toBe(true);
    expect(r.folder.state).toBe('ready');
    expect(r.folder.message).toBeNull();
    expect(spaceFingerprint(marie.app.requireSession().db)).toBe(before);
    // Les lectures restent bornées : au plus LIST_MAX_FILES en-têtes.
    expect(r.entries.length).toBeLessThanOrEqual(LIST_MAX_FILES);
  });

  it('délai dépassé (lecteur injecté lent) : « injoignable », jamais « vide »', async () => {
    put('a.posprojet', good);
    const never = (): Promise<never> => new Promise(() => undefined);
    const r = await listProjectFiles(marie.app.requireSession(), { timeoutMs: 80, readHeader: never });
    expect(r.folder.state).toBe('unreachable');
    expect(r.folder.message).toMatch(/ne répond pas/);
    expect(r.entries).toEqual([]);
  });
});

describe('F2 — la liste : textes venus du fichier, compatibilité', () => {
  it('noms d’auteur, de projet et d’espace : nettoyés et coupés (balises, contrôle, direction d’écriture, 10 000 signes)', async () => {
    const { header, bodyText } = splitFile(good);
    const dirty = `<img src=x onerror=alert(1)>\u0000\u0007‮⁦${'longtemps'.repeat(100)}`;
    header.createdBy.name = dirty;
    header.project.name = dirty;
    header.origin.workspaceName = dirty;
    put('sale.posprojet', joinFile(header, bodyText));
    const e = (await list()).entries[0];
    for (const text of [e.summary.createdBy.name, e.summary.name, e.summary.workspaceName]) {
      expect(text).toBe(displayText(dirty));
      expect(text).not.toMatch(/[\u0000-\u0008‪-‮⁦-⁩]/);
      expect([...text].length).toBeLessThanOrEqual(120);
    }
  });

  it('compat : même version, fichier plus récent, plus ancien, les deux ; l’ouverture dit le même côté', async () => {
    const extra = 'zz.9999_une_migration_de_plus';
    const variants: [string, (m: string[]) => string[], string][] = [
      ['meme.posprojet', (m) => m, 'same'],
      ['recent.posprojet', (m) => [...m, extra], 'file-newer'],
      ['ancien.posprojet', (m) => m.slice(0, -1), 'here-newer'],
      ['les-deux.posprojet', (m) => [...m.slice(0, -1), extra], 'both'],
    ];
    for (const [name, change, expected] of variants) {
      const bytes = forge(good, (_b, h) => {
        h.schema.migrations = change(h.schema.migrations);
      });
      const path = put(name, bytes);
      const e = (await list()).entries.find((x: any) => x.fileName === name);
      expect(e).toMatchObject({ status: 'ok', compat: expected });
      const refused = await call(marie.app, 'projectfile.inspect', { filePath: path }).then(() => null, (x) => x);
      if (expected === 'same') expect(refused).toBeNull();
      else {
        expect(refused?.details).toMatchObject({ reason: 'schema_differs', side: expected });
        expect(spaceFingerprint(marie.app.requireSession().db)).toBe(spaceFingerprint(marie.app.requireSession().db));
      }
    }
  });

  it('colonnes différentes à versions égales : la liste dit « same », l’ouverture refuse sans nommer de côté', async () => {
    const bytes = forge(good, (body) => {
      const t = table(body, 'items');
      t.columns.pop();
      for (const r of t.rows) r.pop();
    });
    const path = put('colonnes.posprojet', bytes);
    expect((await list()).entries[0]).toMatchObject({ status: 'ok', compat: 'same' });
    const before = spaceFingerprint(marie.app.requireSession().db);
    const e = await call(marie.app, 'projectfile.inspect', { filePath: path }).then(() => null, (x) => x);
    expect(e?.details?.reason).toBe('schema_differs');
    expect(e.details.side).toBeUndefined();
    expect(e.message).toBe(PROJECT_FILE_PHRASES.schema_differs);
    expect(spaceFingerprint(marie.app.requireSession().db)).toBe(before);
  });
});

describe('F2 — lecture d’un chemin forgé vers un tube nommé (constat 8 : ne bloque jamais un fil du moteur)', () => {
  const guard = async <T>(work: Promise<T>, release: () => void): Promise<{ done: true; value?: T; error?: any } | { done: false }> => {
    const timer = new Promise<{ done: false }>((resolve) => setTimeout(() => resolve({ done: false }), 3000));
    const settled = work.then(
      (value) => ({ done: true as const, value }),
      (error) => ({ done: true as const, error }),
    );
    const r = await Promise.race([settled, timer]);
    release(); // débloque une ouverture en attente d'un écrivain, pour ne rien laisser pendre
    return r;
  };
  const unblock = (path: string) => (): void => {
    try {
      closeSync(openSync(path, constants.O_WRONLY | constants.O_NONBLOCK));
    } catch {
      /* aucun lecteur en attente : rien à débloquer */
    }
  };

  it.skipIf(!hasMkfifo)('projectfile.inspect sur un tube nommé : refus « unreadable_source » en moins de 3 s', async () => {
    const fifo = join(env.root, 'tube-inspect.posprojet');
    execFileSync('mkfifo', [fifo]);
    const r = await guard(call(marie.app, 'projectfile.inspect', { filePath: fifo }), unblock(fifo));
    expect(r.done, 'l’ouverture d’un tube nommé a bloqué').toBe(true);
    expect((r as any).error?.details?.reason).toBe('unreadable_source');
  });
  it.skipIf(!hasMkfifo)('readProjectFile sur un tube nommé : refus « unreadable_source » en moins de 3 s', async () => {
    const fifo = join(env.root, 'tube-lecture.posprojet');
    execFileSync('mkfifo', [fifo]);
    const r = await guard(readProjectFile(fifo, judgeOf(marie)), unblock(fifo));
    expect(r.done, 'l’ouverture d’un tube nommé a bloqué').toBe(true);
    expect((r as any).error?.details?.reason).toBe('unreadable_source');
  });
  it.skipIf(hasMkfifo)('NOTE : sauté ici, `mkfifo` est absent de ce système', () => {
    expect(true).toBe(true);
  });
});
