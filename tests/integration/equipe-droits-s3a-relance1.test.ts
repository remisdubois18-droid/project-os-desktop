/**
 * EQUIPE-DROITS, S3a-1b, relance 1 — R1 : le partage simple retire aussi « Partage : Suppression » (retrait de l'accès,
 * retour en Lecture, Modification demandée, changement de propriétaire) et la liste du partage montre le compte qui la
 * tient ; R5 : un rôle qui porte un profil ne se copie pas. Un poste, mode équipe, API réelles.
 * (R4, retrait d'un rôle à profil illisible : `equipe-droits-s3a-delegation.test.ts`.)
 */
import { afterEach, describe, expect, it } from 'vitest';
import { DELETE_SHARING_ROLE_ID, SHARING_ROLE_IDS } from '../../src/core/access';
import { alphaOf, insertProfileRole, refused, team, type Team } from './equipe-droits-s3a-monde';

let t: Team | undefined;
afterEach(() => {
  t?.env.cleanup();
  t = undefined;
});

const onProject = (projectId: string) => ({ kind: 'project', projectId }) as const;
/** Attributions d'un compte sur un projet, lues en base : `[identifiant, rôle]`, triées par rôle. */
const heldOn = (team: Team, accountId: string, projectId: string): [string, string][] =>
  team
    .db()
    .all<{ id: string; role_id: string }>(`SELECT id, role_id FROM access_assignments WHERE account_id = ? AND scope_kind = 'project' AND project_id = ? ORDER BY role_id`, accountId, projectId)
    .map((r) => [r.id, r.role_id]);
const rolesOn = (team: Team, accountId: string, projectId: string): string[] => heldOn(team, accountId, projectId).map(([, role]) => role);

/** L'administratrice pose « Partage : Suppression » à ce compte sur ce projet (seule voie avant S3a-2a) ; retour au compte de Marc. */
async function giveDelete(team: Team, accountId: string, projectId: string): Promise<void> {
  await team.as(team.admin.id);
  await team.app.call('access.assign', { accountId, roleId: DELETE_SHARING_ROLE_ID, scope: onProject(projectId) });
  await team.as(team.marc.id);
}

/** Paul supprime l'action d'Alpha, puis la restaure (preuve qu'il tient la Suppression) ; l'état revient à celui d'avant. */
async function paulDeletes(team: Team, actionId: string): Promise<void> {
  await team.as(team.paul.id);
  const item = await team.app.call('items.get', { id: actionId });
  await team.app.call('items.delete', { id: item.id, rev: item.rev });
  const gone = await team.app.call('items.get', { id: actionId });
  await team.app.call('items.restore', { id: gone.id, rev: gone.rev });
  await team.as(team.marc.id);
}

/** Paul ne supprime pas : refus `FORBIDDEN`, l'action n'est pas supprimée. */
async function paulDoesNotDelete(team: Team, actionId: string): Promise<void> {
  await team.as(team.paul.id);
  const rev = team.db().get<{ rev: number }>('SELECT rev FROM items WHERE id = ?', actionId)!.rev;
  await refused(team.app.call('items.delete', { id: actionId, rev }));
  expect(team.db().get<{ deleted_at: string | null }>('SELECT deleted_at FROM items WHERE id = ?', actionId)!.deleted_at).toBeNull();
  await team.as(team.marc.id);
}

