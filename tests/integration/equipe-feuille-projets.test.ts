/** Retour avec une feuille de secours (D-547) : ce que deviennent les projets de l'ordinateur perdu, et un lot de feuille redonné par quelqu'un d'autre (D-533). */
import { cpSync, mkdirSync, readdirSync, renameSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { BOOK_TIMES } from '../../src/backend/modules/team/changes/book';
import { admet, ana, dossier, env, equipeAssemblee, membre, ordinateur, passage, profil, tour, type Ordinateur } from '../helpers/equipe-assemblee';
import { feuilleDe, imprime, postes, revient, termine } from '../helpers/equipe-feuille';
import { chez, etat, force, id, moi } from '../helpers/equipe-lots';

equipeAssemblee();
const TEMPS = { ...BOOK_TIMES };
beforeEach(() => void (BOOK_TIMES.relayMs = 0));
afterEach(() => void Object.assign(BOOK_TIMES, TEMPS));
const passages = async (n: number, ...a: Ordinateur[]) => { for (let i = 0; i < n; i++) for (const o of a) await passage(o); };
const projets = (o: Ordinateur) => etat(o).listProjects().length;
/** Ana redit d'office le retrait de cet ordinateur : par elle, et sans rien donner. */
const redits = (o: Ordinateur) => moi(ana).ops().filter((op) => op.deviceId === id(ana) && op.acts.some((act) => act.kind === 'device-remove' && act.deviceId === id(o)));

async function equipe() {
  const [bo, cy] = [await ordinateur('Bo'), await ordinateur('Cy')];
  await admet(ana, bo, true);
  await admet(ana, cy);
  await tour(ana, bo, cy);
  const papier = await imprime(bo);
  await tour(ana, bo, cy);
  const partage = async () => {
    const access = { kind: 'profile' as const, profileId: (await profil('Modification')).id };
    const projet = (await bo.call('projects.create', { name: 'Site', code: 'SITE', methodKey: 'builtin.simple' })).id;
    const autres = await Promise.all([ana, cy].map(async (o) => (await membre(o)).id));
    await bo.call('team.shareProject', { projectId: projet, access: autres.map((memberId) => ({ memberId, access })) });
    await bo.call('items.create', { projectId: projet, typeKey: 'action', title: 'De Bo' });
    return projet;
  };
  return { bo, cy, papier, partage };
}

it('les projets partagés depuis l’ordinateur perdu, avant le retour, restent partagés après lui', async () => {
  const { bo, cy, papier, partage } = await equipe();
  const projet = await partage();
  await tour(bo, ana, cy, bo);
  const neuf = await revient(papier, 'Neuf');
  await neuf.echange();
  await termine(neuf);
  await passages(4, neuf, ana, cy);
  expect(redits(bo)).not.toEqual([]);
  expect([projets(ana), projets(cy), projets(neuf)]).toEqual([1, 1, 1]);
  await cy.call('items.create', { projectId: projet, typeKey: 'action', title: 'De Cy' });
  await neuf.call('items.create', { projectId: projet, typeKey: 'action', title: 'De Bo, revenu' });
  await passages(2, cy, neuf, ana);
  for (const o of [ana, cy, neuf]) expect(await o.fiches(projet)).toEqual(['De Bo', 'De Bo, revenu', 'De Cy']);
}, 240_000);

it('un retour confirmé d’office ne rend aucun projet, et laisse à une personne le soin de le rendre', async () => {
  const { bo, cy, papier, partage } = await equipe();
  const lots = join(chez(bo), 'team');
  const avant = new Set(readdirSync(lots));
  const projet = await partage();
  await tour(bo, ana, cy, bo);
  // Ce partage quitte le dossier : la feuille ne l'aura pas lu.
  const cache = join(env.root, 'cache');
  mkdirSync(cache);
  for (const nom of readdirSync(lots).filter((x) => !avant.has(x))) renameSync(join(lots, nom), join(cache, nom));
  const neuf = await revient(papier, 'Neuf');
  await neuf.echange();
  await termine(neuf, true);
  await passages(1, neuf);
  for (const nom of readdirSync(cache)) cpSync(join(cache, nom), join(lots, nom));
  await passages(4, ana, cy, neuf);
  expect(redits(bo)).not.toEqual([]);
  expect(redits(bo).flatMap((op) => op.acts).some((act) => act.kind === 'access-set')).toBe(false);
  expect([projets(ana), projets(cy)]).toEqual([0, 0]);
  expect((await ana.equipe()).restorable).toMatchObject([{ deviceId: id(bo), late: false }]);
  // Une feuille ne sert que pour un ordinateur perdu, volé ou en panne : « ni perdu ni volé » ne se répond pas pour lui.
  await expect(ana.call('team.removeDevice', { deviceId: id(bo), notStolen: true })).rejects.toMatchObject({ details: { reason: 'teamSheetCut' } });
  await ana.call('team.removeDevice', { deviceId: id(bo) });
  await passages(4, ana, cy);
  expect([projets(ana), projets(cy)]).toEqual([1, 1]);
  expect((await ana.equipe()).restorable).toEqual([]);
  for (const o of [ana, cy]) expect(await o.fiches(projet)).toEqual(['De Bo']);
  expect(await postes(ana, 'Bo')).toEqual(['Poste Neuf']);
}, 240_000);

it('le lot d’une feuille annulée, redonné par quelqu’un d’autre, ne la fait pas servir', async () => {
  const { bo, cy, papier } = await equipe();
  const feuille = (await feuilleDe(bo, 'Bo'))!.id;
  const copie = join(env.root, 'copie');
  cpSync(dossier, copie, { recursive: true });
  await bo.call('team.sheetCancel', { sheetId: feuille });
  await tour(bo, ana);
  const eve = await revient(papier, 'Eve', undefined, { folderPath: copie });
  await eve.echange();
  await termine(eve, true);
  await passages(3, eve);
  const racine = join(dossier, '.project-os-equipe');
  for (const d of [feuille, id(eve)]) cpSync(join(copie, '.project-os-equipe', d), join(racine, d), { recursive: true });
  await passages(2, cy);
  expect(moi(cy).ops().some((op) => op.deviceId === feuille)).toBe(true);
  // Cy cite le lot, puis son auteur le retire du dossier.
  await force(cy, [[]]);
  for (const d of [feuille, id(eve)]) rmSync(join(racine, d), { recursive: true });
  await passages(5, cy, ana, bo);
  expect(moi(ana).ops().some((op) => op.deviceId === feuille)).toBe(true);
  for (const o of [ana, bo, cy]) expect(await postes(o, 'Bo')).toEqual(['Poste Bo']);
  expect((await bo.call('team.overview')).kind).toBe('active');
  expect((await ana.equipe()).conflicts).toHaveLength(1);
}, 240_000);
