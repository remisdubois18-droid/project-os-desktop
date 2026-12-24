/** Un collègue a réglé un « Dossier des documents » commun sur son poste, et le projet est partagé avec l'équipe (D-538). */
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { expect, it } from 'vitest';
import { ana, env, equipeAssemblee, membre, projetPartage, tour, type Ordinateur } from '../helpers/equipe-assemblee';

equipeAssemblee();

const ouvre = async (o: Ordinateur, documentId: string, versionId?: string): Promise<string> => (await o.call('documents.pathToOpen', { documentId, ...(versionId ? { versionId } : {}) })).path;
async function ecrit(o: Ordinateur, documentId: string, texte: string): Promise<void> {
  writeFileSync(await ouvre(o, documentId), texte);
  await o.call('documents.syncExternal', { documentId });
}
async function note(projet: string): Promise<string> {
  const source = join(env.root, 'note.txt');
  writeFileSync(source, 'Départ');
  return (await ana.call('documents.importFile', { projectId: projet, typeKey: 'document', title: 'Note', sourcePath: source })).item.id;
}
async function dossierCommun(o: Ordinateur, nom = `documents-${o.nom}`): Promise<string> {
  const folderPath = join(env.root, nom);
  mkdirSync(folderPath, { recursive: true });
  await o.call('documents.setFolder', { folderPath });
  return folderPath;
}
/** Chaque version lue comme l'écran la lit. */
async function textes(o: Ordinateur, documentId: string): Promise<string[]> {
  const { versions } = await o.call('documents.get', { documentId });
  return Promise.all(versions.map(async (v) => readFileSync(await ouvre(o, documentId, v.id), 'utf8')));
}
const versionsEnClair = (dossier: string): string[] => (existsSync(dossier) ? readdirSync(dossier, { recursive: true }).map(String).filter((f) => /versions.v\d+-/.test(f)) : []);

it('une version arrivée ne fait pas passer pour modifiée une copie ouverte avant elle', async () => {
  const { bo, projet } = await projetPartage();
  const id = await note(projet);
  await tour(ana, bo);
  await dossierCommun(bo);
  await ouvre(bo, id);
  await ecrit(ana, id, 'Texte d’Ana');
  await tour(ana, bo);
  expect((await bo.call('documents.get', { documentId: id })).workingCopy).toBe('unchanged');
  expect(await bo.call('documents.syncExternal', { projectId: projet, automatic: true })).toEqual([]);
  expect(readFileSync(await ouvre(bo, id), 'utf8')).toBe('Texte d’Ana');
  await tour(bo, ana);
  expect(await textes(ana, id)).toEqual(['Départ', 'Texte d’Ana']);
});

it('une copie vraiment modifiée part de la version ouverte, et l’autre se montre à part', async () => {
  const { bo, projet } = await projetPartage();
  const id = await note(projet);
  await tour(ana, bo);
  await dossierCommun(bo);
  const copie = await ouvre(bo, id);
  await ecrit(ana, id, 'Texte d’Ana');
  await tour(ana, bo);
  writeFileSync(copie, 'Texte de Bo');
  await bo.call('documents.syncExternal', { documentId: id });
  await tour(bo, ana);
  const vu = await ana.call('documents.get', { documentId: id });
  expect(await textes(ana, id)).toEqual(['Départ', 'Texte d’Ana', 'Texte de Bo']);
  expect(vu.apart?.map((a) => a.version)).toEqual([2]);
});

it('deux collègues sur le même dossier : la copie remplacée par l’autre n’est pas une modification', async () => {
  const { bo, projet } = await projetPartage();
  const id = await note(projet);
  await tour(ana, bo);
  await dossierCommun(ana, 'ensemble');
  await dossierCommun(bo, 'ensemble');
  const copie = await ouvre(bo, id);
  expect(await ouvre(ana, id)).toBe(copie);
  await ecrit(ana, id, 'Texte d’Ana');
  await tour(ana, bo);
  expect(await bo.call('documents.syncExternal', { projectId: projet })).toEqual([]);
  // Sans repasser par « Ouvrir » : depuis l'explorateur, ou les fichiers récents de son logiciel.
  writeFileSync(copie, 'Suite de Bo');
  await bo.call('documents.syncExternal', { documentId: id });
  await tour(bo, ana);
  expect(await textes(ana, id)).toEqual(['Départ', 'Texte d’Ana', 'Suite de Bo']);
  expect((await ana.call('documents.get', { documentId: id })).apart ?? []).toEqual([]);
});

it('copie posée par un collègue dans le même dossier : une version venue d’ailleurs ne la dit pas modifiée', async () => {
  const { bo, projet } = await projetPartage();
  await dossierCommun(ana, 'ensemble');
  await dossierCommun(bo, 'ensemble');
  const id = await note(projet);
  await tour(ana, bo);
  await dossierCommun(ana, 'ailleurs');
  await ecrit(ana, id, 'Texte d’Ana');
  await tour(ana, bo);
  expect(await bo.call('documents.syncExternal', { projectId: projet, automatic: true })).toEqual([]);
  expect(readFileSync(await ouvre(bo, id), 'utf8')).toBe('Texte d’Ana');
});

it('copie remplacée pendant qu’un logiciel la tient ouverte : ce qui s’y écrit part de la version ouverte', async () => {
  const { bo, projet } = await projetPartage();
  const id = await note(projet);
  await tour(ana, bo);
  await dossierCommun(ana, 'ensemble');
  await dossierCommun(bo, 'ensemble');
  const copie = await ouvre(bo, id);
  writeFileSync(join(dirname(copie), `~$${basename(copie)}`), 'Bo');
  await ecrit(ana, id, 'Texte d’Ana');
  await tour(ana, bo);
  expect(await bo.call('documents.syncExternal', { projectId: projet, automatic: true })).toEqual([]);
  writeFileSync(copie, 'Départ, suite de Bo');
  await bo.call('documents.syncExternal', { documentId: id });
  expect((await bo.call('documents.get', { documentId: id })).apart?.map((a) => a.version)).toEqual([2]);
});

