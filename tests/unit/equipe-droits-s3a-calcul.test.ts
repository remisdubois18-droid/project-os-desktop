/**
 * EQUIPE-DROITS, S3a-1a — calcul pur des droits simples (`profileGrants`, `src/core/access/sharing.ts`) et ses lecteurs
 * (`grantsFor` par `decide`, `heldPermissions`). États en mémoire qui portent le champ `profileGrants` ; aucun service.
 */
import { describe, expect, it } from 'vitest';
import type { AccessProfile, AccessRole } from '../../src/core/contracts/api/access';
import {
  BASE_PROFILES,
  CAPABILITY_PRECISIONS,
  DELETE_SHARING_ROLE_ID,
  SHARING_ROLE_IDS,
  canDelegate,
  compileProfile,
  compileProfileWorkspace,
  heldPermissions,
  profileGrants,
  profileOfRole,
  profilePlaceOf,
  profileRightOf,
} from '../../src/core/access';
import { world as s2bWorld } from './equipe-droits-s2b-monde';
import {
  ACCOUNTS,
  ALL,
  ALPHA,
  BETA,
  CONTRIBUTEUR,
  PROJECTS,
  READS,
  ROLES,
  RULES,
  SYSTEM_ROLES,
  TACHES,
  TYPES,
  WORKSPACE,
  WRITES,
  allowed,
  asg,
  can,
  judge,
  onProject,
  prof,
  role,
  typed,
  withField,
  withoutField,
} from './equipe-droits-s3a-monde';

const SYSTEM = [
  [SHARING_ROLE_IDS.read, 'read'],
  [SHARING_ROLE_IDS.write, 'write'],
  [DELETE_SHARING_ROLE_ID, 'delete'],
] as const;

/** La même ligne système, écrite de cinq façons : ce qu'un point d'avant, une copie ou une erreur peuvent laisser en base. */
const rowVariants = (id: string): [string, AccessRole][] => [
  ['ligne vide', role(id)],
  ['colonne illisible', role(id, { profile: null })],
  ['permissions larges d’avant', role(id, { permissions: [ALL] })],
  ['illisible et permissions larges', role(id, { profile: null, permissions: [READS, WRITES] })],
  ['un autre profil dans la colonne', role(id, { profile: BASE_PROFILES.delete, permissions: [ALL] })],
];

