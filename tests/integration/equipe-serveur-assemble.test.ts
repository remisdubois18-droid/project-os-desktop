/** Équipe assemblée par le petit serveur (D-541) : vrais projets, vraie boucle d'échange. */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { vaultLockedError } from '../../src/backend/app/secrets';
import { EXCHANGE_TIMES } from '../../src/backend/modules/team/transport/exchange';
import { SERVER_WATCH } from '../../src/backend/modules/team/transport/server/transport';
import { admet, ana, dossier, equipeAssemblee, ordinateur, passage, projetPartage, renomme, soi, tour, membre, type Ordinateur } from '../helpers/equipe-assemblee';
import type { AccessDevice } from '../../src/core/contracts/team-server';
import { ServeurEssai } from '../helpers/equipe-serveur';

equipeAssemblee();
let serveur: ServeurEssai;
beforeEach(async () => (serveur = await new ServeurEssai().demarre(), undefined));
afterEach(() => serveur.retire());
const admetServeur = async (par: Ordinateur, qui: Ordinateur) => {
  const { code } = await par.call('team.invite', { who: { kind: 'new', name: qui.nom, personId: null, admin: false } });
  await par.echange();
  await qui.call('team.join', { code, deviceLabel: `Poste ${qui.nom}`, serverAddress: serveur.adresse() });
  await tour(qui, par, qui);
  const [demande] = (await par.equipe()).requests;
  await par.call('team.answerRequest', { requestId: demande!.id, accept: true });
  await tour(par, qui, qui);
};

it('un projet partagé passe du dossier au serveur, et continue de s’échanger', async () => {
  const { bo, projet, fiche } = await projetPartage();
  await renomme(bo, fiche, 'Avant le serveur');
  await bo.echange();
  expect((await ana.call('team.movePlace', { serverAddress: await serveur.adresseNeuve() })).problem).toBeNull();
  expect((await bo.call('team.movePlace', { serverAddress: serveur.adresse() })).problem).toBeNull();
  await tour(ana, bo);
  expect(await ana.fiches(projet)).toEqual(['Avant le serveur']);
  await renomme(ana, fiche, 'Par le serveur');
  await ana.call('items.create', { projectId: projet, typeKey: 'action', title: 'Neuve' });
  await tour(ana, bo);
  expect(await bo.fiches(projet)).toEqual(['Neuve', 'Par le serveur']);

  await serveur.arrete();
  await renomme(bo, fiche, 'Pendant la panne');
  expect((await passage(bo)).problem).toMatchObject({ kind: 'unreachable' });
  await serveur.demarre();
  await tour(bo, ana);
  expect(await ana.fiches(projet)).toContain('Pendant la panne');

  const chloe = await ordinateur('Chloé');
  await admetServeur(ana, chloe);
  const modification = (await ana.equipe()).profiles.find((p) => p.name === 'Modification')!.id;
  await ana.call('team.setAccess', { projectId: projet, memberId: (await membre(chloe)).id, access: { kind: 'profile', profileId: modification } });
  await tour(ana, chloe, ana, chloe);
  expect(await chloe.fiches(projet)).toContain('Pendant la panne');

  await ana.call('team.removeMember', { memberId: (await membre(bo)).id });
  await tour(ana);
  await renomme(ana, fiche, 'Sans Bo');
  await tour(ana, chloe);
  expect((await passage(bo)).problem).toBeNull();
  expect(await bo.call('team.overview')).toMatchObject({ kind: 'removed' });
  expect(await bo.fiches(projet)).toContain('Pendant la panne');
  expect(await chloe.fiches(projet)).toContain('Sans Bo');
  for (const mot of ['Sans Bo', 'Pendant la panne', 'Site public', 'Chloé']) expect(serveur.ecrits()).not.toContain(Buffer.from(mot).toString('latin1'));

  // Partir de soi-même : le serveur prend ce dernier lot.
  await chloe.call('team.removeMember', { memberId: (await membre(chloe)).id });
  expect((await passage(chloe)).problem).toBeNull();
  await tour(ana);
  expect((await ana.equipe()).members.find((m) => m.name === 'Chloé')!.devices).toEqual([]);
}, 60_000);

