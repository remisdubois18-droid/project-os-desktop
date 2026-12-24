/** Feuille de secours et pannes (D-546, D-547) : ce qu'une personne malveillante, ou un geste croisé, ne doit pas obtenir. Vrais postes, vrai dossier. */
import { randomUUID } from 'node:crypto';
import { cpSync, mkdirSync, readdirSync, readFileSync, realpathSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { BOOK_TIMES } from '../../src/backend/modules/team/changes/book';
import { closeContent, contentName, notePlace } from '../../src/backend/modules/team/keys/content';
import { deviceCard, sealOp } from '../../src/backend/modules/team/keys/envelope';
import { Membership } from '../../src/backend/modules/team/members/membership';
import { SHEET_TIMES } from '../../src/backend/modules/team/members/sheets';
import { openTeamTransport } from '../../src/backend/modules/team/transport/exchange';
import { FolderTransport } from '../../src/backend/modules/team/transport/folder/transport';
import type { TeamAct } from '../../src/core/contracts/team';
import { formatHlc } from '../../src/core/team/hlc';
import { admet, ana, dossier, env, equipeAssemblee, membre, ordinateur, passage, profil, projetPartage, soi, tour, type Ordinateur } from '../helpers/equipe-assemblee';
import { force } from '../helpers/equipe-lots';
import { etape, feuilleDe, imprime, postes, revient, retour, termine } from '../helpers/equipe-feuille';

equipeAssemblee();
const TEMPS = { ...BOOK_TIMES };
const PAS = SHEET_TIMES.everyMs;
beforeEach(() => { SHEET_TIMES.everyMs = 0; BOOK_TIMES.versionsMs = 0; });
afterEach(() => { vi.restoreAllMocks(); Object.assign(BOOK_TIMES, TEMPS); SHEET_TIMES.everyMs = PAS; });
const signal = new AbortController().signal;
const moi = (o: Ordinateur) => new Membership(o.s, o.coffre);
const TEAM = { kind: 'team' } as const;
const cle = (o: Ordinateur) => moi(o).ring().current(moi(o).state()!, TEAM)!;
const depot = (o: Ordinateur) => openTeamTransport(o.s, { folder: dossier, real: realpathSync(dossier) }, { teamId: soi(o).team_id, deviceId: soi(o).device_id });
/** Lot que l'application n'écrirait pas, déposé par un ordinateur qui a encore l'accès au dossier. */
async function depose(o: Ordinateur, acts: TeamAct[], key: ReturnType<typeof cle>) {
  const { device_id: deviceId, team_id: teamId, member_id: memberId } = moi(o).self()!;
  const t = depot(o);
  const tete = (await t.heads(signal)).find((h) => h.scope === 'team' && h.deviceId === deviceId);
  const seq = (tete?.seq ?? 0) + 1;
  const { bytes } = sealOp(moi(o).identity(), { format: 'project-os/team-op', version: 1, teamId, scope: TEAM, deviceId, seq, previous: tete?.sha256 ?? null, stamp: formatHlc({ wall: Date.now(), counter: 0, node: deviceId }), seen: {}, teamSeen: {}, keyId: key.keyId },
    { id: randomUUID(), gestureId: randomUUID(), memberId, method: 'x', at: new Date().toISOString(), schema: '0'.repeat(64), part: { n: 1, of: 1 }, rows: [], files: [], acts }, key.key);
  await t.append('team', seq, [bytes], signal);
}
const noms = async (o: Ordinateur) => (await o.equipe()).members.map((m) => m.name).sort();
const titres = async (o: Ordinateur, projet: string) => JSON.stringify(await o.fiches(projet));

it('un ordinateur retiré ne se déclare pas feuille de secours après coup : ce qu’il avait fait reste', async () => {
  const bo = await ordinateur('Bo');
  const cy = await ordinateur('Cy');
  await admet(ana, bo, true);
  await admet(bo, cy);
  const p = (await bo.call('projects.create', { name: 'Projet de Bo', code: 'PB', methodKey: 'builtin.simple' })).id;
  const modification = (await bo.equipe()).profiles.find((x) => x.name === 'Modification')!.id;
  const autres = (await bo.equipe()).members.filter((m) => !m.me).map((m) => m.id);
  await bo.call('team.shareProject', { projectId: p, access: autres.map((memberId) => ({ memberId, access: { kind: 'profile', profileId: modification } })) });
  await tour(bo, ana, cy, ana);
  await cy.call('items.create', { projectId: p, typeKey: 'action', title: 'De Cy' });
  await tour(cy, ana, bo);
  const ancienne = cle(bo);
  const carte = deviceCard(moi(bo).identity(), moi(bo).self()!.member_id, 'Poste Bo', true);
  await ana.call('team.removeMember', { memberId: (await membre(bo)).id });
  await tour(ana, cy, ana, cy);
  const avant = await noms(cy);
  expect(avant).toContain('Cy');
  await depose(bo, [{ kind: 'device-add', device: carte }], ancienne);
  for (let i = 0; i < 2; i++) for (const o of [ana, cy]) await passage(o);
  expect(await noms(ana)).toEqual(avant);
  expect(await noms(cy)).toEqual(avant);
  for (const o of [ana, cy]) expect(await titres(o, p)).toContain('De Cy');
}, 120_000);

it('une feuille annulée, employée depuis une copie du dossier, ne retire personne', async () => {
  const { bo } = await projetPartage();
  const ancienne = await imprime(ana);
  await tour(bo, ana);
  const { id } = (await feuilleDe(ana))!;
  const copie = join(env.root, 'copie');
  cpSync(dossier, copie, { recursive: true });
  await imprime(ana);
  await tour(bo, ana);
  const avant = await postes(ana);
  const eve = await revient(ancienne, 'Eve', undefined, { folderPath: copie });
  await eve.echange();
  await termine(eve, true);
  await passage(eve);
  cpSync(join(copie, '.project-os-equipe', id), join(dossier, '.project-os-equipe', id), { recursive: true });
  for (let i = 0; i < 2; i++) for (const o of [bo, ana]) await passage(o);
  expect(await postes(ana)).toEqual(avant);
  expect(await postes(bo)).toEqual(avant);
  expect((await bo.call('team.overview')).kind).toBe('active');
}, 120_000);

for (const perdu of [true, false]) it(`une feuille annulée ne sert pas mieux par l’ordinateur qu’elle a fait entrer (${perdu ? 'retrait redit tout seul' : 'retrait demandé ensuite'})`, async () => {
  const { bo } = await projetPartage();
  const ancienne = await imprime(ana);
  await tour(bo, ana);
  const { id } = (await feuilleDe(ana))!;
  const copie = join(env.root, 'copie');
  cpSync(dossier, copie, { recursive: true });
  await imprime(ana);
  await tour(bo, ana);
  const avant = await postes(ana);
  const eve = await revient(ancienne, 'Eve', undefined, { folderPath: copie });
  await eve.echange();
  if (perdu) await termine(eve, true);
  else await eve.call('team.sheetFinish', { lost: [], anyway: true });
  for (let i = 0; i < 3; i++) await passage(eve);
  if (!perdu) await eve.call('team.removeDevice', { deviceId: soi(ana).device_id });
  await passage(eve);
  for (const d of [id, soi(eve).device_id]) cpSync(join(copie, '.project-os-equipe', d), join(dossier, '.project-os-equipe', d), { recursive: true });
  for (let i = 0; i < 3; i++) for (const o of [bo, ana]) await passage(o);
  expect(moi(bo).ops().some((op) => op.deviceId === soi(eve).device_id)).toBe(true);
  for (const o of [ana, bo]) expect(await postes(o)).toEqual(avant);
  // Ana a créé l'équipe : rien n'est demandé à personne.
  for (const o of [ana, bo]) expect((await o.equipe()).conflicts).toEqual([]);
}, 120_000);

it('ordinateur sorti par un geste croisé, puis dossier perdu : la personne invitée ensuite entre', async () => {
  const { bo, projet } = await projetPartage();
  const cy = await ordinateur('Cy');
  await admet(ana, cy);
  const modification = (await profil('Modification')).id;
  await ana.call('team.setAccess', { projectId: projet, memberId: (await membre(cy)).id, access: { kind: 'profile', profileId: modification } });
  await tour(ana, bo, cy);
  // Bo ajoute son second ordinateur, qui écrit dans l'équipe ; Ana, sans l'avoir vu, retire le premier.
  const bo2 = await ordinateur('Bo2');
  await admet(bo, bo2, false, (await membre(bo)).id);
  const q = (await bo2.call('projects.create', { name: 'De Bo2', code: 'BD', methodKey: 'builtin.simple' })).id;
  await bo2.call('team.shareProject', { projectId: q, access: [] });
  await tour(bo2, cy);
  await cy.call('items.create', { projectId: projet, typeKey: 'action', title: 'De Cy, après Bo2' });
  await cy.echange();
  await ana.call('team.removeDevice', { deviceId: soi(bo).device_id });
  for (let i = 0; i < 3; i++) for (const o of [ana, cy, bo, bo2]) await passage(o);
  expect(moi(ana).state()!.listDevices().some((d) => d.device.id === soi(bo2).device_id)).toBe(false);
  rmSync(dossier, { recursive: true });
  const neuf = join(env.root, 'neuf');
  mkdirSync(neuf);
  await ana.call('team.movePlace', { folderPath: neuf, restart: true });
  await cy.call('team.movePlace', { folderPath: neuf });
  for (let i = 0; i < 3; i++) for (const o of [ana, cy]) await passage(o);
  const di = await ordinateur('Di');
  const { code } = await ana.call('team.invite', { who: { kind: 'new', name: 'Di', personId: null, admin: false } });
  await passage(ana);
  await di.call('team.join', { code, deviceLabel: 'Poste Di', folderPath: neuf });
  for (const o of [di, ana, di]) await passage(o);
  await ana.call('team.answerRequest', { requestId: (await ana.equipe()).requests[0]!.id, accept: true });
  for (const o of [ana, di, di]) await passage(o);
  expect((await di.call('team.overview')).kind).toBe('active');
  await ana.call('team.setAccess', { projectId: projet, memberId: (await membre(di)).id, access: { kind: 'profile', profileId: modification } });
  for (let i = 0; i < 4; i++) for (const o of [ana, cy, di]) await passage(o);
  expect(await titres(di, projet)).toContain('De Cy, après Bo2');
  expect(di.s.db.all("SELECT 1 FROM team_ops WHERE state='waiting'")).toEqual([]);
}, 180_000);

it('« échange ailleurs » n’est cru que signé par l’ordinateur nommé, et tant qu’il n’est pas revenu', async () => {
  const bo = await ordinateur('Bo');
  const cy = await ordinateur('Cy');
  await admet(ana, bo);
  await admet(ana, cy);
  await tour(ana, bo, cy);
  const ancienne = cle(cy);
  const place = notePlace(soi(ana).team_id, 'ailleurs', soi(ana).device_id);
  const ref = { scope: 'team', kind: 'file', name: contentName(place, ancienne.key) } as const;
  const chez = async () => (await passage(bo)).problem;
  await depot(cy).putBlob(ref, closeContent(place, ancienne.key, Buffer.from('ailleurs')), signal);
  expect(await chez()).toBeNull();
  // Un vrai mot d'Ana, gardé par Cy, reposé une fois Ana revenue.
  await depot(cy).removeBlob(ref, signal);
  const autre = join(env.root, 'autre');
  cpSync(dossier, autre, { recursive: true });
  await ana.call('team.movePlace', { folderPath: autre });
  await passage(ana);
  const mot = await depot(cy).getBlob(ref, signal);
  expect(mot).not.toBeNull();
  expect(await chez()).not.toBeNull();
  await ana.call('team.movePlace', { folderPath: dossier });
  for (let i = 0; i < 2; i++) await passage(ana);
  await depot(cy).putBlob(ref, mot!, signal);
  expect(await chez()).toBeNull();
  // Même en effaçant le signe d'Ana.
  rmSync(join(dossier, '.project-os-equipe', soi(ana).device_id, 'recu.json'));
  expect(await chez()).toBeNull();
}, 60_000);

for (const signe of [false, true]) it(`retour avec la feuille : le dossier change de place ${signe ? 'après' : 'avant'} la signature, le retour se poursuit`, async () => {
  const { bo } = await projetPartage();
  const feuille = await imprime(ana);
  await tour(bo, ana);
  const neuf = await revient(feuille, 'Neuf');
  await neuf.echange();
  await termine(neuf);
  if (signe) {
    vi.spyOn(FolderTransport.prototype, 'append').mockRejectedValueOnce(new Error('coupure'));
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    await passage(neuf);
    vi.restoreAllMocks();
  }
  const ailleurs = join(env.root, 'ailleurs');
  renameSync(dossier, ailleurs);
  expect((await passage(neuf)).problem).not.toBeNull();
  expect(await retour(neuf)).toMatchObject({ step: 'finishing', signed: signe });
  await expect(neuf.call('team.movePlace', { folderPath: ailleurs, restart: true })).rejects.toThrow(/n’est pas encore dans l’équipe/);
  await neuf.call('team.movePlace', { folderPath: ailleurs });
  await bo.call('team.movePlace', { folderPath: ailleurs });
  for (let i = 0; i < 3; i++) for (const o of [neuf, bo]) await passage(o);
  expect((await neuf.call('team.overview')).kind, await etape(neuf).catch(() => '')).toBe('active');
  expect(await postes(bo)).toEqual(['Poste Neuf']);
}, 60_000);

/** Bo, administrateur, a annulé sa feuille ; quelqu'un l'emploie depuis une copie d'avant, puis tout arrive dans le vrai dossier. */
async function feuilleDeBo() {
  const bo = await ordinateur('Bo');
  await admet(ana, bo, true);
  const papier = await imprime(bo);
  await tour(ana, bo);
  const { id } = (await feuilleDe(bo, 'Bo'))!;
  const copie = join(env.root, 'copie');
  cpSync(dossier, copie, { recursive: true });
  await bo.call('team.sheetCancel', { sheetId: id });
  await tour(bo, ana);
  const rapporte = (o: Ordinateur) => { for (const d of [id, soi(o).device_id]) cpSync(join(copie, '.project-os-equipe', d), join(dossier, '.project-os-equipe', d), { recursive: true }); };
  return { bo, papier, copie, rapporte };
}

it('feuille annulée puis employée : l’administratrice dit perdu l’ordinateur qui l’avait annulée, et le neuf entre', async () => {
  const { bo, papier, copie, rapporte } = await feuilleDeBo();
  const neuf = await revient(papier, 'Neuf', undefined, { folderPath: copie });
  await neuf.echange();
  await neuf.call('team.sheetFinish', { lost: [], anyway: true });
  for (let i = 0; i < 3; i++) await passage(neuf);
  await neuf.call('team.removeDevice', { deviceId: soi(bo).device_id });
  for (let i = 0; i < 2; i++) await passage(neuf);
  rapporte(neuf);
  for (let i = 0; i < 3; i++) for (const o of [ana, bo]) await passage(o);
  expect(await postes(ana, 'Bo')).toEqual(['Poste Bo']);
  expect((await ana.equipe()).conflicts).toHaveLength(1);
  await ana.call('team.removeDevice', { deviceId: soi(bo).device_id });
  await tour(ana, bo);
  await neuf.call('team.movePlace', { folderPath: dossier });
  for (let i = 0; i < 3; i++) for (const o of [neuf, ana]) await passage(o);
  expect(await postes(ana, 'Bo')).toEqual(['Poste Neuf']);
  expect((await neuf.call('team.overview')).kind).toBe('active');
}, 120_000);

it('une feuille annulée le reste quand un administrateur a retiré plus tôt l’ordinateur qui l’avait annulée', async () => {
  const { bo, papier, copie, rapporte } = await feuilleDeBo();
  const bo2 = await ordinateur('Bo2');
  await admet(bo, bo2, false, (await membre(bo)).id);
  await tour(ana, bo, bo2);
  await ana.call('team.removeDevice', { deviceId: soi(bo).device_id });
  await tour(ana, bo2, ana);
  const eve = await revient(papier, 'Eve', undefined, { folderPath: copie });
  await eve.echange();
  await termine(eve, true);
  for (let i = 0; i < 3; i++) await passage(eve);
  rapporte(eve);
  for (let i = 0; i < 3; i++) for (const o of [ana, bo2]) await passage(o);
  expect(await postes(ana, 'Bo')).toEqual(['Poste Bo2']);
  expect((await bo2.call('team.overview')).kind).toBe('active');
}, 120_000);

it('un retour achevé ne se défait plus : l’ancien ordinateur ne peut plus annuler la feuille', async () => {
  const { bo } = await projetPartage();
  const feuille = await imprime(ana);
  await tour(bo, ana);
  const { id } = (await feuilleDe(ana))!;
  const neuf = await revient(feuille, 'Neuf');
  await neuf.echange();
  await termine(neuf);
  for (let i = 0; i < 2; i++) for (const o of [neuf, bo]) await passage(o);
  await expect(ana.call('team.sheetCancel', { sheetId: id })).rejects.toThrow();
  for (let i = 0; i < 2; i++) for (const o of [ana, bo, neuf]) await passage(o);
  expect(await postes(bo)).toEqual(['Poste Neuf']);
  expect((await neuf.call('team.overview')).kind).toBe('active');
}, 60_000);

it('un retour vu par un autre administrateur résiste à une annulation que l’ordinateur volé aurait gardée pour lui', async () => {
  const { bo, papier } = await (async () => {
    const o = await ordinateur('Bo');
    await admet(ana, o, true);
    return { bo: o, papier: await imprime(o) };
  })();
  await tour(ana, bo);
  const { id } = (await feuilleDe(bo, 'Bo'))!;
  const ancienne = cle(bo);
  const neuf = await revient(papier, 'Neuf');
  await neuf.echange();
  await termine(neuf);
  for (let i = 0; i < 2; i++) for (const o of [neuf, ana]) await passage(o);
  await depose(bo, [{ kind: 'device-remove', deviceId: id, cut: {} }], ancienne);
  for (let i = 0; i < 3; i++) for (const o of [ana, neuf]) await passage(o);
  expect(await postes(ana, 'Bo')).toEqual(['Poste Neuf']);
  expect((await neuf.call('team.overview')).kind).toBe('active');
  // Une seule confirmation : rien ne se redit à chaque passage.
  expect(moi(ana).ops().flatMap((op) => (op.deviceId === soi(ana).device_id ? op.acts : [])).filter((act) => act.kind === 'device-remove' && act.deviceId === soi(bo).device_id)).toHaveLength(1);
}, 60_000);

it('le lot de la feuille est annoncé, mais pas encore lisible : elle ne s’annule déjà plus', async () => {
  const { bo } = await projetPartage();
  const feuille = await imprime(ana);
  await tour(bo, ana);
  const { id } = (await feuilleDe(ana))!;
  const neuf = await revient(feuille, 'Neuf');
  await neuf.echange();
  await termine(neuf);
  for (let i = 0; i < 2; i++) for (const o of [neuf, bo]) await passage(o);
  const lots = join(dossier, '.project-os-equipe', id, 'team');
  const cache = join(env.root, 'cache');
  renameSync(lots, cache);
  await expect(ana.call('team.sheetCancel', { sheetId: id })).rejects.toThrow(/son envoi arrive encore/);
  renameSync(cache, lots);
  await expect(ana.call('team.sheetCancel', { sheetId: id })).rejects.toThrow();
  for (let i = 0; i < 2; i++) for (const o of [ana, bo, neuf]) await passage(o);
  expect(await postes(bo)).toEqual(['Poste Neuf']);
}, 60_000);

it('un collègue parti à un autre endroit n’empêche pas d’annuler, ni de remplacer', async () => {
  const { bo } = await projetPartage();
  await imprime(ana);
  await tour(bo, ana);
  const autre = join(env.root, 'autre');
  cpSync(dossier, autre, { recursive: true });
  await bo.call('team.movePlace', { folderPath: autre });
  expect(JSON.stringify(await ana.call('team.exchangeNow'))).toMatch(/à un autre endroit/);
  const { mark } = await ana.call('team.sheetPrepare', {});
  await ana.call('team.sheetConfirm', { mark });
  await ana.call('team.sheetCancel', { sheetId: (await feuilleDe(ana))!.id });
  expect(await feuilleDe(ana)).toBeNull();
}, 60_000);

it('retirer l’ordinateur qui avait imprimé la feuille ne défait pas un retour déjà fait', async () => {
  const { bo } = await projetPartage();
  const grand = await ordinateur('Grand');
  await admet(ana, grand, false, (await membre(ana)).id);
  await tour(ana, bo, grand, ana);
  const feuille = await imprime(grand);
  await tour(bo, ana, grand);
  const neuf = await revient(feuille, 'Neuf');
  await neuf.echange();
  await termine(neuf);
  for (let i = 0; i < 2; i++) for (const o of [neuf, bo]) await passage(o);
  await expect(ana.call('team.removeDevice', { deviceId: soi(grand).device_id })).rejects.toThrow(/vient de servir/);
  for (let i = 0; i < 2; i++) for (const o of [ana, bo, neuf]) await passage(o);
  expect(await postes(bo)).toEqual(['Poste Neuf']);
}, 60_000);

/** Feuille annulée par Bo, employée depuis une copie ; l'annulation est annoncée dans le dossier, mais son fichier n'est pas encore arrivé chez Ana. */
async function annulationEnRoute() {
  const bo = await ordinateur('Bo');
  await admet(ana, bo, true);
  const papier = await imprime(bo);
  await tour(ana, bo);
  const { id } = (await feuilleDe(bo, 'Bo'))!;
  const copie = join(env.root, 'copie');
  cpSync(dossier, copie, { recursive: true });
  const lots = join(dossier, '.project-os-equipe', soi(bo).device_id, 'team');
  const avant = new Set(readdirSync(lots));
  await bo.call('team.sheetCancel', { sheetId: id });
  await passage(bo);
  const retenus = readdirSync(lots).filter((nom) => !avant.has(nom));
  expect(retenus.length).toBeGreaterThan(0);
  const cache = join(env.root, 'cache');
  mkdirSync(cache);
  for (const nom of retenus) renameSync(join(lots, nom), join(cache, nom));
  const neuf = await revient(papier, 'Neuf', undefined, { folderPath: copie });
  await neuf.echange();
  await termine(neuf, true);
  for (let i = 0; i < 2; i++) await passage(neuf);
  for (const d of [id, soi(neuf).device_id]) cpSync(join(copie, '.project-os-equipe', d), join(dossier, '.project-os-equipe', d), { recursive: true });
  for (let i = 0; i < 3; i++) await ana.call('team.exchangeNow');
  return { bo, neuf, arrive: () => { for (const nom of retenus) renameSync(join(cache, nom), join(lots, nom)); } };
}

it('un administrateur ne confirme un retour qu’une fois tout lu : une annulation déjà annoncée passe avant', async () => {
  const { bo, arrive } = await annulationEnRoute();
  expect((await ana.equipe()).returns).toMatchObject([{ memberName: 'Bo', deviceLabel: 'Poste Neuf', waiting: true }]);
  expect(moi(ana).state()!.listUnconfirmedReturns()).toHaveLength(1);
  arrive();
  for (let i = 0; i < 3; i++) for (const o of [ana, bo]) await passage(o);
  expect(await postes(ana, 'Bo')).toEqual(['Poste Bo']);
  expect((await ana.equipe()).conflicts).toHaveLength(1);
}, 60_000);

it('« C’est bien cette personne » tranche sans attendre, et le retour ne s’annonce plus', async () => {
  const { neuf, arrive } = await annulationEnRoute();
  await ana.call('team.knowReturn', { deviceId: soi(neuf).device_id });
  expect((await ana.equipe()).returns).toEqual([]);
  expect(moi(ana).state()!.listUnconfirmedReturns()).toEqual([]);
  await ana.call('team.exchangeNow');
  arrive();
  for (let i = 0; i < 2; i++) await passage(ana);
  expect(await postes(ana, 'Bo')).toEqual(['Poste Neuf']);
}, 60_000);

it('un retour reste annoncé jusqu’à la réponse, même après trente jours, et seul un administrateur répond', async () => {
  const { bo } = await projetPartage();
  const cy = await ordinateur('Cy');
  await admet(ana, cy);
  await ana.call('team.setAdmin', { memberId: (await membre(bo)).id, admin: true });
  const feuille = await imprime(ana);
  await tour(bo, cy, ana);
  const neuf = await revient(feuille, 'Neuf');
  await neuf.echange();
  await termine(neuf);
  for (let i = 0; i < 2; i++) for (const o of [neuf, bo, cy]) await passage(o);
  const deviceId = soi(neuf).device_id;
  await expect(cy.call('team.knowReturn', { deviceId })).rejects.toThrow(/administrateur/);
  vi.spyOn(bo.s, 'clockNow').mockReturnValue(new Date(Date.now() + 40 * 24 * 3_600_000).toISOString());
  vi.spyOn(neuf.s, 'clockNow').mockReturnValue(new Date(Date.now() + 40 * 24 * 3_600_000).toISOString());
  expect((await neuf.equipe()).returns).toEqual([]);
  expect((await bo.equipe()).returns).toMatchObject([{ deviceId, waiting: false }]);
  await bo.call('team.knowReturn', { deviceId });
  expect((await bo.equipe()).returns).toEqual([]);
}, 60_000);

for (const avecLots of [false, true]) it(`une fausse annonce au nom d’une feuille ne retient pas un ordinateur volé (${avecLots ? 'avec des lots recopiés' : 'sans lot'})`, async () => {
  const { bo } = await projetPartage();
  const vole = await ordinateur('Grand');
  await admet(ana, vole, false, (await membre(ana)).id);
  await tour(ana, bo, vole, ana);
  await imprime(vole);
  await tour(ana, bo, vole, ana);
  const { id } = (await feuilleDe(ana))!;
  const racine = join(dossier, '.project-os-equipe');
  const sien = join(racine, soi(vole).device_id);
  mkdirSync(join(racine, id), { recursive: true });
  if (avecLots) cpSync(join(sien, 'team'), join(racine, id, 'team'), { recursive: true });
  writeFileSync(join(racine, id, 'ou-j-en-suis.json'), readFileSync(join(sien, 'ou-j-en-suis.json'), 'utf8').split(soi(vole).device_id).join(id));
  for (const o of [bo, ana]) await o.call('team.exchangeNow');
  await expect(ana.call('team.sheetCancel', { sheetId: id })).rejects.toThrow(/arrive encore/);
  if (avecLots) {
    // Une heure plus tard, une annonce sans lot ne compte plus.
    vi.spyOn(performance, 'now').mockReturnValue(performance.now() + SHEET_TIMES.heldMs);
    await ana.call('team.sheetCancel', { sheetId: id });
  }
  await ana.call('team.removeDevice', { deviceId: soi(vole).device_id });
  expect(await postes(ana)).toEqual(['Portable']);
  expect(await feuilleDe(ana)).toBeNull();
}, 60_000);

/** Bo, administrateur nommé par Ana, revient sur « Un » avec sa feuille ; ce retour est vu par Ana. */
async function bRevient(perdu: boolean) {
  const bo = await ordinateur('Bo');
  await admet(ana, bo, true);
  const papier = await imprime(bo);
  await tour(ana, bo);
  const { id: feuille } = (await feuilleDe(bo, 'Bo'))!;
  const ancienne = cle(bo);
  const un = await revient(papier, 'Un');
  await un.echange();
  if (perdu) await termine(un, true);
  else await un.call('team.sheetFinish', { lost: [], anyway: true });
  for (let i = 0; i < 2; i++) for (const o of [un, ana]) await passage(o);
  return { bo, un, feuille, ancienne };
}

for (const perdu of [true, false]) it(`après un retour, un nouvel ordinateur peut retirer celui qui est revenu, et le retour reste annoncé (${perdu ? 'ancien dit perdu' : 'rien de perdu'})`, async () => {
  const { un } = await bRevient(perdu);
  const deux = await ordinateur('Deux');
  await admet(un, deux, false, moi(un).self()!.member_id);
  for (let i = 0; i < 2; i++) for (const o of [un, deux, ana]) await passage(o);
  await deux.call('team.removeDevice', { deviceId: soi(un).device_id });
  for (let i = 0; i < 3; i++) for (const o of [deux, ana]) await passage(o);
  const restants = await postes(ana, 'Bo');
  expect(restants).not.toContain('Poste Un');
  const { returns } = await ana.equipe();
  expect(returns).toMatchObject([{ deviceId: soi(un).device_id, memberName: 'Bo', deviceLabel: restants.find((x) => x !== 'Poste Bo') }]);
  await ana.call('team.knowReturn', { deviceId: soi(un).device_id });
  expect((await ana.equipe()).returns).toEqual([]);
}, 90_000);

it('« C’est bien cette personne » couvre aussi l’ordinateur retiré juste après le retour', async () => {
  const { bo, un, feuille, ancienne } = await bRevient(false);
  await un.call('team.removeDevice', { deviceId: soi(bo).device_id });
  for (let i = 0; i < 2; i++) for (const o of [un, ana]) await passage(o);
  await ana.call('team.knowReturn', { deviceId: soi(un).device_id });
  await tour(ana, un);
  await depose(bo, [{ kind: 'device-remove', deviceId: feuille, cut: {} }], ancienne);
  for (let i = 0; i < 3; i++) for (const o of [ana, un]) await passage(o);
  expect(await postes(ana, 'Bo')).toEqual(['Poste Un']);
  expect((await un.call('team.overview')).kind).toBe('active');
}, 90_000);

it('un ordinateur volé, tranché par un administrateur, n’écarte plus celui qui l’avait fait entrer', async () => {
  const bo = await ordinateur('Bo');
  await admet(ana, bo);
  const vole = await ordinateur('Vole');
  await admet(bo, vole, false, (await membre(bo)).id);
  for (let i = 0; i < 2; i++) for (const o of [ana, bo, vole]) await passage(o);
  const [idBo, idVole] = [soi(bo).device_id, soi(vole).device_id];
  await force(vole, [[{ kind: 'device-remove', deviceId: idBo, cut: {} }]]);
  await force(bo, [[{ kind: 'device-remove', deviceId: idVole, cut: {} }]]);
  await passage(ana);
  expect((await ana.equipe()).conflicts).toHaveLength(1);
  await ana.call('team.removeDevice', { deviceId: idVole });
  await passage(ana);
  expect(await postes(ana, 'Bo')).toEqual(['Poste Bo']);
}, 90_000);

it('un lot qui tait jusqu’à l’entrée de son ordinateur n’arrête la page de personne', async () => {
  const bo = await ordinateur('Bo');
  await admet(ana, bo);
  const vole = await ordinateur('Vole');
  await admet(bo, vole, false, (await membre(bo)).id);
  for (let i = 0; i < 2; i++) for (const o of [ana, bo, vole]) await passage(o);
  const cles = [cle(bo), cle(vole)];
  await depose(vole, [{ kind: 'device-remove', deviceId: soi(bo).device_id, cut: {} }], cles[1]!);
  await depose(bo, [{ kind: 'device-remove', deviceId: soi(vole).device_id, cut: {} }], cles[0]!);
  expect((await passage(ana)).problem).toBeNull();
  expect((await ana.equipe()).members.map((m) => m.name)).toContain('Bo');
}, 90_000);
