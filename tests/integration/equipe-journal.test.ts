/** D-548 : le Journal dit qui a partagé un projet, changé un accès ou un profil, sur chaque ordinateur concerné. Vraie équipe, vrai dossier partagé. */
import { cpSync, rmSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { dropCopy } from '../../src/backend/modules/team/changes/copies';
import { journalActionText } from '../../src/core/journal/action-labels';
import { admet, ana, equipeAssemblee, membre, ordinateur, profil, projetPartage, tour, type Ordinateur } from '../helpers/equipe-assemblee';

equipeAssemblee();

const lignes = async (o: Ordinateur) => (await o.call('backup.auditQuery', { elementTypes: ['team'], limit: 200 })).events.reverse();
/** Les gestes d'équipe du Journal, du plus ancien au plus récent : « qui | action | ce qui s'est passé ». */
const GESTES = /^(project_|access_|profile_|act_void)/;
const gestes = async (o: Ordinateur) => (await lignes(o)).filter((e) => GESTES.test(e.action)).map((e) => `${e.actorName} | ${journalActionText(e.action, 'team')} | ${e.subject}`);
const membres = async (o: Ordinateur) => (await lignes(o)).filter((e) => /^(member_|admin_|device_)/.test(e.action)).map((e) => `${e.actorName} | ${e.action} | ${e.subject}`);
/** La chaîne tient, et rien de ces lignes n'attend de partir. */
async function sain(...qui: Ordinateur[]): Promise<void> {
  for (const o of qui) {
    expect(await o.call('backup.auditIntegrity', {}), o.nom).toMatchObject({ ok: true });
    expect((await o.call('team.exchange')).toSend, o.nom).toBe(0);
  }
}
const lecture = async () => ({ kind: 'profile', profileId: (await profil('Lecture')).id }) as const;

describe('le Journal dit les gestes d’équipe', () => {
  it('chaque geste, une fois, chez son auteur et chez les autres, avec son nom et sa date', async () => {
    const { bo, projet } = await projetPartage();
    const cleo = await ordinateur('Cléo');
    await admet(ana, cleo);
    const elle = (await membre(cleo)).id;
    await ana.call('team.setAccess', { projectId: projet, memberId: elle, access: await lecture() });
    await ana.call('team.setAccess', { projectId: projet, memberId: elle, access: { kind: 'owner' } });
    await tour(ana, bo, cleo);
    await cleo.call('team.setAccess', { projectId: projet, memberId: (await membre(bo)).id, access: await lecture() });
    await tour(cleo, ana, bo);
    await ana.call('team.setAccess', { projectId: projet, memberId: elle, access: { kind: 'none' } });
    await tour(ana, bo, cleo);
    await ana.call('team.unshareProject', { projectId: projet });
    await tour(ana, bo, cleo);

    const partage = ['Ana | Projet partagé | Ana a partagé le projet « Site public »', 'Ana | Accès donné | Ana a donné l’accès « Modification » à Bo dans « Site public »'];
    const pourCleo = ['Ana | Accès donné | Ana a donné l’accès « Lecture » à Cléo dans « Site public »', 'Ana | Responsable nommé | Ana a nommé Cléo responsable de « Site public »'];
    const parCleo = 'Cléo | Accès donné | Cléo a donné l’accès « Lecture » à Bo dans « Site public »';
    const retrait = 'Ana | Accès retiré | Ana a retiré l’accès de Cléo à « Site public »';
    const arret = 'Ana | Partage arrêté | Ana a arrêté le partage de « Site public »';
    const tout = [...partage, ...pourCleo, parCleo, retrait, arret];
    expect(await gestes(ana)).toEqual(tout);
    expect(await gestes(bo)).toEqual(tout);
    // Cléo ne lit que ce qui s'est passé pendant qu'elle avait accès : ni le partage d'avant, ni l'arrêt d'après.
    expect(await gestes(cleo)).toEqual([...pourCleo, parCleo, retrait]);

    const dates = async (o: Ordinateur) => (await lignes(o)).filter((e) => GESTES.test(e.action)).map((e) => e.at);
    expect(await dates(bo)).toEqual(await dates(ana));

    // Ni un autre échange, ni une fermeture ne les redit.
    await tour(ana, bo, cleo, ana, bo);
    for (const o of [ana, bo]) {
      await o.call('workspace.close');
      await o.demarre(false);
    }
    await tour(ana, bo, ana);
    expect(await gestes(ana)).toEqual(tout);
    expect(await gestes(bo)).toEqual(tout);
    await sain(ana, bo, cleo);
  }, 120_000);

  it('les profils : créé, changé, renommé, supprimé ; un geste refusé ne laisse rien', async () => {
    const bo = await ordinateur('Bo');
    await admet(ana, bo);
    const cells = (await profil('Lecture')).cells;
    await ana.call('team.saveProfile', { profileId: null, name: 'Suivi', cells });
    const { id } = await profil('Suivi');
    await ana.call('team.saveProfile', { profileId: id, name: 'Suivi', cells: { ...cells, documents: 'edit' } });
    await ana.call('team.saveProfile', { profileId: id, name: 'Relecture', cells: { ...cells, documents: 'edit' } });
    await expect(bo.call('team.saveProfile', { profileId: null, name: 'À moi', cells })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await ana.call('team.removeProfile', { profileId: id });
    await tour(ana, bo, ana);
    const tout = [
      'Ana | Profil créé | Ana a créé le profil « Suivi »',
      'Ana | Profil changé | Ana a changé le profil « Suivi »',
      'Ana | Profil changé | Ana a changé le profil « Suivi », devenu « Relecture »',
      'Ana | Profil supprimé | Ana a supprimé le profil « Relecture »',
    ];
    // Les profils de départ viennent avec l'équipe : personne ne les a créés un par un.
    expect(await gestes(ana)).toEqual(tout);
    expect(await gestes(bo)).toEqual(tout);
  }, 90_000);

  it('rien chez un membre sans accès, rien d’ancien chez un nouveau venu, et un administrateur ne lit pas le nom d’un projet qu’il n’a pas', async () => {
    const [bo, dan] = [await ordinateur('Bo'), await ordinateur('Dan')];
    await admet(ana, bo);
    await admet(ana, dan);
    const projet = (await bo.call('projects.create', { name: 'Projet discret', code: 'PDI', methodKey: 'builtin.simple' })).id;
    await tour(bo, ana);
    await bo.call('team.shareProject', { projectId: projet, access: [] });
    await tour(bo, ana, dan);
    const cleo = await ordinateur('Cléo');
    await admet(ana, cleo);
    await tour(ana, bo, dan, cleo);
    expect(await gestes(cleo)).toEqual([]);

    await ana.call('team.setAccess', { projectId: projet, memberId: (await membre(cleo)).id, access: await lecture() });
    await tour(ana, bo, cleo, dan, bo, cleo);
    expect(await gestes(bo)).toEqual(['Bo | Projet partagé | Bo a partagé le projet « Projet discret »', 'Ana | Accès donné | Ana a donné l’accès « Lecture » à Cléo dans « Projet discret »']);
    expect(await gestes(ana)).toEqual(['Bo | Projet partagé | Bo a partagé un projet', 'Ana | Accès donné | Ana a donné l’accès « Lecture » à Cléo dans un projet partagé par Bo']);
    expect(await gestes(dan)).toEqual([]);
    expect(await gestes(cleo)).toHaveLength(1);
    for (const o of [ana, dan]) expect(JSON.stringify(await lignes(o)), o.nom).not.toMatch(/discret/);
    await sain(ana, bo, cleo, dan);
  }, 120_000);

  it('les entrées, les nominations et les retraits se lisent aussi chez les autres, une seule fois chez leur auteur', async () => {
    const [bo, cleo] = [await ordinateur('Bo'), await ordinateur('Cléo')];
    await admet(ana, bo);
    await admet(ana, cleo);
    await tour(bo);
    await ana.call('team.setAdmin', { memberId: (await membre(bo)).id, admin: true });
    await tour(ana, bo);
    await bo.call('team.removeMember', { memberId: (await membre(cleo)).id });
    await tour(bo, ana, bo, ana);
    const suite = ['Ana | member_accept | Cléo (Poste Cléo)', 'Ana | admin_add | Bo', 'Bo | member_remove | Cléo'];
    expect(await membres(ana)).toEqual(['Ana | member_accept | Bo (Poste Bo)', ...suite]);
    // Sa propre entrée se lit déjà chez Bo sous « Entrée dans l'équipe ».
    expect(await membres(bo)).toEqual(suite);
    await sain(ana, bo);
  }, 120_000);

  it('un geste que l’équipe refuse après coup : son auteur lit qu’il est resté sans effet, les autres n’en lisent rien', async () => {
    const bo = await ordinateur('Bo');
    await admet(ana, bo, true);
    // Sans s'être vus : Bo crée un profil, Ana lui retire son rôle d'administrateur.
    await bo.call('team.saveProfile', { profileId: null, name: 'Suivi', cells: (await profil('Lecture')).cells });
    await ana.call('team.setAdmin', { memberId: (await membre(bo)).id, admin: false });
    await tour(ana, bo, ana, bo);
    expect(await gestes(bo)).toEqual(['Bo | Profil créé | Bo a créé le profil « Suivi »', 'Bo | Geste resté sans effet | Resté sans effet : Bo a créé le profil « Suivi »']);
    expect(await gestes(ana)).toEqual([]);
    await sain(ana, bo);
  }, 90_000);

  it('base restaurée : les gestes faits depuis la copie reviennent, chacun une fois', async () => {
    const { bo, projet } = await projetPartage();
    const lui = (await membre(bo)).id;
    await ana.call('workspace.close');
    const copie = `${ana.espace}-copie`;
    cpSync(ana.espace, copie, { recursive: true });
    await ana.demarre(false);
    await ana.call('team.setAccess', { projectId: projet, memberId: lui, access: await lecture() });
    await tour(ana, bo);
    const tout = await gestes(bo);
    expect(tout).toHaveLength(3);
    await ana.call('workspace.close');
    rmSync(ana.espace, { recursive: true });
    cpSync(copie, ana.espace, { recursive: true });
    await ana.demarre(false);
    await tour(ana, ana, bo, ana, bo);
    expect((await lignes(ana)).some((e) => e.action === 'device_renew')).toBe(true);
    expect(await gestes(ana)).toEqual(tout);
    expect(await gestes(bo)).toEqual(tout);
    await sain(ana, bo);
  }, 90_000);

  it('la copie retirée de cet ordinateur : le nom du projet quitte ses lignes, qui ne se redisent pas', async () => {
    const { bo, projet } = await projetPartage();
    await ana.call('team.setAccess', { projectId: projet, memberId: (await membre(bo)).id, access: { kind: 'none' } });
    await tour(ana, bo);
    const avant = await gestes(bo);
    expect(avant).toHaveLength(3);
    bo.marque();
    dropCopy(bo.s, projet);
    await ana.call('team.saveProfile', { profileId: null, name: 'Suivi', cells: (await profil('Lecture')).cells });
    await tour(ana, bo);
    expect(await gestes(bo)).toHaveLength(avant.length + 1);
    expect(JSON.stringify(await lignes(bo))).not.toMatch(/Site public/);
    await sain(ana, bo);
  }, 90_000);
});
