/**
 * EQUIPE-DROITS, S3a-2a, point 2 — remplacement : `access.shareProject` (tout niveau, `none` compris) retire **toutes** les
 * attributions de partage du compte sur ce projet — Lecture, Modification, « Partage : Suppression » et tout profil — avant
 * de poser la nouvelle ; les attributions d'un rôle d'avant ne sont pas touchées. `access.transferProjectOwner` retire de
 * même le profil du nouveau propriétaire. Un poste, mode équipe, API réelles.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { DELETE_SHARING_ROLE_ID, SHARING_ROLE_IDS } from '../../src/core/access';
import type { AccessProfile } from '../../src/core/contracts/api/access';
import { insertProfileRole, refused, rubricsOf, team, type Team } from './equipe-droits-s3a-monde';

let t: Team | undefined;
afterEach(() => {
  t?.env.cleanup();
  t = undefined;
});

const profile = (cells: AccessProfile['cells']): AccessProfile => ({ format: 'project-os/access-profile', version: 1, cells });
const onProject = (projectId: string) => ({ kind: 'project', projectId }) as const;
/** Attributions d'un compte sur un projet, lues en base : `[identifiant, rôle]`, triées par rôle. */
const heldOn = (team: Team, accountId: string, projectId: string): [string, string][] =>
  team
    .db()
    .all<{ id: string; role_id: string }>(`SELECT id, role_id FROM access_assignments WHERE account_id = ? AND scope_kind = 'project' AND project_id = ? ORDER BY role_id`, accountId, projectId)
    .map((r) => [r.id, r.role_id]);
const rolesOn = (team: Team, accountId: string, projectId: string): string[] => heldOn(team, accountId, projectId).map(([, role]) => role);
const accessEvents = (team: Team): number => team.db().get<{ n: number }>(`SELECT COUNT(*) AS n FROM events WHERE entity_kind IN ('access_role', 'access_assignment')`)!.n;

async function update(team: Team, id: string, title: string) {
  const rev = team.db().get<{ rev: number }>('SELECT rev FROM items WHERE id = ?', id)!.rev;
  return team.app.call('items.update', { id, rev, title });
}
async function remove(team: Team, id: string) {
  const rev = team.db().get<{ rev: number }>('SELECT rev FROM items WHERE id = ?', id)!.rev;
  return team.app.call('items.delete', { id, rev });
}
const deleted = (team: Team, id: string) => team.db().get<{ deleted_at: string | null }>('SELECT deleted_at FROM items WHERE id = ?', id)!.deleted_at !== null;

/** L'administratrice crée « Contributeur » et « Contrôleur de budget » ; retour sur le compte de Marc. */
async function twoProfiles(team: Team) {
  await team.as(team.admin.id);
  const contributeur = await team.app.call('access.createRole', { name: 'Contributeur', profile: profile({ taches: 'edit', risques: 'edit' }) });
  const controleur = await team.app.call('access.createRole', { name: 'Contrôleur de budget', profile: profile({ budget: 'edit' }) });
  await team.as(team.marc.id);
  return { contributeur, controleur };
}