it('revenir exprès à un ancien contenu fait une version, comme sans dossier commun', async () => {
  const { projet } = await projetPartage();
  const id = await note(projet);
  await dossierCommun(ana);
  await ecrit(ana, id, 'Deux');
  await ecrit(ana, id, 'Départ');
  expect(await textes(ana, id)).toEqual(['Départ', 'Deux', 'Départ']);
});

it.each([['Ana', true, false], ['Bo', false, true], ['les deux', true, true]])('partage arrêté puis repris, dossier commun chez %s : chaque version reste lisible partout', async (_qui, chezAna, chezBo) => {
  const { bo, projet } = await projetPartage();
  const id = await note(projet);
  await tour(ana, bo);
  if (chezAna) await dossierCommun(ana);
  if (chezBo) await dossierCommun(bo);
  await ana.call('team.unshareProject', { projectId: projet });
  await tour(ana, bo, ana, bo);
  await ecrit(ana, id, 'Ana seule 1');
  await ecrit(bo, id, 'Bo seul 1');
  await ecrit(ana, id, 'Ana seule 2');
  await ecrit(bo, id, 'Bo seul 2');
  const { id: modification } = (await ana.equipe()).profiles.find((p) => p.name === 'Modification')!;
  await ana.call('team.shareProject', { projectId: projet, access: [{ memberId: (await membre(bo)).id, access: { kind: 'profile', profileId: modification } }] });
  await tour(ana, bo, ana, bo, ana, bo);
  for (const o of [ana, bo]) {
    const lus = await textes(o, id);
    expect(lus).toEqual(await textes(ana, id));
    expect([...lus].sort()).toEqual(['Ana seule 1', 'Ana seule 2', 'Bo seul 1', 'Bo seul 2', 'Départ']);
    expect((await o.call('team.exchange')).files).toBeUndefined();
  }
});

it('projet créé avec un dossier commun, puis partagé : ses versions ne dépendent plus de ce dossier', async () => {
  const { bo } = await projetPartage();
  const dossier = await dossierCommun(ana);
  const project = await ana.call('projects.create', { name: 'Autre', code: 'AUTRE', methodKey: 'builtin.simple' });
  const id = await note(project.id);
  expect(versionsEnClair(dossier)).toHaveLength(1);
  await ana.call('team.shareProject', { projectId: project.id, access: [{ memberId: (await membre(bo)).id, access: { kind: 'profile', profileId: (await ana.equipe()).profiles.find((p) => p.name === 'Modification')!.id } }] });
  await tour(ana, bo, ana, bo);
  await ecrit(bo, id, 'Texte de Bo');
  await tour(bo, ana);
  const [premiere] = (await ana.call('documents.get', { documentId: id })).versions;
  expect(premiere!.absolutePath.startsWith(dossier)).toBe(false);
  expect(await textes(ana, id)).toEqual(['Départ', 'Texte de Bo']);
});

it('un point garde la version qu’il a vue, même quand son numéro change', async () => {
  const { bo, projet } = await projetPartage();
  const id = await note(projet);
  await tour(ana, bo);
  await ecrit(bo, id, 'Texte de Bo');
  await ecrit(ana, id, 'Texte d’Ana');
  const { id: point } = await ana.call('report.create', { projectId: projet, reportDate: '2026-12-24', weather: 'good', weatherNote: '', pieces: [id] } as never) as never as { id: string };
  await tour(bo, ana, bo);
  expect(await textes(ana, id)).toEqual(['Départ', 'Texte de Bo', 'Texte d’Ana']);
  const vu = (await ana.call('report.get', { id: point })).frozen!.pieces![0]!;
  expect(readFileSync(await ouvre(ana, id, vu.versionId), 'utf8')).toBe('Texte d’Ana');
});

it('un compte rendu rangé est celui qu’on a choisi, même quand son numéro change', async () => {
  const { bo, projet } = await projetPartage();
  const { meeting } = await ana.call('meetings.schedule', { projectId: projet, title: 'Point', date: '2026-12-24' });
  await tour(ana, bo);
  const meetingId = meeting.id;
  for (const [o, generalNotes] of [[bo, 'NOTE-BO'], [ana, 'NOTE-ANA']] as const) {
    await o.call('meetings.updateNotes', { meetingId, generalNotes });
    await o.call('meetings.generateMinutes', { meetingId });
    await o.call('meetings.publishMinutes', { meetingId, reason: 'Relu' });
  }
  const [deAna] = (await ana.call('meetings.get', { meetingId })).minutesVersions;
  await ana.call('meetings.exportMinutes', { meetingId, version: 1, minutesId: deAna!.id, format: 'html' });
  await tour(bo, ana, bo);
  await expect(ana.call('meetings.exportMinutes', { meetingId, version: 1, minutesId: deAna!.id, format: 'html' })).rejects.toMatchObject({ code: 'CONFLICT' });
  const { attachment } = await ana.call('meetings.exportMinutes', { meetingId, version: 1, format: 'html' });
  expect(readFileSync(attachment!.absolutePath!, 'utf8')).toContain('NOTE-BO');
  const encore = await ana.call('meetings.exportMinutes', { meetingId, version: 1, format: 'html' });
  expect(encore.attachment!.id).toBe(attachment!.id);
  const noms = (await ana.call('meetings.get', { meetingId })).attachments.map((a) => a.fileName);
  expect(new Set(noms).size).toBe(2);
});