describe('S3a-1a : rôles système lus dans le code, jamais dans leur ligne', () => {
  it('`profileOfRole` : les trois rôles système à profil rendent leur profil de base, quoi que porte la ligne ; le Propriétaire et un rôle d’avant : `undefined`', () => {
    for (const [id, key] of SYSTEM) for (const [name, row] of rowVariants(id)) expect(profileOfRole(row), `${id} ${name}`).toBe(BASE_PROFILES[key]);
    for (const [name, row] of rowVariants(SHARING_ROLE_IDS.owner)) expect(profileOfRole(row), `Propriétaire ${name}`).toBeUndefined();
    expect(profileOfRole(role('avant'))).toBeUndefined();
    expect(profileOfRole(role('illisible', { profile: null }))).toBeNull();
    expect(profileOfRole(role('contributeur', { profile: CONTRIBUTEUR }))).toBe(CONTRIBUTEUR);
  });

  it('ligne vide, illisible, ou porteuse de permissions larges : mêmes droits calculés, mêmes décisions — ceux du profil de base', () => {
    for (const [id, key] of SYSTEM) {
      const expected = s2bWorld(compileProfile(BASE_PROFILES[key], ALPHA, TYPES), { kind: 'project', projectId: ALPHA });
      const reference = allowed({ ...expected, accounts: ACCOUNTS, assignments: [{ ...expected.assignments[0]!, accountId: 'paul' }] }, 'paul');
      expect(reference.length, id).toBeGreaterThan(100);
      for (const [name, row] of rowVariants(id)) {
        const roles = [...ROLES.filter((r) => r.id !== id), row];
        const s = withField([asg('1', 'paul', id, ALPHA)], { roles });
        expect(s.profileGrants, `${id} ${name}`).toEqual([{ accountId: 'paul', assignmentId: '1', roleId: id, roleName: id, projectId: ALPHA, permissions: compileProfile(BASE_PROFILES[key], ALPHA, TYPES) }]);
        expect(allowed(s, 'paul'), `${id} ${name}`).toEqual(reference);
      }
    }
  });

  it('Lecture lit et ne change rien ; Modification change et ne supprime rien ; Suppression supprime', () => {
    const tom = withField([asg('1', 'tom', SHARING_ROLE_IDS.read, ALPHA)]);
    expect(can(tom, 'tom', 'projects.get', onProject(ALPHA))).toBe(true);
    expect(can(tom, 'tom', 'items.update', typed(ALPHA, 'action'))).toBe(false);
    expect(can(tom, 'tom', 'people.list', WORKSPACE)).toBe(false);
    const paul = withField([asg('1', 'paul', SHARING_ROLE_IDS.write, ALPHA)]);
    expect(can(paul, 'paul', 'items.update', typed(ALPHA, 'action'))).toBe(true);
    expect(can(paul, 'paul', 'people.list', WORKSPACE)).toBe(true);
    for (const m of ['items.delete', 'board.archiveCards']) expect(can(paul, 'paul', m, typed(ALPHA, 'action')), m).toBe(false);
    expect(can(paul, 'paul', 'items.update', typed(BETA, 'action'))).toBe(false);
    const del = withField([asg('1', 'paul', DELETE_SHARING_ROLE_ID, ALPHA)]);
    expect(can(del, 'paul', 'items.delete', typed(ALPHA, 'action'))).toBe(true);
    expect(can(del, 'paul', 'board.archiveCards', onProject(ALPHA))).toBe(true);
    expect(can(del, 'paul', 'projects.delete', onProject(ALPHA))).toBe(false);
  });

  it('« Partage : Propriétaire » ne change pas : lu dans sa ligne, avec ou sans le champ, même si la ligne porte un profil', () => {
    const a = [asg('1', 'marc', SHARING_ROLE_IDS.owner, ALPHA)];
    const reference = allowed(withoutField(a), 'marc');
    expect(reference).toContain('access.shareProject @ Alpha');
    expect(reference).toContain('items.delete @ Alpha/action');
    expect(allowed(withField(a), 'marc')).toEqual(reference);
    expect(withField(a).profileGrants).toEqual([]);
    const odd = ROLES.map((r) => (r.id === SHARING_ROLE_IDS.owner ? { ...r, profile: BASE_PROFILES.read } : r));
    expect(allowed(withField(a, { roles: odd }), 'marc')).toEqual(reference);
  });

  it('rôle d’avant : lu dans sa ligne, avec ou sans le champ ; ses droits s’ajoutent à ceux d’un profil sur le même projet', () => {
    const a = [asg('1', 'tom', 'avant-lecture', ALPHA)];
    expect(allowed(withField(a), 'tom')).toEqual(allowed(withoutField(a), 'tom'));
    const both = withField([...a, asg('2', 'tom', 'taches', ALPHA)]);
    expect(can(both, 'tom', 'providers.runs', onProject(ALPHA))).toBe(true); // lecture du rôle d'avant, qu'aucun profil ne donne
    expect(can(both, 'tom', 'items.update', typed(ALPHA, 'action'))).toBe(true); // Modification du profil
    expect(can(both, 'tom', 'items.update', typed(ALPHA, 'risque'))).toBe(false);
  });
});

