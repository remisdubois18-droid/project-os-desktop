/**
 * SAP-03 (audit du 21/12/2026) — un dossier choisi par « Parcourir… » ne vaut que pour le geste annoncé à la fenêtre
 * (`purpose`) et avec son accès ; un dossier d'espace ne donne aucun accord ; sans geste annoncé, lecture seulement.
 */
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { globSync } from 'node:fs';
import { DIRECTORY_PURPOSES, GUARDED_PATH_PARAMS } from '../../src/core/contracts/path-access';
import { API_PARAM_SCHEMAS, type ApiResponse } from '../../src/core/contracts/api';
import { PathGrants, type PathGateContext } from '../../src/backend/app/path-grants';

const root = mkdtempSync(join(tmpdir(), 'pos-sap03-'));
afterAll(() => rmSync(root, { recursive: true, force: true }));
const dir = join(root, 'Choisi');
mkdirSync(join(dir, 'sous'), { recursive: true });
writeFileSync(join(dir, 'sous', 'note.docx'), 'x');
const NONE: PathGateContext = { workspaceDir: null, documentsDir: null };
const reasonOf = (r: ApiResponse | null): string | null => (r && !r.ok ? ((r.error.details as { reason?: string } | undefined)?.reason ?? r.error.code) : null);
const chosen = (purpose?: string): PathGrants => {
  const g = new PathGrants();
  g.noteChoice('shell.chooseDirectory', purpose ? { purpose } : {}, dir);
  return g;
};

describe('usages d’un dossier choisi (contrat)', () => {
  it('chaque usage désigne un paramètre gardé, avec un accès compatible', () => {
    for (const [name, p] of Object.entries(DIRECTORY_PURPOSES)) {
      for (const use of p.uses) {
        const [service, method, key] = use.split('.');
        const access = GUARDED_PATH_PARAMS[`${service}.${method}`]?.[key!];
        expect(access, `${name} → ${use}`).toBeDefined();
        if (p.access === 'readDir') expect(['read', 'readDir'], use).toContain(access);
      }
      if (p.access === null) expect(p.uses, name).toEqual([]);
    }
  });

  it('le contrat de `shell.chooseDirectory` accepte les usages connus et refuse les autres', () => {
    const schema = API_PARAM_SCHEMAS['shell.chooseDirectory']!;
    for (const purpose of Object.keys(DIRECTORY_PURPOSES)) expect(schema.safeParse({ title: 'T', purpose }).success, purpose).toBe(true);
    expect(schema.safeParse({ purpose: 'tout' }).success).toBe(false);
    expect(schema.safeParse(undefined).success).toBe(true);
  });

  it('chaque bouton « Parcourir… » de dossier de l’écran annonce son geste', () => {
    const calls: string[] = [];
    for (const f of globSync('src/renderer/**/*.tsx')) {
      const text = readFileSync(f, 'utf8');
      for (const m of text.matchAll(/call\('shell\.chooseDirectory',\s*\{([^}]*)\}/g)) if (!/purpose:\s*'\w+'/.test(m[1]!)) calls.push(f);
      if (/call\('shell\.chooseDirectory'\s*\)/.test(text)) calls.push(f);
    }
    expect(calls).toEqual([]);
  });
});

