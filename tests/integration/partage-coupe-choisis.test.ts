/**
 * Fichiers choisis et exports sur un serveur (D-490), par la porte de l'écran : la partie locale n'y touche jamais elle-même, un serveur
 * muet reçoit une réponse nette, et un export ne prend la place de rien qu'il n'ait vu. `ailleurs` joue le serveur.
 */
import { randomUUID } from 'node:crypto';
import { chmodSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('node:fs', async (o) => (await import('../helpers/partage-coupe')).partageFs(await o()));
vi.mock('node:fs/promises', async (o) => (await import('../helpers/partage-coupe')).partagePromesses(await o()));

import { COPY_HOOKS } from '../../src/backend/shared/files-io';
import { sharedFolders } from '../../src/backend/shared/folders';
import { readFileSync as readKept } from '../../src/backend/util/fs';
import type { GestureName } from '../../src/backend/shared/gestures';
import { TEST_SERVERS } from '../../src/backend/shared/location';
import { SHARED_FOLDER_RULES } from '../../src/backend/shared/rules';
import { JOURNALLED, wayOf } from '../../src/backend/process/chosen-files';
import type { ApiResponse } from '../../src/core/contracts/api';
import { GUARDED_PATH_PARAMS } from '../../src/core/contracts/path-access';
import { partage, retablirPartage } from '../helpers/partage-coupe';
import { PartageMuet } from '../helpers/partage-muet';
import { fermerPartie, partieServie, retirerPartie } from '../helpers/partie-servie';

const rules = { ...SHARED_FOLDER_RULES };
let s: Awaited<ReturnType<typeof partieServie>>;
let serveur: string;
let muet: PartageMuet;

beforeEach(async () => {
  s = await partieServie();
  serveur = s.outside;
  TEST_SERVERS.push(serveur);
  sharedFolders.useProgram((muet = new PartageMuet(serveur)).launch);
  partage.racine = serveur;
});
afterEach(async () => {
  muet.retire();
  delete COPY_HOOKS.step;
  TEST_SERVERS.length = 0;
  Object.assign(SHARED_FOLDER_RULES, rules);
  retablirPartage();
  await s.client.shutdown();
  fermerPartie();
});
afterAll(retirerPartie);

const choisir = async (path: string) => {
  s.dialogs.open = path;
  await s.invoke('shell.chooseFile', {});
};
const destination = async (path: string) => {
  s.dialogs.save = path;
  await s.invoke('shell.chooseSaveFile', {});
};
/** Mène l'appel ; rend sa réponse et ce que la partie locale a touché elle-même sur le serveur. */
const mener = async (method: string, params: unknown): Promise<{ r: ApiResponse; directs: string[] }> => {
  partage.directs = [];
  const r = await s.invoke(method, params);
  return { r, directs: partage.directs };
};
const passages = () => readdirSync(tmpdir()).filter((n) => n.startsWith('project-os-passage-'));

describe('chaque chemin gardé, sur un serveur', () => {
  it('muet : refusé vite, le serveur nommé comme muet, rien touché par la partie locale', async () => {
    muet.attenteCourte(150);
    Object.assign(SHARED_FOLDER_RULES, { unreachableForMs: 60_000 });
    const cles = Object.entries(GUARDED_PATH_PARAMS).flatMap(([method, keys]) => Object.entries(keys).map(([key, access]) => ({ method, key, access })));
    expect(cles.length).toBeGreaterThan(60);
    for (const { method, key, access } of cles.filter((c) => wayOf(c.method, c.key) !== 'own')) {
      const path = join(serveur, `${method}.${key}`);
      s.dialogs.confirm = true;
      await s.invoke('shell.confirmPath', { path, access });
      muet.muet = true;
      const avant = muet.gestes.length;
      const { r, directs } = await mener(method, { [key]: path });
      // Le silence n'est attendu qu'une fois : cinq secondes au plus dans l'application.
      expect(muet.gestes.length - avant, `${method}.${key}`).toBe(1);
      expect(r, `${method}.${key}`).toMatchObject({ ok: false, error: { details: { reason: 'notReachable' } } });
      expect(directs, `${method}.${key}`).toEqual([]);
      muet.retour();
      sharedFolders.stopAll();
    }
  });

  it('choisi pendant que le serveur se tait : le choix vaut encore quand il revient', async () => {
    muet.attenteCourte(150);
    Object.assign(SHARED_FOLDER_RULES, { unreachableForMs: 0 });
    const note = s.make('note.txt');
    muet.muet = true;
    partage.directs = [];
    await choisir(note);
    expect(partage.directs).toEqual([]);
    muet.retour();
    const { r } = await mener('documents.importFile', { projectId: s.projectId, typeKey: 'document', sourcePath: note, title: 'Note' });
    expect(r).toMatchObject({ ok: true });
  });
});

describe('fichier choisi sur un serveur', () => {
  it('importé par le programme à part : mêmes octets, même nom, rien ne reste sur le poste', async () => {
    const avant = passages();
    const note = s.make('Compte rendu.txt', 'Contenu à garder');
    await choisir(note);
    const { r, directs } = await mener('documents.importFile', { projectId: s.projectId, typeKey: 'document', sourcePath: note, title: 'Note' });
    expect(r).toMatchObject({ ok: true, data: { versions: [{ fileName: expect.stringContaining('.txt') }] } });
    expect(directs).toEqual([]);
    expect(JSON.stringify(r)).not.toContain('project-os-passage-');
    expect(passages()).toEqual(avant);
    expect(readKept((r as { data: { versions: { absolutePath: string }[] } }).data.versions[0]!.absolutePath, 'utf8')).toBe('Contenu à garder');
  });

  it('absent, dossier, lien : dit comme pour un fichier du poste, avec le chemin choisi', async () => {
    const absent = join(serveur, 'absent.csv');
    await choisir(absent);
    const vide = await mener('imports.preview', { target: { kind: 'project', projectId: s.projectId }, typeKey: 'task', sourcePath: absent });
    expect(vide.directs).toEqual([]);
    expect(JSON.stringify(vide.r)).not.toContain('project-os-passage-');
    const lien = join(serveur, 'lien.txt');
    symlinkSync(s.make('cible.txt'), lien);
    await choisir(lien);
    const { r, directs } = await mener('documents.importFile', { projectId: s.projectId, typeKey: 'document', sourcePath: lien, title: 'Lien' });
    expect(r).toMatchObject({ ok: false, error: { code: 'VALIDATION', details: { path: lien, link: true } } });
    expect(directs).toEqual([]);
  });

  it('coupé pendant la lecture : rien n’est importé, et l’essai suivant réussit', async () => {
    muet.attenteCourte(150);
    Object.assign(SHARED_FOLDER_RULES, { unreachableForMs: 0 });
    const note = s.make('note.txt');
    await choisir(note);
    muet.muetA = 'fetchChosen';
    const params = { projectId: s.projectId, typeKey: 'document', sourcePath: note, title: 'Note' };
    expect((await mener('documents.importFile', params)).r).toMatchObject({ ok: false, error: { details: { reason: 'notReachable' } } });
    expect(await s.app().call('documents.list', { projectId: s.projectId })).toEqual([]);
    muet.muetA = null;
    muet.retour();
    expect((await mener('documents.importFile', params)).r).toMatchObject({ ok: true });
  });
});

describe('Espace de travail fermé ou changé pendant que le serveur se fait attendre', () => {
  /** Retient ce geste pendant que `pendant` est mené, puis rend la réponse de l'appel. */
  const pendantLe = async (geste: GestureName, method: string, params: unknown, pendant: () => Promise<unknown>): Promise<ApiResponse> => {
    let lacher = () => {};
    muet.retenu = { geste, quand: new Promise((fait) => (lacher = fait)) };
    const appel = s.invoke(method, params);
    await vi.waitFor(() => expect(muet.gestes).toContain(geste));
    await pendant();
    lacher();
    return appel;
  };
  const changer = async () => {
    await s.invoke('workspace.close');
    expect(await s.invoke('workspace.create', { directory: join(s.root, 'workspaces', 'Autre'), name: 'Autre', password: `autre-${randomUUID()}` })).toMatchObject({ ok: true });
  };
  const refuse = { ok: false, error: { code: 'WORKSPACE_NOT_OPEN', message: expect.stringContaining('a été fermé ou changé pendant cette opération : rien n’a été enregistré.') } };

  it.each(['whereAre', 'fetchChosen'] as const)('modèle importé, autre espace ouvert pendant « %s » : il n’y entre pas', async (geste) => {
    const fichier = s.make('modele.odt', 'modèle');
    await choisir(fichier);
    expect(await pendantLe(geste, 'documents.importTemplate', { sourcePath: fichier, name: 'Note', methodKey: 'builtin.simple', typeKey: 'document' }, changer)).toMatchObject(refuse);
    expect(await s.app().call('documents.listTemplates', {})).toEqual([]);
  });

  it('données exportées, autre espace ouvert avant : les siennes ne partent pas', async () => {
    const path = join(serveur, 'donnees.json');
    await destination(path);
    expect(await pendantLe('lookAtTarget', 'backup.exportData', { destination: path, plain: true }, changer)).toMatchObject(refuse);
    expect(readdirSync(serveur)).toEqual([]);
  });

  it('espace fermé quand l’export est fini : il est posé, il ne lui manque rien', async () => {
    const path = join(serveur, 'donnees.json');
    await destination(path);
    expect(await pendantLe('depositNew', 'backup.exportData', { destination: path, plain: true }, () => s.invoke('workspace.close'))).toMatchObject({ ok: true });
    expect(JSON.parse(readFileSync(path, 'utf8'))).toBeTruthy();
  });

  it.each(['fetchChosen', 'depositNew'] as const)('verrouillage demandé pendant « %s » : l’espace est dit occupé, puis prêt', async (geste) => {
    const note = join(serveur, 'note.txt');
    if (geste === 'fetchChosen') writeFileSync(note, 'Note');
    await (geste === 'fetchChosen' ? choisir(note) : destination(note));
    const [method, params] = geste === 'fetchChosen' ? ['documents.importFile', { projectId: s.projectId, typeKey: 'document', sourcePath: note, title: 'Note' }] : ['techlog.export', { path: note }];
    const r = await pendantLe(geste, method as string, params, async () => expect(await s.client.lockReadiness()).toBe('busy'));
    expect(r).toMatchObject({ ok: true });
    expect(await s.client.lockReadiness()).toBe('ready');
  });
});

it('fichier d’échange d’une connexion sur un serveur coupé : une autre connexion se crée et se règle sans y toucher', async () => {
  const agenda = (label: string, filePath: string) => ({ projectId: s.projectId, kind: 'calendar', label, filePath, calendar: { calendarName: label, include: { actions: true, milestones: false, meetings: false } } });
  const icone = (path: string) => (writeFileSync(path, 'BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:essai\r\nEND:VCALENDAR\r\n'), path);
  const [loin, ici, puis] = [icone(join(serveur, 'loin.ics')), icone(join(s.root, 'ici.ics')), icone(join(s.root, 'puis.ics'))];
  for (const path of [loin, ici, puis]) await choisir(path);
  expect((await mener('connectors.create', agenda('Loin', loin))).r).toMatchObject({ ok: true });
  Object.assign(partage, { directs: [], directsRefuses: true });
  const { r, directs } = await mener('connectors.create', agenda('Ici', ici));
  expect(r).toMatchObject({ ok: true });
  const { id, rev } = (r as { data: { id: string; rev: number } }).data;
  const regle = await mener('connectors.update', { id, rev, filePath: puis });
  expect(regle.r).toMatchObject({ ok: true });
  // Chemin jamais choisi : cherché parmi les fichiers connus, sur leur texte.
  const refus = await mener('connectors.inspect', { kind: 'calendar', filePath: icone(join(s.root, 'jamais.ics')) });
  expect(refus.r).toMatchObject({ ok: false, error: { code: 'FORBIDDEN' } });
  // Connexion du serveur coupé : son nom se change sans toucher à son fichier.
  const { id: idLoin, rev: revLoin } = (await s.app().call('connectors.list', {})).find((c) => c.label === 'Loin')!;
  const nom = await mener('connectors.update', { id: idLoin, rev: revLoin, label: 'Agenda du service' });
  expect(nom.r).toMatchObject({ ok: true });
  expect([...directs, ...regle.directs, ...refus.directs, ...nom.directs]).toEqual([]);
  // Le même fichier sous un autre nom : il n'appartient qu'à une connexion.
  const raccourci = join(s.root, 'raccourci');
  symlinkSync(serveur, raccourci);
  partage.directsRefuses = false;
  await choisir(join(raccourci, 'loin.ics'));
  expect((await mener('connectors.create', agenda('Double', join(raccourci, 'loin.ics')))).r).toMatchObject({ ok: false, error: { code: 'VALIDATION', details: [{ message: expect.stringContaining('déjà utilisé par la connexion « Agenda du service »') }] } });
});

describe('export vers un serveur', () => {
  it('fichier neuf, puis remplacement confirmé : posé par le programme à part, droits gardés', async () => {
    const path = join(serveur, 'journal.txt');
    await destination(path);
    const premier = await mener('techlog.export', { path });
    expect(premier.r).toMatchObject({ ok: true, data: { path, replaced: false } });
    expect(premier.directs).toEqual([]);
    writeFileSync(path, 'ancien');
    chmodSync(path, 0o640);
    await destination(path);
    expect((await mener('techlog.export', { path })).r).toMatchObject({ ok: false, error: { code: 'CONFLICT', message: expect.stringContaining('« journal.txt » existe déjà') } });
    expect(readFileSync(path, 'utf8')).toBe('ancien');
    const second = await mener('techlog.export', { path, overwrite: true });
    expect(second.r).toMatchObject({ ok: true, data: { path, replaced: true } });
    expect(second.directs).toEqual([]);
    expect(readFileSync(path, 'utf8')).not.toBe('ancien');
    // Windows ne tient de ces droits que la lecture seule.
    expect(statSync(path).mode & 0o777).toBe(process.platform === 'win32' ? 0o666 : 0o640);
    expect(readdirSync(serveur)).toEqual(['journal.txt']);
  });

  it('export chiffré : le Journal donne le nom du fichier, jamais le dossier provisoire du poste', async () => {
    const path = join(serveur, 'donnees.posexport');
    await destination(path);
    expect((await mener('backup.exportData', { destination: path, password: `essai-${randomUUID()}` })).r).toMatchObject({ ok: true, data: { path } });
    const [e] = await s.app().call('history.list', { limit: 1 });
    expect(e).toMatchObject({ action: 'data.exported', data: { fileName: 'donnees.posexport' } });
    expect(JSON.stringify(e)).not.toContain('project-os-passage-');
  });

  it('extension ajoutée au nom choisi : un fichier déjà là sous ce nom n’est jamais remplacé', async () => {
    const path = join(serveur, 'budget');
    const params = { projectId: s.projectId, format: 'xlsx', targetPath: path, overwrite: true };
    await destination(path);
    expect((await mener('finance.exportBudget', params)).r).toMatchObject({ ok: true, data: { path: `${path}.xlsx`, replaced: false } });
    writeFileSync(`${path}.xlsx`, 'à garder');
    await destination(path);
    const { r, directs } = await mener('finance.exportBudget', params);
    expect(r).toMatchObject({ ok: false, error: { code: 'CONFLICT', details: { path: `${path}.xlsx` } } });
    expect(directs).toEqual([]);
    expect(readFileSync(`${path}.xlsx`, 'utf8')).toBe('à garder');
  });

  it('dossier absent, fichier protégé, dossier à cette place : les refus ordinaires', async () => {
    const refus = async (path: string, overwrite = false) => {
      await destination(path);
      const { r, directs } = await mener('techlog.export', { path, overwrite });
      expect(directs).toEqual([]);
      expect(JSON.stringify(r)).not.toContain('project-os-passage-');
      return r.ok ? null : r.error;
    };
    expect(await refus(join(serveur, 'absent', 'j.txt'))).toMatchObject({ code: 'NOT_FOUND', message: `Le dossier de destination n’existe pas : ${join(serveur, 'absent')}` });
    mkdirSync(join(serveur, 'dossier'));
    expect(await refus(join(serveur, 'dossier'))).toMatchObject({ code: 'VALIDATION' });
    const protege = join(serveur, 'protege.txt');
    writeFileSync(protege, 'à garder', { mode: 0o444 });
    expect(await refus(protege, true)).toMatchObject({ code: 'CONFLICT', message: expect.stringContaining('protégé en écriture') });
    expect(readFileSync(protege, 'utf8')).toBe('à garder');
  });

  it('un fichier modifié ou apparu pendant l’export n’est jamais remplacé', async () => {
    const path = join(serveur, 'journal.txt');
    writeFileSync(path, 'vu');
    await destination(path);
    muet.muetSi = (geste) => (geste === 'putBack' && writeFileSync(path, 'modifié entre-temps'), false);
    expect((await mener('techlog.export', { path, overwrite: true })).r).toMatchObject({ ok: false, error: { code: 'CONFLICT' } });
    expect(readFileSync(path, 'utf8')).toBe('modifié entre-temps');
    const neuf = join(serveur, 'neuf.txt');
    await destination(neuf);
    muet.muetSi = (geste) => (geste === 'depositNew' && writeFileSync(neuf, 'apparu'), false);
    expect((await mener('techlog.export', { path: neuf })).r).toMatchObject({ ok: false, error: { code: 'CONFLICT' } });
    expect(readFileSync(neuf, 'utf8')).toBe('apparu');
    expect(readdirSync(serveur).sort()).toEqual(['journal.txt', 'neuf.txt']);
  });

  it('coupé au moment de poser : l’ancien fichier reste, l’accord n’est pas consommé, l’essai suivant réussit', async () => {
    muet.attenteCourte(150);
    Object.assign(SHARED_FOLDER_RULES, { unreachableForMs: 0 });
    const path = join(serveur, 'journal.txt');
    writeFileSync(path, 'ancien');
    await destination(path);
    muet.muetA = 'putBack';
    expect((await mener('techlog.export', { path, overwrite: true })).r).toMatchObject({ ok: false, error: { details: { reason: 'notReachable' } } });
    expect(readFileSync(path, 'utf8')).toBe('ancien');
    muet.muetA = null;
    muet.retour();
    expect((await mener('techlog.export', { path, overwrite: true })).r).toMatchObject({ ok: true });
  });

  it('coupé au moment de poser un export déjà inscrit : la réponse dit que le Journal en garde la trace', async () => {
    muet.attenteCourte(150);
    const path = join(serveur, 'donnees.json');
    await destination(path);
    muet.muetA = 'depositNew';
    expect((await mener('backup.exportData', { destination: path, plain: true })).r).toMatchObject({ ok: false, error: { message: expect.stringContaining('Le Journal garde la trace de cet export, qui n’est pas arrivé.') } });
  });

  it('chaque export dit s’il est inscrit au Journal : un nouvel export se range ici', () => {
    const poses = Object.entries(GUARDED_PATH_PARAMS).flatMap(([method, keys]) => (Object.keys(keys).some((key) => wayOf(method, key) === 'deliver') ? [method] : []));
    expect(poses.filter((m) => JOURNALLED.has(m)).sort()).toEqual([...JOURNALLED].sort());
    expect(poses.filter((m) => !JOURNALLED.has(m)).sort()).toMatchInlineSnapshot(`
      [
        "analysis.exportPdf",
        "assistantReading.saveClaudeFile",
        "backup.auditExportCsv",
        "connectors.m365Fetch",
        "connectors.storageFetch",
        "documents.exportBoardPdf",
        "documents.exportDashboard",
        "documents.exportDiagram",
        "documents.exportDiagramPng",
        "documents.exportGanttPdf",
        "documents.exportMethod",
        "documents.exportNative",
        "documents.exportOfficeFile",
        "documents.exportOriginal",
        "documents.exportPdf",
        "documents.exportPlanningPdf",
        "documents.exportPortfolio",
        "documents.exportProjectPlanXml",
        "documents.exportProjectXml",
        "documents.exportRegister",
        "documents.exportSheet",
        "documents.exportTemplateFile",
        "documents.exportTimelinePdf",
        "documents.exportView",
        "finance.exportBudget",
        "guests.exportDoor",
        "imports.exportReport",
        "meetings.exportBriefing",
        "meetings.exportMinutes",
        "myday.exportPage",
        "people.openEverything",
        "portfolio.exportDependenciesVsdx",
        "projectfile.build",
        "report.exportDeck",
        "report.exportPdf",
        "report.exportWord",
        "retention.exportRegister",
        "sitelog.exportSheet",
        "survey.exportForm",
        "survey.exportResponses",
        "survey.exportResults",
        "survey.writeResponseFile",
        "techlog.export",
        "visits.exportSheet",
      ]
    `);
  });

  it('dossier du serveur qui mène à l’Espace de travail : refusé, rien n’y est écrit', async () => {
    const espace = join(s.root, 'workspaces', 'Essai');
    symlinkSync(espace, join(serveur, 'retour'));
    const path = join(serveur, 'retour', 'journal.txt');
    await destination(path);
    expect((await mener('techlog.export', { path })).r).toMatchObject({ ok: false, error: { code: 'VALIDATION' } });
    expect(existsSync(join(espace, 'journal.txt'))).toBe(false);
    rmSync(join(serveur, 'retour'));
  });
});
