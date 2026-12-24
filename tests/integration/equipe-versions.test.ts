/** Deux personnes écrivent le même document en même temps (D-538) : les deux versions restent, et l'écran le dit chez chacun. */
import { readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { ana, dossier, env, equipeAssemblee, projetPartage, tour, type Ordinateur } from '../helpers/equipe-assemblee';

equipeAssemblee();
const lire = (o: Ordinateur, documentId: string) => o.call('documents.get', { documentId });
/** La personne ouvre le fichier dans son éditeur, écrit et enregistre. */
async function ecrit(o: Ordinateur, documentId: string, texte: string) {
  const { path } = await o.call('documents.pathToOpen', { documentId });
  writeFileSync(path, texte);
}
const releve = (o: Ordinateur, documentId: string) => o.call('documents.syncExternal', { documentId });
async function valide(o: Ordinateur, id: string) {
  for (let garde = 0; garde < 6 && (await lire(o, id)).category !== 'done'; garde++) {
    const etapes = await o.call('items.availableTransitions', { id });
    const item = await o.call('items.get', { id });
    await o.call('items.transition', { id, rev: item.rev, to: etapes.at(-1)!.to });
  }
}
async function partage() {
  const { bo, projet } = await projetPartage();
  const source = join(env.root, 'note.txt');
  writeFileSync(source, 'Départ');
  const { item } = await ana.call('documents.importFile', { projectId: projet, typeKey: 'document', title: 'Note', sourcePath: source });
  await tour(ana, bo);
  return { bo, projet, id: item.id };
}

it('hors d’une équipe ou l’un après l’autre, rien n’est à part', async () => {
  const { bo, id } = await partage();
  await ecrit(ana, id, 'Suite d’Ana');
  await releve(ana, id);
  await tour(ana, bo);
  await ecrit(bo, id, 'Suite de Bo');
  await releve(bo, id);
  await tour(bo, ana);
  for (const o of [ana, bo]) {
    const d = await lire(o, id);
    expect(d.versions.map((v) => v.version)).toEqual([1, 2, 3]);
    expect(d.apart).toBeUndefined();
  }
});

it('écrites en même temps : les deux restent, la même est en cours partout, et « Garder » règle la question chez tous', async () => {
  const { bo, projet, id } = await partage();
  await ecrit(ana, id, 'Écrit par Ana');
  await ecrit(bo, id, 'Écrit par Bo');
  await releve(ana, id);
  await releve(bo, id);
  await tour(ana, bo, ana);
  const [chezAna, chezBo] = [await lire(ana, id), await lire(bo, id)];
  expect(chezAna.versions.map((v) => [v.id, v.version])).toEqual(chezBo.versions.map((v) => [v.id, v.version]));
  expect(chezAna.versions).toHaveLength(3);
  expect(chezAna.apart).toEqual(chezBo.apart);
  const [a] = chezAna.apart!;
  expect(a).toMatchObject({ version: 2, common: 1 });
  expect((await bo.call('documents.list', { projectId: projet }))[0]!.apart).toHaveLength(1);
  // Les deux textes se lisent chez chacun.
  const textes = async (o: Ordinateur) => Promise.all(chezAna.versions.slice(1).map(async (v) => readFileSync((await o.call('documents.pathToOpen', { documentId: id, versionId: v.id })).path, 'utf8')));
  expect((await textes(bo)).sort()).toEqual(['Écrit par Ana', 'Écrit par Bo']);
  expect(await textes(ana)).toEqual(await textes(bo));

  // Une liste dépassée est refusée.
  await expect(bo.call('documents.keepCurrentVersion', { documentId: id, versionId: a!.versionId, seen: [a!.versionId] })).rejects.toMatchObject({ code: 'CONFLICT' });
  await bo.call('documents.keepCurrentVersion', { documentId: id, versionId: chezBo.versions[2]!.id, seen: [a!.versionId] });
  await tour(bo, ana);
  for (const o of [ana, bo]) {
    expect((await lire(o, id)).apart).toBeUndefined();
    expect((await lire(o, id)).versions).toHaveLength(3);
  }
});

it('une copie ouverte avant l’arrivée d’une version part de la bonne version', async () => {
  const { bo, id } = await partage();
  await ecrit(bo, id, 'Écrit par Bo sans rien relever');
  await ecrit(ana, id, 'Écrit par Ana');
  await releve(ana, id);
  await tour(ana, bo);
  expect((await lire(bo, id)).workingCopyBase).toEqual({ version: 1, latestVersion: 2 });
  await releve(bo, id);
  const d = await lire(bo, id);
  expect(d.apart).toMatchObject([{ version: 2, common: 1, createdBy: 'Ana' }]);
});

it('une validation ne vaut que pour la version que la personne voyait', async () => {
  const { bo, id } = await partage();
  await ecrit(ana, id, 'Écrit par Ana');
  await releve(ana, id);
  await ecrit(bo, id, 'Écrit par Bo');
  await releve(bo, id);
  // Ana valide la sienne sans avoir reçu celle de Bo, déjà écrite, qui sera pourtant la plus récente.
  await valide(ana, id);
  const validee = (await lire(ana, id)).versions[1]!.id;
  await tour(ana, bo, ana);
  for (const o of [ana, bo]) {
    const d = await lire(o, id);
    expect(d.versions.at(-1)!.id).not.toBe(validee);
    expect(d.awaitingReview).toBe(true);
    expect(d.versions.find((v) => v.version === d.lastValidatedVersion)?.id).toBe(validee);
  }
});

it('une version écrite avant la validation, mais pas encore reçue, n’est jamais dite validée', async () => {
  const { bo, id } = await partage();
  await ecrit(bo, id, 'Suite de Bo');
  await releve(bo, id);
  // Ana n'a que la première version. Celle de Bo en part tout droit, et porte une date plus ancienne que la validation.
  await valide(ana, id);
  await tour(bo, ana, bo);
  for (const o of [ana, bo]) {
    const d = await lire(o, id);
    expect(d.versions).toHaveLength(2);
    expect(d).toMatchObject({ lastValidatedVersion: 1, awaitingReview: true });
  }
});

it('une version dont le fichier n’est pas encore arrivé ne peut pas être dite validée', async () => {
  const { bo, id } = await partage();
  await ecrit(bo, id, 'Suite de Bo');
  await releve(bo, id);
  await bo.echange();
  for (const f of readdirSync(dossier, { recursive: true, withFileTypes: true })) if (f.isFile() && f.parentPath.endsWith('contenus')) rmSync(join(f.parentPath, f.name));
  await ana.echange();
  expect((await lire(ana, id)).versions.at(-1)).toMatchObject({ version: 2, awaited: 'coming' });
  await valide(ana, id);
  expect(await lire(ana, id)).toMatchObject({ lastValidatedVersion: 1, awaitingReview: true });
});
