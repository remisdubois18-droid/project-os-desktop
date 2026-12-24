/**
 * Ce que les écrans lisent des fichiers d'une équipe (D-538), d'après de vrais ordinateurs : en chemin n'est ni perdu, ni à jour, ni supprimé.
 * Les phrases elles-mêmes : `tests/unit-web/equipe-ecrans.test.ts`, `d2b-pieces-ecrans.test.ts` et `document-recu-ecran.test.ts`.
 */
import { readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { FILE_TIMES, PART_BYTES } from '../../src/backend/modules/team/files/files';
import { ana, dossier, env, equipeAssemblee, passage, projetPartage, tour, type Ordinateur } from '../helpers/equipe-assemblee';

equipeAssemblee();
const TEMPS = { ...FILE_TIMES };
afterEach(() => void Object.assign(FILE_TIMES, TEMPS));

const fichier = (nom: string, contenu: Uint8Array | string) => {
  const chemin = join(env.root, nom);
  writeFileSync(chemin, contenu);
  return chemin;
};
/** Plus de trois morceaux, tous différents. */
const gros = () => {
  const out = Buffer.alloc(PART_BYTES * 3 + 5);
  for (let i = 0; i < out.length; i += 4096) out.writeUInt32LE(i, Math.min(i, out.length - 4));
  return out;
};
/** Les fichiers déposés disparaissent du dossier partagé : seules les lignes arrivent. */
const perdLesDepots = () => {
  for (const f of readdirSync(dossier, { recursive: true, withFileTypes: true })) if (f.isFile() && f.parentPath.endsWith('contenus')) rmSync(join(f.parentPath, f.name));
};
const importe = async (projectId: string, nom: string, contenu: Uint8Array | string) =>
  (await ana.call('documents.importFile', { projectId, typeKey: 'document', title: nom, sourcePath: fichier(nom, contenu) })).item.id;
const lire = (o: Ordinateur, documentId: string) => o.call('documents.get', { documentId });
/** Ce que la page Équipe compte ; `undefined` : rien ne reste, elle dit « Tout est à jour ». */
const reste = async (o: Ordinateur) => (await o.call('team.exchange'))!.files;
const piece = async (o: Ordinateur, itemId: string) => (await o.call('cardfile.list', { itemId })).files[0]!;

describe('La page Équipe compte les fichiers qui restent', () => {
  it('un gros fichier à moitié parti est à envoyer ici, attendu là-bas ; une fois arrivé, tout est à jour', async () => {
    const { bo, projet } = await projetPartage();
    const document = await importe(projet, 'video.bin', gros());
    FILE_TIMES.afterMs = -1;
    await ana.echange();
    expect(await reste(ana)).toEqual({ toSend: 1, toReceive: 0, expected: 0 });
    await bo.echange();
    expect((await lire(bo, document)).versions[0]!.awaited).toBe('coming');
    expect(await reste(bo)).toEqual({ toSend: 0, toReceive: 0, expected: 1 });

    FILE_TIMES.afterMs = TEMPS.afterMs;
    await ana.echange();
    expect(await reste(ana)).toBeUndefined();
    FILE_TIMES.afterMs = -1;
    await bo.echange();
    expect(await reste(bo)).toEqual({ toSend: 0, toReceive: 1, expected: 0 });
    FILE_TIMES.afterMs = TEMPS.afterMs;
    await bo.echange();
    expect((await lire(bo, document)).versions[0]!.intact).toBe(true);
    expect(await reste(bo)).toBeUndefined();
  });

  it('les fichiers d’un projet que le passage n’a pas eu le temps de regarder comptent aussi', async () => {
    const { bo, projet } = await projetPartage();
    const autre = (await ana.call('projects.create', { name: 'Intranet', code: 'INTRA', methodKey: 'builtin.simple' })).id;
    await ana.call('team.shareProject', { projectId: autre, access: [] });
    await tour(ana, bo);
    await importe(projet, 'un.bin', gros());
    await importe(autre, 'deux.bin', gros().fill(7, 0, 9));
    FILE_TIMES.afterMs = -1;
    await ana.echange();
    expect(await reste(ana)).toEqual({ toSend: 2, toReceive: 0, expected: 0 });
  });

  it('un fichier que personne n’a déposé se compte à part : rien ne dit qu’il est en cours', async () => {
    const { bo, projet } = await projetPartage();
    await importe(projet, 'note.txt', 'Départ');
    await ana.echange();
    perdLesDepots();
    await bo.echange();
    expect(await reste(bo)).toEqual({ toSend: 0, toReceive: 0, expected: 1 });
  });
});

describe('Pièces d’une réunion', () => {
  it('tout nom accepté à l’ajout voyage : long, avec une espace avant l’extension, avec deux points', async () => {
    const { bo, projet } = await projetPartage();
    const { meeting } = await ana.call('meetings.schedule', { projectId: projet, title: 'Comité', date: '2026-10-01' });
    const noms = ['compte-rendu.pdf', `${'Compte rendu du comité de pilotage du projet de refonte du site public'.repeat(2).slice(0, 100)} - version relue.pdf`, 'Compte rendu .pdf', 'devis..pdf'];
    for (const n of noms) await ana.call('meetings.addAttachment', { meetingId: meeting.id, sourcePath: fichier(n, `contenu ${n}`) });
    await tour(ana, bo);
    const recues = (await bo.call('meetings.get', { meetingId: meeting.id })).attachments;
    expect(recues).toHaveLength(noms.length);
    expect(recues.map((a) => a.file.state)).toEqual(noms.map(() => 'available'));
    expect(recues.map((a) => a.fileName).sort()).toEqual((await ana.call('meetings.get', { meetingId: meeting.id })).attachments.map((a) => a.fileName).sort());
  });

  it('un programme joint n’est pas posé chez l’autre : l’écran dit pourquoi, et « Rétablir » ne contourne pas la règle', async () => {
    const { bo, projet } = await projetPartage();
    const { meeting } = await ana.call('meetings.schedule', { projectId: projet, title: 'Comité', date: '2026-10-01' });
    await ana.call('meetings.addAttachment', { meetingId: meeting.id, sourcePath: fichier('outil.exe', 'programme') });
    await tour(ana, bo);
    const [a] = (await bo.call('meetings.get', { meetingId: meeting.id })).attachments;
    expect(a!.file).toMatchObject({ state: 'missing', restorable: false, refused: 'type' });
    await expect(bo.call('meetings.restoreAttachmentFile', { id: a!.id })).rejects.toThrow('peut lancer un programme');
    // Chez la personne qui l'a joint, rien ne change.
    expect((await ana.call('meetings.get', { meetingId: meeting.id })).attachments[0]!.file.state).toBe('available');
  });
});

describe('Document reçu', () => {
  it('sa copie de travail n’a jamais été faite ici : elle n’est pas dite supprimée ; effacée après coup, si', async () => {
    const { bo, projet } = await projetPartage();
    const id = await importe(projet, 'note.txt', 'Départ');
    await tour(ana, bo);
    expect(await lire(bo, id)).toMatchObject({ workingCopy: 'missing', workingCopyNeverMade: true });
    const { path } = await bo.call('documents.pathToOpen', { documentId: id });
    expect((await lire(bo, id)).workingCopy).toBe('unchanged');
    rmSync(path);
    const apres = await lire(bo, id);
    expect(apres.workingCopy).toBe('missing');
    expect(apres.workingCopyNeverMade).toBeUndefined();
  });

  it('« Garder la version en cours » attend que l’autre version soit arrivée ici', async () => {
    const { bo, projet } = await projetPartage();
    const id = await importe(projet, 'note.txt', 'Départ');
    await tour(ana, bo);
    for (const [o, texte] of [[ana, 'Écrit par Ana'], [bo, 'Écrit par Bo']] as const) {
      writeFileSync((await o.call('documents.pathToOpen', { documentId: id })).path, texte);
      await o.call('documents.syncExternal', { documentId: id });
    }
    await ana.echange();
    perdLesDepots();
    await bo.echange();
    const d = await lire(bo, id);
    const [autre] = d.apart!;
    expect(d.versions.find((v) => v.id === autre!.versionId)!.awaited).toBe('coming');
    const garder = () => bo.call('documents.keepCurrentVersion', { documentId: id, versionId: d.versions.at(-1)!.id, seen: [autre!.versionId] });
    await expect(garder()).rejects.toThrow('pas encore arrivé');
    expect((await lire(bo, id)).apart).toHaveLength(1);
    // Ana redépose son fichier : la question peut se régler.
    FILE_TIMES.againMs = 0;
    await tour(ana, bo);
    await garder();
    await tour(bo, ana);
    expect((await lire(ana, id)).apart).toBeUndefined();
  });
});

describe('Pièces d’une carte', () => {
  it('petite pièce arrivée, gros fichier encore en route : la pièce est à sa place, et l’écran le sait', async () => {
    const { bo, projet, fiche } = await projetPartage();
    await ana.call('cardfile.add', { itemId: fiche, sourcePath: fichier('devis.pdf', 'petit devis') });
    await importe(projet, 'video.bin', gros());
    await tour(ana);
    FILE_TIMES.afterMs = -1;
    const lus: string[] = [];
    const attente: Promise<unknown>[] = [];
    // L'écran ne relit que sur un avis.
    const arrete = bo.s.onChange((n) => {
      if (n.some((x) => x.entityId === fiche)) attente.push(bo.app.call('cardfile.list', { itemId: fiche }).then((l) => lus.push(`${l.files[0]!.state} ${l.files[0]!.awaited}`)));
    });
    await passage(bo);
    await Promise.all(attente);
    arrete();
    expect(await piece(bo, fiche)).toMatchObject({ state: 'available', contentHere: true });
    expect(lus.at(-1)).toBe('available undefined');
    expect(lus).not.toContain('missing undefined');
  });

  it('arrivée mais pas encore posée, elle est en chemin ; posée puis perdue ici, elle est introuvable', async () => {
    const { bo, fiche } = await projetPartage();
    await ana.call('cardfile.add', { itemId: fiche, sourcePath: fichier('devis.pdf', 'petit devis') });
    await tour(ana, bo);
    rmSync((await piece(bo, fiche)).absolutePath!);
    const perdue = await piece(bo, fiche);
    expect(perdue).toMatchObject({ state: 'missing', contentHere: true });
    expect(perdue.awaited).toBeUndefined();
    bo.s.tx(() => bo.s.db.run('DELETE FROM team_files_posed'));
    expect(await piece(bo, fiche)).toMatchObject({ state: 'missing', awaited: 'coming' });
  });

  it('partage arrêté avant l’arrivée du fichier : l’écran ne promet plus rien', async () => {
    const { bo, projet, fiche } = await projetPartage();
    await ana.call('cardfile.add', { itemId: fiche, sourcePath: fichier('devis.pdf', 'petit devis') });
    await ana.echange();
    perdLesDepots();
    await bo.echange();
    expect(await piece(bo, fiche)).toMatchObject({ state: 'missing', awaited: 'coming' });
    await ana.call('team.unshareProject', { projectId: projet });
    await tour(ana, bo, bo);
    expect(await piece(bo, fiche)).toMatchObject({ state: 'missing', awaited: 'stopped' });
  });
});

it('dossier du projet : un fichier en chemin n’est pas compté introuvable', async () => {
  const { bo, projet, fiche } = await projetPartage();
  await importe(projet, 'note.txt', 'Départ');
  await ana.call('cardfile.add', { itemId: fiche, sourcePath: fichier('devis.pdf', 'petit devis') });
  await ana.echange();
  perdLesDepots();
  await bo.echange();
  const r = await bo.call('backup.exportProjectDossier', { projectId: projet, destination: join(env.root, 'dossier.zip'), plain: true });
  expect(r.counts).toMatchObject({ missing: 0, awaited: 2 });
});
