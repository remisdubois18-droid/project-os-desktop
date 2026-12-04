/**
 * EQUIPE-DROITS, S3a-2a, point 3 — `access.projectShares` sert `profileShares` (les profils donnés sur le projet) et
 * `profiles` (seulement les profils que l'appelant peut donner sur ce projet). Un compte qui figure dans `profileShares` ne
 * figure ni dans `shares` ni dans `candidates` ; le propriétaire n'y figure jamais. Un poste, mode équipe, API réelles.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { BASE_PROFILES, DELETE_SHARING_ROLE_ID, SHARING_ROLE_IDS } from '../../src/core/access';
import type { AccessPermission, AccessProfile, ProjectSharesView } from '../../src/core/contracts/api/access';
import { alphaOf, insertProfileRole, refused, team, type Team } from './equipe-droits-s3a-monde';

let t: Team | undefined;
afterEach(() => {
  t?.env.cleanup();
  t = undefined;
});

const profile = (cells: AccessProfile['cells']): AccessProfile => ({ format: 'project-os/access-profile', version: 1, cells });
const CONTRIBUTEUR = profile({ taches: 'edit', risques: 'edit' });
const WS = { kind: 'workspace' } as const;
const cap = (method: string): AccessPermission => ({ grant: { kind: 'capability', method }, scope: WS });
const nature = (n: 'read' | 'write'): AccessPermission => ({ grant: { kind: 'nature', nature: n }, scope: WS });
const onProject = (projectId: string) => ({ kind: 'project', projectId }) as const;
const assignmentsOf = (team: Team): string => JSON.stringify(team.db().all('SELECT * FROM access_assignments ORDER BY id'));

const inShares = (v: ProjectSharesView, accountId: string) => v.shares.filter((s) => s.accountId === accountId).map((s) => s.level);
const inProfiles = (v: ProjectSharesView, accountId: string) => (v.profileShares ?? []).filter((s) => s.accountId === accountId).map((s) => s.profileId);
const isCandidate = (v: ProjectSharesView, accountId: string) => v.candidates.some((c) => c.accountId === accountId);
/** Un compte figure dans une seule des trois listes, ou dans aucune. */
function expectOnePlace(v: ProjectSharesView, accounts: readonly string[]): void {
  for (const id of accounts) {
    const places = [inShares(v, id).length > 0, inProfiles(v, id).length > 0, isCandidate(v, id)].filter(Boolean).length;
    expect(places, id).toBeLessThanOrEqual(1);
  }
}