describe('accord d’un dossier choisi pour un geste (PathGrants)', () => {
  it('dossier des documents : lecture et écriture, pour ses seules méthodes', async () => {
    const g = chosen('documentsFolder');
    expect(await g.check('documents.setFolder', { folderPath: dir }, NONE)).toBeNull();
    expect(await g.check('workspace.open', { documentsFolderPath: dir }, NONE)).toBeNull();
    expect(reasonOf(await g.check('imports.scanDocuments', { directory: dir }, NONE))).toBe('path_not_chosen');
    expect(reasonOf(await g.check('documents.importFile', { sourcePath: join(dir, 'sous', 'note.docx') }, NONE))).toBe('path_not_chosen');
    expect(reasonOf(await g.check('techlog.export', { path: join(dir, 'journal.txt') }, NONE))).toBe('path_not_chosen');
  });

  it('copie de l’espace : écrire la copie, régler la programmation ; rien d’autre', async () => {
    const g = chosen('backupDestination');
    expect(await g.check('backup.scheduleSet', { destination: dir }, NONE)).toBeNull();
    expect(await g.check('backup.create', { destination: join(dir, 'copie.posbackup') }, NONE)).toBeNull();
    expect(reasonOf(await g.check('backup.exportData', { destination: join(dir, 'donnees.zip') }, NONE))).toBe('path_not_chosen');
    expect(reasonOf(await g.check('extensions.inspect', { path: join(dir, 'sous', 'note.docx') }, NONE))).toBe('path_not_chosen');
  });

  it('documents à importer, modèle de transcription : lecture seulement, pour leur geste', async () => {
    const g = chosen('importDocuments');
    expect(await g.check('imports.scanDocuments', { directory: dir }, NONE)).toBeNull();
    expect(await g.check('imports.recordDocuments', { directory: join(dir, 'sous') }, NONE)).toBeNull();
    // Chaque fichier relevé est ensuite ajouté (nouveau document ou nouvelle version) : permis, en lecture.
    expect(await g.check('documents.importFile', { sourcePath: join(dir, 'sous', 'note.docx') }, NONE)).toBeNull();
    expect(await g.check('documents.importVersion', { sourcePath: join(dir, 'sous', 'note.docx') }, NONE)).toBeNull();
    expect(reasonOf(await g.check('documents.exportPdf', { targetPath: join(dir, 'sous', 'x.pdf') }, NONE))).toBe('path_not_chosen');
    expect(reasonOf(await g.check('documents.setFolder', { folderPath: dir }, NONE))).toBe('path_not_chosen');
    expect(reasonOf(await g.check('backup.scheduleSet', { destination: dir }, NONE))).toBe('path_not_chosen');
    const t = chosen('transcriptionModel');
    expect(await t.check('providers.localModelImport', { directory: dir }, NONE)).toBeNull();
    expect(reasonOf(await t.check('imports.scanDocuments', { directory: dir }, NONE))).toBe('path_not_chosen');
  });

  it('dossier d’un espace ou des mises à jour : aucun accord hors de l’espace', async () => {
    for (const purpose of ['workspaceLocation', 'updatesFolder']) {
      const g = chosen(purpose);
      expect(reasonOf(await g.check('imports.scanDocuments', { directory: dir }, NONE)), purpose).toBe('path_not_chosen');
      expect(reasonOf(await g.check('techlog.export', { path: join(dir, 'journal.txt') }, NONE)), purpose).toBe('path_not_chosen');
    }
  });

  it('geste inconnu ou absent : aucun accord', async () => {
    for (const params of [{}, { purpose: 'inconnu' }, null]) {
      const g = new PathGrants();
      g.noteChoice('shell.chooseDirectory', params, dir);
      expect(reasonOf(await g.check('imports.scanDocuments', { directory: dir }, NONE))).toBe('path_not_chosen');
      expect(reasonOf(await g.check('backup.scheduleSet', { destination: dir }, NONE))).toBe('path_not_chosen');
      expect(reasonOf(await g.check('techlog.export', { path: join(dir, 'journal.txt') }, NONE))).toBe('path_not_chosen');
    }
  });

  it('même dossier choisi pour deux gestes : les deux restent permis (le second choix ne retire pas le premier)', async () => {
    const g = chosen('importDocuments');
    g.noteChoice('shell.chooseDirectory', { purpose: 'backupDestination' }, dir);
    expect(await g.check('imports.scanDocuments', { directory: dir }, NONE)).toBeNull();
    expect(await g.check('backup.scheduleSet', { destination: dir }, NONE)).toBeNull();
    expect(reasonOf(await g.check('techlog.export', { path: join(dir, 'journal.txt') }, NONE))).toBe('path_not_chosen');
  });

  it('dossier choisi pour un espace : seul le contrôle « dossier synchronisé » d’un dossier réseau est permis', async () => {
    const g = new PathGrants({ platform: 'win32' });
    g.noteChoice('shell.chooseDirectory', { purpose: 'workspaceLocation' }, '\\\\nas\\Equipe');
    expect(await g.check('backup.checkDirectory', { path: '\\\\nas\\Equipe\\Mon espace' }, NONE)).toBeNull();
    expect(reasonOf(await g.check('imports.scanDocuments', { directory: '\\\\nas\\Equipe\\x' }, NONE))).toBe('path_not_chosen');
  });

  it('un dossier tapé puis autorisé garde sa règle : l’accès confirmé, pour toute méthode', async () => {
    const g = new PathGrants();
    g.noteChoice('shell.confirmPath', { path: dir, access: 'writeDir' }, { confirmed: true, path: dir });
    expect(await g.check('backup.scheduleSet', { destination: dir }, NONE)).toBeNull();
    expect(await g.check('imports.scanDocuments', { directory: dir }, NONE)).toBeNull();
  });
});

