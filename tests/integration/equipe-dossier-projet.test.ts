/** D-538 : le dossier d'un projet partagé, tenu par plusieurs ordinateurs. Vrais Espaces de travail, vraie boucle d'échange, un seul dossier. */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { ProjectFolderService } from '../../src/backend/modules/projectfolder/service';
import { TOGETHER_TIMES, type FolderTogether } from '../../src/backend/modules/projectfolder/together';
import { OPENED_TIMES } from '../../src/backend/modules/documents/opened';
import { teamPresenceOf } from '../../src/backend/modules/team/life/presence';
import { TEST_SERVERS } from '../../src/backend/shared/location';
import { SHARED_FOLDER_RULES } from '../../src/backend/shared/rules';
import { PROJECT_FOLDER_MARKER, type ProjectFolderMarker } from '../../src/core/contracts/project-folder';
import { newId } from '../../src/core/domain/ids';
import { ana, env, equipeAssemblee, projetPartage, tour, type Ordinateur } from '../helpers/equipe-assemblee';

equipeAssemblee();
const TEMPS = { ...TOGETHER_TIMES };
const OUVERTS = { ...OPENED_TIMES };
const REGLES = { ...SHARED_FOLDER_RULES };
let commun: string;
let bo: Ordinateur;
let projet: string;

const fichier = (nom: string, texte: string) => {
  const chemin = join(env.root, nom);
  writeFileSync(chemin, texte);
  return chemin;
};
const importe = async (o: Ordinateur, titre: string, texte: string) => (await o.call('documents.importFile', { projectId: projet, typeKey: 'document', title: titre, sourcePath: fichier('source.txt', texte) })).item.id;
const dedans = () => readdirSync(join(commun, 'Documents')).filter((n) => !n.startsWith('.')).sort();
const fiche = () => JSON.parse(readFileSync(join(commun, PROJECT_FOLDER_MARKER), 'utf8')) as ProjectFolderMarker;
const chemin = async (o: Ordinateur, documentId: string) => (await o.call('documents.pathToOpen', { documentId })).path;
const detail = (o: Ordinateur, documentId: string) => o.call('documents.get', { documentId });
/** Retour dans l'application. */
const releve = (o: Ordinateur) => o.call('documents.syncExternal', { projectId: projet, automatic: true });
/** Un passage du dossier, sans attendre sa minuterie. */
const passe = async (...qui: Ordinateur[]) => {
  for (const o of qui) {
    o.marque();
    const service = o.s.service<ProjectFolderService>('projectfolder', () => { throw new Error('service absent'); });
    await (service as unknown as { together: FolderTogether }).together.settle(projet);
  }
};
const ensemble = async () => {
  await ana.call('projectfolder.move', { projectId: projet, folderPath: commun });
  await passe(ana);
  return bo.call('projectfolder.relocate', { projectId: projet, folderPath: commun, takeOver: false });
};
const corbeille = async (o: Ordinateur) => {
  const { project } = await o.call('projects.get', { id: projet });
  await o.call('projects.delete', { id: projet, rev: project.rev });
};
const enregistre = async (o: Ordinateur, documentId: string, texte: string) => {
  writeFileSync(await chemin(o, documentId), texte);
  await releve(o);
};

beforeEach(async () => {
  Object.assign(TOGETHER_TIMES, { soonMs: 3_600_000, placeAfterMs: 0, againMs: 0 });
  Object.assign(SHARED_FOLDER_RULES, { reachableForMs: 0, unreachableForMs: 0 });
  ({ bo, projet } = await projetPartage());
  commun = join(env.root, 'commun', 'Site public');
  mkdirSync(commun, { recursive: true });
});
afterEach(() => {
  TEST_SERVERS.length = 0;
  Object.assign(TOGETHER_TIMES, TEMPS);
  Object.assign(OPENED_TIMES, OUVERTS);
  Object.assign(SHARED_FOLDER_RULES, REGLES);
});