describe('S3a-1b, relance 1 — R1 : le partage simple retire « Partage : Suppression »', () => {
  it('Suppression seule, puis « aucun accès » : le compte ne supprime plus, ne lit plus, et ne tient plus rien sur le projet', async () => {
    t = await team();
    const { alpha, action } = await alphaOf(t);
    await giveDelete(t, t.paul.id, alpha.id);
    expect(rolesOn(t, t.paul.id, alpha.id)).toEqual([DELETE_SHARING_ROLE_ID]);
    await paulDeletes(t, action.id);

    const view = await t.app.call('access.shareProject', { projectId: alpha.id, accountId: t.paul.id, level: 'none' });
    expect(view.shares.some((s) => s.accountId === t!.paul.id)).toBe(false);
    expect(view.candidates.some((c) => c.accountId === t!.paul.id)).toBe(true);
    expect(rolesOn(t, t.paul.id, alpha.id)).toEqual([]);
    await paulDoesNotDelete(t, action.id);
    await t.as(t.paul.id);
    await refused(t.app.call('items.list', { projectId: alpha.id }));
  }, 120_000);

  it('Modification et Suppression, puis « aucun accès » : les deux attributions sont retirées', async () => {
    t = await team();
    const { alpha, action } = await alphaOf(t);
    await t.app.call('access.shareProject', { projectId: alpha.id, accountId: t.paul.id, level: 'write' });
    await giveDelete(t, t.paul.id, alpha.id);
    await paulDeletes(t, action.id);
    await t.app.call('access.shareProject', { projectId: alpha.id, accountId: t.paul.id, level: 'none' });
    expect(rolesOn(t, t.paul.id, alpha.id)).toEqual([]);
    await paulDoesNotDelete(t, action.id);
  }, 120_000);

  it('Suppression, puis « Lecture » : le compte ne supprime plus et ne tient que la Lecture', async () => {
    t = await team();
    const { alpha, action } = await alphaOf(t);
    await giveDelete(t, t.paul.id, alpha.id);
    await paulDeletes(t, action.id);
    const view = await t.app.call('access.shareProject', { projectId: alpha.id, accountId: t.paul.id, level: 'read' });
    expect(view.shares.find((s) => s.accountId === t!.paul.id)?.level).toBe('read');
    expect(rolesOn(t, t.paul.id, alpha.id)).toEqual([SHARING_ROLE_IDS.read]);
    await paulDoesNotDelete(t, action.id);
    await t.as(t.paul.id);
    expect((await t.app.call('items.list', { projectId: alpha.id })).map((i) => i.id)).toEqual([action.id]);
    await refused(t.app.call('items.update', { id: action.id, rev: (await t.app.call('items.get', { id: action.id })).rev, title: 'Refusé' }));
  }, 120_000);

  it('Lecture et Suppression, puis « Lecture » (niveau de Lecture déjà tenu) : la Suppression est retirée, la Lecture reste la même ligne', async () => {
    t = await team();
    const { alpha, action } = await alphaOf(t);
    await t.app.call('access.shareProject', { projectId: alpha.id, accountId: t.paul.id, level: 'read' });
    const read = heldOn(t, t.paul.id, alpha.id);
    await giveDelete(t, t.paul.id, alpha.id);
    await paulDeletes(t, action.id);
    await t.app.call('access.shareProject', { projectId: alpha.id, accountId: t.paul.id, level: 'read' });
    expect(heldOn(t, t.paul.id, alpha.id)).toEqual(read);
    await paulDoesNotDelete(t, action.id);
  }, 120_000);

  it('Modification et Suppression, puis « Modification » : le partage simple pose exactement le niveau demandé — une seule attribution, la Modification, et plus de suppression', async () => {
    t = await team();
    const { alpha, action } = await alphaOf(t);
    await t.app.call('access.shareProject', { projectId: alpha.id, accountId: t.paul.id, level: 'write' });
    const write = heldOn(t, t.paul.id, alpha.id);
    expect(write.map(([, role]) => role)).toEqual([SHARING_ROLE_IDS.write]);
    await giveDelete(t, t.paul.id, alpha.id);
    await paulDeletes(t, action.id);

    const view = await t.app.call('access.shareProject', { projectId: alpha.id, accountId: t.paul.id, level: 'write' });
    expect(view.shares.find((s) => s.accountId === t!.paul.id)?.level).toBe('write');
    // La Modification déjà tenue n'est ni retirée ni reposée : même ligne, aucune trace inutile au Journal.
    expect(heldOn(t, t.paul.id, alpha.id)).toEqual(write);
    await paulDoesNotDelete(t, action.id);
    // Il modifie toujours.
    await t.as(t.paul.id);
    const item = await t.app.call('items.get', { id: action.id });
    expect((await t.app.call('items.update', { id: item.id, rev: item.rev, title: 'Changée par Paul' })).title).toBe('Changée par Paul');
    // Sans Suppression à retirer, redemander la Modification n'écrit rien (comme avant).
    await t.as(t.marc.id);
    const before = JSON.stringify(t.db().all('SELECT * FROM access_assignments ORDER BY id'));
    await t.app.call('access.shareProject', { projectId: alpha.id, accountId: t.paul.id, level: 'write' });
    expect(JSON.stringify(t.db().all('SELECT * FROM access_assignments ORDER BY id'))).toBe(before);
  }, 120_000);

  it('liste du partage : un compte en Suppression (seule, avec la Lecture ou avec la Modification) y figure — dans `profileShares` depuis S3a-2a —, jamais parmi les comptes à inviter ; le propriétaire reste « owner »', async () => {
    t = await team();
    const { alpha } = await alphaOf(t);
    await t.app.call('access.shareProject', { projectId: alpha.id, accountId: t.tom.id, level: 'read' });
    await t.app.call('access.shareProject', { projectId: alpha.id, accountId: t.zoe.id, level: 'write' });
    const level = async (accountId: string) => (await t!.app.call('access.projectShares', { projectId: alpha.id })).shares.find((s) => s.accountId === accountId)?.level;
    const candidate = async (accountId: string) => (await t!.app.call('access.projectShares', { projectId: alpha.id })).candidates.some((c) => c.accountId === accountId);
    expect([await level(t.paul.id), await level(t.tom.id), await level(t.zoe.id), await level(t.marc.id)]).toEqual([undefined, 'read', 'write', 'owner']);
    expect(await candidate(t.paul.id)).toBe(true);

    for (const account of [t.paul, t.tom, t.zoe, t.marc]) await giveDelete(t, account.id, alpha.id);
    // Avant S3a-2a (R1) : `['write', 'write', 'write', 'owner']` dans `shares` (la liste disait « Modification » pour un compte
    // qui supprime aussi). Depuis S3a-2a (point 3) : ces comptes figurent dans `profileShares`, au lieu de `shares`.
    expect([await level(t.paul.id), await level(t.tom.id), await level(t.zoe.id), await level(t.marc.id)]).toEqual([undefined, undefined, undefined, 'owner']);
    const profilesOf = async (accountId: string) => ((await t!.app.call('access.projectShares', { projectId: alpha.id })).profileShares ?? []).filter((s) => s.accountId === accountId).map((s) => s.profileId);
    expect(await profilesOf(t.paul.id)).toEqual([DELETE_SHARING_ROLE_ID]);
    expect(await profilesOf(t.tom.id)).toEqual([DELETE_SHARING_ROLE_ID]);
    expect(await profilesOf(t.zoe.id)).toEqual([SHARING_ROLE_IDS.write, DELETE_SHARING_ROLE_ID]);
    expect(await profilesOf(t.marc.id)).toEqual([]);
    for (const account of [t.paul, t.tom, t.zoe, t.marc]) expect(await candidate(account.id), account.name).toBe(false);
    const view = await t.app.call('access.projectShares', { projectId: alpha.id });
    expect(view.ownerId).toBe(t.marc.id);
    expect(view.shares.map((s) => s.accountId)).toHaveLength(new Set(view.shares.map((s) => s.accountId)).size);
    // La Suppression d'un autre projet ne fait pas paraître le compte ici.
    const beta = await t.app.call('projects.create', { name: 'Bêta', methodKey: 'builtin.simple' });
    await giveDelete(t, t.sophie.id, beta.id);
    expect(await level(t.sophie.id)).toBeUndefined();
    expect(await candidate(t.sophie.id)).toBe(true);
  }, 120_000);

  it('changement de propriétaire : l’ancien propriétaire qui tenait aussi la Suppression la perd, sans accès gardé (plus aucune attribution) comme avec la Modification gardée (elle seule)', async () => {
    t = await team();
    const { alpha, action } = await alphaOf(t);
    await giveDelete(t, t.marc.id, alpha.id);
    expect(rolesOn(t, t.marc.id, alpha.id)).toEqual([SHARING_ROLE_IDS.owner, DELETE_SHARING_ROLE_ID].sort());
    await t.app.call('access.transferProjectOwner', { projectId: alpha.id, newOwnerId: t.paul.id, formerAccess: 'none', motif: 'Essai de la relance 1' });
    expect(rolesOn(t, t.marc.id, alpha.id)).toEqual([]);
    expect(rolesOn(t, t.paul.id, alpha.id)).toEqual([SHARING_ROLE_IDS.owner]);
    const rev = t.db().get<{ rev: number }>('SELECT rev FROM items WHERE id = ?', action.id)!.rev;
    await refused(t.app.call('items.delete', { id: action.id, rev }));
    await refused(t.app.call('items.list', { projectId: alpha.id }));
    expect(t.db().get<{ deleted_at: string | null }>('SELECT deleted_at FROM items WHERE id = ?', action.id)!.deleted_at).toBeNull();

    // Retour : Paul, propriétaire qui tient aussi la Suppression, rend le projet à Marc en gardant la Modification.
    await giveDelete(t, t.paul.id, alpha.id);
    await t.as(t.paul.id);
    await t.app.call('access.transferProjectOwner', { projectId: alpha.id, newOwnerId: t.marc.id, formerAccess: 'write', motif: 'Essai de la relance 1, retour' });
    expect(rolesOn(t, t.paul.id, alpha.id)).toEqual([SHARING_ROLE_IDS.write]);
    await refused(t.app.call('items.delete', { id: action.id, rev }));
    expect((await t.app.call('items.update', { id: action.id, rev, title: 'Paul modifie encore' })).title).toBe('Paul modifie encore');
  }, 120_000);

  it('changement de propriétaire : le nouveau propriétaire qui tenait la Suppression ne garde que « Propriétaire »', async () => {
    t = await team();
    const { alpha } = await alphaOf(t);
    await t.app.call('access.shareProject', { projectId: alpha.id, accountId: t.paul.id, level: 'write' });
    await giveDelete(t, t.paul.id, alpha.id);
    await t.app.call('access.transferProjectOwner', { projectId: alpha.id, newOwnerId: t.paul.id, formerAccess: 'read', motif: 'Essai de la relance 1' });
    expect(rolesOn(t, t.paul.id, alpha.id)).toEqual([SHARING_ROLE_IDS.owner]);
    expect(rolesOn(t, t.marc.id, alpha.id)).toEqual([SHARING_ROLE_IDS.read]);
  }, 120_000);
});