describe('dossier trop large choisi par « Parcourir… » (choix du propriétaire du 21/12/2026)', () => {
  it('processus principal : refusé pour un geste qui lit ou écrit, avec une phrase claire ; accepté pour un espace', async () => {
    const { refuseBroadChosenFolder, CHOSEN_HOME_REFUSAL, CHOSEN_SYSTEM_REFUSAL } = await import('../../src/main/shell-handlers');
    const win = { home: 'C:\\Users\\camille', platform: 'win32' as const };
    for (const purpose of ['backupDestination', 'documentsFolder', 'importDocuments', 'transcriptionModel', undefined] as const) {
      expect(() => refuseBroadChosenFolder('C:\\Users\\camille', purpose, win), String(purpose)).toThrow(CHOSEN_HOME_REFUSAL);
      expect(() => refuseBroadChosenFolder('C:\\Users', purpose, win)).toThrow(CHOSEN_HOME_REFUSAL);
      expect(() => refuseBroadChosenFolder('C:\\', purpose, win)).toThrow(CHOSEN_HOME_REFUSAL);
      expect(() => refuseBroadChosenFolder('C:\\Windows\\System32', purpose, win)).toThrow(CHOSEN_SYSTEM_REFUSAL);
      expect(() => refuseBroadChosenFolder('C:\\Program Files', purpose, win)).toThrow(CHOSEN_SYSTEM_REFUSAL);
      // Clé USB, disque de données, partage, sous-dossier des Documents : acceptés.
      for (const ok of ['E:\\', 'D:\\', '\\\\nas\\Equipe', 'C:\\Users\\camille\\Documents\\Copies']) expect(() => refuseBroadChosenFolder(ok, purpose, win), ok).not.toThrow();
    }
    for (const purpose of ['workspaceLocation', 'updatesFolder'] as const) expect(() => refuseBroadChosenFolder('C:\\Users\\camille', purpose, win)).not.toThrow();
    expect(() => refuseBroadChosenFolder('/', 'backupDestination', { home: '/home/camille', platform: 'linux' })).toThrow(CHOSEN_HOME_REFUSAL);
    expect(() => refuseBroadChosenFolder('/etc', 'importDocuments', { home: '/home/camille', platform: 'linux' })).toThrow(CHOSEN_SYSTEM_REFUSAL);
  });

  it('partie locale : aucun accord pour un dossier trop large, même rendu par la fenêtre', async () => {
    const g = new PathGrants({ platform: 'win32' });
    g.noteChoice('shell.chooseDirectory', { purpose: 'importDocuments' }, 'C:\\Windows');
    expect(reasonOf(await g.check('imports.scanDocuments', { directory: 'C:\\Windows\\System32' }, NONE))).toBe('path_not_chosen');
    const posix = new PathGrants({ platform: 'linux' });
    posix.noteChoice('shell.chooseDirectory', { purpose: 'importDocuments' }, '/');
    expect(reasonOf(await posix.check('imports.scanDocuments', { directory: dir }, NONE))).toBe('path_not_chosen');
    posix.noteChoice('shell.chooseDirectory', { purpose: 'importDocuments' }, '/etc');
    expect(reasonOf(await posix.check('imports.scanDocuments', { directory: '/etc/ssl' }, NONE))).toBe('path_not_chosen');
  });
});
