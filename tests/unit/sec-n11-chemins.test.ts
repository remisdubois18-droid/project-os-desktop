/**
 * SEC-N11 (audit du 16/12/2026, D-425) — chemins hors de l'espace reçus de l'écran : registre des accords (`PathGrants`),
 * classement de toutes les méthodes à chemin, confirmation posée par le processus principal, refus lu par l'écran.
 */
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { API_PARAM_SCHEMAS } from '../../src/core/contracts/api';
import { LOCAL_PATH_PARAM } from '../../src/core/contracts/capture';
import { GUARDED_PATH_PARAMS, PATH_GRANT_MAX_MS, PATH_GRANT_TTL_MS, pathNotChosenOf, UNGUARDED_PATH_PARAMS, type PathAccess } from '../../src/core/contracts/path-access';
import { DOTDOT_REFUSAL, PathGrants, type PathGateContext } from '../../src/backend/app/path-grants';
import { LINK_REFUSAL } from '../../src/backend/util/bounded-file';
import {
  CONFIRM_DECLINES_MAX,
  CONFIRM_DECLINES_WINDOW_MS,
  CONFIRM_DOTDOT_REFUSAL,
  CONFIRM_NETWORK_REFUSAL,
  CONFIRM_SYSTEM_REFUSAL,
  CONFIRM_TOO_WIDE_REFUSAL,
  createConfirmPath,
  type SaveDialogs,
} from '../../src/main/shell-handlers';
import type { ApiResponse } from '../../src/core/contracts/api';

const root = mkdtempSync(join(tmpdir(), 'pos-sec-n11-'));
afterAll(() => rmSync(root, { recursive: true, force: true }));
const file = (name: string, body = 'x'): string => {
  const p = join(root, name);
  mkdirSync(join(p, '..'), { recursive: true });
  writeFileSync(p, body);
  return p;
};
const linkSupported = (() => {
  try {
    symlinkSync(file('cible-essai.txt'), join(root, 'lien-essai.txt'));
    return true;
  } catch {
    return false;
  }
})();

const NONE: PathGateContext = { workspaceDir: null, documentsDir: null };
const judge = async (g: PathGrants, method: string, params: unknown, ctx: PathGateContext = NONE): Promise<ApiResponse | null> => g.check(method, params, ctx);
const reasonOf = (r: ApiResponse | null): string | null => (r && !r.ok ? ((r.error.details as { reason?: string } | undefined)?.reason ?? r.error.code) : null);

function paramKeys(method: string): string[] {
  let schema: unknown = API_PARAM_SCHEMAS[method];
  for (let i = 0; i < 5 && schema && !(schema as { shape?: unknown }).shape; i++) {
    const s = schema as { unwrap?: () => unknown; def?: { innerType?: unknown } };
    schema = s.unwrap?.() ?? s.def?.innerType;
  }
  const shape = (schema as { shape?: Record<string, unknown> } | undefined)?.shape;
  return shape ? Object.keys(shape) : [];
}

