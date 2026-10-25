/**
 * Partage simple d'un projet, logique pure (fiche P1a ; RC-4, RC-16, RC-17) : rôles système, permissions, indicateur
 * `anyAccount`, lectures de l'état d'accès (propriétaire, niveau, comptes à inviter).
 */
import { describe, expect, it } from 'vitest';
import type { AccessAccount, AccessAssignment, AccessRole } from '../../src/core/contracts/api/access';
import { API_MODULE_PARAMS } from '../../src/core/contracts/api';
import {
  SHARING_METHODS,
  SHARING_ROLE_IDS,
  SHARING_ROLE_NAMES,
  SHARING_ROLE_PERMISSIONS,
  WORKSPACE_TARGET,
  buildRules,
  decide,
  levelOfRole,
  type AccessState,
  type SharingRoleId,
} from '../../src/core/access';
import { accessMigrations } from '../../src/backend/modules/access/migrations';
import { levelOf, ownerAssignments, sharesView } from '../../src/backend/modules/access/sharing';

const RULES = buildRules(API_MODULE_PARAMS);
const P1 = 'p1';
const P2 = 'p2';
const acc = (id: string, name: string, active = true): AccessAccount => ({ id, name, active, note: '', createdAt: '', createdBy: '', rev: 1 });
const roles: AccessRole[] = (Object.values(SHARING_ROLE_IDS) as SharingRoleId[]).map((id) => ({
  id,
  name: SHARING_ROLE_NAMES[id],
  description: '',
  permissions: SHARING_ROLE_PERMISSIONS[id].map((p) => structuredClone(p)),
  fromPreset: null,
  createdAt: '',
  rev: 1,
}));
const asg = (id: string, accountId: string, roleId: string, projectId: string): AccessAssignment => ({ id, accountId, roleId, scope: { kind: 'project', projectId }, createdAt: '', createdBy: '' });
const state = (accounts: AccessAccount[], assignments: AccessAssignment[]): AccessState => ({ accounts, roles, assignments });
const can = (method: string, s: AccessState, accountId: string, projectId: string | null) => {
  const account = s.accounts.find((a) => a.id === accountId) ?? null;
  return decide({ rule: RULES.get(method)!, target: projectId ? { projectId } : WORKSPACE_TARGET, account, state: s, projectName: (id) => id }).allowed;
};

describe('rôles système du partage', () => {
  it('trois rôles à identifiants fixes ; les méthodes de partage sont de nature administration, cible = le projet', () => {
    expect(Object.values(SHARING_ROLE_IDS)).toEqual(['systeme-lecture', 'systeme-modification', 'systeme-proprietaire']);
    for (const m of SHARING_METHODS) expect(RULES.get(m), m).toMatchObject({ nature: 'admin', status: 'precise', target: { kind: 'project', param: 'projectId' } });
    expect(levelOfRole(SHARING_ROLE_IDS.owner)).toBe('owner');
    expect(levelOfRole('autre')).toBeNull();
  });

  it('Propriétaire = Modification + les trois méthodes de partage, sans access.assign ni access.unassign génériques', () => {
    const s = state([acc('o', 'Olga'), acc('m', 'Max'), acc('l', 'Lou')], [asg('1', 'o', SHARING_ROLE_IDS.owner, P1), asg('2', 'm', SHARING_ROLE_IDS.write, P1), asg('3', 'l', SHARING_ROLE_IDS.read, P1)]);
    for (const m of SHARING_METHODS) {
      expect(can(m, s, 'o', P1), `propriétaire ${m}`).toBe(true);
      expect(can(m, s, 'm', P1), `modification ${m}`).toBe(false);
      expect(can(m, s, 'l', P1), `lecture ${m}`).toBe(false);
      expect(can(m, s, 'o', P2), `propriétaire d'un autre projet ${m}`).toBe(false);
    }
    for (const generic of ['access.assign', 'access.unassign', 'access.accounts', 'access.roles', 'access.createRole']) {
      expect(can(generic, s, 'o', generic === 'access.assign' ? P1 : null), generic).toBe(false);
    }
    // Modification : tout le projet (lire, écrire), pas hors du projet ; Lecture : lire seulement.
    expect(can('items.create', s, 'o', P1)).toBe(true);
    expect(can('items.create', s, 'm', P1)).toBe(true);
    expect(can('items.create', s, 'm', P2)).toBe(false);
    expect(can('projects.get', s, 'l', P1)).toBe(true);
    expect(can('items.create', s, 'l', P1)).toBe(false);
  });

  it('la migration access.0003 insère exactement ces trois rôles (idempotente, identifiants et dates fixes)', () => {
    const migration = accessMigrations.find((m) => m.id === 'access.0003_sharing_roles')!;
    const rows: Record<string, unknown[]> = {};
    const db = {
      run: (sql: string, ...p: unknown[]) => {
        expect(sql).toMatch(/INSERT OR IGNORE INTO access_roles/);
        rows[p[0] as string] = p;
        return { changes: 1, lastInsertRowid: 0 };
      },
    };
    migration.up(db as never);
    expect(Object.keys(rows).sort()).toEqual(Object.values(SHARING_ROLE_IDS).sort());
    for (const r of roles) {
      const [, name, , permissions] = rows[r.id]!;
      expect(name).toBe(r.name);
      expect(JSON.parse(permissions as string)).toEqual(r.permissions);
    }
  });
});

