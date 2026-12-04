/**
 * EQUIPE-DROITS, S3a-1b — « pas d'élévation » calculée sur le profil (jamais sur des permissions vides), verrou de « Partage :
 * Suppression », niveau inconnu refusé par `shareProject`, réactivation d'un compte. Un poste, mode équipe, API réelles.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { accessService } from '../../src/backend/modules/access';
import { DELETE_SHARING_ROLE_ID, SHARING_ROLE_IDS } from '../../src/core/access';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import { alphaOf, insertProfileRole, refused, team, type Team } from './equipe-droits-s3a-monde';

let t: Team | undefined;
afterEach(() => {
  t?.env.cleanup();
  t = undefined;
});

const WS = { kind: 'workspace' } as const;
const cap = (method: string): AccessPermission => ({ grant: { kind: 'capability', method }, scope: WS });
const nature = (n: 'read' | 'write'): AccessPermission => ({ grant: { kind: 'nature', nature: n }, scope: WS });
const onProject = (projectId: string) => ({ kind: 'project', projectId }) as const;
const assignmentsOf = (team: Team): string => JSON.stringify(team.db().all('SELECT * FROM access_assignments ORDER BY id'));

describe('S3a-1b : délégation calculée sur le profil', () => {
  it('Zoé ne tient que « Attribuer un rôle » sur Alpha (rôle d’avant) : elle ne donne ni Lecture, ni Modification, ni Suppression, à elle-même compris ; elle ne retire pas celle de Paul', async () => {
    t = await team();
    const { alpha } = await alphaOf(t);
    await t.app.call('access.shareProject', { projectId: alpha.id, accountId: t.paul.id, level: 'write' });
    await t.as(t.admin.id);
    const giver = await t.app.call('access.createRole', { name: 'Attribue sur un projet', permissions: [cap('access.assign'), cap('access.unassign'), cap('access.assignments')] });
    await t.app.call('access.assign', { accountId: t.zoe.id, roleId: giver.id, scope: onProject(alpha.id) });
    const paulWrite = (await t.app.call('access.assignments')).find((a) => a.accountId === t!.paul.id && a.roleId === SHARING_ROLE_IDS.write)!;
    const before = assignmentsOf(t);

    await t.as(t.zoe.id);
    for (const roleId of [SHARING_ROLE_IDS.read, SHARING_ROLE_IDS.write, DELETE_SHARING_ROLE_ID]) {
      for (const accountId of [t.zoe.id, t.tom.id]) {
        const e = await refused(t.app.call('access.assign', { accountId, roleId, scope: onProject(alpha.id) }));
        expect((e.details as { reason?: string }).reason, `${roleId} à ${accountId}`).toBe('delegation');
        expect(e.message).toContain('Pas d’élévation de privilèges');
      }
    }
    const e = await refused(t.app.call('access.unassign', { id: paulWrite.id }));
    expect((e.details as { reason?: string }).reason).toBe('delegation');
    expect(assignmentsOf(t)).toBe(before);
    // Elle ne supprime toujours rien et ne lit pas le projet.
    await refused(t.app.call('items.list', { projectId: alpha.id }));
    // L'administratrice, qui tient tout, donne et retire.
    await t.as(t.admin.id);
    const given = await t.app.call('access.assign', { accountId: t.tom.id, roleId: DELETE_SHARING_ROLE_ID, scope: onProject(alpha.id) });
    await t.app.call('access.unassign', { id: given.id });
    await t.app.call('access.unassign', { id: paulWrite.id });
  }, 120_000);

  it('on ne donne que ce qu’on tient : avec la Modification (profil) et « Attribuer un rôle », Lecture et Modification passent, pas la Suppression ; avec la Suppression, elle passe ; jamais sur un autre projet ni sur l’espace', async () => {
    t = await team();
    const { alpha } = await alphaOf(t);
    const beta = await t.app.call('projects.create', { name: 'Bêta', methodKey: 'builtin.simple' });
    await t.app.call('access.shareProject', { projectId: alpha.id, accountId: t.zoe.id, level: 'write' });
    await t.as(t.admin.id);
    const giver = await t.app.call('access.createRole', { name: 'Attribue sur un projet', permissions: [cap('access.assign'), cap('access.unassign')] });
    await t.app.call('access.assign', { accountId: t.zoe.id, roleId: giver.id, scope: onProject(alpha.id) });

    await t.as(t.zoe.id);
    const read = await t.app.call('access.assign', { accountId: t.tom.id, roleId: SHARING_ROLE_IDS.read, scope: onProject(alpha.id) });
    const write = await t.app.call('access.assign', { accountId: t.paul.id, roleId: SHARING_ROLE_IDS.write, scope: onProject(alpha.id) });
    let e = await refused(t.app.call('access.assign', { accountId: t.paul.id, roleId: DELETE_SHARING_ROLE_ID, scope: onProject(alpha.id) }));
    expect((e.details as { reason?: string }).reason).toBe('delegation');
    // Le refus nomme, en mots du catalogue, un droit que la Suppression donne et que Zoé ne tient pas.
    expect(e.message).toMatch(/vous ne détenez pas vous-même/);
    await t.app.call('access.unassign', { id: read.id });
    await t.app.call('access.unassign', { id: write.id });

    // Zoé reçoit la Suppression sur Alpha : elle la donne et la retire sur Alpha ; rien sur Bêta, rien sur l'espace.
    await t.as(t.admin.id);
    await t.app.call('access.assign', { accountId: t.zoe.id, roleId: DELETE_SHARING_ROLE_ID, scope: onProject(alpha.id) });
    await t.as(t.zoe.id);
    const del = await t.app.call('access.assign', { accountId: t.paul.id, roleId: DELETE_SHARING_ROLE_ID, scope: onProject(alpha.id) });
    await t.app.call('access.unassign', { id: del.id });
    await refused(t.app.call('access.assign', { accountId: t.paul.id, roleId: SHARING_ROLE_IDS.read, scope: onProject(beta.id) }));
    await refused(t.app.call('access.assign', { accountId: t.paul.id, roleId: SHARING_ROLE_IDS.read, scope: WS }));
    // Même avec « Attribuer un rôle » sur tout l'espace, une attribution d'espace d'un profil demande de tenir ses droits sur
    // chaque projet : Zoé ne tient rien sur Bêta.
    await t.as(t.admin.id);
    await t.app.call('access.assign', { accountId: t.zoe.id, roleId: giver.id, scope: WS });
    await t.as(t.zoe.id);
    e = await refused(t.app.call('access.assign', { accountId: t.paul.id, roleId: SHARING_ROLE_IDS.read, scope: WS }));
    expect((e.details as { reason?: string }).reason).toBe('delegation');
    await refused(t.app.call('access.assign', { accountId: t.paul.id, roleId: SHARING_ROLE_IDS.read, scope: onProject(beta.id) }));
    await t.app.call('access.assign', { accountId: t.paul.id, roleId: SHARING_ROLE_IDS.read, scope: onProject(alpha.id) });
  }, 120_000);

  it('un rôle d’avant qui lit et écrit tout le projet donne la Modification et la Suppression (elles ne donnent jamais plus que lui)', async () => {
    t = await team();
    const { alpha } = await alphaOf(t);
    await t.as(t.admin.id);
    const before = await t.app.call('access.createRole', { name: 'Responsable d’avant, qui attribue', permissions: [nature('read'), nature('write'), cap('access.assign'), cap('access.unassign')] });
    await t.app.call('access.assign', { accountId: t.zoe.id, roleId: before.id, scope: onProject(alpha.id) });
    await t.as(t.zoe.id);
    for (const roleId of [SHARING_ROLE_IDS.read, SHARING_ROLE_IDS.write, DELETE_SHARING_ROLE_ID]) {
      const given = await t.app.call('access.assign', { accountId: t.paul.id, roleId, scope: onProject(alpha.id) });
      await t.app.call('access.unassign', { id: given.id });
    }
  }, 120_000);

  it('profil illisible : l’attribuer comme le retirer demande « toutes les capacités » (relance 1, R4) ; l’administratrice le retire', async () => {
    t = await team();
    const { alpha } = await alphaOf(t);
    insertProfileRole(t, 'profil-illisible', 'Profil illisible', '{"version":99}');
    await t.reopen();
    const giver = await t.app.call('access.createRole', { name: 'Attribue partout', permissions: [nature('read'), nature('write'), cap('access.assign'), cap('access.unassign')] });
    await t.app.call('access.assign', { accountId: t.zoe.id, roleId: giver.id, scope: WS });
    const held = await t.app.call('access.assign', { accountId: t.tom.id, roleId: 'profil-illisible', scope: onProject(alpha.id) });
    await t.as(t.zoe.id);
    const e = await refused(t.app.call('access.assign', { accountId: t.paul.id, roleId: 'profil-illisible', scope: onProject(alpha.id) }));
    expect(e.message).toContain('toutes les capacités');
    // Zoé lit et écrit tout l'espace et tient « Retirer un rôle » : cela ne suffit pas pour retirer un rôle que ce poste ne comprend pas.
    const before = assignmentsOf(t);
    const out = await refused(t.app.call('access.unassign', { id: held.id }));
    expect((out.details as { reason?: string }).reason).toBe('delegation');
    expect(out.message).toContain('toutes les capacités');
    expect(assignmentsOf(t)).toBe(before);
    await t.as(t.admin.id);
    await t.app.call('access.unassign', { id: held.id });
    expect((await t.app.call('access.assignments')).some((a) => a.id === held.id)).toBe(false);
  }, 120_000);

  it('réactivation et désactivation d’un compte : jugées sur les droits calculés de ce compte, pas sur une ligne vidée', async () => {
    t = await team();
    const { alpha } = await alphaOf(t);
    await t.app.call('access.shareProject', { projectId: alpha.id, accountId: t.paul.id, level: 'write' });
    await t.as(t.admin.id);
    const clerk = await t.app.call('access.createRole', { name: 'Tient les comptes', permissions: [cap('access.updateAccount'), cap('access.accounts')] });
    await t.app.call('access.assign', { accountId: t.zoe.id, roleId: clerk.id, scope: WS });
    await t.as(t.zoe.id);
    // Tom ne tient rien : Zoé le désactive et le réactive.
    let tom = await t.app.call('access.updateAccount', { id: t.tom.id, rev: t.tom.rev, active: false });
    tom = await t.app.call('access.updateAccount', { id: tom.id, rev: tom.rev, active: true });
    expect(tom.active).toBe(true);
    // Paul tient la Modification d'Alpha (profil, ligne vide) : Zoé, qui ne la tient pas, ne le désactive pas.
    const paulNow = (await t.app.call('access.accounts')).find((a) => a.id === t!.paul.id)!;
    let e = await refused(t.app.call('access.updateAccount', { id: paulNow.id, rev: paulNow.rev, active: false }));
    expect((e.details as { reason?: string }).reason).toBe('delegation');
    // Désactivé par l'administratrice : Zoé ne le réactive pas (elle lui rendrait la Modification d'Alpha).
    await t.as(t.admin.id);
    const paul = (await t.app.call('access.accounts')).find((a) => a.id === t!.paul.id)!;
    const off = await t.app.call('access.updateAccount', { id: paul.id, rev: paul.rev, active: false });
    await t.as(t.zoe.id);
    e = await refused(t.app.call('access.updateAccount', { id: off.id, rev: off.rev, active: true }));
    expect((e.details as { reason?: string }).reason).toBe('delegation');
    expect(e.message).toContain('réactiver ce compte');
    await t.as(t.admin.id);
    expect((await t.app.call('access.updateAccount', { id: off.id, rev: off.rev, active: true })).active).toBe(true);
  }, 120_000);
});

describe('S3a-1b : verrou et niveau inconnu', () => {
  it('« Partage : Suppression » ne se change ni ne se supprime, même par l’administratrice ; les trois autres rôles système non plus', async () => {
    t = await team();
    const rows = () => JSON.stringify(t!.db().all('SELECT * FROM access_roles ORDER BY id'));
    const before = rows();
    for (const id of [DELETE_SHARING_ROLE_ID, SHARING_ROLE_IDS.read, SHARING_ROLE_IDS.write, SHARING_ROLE_IDS.owner]) {
      const role = (await t.app.call('access.roles', {})).find((r) => r.id === id)!;
      let e = await refused(t.app.call('access.updateRole', { id, rev: role.rev, name: 'Autre nom' }));
      expect(e.message).toBe('Ce rôle est un rôle système du partage de projet : il ne se modifie ni ne se supprime.');
      await refused(t.app.call('access.updateRole', { id, rev: role.rev, permissions: [{ grant: { kind: 'all' }, scope: WS }] }));
      e = await refused(t.app.call('access.deleteRole', { id, rev: role.rev }));
      expect(e.message).toBe('Ce rôle est un rôle système du partage de projet : il ne se modifie ni ne se supprime.');
    }
    expect(rows()).toBe(before);
  }, 120_000);

  it('`shareProject` : un niveau inconnu est refusé, jamais lu comme une Modification ; rien n’est écrit', async () => {
    t = await team();
    const { alpha } = await alphaOf(t);
    const before = assignmentsOf(t);
    // Par l'API : le contrat refuse un niveau hors liste, et un profil qui n'est pas nommé. (Avant S3a-2a, `level: 'profile'`
    // répondait `UNSUPPORTED` ; il est disponible depuis : `equipe-droits-s3a-profils`.)
    await refused(t.app.call('access.shareProject', { projectId: alpha.id, accountId: t.paul.id, level: 'delete' } as never), 'VALIDATION');
    await refused(t.app.call('access.shareProject', { projectId: alpha.id, accountId: t.paul.id, level: 'profile' } as never), 'VALIDATION');
    // Au service, quel que soit l'appelant : `custom`, `profile` ou tout autre mot n'est jamais converti en Modification.
    const access = accessService(t.app.requireSession());
    // S3a-2a, point 0 : `custom` et `profile` sont contrôlés par le service, après l'appelant (essais :
    // `equipe-droits-s3a-niveau-apres-appelant`, `equipe-droits-s3a-methodes`) ; ils ne passent plus par ce refus.
    for (const level of ['delete', 'owner', '', undefined]) {
      expect(() => access.shareProject({ projectId: alpha.id, accountId: t!.paul.id, level: level as never }), String(level)).toThrowError(/Niveau de partage inconnu/);
    }
    expect(assignmentsOf(t)).toBe(before);
    // Les trois niveaux connus marchent comme avant.
    expect((await t.app.call('access.shareProject', { projectId: alpha.id, accountId: t.paul.id, level: 'write' })).shares.find((s) => s.accountId === t!.paul.id)?.level).toBe('write');
    expect((await t.app.call('access.shareProject', { projectId: alpha.id, accountId: t.paul.id, level: 'read' })).shares.find((s) => s.accountId === t!.paul.id)?.level).toBe('read');
    expect((await t.app.call('access.shareProject', { projectId: alpha.id, accountId: t.paul.id, level: 'none' })).shares.some((s) => s.accountId === t!.paul.id)).toBe(false);
  }, 120_000);
});
