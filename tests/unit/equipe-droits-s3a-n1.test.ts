/**
 * EQUIPE-DROITS, S3a-1a — le responsable (N+1) et les profils (décision de la coordination pour S3a) : la lecture naît d'un
 * profil **lisible** donné sur un projet ; le N+1 lit `MANAGER_READ_PERMISSIONS` ∩ les lectures calculées de son subordonné,
 * jamais plus ; plusieurs subordonnés : l'union ; un rôle d'avant couvrant ou le Propriétaire : tout, comme aujourd'hui.
 */
import { describe, expect, it } from 'vitest';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import { ACCESS_PRESETS, DELETE_SHARING_ROLE_ID, MANAGER_READ_PERMISSIONS, SHARING_ROLE_IDS, heldPermissions, selectorCovers, type AccessState } from '../../src/core/access';
import { ACCOUNTS, ALPHA, BETA, READS, ROLES, RULES, WORKSPACE, acc, allowed, asg, can, onProject, role, typed, withField, withoutField } from './equipe-droits-s3a-monde';

/** Les lectures du N+1 d'aujourd'hui, méthode par méthode (capacités jamais « toujours permises »). */
const MANAGER_METHODS = [...RULES.values()].filter((r) => r.status !== 'always' && MANAGER_READ_PERMISSIONS.some((m) => selectorCovers(m.grant, r))).map((r) => r.method).sort();
const derived = (s: AccessState, id: string, projectId = ALPHA) => (s.derivedReads ?? []).filter((d) => d.accountId === id && d.projectId === projectId);
const methodsOf = (permissions: readonly AccessPermission[] | undefined) => (permissions ?? []).map((p) => (p.grant as { method: string }).method).sort();

