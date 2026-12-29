/** Les fichiers d'un projet partagé par le petit serveur (D-538, D-541) : mêmes résultats que par un dossier partagé (`equipe-fichiers.test.ts`). */
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { FILE_TIMES, PART_BYTES } from '../../src/backend/modules/team/files/files';
import { RECEIPT_TIMES } from '../../src/backend/modules/team/files/receipts';
import { keptContentsOf } from '../../src/backend/workspace/kept-contents';
import { newId } from '../../src/core/domain/ids';
import { ana, env, equipeAssemblee, projetPartage, tour, type Ordinateur } from '../helpers/equipe-assemblee';
import { ServeurEssai } from '../helpers/equipe-serveur';

equipeAssemblee();
const TEMPS = { ...FILE_TIMES };
const LISTES = { ...RECEIPT_TIMES };
let serveur: ServeurEssai;
beforeEach(async () => (serveur = await new ServeurEssai().demarre(), undefined));
afterEach(() => (Object.assign(FILE_TIMES, TEMPS), Object.assign(RECEIPT_TIMES, LISTES), serveur.retire()));

const empreinte = (octets: Uint8Array) => createHash('sha256').update(octets).digest('hex');
/** Contenu quelconque, sans deux morceaux pareils. */
const octets = (taille: number, graine = 1) => {
  const out = Buffer.alloc(taille);
  for (let i = 0; i < taille; i += 4096) out.writeUInt32LE((i / 4096 + graine * 7919) >>> 0, Math.min(i, Math.max(0, taille - 4)));
  return out;
};
const fichier = (nom: string, contenu: Uint8Array) => {
  const chemin = join(env.root, nom);
  writeFileSync(chemin, contenu);
  return chemin;
};
const a = (o: Ordinateur, contenu: Uint8Array) => keptContentsOf(o.s.db)!.holds(empreinte(contenu));
const document = async (o: Ordinateur, projectId: string, nom: string, contenu: Uint8Array): Promise<string> =>
  (await o.call('documents.importFile', { projectId, typeKey: 'document', title: nom.replace(/\.\w+$/, ''), sourcePath: fichier(nom, contenu) })).item.id;

async function parLeServeur() {
  const partage = await projetPartage();
  expect((await ana.call('team.movePlace', { serverAddress: await serveur.adresseNeuve() })).problem).toBeNull();
  expect((await partage.bo.call('team.movePlace', { serverAddress: serveur.adresse() })).problem).toBeNull();
  await tour(ana, partage.bo);
  return partage;
}

it('un document s’ouvre chez l’autre, un gros fichier passe par morceaux, et le serveur ne lit rien', async () => {
  const { bo, projet } = await parLeServeur();
  const petit = Buffer.from('Cahier des charges, première version'), gros = octets(PART_BYTES * 2 + 1234);
  const id = await document(ana, projet, 'cahier.txt', petit);
  await tour(ana, bo);
  expect(readFileSync((await bo.call('documents.pathToOpen', { documentId: id })).path)).toEqual(petit);
  expect(serveur.ecrits()).not.toContain(petit.toString('latin1'));
  // Un seul morceau par passage : ce qui reste attend le suivant.
  FILE_TIMES.afterMs = -1;
  await document(ana, projet, 'video.bin', gros);
  await tour(ana, bo);
  expect(a(bo, gros)).toBe(false);
  Object.assign(FILE_TIMES, TEMPS);
  await tour(ana, bo);
  expect(empreinte(Buffer.concat([...keptContentsOf(bo.s.db)!.blocks(empreinte(gros))]))).toBe(empreinte(gros));
}, 60_000);

it('une pièce jointe est posée à sa place, puis retirée partout', async () => {
  const { bo, fiche } = await parLeServeur();
  const contenu = octets(20_000, 2);
  const { files } = await ana.call('cardfile.add', { itemId: fiche, sourcePath: fichier('plan.pdf', contenu) });
  await tour(ana, bo);
  const chez = (await bo.call('cardfile.list', { itemId: fiche })).files[0]!;
  expect(readFileSync(chez.absolutePath!)).toEqual(contenu);
  await ana.call('cardfile.remove', { id: files[0]!.id });
  await tour(ana, bo);
  expect((await bo.call('cardfile.list', { itemId: fiche })).files).toEqual([]);
}, 60_000);