describe('S3a-1a : profil illisible, profil et permissions sur la même ligne', () => {
  it('profil illisible (`null`) : rien, pas même la Lecture, même si la ligne porte « toutes les capacités »', () => {
    const s = withField([asg('1', 'paul', 'illisible', ALPHA), asg('2', 'paul', 'illisible', null)]);
    expect(s.profileGrants).toEqual([]);
    expect(allowed(s, 'paul')).toEqual(allowed(withField([]), 'paul'));
    expect(can(s, 'paul', 'projects.get', onProject(ALPHA))).toBe(false);
    expect(heldPermissions(s, 'paul')).toEqual([]);
  });

  it('profil refusé par le schéma (autre version, rubrique inconnue, droit inconnu) : rien', () => {
    for (const bad of [
      { ...CONTRIBUTEUR, version: 2 },
      { ...CONTRIBUTEUR, cells: { taches: 'edit', inconnue: 'edit' } },
      { ...CONTRIBUTEUR, cells: { taches: 'admin' } },
      { ...CONTRIBUTEUR, extra: true },
    ]) {
      const roles = [...SYSTEM_ROLES, role('futur', { profile: bad as unknown as AccessProfile, permissions: [READS] })];
      const s = withField([asg('1', 'paul', 'futur', ALPHA)], { roles });
      expect(s.profileGrants, JSON.stringify(bad)).toEqual([]);
      expect(can(s, 'paul', 'projects.get', onProject(ALPHA)), JSON.stringify(bad)).toBe(false);
    }
  });

  it('une ligne qui porte à la fois un profil et des permissions : le profil fait foi, les permissions sont ignorées', () => {
    const roles = [...SYSTEM_ROLES, role('taches', { profile: TACHES, permissions: [ALL] })];
    const s = withField([asg('1', 'paul', 'taches', ALPHA)], { roles });
    expect(allowed(s, 'paul')).toEqual(allowed(withField([asg('1', 'paul', 'taches', ALPHA)]), 'paul'));
    expect(can(s, 'paul', 'items.update', typed(ALPHA, 'action'))).toBe(true);
    expect(can(s, 'paul', 'items.update', typed(ALPHA, 'risque'))).toBe(false);
    expect(can(s, 'paul', 'access.shareProject', onProject(ALPHA))).toBe(false);
  });

  it('rôle introuvable, compte inconnu : aucune entrée', () => {
    expect(profileGrants(ACCOUNTS, ROLES, [asg('1', 'paul', 'role-supprime', ALPHA), asg('2', 'fantome', 'contributeur', ALPHA)], PROJECTS)).toEqual([]);
  });
});

