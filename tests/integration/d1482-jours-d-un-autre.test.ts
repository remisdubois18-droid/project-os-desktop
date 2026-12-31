/** D-1482 : chacun note ses jours, un administrateur ceux des autres (D-136), et la personne apprend ce qui a changé, par qui. */
import { afterEach, describe, expect, it } from 'vitest';
import { DAYS_SEEN_META } from '../../src/backend/modules/workcal/service';
import { calendarFor, calendarsOf } from '../../src/core/domain/workcal-resolve';
import { workdaysPersonId } from '../../src/backend/util/workdays-id';
import { JUDGED_BY_META } from '../../src/backend/modules/team/changes/catch-up';
import { teamChangesOf } from '../../src/backend/modules/team/changes/service';
import { RULES } from '../../src/core/team/editions';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { admet, ana, env, equipeAssemblee, membre, ordinateur, profil, tour, type Ordinateur } from '../helpers/equipe-assemblee';
import { regles } from '../helpers/postes';

const COURANTE = RULES.edition;
afterEach(() => {
  RULES.edition = COURANTE;
});
const noter = async (o: Ordinateur, name: string, ...jours: string[]) => {
  await o.call('workcal.setPerson', { account: null, name, rhythms: [], off: jours.map((jour) => ({ from: jour, to: jour, part: 'day' as const })), worked: [] });
};
const absences = async (o: Ordinateur, name: string) => ((await o.call('workcal.people')).people.find((p) => p.name === name)?.off ?? []).map((s) => s.from);
const avis = async (o: Ordinateur) => (await o.call('workcal.inTeam')).news.map((n) => ({ by: n.by, added: n.added, removed: n.removed }));
const vu = async (o: Ordinateur) => o.call('workcal.newsSeen', { to: (await o.call('workcal.inTeam')).to });
/** Bo ne fait que lire ; Cleo est responsable de son propre projet. */
async function trois() {
  const [bo, cleo] = [await ordinateur('Bo'), await ordinateur('Cleo')];
  await admet(ana, bo);
  await admet(ana, cleo);
  const projet = (await ana.call('projects.create', { name: 'Site public', code: 'SITE', methodKey: 'builtin.simple' })).id;
  await ana.call('team.shareProject', { projectId: projet, access: [{ memberId: (await membre(bo)).id, access: { kind: 'profile', profileId: (await profil('Lecture')).id } }] });
  const sien = (await cleo.call('projects.create', { name: 'À Cleo', code: 'CLEO', methodKey: 'builtin.simple' })).id;
  await cleo.call('team.shareProject', { projectId: sien, access: [] });
  await tour(ana, bo, cleo, ana, bo, cleo);
  return { bo, cleo };
}

describe('qui note les jours de qui', () => {
  equipeAssemblee();

  it('une personne en « Lecture » note les siens ; un responsable de projet ne note pas ceux d’un autre', async () => {
    const { bo, cleo } = await trois();
    await noter(bo, 'Bo', '2027-06-07');
    await tour(bo, ana, cleo);
    for (const o of [ana, bo, cleo]) expect(await absences(o, 'Bo')).toEqual(['2027-06-07']);
    for (const name of ['Bo', 'Ana', 'Une personne du support']) await expect(noter(cleo, name, '2027-06-08'), name).rejects.toThrow('se notent par elle-même');
    expect(await cleo.call('workcal.inTeam')).toMatchObject({ mayWriteOthers: false, admins: ['Ana'] });
    expect(await ana.call('workcal.inTeam')).toMatchObject({ mayWriteOthers: true, news: [] });
    await noter(ana, 'Une personne du support', '2027-06-08');
    await tour(ana, bo, cleo);
    expect(await absences(cleo, 'Une personne du support')).toEqual(['2027-06-08']);
  }, 120_000);

  it('un envoi fait autrement est refusé partout, et rien ne change', async () => {
    const { bo, cleo } = await trois();
    await noter(bo, 'Bo', '2027-06-07');
    await tour(bo, ana, cleo);
    cleo.triche = true;
    cleo.marque();
    teamChangesOf(cleo.s).useLaw(regles());
    await noter(cleo, 'Bo', '2027-06-09');
    await tour(cleo, ana, bo);
    for (const o of [ana, bo]) expect(await absences(o, 'Bo')).toEqual(['2027-06-07']);
    expect(await avis(bo)).toEqual([]);
  }, 120_000);

  it('ses propres jours ne se rattachent pas à quelqu’un d’autre', async () => {
    const { bo, cleo } = await trois();
    await noter(bo, 'Bo', '2027-06-07');
    await noter(cleo, 'Cleo', '2027-06-14');
    await tour(bo, cleo, ana, bo, cleo);
    const deBo = async (o: Ordinateur) => calendarFor('Bo', calendarsOf(await o.call('workcal.get'))).calendar.closed;
    const avant = await deBo(ana);
    expect(avant.length).toBeGreaterThan(0);
    cleo.triche = true;
    cleo.marque();
    teamChangesOf(cleo.s).useLaw(regles());
    cleo.s.tx(() => cleo.s.db.run('UPDATE workcal_people SET account = ? WHERE id = ?', 'Bo', workdaysPersonId('Cleo')));
    await tour(cleo, ana, bo);
    for (const o of [ana, bo]) expect(await deBo(o)).toEqual(avant);
  }, 120_000);

  it('un nom venu d’un tableur, sur deux lignes ou très long, n’empêche pas une équipe de commencer', async () => {
    const zoe = await ordinateur('Zoe');
    const noms = ['Dupont\nJean', `Prestataires : ${'x'.repeat(300)}`];
    for (const nom of noms) await noter(zoe, nom, '2027-06-07');
    const dossier = join(env.root, 'autre-partage');
    mkdirSync(dossier);
    await zoe.call('team.create', { name: 'Autre', memberName: 'Zoe', personId: null, deviceLabel: 'Poste', folderPath: dossier });
    const yan = await ordinateur('Yan');
    await admet(zoe, yan, false, null, dossier);
    const lus = (await yan.call('workcal.people')).people.map((p) => p.off.length);
    expect(lus).toEqual([1, 1]);
    await noter(zoe, noms[0]!);
  }, 120_000);
});

