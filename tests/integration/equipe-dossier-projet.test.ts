/** D-538 : le dossier d'un projet partagé, tenu par plusieurs ordinateurs. Vrais Espaces de travail, vraie boucle d'échange, un seul dossier. */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as one from '../../src/backend/modules/documents/one';
import { DocumentVersions } from '../../src/backend/modules/documents/service-versions';
import type { ProjectFolderService } from '../../src/backend/modules/projectfolder/service';
import { TOGETHER_TIMES, type FolderTogether } from '../../src/backend/modules/projectfolder/together';
import { OPENED_TIMES } from '../../src/backend/modules/documents/opened';
import { DOCUMENT_TIMES } from '../../src/backend/modules/documents/service-versions';
import { teamPresenceOf } from '../../src/backend/modules/team/life/presence';
import { TEST_SERVERS } from '../../src/backend/shared/location';
import { SHARED_FOLDER_RULES } from '../../src/backend/shared/rules';
import { PROJECT_FOLDER_MARKER, type ProjectFolderMarker } from '../../src/core/contracts/project-folder';
import { newId } from '../../src/core/domain/ids';
import { bringBackLines } from '../../src/renderer/features/projectfolder/texts';
import { ana, env, equipeAssemblee, projetPartage, tour, type Ordinateur } from '../helpers/equipe-assemblee';

