/**
 * EQUIPE-DROITS, S3a-1b — migration `access.0005_profiles` : installation neuve, espace existant (rôles d'avant et
 * attributions intacts, rôle libre homonyme de « Partage : Suppression »), rejeu deux fois et rejeu sur une ligne système
 * qui porte encore ses permissions d'avant (copie servie par un point d'avant, étude S0-D6) : mêmes octets.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { accessMigrations } from '../../src/backend/modules/access/migrations';
import { BASE_PROFILES, DELETE_SHARING_ROLE_ID, DELETE_SHARING_ROLE_NAME, SHARING_ROLE_IDS, SHARING_ROLE_PERMISSIONS } from '../../src/core/access';
import { MIGRATION, MODULES_BEFORE, alphaOf, team, type Team } from './equipe-droits-s3a-monde';

let t: Team | undefined;
afterEach(() => {
  t?.env.cleanup();
  t = undefined;
});

interface Row {
  id: string;
  name: string;
  description: string;
  permissions: string;
  from_preset: string | null;
  created_at: string;
  created_by: string;
  updated_at: string;
  updated_by: string;
  rev: number;
  profile: string | null;
}
const rolesOf = (team: Team): Row[] => team.db().all<Row>('SELECT * FROM access_roles ORDER BY id');
const dump = (team: Team): string => JSON.stringify(rolesOf(team));
const assignmentsOf = (team: Team): string => JSON.stringify(team.db().all('SELECT * FROM access_assignments ORDER BY id'));
const columns = (team: Team): string[] => team.db().all<{ name: string }>('PRAGMA table_info(access_roles)').map((c) => c.name);
const up = accessMigrations.find((m) => m.id === MIGRATION)!.up;

const SUPPRESSION: Row = {
  id: DELETE_SHARING_ROLE_ID,
  name: DELETE_SHARING_ROLE_NAME,
  description: 'Tout le projet, suppression comprise, sauf la gestion de la liste des accès et le changement de propriétaire. Rôle système.',
  permissions: '[]',
  from_preset: null,
  created_at: '2026-12-02T00:00:00.000Z',
  created_by: 'système',
  updated_at: '2026-12-02T00:00:00.000Z',
  updated_by: 'système',
  rev: 1,
  profile: JSON.stringify(BASE_PROFILES.delete),
};

describe('S3a-1b : migration access.0005_profiles', () => {
  it('installation neuve : colonne `profile`, profils de base et permissions vides pour Lecture et Modification, « Partage : Suppression » créée, Propriétaire intact', async () => {
    t = await team();
    expect(columns(t)).toContain('profile');
    const rows = new Map(rolesOf(t).map((r) => [r.id, r]));
    // Le texte gelé dans la migration est celui des profils de base du noyau, octet pour octet.
    expect(rows.get(SHARING_ROLE_IDS.read)).toMatchObject({ profile: JSON.stringify(BASE_PROFILES.read), permissions: '[]', rev: 1, created_at: '2026-10-25T00:00:00.000Z', updated_at: '2026-10-25T00:00:00.000Z' });
    expect(rows.get(SHARING_ROLE_IDS.write)).toMatchObject({ profile: JSON.stringify(BASE_PROFILES.write), permissions: '[]', rev: 1, created_at: '2026-10-25T00:00:00.000Z', updated_at: '2026-10-25T00:00:00.000Z' });
    expect(rows.get(DELETE_SHARING_ROLE_ID)).toEqual(SUPPRESSION);
    expect(rows.get(SHARING_ROLE_IDS.owner)).toMatchObject({ profile: null, permissions: JSON.stringify(SHARING_ROLE_PERMISSIONS[SHARING_ROLE_IDS.owner]), rev: 1 });
    // Aucun profil d'exemple (D-277) : les quatre rôles système et le rôle de l'administratrice, rien d'autre.
    expect(rolesOf(t).filter((r) => r.profile !== null).map((r) => r.id).sort()).toEqual([SHARING_ROLE_IDS.read, SHARING_ROLE_IDS.write, DELETE_SHARING_ROLE_ID].sort());
    expect(rolesOf(t).some((r) => /Contributeur|Contrôleur/.test(r.name))).toBe(false);

    // `access.roles` : trois états du contrat. Profil de base pour les trois rôles système ; absent pour le Propriétaire et un rôle d'avant.
    const roles = new Map((await t.app.call('access.roles', {})).map((r) => [r.id, r]));
    expect(roles.get(SHARING_ROLE_IDS.read)).toMatchObject({ profile: BASE_PROFILES.read, permissions: [] });
    expect(roles.get(SHARING_ROLE_IDS.write)).toMatchObject({ profile: BASE_PROFILES.write, permissions: [] });
    expect(roles.get(DELETE_SHARING_ROLE_ID)).toMatchObject({ name: 'Partage : Suppression', profile: BASE_PROFILES.delete, permissions: [], rev: 1 });
    const owner = roles.get(SHARING_ROLE_IDS.owner)!;
    expect('profile' in owner).toBe(false);
    expect(owner.permissions).toEqual(SHARING_ROLE_PERMISSIONS[SHARING_ROLE_IDS.owner]);
    const free = await t.app.call('access.createRole', { name: 'Rôle d’avant', permissions: [{ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'workspace' } }] });
    expect('profile' in free).toBe(false);
    expect(free.permissions).toHaveLength(1);
  }, 120_000);

  it('espace existant : rôles d’avant et attributions intacts ; la ligne système est créée même si un rôle libre s’appelle déjà « Partage : Suppression »', async () => {
    t = await team(MODULES_BEFORE);
    expect(columns(t)).not.toContain('profile');
    const { alpha } = await alphaOf(t);
    await t.app.call('access.shareProject', { projectId: alpha.id, accountId: t.paul.id, level: 'write' });
    await t.app.call('access.shareProject', { projectId: alpha.id, accountId: t.tom.id, level: 'read' });
    await t.as(t.admin.id);
    const homonym = await t.app.call('access.createRole', { name: 'Partage : Suppression', permissions: [{ grant: { kind: 'capability', method: 'items.delete' }, scope: { kind: 'workspace' } }] });
    const observer = await t.app.call('access.createRole', { name: 'Observateur maison', fromPreset: 'observateur' });
    await t.app.call('access.assign', { accountId: t.zoe.id, roleId: homonym.id, scope: { kind: 'project', projectId: alpha.id } });
    await t.app.call('access.assign', { accountId: t.zoe.id, roleId: observer.id, scope: { kind: 'workspace' } });
    const rolesBefore = t.db().all<Omit<Row, 'profile'>>('SELECT * FROM access_roles ORDER BY id');
    const assignmentsBefore = assignmentsOf(t);
    expect(rolesBefore.some((r) => r.id === DELETE_SHARING_ROLE_ID)).toBe(false);
    expect(rolesBefore.find((r) => r.id === SHARING_ROLE_IDS.write)!.permissions).toBe(JSON.stringify(SHARING_ROLE_PERMISSIONS[SHARING_ROLE_IDS.write]));

    await t.reopen();
    const after = new Map(rolesOf(t).map((r) => [r.id, r]));
    // Tout rôle d'avant (les deux rôles libres, celui de l'administratrice, le Propriétaire) : ligne identique, colonne nulle.
    for (const r of rolesBefore) {
      if (r.id === SHARING_ROLE_IDS.read || r.id === SHARING_ROLE_IDS.write) continue;
      expect(after.get(r.id), r.name).toEqual({ ...r, profile: null });
    }
    // Lecture et Modification : seuls `profile` et `permissions` changent (date et révision de la ligne inchangées).
    expect(after.get(SHARING_ROLE_IDS.read)).toEqual({ ...rolesBefore.find((r) => r.id === SHARING_ROLE_IDS.read)!, permissions: '[]', profile: JSON.stringify(BASE_PROFILES.read) });
    expect(after.get(SHARING_ROLE_IDS.write)).toEqual({ ...rolesBefore.find((r) => r.id === SHARING_ROLE_IDS.write)!, permissions: '[]', profile: JSON.stringify(BASE_PROFILES.write) });
    expect(after.get(DELETE_SHARING_ROLE_ID)).toEqual(SUPPRESSION);
    expect(after.size).toBe(rolesBefore.length + 1);
    // Deux rôles portent ce nom : le rôle libre garde son contenu et son attribution.
    expect([...after.values()].filter((r) => r.name === 'Partage : Suppression').map((r) => r.id).sort()).toEqual([homonym.id, DELETE_SHARING_ROLE_ID].sort());
    expect(assignmentsOf(t)).toBe(assignmentsBefore);
    // Zoé garde ce que ses rôles d'avant lui donnaient (supprimer un élément d'Alpha, lire l'espace).
    const zoe = await t.effective(t.zoe.id, alpha.id);
    expect(zoe.get('items.delete')).toBe('granted');
    expect(zoe.get('items.list')).toBe('granted');
    expect(zoe.get('items.update')).toBe('denied');
  }, 120_000);

  it('rejouée deux fois, puis sur une ligne système revenue avec ses permissions d’avant : mêmes octets', async () => {
    t = await team();
    await alphaOf(t);
    const once = dump(t);
    const assignments = assignmentsOf(t);
    up(t.db());
    expect(dump(t)).toBe(once);
    up(t.db());
    expect(dump(t)).toBe(once);
    // Copie servie par un point d'avant : lignes système avec leurs permissions d'avant, sans réglage ; « Suppression » absente.
    t.db().run('UPDATE access_roles SET permissions = ?, profile = NULL WHERE id = ?', JSON.stringify(SHARING_ROLE_PERMISSIONS[SHARING_ROLE_IDS.read]), SHARING_ROLE_IDS.read);
    t.db().run('UPDATE access_roles SET permissions = ?, profile = NULL WHERE id = ?', JSON.stringify(SHARING_ROLE_PERMISSIONS[SHARING_ROLE_IDS.write]), SHARING_ROLE_IDS.write);
    t.db().run('DELETE FROM access_roles WHERE id = ?', DELETE_SHARING_ROLE_ID);
    expect(dump(t)).not.toBe(once);
    up(t.db());
    expect(dump(t)).toBe(once);
    // « Suppression » revenue d'ailleurs avec un autre contenu (permissions larges, réglage changé) : remise au profil de base.
    t.db().run('UPDATE access_roles SET permissions = ?, profile = ? WHERE id = ?', '[{"grant":{"kind":"all"},"scope":{"kind":"workspace"}}]', '{"cells":{}}', DELETE_SHARING_ROLE_ID);
    up(t.db());
    expect(dump(t)).toBe(once);
    expect(assignmentsOf(t)).toBe(assignments);
  }, 120_000);
});