describe('classement des méthodes à chemin (règle de nommage de capture.ts)', () => {
  it('chaque paramètre de chemin de chaque méthode est gardé ou laissé hors de la garde avec sa raison ; aucun des deux à la fois', () => {
    const unclassified: string[] = [];
    for (const method of Object.keys(API_PARAM_SCHEMAS).sort()) {
      for (const key of paramKeys(method).filter((k) => LOCAL_PATH_PARAM.test(k))) {
        const guarded = GUARDED_PATH_PARAMS[method]?.[key] !== undefined;
        const unguarded = UNGUARDED_PATH_PARAMS[method] !== undefined || UNGUARDED_PATH_PARAMS[`${method}.${key}`] !== undefined;
        if (guarded === unguarded) unclassified.push(`${method}.${key}${guarded ? ' (les deux)' : ''}`);
      }
    }
    expect(unclassified).toEqual([]);
  });

  it('les paramètres gardés existent dans le contrat ; les méthodes laissées hors de la garde aussi', () => {
    for (const [method, keys] of Object.entries(GUARDED_PATH_PARAMS)) {
      expect(API_PARAM_SCHEMAS[method], method).toBeDefined();
      for (const key of Object.keys(keys)) expect(paramKeys(method), `${method}.${key}`).toContain(key);
    }
    for (const name of Object.keys(UNGUARDED_PATH_PARAMS)) {
      const [m, k] = name.split('.').length > 2 ? [name.split('.').slice(0, 2).join('.'), name.split('.')[2]!] : [name, undefined];
      expect(API_PARAM_SCHEMAS[m], name).toBeDefined();
      if (k) expect(paramKeys(m), name).toContain(k);
    }
  });

  it('le périmètre demandé est gardé : documents, sauvegarde et restauration, extensions, imports', () => {
    expect(GUARDED_PATH_PARAMS['documents.importFile']).toEqual({ sourcePath: 'read' });
    expect(GUARDED_PATH_PARAMS['documents.exportOriginal']).toEqual({ targetPath: 'write' });
    expect(GUARDED_PATH_PARAMS['backup.create']).toEqual({ destination: 'write' });
    expect(GUARDED_PATH_PARAMS['backup.restore']).toEqual({ path: 'read', documentsFolderPath: 'writeDir' });
    expect(GUARDED_PATH_PARAMS['extensions.install']).toEqual({ path: 'read' });
    expect(GUARDED_PATH_PARAMS['extensions.create']).toEqual({ targetPath: 'write' });
    expect(GUARDED_PATH_PARAMS['imports.execute']).toEqual({ sourcePath: 'read' });
    expect(GUARDED_PATH_PARAMS['imports.scanDocuments']).toEqual({ directory: 'readDir' });
  });
});

