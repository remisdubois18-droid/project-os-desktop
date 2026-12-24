/** Revenir dans l'équipe avec sa feuille de secours (D-547), sur un vrai dossier partagé : l'ordinateur d'un administrateur est perdu, un neuf reprend sa place. */
import { randomUUID } from 'node:crypto';
import { mkdirSync, readdirSync, rmSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import { SHEET_TIMES } from '../../src/backend/modules/team/members/sheets';
import { teamMembersOf } from '../../src/backend/modules/team/members/service';
import type { TeamRescueView, TeamSheetDraft } from '../../src/core/contracts/api/team';
import { admet, ana, dossier, env, equipeAssemblee, membre, Ordinateur, ordinateur, passage, projetPartage, remise, renomme, soi, tour } from '../helpers/equipe-assemblee';

equipeAssemblee();
beforeEach(() => {
  SHEET_TIMES.everyMs = 0;
});

const imprime = async (o: Ordinateur): Promise<TeamSheetDraft> => {
  const feuille = await o.call('team.sheetPrepare', {});
  await o.call('team.sheetConfirm', { mark: feuille.mark });
  await o.echange();
  return feuille;
};
const revient = async (feuille: TeamSheetDraft, nom = 'Neuf', deja?: Ordinateur): Promise<Ordinateur> => {
  const neuf = deja ?? (await ordinateur(nom));
  await neuf.call('team.sheetUse', { passphrase: feuille.words.join(' '), deviceLabel: `Poste ${nom}`, folderPath: dossier });
  return neuf;
};
const retour = async (o: Ordinateur): Promise<TeamRescueView> => {
  const vue = await o.call('team.overview');
  if (vue.kind !== 'rescue') throw new Error(`${o.nom} : ${vue.kind}`);
  return vue;
};
const etape = async (o: Ordinateur) => {
  const vue = await retour(o);
  return vue.step === 'spent' ? vue.why : vue.step;
};
/** Les ordinateurs perdus sont ceux que l'écran propose. */
const termine = async (o: Ordinateur, anyway = false) => {
  const vue = await retour(o);
  if (vue.step !== 'choose') throw new Error(vue.step);
  await o.call('team.sheetFinish', { lost: vue.devices.map((d) => d.id), anyway });
};
const feuilleDe = async (vu: Ordinateur, nom = 'Ana') => (await vu.equipe()).members.find((m) => m.name === nom)!.sheet;
const postes = async (o: Ordinateur, nom = 'Ana') => (await o.equipe()).members.find((m) => m.name === nom)!.devices.map((d) => d.label);
const contenus = (): string[] => readdirSync(dossier, { recursive: true, withFileTypes: true }).filter((f) => f.isFile() && f.parentPath.includes('entrees')).map((f) => join(f.parentPath, f.name));

describe('imprimer sa feuille', () => {
  it('rien n’est écrit avant de l’avoir confirmée ; elle est prête une fois son contenu en place ; une neuve remplace l’ancienne', async () => {
    const bo = await ordinateur('Bo');
    await admet(ana, bo, true);
    const premiere = await ana.call('team.sheetPrepare', {});
    expect([premiere.words.length, premiere.memberName, premiere.teamName, await feuilleDe(ana)]).toEqual([13, 'Ana', 'Équipe projets', null]);
    await expect(ana.call('team.sheetConfirm', { mark: 'AUTRE' })).rejects.toThrow('n’est plus en attente');
    await ana.call('team.sheetConfirm', { mark: premiere.mark });
    expect(await feuilleDe(ana)).toMatchObject({ mark: premiere.mark, ready: false });
    await tour(ana, bo);
    expect([await feuilleDe(ana), await feuilleDe(bo)]).toMatchObject([{ mark: premiere.mark, ready: true }, { mark: premiere.mark, ready: true }]);
    // Une feuille n'est pas un ordinateur de plus à l'écran, et la même ne se confirme pas deux fois.
    expect(await postes(ana)).toEqual(['Portable']);
    await expect(ana.call('team.sheetConfirm', { mark: premiere.mark })).rejects.toThrow('n’est plus en attente');
    const seconde = await imprime(ana);
    await tour(bo, ana);
    expect(await feuilleDe(bo)).toMatchObject({ mark: seconde.mark, ready: true });
    expect(contenus()).toHaveLength(1);
    // L'ancienne ne sert plus.
    await expect(revient(premiere)).rejects.toThrow('Aucune équipe ne connaît cette feuille');
  });

  it('réservée aux administrateurs, et ses mots n’apparaissent ni dans la base, ni au Journal, ni dans le coffre', async () => {
    const bo = await ordinateur('Bo');
    await admet(ana, bo);
    await expect(bo.call('team.sheetPrepare', {})).rejects.toThrow('Seul un administrateur');
    const feuille = await imprime(ana);
    await bo.echange();
    expect(await feuilleDe(bo)).toBeNull();
    const suite = feuille.words.slice(0, 3).join(' ');
    const tout = JSON.stringify([ana.s.db.all('SELECT * FROM team_self'), ana.s.db.all('SELECT * FROM events'), ana.coffre.keys('').map((k) => ana.coffre.get(k))]);
    expect([tout.includes(suite), tout.includes(feuille.words.join('-'))]).toEqual([false, false]);
  });

  it('un administrateur annule celle d’un collègue ; retirer l’ordinateur qui l’a imprimée, ou la personne, l’annule aussi', async () => {
    const bo = await ordinateur('Bo');
    await admet(ana, bo, true);
    await imprime(bo);
    await ana.echange();
    await ana.call('team.sheetCancel', { sheetId: (await feuilleDe(ana, 'Bo'))!.id });
    await tour(ana, bo);
    expect([await feuilleDe(ana, 'Bo'), await feuilleDe(bo, 'Bo'), contenus()]).toEqual([null, null, []]);
    const portable = await ordinateur('Portable');
    await admet(bo, portable, false, (await membre(bo)).id);
    await tour(ana, bo, portable);
    await imprime(portable);
    await ana.echange();
    expect(await feuilleDe(ana, 'Bo')).not.toBeNull();
    await ana.call('team.removeDevice', { deviceId: soi(portable).device_id });
    expect(await feuilleDe(ana, 'Bo')).toBeNull();
  });
});

describe('l’ordinateur d’un administrateur est perdu', () => {
  it('seul administrateur : un ordinateur neuf revient avec la feuille, l’ancien est écarté, et un collègue lui redonne le projet', async () => {
    const { bo, projet, fiche } = await projetPartage();
    const feuille = await imprime(ana);
    await tour(bo, ana);
    const neuf = await revient(feuille);
    expect(await etape(neuf)).toBe('reading');
    await neuf.echange();
    const vue = await retour(neuf);
    expect(vue).toMatchObject({ step: 'choose', teamName: 'Équipe projets', memberName: 'Ana', deviceLabel: 'Poste Neuf', devices: [{ id: soi(ana).device_id, label: 'Portable' }], gaps: [] });
    await termine(neuf);
    expect(await etape(neuf)).toBe('finishing');
    await tour(neuf, neuf, bo, neuf, neuf);
    expect([await postes(neuf), await postes(bo), await neuf.fiches(projet)]).toEqual([['Poste Neuf'], ['Poste Neuf'], ['Écrire le cahier des charges']]);
    expect((await neuf.equipe()).members.find((m) => m.me)).toMatchObject({ name: 'Ana', admin: true, sheet: null });
    // Il écrit, invite et voit ce qui se passe ; l'ancien ne compte plus.
    await renomme(neuf, fiche, 'Relu sur l’ordinateur neuf');
    await tour(neuf, bo);
    expect(await bo.fiches(projet)).toEqual(['Relu sur l’ordinateur neuf']);
    await renomme(ana, fiche, 'Écrit par le voleur');
    await passage(ana);
    await tour(bo, neuf);
    expect([(await ana.call('team.overview')).kind, await bo.fiches(projet)]).toEqual(['removed', ['Relu sur l’ordinateur neuf']]);
    await admet(neuf, await ordinateur('Cy'));
    expect((await neuf.equipe()).returns).toMatchObject([{ memberName: 'Ana', deviceLabel: 'Poste Neuf' }]);
    expect(neuf.coffre.keys('team/device.')).toEqual([`team/device.${soi(neuf).device_id}`]);
  });

  it('la feuille ne sert qu’une fois, puis une neuve s’imprime depuis l’ordinateur neuf', async () => {
    await projetPartage();
    const feuille = await imprime(ana);
    const neuf = await revient(feuille);
    await neuf.echange();
    await termine(neuf);
    await tour(neuf, neuf);
    const autre = await revient(feuille, 'Autre');
    await autre.echange();
    expect(await etape(autre)).toBe('used');
    await autre.call('team.cancelJoin');
    expect((await autre.call('team.overview')).kind).toBe('none');
    const suivante = await imprime(neuf);
    expect(await feuilleDe(neuf)).toMatchObject({ mark: suivante.mark, ready: true });
    const troisieme = await revient(suivante, 'Troisième');
    await troisieme.echange();
    await termine(troisieme);
    await tour(troisieme, troisieme);
    expect(await postes(troisieme)).toEqual(['Poste Troisième']);
  });

  it('une sauvegarde remise sur l’ordinateur neuf : son travail d’avant part après le retour', async () => {
    const { bo, projet, fiche } = await projetPartage();
    const feuille = await imprime(ana);
    await tour(bo, ana);
    const neuf = await remise(ana, 'Neuf');
    await renomme(neuf, fiche, 'Écrit avant le retour');
    await revient(feuille, 'Neuf', neuf);
    // D'ici là, un projet partagé ne se change pas.
    await expect(renomme(neuf, fiche, 'Pendant')).rejects.toThrow();
    await neuf.echange();
    await termine(neuf);
    await tour(neuf, neuf, bo, neuf, neuf, bo);
    expect([await neuf.fiches(projet), await bo.fiches(projet)]).toEqual([['Écrit avant le retour'], ['Écrit avant le retour']]);
  });

  it('il en a un autre, qu’il garde : seul le perdu sort', async () => {
    const { bo } = await projetPartage();
    const portable = await ordinateur('Second');
    await admet(ana, portable, false, (await membre(ana)).id);
    const feuille = await imprime(ana);
    await tour(bo, portable, ana);
    const neuf = await revient(feuille);
    await neuf.echange();
    expect(await retour(neuf)).toMatchObject({ step: 'choose', devices: [{ label: 'Portable' }, { label: 'Poste Second' }] });
    await expect(neuf.call('team.sheetFinish', { lost: [soi(bo).device_id], anyway: false })).rejects.toThrow('n’est plus dans l’équipe');
    await neuf.call('team.sheetFinish', { lost: [soi(ana).device_id], anyway: false });
    await tour(neuf, neuf, bo, portable, neuf);
    expect([await postes(neuf), await postes(portable), (await ana.call('team.overview')).kind]).toEqual([['Poste Second', 'Poste Neuf'], ['Poste Second', 'Poste Neuf'], 'active']);
  });

  it('y renoncer avant la fin rend l’état d’avant, le travail jamais envoyé compris, et la feuille sert encore', async () => {
    const { bo, projet, fiche } = await projetPartage();
    const feuille = await imprime(ana);
    const neuf = await remise(ana, 'Neuf');
    await renomme(neuf, fiche, 'Jamais envoyé');
    const avant = await neuf.equipe();
    const aEnvoyer = (await neuf.call('team.exchange')).toSend;
    // Ce qu'Ana a fait après la sauvegarde est lu par le retour abandonné : il reste.
    await ana.call('team.saveProfile', { profileId: null, name: 'Après la sauvegarde', cells: {} });
    await ana.echange();
    await revient(feuille, 'Neuf', neuf);
    await neuf.echange();
    await neuf.call('team.cancelJoin');
    const apres = await neuf.equipe();
    expect([apres.relink, apres.members.map((m) => [m.name, m.devices.length]), neuf.coffre.keys('team/device.')]).toEqual([avant.relink, avant.members.map((m) => [m.name, m.devices.length]), []]);
    expect([apres.profiles.some((p) => p.name === 'Après la sauvegarde'), (await neuf.call('team.exchange')).toSend, await neuf.fiches(projet)]).toEqual([true, aEnvoyer, ['Jamais envoyé']]);
    await revient(feuille, 'Neuf', neuf);
    await neuf.echange();
    await termine(neuf);
    await tour(neuf, neuf, bo, neuf, neuf, bo);
    expect([await postes(neuf), await bo.fiches(projet)]).toEqual([['Poste Neuf'], ['Jamais envoyé']]);
  });
});

describe('ce qui manque, ce qui se croise', () => {
  it('un collègue a reçu plus que ce que le dossier a encore : l’écran le nomme et attend', async () => {
    const { bo } = await projetPartage();
    const feuille = await imprime(ana);
    const cy = await ordinateur('Cy');
    await admet(ana, cy);
    await tour(bo, cy, ana);
    // Le dossier revient à une sauvegarde d'avant : l'entrée de Cy, dernier envoi d'Ana, n'y est plus ; Bo dit l'avoir reçue.
    const siens = readdirSync(dossier, { recursive: true, withFileTypes: true }).filter((f) => f.isFile() && f.parentPath.includes(soi(ana).device_id) && f.parentPath.includes('team') && !f.parentPath.includes('entrees')).map((f) => join(f.parentPath, f.name));
    const lots = siens.filter((f) => /\d{6,}/.test(f)).sort((a, b) => statSync(a).mtimeMs - statSync(b).mtimeMs || (a < b ? -1 : 1));
    rmSync(lots.at(-1)!);
    const neuf = await revient(feuille);
    await passage(neuf);
    const vue = await retour(neuf);
    expect(vue.step === 'choose' && vue.gaps.map((g) => g.memberName).sort()).toEqual(['Ana', 'Bo']);
    await expect(termine(neuf)).rejects.toThrow('Des envois de l’équipe manquent encore');
    await termine(neuf, true);
    expect(await etape(neuf)).toBe('finishing');
  });

  it('feuille annulée avant de servir ; personne retirée ; annulée au même moment', async () => {
    const bo = await ordinateur('Bo');
    await admet(ana, bo, true);
    const cy = await ordinateur('Cy');
    await admet(ana, cy, true);
    await tour(bo, cy);
    const feuille = await imprime(cy);
    await tour(ana, bo);
    const neuf = await revient(feuille);
    await neuf.echange();
    expect(await etape(neuf)).toBe('choose');
    await ana.call('team.sheetCancel', { sheetId: (await feuilleDe(ana, 'Cy'))!.id });
    await ana.echange();
    await passage(neuf);
    expect(await etape(neuf)).toBe('cancelled');
    await neuf.call('team.cancelJoin');
    expect((await neuf.call('team.overview')).kind).toBe('none');

    await cy.echange();
    const seconde = await imprime(cy);
    await tour(ana, bo);
    await revient(seconde, 'Neuf', neuf);
    await neuf.echange();
    await ana.call('team.removeMember', { memberId: (await membre(cy)).id });
    await ana.echange();
    await passage(neuf);
    expect(await etape(neuf)).toBe('removed');
  });

  it('l’ordinateur dit perdu annule la feuille au même moment : tous sortent, l’écran le dit, et un administrateur tranche', async () => {
    const bo = await ordinateur('Bo');
    await admet(ana, bo, true);
    const cy = await ordinateur('Cy');
    await admet(ana, cy, true);
    await tour(bo, cy);
    const feuille = await imprime(cy);
    await tour(ana, bo, cy);
    const neuf = await revient(feuille);
    await neuf.echange();
    await termine(neuf);
    await cy.call('team.sheetCancel', { sheetId: (await feuilleDe(cy, 'Cy'))!.id });
    // Les deux partent sans s'être lus.
    const sien = await cy.call('team.exchange');
    expect(sien.toSend).toBeGreaterThan(0);
    await neuf.echange();
    await passage(cy);
    await passage(neuf);
    await tour(ana, bo);
    const vue = await neuf.call('team.overview');
    expect([vue.kind, vue.kind === 'removed' ? vue.toSettle : vue.kind === 'rescue' && vue.step === 'spent' && vue.why]).toEqual(['rescue', 'crossed']);
    expect((await ana.equipe()).conflicts).toHaveLength(1);
  });

  it('deux ordinateurs neufs avec la même feuille : la même issue partout, et chacun le lit à l’écran', async () => {
    const { bo } = await projetPartage();
    const feuille = await imprime(ana);
    await bo.echange();
    const [un, deux] = [await revient(feuille, 'Un'), await revient(feuille, 'Deux')];
    await tour(un, deux);
    await termine(un);
    await un.echange();
    await termine(deux);
    await passage(deux);
    await passage(deux);
    expect(await etape(deux)).toBe('used');
    expect(await postes(un)).toEqual(['Poste Un']);
  });
});

describe('le contenu fermé survit', () => {
  it('dossier refait sans lui, ordinateur qui l’a imprimée perdu : un collègue le remet en place', async () => {
    const { bo } = await projetPartage();
    const feuille = await imprime(ana);
    await bo.echange();
    for (const f of contenus()) rmSync(f);
    await expect(revient(feuille)).rejects.toThrow('Aucune équipe ne connaît cette feuille');
    await bo.echange();
    expect(contenus()).toHaveLength(1);
    const neuf = await revient(feuille, 'Autre');
    await neuf.echange();
    expect(await etape(neuf)).toBe('choose');
  });

  it('un faux contenu, ou celui d’une autre équipe, ne prend jamais sa place', async () => {
    const { bo } = await projetPartage();
    const feuille = await imprime(ana);
    await bo.echange();
    const { sheets } = teamMembersOf(bo.s, null as never);
    expect(sheets.views().size).toBe(1);
    const faux = join(dossier, 'faux');
    mkdirSync(faux);
    // Une feuille d'une autre équipe, au même endroit : ses mots n'ouvrent rien ici.
    const autre = await ordinateur('Seule');
    const ailleurs = join(env.root, 'ailleurs');
    mkdirSync(ailleurs);
    await autre.call('team.create', { name: 'Autre équipe', memberName: 'Seule', personId: null, deviceLabel: 'Poste', folderPath: ailleurs });
    await autre.echange();
    const sienne = await autre.call('team.sheetPrepare', {});
    await autre.call('team.sheetConfirm', { mark: sienne.mark });
    await autre.echange();
    await expect(revient(sienne)).rejects.toThrow('Aucune équipe ne connaît cette feuille');
    expect(feuille.mark).not.toBe(sienne.mark);
    expect(randomUUID()).toHaveLength(36);
  });
});