describe('S3a-1a : attribution d’espace, plusieurs profils, types de la méthode du projet', () => {
  it('attribution d’espace : hors des projets, et le profil sur chaque projet — un projet créé après y entre au calcul suivant', () => {
    const a = [asg('1', 'paul', 'contributeur', null)];
    const before = withField(a, { projects: [{ id: ALPHA, types: TYPES }] });
    expect(before.profileGrants!.map((g) => g.projectId)).toEqual([null, ALPHA]);
    expect(before.profileGrants![0]!.permissions).toEqual(compileProfileWorkspace(CONTRIBUTEUR));
    expect(before.profileGrants![1]!.permissions).toEqual(compileProfile(CONTRIBUTEUR, ALPHA, TYPES));
    expect(can(before, 'paul', 'items.update', typed(ALPHA, 'action'))).toBe(true);
    expect(can(before, 'paul', 'projects.get', onProject(BETA))).toBe(true); // la Lecture d'espace lit déjà tout projet
    expect(can(before, 'paul', 'items.update', typed(BETA, 'action'))).toBe(false);
    const after = withField(a, { projects: PROJECTS });
    expect(after.profileGrants!.map((g) => g.projectId)).toEqual([null, ALPHA, BETA]);
    expect(can(after, 'paul', 'items.update', typed(BETA, 'action'))).toBe(true);
    expect(can(after, 'paul', 'items.update', typed(BETA, 'cout'))).toBe(false);
    expect(can(after, 'paul', 'items.delete', typed(BETA, 'action'))).toBe(false);
  });

  it('profil d’espace et profil sur le projet : le plus large par rubrique, sur ce projet seulement ; chaque droit dit d’où il vient', () => {
    const s = withField([asg('espace', 'paul', SHARING_ROLE_IDS.read, null), asg('alpha', 'paul', 'contributeur', ALPHA)]);
    expect(can(s, 'paul', 'items.update', typed(ALPHA, 'action'))).toBe(true);
    expect(can(s, 'paul', 'items.update', typed(BETA, 'action'))).toBe(false);
    expect(judge(s, 'paul', 'items.update', typed(ALPHA, 'action')).reasons.map((r) => r.roleId)).toEqual(['contributeur']);
    expect(judge(s, 'paul', 'projects.get', onProject(ALPHA)).reasons.map((r) => r.assignmentId).sort()).toEqual(['alpha', 'espace', 'espace']);
    expect(judge(s, 'paul', 'projects.get', onProject(BETA)).reasons.map((r) => r.assignmentId)).toEqual(['espace', 'espace']);
  });

  it('deux profils dont aucun n’ouvre seul un geste « toutes les rubriques » : la fusion l’ouvre, et les deux attributions l’expliquent', () => {
    const everyElementEdit = Object.entries(CAPABILITY_PRECISIONS).find(([m, p]) => profilePlaceOf(m, p).kind === 'all-elements' && profileRightOf(m) === 'edit' && p.nature === 'write')![0];
    const half1 = prof({ pilotage: 'edit', taches: 'edit', risques: 'edit', decisions: 'edit' });
    const half2 = prof({ budget: 'edit', reunions: 'edit', documents: 'edit', autres: 'edit' });
    const roles = [...SYSTEM_ROLES, role('moitie-1', { profile: half1 }), role('moitie-2', { profile: half2 })];
    for (const only of ['moitie-1', 'moitie-2']) expect(can(withField([asg('1', 'paul', only, ALPHA)], { roles }), 'paul', everyElementEdit, onProject(ALPHA)), only).toBe(false);
    for (const order of [['moitie-1', 'moitie-2'], ['moitie-2', 'moitie-1']]) {
      const s = withField(order.map((r, i) => asg(`a${i}`, 'paul', r, ALPHA)), { roles });
      const decision = judge(s, 'paul', everyElementEdit, onProject(ALPHA));
      expect(decision.allowed, everyElementEdit).toBe(true);
      expect(decision.reasons.map((r) => r.roleId).sort()).toEqual(['moitie-1', 'moitie-2']);
      expect(allowed(s, 'paul')).toEqual(allowed(withField([asg('1', 'paul', 'moitie-1', ALPHA), asg('2', 'paul', 'moitie-2', ALPHA)], { roles }), 'paul'));
    }
  });

  it('types qui changent : le calcul suivant suit la méthode du moment, sans aucune écriture d’accès', () => {
    const a = [asg('1', 'paul', 'taches', ALPHA)];
    const before = withField(a, { projects: [{ id: ALPHA, types: [{ key: 'fiche', traits: ['action'] }] as never }] });
    expect(can(before, 'paul', 'items.update', typed(ALPHA, 'fiche'))).toBe(true);
    const after = withField(a, { projects: [{ id: ALPHA, types: [{ key: 'fiche', traits: ['cost'] }] as never }] });
    expect(can(after, 'paul', 'items.update', typed(ALPHA, 'fiche'))).toBe(false);
  });

  it('chaque projet est calculé avec les types de sa propre méthode, jamais avec ceux d’un autre', () => {
    const projects = [
      { id: ALPHA, types: [{ key: 'fiche', traits: ['action'] }] as never },
      { id: BETA, types: [{ key: 'fiche', traits: ['cost'] }] as never },
    ];
    for (const a of [[asg('1', 'paul', 'taches', ALPHA), asg('2', 'paul', 'taches', BETA)], [asg('2', 'paul', 'taches', BETA), asg('1', 'paul', 'taches', ALPHA)], [asg('1', 'paul', 'taches', null)]]) {
      for (const list of [projects, [...projects].reverse()]) {
        const s = withField(a, { projects: list });
        expect(can(s, 'paul', 'items.update', typed(ALPHA, 'fiche'))).toBe(true);
        expect(can(s, 'paul', 'items.update', typed(BETA, 'fiche'))).toBe(false);
      }
    }
  });

  it('projet absent de la liste (types inconnus) : la Lecture, aucun geste sur un type', () => {
    const s = withField([asg('1', 'paul', 'taches', ALPHA)], { projects: [] });
    expect(can(s, 'paul', 'projects.get', onProject(ALPHA))).toBe(true);
    expect(can(s, 'paul', 'items.update', typed(ALPHA, 'action'))).toBe(false);
  });
});

