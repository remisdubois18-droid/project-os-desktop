/** L'endroit d'échange en panne ou quitté (D-546) : l'âge de la panne, les derniers signes, le mot laissé à l'ancienne place, et les choix refusés. */
import { cpSync, mkdirSync, renameSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { BOOK_TIMES } from '../../src/backend/modules/team/changes/book';
import { presenceOf } from '../../src/backend/modules/team/life/presence';
import { EXCHANGE_TIMES } from '../../src/backend/modules/team/transport/exchange';
import { TEAM_FOLDER_CAUSES } from '../../src/backend/modules/team/transport/folder/causes';
import { TEAM_DIR } from '../../src/backend/modules/team/transport/folder/layout';
import { admet, ana, dossier, env, equipeAssemblee, membre, ordinateur, passage, soi, tour, type Ordinateur } from '../helpers/equipe-assemblee';

equipeAssemblee();
const TEMPS = { ...BOOK_TIMES };
beforeEach(() => {
  // Signes et mots se lisent à chaque passage, sans attendre leur heure.
  BOOK_TIMES.versionsMs = 0;
  EXCHANGE_TIMES.noteMs = 0;
});
afterEach(() => void Object.assign(BOOK_TIMES, TEMPS));

const rouvre = async (o: Ordinateur) => {
  await o.app.call('workspace.close');
  await o.app.call('workspace.open', { directory: o.espace });
};
const vuPar = async (o: Ordinateur, qui: Ordinateur) => (await o.equipe()).members.flatMap((m) => m.devices).find((d) => d.id === soi(qui).device_id)!.lastSeenAt;
const AILLEURS = 'Ana échange maintenant à un autre endroit. Demandez-lui lequel, puis choisissez « Changer d’endroit… » en bas de cette page.';

describe('endroit quitté', () => {
  it('qui reste à l’ancien l’apprend ; le mot part quand la personne revient', async () => {
    const bo = await ordinateur('Bo');
    await admet(ana, bo);
    await tour(ana, bo);
    const neuf = join(env.root, 'neuf');
    mkdirSync(neuf);
    await ana.call('team.movePlace', { folderPath: neuf, restart: true });
    expect((await passage(bo)).problem).toMatchObject({ kind: 'other', message: AILLEURS });
    // Seul le passage de Bo parle du mot : ses envois partent toujours, et rien n'est cassé pour lui.
    expect(await passage(bo)).toMatchObject({ toSend: 0 });
    await bo.call('team.movePlace', { folderPath: neuf });
    expect((await passage(bo)).problem).toBeNull();
    await ana.call('team.movePlace', { folderPath: dossier });
    await passage(ana);
    await bo.call('team.movePlace', { folderPath: dossier });
    await passage(ana);
    expect([(await passage(ana)).problem, (await passage(bo)).problem]).toEqual([null, null]);
  }, 60_000);

  it('« Échanger maintenant » l’apprend tout de suite, et qui est parti n’est plus « là maintenant »', async () => {
    const bo = await ordinateur('Bo');
    await admet(ana, bo);
    for (const o of [ana, bo]) {
      await o.call('team.here', { active: true, opened: null });
      await presenceOf(o.s, null as never).round();
    }
    expect((await bo.call('team.presence')).present.map((p) => p.name)).toEqual(['Ana']);
    // Le mot vient d'être cherché : un passage ordinaire ne le relit pas avant son heure.
    BOOK_TIMES.versionsMs = TEMPS.versionsMs;
    await passage(bo);
    const neuf = join(env.root, 'neuf');
    mkdirSync(neuf);
    const part = ana.call('team.movePlace', { folderPath: neuf, restart: true });
    // Une fiche ouverte pendant le changement ne redépose rien à l'ancien endroit.
    presenceOf(ana.s, null as never).setOpened('essai', [{ projectId: 'p', itemId: 'i', kind: 'item', editing: false, since: '2026-12-27T10:00:00.000Z' }]);
    await presenceOf(ana.s, null as never).round();
    await part;
    await presenceOf(bo.s, null as never).round();
    expect((await bo.call('team.presence')).present).toEqual([]);
    expect((await bo.call('team.exchangeNow')).problem).toMatchObject({ kind: 'other', message: AILLEURS });
    // Au nouvel endroit, le signe d'Ana part au premier tour.
    await presenceOf(ana.s, null as never).round();
    await bo.call('team.movePlace', { folderPath: neuf });
    await presenceOf(bo.s, null as never).round();
    expect((await bo.call('team.presence')).present.map((p) => p.name)).toEqual(['Ana']);
  }, 60_000);

  it('un dossier copié ailleurs, mot compris : qui y est ne s’y dit pas parti', async () => {
    const bo = await ordinateur('Bo');
    await admet(ana, bo);
    const neuf = join(env.root, 'neuf');
    mkdirSync(neuf);
    await ana.call('team.movePlace', { folderPath: neuf, restart: true });
    const copie = join(env.root, 'copie');
    cpSync(dossier, copie, { recursive: true });
    await ana.call('team.movePlace', { folderPath: copie });
    await passage(ana);
    await bo.call('team.movePlace', { folderPath: copie });
    expect((await passage(bo)).problem).toBeNull();
  }, 60_000);
});

describe('endroit en panne', () => {
  it('l’âge de la panne et les derniers signes restent après une fermeture', async () => {
    const bo = await ordinateur('Bo');
    await admet(ana, bo);
    await tour(bo, ana);
    const signe = await vuPar(ana, bo);
    expect(signe).not.toBeNull();
    renameSync(dossier, `${dossier}-perdu`);
    const panne = (await passage(ana)).problem!;
    expect(panne).toMatchObject({ kind: 'unreachable' });
    await new Promise((fait) => setTimeout(fait, 20));
    await rouvre(ana);
    expect((await passage(ana)).problem).toEqual(panne);
    expect(await vuPar(ana, bo)).toBe(signe);
    renameSync(`${dossier}-perdu`, dossier);
    expect((await passage(ana)).problem).toBeNull();
    await rouvre(ana);
    expect((await passage(ana)).problem).toBeNull();
  }, 60_000);
});

describe('endroit choisi', () => {
  it('l’intérieur du dossier d’équipe est refusé, et une autre équipe est reconnue', async () => {
    expect(await ana.call('team.checkPlace', { folderPath: join(dossier, TEAM_DIR) })).toEqual({ state: 'unusable', message: TEAM_FOLDER_CAUSES.inside });
    expect(await ana.call('team.checkPlace', { folderPath: dossier })).toEqual({ state: 'team', message: null });
    const [bo, autre] = [await ordinateur('Bo'), join(env.root, 'autre')];
    mkdirSync(autre);
    await bo.call('team.create', { name: 'Autre équipe', memberName: 'Bo', personId: null, deviceLabel: 'Poste', folderPath: autre });
    expect(await ana.call('team.checkPlace', { folderPath: autre })).toEqual({ state: 'team', message: null, isOther: true });
  });

  it('deux ordinateurs d’une personne sous le même nom : le second porte un numéro', async () => {
    const second = await ordinateur('Ana2');
    const { code } = await ana.call('team.invite', { who: { kind: 'member', memberId: (await membre(ana)).id } });
    await ana.echange();
    await second.call('team.join', { code, deviceLabel: 'Portable', folderPath: dossier });
    await tour(second, ana, second);
    await ana.call('team.answerRequest', { requestId: (await ana.equipe()).requests[0]!.id, accept: true });
    await tour(ana, second, second);
    for (const o of [ana, second]) expect((await membre(o)).devices.map((d) => [d.label, d.here]).sort()).toEqual([['Portable (2)', o === second], ['Portable', o === ana]]);
  });
});