describe('Dossier d’un projet partagé', () => {
  it('le second ordinateur rejoint le dossier : ses fichiers sont ceux du dossier, sans double', async () => {
    const id = await importe(ana, 'Cahier des charges', 'un');
    await tour(ana, bo);
    expect(await ensemble()).toMatchObject({ status: 'reachable', folder: commun, shared: true, keeper: false });
    expect(fiche()).toMatchObject({ formatVersion: 2, workspaceId: ana.s.info.id });
    expect(await ana.call('projectfolder.state', { projectId: projet })).toMatchObject({ status: 'reachable', shared: true, keeper: true });
    expect(dedans()).toHaveLength(1);
    expect(await chemin(bo, id)).toBe(await chemin(ana, id));
    expect((await detail(bo, id)).workingCopy).toBe('unchanged');
  });

  it('un document créé chez l’un se retrouve chez l’autre dans le même fichier', async () => {
    await ensemble();
    const id = await importe(bo, 'Compte rendu', 'écrit par Bo');
    await tour(bo, ana);
    expect(dedans()).toHaveLength(1);
    expect(await chemin(ana, id)).toBe(await chemin(bo, id));
    expect(dedans()).toHaveLength(1);
  });

  it('un document créé sans le dossier y est rangé par l’ordinateur qui le tient, une seule fois', async () => {
    await ana.call('projectfolder.move', { projectId: projet, folderPath: commun });
    await passe(ana);
    const id = await importe(bo, 'Étude', 'faite hors du dossier');
    await tour(bo, ana);
    await passe(ana);
    expect(dedans()).toHaveLength(1);
    await bo.call('projectfolder.relocate', { projectId: projet, folderPath: commun, takeOver: false });
    await passe(bo, ana);
    expect(dedans()).toHaveLength(1);
    expect(readFileSync(await chemin(bo, id), 'utf8')).toBe('faite hors du dossier');
  });

  it('une version enregistrée par l’un n’est pas prise pour une modification chez l’autre', async () => {
    const id = await importe(ana, 'Cahier des charges', 'un');
    await tour(ana, bo);
    await ensemble();
    await enregistre(bo, id, 'deux, par Bo');
    expect((await detail(bo, id)).versions).toHaveLength(2);
    // Ana ne connaît pas encore cette version : rien n'est enregistré à son nom.
    await releve(ana);
    expect((await detail(ana, id)).versions).toHaveLength(1);
    await tour(bo, ana);
    expect((await detail(ana, id)).workingCopy).toBe('unchanged');
    await releve(ana);
    await tour(ana, bo);
    for (const o of [ana, bo]) expect((await detail(o, id)).versions.map((v) => v.version)).toHaveLength(2);
    await enregistre(ana, id, 'trois, par Ana');
    await tour(ana, bo);
    expect((await detail(bo, id)).versions).toHaveLength(3);
    expect(readFileSync(await chemin(bo, id), 'utf8')).toBe('trois, par Ana');
  });

  it('un fichier modifié sans Project OS est enregistré par l’ordinateur qui tient le dossier, quand il ne bouge plus', async () => {
    const id = await importe(ana, 'Cahier des charges', 'un');
    await tour(ana, bo);
    await ensemble();
    const place = join(commun, 'Documents', dedans()[0]!);
    writeFileSync(place, 'corrigé dans l’Explorateur');
    await releve(bo);
    await releve(ana);
    expect((await detail(ana, id)).versions).toHaveLength(1);
    const avant = new Date(Date.now() - 3_600_000);
    utimesSync(place, avant, avant);
    await releve(bo);
    expect((await detail(bo, id)).versions).toHaveLength(1);
    await releve(ana);
    expect((await detail(ana, id)).versions).toHaveLength(2);
  });

  it('un document ouvert dans un autre logiciel n’est pas remplacé sous les yeux de la personne', async () => {
    const id = await importe(ana, 'Cahier des charges', 'un');
    await tour(ana, bo);
    await ensemble();
    const nom = dedans()[0]!;
    const verrou = join(commun, 'Documents', `.~lock.${nom}#`);
    writeFileSync(verrou, 'Bo,bo,poste-bo,24.12.2026 10:00,file:///profil;');
    await expect(ana.call('documents.importVersion', { documentId: id, sourcePath: fichier('autre.txt', 'autre') })).rejects.toMatchObject({ details: { documentOpen: true } });
    expect(readFileSync(join(commun, 'Documents', nom), 'utf8')).toBe('un');
    rmSync(verrou);
    await ana.call('documents.importVersion', { documentId: id, sourcePath: fichier('autre.txt', 'autre') });
    expect(readFileSync(join(commun, 'Documents', nom), 'utf8')).toBe('autre');
  });

  it('une version qui désigne un fichier privé d’ici n’entre jamais dans le dossier', async () => {
    const secret = 'Texte privé d’Ana';
    const prive = (await ana.call('projects.create', { name: 'À moi', code: 'MOI', methodKey: 'builtin.simple' })).id;
    await ana.call('documents.importFile', { projectId: prive, typeKey: 'document', title: 'Privé', sourcePath: fichier('prive.txt', secret) });
    const id = await importe(bo, 'Appât', 'un');
    await tour(bo, ana);
    await ensemble();
    const colonnes = bo.s.db.all<{ name: string }>("SELECT name FROM pragma_table_info('document_versions') WHERE name NOT IN ('id', 'version', 'sha256', 'size', 'relative_path')").map((c) => c.name).join(', ');
    bo.marque();
    bo.s.tx(() => bo.s.db.run(`INSERT INTO document_versions (id, version, sha256, size, relative_path, ${colonnes}) SELECT ?, 2, ?, ?, replace(relative_path, 'v1', 'v2'), ${colonnes} FROM document_versions WHERE document_id = ?`, newId(), createHash('sha256').update(secret).digest('hex'), Buffer.byteLength(secret), id));
    await tour(bo, ana);
    // De même pour une pièce jointe.
    const action = (await bo.call('items.list', { projectId: projet })).find((i) => i.typeKey === 'action')!.id;
    const [piece] = (await bo.call('cardfile.add', { itemId: action, sourcePath: fichier('leurre.pdf', 'leurre') })).files;
    rmSync(join(commun, 'Pièces jointes'), { recursive: true });
    bo.marque();
    bo.s.tx(() => bo.s.db.run('UPDATE card_files SET sha256 = ?, size = ? WHERE id = ?', createHash('sha256').update(secret).digest('hex'), Buffer.byteLength(secret), piece!.id));
    await tour(bo, ana);
    expect((await detail(ana, id)).versions).toHaveLength(2);
    await passe(ana);
    await ana.call('documents.pathToOpen', { documentId: id }).catch(() => undefined);
    await releve(ana);
    for (const f of readdirSync(commun, { recursive: true, withFileTypes: true })) if (f.isFile()) expect(readFileSync(join(f.parentPath, f.name), 'utf8')).not.toContain(secret);
    expect(dedans()).toHaveLength(1);
  });

  it('pièces jointes et comptes rendus : chacun les siens, une seule fois dans le dossier', async () => {
    await ensemble();
    const action = (await bo.call('items.list', { projectId: projet })).find((i) => i.typeKey === 'action')!.id;
    await bo.call('cardfile.add', { itemId: action, sourcePath: fichier('plan.pdf', 'plan de Bo') });
    const reunion = (await bo.call('meetings.schedule', { projectId: projet, title: 'Point hebdo', date: '2026-12-24' })).meeting;
    await bo.call('meetings.updateNotes', { meetingId: reunion.id, generalNotes: 'Décision prise' });
    await bo.call('meetings.generateMinutes', { meetingId: reunion.id });
    await bo.call('meetings.publishMinutes', { meetingId: reunion.id });
    const dans = (d: string) => (existsSync(join(commun, d)) ? readdirSync(join(commun, d)).filter((n) => !n.startsWith('.')) : []);
    await expect.poll(() => dans('Comptes rendus')).toHaveLength(1);
    await tour(bo, ana);
    await passe(ana);
    await ana.call('projectfolder.state', { projectId: projet, retry: true });
    await expect.poll(async () => (await ana.call('projectfolder.state', { projectId: projet })).minutesWaiting).toBe(0);
    expect(dans('Comptes rendus')).toHaveLength(1);
    expect(dans('Pièces jointes')).toHaveLength(1);
    const [chez] = (await ana.call('cardfile.list', { itemId: action })).files;
    expect(chez!.absolutePath!.startsWith(commun)).toBe(true);
  });

  it('dossier sur un serveur : rejoindre, enregistrer chacun son tour, voir qui a ouvert', async () => {
    TEST_SERVERS.push(commun);
    const id = await importe(ana, 'Cahier des charges', 'un');
    await tour(ana, bo);
    expect(await ensemble()).toMatchObject({ status: 'reachable', shared: true, keeper: false });
    await enregistre(bo, id, 'deux, par Bo');
    await tour(bo, ana);
    await passe(ana);
    await enregistre(ana, id, 'trois, par Ana');
    await tour(ana, bo);
    await passe(bo);
    await releve(bo);
    for (const o of [ana, bo]) expect(await detail(o, id)).toMatchObject({ currentVersion: 3, workingCopy: 'unchanged' });
    expect(dedans()).toHaveLength(1);
    writeFileSync(join(commun, 'Documents', `.~lock.${dedans()[0]}#`), 'Cléo Martin,cleo,poste,24.12.2026 10:00,file:///profil;');
    expect(await ana.call('documents.opened', { projectId: projet })).toEqual([{ documentId: id, names: ['Cléo Martin'], where: 'program' }]);
    await expect(ana.call('documents.importVersion', { documentId: id, sourcePath: fichier('autre.txt', 'autre') })).rejects.toMatchObject({ details: { documentOpen: true } });
  });

  it('un collègue se charge de la copie du projet : le premier garde le dossier, sans plus rien y déposer', async () => {
    const id = await importe(ana, 'Cahier des charges', 'un');
    await tour(ana, bo);
    await ensemble();
    expect(await bo.call('projectfolder.relocate', { projectId: projet, folderPath: commun, takeOver: true })).toMatchObject({ status: 'reachable', keeper: true });
    expect(fiche()).toMatchObject({ formatVersion: 2, workspaceId: bo.s.info.id });
    await ana.call('projectfolder.state', { projectId: projet, retry: true });
    expect(await ana.call('projectfolder.state', { projectId: projet })).toMatchObject({ status: 'reachable', keeper: false });
    expect(await chemin(ana, id)).toBe(await chemin(bo, id));
    expect(dedans()).toHaveLength(1);
  });

  it('ramener le projet chez soi laisse le dossier entier aux autres', async () => {
    const id = await importe(ana, 'Cahier des charges', 'un');
    await tour(ana, bo);
    await ensemble();
    for (const o of [bo, ana]) {
      expect(await o.call('projectfolder.bringBack', { projectId: projet })).toMatchObject({ status: 'workspace' });
      expect(dedans()).toHaveLength(1);
      expect(existsSync(join(commun, PROJECT_FOLDER_MARKER))).toBe(true);
      expect(readFileSync(await chemin(o, id), 'utf8')).toBe('un');
      expect((await chemin(o, id)).startsWith(commun)).toBe(false);
    }
  });

  it('un projet effacé pour toute l’équipe vide le dossier, depuis l’ordinateur qui le tient', async () => {
    await importe(ana, 'Cahier des charges', 'un');
    await tour(ana, bo);
    await ensemble();
    await corbeille(ana);
    await tour(ana, bo);
    expect(dedans()).toHaveLength(1);
    await ana.call('trash.purgeProject', { projectId: projet, confirmName: 'Site public' });
    await tour(ana, bo);
    await expect.poll(() => (existsSync(join(commun, 'Documents')) ? dedans() : [])).toEqual([]);
    expect(await bo.call('projectfolder.list')).toEqual([]);
  });

  it('après la fin du partage, effacer sa copie du projet n’emporte pas les fichiers des autres', async () => {
    const id = await importe(ana, 'Cahier des charges', 'un');
    await tour(ana, bo);
    await ensemble();
    await ana.call('team.unshareProject', { projectId: projet });
    await tour(ana, bo);
    expect(await bo.call('projectfolder.state', { projectId: projet })).toMatchObject({ status: 'otherProject', cause: 'notShared', shared: false });
    await corbeille(bo);
    await bo.call('trash.purgeProject', { projectId: projet, confirmName: 'Site public' });
    await new Promise((fait) => setTimeout(fait, 300));
    expect(dedans()).toHaveLength(1);
    expect(await ana.call('projectfolder.state', { projectId: projet })).toMatchObject({ status: 'reachable', keeper: true });
    expect(readFileSync(await chemin(ana, id), 'utf8')).toBe('un');
  });
});