equipeAssemblee();
const TEMPS = { ...TOGETHER_TIMES };
const OUVERTS = { ...OPENED_TIMES };
const RETOUR = { ...DOCUMENT_TIMES };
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
const dans = (d: string) => (existsSync(join(commun, d)) ? readdirSync(join(commun, d)).filter((n) => !n.startsWith('.')) : []);
const compteRendu = async (o: Ordinateur) => {
  const reunion = (await o.call('meetings.schedule', { projectId: projet, title: 'Point hebdo', date: '2026-12-24' })).meeting;
  await o.call('meetings.updateNotes', { meetingId: reunion.id, generalNotes: 'Décision prise' });
  await o.call('meetings.generateMinutes', { meetingId: reunion.id });
  await o.call('meetings.publishMinutes', { meetingId: reunion.id });
};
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
const etat = (o: Ordinateur) => o.call('projectfolder.state', { projectId: projet, retry: true });
const reprend = (o: Ordinateur, plus: { takeOver?: boolean; change?: boolean } = {}) => o.call('projectfolder.relocate', { projectId: projet, folderPath: commun, ...plus });
const vieillit = (chemin: string) => utimesSync(chemin, new Date(Date.now() - 3_600_000), new Date(Date.now() - 3_600_000));
const partage = async (texte = 'un') => {
  const id = await importe(ana, 'Cahier des charges', texte);
  await tour(ana, bo);
  await ensemble();
  return id;
};
/** Fichier que pose le logiciel à côté du document ouvert. */
const verrou = (chemin: string, nom: string) => {
  const lock = join(chemin, '..', `.~lock.${basename(chemin)}#`);
  writeFileSync(lock, `${nom},compte,poste,24.12.2026 10:00,file:///profil;`);
  return lock;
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
  Object.assign(DOCUMENT_TIMES, RETOUR);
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
    const colonnes = bo.s.db.all<{ name: string }>("SELECT name FROM pragma_table_info('document_versions') WHERE name NOT IN ('id', 'version', 'sha256', 'size', 'relative_path', 'file_name')").map((c) => c.name).join(', ');
    bo.marque();
    bo.s.tx(() => bo.s.db.run(`INSERT INTO document_versions (id, version, sha256, size, relative_path, file_name, ${colonnes}) SELECT ?, 2, ?, ?, replace(relative_path, '/v1-', '/v2-'), replace(file_name, 'v1-', 'v2-'), ${colonnes} FROM document_versions WHERE document_id = ?`, newId(), createHash('sha256').update(secret).digest('hex'), Buffer.byteLength(secret), id));
    await tour(bo, ana);
    // De même pour une pièce jointe.
    const action = (await bo.call('items.list', { projectId: projet })).find((i) => i.typeKey === 'action')!.id;
    const [piece] = (await bo.call('cardfile.add', { itemId: action, sourcePath: fichier('leurre.pdf', 'leurre') })).files;
    rmSync(join(commun, 'Pièces jointes'), { recursive: true });
    bo.marque();
    const leurre = newId();
    bo.s.tx(() => bo.s.db.run('INSERT INTO card_files (id, item_id, project_id, file_name, relative_path, size, sha256, added_at, added_by) SELECT ?, item_id, project_id, file_name, replace(relative_path, id, ?), ?, ?, added_at, added_by FROM card_files WHERE id = ?', leurre, leurre, Buffer.byteLength(secret), createHash('sha256').update(secret).digest('hex'), piece!.id));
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
    await compteRendu(bo);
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

describe('Dossier partagé : gestes croisés', () => {
  it('une opération en plusieurs étapes n’attend jamais le dossier', async () => {
    await ensemble();
    const id = await importe(bo, 'Compte rendu', 'écrit par Bo');
    await tour(bo, ana);
    ana.marque();
    const debut = (await ana.app.invoke('batch.begin')) as { data: { id: string } };
    const lu = await Promise.race([ana.app.invoke('documents.get', { documentId: id }, { batch: debut.data.id }), new Promise((f) => setTimeout(f, 8_000, 'bloqué'))]);
    ana.app.abortOpenBatch();
    expect(lu).toMatchObject({ ok: true });
  }, 30_000);

  it('texte en cours chez un collègue : personne d’autre ne l’enregistre à son nom', async () => {
    const id = await partage();
    const place = await chemin(ana, id);
    const verrou = join(commun, 'Documents', `.~lock.${basename(place)}#`);
    writeFileSync(verrou, 'Ana,ana,poste,24.12.2026 10:00,file:///profil;');
    await chemin(bo, id);
    writeFileSync(place, 'phrase pas finie');
    vieillit(place);
    await releve(bo);
    await releve(ana);
    expect((await detail(ana, id)).versions).toHaveLength(1);
    writeFileSync(place, 'phrase finie');
    rmSync(verrou);
    await releve(bo);
    expect((await detail(bo, id)).versions).toHaveLength(1);
    await releve(ana);
    await tour(ana, bo);
    const { versions, apart } = await detail(bo, id);
    expect([versions.length, apart ?? null]).toEqual([2, null]);
    // Refermé et enregistré : le document n'est plus tenu pour ouvert d'ici.
    writeFileSync(place, 'retouché plus tard par Bo');
    await releve(ana);
    expect((await detail(ana, id)).versions).toHaveLength(2);
  });

  it('Project OS fermé puis rouvert : le texte reste enregistré par qui l’a écrit', async () => {
    const id = await partage();
    writeFileSync(await chemin(bo, id), 'écrit par Bo');
    await bo.call('workspace.close');
    await bo.demarre(false);
    await releve(bo);
    expect((await detail(bo, id)).versions).toHaveLength(2);
  }, 30_000);

  it('logiciel sans verrou : la version d’un collègue remplacée dans le dossier est signalée', async () => {
    const id = await partage();
    const ouvert = await chemin(bo, id);
    await enregistre(ana, id, 'un, et le paragraphe d’Ana');
    await tour(ana, bo);
    await passe(bo);
    writeFileSync(ouvert, 'un, et le paragraphe de Bo');
    await releve(bo);
    await tour(bo, ana);
    expect((await detail(ana, id)).apart).toHaveLength(1);
  });

  it('chacun son tour, sans échange entre les deux : aucune fausse alerte', async () => {
    const id = await partage();
    await enregistre(ana, id, 'un et deux');
    await enregistre(bo, id, 'un et deux et trois');
    await tour(ana, bo, ana);
    expect((await detail(ana, id)).apart ?? null).toBeNull();
  });

  it('compte rendu effacé ou retouché à la main : jamais remis par celui qui prend le relais', async () => {
    await ana.call('projectfolder.move', { projectId: projet, folderPath: commun });
    await passe(ana);
    await compteRendu(ana);
    await expect.poll(() => dans('Comptes rendus')).toHaveLength(1);
    await tour(ana, bo);
    rmSync(join(commun, 'Comptes rendus', dans('Comptes rendus')[0]!));
    await reprend(bo);
    expect((await reprend(bo, { takeOver: true })).keeper).toBe(true);
    await expect.poll(async () => (await etat(bo)).minutesWaiting).toBe(0);
    await compteRendu(ana);
    await expect.poll(() => dans('Comptes rendus')).toHaveLength(1);
    writeFileSync(join(commun, 'Comptes rendus', dans('Comptes rendus')[0]!), 'retouché par Ana');
    await tour(ana, bo);
    await expect.poll(async () => (await etat(bo)).minutesWaiting).toBe(0);
    expect(dans('Comptes rendus')).toHaveLength(1);
  });

  it('compte rendu d’un collègue : laissé à son auteur, puis écrit s’il ne vient pas', async () => {
    await ana.call('projectfolder.move', { projectId: projet, folderPath: commun });
    await passe(ana);
    TOGETHER_TIMES.placeAfterMs = 1_500;
    await compteRendu(bo);
    await tour(bo, ana);
    await etat(ana);
    expect(dans('Comptes rendus')).toEqual([]);
    await expect.poll(() => dans('Comptes rendus'), { timeout: 8_000 }).toHaveLength(1);
  }, 20_000);

  it('passer de son dossier à celui d’un collègue se confirme', async () => {
    const id = await importe(ana, 'Cahier des charges', 'un');
    await tour(ana, bo);
    const autre = join(env.root, 'commun', 'Dossier de Bo');
    mkdirSync(autre);
    await ana.call('projectfolder.move', { projectId: projet, folderPath: commun });
    await passe(ana);
    await bo.call('projectfolder.move', { projectId: projet, folderPath: autre });
    await passe(bo);
    await expect(reprend(bo)).rejects.toMatchObject({ code: 'CONFLICT', details: { reason: 'colleagueFolder' } });
    expect((await etat(bo)).folder).toContain('Dossier de Bo');
    writeFileSync(await chemin(bo, id), 'travail de Bo');
    await expect(reprend(bo, { change: true })).rejects.toBeInstanceOf(Error);
    await releve(bo);
    const apres = await reprend(bo, { change: true });
    expect([apres.folder?.endsWith('Site public'), apres.keeper]).toEqual([true, false]);
    expect(await chemin(bo, id)).toBe(join(commun, 'Documents', dedans()[0]!));
    expect(dedans()).toHaveLength(1);
    expect(readdirSync(join(autre, 'Documents')).filter((n) => !n.startsWith('.'))).toHaveLength(1);
    expect((await detail(bo, id)).versions).toHaveLength(2);
  });

  it('fiche remise par un collègue : c’est lui qui garde la copie du projet', async () => {
    await ensemble();
    rmSync(join(commun, PROJECT_FOLDER_MARKER));
    await bo.call('projectfolder.restoreMarker', { projectId: projet });
    await etat(ana);
    await passe(bo, ana);
    expect([(await etat(ana)).keeper, (await etat(bo)).keeper, fiche().workspaceId]).toEqual([false, true, bo.s.info.id]);
  });

  it('qui ne fait que lire les documents ne prend pas le relais', async () => {
    await partage();
    const lecture = (await ana.equipe()).profiles.find((p) => p.name === 'Lecture')!;
    const { members } = await ana.equipe();
    const deBo = members.find((m) => m.name === 'Bo')!;
    await ana.call('team.setAccess', { projectId: projet, memberId: deBo.id, access: { kind: 'profile', profileId: lecture.id } });
    await tour(ana, bo, ana);
    await expect(reprend(bo, { takeOver: true })).rejects.toMatchObject({ code: 'CONFLICT' });
    expect((await etat(ana)).keeper).toBe(true);
    rmSync(join(commun, PROJECT_FOLDER_MARKER));
    await expect(bo.call('projectfolder.restoreMarker', { projectId: projet })).rejects.toMatchObject({ code: 'CONFLICT' });
    expect(existsSync(join(commun, PROJECT_FOLDER_MARKER))).toBe(false);
  });

  it('ni ne donne le premier son dossier au projet', async () => {
    await tour(ana, bo);
    const { profiles, members } = await ana.equipe();
    const lecture = profiles.find((p) => p.name === 'Lecture')!;
    await ana.call('team.setAccess', { projectId: projet, memberId: members.find((m) => m.name === 'Bo')!.id, access: { kind: 'profile', profileId: lecture.id } });
    await tour(ana, bo, ana);
    await expect(bo.call('projectfolder.move', { projectId: projet, folderPath: commun })).rejects.toMatchObject({ code: expect.stringMatching(/CONFLICT|FORBIDDEN/) });
    expect(readdirSync(commun)).toEqual([]);
  });

  it('document seulement lu : le texte d’un collègue reste enregistré par lui', async () => {
    const id = await partage();
    const place = await chemin(ana, id);
    const verrou = join(commun, 'Documents', `.~lock.${basename(place)}#`);
    writeFileSync(verrou, 'Ana,ana,poste,24.12.2026 10:00,file:///profil;');
    // Le logiciel d'Ana est vu ouvert, puis refermé sans changement.
    await releve(ana);
    rmSync(verrou);
    await releve(ana);
    await chemin(bo, id);
    writeFileSync(place, 'écrit par Bo');
    await releve(ana);
    expect((await detail(ana, id)).versions).toHaveLength(1);
    await releve(bo);
    expect((await detail(bo, id)).versions).toHaveLength(2);
  });

  it('texte d’un collègue pas encore enregistré : l’ouvrir ne le prend pas à son nom', async () => {
    const id = await partage();
    writeFileSync(await chemin(bo, id), 'écrit par Bo');
    await chemin(ana, id);
    ana.s.db.run('UPDATE document_openings SET opened_at = ?', new Date(Date.now() - 3_600_000).toISOString());
    await releve(ana);
    expect((await detail(ana, id)).versions).toHaveLength(1);
  });

  it('texte rouvert avant d’être enregistré : il reste à son auteur', async () => {
    const id = await partage();
    await enregistre(ana, id, 'deux, par Ana');
    writeFileSync(await chemin(bo, id), 'trois, par Bo');
    await releve(bo);
    await chemin(bo, id);
    await tour(ana, bo);
    await releve(bo);
    const { versions, apart } = await detail(bo, id);
    expect([versions.length, apart ?? null]).toEqual([3, null]);
  });

  it('relevé demandé : la phrase en cours d’un collègue attend', async () => {
    const id = await partage();
    const place = await chemin(ana, id);
    writeFileSync(join(commun, 'Documents', `.~lock.${basename(place)}#`), 'Ana,ana,poste,24.12.2026 10:00,file:///profil;');
    writeFileSync(place, 'phrase pas finie');
    // Un autre document, fermé, est relevé quand même.
    const autre = await importe(bo, 'Annexe', 'annexe');
    writeFileSync(await chemin(bo, autre), 'annexe corrigée');
    for (const demande of [{ projectId: projet }, { documentId: id }]) await expect(bo.call('documents.syncExternal', demande)).rejects.toThrow(/ouvert dans un autre logiciel/);
    expect((await detail(bo, autre)).versions).toHaveLength(2);
    expect((await detail(bo, id)).versions).toHaveLength(1);
    await ana.call('documents.syncExternal', { projectId: projet });
    expect((await detail(ana, id)).versions).toHaveLength(2);
  });

  /** Ana choisit un dossier, et la copie s'arrête au second document, introuvable. Rend de quoi le remettre. */
  const choixCoupe = async () => {
    const premier = await importe(ana, 'Premier', 'premier');
    const second = await importe(ana, 'Second', 'second');
    await tour(ana, bo);
    const copie = await chemin(ana, second);
    const textes = readdirSync(ana.espace, { recursive: true, withFileTypes: true }).filter((f) => f.isFile() && (f.parentPath.endsWith('.contents') || f.parentPath.includes(second))).map((f) => join(f.parentPath, f.name));
    const gardes = textes.map((f) => [f, readFileSync(f)] as const);
    for (const f of textes) rmSync(f);
    rmSync(copie, { force: true });
    await expect(ana.call('projectfolder.move', { projectId: projet, folderPath: commun })).rejects.toBeInstanceOf(Error);
    return { premier, remet: () => gardes.forEach(([f, octets]) => writeFileSync(f, octets)) };
  };

  it('premier choix d’un dossier annulé : rien n’y reste, le choisir de nouveau ne fait pas de double', async () => {
    const { remet } = await choixCoupe();
    await ana.call('projectfolder.cancel', { projectId: projet });
    expect(existsSync(join(commun, 'Documents')) ? dedans() : []).toEqual([]);
    remet();
    await ana.call('projectfolder.move', { projectId: projet, folderPath: commun });
    expect(dedans()).toHaveLength(2);
  });

  it('premier choix pas fini : un collègue ne s’y rattache qu’une fois les fichiers rangés', async () => {
    const { premier, remet } = await choixCoupe();
    await expect(reprend(bo)).rejects.toThrow(/pas encore ouvert à l’équipe/);
    await ana.call('projectfolder.cancel', { projectId: projet });
    expect(existsSync(join(commun, PROJECT_FOLDER_MARKER))).toBe(false);
    remet();
    expect(await ana.call('projectfolder.move', { projectId: projet, folderPath: commun })).toMatchObject({ shared: true, keeper: true, teamFolder: true });
    expect(await reprend(bo)).toMatchObject({ status: 'reachable', keeper: false });
    expect(dedans()).toHaveLength(2);
    expect(await chemin(bo, premier)).toBe(await chemin(ana, premier));
  });

  it('premier choix annulé après la reprise du dossier par un collègue : ses fichiers restent', async () => {
    const { premier } = await choixCoupe();
    await reprend(bo, { takeOver: true });
    const avant = dedans();
    await ana.call('projectfolder.cancel', { projectId: projet });
    expect([dedans(), fiche().workspaceId]).toEqual([avant, bo.s.info.id]);
    expect(readFileSync(await chemin(bo, premier), 'utf8')).toBe('premier');
  });

  it('partage arrêté : ramener le projet laisse le dossier entier, et l’écran le dit avant', async () => {
    const id = await partage();
    await compteRendu(ana);
    await expect.poll(() => dans('Comptes rendus')).toHaveLength(1);
    await ana.call('team.unshareProject', { projectId: projet });
    await tour(ana, bo);
    const avant = await etat(ana);
    expect(avant).toMatchObject({ shared: false, keeper: true, teamFolder: true });
    expect(bringBackLines(avant).join(' ')).toContain('Rien n’est retiré du dossier');
    await ana.call('projectfolder.bringBack', { projectId: projet });
    expect(dedans()).toHaveLength(1);
    expect(existsSync(join(commun, PROJECT_FOLDER_MARKER))).toBe(true);
    expect((await chemin(ana, id)).startsWith(commun)).toBe(false);
    // Le même dossier choisi de nouveau est repris, sans double.
    expect((await reprend(ana)).status).toBe('reachable');
    expect((await etat(ana)).minutesWaiting).toBe(0);
    expect([dedans().length, dans('Comptes rendus').length]).toEqual([1, 1]);
  });

  it('dossier choisi de nouveau après une version faite chez soi : l’ancien fichier ne reprend pas la main', async () => {
    const id = await partage();
    await ana.call('team.unshareProject', { projectId: projet });
    await tour(ana, bo);
    await ana.call('projectfolder.bringBack', { projectId: projet });
    await enregistre(ana, id, 'deux');
    await reprend(ana);
    expect((await detail(ana, id)).workingCopy).toBe('unchanged');
    await releve(ana);
    expect((await detail(ana, id)).versions).toHaveLength(2);
    const place = await chemin(ana, id);
    expect([place.startsWith(commun), readFileSync(place, 'utf8'), dedans().length]).toEqual([true, 'deux', 1]);
  });

  it('même dossier, encore ouvert chez un ancien collègue : son fichier n’est pas remplacé, et sa suite est signalée', async () => {
    const id = await partage();
    await ana.call('team.unshareProject', { projectId: projet });
    await tour(ana, bo);
    await ana.call('projectfolder.bringBack', { projectId: projet });
    await enregistre(ana, id, 'deux');
    await reprend(ana);
    await releve(ana);
    const place = join(commun, 'Documents', dedans()[0]!);
    const lock = verrou(place, 'Bo');
    expect(await chemin(ana, id)).toBe(place);
    expect(readFileSync(place, 'utf8')).toBe('un');
    writeFileSync(place, 'un, suite de Bo');
    rmSync(lock);
    await releve(ana);
    const vu = await detail(ana, id);
    expect(vu.versions).toHaveLength(3);
    expect(vu.apart).toBeDefined();
  });

  it('archiver attend que le collègue ait fini d’écrire', async () => {
    const id = await partage();
    const place = await chemin(bo, id);
    verrou(place, 'Bo');
    writeFileSync(place, 'phrase en cours de Bo');
    await expect(ana.call('documents.setArchived', { documentId: id, archived: true } as never)).rejects.toThrow(/ouvert dans un autre logiciel/);
    expect((await detail(ana, id)).versions).toHaveLength(1);
  });

  it('document lu, puis ordinateur éteint : la version du collègue, en chemin, n’est pas reprise au nom du lecteur', async () => {
    const id = await partage();
    const place = await chemin(ana, id);
    const lock = verrou(place, 'Ana');
    await releve(ana);
    await ana.call('workspace.close');
    rmSync(lock);
    await enregistre(bo, id, 'écrit par Bo');
    await tour(bo);
    await ana.demarre(false);
    // L'ouvrir tout de suite n'en fait pas son texte.
    await chemin(ana, id);
    await releve(ana);
    expect((await detail(ana, id)).versions).toHaveLength(1);
    await tour(ana);
    await releve(ana);
    expect((await detail(ana, id)).versions.map((v) => v.createdBy)).toEqual(['Ana', 'Bo']);
  }, 30_000);

  it('projet jamais partagé : ramené, son dossier est vidé, et l’écran le dit avant', async () => {
    const seul = (await ana.call('projects.create', { name: 'À moi', code: 'MOI', methodKey: 'builtin.simple' })).id;
    await ana.call('documents.importFile', { projectId: seul, typeKey: 'document', title: 'Note', sourcePath: fichier('note.txt', 'note') });
    const avant = await ana.call('projectfolder.move', { projectId: seul, folderPath: commun });
    expect(avant).toMatchObject({ shared: false, keeper: true, teamFolder: false });
    expect(bringBackLines(avant).join(' ')).toContain('puis retirés du dossier');
    await ana.call('projectfolder.bringBack', { projectId: seul });
    expect(readdirSync(commun)).toEqual([]);
  });

  it('le passage lancé par un geste sur un document va au bout', async () => {
    const id = await partage();
    await enregistre(bo, id, 'deux, par Bo');
    rmSync(join(commun, 'Documents', dedans()[0]!));
    writeFileSync(join(commun, 'Documents', 'DOC-1 Cahier des charges.txt'), 'un');
    await tour(bo, ana);
    TOGETHER_TIMES.soonMs = 50;
    await importe(ana, 'Autre', 'autre');
    await expect.poll(() => readFileSync(join(commun, 'Documents', 'DOC-1 Cahier des charges.txt'), 'utf8'), { timeout: 8_000 }).toBe('deux, par Bo');
  }, 20_000);
});

describe('Dossier partagé : document ouvert, puis rouvert', () => {
  const HEURE = 3_600_000;
  const JOUR = 24 * HEURE;
  /** Du temps passe depuis l'ouverture du document chez cette personne. */
  const plusTard = (o: Ordinateur, ms: number) => {
    DOCUMENT_TIMES.backMs = 0;
    for (const r of o.s.db.all<{ id: string; at: string }>('SELECT document_id AS id, opened_at AS at FROM document_openings')) {
      o.s.db.run('UPDATE document_openings SET opened_at = ? WHERE document_id = ?', new Date(Date.parse(r.at) - ms).toISOString(), r.id);
    }
  };
  /** Qui a enregistré ce texte, vu de chez cette personne. */
  const auteurs = async (o: Ordinateur, id: string, texte: string) => (await detail(o, id)).versions.filter((v) => v.sha256 === createHash('sha256').update(texte).digest('hex')).map((v) => v.createdBy);

  it('texte d’un collègue rouvert avant d’arriver : enregistré une fois, par son auteur', async () => {
    const id = await partage();
    await chemin(bo, id);
    writeFileSync(await chemin(ana, id), 'écrit par Ana');
    await chemin(bo, id);
    await releve(bo);
    expect((await detail(bo, id)).versions).toHaveLength(1);
    await releve(ana);
    await tour(ana, bo);
    expect(await auteurs(bo, id, 'écrit par Ana')).toEqual(['Ana']);
    expect((await detail(bo, id)).versions).toHaveLength(2);
  });

  it('suite d’un texte pas encore arrivé, rouvert entre-temps : aucune fausse alerte', async () => {
    const id = await partage();
    await enregistre(ana, id, 'un et deux');
    await chemin(bo, id);
    await enregistre(ana, id, 'un, deux et trois');
    writeFileSync(await chemin(bo, id), 'un, deux, trois et quatre');
    await tour(ana, bo);
    await releve(bo);
    await tour(bo, ana);
    const { versions, apart } = await detail(ana, id);
    expect([versions.length, apart ?? null]).toEqual([4, null]);
    expect(await auteurs(ana, id, 'un, deux, trois et quatre')).toEqual(['Bo']);
  });

  it.each([false, true])('rouvert le septième jour : le délai repart (logiciel vu : %s)', async (vu) => {
    const id = await partage();
    const place = await chemin(bo, id);
    if (vu) {
      const lock = verrou(place, 'Bo');
      await releve(bo);
      rmSync(lock);
    }
    plusTard(bo, 7 * JOUR - HEURE);
    writeFileSync(place, 'début, par Bo');
    await chemin(bo, id);
    plusTard(bo, 2 * HEURE);
    writeFileSync(place, 'début et fin, par Bo');
    await releve(bo);
    expect(await auteurs(bo, id, 'début et fin, par Bo')).toEqual(['Bo']);
  });

  it('rouvert après un logiciel refermé : la suite reste à son auteur', async () => {
    const id = await partage();
    await enregistre(ana, id, 'deux, par Ana');
    const place = await chemin(bo, id);
    const premier = verrou(place, 'Bo');
    await releve(bo);
    writeFileSync(place, 'trois, par Bo');
    rmSync(premier);
    await releve(bo);
    await chemin(bo, id);
    await tour(ana, bo);
    await releve(bo);
    const second = verrou(place, 'Bo');
    writeFileSync(place, 'trois et quatre, par Bo');
    rmSync(second);
    await releve(bo);
    expect(await auteurs(bo, id, 'trois, par Bo')).toEqual(['Bo']);
    expect(await auteurs(bo, id, 'trois et quatre, par Bo')).toEqual(['Bo']);
    expect((await detail(bo, id)).apart ?? null).toBeNull();
  });

  it('logiciel resté ouvert plus de sept jours : le texte reste à son auteur', async () => {
    const id = await partage();
    const place = await chemin(bo, id);
    const lock = verrou(place, 'Bo');
    await releve(bo);
    plusTard(bo, 8 * JOUR);
    await releve(bo);
    writeFileSync(place, 'écrit par Bo');
    rmSync(lock);
    await releve(bo);
    expect(await auteurs(bo, id, 'écrit par Bo')).toEqual(['Bo']);
  });

  it('document OneNote : un relevé demandé laisse la phrase en cours d’un collègue, et le dit', async () => {
    const lecteur = vi.spyOn(one, 'readOne').mockImplementation(async (source) => ({ content: { ...source, text: source.bytes.toString(), note: null }, paragraphs: [source.bytes.toString()], one: { fidelity: 'F1', pages: [], losses: [] } }) as never);
    try {
      const id = (await ana.call('documents.importFile', { projectId: projet, typeKey: 'document', title: 'Carnet', sourcePath: fichier('source.one', 'un') })).item.id;
      await tour(ana, bo);
      await ensemble();
      const place = await chemin(ana, id);
      const lock = verrou(place, 'Ana');
      writeFileSync(place, 'phrase pas finie');
      for (const demande of [{ projectId: projet }, { documentId: id }]) await expect(bo.call('documents.syncExternal', demande)).rejects.toThrow(/ouvert dans un autre logiciel/);
      expect((await detail(bo, id)).versions).toHaveLength(1);
      // Refermé et enregistré par Ana : le document n'est plus tenu pour ouvert de chez elle.
      await releve(ana);
      rmSync(lock);
      await releve(ana);
      expect((await detail(ana, id)).versions).toHaveLength(2);
      writeFileSync(place, 'retouché plus tard par Bo');
      await releve(ana);
      expect((await detail(ana, id)).versions).toHaveLength(2);
    } finally {
      lecteur.mockRestore();
    }
  });

  it('dossier qui ne répond plus juste après l’enregistrement : la version reste', async () => {
    const id = await partage();
    writeFileSync(await chemin(bo, id), 'écrit par Bo');
    const regard = vi.spyOn(DocumentVersions.prototype, 'isOpenInProgram').mockImplementation(() => { throw new Error('dossier muet'); });
    try {
      await releve(bo);
    } finally {
      regard.mockRestore();
    }
    expect(await auteurs(bo, id, 'écrit par Bo')).toEqual(['Bo']);
  });
});

describe('« Ouvert par »', () => {
  const ouverts = (o: Ordinateur) => o.call('documents.opened', { projectId: projet });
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

  it('avec un dossier de projet, le signe part aussi vers un collègue qui ne s’en sert pas', async () => {
    OPENED_TIMES.lookMs = 50;
    const id = await importe(ana, 'Cahier des charges', 'un');
    await ana.call('projectfolder.move', { projectId: projet, folderPath: commun });
    await passe(ana);
    await tour(ana, bo);
    await signes(ana, bo);
    verrou(await chemin(ana, id), 'Ana');
    await ana.call('team.here', { active: true, opened: null });
    await bo.call('team.here', { active: true, opened: null });
    await expect.poll(async () => {
      await signes(ana, bo);
      return ouverts(bo);
    }, { timeout: 8_000 }).toEqual([{ documentId: id, names: ['Ana'], where: 'program' }]);
  }, 20_000);

  it('un projet gardé pour soi ne surveille rien', async () => {
    const seul = (await ana.call('projects.create', { name: 'À moi', code: 'MOI', methodKey: 'builtin.simple' })).id;
    expect(await ana.call('documents.opened', { projectId: seul })).toEqual([]);
  });
});
