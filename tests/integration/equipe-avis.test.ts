/** D-618, sur de vrais ordinateurs : ce que chacun apprend des gestes des autres, une fois et une seule, et ce que « C'est vu » laisse derrière lui. */
import { cpSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { settleNotices } from '../../src/backend/modules/team/life/notices';
import type { TeamNotice } from '../../src/core/contracts/api/team-life';
import { admet, ana, env, equipeAssemblee, membre, ordinateur, passage, profil, projetPartage, soi, tour, type Ordinateur } from '../helpers/equipe-assemblee';

equipeAssemblee();

const avis = (o: Ordinateur) => o.call('team.notices');
/** Un avis par ligne : sorte, auteur, projets, accès. */
const enBref = (liste: readonly TeamNotice[]): string[] =>
  liste.map((n) => [n.kind, n.by ?? '?', n.projects.map((p) => p.name).join('+') || (n.count > 0 ? `${n.count} sans nom` : ''), n.access ? (n.access.kind === 'owner' ? 'responsable' : n.access.name) : ''].filter((x) => x !== '').join(' · '));
const dit = async (o: Ordinateur) => enBref(await avis(o));
/** « C'est vu », un par un, comme à l'écran. */
async function lit(o: Ordinateur): Promise<string[]> {
  const lus: string[] = [];
  for (let reste = await avis(o); reste[0]; ) {
    lus.push(...enBref(reste.slice(0, 1)));
    reste = await o.call('team.readNotice', { mark: reste[0].mark });
  }
  return lus;
}
const enProfil = async (nom: string) => ({ kind: 'profile' as const, profileId: (await profil(nom)).id });
const lignes = (o: Ordinateur) => Object.fromEntries(o.s.db.all<{ subject: string; state: string }>('SELECT subject, state FROM team_notices_seen').map((r) => [r.subject, r.state]));
const suppression = (o: Ordinateur, id: string) => ({ id, rev: o.s.projects.get(id).rev });

describe('accès et partage', () => {
  it('ouvert, changé, retiré, puis partage arrêté : Bo lit chaque geste d’Ana, qui n’apprend rien des siens', async () => {
    const { bo, projet } = await projetPartage();
    expect(await avis(bo)).toEqual([
      { mark: expect.stringMatching(/^[0-9a-f]{64}$/), kind: 'opened', by: 'Ana', teamName: 'Équipe projets', projects: [{ id: projet, name: 'Site public' }], count: 1, access: { kind: 'profile', name: 'Modification' }, profile: null },
    ]);
    expect(await lit(bo)).toEqual(['opened · Ana · Site public · Modification']);
    const memberId = (await membre(bo)).id;
    const donne = async (access: Awaited<ReturnType<typeof enProfil>> | { kind: 'none' } | { kind: 'owner' }) => {
      await ana.call('team.setAccess', { projectId: projet, memberId, access });
      await tour(ana, bo);
      return lit(bo);
    };
    expect(await donne(await enProfil('Lecture'))).toEqual(['changed · Ana · Site public · Lecture']);
    expect(await donne({ kind: 'owner' })).toEqual(['changed · Ana · Site public · responsable']);
    expect(await donne({ kind: 'none' })).toEqual(['closed · Ana · Site public']);
    expect(await donne(await enProfil('Modification'))).toEqual(['opened · Ana · Site public · Modification']);
    await ana.call('team.unshareProject', { projectId: projet });
    await tour(ana, bo);
    expect(await lit(bo)).toEqual(['stopped · Ana · Site public']);
    expect((await bo.call('projects.list')).map((p) => p.name)).toEqual(['Site public']);
    await tour(ana, bo, ana, bo);
    expect([await dit(ana), await dit(bo)]).toEqual([[], []]);
  }, 90_000);

  it('arrêté puis repris avant que Bo lise : rien', async () => {
    const { bo, projet } = await projetPartage();
    await lit(bo);
    await ana.call('team.unshareProject', { projectId: projet });
    await tour(ana, bo);
    expect(await dit(bo)).toEqual(['stopped · Ana · Site public']);
    await ana.call('team.shareProject', { projectId: projet, access: [{ memberId: (await membre(bo)).id, access: await enProfil('Modification') }] });
    await tour(ana, bo, ana, bo);
    expect(await dit(bo)).toEqual([]);
  }, 60_000);

  it('un profil changé dit ce qu’il permet maintenant ; renommé, il ne dit rien', async () => {
    const { bo } = await projetPartage();
    await lit(bo);
    await bo.echange();
    const { id, cells } = await profil('Modification');
    await ana.call('team.saveProfile', { profileId: id, name: 'Rédaction', cells });
    await tour(ana, bo);
    expect(await dit(bo)).toEqual([]);
    await ana.call('team.saveProfile', { profileId: id, name: 'Rédaction', cells: { taches: 'edit' } });
    await tour(ana, bo);
    expect(await avis(bo)).toMatchObject([{ kind: 'profile', by: 'Ana', count: 1, access: null, profile: { name: 'Rédaction', cells: { taches: 'edit' } } }]);
    expect(await lit(bo)).toHaveLength(1);
  }, 60_000);
});

describe('le projet lui-même', () => {
  it('supprimé, restauré, effacé par Ana : dit à Bo, pas à l’autre ordinateur d’Ana ; après l’effacement, aucun nom nulle part', async () => {
    const { bo, projet } = await projetPartage();
    const ana2 = await ordinateur('Ana2');
    await admet(ana, ana2, false, (await membre(ana)).id);
    await tour(ana, ana2, bo, ana2);
    await lit(bo);
    const partout = async () => {
      await tour(ana, bo, ana2);
      return [await dit(bo), await dit(ana2), await dit(ana)];
    };
    await ana.call('projects.delete', suppression(ana, projet));
    expect(await partout()).toEqual([['trashed · Ana · Site public'], [], []]);
    await lit(bo);
    await ana.call('projects.restore', suppression(ana, projet));
    expect(await partout()).toEqual([['restored · Ana · Site public · Modification'], [], []]);
    // Restauré avant d'être lu, puis supprimé de nouveau : plus rien à dire.
    await ana.call('projects.delete', suppression(ana, projet));
    expect(await partout()).toEqual([[], [], []]);
    await ana.call('trash.purgeProject', { projectId: projet, confirmName: 'Site public' });
    expect(await partout()).toEqual([['erased · Ana · 1 sans nom'], [], []]);
    expect(JSON.stringify(await avis(bo))).not.toContain('Site public');
    expect(JSON.stringify(bo.s.db.all('SELECT * FROM team_notices_seen'))).not.toContain('Site public');
    await lit(bo);
    await tour(ana, bo, ana2);
    for (const o of [ana, bo, ana2]) expect([await dit(o), Object.keys(lignes(o)).filter((k) => k.startsWith('project:'))]).toEqual([[], []]);
  }, 120_000);
});

describe('la place dans l’équipe', () => {
  it('retirée par Ana : l’avis se lit encore quand plus rien ne s’échange, et se range', async () => {
    const { bo } = await projetPartage();
    await lit(bo);
    await ana.call('team.removeMember', { memberId: (await membre(bo)).id });
    await tour(ana, bo);
    expect((await bo.call('team.overview')).kind).toBe('removed');
    expect(await avis(bo)).toMatchObject([{ kind: 'removed', by: 'Ana', teamName: 'Équipe projets', count: 0 }]);
    await bo.app.call('workspace.close');
    await bo.demarre(false);
    expect(await lit(bo)).toEqual(['removed · Ana']);
    // Invitée de nouveau, la personne a une place neuve : ce qu'on lui ouvre s'annonce de nouveau.
    await admet(ana, bo);
    const [projet] = await ana.call('projects.list');
    await ana.call('team.setAccess', { projectId: projet!.id, memberId: (await membre(bo)).id, access: await enProfil('Lecture') });
    await tour(ana, bo, ana, bo);
    expect(await lit(bo)).toEqual(['opened · Ana · Site public · Lecture']);
    expect(new Set(bo.s.db.all<{ m: string }>('SELECT DISTINCT member_id AS m FROM team_notices_seen').map((r) => r.m)).size).toBe(1);
  }, 120_000);

  it('un second ordinateur n’apprend rien de ce que Bo a déjà ; retiré par lui-même, puis Bo parti : aucun des deux ne dit rien', async () => {
    const { bo } = await projetPartage();
    await lit(bo);
    const bo2 = await ordinateur('Bo2');
    await admet(bo, bo2, false, (await membre(bo)).id);
    await tour(ana, bo, bo2, ana, bo2);
    expect((await bo2.call('projects.list')).map((p) => p.name)).toEqual(['Site public']);
    expect(await dit(bo2)).toEqual([]);
    // Retiré par Bo lui-même, depuis son autre ordinateur ; puis Bo s'en va.
    await bo.call('team.removeDevice', { deviceId: soi(bo2).device_id });
    for (const o of [bo, bo2, ana]) await passage(o);
    expect([(await bo2.call('team.overview')).kind, await dit(bo2)]).toEqual(['removed', []]);
    await bo.call('team.removeMember', { memberId: (await membre(bo)).id });
    await passage(bo);
    expect([(await bo.call('team.overview')).kind, await dit(bo)]).toEqual(['removed', []]);
  }, 90_000);

  it('un seul ordinateur de Bo retiré par Ana : cet ordinateur-là le dit', async () => {
    const { bo } = await projetPartage();
    await lit(bo);
    const bo2 = await ordinateur('Bo2');
    await admet(bo, bo2, false, (await membre(bo)).id);
    await tour(ana, bo, bo2, ana, bo2);
    await ana.call('team.removeDevice', { deviceId: soi(bo2).device_id });
    await tour(ana, bo, bo2);
    expect([await dit(bo), await dit(bo2)]).toEqual([[], ['deviceRemoved · Ana']]);
  }, 90_000);

  it('deux ordinateurs qui se retirent l’un l’autre : dit des deux côtés', async () => {
    const { bo } = await projetPartage();
    await lit(bo);
    const bo2 = await ordinateur('Bo2');
    await admet(bo, bo2, false, (await membre(bo)).id);
    await tour(ana, bo, bo2, ana, bo2);
    await bo.call('team.removeDevice', { deviceId: soi(bo2).device_id });
    await bo2.call('team.removeDevice', { deviceId: soi(bo).device_id });
    for (const o of [bo, bo2, bo, bo2, ana]) await passage(o);
    expect([await dit(bo), await dit(bo2)]).toEqual([['rivals · ?'], ['rivals · ?']]);
  }, 90_000);

  it('nommé administrateur, puis plus', async () => {
    const { bo } = await projetPartage();
    await lit(bo);
    const memberId = (await membre(bo)).id;
    await ana.call('team.setAdmin', { memberId, admin: true });
    await tour(ana, bo);
    expect(await lit(bo)).toEqual(['adminGiven · Ana']);
    await ana.call('team.setAdmin', { memberId, admin: false });
    await tour(ana, bo);
    expect(await lit(bo)).toEqual(['adminTaken · Ana']);
  }, 60_000);

  it('dix projets ouverts avant le premier passage : un seul avis', async () => {
    const bo = await ordinateur('Bo');
    await admet(ana, bo);
    const access = [{ memberId: (await membre(bo)).id, access: await enProfil('Lecture') }];
    for (let i = 0; i < 10; i++) {
      const { id } = await ana.call('projects.create', { name: `Projet ${i}`, code: `P${i}`, methodKey: 'builtin.simple' });
      await ana.call('team.shareProject', { projectId: id, access });
    }
    await tour(ana, bo);
    expect(await avis(bo)).toMatchObject([{ kind: 'opened', by: 'Ana', count: 10, access: null }]);
    expect((await avis(bo))[0]!.projects).toHaveLength(10);
  }, 90_000);
});

describe('« C’est vu »', () => {
  it('tient après une réouverture, vaut pour cet ordinateur seul, et n’écrit rien au Journal', async () => {
    const { bo, projet } = await projetPartage();
    await lit(bo);
    const bo2 = await ordinateur('Bo2');
    await admet(bo, bo2, false, (await membre(bo)).id);
    await tour(ana, bo, bo2, ana, bo2);
    await ana.call('team.setAccess', { projectId: projet, memberId: (await membre(bo)).id, access: await enProfil('Lecture') });
    await tour(ana, bo, bo2);
    const journal = () => bo.s.db.get<{ n: number }>('SELECT count(*) AS n FROM events')!.n;
    const avant = journal();
    expect(await lit(bo)).toEqual(['changed · Ana · Site public · Lecture']);
    expect(journal()).toBe(avant);
    await bo.app.call('workspace.close');
    await bo.demarre(false);
    expect([await dit(bo), await dit(bo2)]).toEqual([[], ['changed · Ana · Site public · Lecture']]);
  }, 90_000);

  it('l’avis a changé entre la lecture et le clic : rien n’est marqué, et le nouveau est rendu', async () => {
    const { bo, projet } = await projetPartage();
    await lit(bo);
    const memberId = (await membre(bo)).id;
    await ana.call('team.setAccess', { projectId: projet, memberId, access: { kind: 'none' } });
    await tour(ana, bo);
    const [affiche] = await avis(bo);
    expect(affiche).toMatchObject({ kind: 'closed' });
    // Accès retiré, puis partage arrêté : pour ce projet, l'état à noter est le même. L'avis, lui, dit autre chose.
    await ana.call('team.unshareProject', { projectId: projet });
    await tour(ana, bo);
    const rendu = await bo.call('team.readNotice', { mark: affiche!.mark });
    expect(enBref(rendu)).toEqual(['stopped · Ana · Site public']);
    expect(await avis(bo)).toEqual(rendu);
    await expect(bo.call('team.readNotice', { mark: 'x' })).rejects.toThrow();
  }, 60_000);

  it('sans équipe, ou pendant une demande d’entrée : aucun avis, et rien à marquer', async () => {
    const seul = await ordinateur('Seul');
    expect(await avis(seul)).toEqual([]);
    expect(await seul.call('team.readNotice', { mark: 'a'.repeat(64) })).toEqual([]);
    expect(lignes(seul)).toEqual({});
  });
});

describe('solidité', () => {
  it('base restaurée d’avant l’ouverture : l’avis revient ; restaurée d’après, l’identité neuve n’apprend rien', async () => {
    const { bo, projet } = await projetPartage();
    await lit(bo);
    const memberId = (await membre(bo)).id;
    const second = (await ana.call('projects.create', { name: 'Second', code: 'SEC', methodKey: 'builtin.simple' })).id;
    const copie = async (nom: string) => {
      await bo.app.call('workspace.close');
      cpSync(bo.espace, join(env.root, nom), { recursive: true });
      await bo.demarre(false);
    };
    const restaure = async (nom: string) => {
      await bo.app.call('workspace.close');
      rmSync(bo.espace, { recursive: true });
      cpSync(join(env.root, nom), bo.espace, { recursive: true });
      await bo.demarre(false);
      for (let i = 0; i < 4; i++) await tour(bo, ana);
    };
    await copie('avant');
    await ana.call('team.shareProject', { projectId: second, access: [{ memberId, access: await enProfil('Lecture') }] });
    await tour(ana, bo);
    expect(await lit(bo)).toEqual(['opened · Ana · Second · Lecture']);
    await copie('apres');
    await bo.call('items.create', { projectId: projet, typeKey: 'action', title: 'Partie avant la panne' });
    await tour(bo, ana);
    const poste = soi(bo).device_id;
    await restaure('apres');
    expect(soi(bo).device_id).not.toBe(poste);
    expect(await dit(bo)).toEqual([]);
    await restaure('avant');
    expect(await dit(bo)).toEqual(['opened · Ana · Second · Lecture']);
  }, 120_000);

  it('une opération en plusieurs étapes est en cours : rien n’est noté avant sa fin', async () => {
    const { bo } = await projetPartage();
    const avant = lignes(bo);
    bo.marque();
    bo.s.db.run("DELETE FROM team_notices_seen WHERE subject = 'admin'");
    bo.s.beginBatch();
    settleNotices(bo.s, null as never);
    expect(lignes(bo)).not.toHaveProperty('admin');
    bo.s.abortBatch();
    settleNotices(bo.s, null as never);
    expect(lignes(bo)).toEqual(avant);
  }, 60_000);
});
