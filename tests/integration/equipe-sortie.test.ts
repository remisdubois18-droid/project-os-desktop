/** D-548 : ce que deviennent les projets partagés quand un accès se retire, et quand on quitte l'équipe. Vraie équipe, vrai dossier partagé. */
import { mkdirSync, readdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { FILE_TIMES } from '../../src/backend/modules/team/files/files';
import { teamHere } from '../../src/backend/modules/team/rights/port';
import { teamRightNote } from '../../src/core/domain/project-writable';
import { admet, ana, dossier, env, equipeAssemblee, membre, ordinateur, parFichier, passage, profil, projetPartage, renomme, soi, tour, type Ordinateur } from '../helpers/equipe-assemblee';

equipeAssemblee();

const ferme = async (o: Ordinateur, projectId: string) => (await o.call('projects.get', { id: projectId })).project.teamRights?.closed;
const libre = async (o: Ordinateur, projectId: string) => (await o.call('projects.get', { id: projectId })).project.teamRights === undefined;
const cree = (o: Ordinateur, projectId: string, title: string) => o.call('items.create', { projectId, typeKey: 'action', title });
const retire = (o: Ordinateur, projectId: string) => o.call('team.dropProjectCopy', { projectId });
const donne = async (qui: Ordinateur, projectId: string, nom = 'Modification') =>
  ana.call('team.setAccess', { projectId, memberId: (await membre(qui)).id, access: { kind: 'profile', profileId: (await profil(nom)).id } });
const sansAcces = async (qui: Ordinateur, projectId: string) => ana.call('team.setAccess', { projectId, memberId: (await membre(qui)).id, access: { kind: 'none' } });
const depart = async (o: Ordinateur) => o.call('team.removeMember', { memberId: (await membre(o)).id });

/** En plus du projet d'Ana, ouvert en Modification, Bo partage le sien avec elle. */
async function deuxProjets() {
  const { bo, projet } = await projetPartage();
  const sien = (await bo.call('projects.create', { name: 'Projet de Bo', code: 'PBO', methodKey: 'builtin.simple' })).id;
  const fiche = (await cree(bo, sien, 'Écrite avant')).id;
  await bo.call('team.shareProject', { projectId: sien, access: [{ memberId: (await membre(ana)).id, access: { kind: 'profile', profileId: (await profil('Modification')).id } }] });
  await tour(bo, ana, bo);
  return { bo, projet, sien, fiche };
}

/** Un numéro de lot n'a qu'un contenu, quel que soit l'ordinateur qui le tient. */
function numerosUniques(...postes: Ordinateur[]): void {
  const connus = new Map<string, string>();
  for (const o of postes)
    for (const l of o.s.db.all<{ at: string; sha256: string }>("SELECT scope || ' ' || device_id || ' ' || seq AS at, sha256 FROM team_ops WHERE sha256 IS NOT NULL UNION ALL SELECT scope || ' ' || device_id || ' ' || seq, sha256 FROM team_links")) {
      expect(connus.get(l.at) ?? l.sha256, l.at).toBe(l.sha256);
      connus.set(l.at, l.sha256);
    }
  for (const o of postes) expect(JSON.stringify(o.s.db.all('SELECT acts FROM team_acts')), o.nom).not.toContain('device-forked');
}

it('avant de partir, l’échange dit que des fichiers sont encore en route', async () => {
  const { bo, fiche } = await projetPartage();
  const { afterMs, smallBytes } = FILE_TIMES;
  try {
    // Un seul fichier par passage.
    Object.assign(FILE_TIMES, { afterMs: -1, smallBytes: 0 });
    for (const n of [1, 2, 3]) {
      const chemin = join(env.root, `plan-${n}.pdf`);
      writeFileSync(chemin, `Plan ${n}`.repeat(500));
      await bo.call('cardfile.add', { itemId: fiche, sourcePath: chemin });
    }
    expect(await passage(bo)).toMatchObject({ toSend: 0, problem: null, filesLeft: true });
  } finally {
    Object.assign(FILE_TIMES, { afterMs, smallBytes });
  }
  expect((await passage(bo)).filesLeft).toBeUndefined();
  await depart(bo);
  await tour(ana);
  for (const f of (await ana.call('cardfile.list', { itemId: fiche })).files) expect(readFileSync(f.absolutePath!, 'utf8')).toContain('Plan');
}, 90_000);

describe('accès retiré, toujours dans l’équipe', () => {
  it('le projet dit depuis quand, reste en lecture, et se retire de cet ordinateur seulement', async () => {
    const { bo, projet } = await projetPartage();
    expect(await ferme(bo, projet)).toBeUndefined();
    await expect(retire(bo, projet)).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await sansAcces(bo, projet);
    await cree(bo, projet, 'Jamais partie');
    await tour(ana, bo);
    const { project: p } = await bo.call('projects.get', { id: projet });
    expect(p.teamRights?.closed).toEqual({ why: 'access', at: expect.stringMatching(/^20\d\d-/), removable: true });
    expect(teamRightNote(p)).toMatch(/^Ce projet ne vous est plus ouvert depuis le \d\d\/\d\d\/\d{4}\. Vous gardez ce que vous avez reçu, en lecture\.$/);
    await expect(cree(bo, projet, 'Refusée')).rejects.toThrow(teamRightNote(p)!);
    expect((await bo.call('team.project', { projectId: projet })).copy).toEqual({ unsent: 1, folder: null });

    await retire(bo, projet);
    expect(await bo.call('projects.list')).toEqual([]);
    await expect(retire(bo, projet)).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await tour(bo, ana, bo);
    expect(await ana.fiches(projet)).toEqual(['Écrire le cahier des charges']);
  }, 90_000);

  it('ne retire ni un projet à soi, ni une copie que l’équipe ne limite pas', async () => {
    const { bo, projet, sien } = await deuxProjets();
    await expect(retire(bo, sien)).rejects.toMatchObject({ code: 'FORBIDDEN' });
    const seul = (await bo.call('projects.create', { name: 'Seul', code: 'SEUL', methodKey: 'builtin.simple' })).id;
    await expect(retire(bo, seul)).rejects.toMatchObject({ code: 'FORBIDDEN' });
    const cleo = await ordinateur('Cléo');
    await expect(cleo.call('team.dropProjectCopy', { projectId: projet })).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await parFichier(ana, cleo, projet);
    await admet(ana, cleo);
    await expect(retire(cleo, projet)).rejects.toMatchObject({ code: 'FORBIDDEN' });
  }, 90_000);

  it('accès rendu : il revient en entier, et une saisie faite avant d’avoir tout relu ne reprend aucun numéro', async () => {
    const { bo, projet, fiche } = await projetPartage();
    await cree(bo, projet, 'De Bo');
    await renomme(bo, fiche, 'Repris par Bo');
    await tour(bo, ana);
    await sansAcces(bo, projet);
    await tour(ana, bo);
    await retire(bo, projet);
    await donne(bo, projet);
    await tour(ana);
    // Les lots de Bo sont annoncés dans le dossier, mais pas encore arrivés jusqu'à lui.
    const sous = join(dossier, '.project-os-equipe', soi(bo).device_id);
    const lots = readdirSync(sous).filter((n) => n.includes(projet)).map((n) => join(sous, n));
    expect(lots.length).toBeGreaterThan(0);
    for (const l of lots) renameSync(l, `${l}.en-chemin`);
    await passage(bo);
    const ecrit = await cree(bo, projet, 'Écrite aussitôt').then(() => true, () => false);
    for (const l of lots) renameSync(`${l}.en-chemin`, l);
    await bo.call('workspace.close');
    await bo.demarre(false);
    for (let i = 0; i < 4; i++) await passage(bo).then(() => tour(ana));
    await cree(bo, projet, 'Écrite ensuite');
    await tour(bo, ana, bo, ana);
    const attendu = ['De Bo', ...(ecrit ? ['Écrite aussitôt'] : []), 'Écrite ensuite', 'Repris par Bo'].sort();
    for (const o of [ana, bo]) expect(await o.fiches(projet), o.nom).toEqual(attendu);
    numerosUniques(ana, bo);
  }, 120_000);

  it('le dossier des documents reste en place, avec ses fichiers', async () => {
    const { bo, projet, fiche } = await projetPartage();
    const documents = join(env.root, 'documents');
    mkdirSync(documents);
    await bo.call('projectfolder.move', { projectId: projet, folderPath: documents });
    const source = join(env.root, 'plan.txt');
    writeFileSync(source, 'Le plan');
    await bo.call('cardfile.add', { itemId: fiche, sourcePath: source });
    await tour(bo, ana);
    const contenu = () => readdirSync(documents, { recursive: true, withFileTypes: true }).filter((f) => f.isFile()).map((f) => [f.name, readFileSync(join(f.parentPath, f.name)).length]).sort();
    const avant = contenu();
    expect(avant.length).toBeGreaterThan(1);
    await sansAcces(bo, projet);
    await tour(ana, bo);
    expect((await bo.call('team.project', { projectId: projet })).copy).toEqual({ unsent: 0, folder: documents });
    await retire(bo, projet);
    await bo.call('workspace.close');
    await bo.demarre(false);
    await tour(bo);
    expect(contenu()).toEqual(avant);
  }, 90_000);
});

describe('équipe quittée', () => {
  /** Les projets de Bo sont à lui seul ; celui d'Ana se lit, se retire, et rien ne part. */
  async function apresDepart(bo: Ordinateur, projet: string, sien: string): Promise<void> {
    const vue = await bo.call('team.overview');
    expect(vue).toMatchObject({ kind: 'removed', projects: [{ id: sien, name: 'Projet de Bo', free: true, removable: false }, { id: projet, name: 'Site public', free: false, removable: true }] });
    expect(await libre(bo, sien)).toBe(true);
    await cree(bo, sien, 'Après le départ');
    await expect(retire(bo, sien)).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(await ferme(bo, projet)).toMatchObject({ why: 'left', removable: true });
    expect(teamRightNote((await bo.call('projects.get', { id: projet })).project)).toMatch(/^Vous ne faites plus partie de l’équipe depuis le .* en lecture\.$/);
    await expect(cree(bo, projet, 'Refusée')).rejects.toThrow('Vous ne faites plus partie de l’équipe');
    await passage(bo);
    await tour(ana);
    expect(await ana.fiches(sien)).toEqual(['Écrite avant']);
    expect(await bo.call('team.exchange')).toMatchObject({ toSend: 0, waiting: 0 });
    await bo.call('workspace.close');
    await bo.demarre(false);
    await passage(bo);
    expect(await libre(bo, sien)).toBe(true);
    await retire(bo, projet);
    expect((await bo.call('projects.list')).map((p) => p.id)).toEqual([sien]);
  }

  it('de soi-même : ses projets redeviennent libres dès le geste', async () => {
    const { bo, projet, sien } = await deuxProjets();
    await depart(bo);
    await apresDepart(bo, projet, sien);
    // Le départ est parti, et lui seul.
    expect((await ana.equipe()).members.map((m) => m.devices.length)).toEqual([1, 0]);
    expect(await ana.fiches(projet)).toEqual(['Écrire le cahier des charges']);
  }, 90_000);

  it('retiré par un administrateur : de même, au passage qui l’apprend', async () => {
    const { bo, projet, sien } = await deuxProjets();
    await ana.call('team.removeMember', { memberId: (await membre(bo)).id });
    await tour(ana);
    await passage(bo);
    await apresDepart(bo, projet, sien);
  }, 90_000);

  it('un accès de responsable perdu avant le départ ne rend rien', async () => {
    const { bo, sien } = await deuxProjets();
    const lui = (await membre(bo)).id;
    await ana.call('team.setAccess', { projectId: sien, memberId: (await membre(ana)).id, access: { kind: 'owner' } });
    await donne(bo, sien, 'Lecture');
    await ana.call('team.removeMember', { memberId: lui });
    await tour(ana);
    await passage(bo);
    expect(await ferme(bo, sien)).toMatchObject({ why: 'left', removable: true });
  }, 90_000);

  it('second ordinateur retiré : ses projets s’y lisent seulement, et se modifient sur l’autre', async () => {
    const { bo, projet, sien } = await deuxProjets();
    const bo2 = await ordinateur('Bo2');
    await admet(bo, bo2, false, (await membre(bo)).id);
    await tour(ana, bo, bo2, ana, bo2);
    expect(await bo2.fiches(sien)).toEqual(['Écrite avant']);
    await bo.call('team.removeDevice', { deviceId: soi(bo2).device_id });
    await tour(bo, ana);
    await passage(bo2);
    expect(await bo2.call('team.overview')).toMatchObject({ kind: 'removed', elsewhere: true });
    expect(await ferme(bo2, sien)).toMatchObject({ why: 'device', removable: false });
    expect(await ferme(bo2, projet)).toMatchObject({ why: 'device', removable: true });
    await expect(cree(bo2, sien, 'Refusée')).rejects.toThrow('Cet ordinateur ne fait plus partie de l’équipe');
    await expect(retire(bo2, sien)).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await cree(bo, sien, 'Sur l’autre');
    await tour(bo, ana);
    expect(await ana.fiches(sien)).toEqual(['Sur l’autre', 'Écrite avant']);
  }, 90_000);

  it('deux ordinateurs qui se sont retirés l’un l’autre : rien ne change avant la réponse d’un administrateur', async () => {
    const { bo, projet, sien } = await deuxProjets();
    const bo2 = await ordinateur('Bo2');
    await admet(bo, bo2, false, (await membre(bo)).id);
    await tour(ana, bo, bo2, ana, bo2);
    await bo.call('team.removeDevice', { deviceId: soi(bo2).device_id });
    await bo2.call('team.removeDevice', { deviceId: soi(bo).device_id });
    for (let i = 0; i < 2; i++) for (const o of [bo, bo2, ana]) await passage(o);
    for (const o of [bo, bo2]) {
      expect(teamHere(o.s)!.state.listConflicts(), o.nom).toHaveLength(1);
      expect(await o.call('team.overview'), o.nom).toMatchObject({ kind: 'removed', toSettle: true, projects: [{ free: false, removable: false }, { free: false, removable: false }] });
      for (const p of [projet, sien]) expect(await ferme(o, p), o.nom).toMatchObject({ why: 'waiting', removable: false });
    }
    await ana.call('team.removeDevice', { deviceId: soi(bo2).device_id });
    for (let i = 0; i < 2; i++) for (const o of [ana, bo, bo2]) await passage(o);
    // Celui que l'administrateur garde revient sans invitation ; l'autre reste sorti.
    expect(await ferme(bo, sien)).toBeUndefined();
    expect(await ferme(bo2, sien)).toMatchObject({ why: 'device', removable: false });
    await cree(bo, sien, 'De retour');
    await tour(bo, ana);
    expect(await ana.fiches(sien)).toEqual(['De retour', 'Écrite avant']);
    expect(await ferme(bo2, sien)).toMatchObject({ removable: false });
  }, 120_000);
});

describe('retour dans l’équipe', () => {
  it('sans changement : la copie se relie, et les échanges reprennent dans les deux sens', async () => {
    const { bo, projet, sien, fiche } = await deuxProjets();
    const lui = (await membre(bo)).id;
    await depart(bo);
    await passage(bo);
    await tour(ana);
    await cree(ana, sien, 'Pendant l’absence');
    await cree(ana, projet, 'Chez Ana');
    await tour(ana);
    await admet(ana, bo, false, lui);
    await tour(ana, bo, ana, bo);
    expect(await bo.fiches(sien)).toEqual(['Pendant l’absence', 'Écrite avant']);
    expect(await bo.fiches(projet)).toEqual(['Chez Ana', 'Écrire le cahier des charges']);
    expect((await bo.equipe()).projects.map((p) => p.notice)).toEqual([undefined, undefined]);
    await renomme(bo, fiche, 'Reprise');
    await cree(bo, projet, 'De Bo');
    await tour(bo, ana, bo);
    for (const o of [ana, bo]) {
      expect(await o.fiches(sien), o.nom).toEqual(['Pendant l’absence', 'Reprise']);
      expect(await o.fiches(projet), o.nom).toEqual(['Chez Ana', 'De Bo', 'Écrire le cahier des charges']);
    }
    numerosUniques(ana, bo);
  }, 120_000);

  it('avec une saisie faite juste avant le départ : elle part avec lui, et la copie se relie', async () => {
    const { bo, sien } = await deuxProjets();
    const lui = (await membre(bo)).id;
    await cree(bo, sien, 'Juste avant');
    await depart(bo);
    expect(await libre(bo, sien)).toBe(true);
    await tour(bo, ana);
    expect(await ana.fiches(sien)).toEqual(['Juste avant', 'Écrite avant']);
    await admet(ana, bo, false, lui);
    await tour(ana, bo, ana, bo);
    expect((await bo.equipe()).projects.map((p) => p.notice)).toEqual([undefined, undefined]);
    await cree(bo, sien, 'De retour');
    await tour(bo, ana);
    expect(await ana.fiches(sien)).toEqual(['De retour', 'Juste avant', 'Écrite avant']);
  }, 120_000);

  it('la copie d’un autre projet retirée entre-temps : celui qui la citait se relie', async () => {
    const { bo, projet, sien, fiche } = await deuxProjets();
    const lui = (await membre(bo)).id;
    const [vers] = await bo.call('items.list', { projectId: projet });
    await bo.call('links.create', { projectId: sien, fromId: fiche, toId: vers!.id, kind: 'depends_on' });
    await tour(bo, ana, bo);
    await depart(bo);
    await passage(bo);
    await retire(bo, projet);
    await tour(ana);
    await admet(ana, bo, false, lui);
    await tour(ana, bo, ana, bo);
    expect((await bo.equipe()).projects.map((p) => p.notice)).toEqual([undefined, undefined]);
    await cree(bo, sien, 'De retour');
    await tour(bo, ana);
    expect(await ana.fiches(sien)).toEqual(['De retour', 'Écrite avant']);
  }, 120_000);

  it('avec une saisie faite pendant l’absence : la copie reste à part, passage après passage', async () => {
    const { bo, sien } = await deuxProjets();
    const lui = (await membre(bo)).id;
    await depart(bo);
    await cree(bo, sien, 'À part');
    await passage(bo);
    await tour(ana);
    await admet(ana, bo, false, lui);
    for (let i = 0; i < 3; i++) await tour(ana, bo);
    expect((await bo.equipe()).projects.find((p) => p.id === sien)).toMatchObject({ notice: 'copy' });
    await cree(bo, sien, 'À part, encore');
    await tour(bo, ana, bo);
    expect(await ana.fiches(sien)).toEqual(['Écrite avant']);
    expect(await bo.fiches(sien)).toEqual(['À part', 'À part, encore', 'Écrite avant']);
    expect((await bo.call('team.exchange')).toSend).toBe(0);
  }, 120_000);

  it('retiré puis réinvité par un administrateur : un accès rendu relie la copie inchangée, telle que l’équipe la voit', async () => {
    const { bo, sien } = await deuxProjets();
    // Partie après le retrait, avant de l'apprendre : l'équipe ne la retient pas.
    await ana.call('team.removeMember', { memberId: (await membre(bo)).id });
    await cree(bo, sien, 'Trop tard');
    await tour(bo);
    await tour(ana);
    await passage(bo);
    expect(await libre(bo, sien)).toBe(true);
    await admet(ana, bo);
    await donne(bo, sien);
    for (let i = 0; i < 3; i++) await tour(ana, bo);
    expect((await bo.equipe()).projects.map((p) => p.notice)).toEqual([undefined]);
    expect(await ana.fiches(sien)).toEqual(['Écrite avant']);
    expect(await bo.fiches(sien)).toEqual(['Écrite avant']);
  }, 120_000);
});