describe('S3a-2a, point 2 : donner un accès remplace le précédent', () => {
  it('Paul passe de « Suppression » à « Lecture », puis ne supprime plus ; il ne tient que la Lecture', async () => {
    t = await team();
    const { alpha, task } = await rubricsOf(t);
    await t.app.call('access.shareProject', { projectId: alpha.id, accountId: t.paul.id, level: 'profile', profileId: DELETE_SHARING_ROLE_ID });
    expect(rolesOn(t, t.paul.id, alpha.id)).toEqual([DELETE_SHARING_ROLE_ID]);
    await t.as(t.paul.id);
    await remove(t, task.id);
    expect(deleted(t, task.id)).toBe(true);
    const gone = await t.app.call('items.get', { id: task.id });
    await t.app.call('items.restore', { id: gone.id, rev: gone.rev });

    await t.as(t.marc.id);
    await t.app.call('access.shareProject', { projectId: alpha.id, accountId: t.paul.id, level: 'read' });
    expect(rolesOn(t, t.paul.id, alpha.id)).toEqual([SHARING_ROLE_IDS.read]);
    await t.as(t.paul.id);
    await refused(remove(t, task.id));
    expect(deleted(t, task.id)).toBe(false);
    await refused(update(t, task.id, 'Refusé : Paul est en Lecture'));
    expect(await t.app.call('items.list', { projectId: alpha.id })).toHaveLength(3);
  }, 120_000);

  it('un profil est remplacé par un niveau, par un autre profil, par rien : jamais deux accès de partage à la fois', async () => {
    t = await team();
    const { alpha, task, cost } = await rubricsOf(t);
    const { contributeur, controleur } = await twoProfiles(t);

    // Modification → « Contributeur » : la Modification est retirée (Paul ne change plus le budget).
    await t.app.call('access.shareProject', { projectId: alpha.id, accountId: t.paul.id, level: 'write' });
    await t.app.call('access.shareProject', { projectId: alpha.id, accountId: t.paul.id, level: 'profile', profileId: contributeur.id });
    expect(rolesOn(t, t.paul.id, alpha.id)).toEqual([contributeur.id]);
    await t.as(t.paul.id);
    await update(t, task.id, 'Tâche changée');
    await refused(update(t, cost.id, 'Refusé'));

    // « Contributeur » → « Contrôleur de budget » : l'ancien profil est retiré (Paul ne change plus les tâches).
    await t.as(t.marc.id);
    await t.app.call('access.shareProject', { projectId: alpha.id, accountId: t.paul.id, level: 'profile', profileId: controleur.id });
    expect(rolesOn(t, t.paul.id, alpha.id)).toEqual([controleur.id]);
    await t.as(t.paul.id);
    await update(t, cost.id, 'Dépense changée');
    await refused(update(t, task.id, 'Refusé'));

    // Profil → Lecture : plus aucune écriture.
    await t.as(t.marc.id);
    await t.app.call('access.shareProject', { projectId: alpha.id, accountId: t.paul.id, level: 'read' });
    expect(rolesOn(t, t.paul.id, alpha.id)).toEqual([SHARING_ROLE_IDS.read]);
    await t.as(t.paul.id);
    await refused(update(t, cost.id, 'Refusé'));

    // Lecture → profil → Modification : le profil est retiré, la Modification seule reste.
    await t.as(t.marc.id);
    await t.app.call('access.shareProject', { projectId: alpha.id, accountId: t.paul.id, level: 'profile', profileId: contributeur.id });
    expect(rolesOn(t, t.paul.id, alpha.id)).toEqual([contributeur.id]);
    await t.app.call('access.shareProject', { projectId: alpha.id, accountId: t.paul.id, level: 'write' });
    expect(rolesOn(t, t.paul.id, alpha.id)).toEqual([SHARING_ROLE_IDS.write]);

    // Profil → aucun accès : plus rien ; Paul ne lit plus le projet ; le profil, que plus personne n'a, se supprime.
    await t.app.call('access.shareProject', { projectId: alpha.id, accountId: t.paul.id, level: 'profile', profileId: contributeur.id });
    await t.app.call('access.shareProject', { projectId: alpha.id, accountId: t.paul.id, level: 'none' });
    expect(rolesOn(t, t.paul.id, alpha.id)).toEqual([]);
    await t.as(t.paul.id);
    await refused(t.app.call('items.list', { projectId: alpha.id }));
    await t.as(t.admin.id);
    await t.app.call('access.deleteRole', { id: contributeur.id, rev: contributeur.rev });
  }, 120_000);

  it('le profil déjà tenu, seul : rien n’est écrit (même ligne, aucune trace) ; tenu avec d’autres : il reste seul, sur la même ligne', async () => {
    t = await team();
    const { alpha, task } = await rubricsOf(t);
    const { contributeur } = await twoProfiles(t);
    await t.app.call('access.shareProject', { projectId: alpha.id, accountId: t.paul.id, level: 'profile', profileId: contributeur.id });
    const [line] = heldOn(t, t.paul.id, alpha.id);
    const events = accessEvents(t);
    await t.app.call('access.shareProject', { projectId: alpha.id, accountId: t.paul.id, level: 'profile', profileId: contributeur.id });
    expect(heldOn(t, t.paul.id, alpha.id)).toEqual([line]);
    expect(accessEvents(t)).toBe(events);
    await t.app.call('access.shareProject', { projectId: alpha.id, accountId: t.zoe.id, level: 'none' });
    expect(accessEvents(t)).toBe(events);

    // L'administratrice lui ajoute, par `access.assign`, la Lecture, la Modification et la Suppression : quatre accès de partage.
    await t.as(t.admin.id);
    for (const roleId of [SHARING_ROLE_IDS.read, SHARING_ROLE_IDS.write, DELETE_SHARING_ROLE_ID]) await t.app.call('access.assign', { accountId: t.paul.id, roleId, scope: onProject(alpha.id) });
    expect(rolesOn(t, t.paul.id, alpha.id)).toHaveLength(4);
    await t.as(t.paul.id);
    await remove(t, task.id);
    const gone = await t.app.call('items.get', { id: task.id });
    await t.app.call('items.restore', { id: gone.id, rev: gone.rev });
    // Marc redonne « Contributeur » : il reste seul, sur sa ligne d'origine ; Paul ne supprime plus.
    await t.as(t.marc.id);
    await t.app.call('access.shareProject', { projectId: alpha.id, accountId: t.paul.id, level: 'profile', profileId: contributeur.id });
    expect(heldOn(t, t.paul.id, alpha.id)).toEqual([line]);
    await t.as(t.paul.id);
    await refused(remove(t, task.id));
    await update(t, task.id, 'Toujours changée par Paul');
  }, 120_000);

  it('un rôle d’avant sur le même projet n’est pas touché ; un profil illisible est retiré comme tout profil', async () => {
    t = await team();
    const { alpha, task } = await rubricsOf(t);
    const { contributeur } = await twoProfiles(t);
    await t.as(t.admin.id);
    const legacy = await t.app.call('access.createRole', { name: 'Rôle d’avant', permissions: [{ grant: { kind: 'capability', method: 'items.delete' }, scope: { kind: 'workspace' } }] });
    await t.app.call('access.assign', { accountId: t.paul.id, roleId: legacy.id, scope: onProject(alpha.id) });
    insertProfileRole(t, 'profil-illisible', 'Venu de demain', '{"format":"project-os/access-profile","version":2,"cells":{}}');
    await t.reopen();
    await t.app.call('access.assign', { accountId: t.paul.id, roleId: 'profil-illisible', scope: onProject(alpha.id) });
    await t.as(t.marc.id);
    await t.app.call('access.shareProject', { projectId: alpha.id, accountId: t.paul.id, level: 'profile', profileId: contributeur.id });
    expect(rolesOn(t, t.paul.id, alpha.id).sort()).toEqual([contributeur.id, legacy.id].sort());
    // Les droits s'ajoutent (conception § 2.6 v) : le rôle d'avant donne toujours « Supprimer un objet ».
    await t.as(t.paul.id);
    await remove(t, task.id);
    expect(deleted(t, task.id)).toBe(true);
    await t.as(t.marc.id);
    await t.app.call('access.shareProject', { projectId: alpha.id, accountId: t.paul.id, level: 'none' });
    expect(rolesOn(t, t.paul.id, alpha.id)).toEqual([legacy.id]);
    // Le profil illisible seul, puis « aucun accès » : retiré aussi.
    await t.as(t.admin.id);
    await t.app.call('access.assign', { accountId: t.tom.id, roleId: 'profil-illisible', scope: onProject(alpha.id) });
    await t.as(t.marc.id);
    await t.app.call('access.shareProject', { projectId: alpha.id, accountId: t.tom.id, level: 'none' });
    expect(rolesOn(t, t.tom.id, alpha.id)).toEqual([]);
    // Un profil donné sur un autre projet ou sur tout l'espace n'est pas touché.
    const beta = await t.app.call('projects.create', { name: 'Bêta', methodKey: 'builtin.simple' });
    await t.app.call('access.shareProject', { projectId: beta.id, accountId: t.zoe.id, level: 'profile', profileId: contributeur.id });
    await t.as(t.admin.id);
    await t.app.call('access.assign', { accountId: t.zoe.id, roleId: contributeur.id, scope: { kind: 'workspace' } });
    await t.as(t.marc.id);
    await t.app.call('access.shareProject', { projectId: alpha.id, accountId: t.zoe.id, level: 'read' });
    await t.app.call('access.shareProject', { projectId: alpha.id, accountId: t.zoe.id, level: 'none' });
    expect(rolesOn(t, t.zoe.id, beta.id)).toEqual([contributeur.id]);
    expect(t.db().all(`SELECT role_id FROM access_assignments WHERE account_id = ? AND scope_kind = 'workspace'`, t.zoe.id)).toEqual([{ role_id: contributeur.id }]);
  }, 120_000);
});