describe('registre des accords (PathGrants)', () => {
  it('sans fenêtre : refus FORBIDDEN « path_not_chosen » qui nomme le paramètre, le chemin et l’accès ; méthode non gardée : rien', async () => {
    const g = new PathGrants();
    const p = file('a/rapport.docx');
    const r = await judge(g, 'documents.importFile', { projectId: 'x', sourcePath: p });
    expect(r).toMatchObject({ ok: false, error: { code: 'FORBIDDEN', details: { reason: 'path_not_chosen', key: 'sourcePath', path: p, access: 'read' } } });
    expect(pathNotChosenOf('FORBIDDEN', (r as { error: { details: unknown } }).error.details)).toMatchObject({ key: 'sourcePath', access: 'read' });
    expect(await judge(g, 'items.create', { sourcePath: p })).toBeNull();
    // Valeur qui n'est pas un texte : laissée à la validation du contrat.
    expect(await judge(g, 'documents.importFile', { sourcePath: 42 })).toBeNull();
    // Chemin relatif : jamais tenu pour choisi.
    expect(reasonOf(await judge(g, 'documents.importFile', { sourcePath: 'rapport.docx' }))).toBe('path_not_chosen');
  });

  it('« Ouvrir » : lecture permise, écriture refusée ; « Enregistrer sous » : écriture une seule fois, puis lecture du fichier écrit', async () => {
    const g = new PathGrants();
    const p = file('b/plan.xlsx');
    g.noteChoice('shell.chooseFile', {}, p);
    expect(await judge(g, 'imports.preview', { sourcePath: p })).toBeNull();
    expect(await judge(g, 'imports.execute', { sourcePath: p })).toBeNull();
    expect(reasonOf(await judge(g, 'finance.exportBudget', { targetPath: p }))).toBe('path_not_chosen');
    const out = join(root, 'b', 'export.pdf');
    g.noteChoice('shell.chooseSaveTarget', {}, { path: out, replaceConfirmed: false });
    // Même objet de paramètres pour le contrôle et la suite, comme dans service.ts.
    const first = { targetPath: out };
    expect(await judge(g, 'documents.exportPdf', first)).toBeNull();
    // Échec de l'écriture (ex. confirmation des pertes demandée) : l'accord est rendu.
    g.settle('documents.exportPdf', first, false);
    const second = { targetPath: out };
    expect(await judge(g, 'documents.exportPdf', second)).toBeNull();
    g.settle('documents.exportPdf', second, true);
    // Usage unique : une seconde écriture au même endroit demande un nouveau choix.
    expect(reasonOf(await judge(g, 'documents.exportPdf', { targetPath: out }))).toBe('path_not_chosen');
    // Le fichier écrit reste lisible (rangement d'un export comme document).
    expect(await judge(g, 'documents.importVersion', { sourcePath: out })).toBeNull();
  });

  it('fenêtre annulée (null) ou confirmation refusée : aucun accord ; autre méthode du principal : aucun accord', async () => {
    const g = new PathGrants();
    const p = file('c/x.json');
    g.noteChoice('shell.chooseFile', {}, null);
    g.noteChoice('shell.confirmPath', { path: p, access: 'read' }, { confirmed: false, path: p });
    g.noteChoice('shell.copySecret', { secret: p }, p);
    expect(reasonOf(await judge(g, 'extensions.inspect', { path: p }))).toBe('path_not_chosen');
  });

  it('dossier choisi pour importer des documents : son contenu en lecture seulement (SAP-03) ; un dossier voisin au nom proche, non', async () => {
    const g = new PathGrants();
    const dir = join(root, 'd', 'Projets');
    mkdirSync(dir, { recursive: true });
    g.noteChoice('shell.chooseDirectory', { purpose: 'importDocuments' }, dir);
    expect(await judge(g, 'imports.scanDocuments', { directory: dir })).toBeNull();
    expect(await judge(g, 'documents.importFile', { sourcePath: file('d/Projets/sous/note.docx') })).toBeNull();
    expect(reasonOf(await judge(g, 'backup.create', { destination: join(dir, 'copie.posbackup') }))).toBe('path_not_chosen');
    expect(reasonOf(await judge(g, 'backup.scheduleSet', { destination: dir }))).toBe('path_not_chosen');
    expect(reasonOf(await judge(g, 'documents.importFile', { sourcePath: file('d/Projets-2/note.docx') }))).toBe('path_not_chosen');
    expect(reasonOf(await judge(g, 'documents.importFile', { sourcePath: file('d/autre.docx') }))).toBe('path_not_chosen');
  });

  it('confirmation d’un chemin tapé : l’accès confirmé seulement (lire n’autorise pas à écrire)', async () => {
    const g = new PathGrants();
    const p = file('e/liste.csv');
    g.noteChoice('shell.confirmPath', { path: p, access: 'read' }, { confirmed: true, path: p });
    expect(await judge(g, 'documents.readMergeList', { sourcePath: p })).toBeNull();
    expect(reasonOf(await judge(g, 'imports.exportReport', { targetPath: p }))).toBe('path_not_chosen');
    const dir = join(root, 'e', 'docs');
    mkdirSync(dir, { recursive: true });
    g.noteChoice('shell.confirmPath', { path: dir, access: 'writeDir' }, { confirmed: true, path: dir });
    expect(await judge(g, 'documents.setFolder', { folderPath: dir })).toBeNull();
  });

  it('accord de durée limitée : refusé PATH_GRANT_TTL_MS après le choix s’il n’a pas servi', async () => {
    let now = 1_000;
    const g = new PathGrants({ now: () => now });
    const p = file('f/a.zip');
    g.noteChoice('shell.chooseFile', {}, p);
    now += PATH_GRANT_TTL_MS;
    expect(reasonOf(await judge(g, 'packs.read', { path: p }))).toBe('path_not_chosen');
  });

  it('chaque usage prolonge l’accord de PATH_GRANT_TTL_MS (2 heures, D-461)', async () => {
    expect(PATH_GRANT_TTL_MS).toBe(2 * 60 * 60 * 1000);
    let now = 1_000;
    const g = new PathGrants({ now: () => now });
    const p = file('f/b.zip');
    g.noteChoice('shell.chooseFile', {}, p);
    now += PATH_GRANT_TTL_MS - 1;
    expect(await judge(g, 'packs.read', { path: p })).toBeNull();
    now += PATH_GRANT_TTL_MS - 1;
    expect(await judge(g, 'packs.read', { path: p })).toBeNull();
    now += PATH_GRANT_TTL_MS;
    expect(reasonOf(await judge(g, 'packs.read', { path: p }))).toBe('path_not_chosen');
  });

  it('plafond : jamais plus de PATH_GRANT_MAX_MS (8 heures) après le choix, même utilisé sans cesse ; choisir à nouveau rend l’accès', async () => {
    expect(PATH_GRANT_MAX_MS).toBe(8 * 60 * 60 * 1000);
    let now = 1_000;
    const g = new PathGrants({ now: () => now });
    const p = file('f/c.zip');
    g.noteChoice('shell.chooseFile', {}, p);
    const chosenAt = now;
    while (now + PATH_GRANT_TTL_MS / 2 < chosenAt + PATH_GRANT_MAX_MS) {
      now += PATH_GRANT_TTL_MS / 2;
      expect(await judge(g, 'packs.read', { path: p })).toBeNull();
    }
    now = chosenAt + PATH_GRANT_MAX_MS - 1;
    expect(await judge(g, 'packs.read', { path: p })).toBeNull();
    now = chosenAt + PATH_GRANT_MAX_MS;
    expect(reasonOf(await judge(g, 'packs.read', { path: p }))).toBe('path_not_chosen');
    g.noteChoice('shell.chooseFile', {}, p);
    expect(await judge(g, 'packs.read', { path: p })).toBeNull();
  });

  it('un appel refusé pour un autre paramètre ne prolonge pas l’accord qui couvrait le premier', async () => {
    let now = 1_000;
    const g = new PathGrants({ now: () => now });
    const p = file('f/d.posbackup');
    g.noteChoice('shell.chooseFile', {}, p);
    now += PATH_GRANT_TTL_MS - 10;
    // `path` couvert, `destination` jamais choisi : appel refusé.
    expect(reasonOf(await judge(g, 'backup.verifyProjectDossier', { path: p, destination: join(root, 'f', 'pas-choisi.zip') }))).toBe('path_not_chosen');
    now += 10;
    expect(reasonOf(await judge(g, 'packs.read', { path: p }))).toBe('path_not_chosen');
  });

  it('dans l’espace ouvert ou son dossier des documents : permis sans fenêtre', async () => {
    const g = new PathGrants();
    const ws = join(root, 'g', 'Espace');
    const docs = join(root, 'g', 'Partage');
    mkdirSync(ws, { recursive: true });
    mkdirSync(docs, { recursive: true });
    const ctx = { workspaceDir: ws, documentsDir: docs };
    expect(await judge(g, 'meetings.addAttachment', { sourcePath: file('g/Espace/files/v1.docx') }, ctx)).toBeNull();
    expect(await judge(g, 'meetings.addAttachment', { sourcePath: file('g/Partage/DOC-1/v1.docx') }, ctx)).toBeNull();
    expect(await judge(g, 'documents.setFolder', { folderPath: docs }, ctx)).toBeNull();
    expect(reasonOf(await judge(g, 'meetings.addAttachment', { sourcePath: file('g/ailleurs.docx') }, ctx))).toBe('path_not_chosen');
  });

  it('chemin déjà connu et légitime (destination programmée réglée) : permis ; autre chemin : refusé', async () => {
    const g = new PathGrants();
    const usb = join(root, 'h', 'cle');
    mkdirSync(usb, { recursive: true });
    const ctx: PathGateContext = { ...NONE, known: async (m, k) => (m === 'backup.scheduleSet' && k === 'destination' ? [usb] : []) };
    const ok = g.check('backup.scheduleSet', { destination: usb }, ctx);
    expect(ok).toBeInstanceOf(Promise);
    expect(await ok).toBeNull();
    expect(reasonOf(await judge(g, 'backup.scheduleSet', { destination: join(root, 'h') }, ctx))).toBe('path_not_chosen');
  });

  it('jugement synchrone quand aucun chemin connu n’est à chercher (l’ordre des appels de l’écran est gardé)', () => {
    const g = new PathGrants();
    const p = file('i/a.docx');
    g.noteChoice('shell.chooseFile', {}, p);
    expect(g.check('documents.importFile', { sourcePath: p }, NONE)).toBeNull();
    expect(g.check('items.list', {}, NONE)).toBeNull();
  });

  it.skipIf(!linkSupported)('fichier qui est un lien symbolique : refusé (VALIDATION, message clair), même choisi ; un dossier lié est accepté', async () => {
    const g = new PathGrants();
    const target = file('j/vrai.txt', 'secret');
    const link = join(root, 'j', 'lien.docx');
    symlinkSync(target, link);
    g.noteChoice('shell.chooseFile', {}, link);
    const r = await judge(g, 'documents.importFile', { sourcePath: link });
    expect(r).toEqual({ ok: false, error: { code: 'VALIDATION', message: LINK_REFUSAL(link), details: { path: link, link: true } } });
    const realDir = join(root, 'j', 'vrai-dossier');
    mkdirSync(realDir);
    const dirLink = join(root, 'j', 'dossier-lie');
    symlinkSync(realDir, dirLink, 'dir');
    g.noteChoice('shell.chooseDirectory', { purpose: 'importDocuments' }, dirLink);
    expect(await judge(g, 'imports.scanDocuments', { directory: dirLink })).toBeNull();
    // Le contenu atteint par le chemin réel du dossier lié est le même dossier.
    expect(await judge(g, 'documents.importFile', { sourcePath: file('j/vrai-dossier/n.docx') })).toBeNull();
  });

  it('racines d’essai (aiguillage des sources) : tenues pour choisies, liens toujours refusés', async () => {
    const free = join(root, 'k');
    const g = new PathGrants({ freeRoots: [free, 'relatif-ignore'] });
    expect(await judge(g, 'backup.create', { destination: join(free, 'z.posbackup') })).toBeNull();
    expect(reasonOf(await judge(g, 'backup.create', { destination: join(root, 'hors-k.posbackup') }))).toBe('path_not_chosen');
  });

  it('chemin réseau Windows : refusé sans être touché tant qu’il n’est pas choisi ; choisi dans une fenêtre, comparé sur son texte', async () => {
    const win = new PathGrants({ platform: 'win32' });
    for (const p of ['\\\\serveur\\partage\\note.docx', '//serveur/partage/note.docx', '\\\\?\\UNC\\serveur\\partage\\note.docx']) {
      expect(reasonOf(await judge(win, 'documents.importFile', { sourcePath: p })), p).toBe('path_not_chosen');
    }
    win.noteChoice('shell.chooseFile', {}, '\\\\Serveur\\Partage\\Note.docx');
    expect(await judge(win, 'documents.importFile', { sourcePath: '\\\\serveur\\partage\\note.docx' })).toBeNull();
  });

  it('casse ignorée sous Windows seulement', async () => {
    const p = file('l/Note.docx');
    const win = new PathGrants({ platform: 'win32' });
    win.noteChoice('shell.chooseFile', {}, p);
    expect(await judge(win, 'documents.importFile', { sourcePath: p.toUpperCase() === p ? p : p.replace('Note', 'NOTE') })).toBeNull();
    // Sur un poste Windows, le disque lui-même ignore la casse : le chemin réel relu rend « Note », la moitié POSIX ne s'y
    // éprouve pas (recette Windows du 18/12/2026).
    if (process.platform === 'win32') return;
    const posix = new PathGrants({ platform: 'linux' });
    posix.noteChoice('shell.chooseFile', {}, p);
    expect(reasonOf(await judge(posix, 'documents.importFile', { sourcePath: p.replace('Note', 'NOTE') }))).toBe('path_not_chosen');
  });

  it('borne du nombre d’accords : les plus anciens partent', async () => {
    const g = new PathGrants({ max: 2 });
    const [a, b, c] = ['m/a.txt', 'm/b.txt', 'm/c.txt'].map((n) => file(n));
    for (const p of [a!, b!, c!]) g.noteChoice('shell.chooseFile', {}, p);
    expect(reasonOf(await judge(g, 'survey.readForm', { filePath: a }))).toBe('path_not_chosen');
    expect(await judge(g, 'survey.readForm', { filePath: c })).toBeNull();
  });
});