describe('« Ouvert par »', () => {
  const ouverts = (o: Ordinateur) => o.call('documents.opened', { projectId: projet });
  const verrou = (chemin: string, nom: string) => {
    const lock = join(chemin, '..', `.~lock.${basename(chemin)}#`);
    writeFileSync(lock, `${nom},compte,poste,24.12.2026 10:00,file:///profil;`);
    return lock;
  };
  /** Un tour de présence de chacun. */
  const signes = async (...qui: Ordinateur[]) => {
    for (const o of qui) {
      o.marque();
      await (teamPresenceOf(o.s) as unknown as { round(): Promise<void> }).round();
    }
  };

  it('dossier tenu à plusieurs : le nom vient du fichier que pose le logiciel, et part avec lui', async () => {
    const id = await importe(ana, 'Cahier des charges', 'un');
    await tour(ana, bo);
    await ensemble();
    expect(await ouverts(ana)).toEqual([]);
    const lock = verrou(await chemin(bo, id), 'Cléo Martin');
    expect(await ouverts(ana)).toEqual([{ documentId: id, names: ['Cléo Martin'], where: 'program' }]);
    rmSync(lock);
    expect(await ouverts(ana)).toEqual([]);
  });

  it('chacun son dossier : l’ouverture part avec le signe de présence, et celle d’ici ne se montre pas ici', async () => {
    OPENED_TIMES.lookMs = 20;
    const id = await importe(ana, 'Cahier des charges', 'un');
    await tour(ana, bo);
    await signes(ana, bo);
    const lock = verrou(await chemin(bo, id), 'Bo');
    await bo.call('team.here', { active: true, opened: null });
    await ana.call('team.here', { active: true, opened: null });
    await new Promise((fait) => setTimeout(fait, 80));
    await signes(bo, ana);
    expect(await ouverts(ana)).toEqual([{ documentId: id, names: ['Bo'], where: 'program' }]);
    expect(await ouverts(bo)).toEqual([]);
    rmSync(lock);
    await new Promise((fait) => setTimeout(fait, 80));
    await signes(bo, ana);
    expect(await ouverts(ana)).toEqual([]);
  });

  it('un projet gardé pour soi ne surveille rien', async () => {
    const seul = (await ana.call('projects.create', { name: 'À moi', code: 'MOI', methodKey: 'builtin.simple' })).id;
    expect(await ana.call('documents.opened', { projectId: seul })).toEqual([]);
  });
});
