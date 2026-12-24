/** Feuille de secours (D-547) : le petit serveur, un arrêt à chaque étape, les clés changées depuis l'impression, et ce qu'elle ne doit jamais recevoir. */
import { mkdirSync, readdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Rescue } from '../../src/backend/modules/team/members/rescue';
import { SHEET_TIMES } from '../../src/backend/modules/team/members/sheets';
import { FolderTransport } from '../../src/backend/modules/team/transport/folder/transport';
import { ServerTransport } from '../../src/backend/modules/team/transport/server/transport';
import type { TeamAct } from '../../src/core/contracts/team';
import { admet, ana, dossier, env, equipeAssemblee, membre, ordinateur, passage, projetPartage, renomme, soi, tour, type Ordinateur } from '../helpers/equipe-assemblee';
import { etape, feuilleDe, imprime, postes, revient, termine } from '../helpers/equipe-feuille';
import { ServeurEssai } from '../helpers/equipe-serveur';

equipeAssemblee();
beforeEach(() => {
  SHEET_TIMES.everyMs = 0;
});
afterEach(() => vi.restoreAllMocks());

const actes = (o: Ordinateur): TeamAct[] => o.s.db.all<{ acts: string }>("SELECT acts FROM team_ops WHERE scope = 'team'").flatMap((r) => JSON.parse(r.acts) as TeamAct[]);
const rouvre = async (o: Ordinateur) => {
  await o.call('workspace.close');
  await o.demarre(false);
};
const lotsDe = (o: Ordinateur, deviceId: string) => o.s.db.all("SELECT seq FROM team_ops WHERE scope = 'team' AND device_id = ?", deviceId).length;

/** Le retour arrêté à la n-ième écriture, ou de part et d'autre du dépôt : l'application se ferme là, se rouvre, et finit avec le même lot. */
const COUPURES = [
  ...[1, 2, 3].map((n) => ({ nom: `avant la note ${n}`, coupe: () => coupeNote(n) })),
  { nom: 'juste avant le dépôt', coupe: () => coupeDepot('avant') },
  { nom: 'juste après le dépôt', coupe: () => coupeDepot('après') },
];
function coupeNote(n: number): void {
  const prototype = Rescue.prototype as unknown as { keep(...args: unknown[]): Promise<void> };
  const { keep } = prototype;
  let vus = 0;
  vi.spyOn(prototype, 'keep').mockImplementation(function (this: unknown, ...args) {
    vus += 1;
    return vus === n ? Promise.reject(new Error('arrêt')) : keep.apply(this, args);
  });
}
function coupeDepot(quand: 'avant' | 'après'): void {
  for (const prototype of [FolderTransport.prototype, ServerTransport.prototype] as { append: FolderTransport['append'] }[]) {
    const { append } = prototype;
    vi.spyOn(prototype, 'append').mockImplementationOnce(async function (this: FolderTransport, ...args) {
      if (quand === 'après') await append.apply(this, args);
      throw new Error('arrêt');
    });
  }
}

describe.each(COUPURES)('arrêt $nom', ({ coupe }) => {
  it('le retour se finit avec un seul lot', async () => {
    const { bo, projet } = await projetPartage();
    const feuille = await imprime(ana);
    await tour(bo, ana);
    const id = (await feuilleDe(ana))!.id;
    const neuf = await revient(feuille);
    await neuf.echange();
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    await neuf.call('workspace.close');
    await neuf.demarre(false);
    await termine(neuf);
    coupe();
    await passage(neuf);
    vi.restoreAllMocks();
    await rouvre(neuf);
    await tour(neuf, neuf, bo, neuf, neuf);
    expect([await postes(neuf), await postes(bo), lotsDe(bo, id), await neuf.fiches(projet)]).toEqual([['Poste Neuf'], ['Poste Neuf'], 1, ['Écrire le cahier des charges']]);
    expect((await bo.equipe()).conflicts).toEqual([]);
    // Rien d'autre n'est parti sous la feuille.
    expect(readdirSync(dossier, { recursive: true, withFileTypes: true }).filter((f) => f.isFile() && f.parentPath.includes(id) && f.name.endsWith('.lots')).map((f) => f.name)).toEqual([expect.stringMatching(/^lots-0*1-0*1\.lots$/)]);
    expect(neuf.coffre.keys('team/device.')).toEqual([`team/device.${soi(neuf).device_id}`]);
  });
});