describe('S3a-1a : jamais plus qu’aujourd’hui, état sans le champ, détention', () => {
  it('ce que le champ accorde ⊆ ce qu’accorde « Partage : Modification » d’aujourd’hui, capacité par capacité (projet, puis espace)', () => {
    for (const projectId of [ALPHA, null]) {
      const today = new Set(allowed(withoutField([asg('1', 'paul', SHARING_ROLE_IDS.write, projectId)]), 'paul'));
      for (const roleId of [SHARING_ROLE_IDS.read, SHARING_ROLE_IDS.write, DELETE_SHARING_ROLE_ID, 'contributeur', 'taches']) {
        const now = allowed(withField([asg('1', 'paul', roleId, projectId)]), 'paul');
        expect(now.filter((x) => !today.has(x)), `${roleId} ${projectId ?? 'espace'}`).toEqual([]);
        expect(now.length, roleId).toBeGreaterThan(100);
      }
    }
  });

  it('état sans le champ : comportement d’aujourd’hui — les rôles système sont lus dans leur ligne, un profil n’est pas calculé', () => {
    const paul = withoutField([asg('1', 'paul', SHARING_ROLE_IDS.write, ALPHA)]);
    expect(can(paul, 'paul', 'items.delete', typed(ALPHA, 'action'))).toBe(true);
    expect(can(paul, 'paul', 'providers.runs', onProject(ALPHA))).toBe(true);
    const tom = withoutField([asg('1', 'tom', SHARING_ROLE_IDS.read, ALPHA)]);
    expect(can(tom, 'tom', 'people.list', WORKSPACE)).toBe(true);
    expect(judge(tom, 'tom', 'projects.get', onProject(ALPHA)).reasons).toEqual([
      { assignmentId: '1', roleId: SHARING_ROLE_IDS.read, roleName: 'Partage : Lecture', permissionIndex: 0, scopeText: 'le projet « Alpha »', ruleText: null },
    ]);
    // Un rôle à profil, sans le champ : ses permissions enregistrées (vides par contrat), rien d'autre.
    expect(allowed(withoutField([asg('1', 'paul', 'contributeur', ALPHA)]), 'paul')).toEqual(allowed(withoutField([]), 'paul'));
    expect(can(withoutField([asg('1', 'paul', 'illisible', ALPHA)]), 'paul', 'projects.delete', onProject(ALPHA))).toBe(true);
    expect(heldPermissions(paul, 'paul')).toEqual([
      { grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'project', projectId: ALPHA }, rule: null },
      { grant: { kind: 'nature', nature: 'write' }, scope: { kind: 'project', projectId: ALPHA }, rule: null },
    ]);
  });

  it('`heldPermissions` avec le champ : les droits calculés, jamais la ligne — Paul en Modification ne détient plus « toutes les écritures »', () => {
    const s = withField([asg('1', 'paul', SHARING_ROLE_IDS.write, ALPHA)]);
    const held = heldPermissions(s, 'paul');
    expect(held).toEqual(compileProfile(BASE_PROFILES.write, ALPHA, TYPES).map((p) => ({ grant: p.grant, scope: p.scope, rule: null })));
    const lookup = { item: () => null };
    const onAlpha = { kind: 'project', projectId: ALPHA } as const;
    expect(canDelegate(held, { grant: { kind: 'nature', nature: 'write' }, scope: onAlpha, rule: null }, RULES, lookup, (id) => id).ok).toBe(false);
    expect(canDelegate(held, { grant: { kind: 'capability', method: 'items.delete' }, scope: onAlpha, rule: null }, RULES, lookup, (id) => id).ok).toBe(false);
    expect(canDelegate(held, { grant: { kind: 'capability', method: 'projects.get' }, scope: onAlpha, rule: null }, RULES, lookup, (id) => id).ok).toBe(true);
    // Attribution d'espace : hors des projets et sur chaque projet.
    const wide = heldPermissions(withField([asg('1', 'paul', SHARING_ROLE_IDS.read, null)]), 'paul');
    expect(wide.filter((h) => h.scope.kind === 'workspace').length).toBe(compileProfileWorkspace(BASE_PROFILES.read).length);
    expect(canDelegate(wide, { grant: { kind: 'capability', method: 'projects.get' }, scope: { kind: 'workspace' }, rule: null }, RULES, lookup, (id) => id).ok).toBe(true);
  });

  it('le calcul ne dépend ni de l’ordre des attributions ni de celui des rôles', () => {
    const a = [asg('1', 'paul', 'taches', ALPHA), asg('2', 'paul', SHARING_ROLE_IDS.read, null), asg('3', 'tom', DELETE_SHARING_ROLE_ID, BETA)];
    const one = withField(a);
    const two = withField([...a].reverse(), { roles: [...ROLES].reverse() });
    for (const who of ['paul', 'tom']) expect(allowed(two, who), who).toEqual(allowed(one, who));
  });
});
