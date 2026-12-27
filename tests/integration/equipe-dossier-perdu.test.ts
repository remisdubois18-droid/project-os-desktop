/** Dossier de l'équipe perdu ou vidé (D-546) : un administrateur fait repartir l'équipe dans un dossier vide, et rien de ce que chacun avait reçu ne manque. */
import { cpSync, existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { teamChangesOf } from '../../src/backend/modules/team/changes/service';
import { EXCHANGE_TIMES } from '../../src/backend/modules/team/transport/exchange';
import { TEAM_FOLDER_CAUSES } from '../../src/backend/modules/team/transport/folder/causes';
import { TEAM_DIR } from '../../src/backend/modules/team/transport/folder/layout';
import { TEAM_LIMITS } from '../../src/core/contracts/team';
import { admet, ana, dossier, env, equipeAssemblee, membre, ordinateur, passage, portee, profil, projetPartage, renomme, soi, tour, type Ordinateur } from '../helpers/equipe-assemblee';
import { ServeurEssai } from '../helpers/equipe-serveur';
import { etat } from '../helpers/etat-equipe';

equipeAssemblee();

const ecrit = (o: Ordinateur, projectId: string, title: string) => o.call('items.create', { projectId, typeKey: 'action', title });
/** Un texte assez long pour partir à part des lots. */
const ecritLong = (o: Ordinateur, projectId: string, title: string) => {
  Object.assign(TEAM_LIMITS, { cellChars: 200 });
  return o.call('items.create', { projectId, typeKey: 'action', title, fields: { description: 'é'.repeat(300) } });
};
const longs = (o: Ordinateur) => o.s.db.get<{ n: number }>("SELECT count(*) AS n FROM team_rows WHERE cells LIKE '%\"large\"%'")!.n;
const ouvre = async (projectId: string, o: Ordinateur) => ana.call('team.setAccess', { projectId, memberId: (await membre(o)).id, access: { kind: 'profile', profileId: (await profil('Modification')).id } });
const vide = (nom: string): string => {
  const chemin = join(env.root, nom);
  mkdirSync(chemin);
  return chemin;
};
const perdu = () => rmSync(dossier, { recursive: true });
const essaie = (o: Ordinateur, folderPath: string) => o.call('team.checkPlace', { folderPath });
const repart = (o: Ordinateur, folderPath: string) => o.call('team.movePlace', { folderPath, restart: true });
const rejoint = (o: Ordinateur, folderPath: string) => o.call('team.movePlace', { folderPath });

/** Ana, Bo et Cy sur le même projet, chacun y a écrit, et tous ont tout reçu. */
async function trois() {
  const { bo, projet, fiche } = await projetPartage();
  const cy = await ordinateur('Cy');
  await admet(ana, cy);
  await ouvre(projet, cy);
  await tour(ana, cy, bo);
  await ecrit(bo, projet, 'De Bo');
  await ecrit(cy, projet, 'De Cy');
  await renomme(ana, fiche, 'Titre revu');
  await tour(bo, cy, ana, bo, cy);
  return { bo, cy, projet, fiche };
}
async function admetDans(folderPath: string, qui: Ordinateur, projet: string) {
  const { code } = await ana.call('team.invite', { who: { kind: 'new', name: qui.nom, personId: null, admin: false } });
  await ana.echange();
  await qui.call('team.join', { code, deviceLabel: `Poste ${qui.nom}`, folderPath });
  await tour(qui, ana, qui);
  await ana.call('team.answerRequest', { requestId: (await ana.equipe()).requests[0]!.id, accept: true });
  await tour(ana, qui, qui);
  await ouvre(projet, qui);
  await tour(ana, qui);
}
/** Les portées que tous suivent : celle des administrateurs (D-543) n'est que chez eux. */
const communes = (o: Ordinateur) => teamChangesOf(o.s).register.scopes().filter(({ key }) => key !== 'admins');
/** Tout est passé, et chacun montre la même chose, dans l'équipe et dans le projet. */
async function pareils(...postes: Ordinateur[]) {
  await tour(...postes, ...postes);
  const vu = async (o: Ordinateur) => {
    const changes = teamChangesOf(o.s);
    const equipe = await o.equipe();
    return {
      equipe: [equipe.members.map((m) => [m.id, m.name, m.admin, m.devices.map((d) => d.id).sort()]).sort(), equipe.profiles.map((p) => [p.name, p.cells])],
      portees: Object.fromEntries(communes(o).map(({ key, scope }) => [key, etat({ s: o.s, changes }, scope)])),
    };
  };
  const [premier, ...autres] = await Promise.all(postes.map(vu));
  for (const autre of autres) expect(autre).toEqual(premier);
  for (const o of postes) expect(await passage(o)).toMatchObject({ toSend: 0, waiting: 0, problem: null });
}
/** Le ménage de D-532, tel que chacun peut le faire une fois que tous ont tout reçu. */
function menage(...postes: Ordinateur[]) {
  const recu = (o: Ordinateur) => teamChangesOf(o.s).received();
  for (const o of postes) for (const { key } of communes(o)) {
    const others = postes.filter((x) => x !== o).map((x) => ({ deviceId: soi(x).device_id, received: recu(x)[key]!, made: recu(o)[key]?.[soi(x).device_id] ?? 0, teamMade: recu(o).team![soi(x).device_id] ?? 0 }));
    teamChangesOf(o.s).tidy(key, { deposited: 1e6, others });
  }
}
/** Lots qu'un ordinateur annonce dans une portée. */
const annonce = (ou: string, o: Ordinateur) => (JSON.parse(readFileSync(join(ou, TEAM_DIR, soi(o).device_id, 'ou-j-en-suis.json'), 'utf8')) as { scopes: Record<string, { first: number; seq: number }> }).scopes[portee(ana)]!;

describe('dossier perdu', () => {
  it('trois ordinateurs, dont un éteint : chacun remet ce qu’il avait envoyé, puis un nouvel arrivant voit tout', async () => {
    const { bo, cy, projet } = await trois();
    await ecrit(cy, projet, 'Pas encore envoyée');
    perdu();
    const neuf = vide('neuf');
    await ecrit(bo, projet, 'Pendant la panne');
    expect((await passage(bo)).problem?.message).toBe(TEAM_FOLDER_CAUSES.gone);
    expect(await essaie(ana, neuf)).toEqual({ state: 'empty', message: null, canRestart: true });
    expect(await repart(ana, neuf)).toMatchObject({ place: { folderPath: neuf }, toSend: 0, problem: null, carried: 'whole' });
    expect(await essaie(bo, neuf)).toEqual({ state: 'team', message: null });
    await rejoint(bo, neuf);
    await pareils(ana, bo);
    // Resté éteint tout ce temps.
    expect((await passage(cy)).problem?.message).toBe(TEAM_FOLDER_CAUSES.gone);
    await rejoint(cy, neuf);
    await pareils(ana, bo, cy);
    const di = await ordinateur('Di');
    await admetDans(neuf, di, projet);
    await pareils(ana, bo, cy, di);
    expect(await di.fiches(projet)).toEqual(['De Bo', 'De Cy', 'Pas encore envoyée', 'Pendant la panne', 'Titre revu']);
  }, 60_000);

  it('après un ménage, qui n’a laissé que le scellé des lots : rien ne manque, même pour un nouvel arrivant', async () => {
    const { bo, cy, projet } = await trois();
    await ecritLong(ana, projet, 'Long d’Ana');
    await tour(ana, bo, cy);
    menage(ana, bo, cy);
    expect(longs(cy)).toBeGreaterThan(0);
    expect(ana.s.db.get(`SELECT count(*) AS n FROM team_ops WHERE scope = ? AND json_extract(envelope, '$.data') <> ''`, portee(ana))).toEqual({ n: 0 });
    perdu();
    const neuf = vide('neuf');
    expect(await repart(ana, neuf)).toMatchObject({ toSend: 0, problem: null });
    for (const o of [bo, cy]) await rejoint(o, neuf);
    await ecrit(bo, projet, 'Après');
    await pareils(ana, bo, cy);
    const di = await ordinateur('Di');
    await admetDans(neuf, di, projet);
    await pareils(ana, bo, cy, di);
    expect(await di.fiches(projet)).toEqual(['Après', 'De Bo', 'De Cy', 'Long d’Ana', 'Titre revu']);
  }, 60_000);

  it('ce qui est effacé pour de bon ne revient pas ; les échanges continuent après lui', async () => {
    const { bo, cy, projet } = await trois();
    const { id } = await ecrit(bo, projet, 'À effacer');
    await tour(bo, ana, cy);
    const { rev } = await ana.call('items.get', { id });
    await ana.call('items.delete', { id, rev });
    await ana.call('trash.purge', { projectId: projet, targets: [{ kind: 'item', id }] });
    await tour(ana, bo, cy, ana, bo, cy);
    menage(ana, bo, cy);
    const avant = annonce(dossier, bo);
    perdu();
    const neuf = vide('neuf');
    await repart(ana, neuf);
    // Le dernier envoi de Bo était celui-là : il n'a rien d'autre à remettre après lui, et rien n'attend.
    expect(await rejoint(bo, neuf)).toMatchObject({ toSend: 0, problem: null });
    expect(annonce(neuf, bo).seq).toBeLessThan(avant.seq);
    await rejoint(cy, neuf);
    await ecrit(bo, projet, 'Après');
    await pareils(ana, bo, cy);
    expect(annonce(neuf, bo)).toMatchObject({ first: avant.seq + 1, seq: avant.seq + 1 });
    expect(await cy.fiches(projet)).toEqual(['Après', 'De Bo', 'De Cy', 'Titre revu']);
  }, 60_000);

  it('personne partie : ce qu’elle avait envoyé est remis par ceux qui l’ont reçu', async () => {
    const { bo, cy, projet } = await trois();
    await ecritLong(bo, projet, 'Long de Bo');
    await tour(bo, ana, cy);
    await ana.call('team.removeMember', { memberId: (await membre(bo)).id });
    await tour(ana, cy, ana, cy);
    menage(ana, cy);
    perdu();
    const neuf = vide('neuf');
    await repart(ana, neuf);
    const di = await ordinateur('Di');
    await admetDans(neuf, di, projet);
    await rejoint(cy, neuf);
    await pareils(ana, cy, di);
    expect(await di.fiches(projet)).toEqual(['De Bo', 'De Cy', 'Long de Bo', 'Titre revu']);
    expect(longs(di)).toBeGreaterThan(0);
  }, 60_000);

  it('invitation pas encore utilisée, et demande en cours quand le dossier se vide', async () => {
    const { projet } = await trois();
    const inviter = async (name: string) => (await ana.call('team.invite', { who: { kind: 'new', name, personId: null, admin: false } })).code;
    const [codeDi, codeEve] = [await inviter('Di'), await inviter('Eve')];
    await ana.echange();
    const [di, eve] = [await ordinateur('Di'), await ordinateur('Eve')];
    await di.call('team.join', { code: codeDi, deviceLabel: 'P', folderPath: dossier });
    await di.echange();
    rmSync(join(dossier, TEAM_DIR), { recursive: true });
    await repart(ana, dossier);
    await tour(di, ana, di);
    await eve.call('team.join', { code: codeEve, deviceLabel: 'P', folderPath: dossier });
    await tour(eve, ana, eve);
    for (const { id } of (await ana.equipe()).requests) await ana.call('team.answerRequest', { requestId: id, accept: true });
    rmSync(join(dossier, TEAM_DIR), { recursive: true });
    await repart(ana, dossier);
    await tour(di, eve, di, eve);
    expect((await ana.equipe()).members.map((m) => m.name).sort()).toEqual(['Ana', 'Bo', 'Cy', 'Di', 'Eve']);
    for (const o of [di, eve]) await ouvre(projet, o);
    await tour(ana, di, eve);
    await pareils(ana, di, eve);
  }, 60_000);

  it('vidé sur place, à côté d’autres fichiers : une fois l’équipe repartie, les autres n’ont rien à faire', async () => {
    const { bo, cy, projet } = await trois();
    writeFileSync(join(dossier, 'Notes.txt'), 'à garder');
    rmSync(join(dossier, TEAM_DIR), { recursive: true });
    await ecrit(bo, projet, 'Pendant');
    expect((await passage(bo)).problem?.message).toBe(TEAM_FOLDER_CAUSES.noTeam);
    expect(existsSync(join(dossier, TEAM_DIR))).toBe(false);
    expect(await essaie(ana, dossier)).toMatchObject({ canRestart: true });
    await expect(rejoint(ana, dossier)).rejects.toMatchObject({ details: { cause: 'noTeam' } });
    await repart(ana, dossier);
    await pareils(ana, bo, cy);
    expect(await cy.fiches(projet)).toContain('Pendant');
    expect(readFileSync(join(dossier, 'Notes.txt'), 'utf8')).toBe('à garder');
    // Vidé une seconde fois, sans rien de neuf à dire : ce que chacun a reçu se dit de nouveau.
    rmSync(join(dossier, TEAM_DIR), { recursive: true });
    await repart(ana, dossier);
    EXCHANGE_TIMES.noteMs = 0;
    await tour(bo, cy, bo, cy);
    for (const o of [ana, bo, cy]) expect(existsSync(join(dossier, TEAM_DIR, soi(o).device_id, 'recu.json'))).toBe(true);
  }, 60_000);

  it('refusé : un simple membre, un dossier où il y a autre chose, le dossier d’une autre équipe', async () => {
    const { bo } = await projetPartage();
    perdu();
    const [neuf, plein, autre] = [vide('neuf'), vide('plein'), vide('autre')];
    writeFileSync(join(plein, 'Notes.txt'), '');
    writeFileSync(join(neuf, '.DS_Store'), '');
    expect(await essaie(bo, neuf)).toMatchObject({ state: 'empty', canRestart: false, message: expect.stringContaining('seul un administrateur') });
    await expect(repart(bo, neuf)).rejects.toThrow(/seul un administrateur.*choisissez le même dossier que lui/);
    expect(await essaie(ana, plein)).toMatchObject({ state: 'empty', canRestart: false, message: expect.stringContaining('dossier vide') });
    await expect(repart(ana, plein)).rejects.toThrow(/contient autre chose/);
    const eve = await ordinateur('Eve');
    expect(await essaie(eve, neuf)).toEqual({ state: 'empty', message: null });
    await eve.call('team.create', { name: 'Autre', memberName: 'Eve', personId: null, deviceLabel: 'P', folderPath: autre });
    await expect(repart(ana, autre)).rejects.toMatchObject({ details: { cause: 'otherTeam' } });
    for (const d of [neuf, plein]) expect(existsSync(join(d, TEAM_DIR))).toBe(false);
    expect((await ana.call('team.exchange')).place).toMatchObject({ folderPath: dossier });
    // Un autre administrateur est passé le premier : sa marque est la bonne.
    await repart(ana, neuf);
    expect(await repart(ana, neuf)).toMatchObject({ problem: null });
    expect(await rejoint(bo, neuf)).toMatchObject({ problem: null });
  }, 60_000);

  it('deux administrateurs, deux dossiers : rien n’est perdu quand l’un rejoint l’autre', async () => {
    const { bo, cy, projet } = await trois();
    await ana.call('team.setAdmin', { memberId: (await membre(bo)).id, admin: true });
    await tour(ana, bo, cy);
    perdu();
    const [ici, la] = [vide('ici'), vide('la')];
    await repart(ana, ici);
    await repart(bo, la);
    await rejoint(cy, la);
    await ecrit(ana, projet, 'D’un côté');
    await ecrit(bo, projet, 'De l’autre');
    await tour(ana, bo, cy, bo);
    expect(await ana.fiches(projet)).not.toContain('De l’autre');
    for (const o of [bo, cy]) await rejoint(o, ici);
    await pareils(ana, bo, cy);
    expect(await cy.fiches(projet)).toEqual(['De Bo', 'De Cy', 'De l’autre', 'D’un côté', 'Titre revu']);
  }, 60_000);

  it('un ordinateur resté sur l’ancien dossier, qui marche encore : ce qu’il y a écrit le suit', async () => {
    const { bo, cy, projet } = await trois();
    const neuf = vide('neuf');
    await repart(ana, neuf);
    await rejoint(cy, neuf);
    await ecrit(bo, projet, 'Dans l’ancien');
    await ecrit(ana, projet, 'Dans le neuf');
    // Son geste part quand même, et l'écran lui dit que les autres sont ailleurs.
    expect((await bo.call('team.exchangeNow')).problem?.message).toContain('échange maintenant à un autre endroit');
    await tour(ana, cy);
    await rejoint(bo, neuf);
    await pareils(ana, bo, cy);
    // L'ancien dossier revient à sa place, avec moins que le neuf : personne ne s'en sert plus.
    expect(await cy.fiches(projet)).toEqual(expect.arrayContaining(['Dans l’ancien', 'Dans le neuf']));
  }, 60_000);

  it('une copie de sauvegarde remise dans le dossier vidé : ce qui lui manque y est remis', async () => {
    const { bo, cy, projet } = await trois();
    const copie = join(env.root, 'copie');
    cpSync(dossier, copie, { recursive: true });
    await ecrit(bo, projet, 'Après la copie');
    await tour(bo, ana, cy);
    await ana.call('team.removeMember', { memberId: (await membre(bo)).id });
    await tour(ana, cy, ana);
    perdu();
    renameSync(copie, dossier);
    await tour(ana, cy);
    const di = await ordinateur('Di');
    await admetDans(dossier, di, projet);
    await pareils(ana, cy, di);
    expect(await di.fiches(projet)).toContain('Après la copie');
  }, 60_000);

  it('base restaurée, puis dossier perdu : ce que l’ancienne identité avait envoyé est remis aussi', async () => {
    const { bo, cy, projet } = await trois();
    const copie = join(env.root, 'copie-bo');
    await bo.call('workspace.close');
    cpSync(bo.espace, copie, { recursive: true });
    await bo.demarre(false);
    await ecrit(bo, projet, 'Partie avant la panne');
    await tour(bo, ana, cy);
    await bo.call('workspace.close');
    rmSync(bo.espace, { recursive: true });
    renameSync(copie, bo.espace);
    await bo.demarre(false);
    await tour(bo, bo, ana, bo, cy);
    perdu();
    const neuf = vide('neuf');
    await repart(ana, neuf);
    await rejoint(bo, neuf);
    const di = await ordinateur('Di');
    await admetDans(neuf, di, projet);
    await rejoint(cy, neuf);
    await pareils(ana, bo, cy, di);
    expect(await di.fiches(projet)).toContain('Partie avant la panne');
  }, 60_000);

  it('base restaurée après la perte : sa nouvelle suite et l’ancienne, que d’autres avaient reçue, ne se mêlent pas', async () => {
    const { bo, cy, projet } = await trois();
    const copie = join(env.root, 'copie-bo');
    await bo.call('workspace.close');
    cpSync(bo.espace, copie, { recursive: true });
    await bo.demarre(false);
    for (const titre of ['Reçue de Cy seul', 'Celle-ci aussi']) await ecrit(bo, projet, titre);
    await tour(bo, cy);
    perdu();
    const neuf = vide('neuf');
    await repart(ana, neuf);
    await bo.call('workspace.close');
    rmSync(bo.espace, { recursive: true });
    renameSync(copie, bo.espace);
    await bo.demarre(false);
    await ecrit(bo, projet, 'Autre suite');
    await rejoint(bo, neuf);
    const { seq } = annonce(neuf, bo);
    await rejoint(cy, neuf);
    for (let i = 0; i < 3; i++) for (const o of [ana, bo, cy]) await passage(o);
    // Deux suites signées du même ordinateur : l'équipe l'écarte (D-533), et ce qu'il a déposé ici reste tel quel.
    expect(await bo.call('team.overview')).toMatchObject({ kind: 'removed' });
    expect(annonce(neuf, bo).seq).toBe(seq);
    await pareils(ana, cy);
  }, 60_000);
});

describe('avec un serveur', () => {
  let serveur: ServeurEssai;
  beforeEach(async () => (serveur = await new ServeurEssai().demarre(), undefined));
  afterEach(() => serveur.retire());

  it('serveur perdu : l’équipe repart dans un dossier vide', async () => {
    const { bo, cy, projet } = await trois();
    await ana.call('team.movePlace', { serverAddress: await serveur.adresseNeuve() });
    for (const o of [bo, cy]) await o.call('team.movePlace', { serverAddress: serveur.adresse() });
    await ecrit(bo, projet, 'Par le serveur');
    await tour(bo, ana, cy);
    await serveur.arrete();
    const neuf = vide('neuf');
    expect(await essaie(ana, neuf)).toMatchObject({ canRestart: true });
    expect(await repart(ana, neuf)).toMatchObject({ problem: null, toSend: 0, carried: 'nothing' });
    for (const o of [bo, cy]) await rejoint(o, neuf);
    await pareils(ana, bo, cy);
    expect(await cy.fiches(projet)).toContain('Par le serveur');
  }, 60_000);

  it('dossier perdu, serveur neuf : les envois d’une personne partie y sont remis par un administrateur', async () => {
    const { bo, cy, projet } = await trois();
    await ana.call('team.removeMember', { memberId: (await membre(bo)).id });
    await tour(ana, cy, ana);
    perdu();
    await ana.call('team.movePlace', { serverAddress: await serveur.adresseNeuve() });
    await cy.call('team.movePlace', { serverAddress: serveur.adresse() });
    await tour(ana, cy);
    const { code } = await ana.call('team.invite', { who: { kind: 'new', name: 'Di', personId: null, admin: false } });
    await ana.echange();
    const di = await ordinateur('Di');
    await di.call('team.join', { code, deviceLabel: 'P', serverAddress: serveur.adresse() });
    await tour(di, ana, di);
    await ana.call('team.answerRequest', { requestId: (await ana.equipe()).requests[0]!.id, accept: true });
    await tour(ana, di, di);
    await ouvre(projet, di);
    await pareils(ana, cy, di);
    expect(await di.fiches(projet)).toContain('De Bo');
  }, 60_000);
});