describe('par le petit serveur', () => {
  let serveur: ServeurEssai;
  beforeEach(async () => (serveur = await new ServeurEssai().demarre(), undefined));
  afterEach(() => serveur.retire());
  const auServeur = async () => {
    const tous = await projetPartage();
    await ana.call('team.movePlace', { serverAddress: await serveur.adresseNeuve() });
    await tous.bo.call('team.movePlace', { serverAddress: serveur.adresse() });
    await tour(ana, tous.bo);
    return tous;
  };

  it('un ordinateur neuf revient, entre sur le serveur, et l’ancien n’y lit plus rien', async () => {
    const { bo, projet, fiche } = await auServeur();
    const feuille = await imprime(ana);
    await tour(bo, ana);
    const neuf = await revient(feuille, 'Neuf', undefined, { serverAddress: serveur.adresse() });
    await neuf.echange();
    expect(await etape(neuf)).toBe('choose');
    // Déménager attend le retour.
    await expect(neuf.call('team.movePlace', { folderPath: dossier })).rejects.toThrow('Terminez d’abord son retour');
    await termine(neuf);
    await tour(neuf, neuf, bo, neuf, neuf);
    await renomme(neuf, fiche, 'Par le serveur');
    await tour(neuf, bo);
    expect([await postes(bo), await bo.fiches(projet)]).toEqual([['Poste Neuf'], ['Par le serveur']]);
    await passage(ana);
    expect((await ana.call('team.overview')).kind).toBe('removed');
    // Le serveur lui-même n'a plus que l'ordinateur neuf et celui de Bo.
    expect(serveur.access.roleOf({ id: soi(ana).device_id, signKey: (await cleDe(bo, soi(ana).device_id)) })).toBe('gone');
  }, 60_000);
  const cleDe = async (o: Ordinateur, deviceId: string) => actes(o).flatMap((a) => (a.kind === 'open' || a.kind === 'device-add' ? [a.device] : [])).find((d) => d.id === deviceId)!.signKey;

  it.each(COUPURES)('arrêt $nom', async ({ coupe }) => {
    const { bo, projet } = await auServeur();
    const feuille = await imprime(ana);
    await tour(bo, ana);
    const neuf = await revient(feuille, 'Neuf', undefined, { serverAddress: serveur.adresse() });
    await neuf.echange();
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    await termine(neuf);
    coupe();
    await passage(neuf);
    vi.restoreAllMocks();
    await rouvre(neuf);
    await tour(neuf, neuf, bo, neuf, neuf);
    expect([await postes(neuf), await postes(bo), await neuf.fiches(projet)]).toEqual([['Poste Neuf'], ['Poste Neuf'], ['Écrire le cahier des charges']]);
  }, 60_000);

  it('serveur arrêté juste après le dépôt, avant qu’il connaisse l’ordinateur neuf', async () => {
    const { bo } = await auServeur();
    const feuille = await imprime(ana);
    await tour(bo, ana);
    const neuf = await revient(feuille, 'Neuf', undefined, { serverAddress: serveur.adresse() });
    await neuf.echange();
    await termine(neuf);
    vi.spyOn(ServerTransport.prototype, 'relays').mockRejectedValueOnce(new Error('arrêt'));
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    await passage(neuf);
    expect((await neuf.call('team.overview')).kind).toBe('rescue');
    await rouvre(neuf);
    await tour(neuf, neuf, bo, neuf);
    expect([await postes(neuf), await postes(bo)]).toEqual([['Poste Neuf'], ['Poste Neuf']]);
  }, 60_000);
});