describe('registre des accords : suites de la revue', () => {
  it('segment « .. » refusé (VALIDATION) même sous un dossier choisi, l’espace ou une racine d’essai : la garde jugerait un autre fichier', async () => {
    const dir = join(root, 'o', 'choisi');
    mkdirSync(join(dir, 'a', 'b'), { recursive: true });
    const g = new PathGrants({ freeRoots: [join(root, 'o')] });
    g.noteChoice('shell.chooseDirectory', { purpose: 'importDocuments' }, dir);
    const sneaky = join(dir, 'a', 'b') + '/../../passwd';
    const ctx = { workspaceDir: dir, documentsDir: null };
    for (const c of [NONE, ctx]) {
      const r = await judge(g, 'documents.importFile', { sourcePath: sneaky }, c);
      expect(r).toEqual({ ok: false, error: { code: 'VALIDATION', message: DOTDOT_REFUSAL, details: { path: sneaky, dotdot: true } } });
    }
    expect(reasonOf(await judge(g, 'backup.create', { destination: `${dir}\\..\\x.posbackup` }))).toBe('VALIDATION');
    // Un nom qui contient « .. » sans en être un segment reste permis.
    expect(await judge(g, 'documents.importFile', { sourcePath: file('o/choisi/notes..v2.docx') })).toBeNull();
  });

  it('écriture d’un fichier réservée dès le contrôle : deux appels simultanés n’écrivent pas deux fois ; rendue si l’appel échoue', async () => {
    const g = new PathGrants();
    const out = join(root, 'p', 'rapport.pdf');
    g.noteChoice('shell.chooseSaveFile', {}, out);
    const first = { targetPath: out };
    expect(g.check('documents.exportPdf', first, NONE)).toBeNull();
    // Second appel avant la fin du premier : refusé.
    expect(reasonOf(await judge(g, 'report.exportPdf', { targetPath: out }))).toBe('path_not_chosen');
    // Le premier échoue : l'accord est rendu, une nouvelle tentative passe.
    g.settle('documents.exportPdf', first, false);
    const again = { targetPath: out };
    expect(g.check('documents.exportPdf', again, NONE)).toBeNull();
    g.settle('documents.exportPdf', again, true);
    expect(reasonOf(await judge(g, 'documents.exportPdf', { targetPath: out }))).toBe('path_not_chosen');
    // Appel refusé pour un autre paramètre (après la recherche des chemins connus) : la réservation est rendue aussitôt.
    g.noteChoice('shell.chooseSaveFile', {}, out);
    const mixed = { path: file('p/jamais.posproject'), destination: out };
    const pending = g.check('backup.verifyProjectDossier', mixed, { ...NONE, known: async () => [] });
    expect(pending).toBeInstanceOf(Promise);
    expect(reasonOf(await pending)).toBe('path_not_chosen');
    expect(g.check('documents.exportPdf', { targetPath: out }, NONE)).toBeNull();
  });

  it('clear : plus aucun accord (espace ouvert changé)', async () => {
    const g = new PathGrants();
    const p = file('q/a.docx');
    g.noteChoice('shell.chooseFile', {}, p);
    g.clear();
    expect(reasonOf(await judge(g, 'documents.importFile', { sourcePath: p }))).toBe('path_not_chosen');
  });

  it('fichier d’échange d’une connexion et dossier des documents à l’ouverture : gardés ; le dossier de l’espace à ouvrir, non', () => {
    expect(GUARDED_PATH_PARAMS['connectors.create']).toEqual({ filePath: 'read' });
    expect(GUARDED_PATH_PARAMS['connectors.update']).toEqual({ filePath: 'read' });
    expect(GUARDED_PATH_PARAMS['connectors.inspect']).toEqual({ filePath: 'read' });
    expect(GUARDED_PATH_PARAMS['workspace.open']).toEqual({ documentsFolderPath: 'writeDir' });
    expect(UNGUARDED_PATH_PARAMS['workspace.open.directory']).toBeDefined();
  });
});