describe('anyAccount : tout compte actif crée ses projets (RC-16)', () => {
  it('seulement projects.create, projects.list, methods.list, methods.get', () => {
    const flagged = [...RULES.values()].filter((r) => r.anyAccount).map((r) => r.method).sort();
    expect(flagged).toEqual(['methods.get', 'methods.list', 'projects.create', 'projects.list']);
    // Aucune méthode « toujours permise » ajoutée par ce chantier : les quatre sont précisées, pas « always ».
    for (const m of flagged) expect(RULES.get(m)!.status).toBe('precise');
  });

  it('un compte sans aucun rôle crée un projet et lit les listes, mais rien d’autre ; un compte désactivé, rien', () => {
    const s = state([acc('n', 'Nina'), acc('x', 'Xavier', false)], []);
    for (const m of ['projects.create', 'projects.list', 'methods.list', 'methods.get']) {
      expect(can(m, s, 'n', null), m).toBe(true);
      expect(can(m, s, 'x', null), `désactivé ${m}`).toBe(false);
    }
    expect(can('projects.get', s, 'n', P1)).toBe(false);
    expect(can('items.create', s, 'n', P1)).toBe(false);
    expect(can('projects.update', s, 'n', P1)).toBe(false);
    expect(can('access.shareProject', s, 'n', P1)).toBe(false);
    expect(can('portfolio.overview', s, 'n', null)).toBe(false);
  });
});

describe('lectures de l’état d’accès', () => {
  const s = state(
    [acc('o', 'Olga'), acc('m', 'Max'), acc('l', 'Lou'), acc('z', 'Zoé'), acc('d', 'Dan', false)],
    [asg('1', 'o', SHARING_ROLE_IDS.owner, P1), asg('2', 'm', SHARING_ROLE_IDS.write, P1), asg('3', 'l', SHARING_ROLE_IDS.read, P1), asg('4', 'l', SHARING_ROLE_IDS.write, P2)],
  );
  it('propriétaire, niveau le plus haut, comptes à inviter (actifs sans accès)', () => {
    expect(ownerAssignments(s, P1).map((a) => a.accountId)).toEqual(['o']);
    expect(ownerAssignments(s, P2)).toEqual([]);
    expect(levelOf(s, P1, 'l')).toBe('read');
    expect(levelOf(s, P2, 'l')).toBe('write');
    expect(levelOf(s, P1, 'z')).toBeNull();
    const view = sharesView(s, P1);
    expect(view).toMatchObject({ projectId: P1, ownerId: 'o' });
    expect(view.shares.map((x) => [x.name, x.level])).toEqual([['Olga', 'owner'], ['Max', 'write'], ['Lou', 'read']]);
    expect(view.candidates).toEqual([{ accountId: 'z', name: 'Zoé' }]);
    expect(sharesView(s, P2)).toMatchObject({ ownerId: null });
  });
});
