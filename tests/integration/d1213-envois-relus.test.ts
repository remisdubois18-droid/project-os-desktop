/** D-1213 : un envoi abîmé après coup dans le dossier partagé se remet tout seul, sans rouvrir l'application, et l'état du dossier dit vrai. */
import { readdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, expect, it } from 'vitest';
import { TEAM_DIR } from '../../src/backend/modules/team/transport/folder/layout';
import { FolderTransport } from '../../src/backend/modules/team/transport/folder/transport';
import { REREAD_TIMES } from '../../src/backend/modules/team/transport/reread';
import { jamais } from '../helpers/equipe-dossier';
import { admet, ana, dossier, equipeAssemblee, membre, ordinateur, passage, projetPartage, renomme, soi, tour } from '../helpers/equipe-assemblee';

equipeAssemblee();
beforeEach(() => void (REREAD_TIMES.askedMs = 0));

const chez = (id: string) => join(dossier, TEAM_DIR, id);
const envois = (id: string, ou: (chemin: string) => boolean = () => true): string[] => (readdirSync(chez(id), { recursive: true, encoding: 'utf8' })).filter((f) => f.endsWith('.lots') && ou(f)).map((f) => join(chez(id), f)).sort();
const equipe = (f: string) => f.startsWith('team');
/** Un octet changé au milieu, comme un disque ou une copie en défaut. */
function abime(fichiers: string[]): Map<string, Buffer> {
  expect(fichiers.length).toBeGreaterThan(0);
  return new Map(fichiers.map((f) => {
    const avant = readFileSync(f);
    const apres = Buffer.from(avant);
    apres[Math.floor(apres.length / 2)]! ^= 1;
    writeFileSync(f, apres);
    return [f, avant];
  }));
}
/** Portées dont un lot de cet ordinateur ne se lit pas, vues d'un transport neuf. */
async function illisibles(deviceId: string): Promise<string[]> {
  const transport = new FolderTransport({ folder: dossier, real: realpathSync(dossier), teamId: (await ana.equipe()).id, deviceId: soi(ana).device_id, workspace: ana.s.info.directory, requireOwned: () => undefined });
  const faux: string[] = [];
  for (const { scope, first, seq } of (await transport.heads(jamais)).filter((h) => h.deviceId === deviceId)) {
    const lus = await transport.read({ scope, deviceId, from: first, to: seq }, jamais).catch(() => []);
    if (lus.length !== seq - first + 1) faux.push(scope);
  }
  return faux;
}
const etats = async (measure: boolean) => Object.fromEntries((await ana.call('team.health', { measure })).devices.map((d) => [d.memberName, d.state]));

it('mes envois « équipe » abîmés pendant la séance reviennent, et une personne entre', async () => {
  const { bo } = await projetPartage();
  abime(envois(soi(ana).device_id, equipe));
  expect((await passage(ana)).problem).toBeNull();
  // Relus par un autre transport, comme le ferait un ordinateur qui entre.
  REREAD_TIMES.askedMs = Infinity;
  expect(await illisibles(soi(ana).device_id)).toEqual([]);
  expect(await etats(false)).toEqual({ Ana: 'ok', Bo: 'ok' });
  const cy = await ordinateur('Cy');
  await admet(ana, cy);
  await tour(bo, cy);
  expect((await cy.equipe()).members.map((m) => m.name).sort()).toEqual(['Ana', 'Bo', 'Cy']);
}, 120_000);

it('un envoi du milieu d’un projet, que personne n’attend plus, revient aussi', async () => {
  const { bo, fiche } = await projetPartage();
  for (const titre of ['Un', 'Deux', 'Trois']) {
    await renomme(bo, fiche, titre);
    await bo.echange();
  }
  await ana.echange();
  const siens = envois(soi(bo).device_id, (f) => f.startsWith('project.'));
  const avant = abime([siens.at(-2)!]);
  // Pas encore l'heure : rien n'est relu.
  REREAD_TIMES.askedMs = Infinity;
  await bo.echange();
  for (const [f, octets] of avant) expect(readFileSync(f).equals(octets)).toBe(false);
  REREAD_TIMES.askedMs = 0;
  await bo.echange();
  for (const [f, octets] of avant) expect(readFileSync(f).equals(octets)).toBe(true);
}, 120_000);

it('l’envoi d’un collègue, déjà reçu ici : l’administrateur le voit en vérifiant, puis le voit réparé', async () => {
  const { bo, fiche } = await projetPartage();
  await renomme(bo, fiche, 'Relu par Bo');
  await tour(bo, ana);
  abime(envois(soi(bo).device_id));
  // Rien ne l'empêche d'échanger : sans relire, l'état ne prétend pas que tout est sain.
  expect((await passage(ana)).problem).toBeNull();
  expect((await ana.call('team.health', { measure: false })).rereadAt).toBeNull();
  expect(await etats(true)).toEqual({ Ana: 'ok', Bo: 'damaged' });
  expect((await ana.call('team.health', { measure: false })).rereadAt).not.toBeNull();
  // Ana ne remet pas les envois d'un ordinateur qui est là : lui le fait.
  await passage(ana);
  expect((await etats(false)).Bo).toBe('damaged');
  await bo.echange();
  await passage(ana);
  expect(await etats(false)).toEqual({ Ana: 'ok', Bo: 'ok' });
}, 120_000);

it('les envois d’un ordinateur parti sont remis par un autre, tels qu’il les avait signés', async () => {
  const { bo, projet, fiche } = await projetPartage();
  await renomme(bo, fiche, 'Relu par Bo');
  await tour(bo, ana);
  await ana.call('team.removeMember', { memberId: (await membre(bo)).id });
  await tour(ana, bo);
  abime(envois(soi(bo).device_id));
  expect(await illisibles(soi(bo).device_id)).not.toEqual([]);
  await passage(ana);
  expect(await illisibles(soi(bo).device_id)).toEqual([]);
  expect((await ana.call('team.health', { measure: true })).devices.map((d) => [d.memberName, d.removed, d.state])).toEqual([['Ana', false, 'ok'], ['Bo', true, 'ok']]);
  const cy = await ordinateur('Cy');
  await admet(ana, cy);
  const profileId = (await ana.equipe()).profiles.find((p) => p.name === 'Lecture')!.id;
  await ana.call('team.setAccess', { projectId: projet, memberId: (await membre(cy)).id, access: { kind: 'profile', profileId } });
  await tour(ana, cy, ana, cy);
  expect((await cy.call('items.get', { id: fiche })).title).toBe('Relu par Bo');
}, 120_000);