describe('l’équipe a changé depuis l’impression', () => {
  it('des personnes sont parties, d’autres entrées, un projet partagé : la feuille lit tout, et n’a jamais reçu la clé d’un projet', async () => {
    const cy = await ordinateur('Cy');
    await admet(ana, cy);
    const feuille = await imprime(ana);
    const id = (await feuilleDe(ana))!.id;
    const { bo, projet, fiche } = await projetPartage();
    await tour(cy, ana);
    await ana.call('team.removeMember', { memberId: (await membre(cy)).id });
    await tour(ana, bo, ana, bo);
    await renomme(bo, fiche, 'Sans Cy');
    await tour(bo, ana, bo);
    const remises = actes(bo).flatMap((a) => (a.kind === 'key-turn' && a.for.some((w) => w.deviceId === id) ? [a.scope.kind] : []));
    expect([...new Set(remises)]).toEqual(['team']);
    const neuf = await revient(feuille);
    await neuf.echange();
    await termine(neuf);
    await tour(neuf, neuf, bo, neuf, neuf);
    expect([await postes(neuf), await neuf.fiches(projet)]).toEqual([['Poste Neuf'], ['Sans Cy']]);
  });

  it('personne démise : l’ordinateur neuf entre, sans être administrateur', async () => {
    const cy = await ordinateur('Cy');
    await admet(ana, cy, true);
    const feuille = await imprime(cy);
    await ana.echange();
    await ana.call('team.setAdmin', { memberId: (await membre(cy)).id, admin: false });
    await tour(ana, cy, ana);
    const neuf = await revient(feuille);
    await neuf.echange();
    await termine(neuf);
    await tour(neuf, neuf, ana, neuf);
    expect([await postes(ana, 'Cy'), (await neuf.equipe()).admin]).toEqual([['Poste Neuf'], false]);
  });
});

it.each([true, false])('dossier perdu avec l’ordinateur d’Ana (même emplacement : %s) : refait par un autre, il y retrouve la feuille, qui sert', async (vide) => {
  const { bo, projet } = await projetPartage();
  const cy = await ordinateur('Cy');
  await admet(ana, cy, true);
  const feuille = await imprime(ana);
  await tour(bo, cy, ana, bo, cy);
  // Chacun vient de regarder ses copies : rien ne les ferait remettre avant longtemps.
  SHEET_TIMES.everyMs = 10 * 60_000;
  await tour(bo, cy);
  rmSync(dossier, { recursive: true });
  const folderPath = vide ? dossier : join(env.root, 'refait');
  mkdirSync(folderPath);
  await cy.call('team.movePlace', { folderPath, restart: true });
  if (!vide) await bo.call('team.movePlace', { folderPath });
  await tour(bo, cy);
  const neuf = await revient(feuille, 'Neuf', undefined, { folderPath });
  await neuf.echange();
  await termine(neuf, true);
  await tour(neuf, neuf, bo, cy, neuf, neuf);
  expect([await postes(neuf), await postes(cy), await neuf.fiches(projet)]).toEqual([['Poste Neuf'], ['Poste Neuf'], ['Écrire le cahier des charges']]);
}, 60_000);

it('mot de passe de l’Espace de travail : exigé pour imprimer et pour annuler', async () => {
  const motDePasse = 'Un-mot-de-passe-solide-2026!';
  await ana.call('workspace.setPassword', { password: motDePasse });
  await expect(ana.call('team.sheetPrepare', {})).rejects.toThrow('Donnez le mot de passe');
  await expect(ana.call('team.sheetPrepare', { password: 'faux' })).rejects.toThrow();
  await imprime(ana, motDePasse);
  const { id } = (await feuilleDe(ana))!;
  await expect(ana.call('team.sheetCancel', { sheetId: id })).rejects.toThrow('Donnez le mot de passe');
  await ana.call('team.sheetCancel', { sheetId: id, password: motDePasse });
  expect(await feuilleDe(ana)).toBeNull();
});
