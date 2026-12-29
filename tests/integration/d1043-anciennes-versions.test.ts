/** Anciennes versions reçues par tous (D-1043) : elles quittent le dossier partagé, et y reviennent dès que quelqu'un en a besoin. */
import { createHash } from 'node:crypto';
import { readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { FILE_TIMES, PART_BYTES } from '../../src/backend/modules/team/files/files';
import { RECEIPT_TIMES } from '../../src/backend/modules/team/files/receipts';
import { keptContentsOf } from '../../src/backend/workspace/kept-contents';
import { admet, ana, dossier, env, equipeAssemblee, membre, ordinateur, profil, projetPartage, tour, type Ordinateur } from '../helpers/equipe-assemblee';

equipeAssemblee();
const TEMPS = { ...FILE_TIMES };
const RECUS = { ...RECEIPT_TIMES };
afterEach(() => void (Object.assign(FILE_TIMES, TEMPS), Object.assign(RECEIPT_TIMES, RECUS)));
/** Chaque passage revoit tout, sans attendre l'heure. */
const sansAttendre = (uncitedMs = 0) => (Object.assign(FILE_TIMES, { againMs: -1, uncitedMs }), Object.assign(RECEIPT_TIMES, { againMs: -1, turnMs: 0 }));

const empreinte = (o: Uint8Array) => createHash('sha256').update(o).digest('hex');
const octets = (taille: number, graine: number) => {
  const out = Buffer.alloc(taille);
  for (let i = 0; i < taille; i += 64) out.writeUInt32LE((i * 31 + graine * 7919) >>> 0, Math.min(i, taille - 4));
  return out;
};
const fichier = (nom: string, contenu: Uint8Array) => {
  writeFileSync(join(env.root, nom), contenu);
  return join(env.root, nom);
};
const a = (o: Ordinateur, contenu: Uint8Array) => keptContentsOf(o.s.db)!.holds(empreinte(contenu));
const lu = (o: Ordinateur, contenu: Uint8Array) => Buffer.concat([...keptContentsOf(o.s.db)!.blocks(empreinte(contenu))]);
/** Fichiers déposés d'au moins cette taille : ni les listes ni les demandes. */
const gros = (min = 5_000) => readdirSync(dossier, { recursive: true, withFileTypes: true }).filter((f) => f.isFile() && f.parentPath.endsWith('contenus')).map((f) => join(f.parentPath, f.name)).filter((f) => statSync(f).size >= min);
async function troisVersions(projectId: string, v: readonly Buffer[]): Promise<string> {
  const { item } = await ana.call('documents.importFile', { projectId, typeKey: 'document', title: 'Cahier', sourcePath: fichier('v1.bin', v[0]!) });
  for (const [i, contenu] of v.slice(1).entries()) await ana.call('documents.importVersion', { documentId: item.id, sourcePath: fichier(`v${i + 2}.bin`, contenu) });
  return item.id;
}
/** Le magasin du poste perd ses fichiers. */
async function perd(o: Ordinateur): Promise<void> {
  await o.call('workspace.close');
  for (const f of readdirSync(join(o.espace, 'files', '.contents'), { recursive: true, withFileTypes: true })) if (f.isFile()) rmSync(join(f.parentPath, f.name));
  await o.demarre(false);
  for (const v of V) expect(a(o, v)).toBe(false);
}
const V = [octets(6_000, 1), octets(7_000, 2), octets(8_000, 3)] as const;

describe('anciennes versions', () => {
  it('reçues par tous, elles partent ; la version en cours reste ; rien ne se perd chez personne', async () => {
    const { bo, projet } = await projetPartage();
    await troisVersions(projet, V);
    await tour(ana, bo, ana);
    expect(gros()).toHaveLength(3);
    sansAttendre();
    await tour(bo, ana, ana, bo, ana);
    expect(gros()).toHaveLength(1);
    expect(statSync(gros()[0]!).size).toBeGreaterThan(8_000);
    for (const o of [ana, bo]) {
      for (const v of V) expect(lu(o, v)).toEqual(v);
      expect((await o.call('team.exchange')).files).toBeUndefined();
    }
    // Et l'état ne bouge plus.
    await tour(bo, ana, bo);
    expect(gros()).toHaveLength(1);
  });

  it('elles restent trente jours après que chacun les a', async () => {
    const { bo, projet } = await projetPartage();
    await troisVersions(projet, V);
    sansAttendre(TEMPS.uncitedMs);
    await tour(ana, bo, ana, bo, ana);
    expect(gros()).toHaveLength(3);
    const dates = ana.s.db.all<{ at: string | null }>('SELECT uncited_at AS at FROM team_files_sent WHERE uncited_at IS NOT NULL');
    expect(dates).toHaveLength(2);
    await tour(ana);
    expect(ana.s.db.all('SELECT uncited_at AS at FROM team_files_sent WHERE uncited_at IS NOT NULL')).toEqual(dates);
  });

  it('un ordinateur qui n’a pas tout reçu, ou qui n’a rien dit, les retient toutes', async () => {
    const { projet } = await projetPartage();
    const cy = await ordinateur('Cy');
    await admet(ana, cy);
    await ana.call('team.setAccess', { projectId: projet, memberId: (await membre(cy)).id, access: { kind: 'profile', profileId: (await profil('Lecture')).id } });
    await troisVersions(projet, V);
    sansAttendre();
    await tour(ana, ana, ana);
    expect(gros()).toHaveLength(3);
  });

  it('seul dans le projet, rien ne part : le dossier est la seule autre copie', async () => {
    const { bo, projet } = await projetPartage();
    await troisVersions(projet, V);
    await tour(ana, bo);
    await ana.call('team.removeMember', { memberId: (await membre(bo)).id });
    sansAttendre();
    await tour(ana, ana, ana);
    expect(gros()).toHaveLength(3);
  });

  it('une personne arrivée après les reçoit toutes, puis elles repartent', async () => {
    const { bo, projet } = await projetPartage();
    await troisVersions(projet, V);
    sansAttendre();
    await tour(ana, bo, ana, bo, ana);
    expect(gros()).toHaveLength(1);
    const cy = await ordinateur('Cy');
    await admet(ana, cy);
    await ana.call('team.setAccess', { projectId: projet, memberId: (await membre(cy)).id, access: { kind: 'profile', profileId: (await profil('Lecture')).id } });
    await tour(ana, bo, cy, ana, bo, cy);
    for (const v of V) expect(lu(cy, v)).toEqual(v);
    await tour(cy, ana, bo, cy, ana, bo);
    expect(gros()).toHaveLength(1);
  });

  it('perdue chez quelqu’un, elle revient d’elle-même', async () => {
    const { bo, projet } = await projetPartage();
    await troisVersions(projet, V);
    sansAttendre();
    await tour(ana, bo, ana, bo, ana);
    await perd(bo);
    await tour(bo, ana, bo);
    for (const v of V) expect(lu(bo, v)).toEqual(v);
  });

  it('une liste fausse n’empêche personne de recevoir : la demande l’emporte', async () => {
    const { bo, projet } = await projetPartage();
    await troisVersions(projet, V);
    sansAttendre();
    await tour(ana, bo, ana, bo, ana);
    expect(gros()).toHaveLength(1);
    // Bo n'a plus la première version, et sa liste, restée dans le dossier, dit encore qu'il l'a.
    await perd(bo);
    const { FileReceipts } = await import('../../src/backend/modules/team/files/receipts');
    const vraie = FileReceipts.prototype.tell;
    FileReceipts.prototype.tell = async () => undefined;
    try {
      await tour(bo, ana, bo);
      expect(a(bo, V[0])).toBe(false);
      FILE_TIMES.unreadableMs = 0;
      await tour(bo, bo, ana, bo);
      expect(lu(bo, V[0])).toEqual(V[0]);
    } finally {
      FileReceipts.prototype.tell = vraie;
    }
  });

  it('la clé du projet change : rien n’est redéposé pour autant', async () => {
    const { bo, projet } = await projetPartage();
    const cy = await ordinateur('Cy');
    await admet(ana, cy);
    await ana.call('team.setAccess', { projectId: projet, memberId: (await membre(cy)).id, access: { kind: 'profile', profileId: (await profil('Lecture')).id } });
    await troisVersions(projet, V);
    sansAttendre();
    await tour(ana, bo, cy, ana, bo, cy, ana);
    expect(gros()).toHaveLength(1);
    await ana.call('team.removeMember', { memberId: (await membre(cy)).id });
    await tour(ana, ana);
    expect(gros()).toHaveLength(1);
    await tour(bo, ana, bo, ana);
    expect(gros()).toHaveLength(1);
  });

  it('un même contenu encore en cours ailleurs reste', async () => {
    const { bo, projet } = await projetPartage();
    await troisVersions(projet, V);
    await ana.call('documents.importFile', { projectId: projet, typeKey: 'document', title: 'Autre', sourcePath: fichier('autre.bin', V[0]) });
    sansAttendre();
    await tour(ana, bo, ana, bo, ana);
    expect(gros()).toHaveLength(2);
  });

  it('effacé pour de bon après son départ du dossier, le document disparaît partout', async () => {
    const { bo, projet } = await projetPartage();
    const id = await troisVersions(projet, V);
    sansAttendre();
    await tour(ana, bo, ana, bo, ana);
    await ana.call('items.delete', { id, rev: (await ana.call('items.get', { id })).rev });
    await ana.call('trash.purge', { projectId: projet, targets: [{ kind: 'item', id }] });
    await tour(ana, bo, ana, bo);
    expect(gros()).toEqual([]);
    for (const o of [ana, bo]) for (const v of V) expect(a(o, v)).toBe(false);
  });

  it('un gros fichier en morceaux part et revient en entier', async () => {
    const { bo, projet } = await projetPartage();
    const lourd = octets(PART_BYTES + 5_000, 9);
    await troisVersions(projet, [lourd, V[1]]);
    sansAttendre();
    await tour(ana, bo, ana, bo, ana);
    expect(gros()).toHaveLength(1);
    const cy = await ordinateur('Cy');
    await admet(ana, cy);
    await ana.call('team.setAccess', { projectId: projet, memberId: (await membre(cy)).id, access: { kind: 'profile', profileId: (await profil('Lecture')).id } });
    await tour(ana, bo, cy, ana, bo, cy);
    expect(empreinte(lu(cy, lourd))).toBe(empreinte(lourd));
  });
});