it('équipe née sur le serveur : un geste arrive chez l’autre en quelques secondes, sans rien demander', async () => {
  const [eva, noe] = [await ordinateur('Eva'), await ordinateur('Noé')];
  Object.assign(EXCHANGE_TIMES, { soonMs: 200, againMs: 200, openMs: 50 });
  SERVER_WATCH.pauseMs = 20;
  await eva.call('team.create', { name: 'É', memberName: 'Eva', personId: null, deviceLabel: 'P', serverAddress: await serveur.adresseNeuve() });
  await eva.echange();
  await admetServeur(eva, noe);
  await eva.call('team.invite', { who: { kind: 'new', name: 'Zoé', personId: null, admin: false } });
  await eva.call('team.saveProfile', { profileId: null, name: 'Profil neuf', cells: {} });
  await vi.waitFor(async () => expect((await noe.equipe()).profiles.map((p) => p.name)).toContain('Profil neuf'), { timeout: 10_000, interval: 50 });
}, 60_000);

it('coffre verrouillé : changer entre le dossier et le serveur est refusé, la place reste la même', async () => {
  await ana.call('team.movePlace', { serverAddress: await serveur.adresseNeuve() });
  const avant = (await ana.call('team.exchangeNow')).place;
  expect(avant).toMatchObject({ kind: 'server' });
  await ana.call('workspace.close');
  const { get } = ana.coffre;
  ana.coffre.get = () => {
    throw vaultLockedError();
  };
  await ana.demarre(false);
  await expect(ana.call('team.movePlace', { folderPath: dossier })).rejects.toThrow(/coffre/);
  Object.assign(ana.coffre, { get });
  await ana.call('workspace.close');
  await ana.demarre(false);
  expect((await ana.call('team.exchangeNow')).place).toEqual(avant);
}, 60_000);

it.each([['pendant que l’équipe passe au serveur', true], ['juste avant ce passage, sans échange entre les deux', false]])('personne retirée %s : elle l’apprend en y passant, et ne voit ensuite plus aucun problème', async (_quand, connue) => {
  const { bo } = await projetPartage();
  const chloe = await ordinateur('Chloé');
  await admet(ana, chloe);
  await tour(ana, chloe, bo, ana);
  const versServeur = async (o: Ordinateur, code = false) => o.call('team.movePlace', { serverAddress: code ? await serveur.adresseNeuve() : serveur.adresse() });
  const { id } = await membre(chloe);
  const retire = async () => ana.call('team.removeMember', { memberId: id });
  if (!connue) await retire();
  for (const o of [ana, bo]) await versServeur(o, o === ana);
  if (connue) await retire();
  await tour(ana, bo);
  // Le serveur sait qui elle est, même s'il ne l'a jamais vue dans l'équipe.
  expect(serveur.access.personOf(soi(chloe).device_id)).toBe(id);
  // Sortie, elle n'a rien porté : le dire « entier » serait faux.
  if (!connue) expect((await versServeur(chloe)).carried).toBe('nothing');
  else await versServeur(chloe);
  await passage(chloe);
  expect((await chloe.call('team.overview')).kind).toBe('removed');
  await serveur.arrete();
  await passage(chloe);
  expect((await chloe.call('team.exchange')).problem).toBeNull();
}, 60_000);

it('déclarée simple membre par un administrateur malveillant : un nouveau code lui rend la main ; l’ancienne adresse recollée ne gêne pas', async () => {
  const { bo } = await projetPartage();
  await ana.call('team.movePlace', { serverAddress: await serveur.adresseNeuve() });
  await bo.call('team.movePlace', { serverAddress: serveur.adresse() });
  await tour(ana, bo);
  const { access, store } = serveur;
  const [idAna, idBo] = [soi(ana).device_id, soi(bo).device_id];
  // L'ancienne adresse, dont le code a déjà servi : déjà reconnue, elle n'en a pas besoin.
  expect((await ana.call('team.movePlace', { serverAddress: serveur.adresse('AAAA-AAAA-AAAA-AAAA') })).problem).toBeNull();
  const { kept } = access as unknown as { kept: { active: AccessDevice[] } };
  const recus = Object.fromEntries(store.heads().filter((h) => h.scope === 'team').map((h) => [h.deviceId, h.seq]));
  const inversee = kept.active.map((d) => ({ ...d, admin: d.id === idBo }));
  await access.replace(idAna, { seen: recus, devices: inversee }, recus);
  expect([idAna, idBo].map((id) => access.isAdmin(id))).toEqual([false, true]);
  await ana.call('team.movePlace', { serverAddress: serveur.adresse(await access.drawCode()) });
  await tour(ana);
  expect([idAna, idBo].map((id) => access.isAdmin(id))).toEqual([true, false]);
  expect((await passage(bo)).problem).toBeNull();
}, 60_000);