describe('la personne apprend ce qui a changé', () => {
  equipeAssemblee();

  it('qui, et quoi, jusqu’à ce qu’elle l’ait vu ; ce qu’elle fait elle-même ne se dit pas', async () => {
    const { bo, cleo } = await trois();
    await noter(bo, 'Bo', '2027-06-07', '2027-06-14');
    await tour(bo, ana, cleo);
    await noter(ana, 'Bo', '2027-06-14', '2027-06-08');
    await tour(ana, bo, cleo);
    expect(await avis(bo)).toEqual([{ by: 'Ana', added: ['absence du 08/06/2027'], removed: ['absence du 07/06/2027'] }]);
    for (const o of [ana, cleo]) expect(await avis(o)).toEqual([]);
    expect((await bo.call('workcal.inTeam')).last).toMatchObject([{ name: 'Bo', by: 'Ana' }]);
    const { to } = await bo.call('workcal.inTeam');
    await noter(ana, 'Bo', '2027-06-14', '2027-06-08', '2027-06-21');
    await tour(ana, bo);
    // Arrivé entre la lecture et « J'ai vu » : il reste à voir.
    await bo.call('workcal.newsSeen', { to });
    expect(await avis(bo)).toEqual([{ by: 'Ana', added: ['absence du 21/06/2027'], removed: [] }]);
    // Reprise par la personne : plus rien à dire.
    await noter(bo, 'Bo', '2027-06-14');
    expect(await avis(bo)).toEqual([]);
    await vu(bo);
    await bo.call('workspace.close');
    await bo.demarre(false);
    expect(await avis(bo)).toEqual([]);
  }, 120_000);

  it('sous son nouveau nom : l’absence recopiée ne se dit pas, celle qu’un autre remet se dit', async () => {
    const { bo } = await trois();
    await noter(bo, 'Bo', '2027-06-07', '2027-06-14');
    await tour(bo, ana);
    await ana.call('team.rename', { target: { kind: 'member', id: (await membre(bo)).id }, name: 'Bo Martin' });
    await tour(ana, bo, ana, bo);
    await noter(ana, 'Bo Martin', '2027-06-07', '2027-06-14', '2027-06-21');
    await tour(ana, bo);
    expect(await avis(bo)).toEqual([{ by: 'Ana', added: ['absence du 21/06/2027'], removed: [] }]);
    await noter(bo, 'Bo Martin', '2027-06-07');
    await tour(bo, ana);
    await noter(ana, 'Bo Martin', '2027-06-07', '2027-06-14');
    await tour(ana, bo);
    expect(await avis(bo)).toEqual([{ by: 'Ana', added: ['absence du 14/06/2027'], removed: [] }]);
  }, 120_000);

  it('une mise à jour ne redit pas ce qui était déjà là', async () => {
    const { bo } = await trois();
    await noter(ana, 'Bo', '2027-06-08');
    await tour(ana, bo);
    bo.s.db.run('DELETE FROM workspace_meta WHERE key = ?', DAYS_SEEN_META);
    await bo.call('workspace.close');
    await bo.demarre(false);
    expect(await avis(bo)).toEqual([]);
    await expect(bo.call('workcal.newsSeen', { to: 'autre chose' })).rejects.toThrow('ne se lit pas');
  }, 120_000);

  it('sans équipe, rien n’est limité et rien n’est à dire', async () => {
    const seul = await ordinateur('Dan');
    expect(await seul.call('workcal.inTeam')).toEqual({ news: [], to: '', last: [], mayWriteOthers: true, admins: [] });
    await noter(seul, 'Une personne du support', '2027-06-08');
    expect(await absences(seul, 'Une personne du support')).toEqual(['2027-06-08']);
  }, 60_000);
});

describe('avec une équipe d’avant', () => {
  equipeAssemblee(() => {
    RULES.edition = 3;
  });

  it('ce qu’un responsable avait noté avant cette règle reste ; la suite suit la nouvelle', async () => {
    const { bo, cleo } = await trois();
    await noter(cleo, 'Bo', '2027-06-08');
    await tour(cleo, ana, bo);
    RULES.edition = COURANTE;
    for (const o of [ana, bo, cleo]) {
      o.s.db.run('UPDATE workspace_meta SET value = ? WHERE key = ?', '0.0.1', JUDGED_BY_META);
      await o.call('workspace.close');
      await o.demarre(false);
    }
    await tour(ana, bo, cleo, ana, bo, cleo);
    for (const o of [ana, bo, cleo]) expect(await absences(o, 'Bo')).toEqual(['2027-06-08']);
    await expect(noter(cleo, 'Bo', '2027-06-09')).rejects.toThrow('se notent par elle-même');
  }, 150_000);
});
