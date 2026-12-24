/** D-538 : numéros des versions écrites en même temps, et versions d'un projet partagé quand l'ordinateur a un « Dossier des documents ». */
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { ana, env, equipeAssemblee, projetPartage, tour, type Ordinateur } from '../helpers/equipe-assemblee';

equipeAssemblee();
const lire = (o: Ordinateur, documentId: string) => o.call('documents.get', { documentId });
async function ecrit(o: Ordinateur, documentId: string, texte: string) {
  writeFileSync((await o.call('documents.pathToOpen', { documentId })).path, texte);
  await o.call('documents.syncExternal', { documentId });
}
async function partage(avant: (bo: Ordinateur) => Promise<void> = async () => undefined) {
  const { bo, projet } = await projetPartage();
  await avant(bo);
  const source = join(env.root, 'note.txt');
  writeFileSync(source, 'Départ');
  const { item } = await ana.call('documents.importFile', { projectId: projet, typeKey: 'document', title: 'Note', sourcePath: source });
  await tour(ana, bo);
  return { bo, projet, id: item.id };
}
const textes = async (o: Ordinateur, id: string) =>
  Promise.all((await lire(o, id)).versions.map(async (v) => `v${v.version} ${v.intact ? '' : 'absente '}${readFileSync((await o.call('documents.pathToOpen', { documentId: id, versionId: v.id })).path, 'utf8')}`));

it.each([
  ['Ana d’abord', ['Ana 1', 'Bo 1', 'Bo 2']],
  ['Bo d’abord', ['Bo 1', 'Bo 2', 'Ana 1']],
  ['l’un dans l’autre', ['Bo 1', 'Ana 1', 'Bo 2', 'Ana 2', 'Bo 3']],
])('versions écrites chacun de son côté, %s : dans l’ordre où elles ont été écrites, la plus récente en cours', async (_, ordre) => {
  const { bo, id } = await partage();
  for (const texte of ordre) await ecrit(texte.startsWith('Ana') ? ana : bo, id, texte);
  await tour(ana, bo, ana, bo);
  const attendu = ['v1 Départ', ...ordre.map((t, i) => `v${i + 2} ${t}`)];
  for (const o of [ana, bo]) {
    expect(await textes(o, id)).toEqual(attendu);
    expect(readFileSync((await o.call('documents.pathToOpen', { documentId: id })).path, 'utf8')).toBe(ordre.at(-1));
    expect((await lire(o, id)).apart).toHaveLength(1);
  }
  // La suite prend le numéro suivant, partout.
  await ecrit(ana, id, 'Suite');
  await tour(ana, bo);
  for (const o of [ana, bo]) expect((await textes(o, id)).at(-1)).toBe(`v${ordre.length + 2} Suite`);
});

it('une version plus ancienne qui arrive tard prend son rang sans changer la version en cours', async () => {
  const { bo, id } = await partage();
  await ecrit(bo, id, 'Bo 1');
  await ecrit(ana, id, 'Ana 1');
  await ecrit(ana, id, 'Ana 2');
  await tour(ana);
  expect(await textes(ana, id)).toEqual(['v1 Départ', 'v2 Ana 1', 'v3 Ana 2']);
  await tour(bo, ana);
  for (const o of [ana, bo]) expect(await textes(o, id)).toEqual(['v1 Départ', 'v2 Bo 1', 'v3 Ana 1', 'v4 Ana 2']);
});

it.each([['réglé avant', true], ['réglé après', false]])('« Dossier des documents » %s les versions : chaque version se lit partout, la sauvegarde est entière', async (_, avant) => {
  const place = join(env.root, 'documents-bo');
  mkdirSync(place);
  const regle = async (o: Ordinateur) => void (await o.call('documents.setFolder', { folderPath: place }));
  const { bo, id } = await partage(avant ? regle : undefined);
  await ecrit(ana, id, 'Écrit par Ana');
  await ecrit(bo, id, 'Écrit par Bo');
  if (!avant) await regle(bo);
  await tour(ana, bo, ana, bo);
  for (const o of [ana, bo]) expect(await textes(o, id)).toEqual(['v1 Départ', 'v2 Écrit par Ana', 'v3 Écrit par Bo']);
  // Les versions d'un projet partagé restent dans l'Espace de travail : leur nom peut changer.
  const rangees = join(place, 'files', 'documents', id, 'versions');
  expect(existsSync(rangees) ? readdirSync(rangees) : []).toEqual([]);
  expect(readdirSync(place, { recursive: true }).map(String).filter((f) => /v\d+-/.test(f))).toEqual([]);
  await bo.call('backup.create', { destination: join(env.root, 'bo.posbackup'), password: 'une phrase assez longue' });
});

it('comptes rendus validés chacun de son côté : le plus récent reste le dernier', async () => {
  const { bo, projet } = await projetPartage();
  const { meeting } = await ana.call('meetings.schedule', { projectId: projet, title: 'Point hebdo', date: '2026-12-24' });
  await tour(ana, bo);
  const valide = async (o: Ordinateur, note: string) => {
    await o.call('meetings.updateNotes', { meetingId: meeting.id, generalNotes: note });
    await o.call('meetings.generateMinutes', { meetingId: meeting.id });
    await o.call('meetings.publishMinutes', { meetingId: meeting.id, reason: 'Précision' });
  };
  await valide(ana, 'Ana 1');
  await valide(bo, 'Bo 1');
  await valide(bo, 'Bo 2');
  await tour(ana, bo, ana, bo);
  const rangs = (o: Ordinateur) => o.s.db.all<{ version: number; id: string }>('SELECT version, id FROM meeting_minutes WHERE meeting_id = ? ORDER BY version', meeting.id);
  expect(rangs(ana)).toEqual(rangs(bo));
  expect(rangs(ana).map((r) => r.id)).toEqual(rangs(ana).map((r) => r.id).sort((a, b) => a.localeCompare(b)));
  expect(rangs(ana)).toHaveLength(3);
});