it('un collègue qui ne connaît que l’empreinte d’un fichier privé ne le reçoit pas, même joint ensuite par la personne', async () => {
  const { bo, fiche } = await parLeServeur();
  const secret = octets(5000, 3);
  const prive = (await ana.call('projects.create', { name: 'À moi', code: 'MOI', methodKey: 'builtin.simple' })).id;
  await document(ana, prive, 'prive.txt', secret);
  const { files } = await bo.call('cardfile.add', { itemId: fiche, sourcePath: fichier('leurre.pdf', octets(10, 99)) });
  bo.marque();
  const id = newId();
  bo.s.tx(() => bo.s.db.run('INSERT INTO card_files (id, item_id, project_id, file_name, relative_path, size, sha256, added_at, added_by) SELECT ?, item_id, project_id, file_name, replace(relative_path, id, ?), ?, ?, added_at, added_by FROM card_files WHERE id = ?', id, id, secret.length, empreinte(secret), files.at(-1)!.id));
  await tour(bo, ana, bo);
  await ana.call('cardfile.add', { itemId: fiche, sourcePath: fichier('meme.pdf', secret) });
  await tour(ana, bo, ana, bo);
  expect(a(bo, secret)).toBe(false);
}, 60_000);

it('une ancienne version reçue par tous quitte le serveur, et y revient pour qui ne l’a plus (D-1043)', async () => {
  const { bo, projet } = await parLeServeur();
  const [v1, v2] = [octets(50_000, 5), octets(60_000, 6)];
  const id = await document(ana, projet, 'plan.bin', v1);
  await ana.call('documents.importVersion', { documentId: id, sourcePath: fichier('plan2.bin', v2) });
  await tour(ana, bo);
  const pleins = () => ana.s.db.all("SELECT DISTINCT content FROM team_files_sent WHERE owners <> '[]'").length;
  expect(pleins()).toBe(2);
  Object.assign(FILE_TIMES, { againMs: -1, uncitedMs: 0 });
  Object.assign(RECEIPT_TIMES, { againMs: -1, turnMs: 0 });
  const plein = serveur.ecrits().length;
  await tour(bo, ana, ana);
  expect(pleins()).toBe(1);
  expect(serveur.ecrits().length).toBeLessThan(plein - 40_000);
  const magasin = join(bo.espace, 'files', '.contents');
  await bo.call('workspace.close');
  for (const f of readdirSync(magasin, { recursive: true, withFileTypes: true })) if (f.isFile()) rmSync(join(f.parentPath, f.name));
  await bo.demarre(false);
  expect(a(bo, v1)).toBe(false);
  await tour(bo, ana, bo);
  for (const v of [v1, v2]) expect(a(bo, v)).toBe(true);
}, 60_000);

it('du dossier au serveur : ce qui a suivi part aussi, et les listes d’avant ne comptent plus (D-1043)', async () => {
  const { bo, projet } = await projetPartage();
  const versions = [octets(300_000, 5), octets(300_000, 6), octets(300_000, 7)];
  const id = await document(ana, projet, 'plan.bin', versions[0]!);
  for (const [i, v] of versions.slice(1).entries()) await ana.call('documents.importVersion', { documentId: id, sourcePath: fichier(`plan${i}.bin`, v) });
  // Vues par Bo avant que toutes ne soient là : sa liste au dossier est en retard.
  Object.assign(FILE_TIMES, { againMs: -1 });
  Object.assign(RECEIPT_TIMES, { againMs: -1, turnMs: 0 });
  await tour(ana, bo, ana);
  expect((await ana.call('team.movePlace', { serverAddress: await serveur.adresseNeuve() })).problem).toBeNull();
  expect((await bo.call('team.movePlace', { serverAddress: serveur.adresse() })).problem).toBeNull();
  await tour(ana, bo);
  expect(serveur.ecrits().length).toBeGreaterThan(900_000);
  FILE_TIMES.uncitedMs = 0;
  await tour(bo, ana, bo, ana);
  expect(serveur.ecrits().length).toBeLessThan(450_000);
}, 60_000);