describe('S3a-1a : N+1 né d’un profil — jamais plus que son subordonné', () => {
  it('Carla en Lecture sur Alpha : Sophie lit Alpha, mais pas la liste des personnes — écart exact : `people.list`, rien d’autre', () => {
    const s = withField([asg('1', 'carla', SHARING_ROLE_IDS.read, ALPHA)]);
    const [d] = derived(s, 'sophie');
    expect(d?.viaAccountId).toBe('carla');
    expect(MANAGER_METHODS.filter((m) => !methodsOf(d?.permissions).includes(m))).toEqual(['people.list']);
    expect(methodsOf(d?.permissions).filter((m) => !MANAGER_METHODS.includes(m))).toEqual([]);
    for (const p of d!.permissions!) expect(p.scope).toEqual({ kind: 'project', projectId: ALPHA });
    for (const m of ['projects.get', 'items.list', 'items.get', 'history.list']) expect(can(s, 'sophie', m, onProject(ALPHA)), m).toBe(true);
    expect(can(s, 'carla', 'people.list', WORKSPACE)).toBe(false);
    expect(can(s, 'sophie', 'people.list', WORKSPACE)).toBe(false);
    for (const m of ['providers.runs', 'providers.list', 'assistantFill.marks']) expect(can(s, 'sophie', m, onProject(ALPHA)), m).toBe(false);
    expect(can(s, 'sophie', 'items.update', typed(ALPHA, 'action'))).toBe(false);
    expect(can(s, 'sophie', 'projects.get', onProject(BETA))).toBe(false);
    // N+2 : même lecture, même témoin.
    expect(derived(s, 'dir')).toEqual([{ ...d, accountId: 'dir' }]);
    // Aujourd'hui (état sans le champ), Sophie lit la liste des personnes : c'est la perte dite au propriétaire.
    expect(can(withoutField([asg('1', 'carla', SHARING_ROLE_IDS.read, ALPHA)]), 'sophie', 'people.list', WORKSPACE)).toBe(true);
  });

  it('Carla en Modification, en Suppression, ou « Contributeur » : Sophie lit tout ce que lit le N+1 d’aujourd’hui (écart : rien), et n’écrit jamais', () => {
    for (const roleId of [SHARING_ROLE_IDS.write, DELETE_SHARING_ROLE_ID, 'contributeur']) {
      const s = withField([asg('1', 'carla', roleId, ALPHA)]);
      expect(methodsOf(derived(s, 'sophie')[0]?.permissions), roleId).toEqual(MANAGER_METHODS);
      expect(can(s, 'sophie', 'people.list', WORKSPACE), roleId).toBe(true);
      expect(allowed(s, 'sophie').filter((x) => RULES.get(x.split(' @ ')[0]!)!.nature !== 'read'), roleId).toEqual(allowed(withField([]), 'sophie').filter((x) => RULES.get(x.split(' @ ')[0]!)!.nature !== 'read'));
      expect(can(s, 'sophie', 'providers.runs', onProject(ALPHA)), roleId).toBe(false);
      // Jamais plus que le N+1 d'aujourd'hui.
      const today = new Set(allowed(withoutField([asg('1', 'carla', SHARING_ROLE_IDS.write, ALPHA)]), 'sophie'));
      expect(allowed(s, 'sophie').filter((x) => !today.has(x)), roleId).toEqual([]);
    }
  });

  it('profil illisible : aucune lecture dérivée, même si la ligne porte des permissions qui couvriraient', () => {
    const roles = [...ROLES.filter((r) => r.id !== 'illisible'), role('illisible', { profile: null, permissions: [READS] })];
    const s = withField([asg('1', 'carla', 'illisible', ALPHA)], { roles });
    expect(s.derivedReads).toEqual([]);
    expect(can(s, 'sophie', 'projects.get', onProject(ALPHA))).toBe(false);
    // Sans le champ, la même ligne est un rôle d'avant qui couvre : c'est le comportement d'aujourd'hui.
    expect(derived(withoutField([asg('1', 'carla', 'illisible', ALPHA)], { roles }), 'sophie')).toEqual([{ accountId: 'sophie', projectId: ALPHA, viaAccountId: 'carla' }]);
  });

  it('un profil est jugé sur son réglage, jamais sur ses permissions enregistrées (vides) ; une attribution d’espace ne fait naître aucune lecture', () => {
    const s = withField([asg('1', 'carla', 'contributeur', ALPHA)]);
    expect(ROLES.find((r) => r.id === 'contributeur')!.permissions).toEqual([]);
    expect(derived(s, 'sophie')).toHaveLength(1);
    const wide = withField([asg('1', 'carla', 'contributeur', null)]);
    expect(wide.derivedReads).toEqual([]);
    expect(can(wide, 'sophie', 'projects.get', onProject(ALPHA))).toBe(false);
  });

  it('deux subordonnés (Lecture et Modification) : l’union, dans les deux ordres des attributions et des comptes — même résultat', () => {
    const a = [asg('1', 'carla', SHARING_ROLE_IDS.read, ALPHA), asg('2', 'paul', SHARING_ROLE_IDS.write, ALPHA)];
    const flipped = [acc('marc'), acc('dir'), acc('sophie', 'dir'), acc('paul', 'sophie'), acc('carla', 'sophie'), acc('tom')];
    const reference = allowed(withField(a), 'sophie');
    for (const s of [withField(a), withField([...a].reverse()), withField(a, { accounts: flipped }), withField([...a].reverse(), { accounts: flipped })]) {
      const [d, ...rest] = derived(s, 'sophie');
      expect(rest).toEqual([]);
      expect(methodsOf(d?.permissions)).toEqual(MANAGER_METHODS);
      expect(d?.permissions).toEqual(derived(withField(a), 'sophie')[0]!.permissions);
      expect(can(s, 'sophie', 'people.list', WORKSPACE)).toBe(true);
      expect(allowed(s, 'sophie')).toEqual(reference);
    }
    // Deux subordonnés en Lecture : l'union ne lit toujours pas la liste des personnes.
    const reads = withField([asg('1', 'carla', SHARING_ROLE_IDS.read, ALPHA), asg('2', 'paul', SHARING_ROLE_IDS.read, ALPHA)]);
    expect(can(reads, 'sophie', 'people.list', WORKSPACE)).toBe(false);
  });

  it('un subordonné à rôle d’avant couvrant, ou propriétaire, donne tout `MANAGER_READ_PERMISSIONS` — la lecture dérivée d’aujourd’hui, octet pour octet', () => {
    const observateur = role('observateur', { permissions: ACCESS_PRESETS.find((p) => p.key === 'observateur')!.permissions.map((p) => structuredClone(p)) });
    const roles = [...ROLES, observateur];
    for (const whole of ['observateur', 'avant-lecture', SHARING_ROLE_IDS.owner]) {
      for (const a of [
        [asg('1', 'carla', SHARING_ROLE_IDS.read, ALPHA), asg('2', 'paul', whole, ALPHA)],
        [asg('2', 'paul', whole, ALPHA), asg('1', 'carla', SHARING_ROLE_IDS.read, ALPHA)],
        [asg('1', 'carla', SHARING_ROLE_IDS.read, ALPHA), asg('2', 'carla', whole, ALPHA)],
      ]) {
        const s = withField(a, { roles });
        expect(derived(s, 'sophie'), whole).toEqual([{ accountId: 'sophie', projectId: ALPHA, viaAccountId: 'carla' }]);
        expect(Object.keys(derived(s, 'sophie')[0]!), whole).toEqual(['accountId', 'projectId', 'viaAccountId']);
        expect(can(s, 'sophie', 'people.list', WORKSPACE), whole).toBe(true);
        expect(allowed(s, 'sophie'), whole).toEqual(allowed(withoutField([asg('2', 'paul', whole, ALPHA)], { roles }), 'sophie'));
      }
    }
  });

  it('les lectures sont celles du subordonné sur ce projet, tous ses profils fusionnés ; chaque projet a les siennes', () => {
    // Carla : Lecture sur Alpha, « Contributeur » sur tout l'espace → sur Alpha, elle lit la liste des personnes ; Sophie aussi.
    const s = withField([asg('1', 'carla', SHARING_ROLE_IDS.read, ALPHA), asg('2', 'carla', 'contributeur', null)]);
    expect(methodsOf(derived(s, 'sophie')[0]?.permissions)).toEqual(MANAGER_METHODS);
    expect(derived(s, 'sophie', BETA)).toEqual([]);
    // Carla : Lecture sur Alpha, Modification sur Bêta → la liste des personnes vient de Bêta seulement.
    const two = withField([asg('1', 'carla', SHARING_ROLE_IDS.read, ALPHA), asg('2', 'carla', SHARING_ROLE_IDS.write, BETA)]);
    expect(methodsOf(derived(two, 'sophie', ALPHA)[0]?.permissions)).not.toContain('people.list');
    expect(methodsOf(derived(two, 'sophie', BETA)[0]?.permissions)).toContain('people.list');
  });

  it('`heldPermissions` du N+1 : exactement les lectures portées, rien de la ligne du rôle du subordonné', () => {
    const s = withField([asg('1', 'carla', SHARING_ROLE_IDS.read, ALPHA)]);
    expect(heldPermissions(s, 'sophie')).toEqual(derived(s, 'sophie')[0]!.permissions!.map((p) => ({ grant: p.grant, scope: p.scope, rule: null })));
    expect(heldPermissions(s, 'sophie').some((h) => h.grant.kind !== 'capability')).toBe(false);
    expect(ACCOUNTS.find((a) => a.id === 'carla')?.managerId).toBe('sophie');
  });
});