describe('shell.confirmPath : fenêtre posée par le processus principal', () => {
  function fake(response: number | Promise<number>) {
    const boxes: { title?: string; message?: string; detail?: string; buttons?: string[]; defaultId?: number; cancelId?: number }[] = [];
    const dialogs = {
      showMessageBox: async (...a: unknown[]) => {
        boxes.push(a.at(-1) as (typeof boxes)[number]);
        return { response: await response, checkboxChecked: false };
      },
    } as unknown as SaveDialogs;
    return { dialogs, boxes };
  }

  it('chemin complet montré, accès dit, « Annuler » par défaut et pour Échap ; « Autoriser » : confirmé', async () => {
    const f = fake(0);
    const p = join(root, 'n', '.', 'fichier.docx');
    const r = await createConfirmPath(f.dialogs, () => null)({ path: p, access: 'write' as PathAccess });
    expect(r).toEqual({ confirmed: true, path: join(root, 'n', 'fichier.docx') });
    expect(f.boxes).toHaveLength(1);
    expect(f.boxes[0]).toMatchObject({ title: 'Écrire un fichier', message: 'Autoriser Project OS à écrire ce fichier ?', buttons: ['Autoriser', 'Annuler'], defaultId: 1, cancelId: 1 });
    expect(f.boxes[0]!.detail!.startsWith(join(root, 'n', 'fichier.docx'))).toBe(true);
  });

  it('« Annuler » : non confirmé ; chemin relatif refusé sans fenêtre ; une seule fenêtre à la fois', async () => {
    const no = fake(1);
    expect(await createConfirmPath(no.dialogs, () => null)({ path: join(root, 'x'), access: 'read' })).toMatchObject({ confirmed: false });
    const rel = fake(0);
    await expect(createConfirmPath(rel.dialogs, () => null)({ path: 'relatif.txt', access: 'read' })).rejects.toMatchObject({ code: 'VALIDATION' });
    expect(rel.boxes).toEqual([]);
    let answer!: (n: number) => void;
    const slow = fake(new Promise<number>((r) => (answer = r)));
    const confirm = createConfirmPath(slow.dialogs, () => null);
    const first = confirm({ path: join(root, 'a'), access: 'readDir' });
    expect(await confirm({ path: join(root, 'b'), access: 'read' })).toMatchObject({ confirmed: false });
    answer(0);
    expect(await first).toMatchObject({ confirmed: true });
    expect(slow.boxes).toHaveLength(1);
    expect(slow.boxes[0]!.message).toBe('Autoriser Project OS à lire ce dossier et son contenu ?');
  });

  it('refus sans fenêtre : « .. », dossier qui contient le dossier personnel ; un fichier du dossier personnel, lui, est demandé', async () => {
    const f = fake(0);
    const home = join(root, 'r', 'home', 'camille');
    const confirm = createConfirmPath(f.dialogs, () => null, { home });
    await expect(confirm({ path: join(home, 'a') + '/../b.txt', access: 'read' })).rejects.toMatchObject({ code: 'VALIDATION', message: CONFIRM_DOTDOT_REFUSAL });
    for (const dir of [home, join(root, 'r', 'home'), join(root, 'r'), '/']) {
      // Sous Windows, « / » est la racine du disque courant : refusée par sa propre phrase (« racine d'un disque »).
      const message = dir === '/' && process.platform === 'win32' ? expect.any(String) : CONFIRM_TOO_WIDE_REFUSAL;
      await expect(confirm({ path: dir, access: 'writeDir' }), dir).rejects.toMatchObject({ code: 'VALIDATION', message });
      await expect(confirm({ path: dir, access: 'readDir' }), dir).rejects.toMatchObject({ code: 'VALIDATION' });
    }
    expect(f.boxes).toEqual([]);
    expect(await confirm({ path: join(home, 'Documents'), access: 'writeDir' })).toMatchObject({ confirmed: true });
    expect(await confirm({ path: join(home, 'note.txt'), access: 'read' })).toMatchObject({ confirmed: true });
    expect(f.boxes).toHaveLength(2);
  });

  it('refus sans fenêtre : chemin réseau tapé, racine d’un disque, point de montage général, dossier du système', async () => {
    const f = fake(0);
    const win = createConfirmPath(f.dialogs, () => null, { home: join(root, 'r', 'home', 'camille'), platform: 'win32' });
    await expect(win({ path: '\\\\serveur\\partage\\x.docx', access: 'read' })).rejects.toMatchObject({ code: 'VALIDATION', message: CONFIRM_NETWORK_REFUSAL });
    expect(f.boxes).toEqual([]);
    // Chemins POSIX : jugés avec les chemins du système hôte (sous Windows, « /mnt » devient « C:\\mnt ») ; éprouvés hors
    // Windows seulement (recette Windows du 18/12/2026).
    if (process.platform === 'win32') return;
    const posix = createConfirmPath(f.dialogs, () => null, { home: join(root, 'r', 'home', 'camille'), platform: 'linux' });
    for (const dir of ['/mnt', '/media', '/etc', '/usr/share', '/var/lib']) {
      await expect(posix({ path: dir, access: 'writeDir' }), dir).rejects.toMatchObject({ code: 'VALIDATION', message: CONFIRM_SYSTEM_REFUSAL });
    }
    expect(f.boxes).toEqual([]);
    // Un disque monté, lui, est demandé (dossier précis), comme un fichier d'un dossier du système (accès à un fichier).
    expect(await posix({ path: '/mnt/cle-usb', access: 'readDir' })).toMatchObject({ confirmed: true });
    expect(await posix({ path: '/etc/hosts', access: 'read' })).toMatchObject({ confirmed: true });
  });

  it(`après ${CONFIRM_DECLINES_MAX} « Annuler » en une minute : plus de fenêtre jusqu’à la fin de la minute`, async () => {
    let now = 0;
    const f = fake(1);
    const confirm = createConfirmPath(f.dialogs, () => null, { now: () => now, home: join(root, 's', 'home') });
    for (let i = 0; i < CONFIRM_DECLINES_MAX; i++) {
      now += 1_000;
      expect(await confirm({ path: join(root, `f${i}.txt`), access: 'read' })).toMatchObject({ confirmed: false });
    }
    expect(f.boxes).toHaveLength(CONFIRM_DECLINES_MAX);
    now += 1_000;
    expect(await confirm({ path: join(root, 'encore.txt'), access: 'read' })).toMatchObject({ confirmed: false });
    expect(f.boxes).toHaveLength(CONFIRM_DECLINES_MAX);
    now += CONFIRM_DECLINES_WINDOW_MS;
    await confirm({ path: join(root, 'plus-tard.txt'), access: 'read' });
    expect(f.boxes).toHaveLength(CONFIRM_DECLINES_MAX + 1);
  });
});