describe('S3a-1b, relance 1 — R5, repris par S3a-2a (point 1) : un profil se copie par son réglage, jamais par des permissions', () => {
  it('copier un profil (de base ou ordinaire) copie son réglage, jamais un rôle vide ; un profil illisible ou des permissions fournies à la main : refus avec un motif, rien n’est écrit ; un rôle d’avant et « Partage : Propriétaire » se copient comme avant', async () => {
    t = await team();
    insertProfileRole(t, 'profil-illisible', 'Profil illisible', '{"version":99}');
    const lisible = t.db().get<{ profile: string }>('SELECT profile FROM access_roles WHERE id = ?', SHARING_ROLE_IDS.read)!.profile;
    insertProfileRole(t, 'profil-ordinaire', 'Profil ordinaire', lisible);
    await t.reopen();
    const roles = await t.app.call('access.roles', {});
    expect(roles.find((r) => r.id === 'profil-ordinaire')?.profile, 'profil ordinaire lisible').toEqual(expect.any(Object));
    expect(roles.find((r) => r.id === 'profil-illisible')?.profile).toBeNull();
    const rows = () => JSON.stringify(t!.db().all('SELECT * FROM access_roles ORDER BY id'));
    const before = rows();
    // Avant S3a-2a (R5) : tout rôle à profil → `VALIDATION`, « Ce rôle porte un profil : il ne se copie pas ici. ».
    // Depuis S3a-2a : des permissions fournies à la main ne se mêlent jamais à un profil ; un profil illisible ne se copie pas.
    for (const fromRole of [SHARING_ROLE_IDS.read, SHARING_ROLE_IDS.write, DELETE_SHARING_ROLE_ID, 'profil-ordinaire', 'profil-illisible']) {
      const e = await refused(t.app.call('access.createRole', { name: `Copie de ${fromRole}`, fromRole, permissions: [] }), 'VALIDATION');
      expect(e.message, fromRole).toBe('Un profil se copie avec son réglage seul, sans permissions ni préréglage.');
    }
    const e = await refused(t.app.call('access.createRole', { name: 'Copie de profil-illisible', fromRole: 'profil-illisible' }), 'VALIDATION');
    expect(e.message).toBe('Ce profil est illisible sur ce poste : il ne se copie pas.');
    expect(rows()).toBe(before);
    // Un profil lisible se copie : le réglage de la source, des permissions vides — jamais un rôle d'avant vide.
    for (const fromRole of [SHARING_ROLE_IDS.read, SHARING_ROLE_IDS.write, DELETE_SHARING_ROLE_ID, 'profil-ordinaire']) {
      const made = await t.app.call('access.createRole', { name: `Copie de ${fromRole}`, fromRole });
      expect(made.profile, fromRole).toEqual(roles.find((r) => r.id === fromRole)!.profile);
      expect(made.permissions).toEqual([]);
      expect(t.db().get<{ profile: string | null }>('SELECT profile FROM access_roles WHERE id = ?', made.id)!.profile).not.toBeNull();
    }

    const legacy = await t.app.call('access.createRole', { name: 'Rôle d’avant', permissions: [{ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'workspace' } }] });
    const copy = await t.app.call('access.createRole', { name: 'Copie du rôle d’avant', fromRole: legacy.id });
    expect(copy.permissions).toEqual(legacy.permissions);
    const owner = roles.find((r) => r.id === SHARING_ROLE_IDS.owner)!;
    const ownerCopy = await t.app.call('access.createRole', { name: 'Copie du Propriétaire', fromRole: owner.id });
    expect(ownerCopy.permissions).toEqual(owner.permissions);
    expect(ownerCopy.permissions.length).toBeGreaterThan(0);
  }, 120_000);
});