describe('S3a-2a, point 3 : la liste des accès d’un projet montre les profils', () => {
  it('Paul avec « Contributeur », Zoé avec « Suppression » : dans `profileShares`, ni dans `shares` ni dans `candidates` ; Tom en Lecture dans `shares` ; le propriétaire jamais dans `profileShares`', async () => {
    t = await team();
    const { alpha } = await alphaOf(t);
    await t.as(t.admin.id);
    const contributeur = await t.app.call('access.createRole', { name: 'Contributeur', profile: CONTRIBUTEUR });
    // Marc, propriétaire, tient aussi un profil sur son projet (posé par l'administratrice) : il reste « Propriétaire », rien d'autre.
    await t.app.call('access.assign', { accountId: t.marc.id, roleId: contributeur.id, scope: onProject(alpha.id) });
    await t.as(t.marc.id);
    const empty = await t.app.call('access.projectShares', { projectId: alpha.id });
    expect(empty.profileShares).toEqual([]);
    await t.app.call('access.shareProject', { projectId: alpha.id, accountId: t.tom.id, level: 'read' });
    await t.app.call('access.shareProject', { projectId: alpha.id, accountId: t.zoe.id, level: 'profile', profileId: DELETE_SHARING_ROLE_ID });
    const given = await t.app.call('access.shareProject', { projectId: alpha.id, accountId: t.paul.id, level: 'profile', profileId: contributeur.id });
    const view = await t.app.call('access.projectShares', { projectId: alpha.id });
    // La vue rendue par `shareProject` est celle de `projectShares`.
    expect(given).toEqual(view);
    expect(view.profileShares).toEqual([
      { accountId: t.paul.id, name: 'Paul', active: true, profileId: contributeur.id, profileName: 'Contributeur', profile: CONTRIBUTEUR },
      { accountId: t.zoe.id, name: 'Zoé', active: true, profileId: DELETE_SHARING_ROLE_ID, profileName: 'Partage : Suppression', profile: BASE_PROFILES.delete },
    ]);
    expect(view.shares.map((s) => [s.name, s.level])).toEqual([['Marc', 'owner'], ['Tom', 'read']]);
    expect(view.ownerId).toBe(t.marc.id);
    expect(inProfiles(view, t.marc.id)).toEqual([]);
    expect(view.candidates.map((c) => c.name)).toEqual(['Nadia', 'Sophie']);
    expectOnePlace(view, [t.admin.id, t.marc.id, t.paul.id, t.tom.id, t.zoe.id, t.sophie.id]);

    // Un compte désactivé garde sa ligne (son accès est conservé), marquée inactive.
    await t.as(t.admin.id);
    const paul = (await t.app.call('access.accounts')).find((a) => a.id === t!.paul.id)!;
    await t.app.call('access.updateAccount', { id: paul.id, rev: paul.rev, active: false });
    await t.as(t.marc.id);
    const after = await t.app.call('access.projectShares', { projectId: alpha.id });
    expect(after.profileShares!.find((s) => s.accountId === t!.paul.id)).toMatchObject({ active: false, profileId: contributeur.id });
    // Retiré : il redevient un compte à inviter s'il est actif ; inactif, il ne figure nulle part.
    await t.app.call('access.shareProject', { projectId: alpha.id, accountId: t.zoe.id, level: 'none' });
    const removed = await t.app.call('access.shareProject', { projectId: alpha.id, accountId: t.paul.id, level: 'none' });
    expect(removed.profileShares).toEqual([]);
    expect(isCandidate(removed, t.zoe.id)).toBe(true);
    expect(isCandidate(removed, t.paul.id)).toBe(false);
  }, 120_000);

  it('plusieurs accès posés par `access.assign` : rien n’est caché — une ligne par profil ; la Lecture, comprise dans tout profil, n’est pas répétée ; un profil illisible ne figure pas', async () => {
    t = await team();
    const { alpha } = await alphaOf(t);
    await t.as(t.admin.id);
    const contributeur = await t.app.call('access.createRole', { name: 'Contributeur', profile: CONTRIBUTEUR });
    insertProfileRole(t, 'profil-illisible', 'Venu de demain', '{"format":"project-os/access-profile","version":2,"cells":{}}');
    await t.reopen();
    const give = (accountId: string, roleId: string) => t!.app.call('access.assign', { accountId, roleId, scope: onProject(alpha.id) });
    // Paul : Lecture + « Contributeur ». Tom : Modification + « Contributeur » + Suppression. Zoé : illisible seul. Sophie : illisible + Lecture.
    await give(t.paul.id, SHARING_ROLE_IDS.read);
    await give(t.paul.id, contributeur.id);
    await give(t.tom.id, SHARING_ROLE_IDS.write);
    await give(t.tom.id, contributeur.id);
    await give(t.tom.id, DELETE_SHARING_ROLE_ID);
    await give(t.zoe.id, 'profil-illisible');
    await give(t.sophie.id, 'profil-illisible');
    await give(t.sophie.id, SHARING_ROLE_IDS.read);
    await t.as(t.marc.id);
    const view = await t.app.call('access.projectShares', { projectId: alpha.id });
    expect(inProfiles(view, t.paul.id)).toEqual([contributeur.id]);
    expect(inShares(view, t.paul.id)).toEqual([]);
    expect(inProfiles(view, t.tom.id)).toEqual([SHARING_ROLE_IDS.write, DELETE_SHARING_ROLE_ID, contributeur.id]);
    expect(inShares(view, t.tom.id)).toEqual([]);
    // Un profil illisible n'accorde rien : Zoé reste un compte à inviter ; Sophie est en Lecture.
    expect(inProfiles(view, t.zoe.id)).toEqual([]);
    expect(isCandidate(view, t.zoe.id)).toBe(true);
    expect(inShares(view, t.sophie.id)).toEqual(['read']);
    expect(inProfiles(view, t.sophie.id)).toEqual([]);
    expectOnePlace(view, [t.admin.id, t.marc.id, t.paul.id, t.tom.id, t.zoe.id, t.sophie.id]);
    // Un profil donné sur un autre projet ou sur tout l'espace ne figure pas dans la liste de ce projet.
    const beta = await t.app.call('projects.create', { name: 'Bêta', methodKey: 'builtin.simple' });
    expect((await t.app.call('access.projectShares', { projectId: beta.id })).profileShares).toEqual([]);
  }, 120_000);

  it('`profiles` : le propriétaire et l’administratrice reçoivent les trois profils de base et les profils lisibles, dans l’ordre ; jamais un rôle d’avant, le Propriétaire ni un profil illisible', async () => {
    t = await team();
    const { alpha } = await alphaOf(t);
    await t.as(t.admin.id);
    const controleur = await t.app.call('access.createRole', { name: 'Contrôleur de budget', profile: profile({ budget: 'edit' }) });
    const contributeur = await t.app.call('access.createRole', { name: 'Contributeur', profile: CONTRIBUTEUR });
    await t.app.call('access.createRole', { name: 'Rôle d’avant', permissions: [nature('read'), nature('write')] });
    insertProfileRole(t, 'profil-illisible', 'Venu de demain', 'pas du JSON');
    await t.reopen();
    const expected = [
      { profileId: SHARING_ROLE_IDS.read, profileName: 'Partage : Lecture', profile: BASE_PROFILES.read },
      { profileId: SHARING_ROLE_IDS.write, profileName: 'Partage : Modification', profile: BASE_PROFILES.write },
      { profileId: DELETE_SHARING_ROLE_ID, profileName: 'Partage : Suppression', profile: BASE_PROFILES.delete },
      { profileId: contributeur.id, profileName: 'Contributeur', profile: CONTRIBUTEUR },
      { profileId: controleur.id, profileName: 'Contrôleur de budget', profile: profile({ budget: 'edit' }) },
    ];
    expect((await t.app.call('access.projectShares', { projectId: alpha.id })).profiles).toEqual(expected);
    await t.as(t.marc.id);
    expect((await t.app.call('access.projectShares', { projectId: alpha.id })).profiles).toEqual(expected);
  }, 120_000);

  it('`profiles` ne sert que ce que l’appelant peut donner : Zoé gère les accès et lit l’espace sans y écrire — la Lecture seule ; donner « Contributeur » lui est refusé', async () => {
    t = await team();
    const { alpha } = await alphaOf(t);
    await t.as(t.admin.id);
    const contributeur = await t.app.call('access.createRole', { name: 'Contributeur', profile: CONTRIBUTEUR });
    const lecteur = await t.app.call('access.createRole', { name: 'Lecteur', profile: profile({}) });
    const manager = await t.app.call('access.createRole', { name: 'Gère les accès', permissions: [cap('access.assign'), cap('access.unassign'), cap('access.projectShares'), cap('access.shareProject'), cap('access.transferProjectOwner')] });
    const reader = await t.app.call('access.createRole', { name: 'Lit tout', permissions: [nature('read')] });
    await t.app.call('access.assign', { accountId: t.zoe.id, roleId: manager.id, scope: WS });
    await t.as(t.zoe.id);
    // Sans rien lire : elle gère la liste, mais ne peut donner aucun profil.
    expect((await t.app.call('access.projectShares', { projectId: alpha.id })).profiles).toEqual([]);
    await t.as(t.admin.id);
    await t.app.call('access.assign', { accountId: t.zoe.id, roleId: reader.id, scope: WS });
    await t.as(t.zoe.id);
    const view = await t.app.call('access.projectShares', { projectId: alpha.id });
    expect(view.profiles!.map((p) => p.profileId)).toEqual([SHARING_ROLE_IDS.read, lecteur.id]);
    const before = assignmentsOf(t);
    for (const profileId of [contributeur.id, DELETE_SHARING_ROLE_ID, SHARING_ROLE_IDS.write]) {
      const e = await refused(t.app.call('access.shareProject', { projectId: alpha.id, accountId: t.tom.id, level: 'profile', profileId }));
      expect((e.details as { reason?: string }).reason, profileId).toBe('delegation');
    }
    expect(assignmentsOf(t)).toBe(before);
    // Ce qui est dans sa liste, elle le donne.
    const given = await t.app.call('access.shareProject', { projectId: alpha.id, accountId: t.tom.id, level: 'profile', profileId: lecteur.id });
    expect(inProfiles(given, t.tom.id)).toEqual([lecteur.id]);
    // Tout profil servi dans `profiles` se donne ; tout profil lisible qui n'y est pas est refusé (même comparaison).
    await t.as(t.marc.id);
    const all = (await t.app.call('access.projectShares', { projectId: alpha.id })).profiles!;
    for (const p of all) await t.app.call('access.shareProject', { projectId: alpha.id, accountId: t.paul.id, level: 'profile', profileId: p.profileId });
  }, 120_000);

  it('après un changement de propriétaire, l’ancien propriétaire ne reçoit plus aucun profil à donner', async () => {
    t = await team();
    const { alpha } = await alphaOf(t);
    await t.as(t.admin.id);
    const contributeur = await t.app.call('access.createRole', { name: 'Contributeur', profile: CONTRIBUTEUR });
    // Marc lit et écrit tout l'espace par un rôle d'avant (sans gérer les droits) : il tiendrait donc tout ce qu'un profil
    // peut donner — mais, n'étant plus propriétaire, il ne gère plus la liste : aucun profil ne lui est servi.
    const wide = await t.app.call('access.createRole', { name: 'Lit et écrit tout', permissions: [nature('read'), nature('write')] });
    await t.app.call('access.assign', { accountId: t.marc.id, roleId: wide.id, scope: WS });
    await t.as(t.marc.id);
    await t.app.call('access.shareProject', { projectId: alpha.id, accountId: t.paul.id, level: 'profile', profileId: contributeur.id });
    expect((await t.app.call('access.projectShares', { projectId: alpha.id })).profiles!.length).toBe(4);
    const view = await t.app.call('access.transferProjectOwner', { projectId: alpha.id, newOwnerId: t.paul.id, formerAccess: 'write', motif: 'Paul reprend le projet' });
    expect(view.profiles).toEqual([]);
    expect(view.profileShares).toEqual([]);
    expect(view.shares.map((s) => [s.name, s.level])).toEqual([['Paul', 'owner'], ['Marc', 'write']]);
    await refused(t.app.call('access.projectShares', { projectId: alpha.id }));
  }, 120_000);
});