describe('S3a-2a, point 2 : changement de propriétaire', () => {
  it('le nouveau propriétaire perd son profil : il ne tient que « Propriétaire » ; l’ancien garde exactement l’accès choisi', async () => {
    t = await team();
    const { alpha } = await rubricsOf(t);
    const { contributeur, controleur } = await twoProfiles(t);
    await t.app.call('access.shareProject', { projectId: alpha.id, accountId: t.paul.id, level: 'profile', profileId: contributeur.id });
    // Marc, encore propriétaire, tient aussi un profil sur Alpha (posé par l'administratrice).
    await t.as(t.admin.id);
    await t.app.call('access.assign', { accountId: t.marc.id, roleId: controleur.id, scope: onProject(alpha.id) });
    await t.as(t.marc.id);
    await t.app.call('access.transferProjectOwner', { projectId: alpha.id, newOwnerId: t.paul.id, formerAccess: 'read', motif: 'Paul reprend le projet' });
    expect(rolesOn(t, t.paul.id, alpha.id)).toEqual([SHARING_ROLE_IDS.owner]);
    expect(rolesOn(t, t.marc.id, alpha.id)).toEqual([SHARING_ROLE_IDS.read]);
    // Retour : Paul rend le projet à Marc et ne garde rien.
    await t.as(t.paul.id);
    await t.app.call('access.transferProjectOwner', { projectId: alpha.id, newOwnerId: t.marc.id, formerAccess: 'none', motif: 'Retour à Marc' });
    expect(rolesOn(t, t.marc.id, alpha.id)).toEqual([SHARING_ROLE_IDS.owner]);
    expect(rolesOn(t, t.paul.id, alpha.id)).toEqual([]);
  }, 120_000);
});
