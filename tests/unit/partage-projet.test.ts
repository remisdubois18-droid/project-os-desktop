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
  derivedReads,
  effectiveCapability,
  heldPermissions,
  levelOfRole,
  subordinatesOf,
  wouldCreateCycle,
  type AccessState,
  type SharingRoleId,
  profileGrants,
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
/** S3a-1b : champ obligatoire, toujours calculé ; les deux projets sont sans type (aucun geste sur un type n'est jugé ici). */
const state = (accounts: AccessAccount[], assignments: AccessAssignment[]): AccessState => ({
  accounts,
  roles,
  assignments,
  profileGrants: profileGrants(accounts, roles, assignments, [
    { id: P1, types: [] },
    { id: P2, types: [] },
  ]),
});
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
  it('seulement douze méthodes : projects.create, projects.list, methods.list, methods.get, search.run (T10), les quatre boardmodel.* (T9b) et les trois réglages du poste workspace.mounts, workspace.allowMount, workspace.forgetMount (D-234)', () => {
    const flagged = [...RULES.values()].filter((r) => r.anyAccount).map((r) => r.method).sort();
    // T9b : les quatre méthodes `boardmodel.*` (modèles du compte, aucune donnée de projet) sont aussi ouvertes à tout compte actif.
    // D-234 (point 17 (a) du propriétaire, « tout compte du poste » ; lecture d'ORCH, à confirmer : tout compte actif choisi sur ce
    // poste) : les trois réglages du poste des disques montés sans lettre, `workspace.mounts`, `workspace.allowMount` et
    // `workspace.forgetMount` (résultat filtré : titres rendus au seul compte qui lit le dossier). Douze méthodes, pas une de plus.
    expect(flagged).toEqual([
      'boardmodel.archive',
      'boardmodel.list',
      'boardmodel.restore',
      'boardmodel.save',
      'methods.get',
      'methods.list',
      'projects.create',
      'projects.list',
      'search.run',
      'workspace.allowMount',
      'workspace.forgetMount',
      'workspace.mounts',
    ]);
    expect(flagged).toHaveLength(12);
    // Aucune méthode « toujours permise » ajoutée : les douze sont précisées, pas « always » (le plafond de `access.test.ts` reste 85).
    for (const m of flagged) expect(RULES.get(m)!.status).toBe('precise');
  });

  it('un compte sans aucun rôle crée un projet et lit les listes, mais rien d’autre ; un compte désactivé, rien', () => {
    const s = state([acc('n', 'Nina'), acc('x', 'Xavier', false)], []);
    // D-234 : les trois réglages du poste des disques montés sans lettre suivent la même règle (compte actif : oui ; désactivé : non).
    for (const m of ['projects.create', 'projects.list', 'methods.list', 'methods.get', 'search.run', 'workspace.mounts', 'workspace.allowMount', 'workspace.forgetMount']) {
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

/* ------------------------------------------------------------ Responsable (N+1), lecture seule (P1b ; RC-21, RC-23) */

describe('responsable (N+1) : chaîne, cycle, lecture dérivée', () => {
  const P3 = 'p3';
  const accM = (id: string, name: string, managerId: string | null = null, active = true): AccessAccount => ({ ...acc(id, name, active), managerId });
  // Direction (dir) > chef de service (chef) > Anne ; chef > Ben ; Zoé hors équipe (autre branche : dir2).
  const accounts = [accM('dir', 'Dir'), accM('chef', 'Chef', 'dir'), accM('anne', 'Anne', 'chef'), accM('ben', 'Ben', 'chef'), accM('dir2', 'Dir2'), accM('zoe', 'Zoé', 'dir2')];
  const assignments = [
    asg('1', 'anne', SHARING_ROLE_IDS.owner, P1),
    asg('2', 'ben', SHARING_ROLE_IDS.write, P2),
    asg('3', 'zoe', SHARING_ROLE_IDS.owner, P3),
  ];
  const withDerived = (accs = accounts, asgs = assignments): AccessState => ({ ...state(accs, asgs), derivedReads: derivedReads(accs, asgs, roles, RULES) });

  it('toute la chaîne des subordonnés, directs et indirects, jamais le compte lui-même ni ses supérieurs', () => {
    expect([...subordinatesOf(accounts, 'dir')].sort()).toEqual(['anne', 'ben', 'chef']);
    expect([...subordinatesOf(accounts, 'chef')].sort()).toEqual(['anne', 'ben']);
    expect([...subordinatesOf(accounts, 'anne')]).toEqual([]);
    expect([...subordinatesOf(accounts, 'dir2')]).toEqual(['zoe']);
  });

  it('cycle : refusé pour soi-même, pour un subordonné direct ou indirect ; autorisé pour un compte hors équipe', () => {
    expect(wouldCreateCycle(accounts, 'chef', 'chef')).toBe(true);
    expect(wouldCreateCycle(accounts, 'dir', 'chef')).toBe(true);
    expect(wouldCreateCycle(accounts, 'dir', 'anne')).toBe(true);
    expect(wouldCreateCycle(accounts, 'anne', 'dir')).toBe(false);
    expect(wouldCreateCycle(accounts, 'anne', 'zoe')).toBe(false);
  });

  it('un cycle déjà présent dans les données (réplication fautive) ne boucle pas et ne rend rien de plus', () => {
    const broken = [accM('a', 'A', 'b'), accM('b', 'B', 'a')];
    expect([...subordinatesOf(broken, 'a')]).toEqual(['b']);
    expect(derivedReads(broken, [asg('1', 'b', SHARING_ROLE_IDS.owner, P1)], roles, RULES)).toEqual([{ accountId: 'a', projectId: P1, viaAccountId: 'b' }]);
  });

  it('projets de l’équipe : ceux où un subordonné a une attribution de projet ; rien pour un accès d’espace', () => {
    const reads = derivedReads(accounts, [...assignments, asg('4', 'ben', SHARING_ROLE_IDS.read, P1), { ...asg('5', 'anne', SHARING_ROLE_IDS.read, ''), scope: { kind: 'workspace' } }], roles, RULES);
    const of = (id: string) => reads.filter((r) => r.accountId === id).map((r) => r.projectId).sort();
    expect(of('dir')).toEqual([P1, P2]);
    expect(of('chef')).toEqual([P1, P2]);
    expect(of('anne')).toEqual([]);
    expect(of('dir2')).toEqual([P3]);
    // Un seul témoin par projet, même quand deux subordonnés y ont accès.
    expect(reads.filter((r) => r.accountId === 'dir' && r.projectId === P1)).toHaveLength(1);
  });

  it('le N+1 lit les projets de son équipe, rien d’autre : ni écriture, ni administration, ni autre équipe, ni espace', () => {
    const s = withDerived();
    for (const m of ['projects.get', 'items.list', 'history.list']) {
      expect(can(m, s, 'dir', P1), `${m} P1`).toBe(true);
      expect(can(m, s, 'dir', P2), `${m} P2`).toBe(true);
      expect(can(m, s, 'dir', P3), `${m} P3 (autre équipe)`).toBe(false);
    }
    for (const m of ['items.create', 'items.update', 'projects.update', 'projects.close', 'access.shareProject', 'access.transferProjectOwner', 'access.projectShares', 'access.assign']) {
      expect(can(m, s, 'dir', P1), `${m} refusé`).toBe(false);
    }
    expect(can('portfolio.overview', s, 'dir', null)).toBe(false);
    // Sens unique : un subordonné ne lit pas les projets de son responsable ni de son collègue.
    expect(can('projects.get', s, 'anne', P2)).toBe(false);
    expect(can('projects.get', s, 'chef', P3)).toBe(false);
  });

  it('étendue du rôle Lecture sans le groupe `providers` (étape 1c, D-274) : aucune méthode de plus, seulement l’assistant en moins', () => {
    const viaManager = withDerived([accM('m', 'M'), accM('s', 'S', 'm')], [asg('1', 's', SHARING_ROLE_IDS.owner, P1)]);
    const viaRole = state([accM('m', 'M')], [asg('1', 'm', SHARING_ROLE_IDS.read, P1)]);
    const effective = (st: AccessState) => [...RULES.values()].filter((r) => can(r.method, st, 'm', P1)).map((r) => r.method);
    const assistant = (m: string) => RULES.get(m)!.group === 'providers' && RULES.get(m)!.status !== 'always';
    // S3a-1b, pertes décidées : « Partage : Lecture » ne donne plus la liste des personnes (réponse 28 de D-274) ni les lectures
    // de l'assistant (conception § 3, cas 1). Avant : `effective(viaManager)` égalait `effective(viaRole)` sans l'assistant, et
    // `viaRole` lisait `providers.preview`, `providers.runs`, `providers.askPreview`, `providers.askRuns`.
    expect(effective(viaManager).filter((m) => m !== 'people.list')).toEqual(effective(viaRole).filter((m) => !assistant(m)));
    expect(effective(viaManager)).toContain('people.list');
    expect(effective(viaRole)).not.toContain('people.list');
    for (const m of ['providers.preview', 'providers.runs', 'providers.askPreview', 'providers.askRuns']) expect(effective(viaRole), m).not.toContain(m);
    // Le même geste par le propriétaire passe.
    const viaOwner = state([accM('m', 'M')], [asg('1', 'm', SHARING_ROLE_IDS.owner, P1)]);
    expect(effective(viaOwner)).toEqual(expect.arrayContaining(['people.list', 'providers.preview', 'providers.runs', 'providers.askPreview', 'providers.askRuns']));
  });

  it('lien retiré, ou compte hors de l’équipe : plus de lecture ; responsable désactivé : aucune décision accordée', () => {
    const unlinked = withDerived(accounts.map((a) => (a.id === 'chef' ? { ...a, managerId: null } : a)));
    expect(can('projects.get', unlinked, 'dir', P1)).toBe(false);
    expect(can('projects.get', unlinked, 'chef', P1)).toBe(true);
    const off = withDerived(accounts.map((a) => (a.id === 'dir' ? { ...a, active: false } : a)));
    expect(can('projects.get', off, 'dir', P1)).toBe(false);
  });

  it('subordonné désactivé : sa chaîne et ses projets restent lus par son responsable', () => {
    const s = withDerived(accounts.map((a) => (a.id === 'anne' ? { ...a, active: false } : a)));
    expect(can('projects.get', s, 'chef', P1)).toBe(true);
  });

  it('explication et aperçu : le rôle fictif est nommé, la portée est le projet, l’aperçu ne dit « accordée » qu’en lecture', () => {
    const s = withDerived();
    const d = decide({ rule: RULES.get('items.list')!, target: { projectId: P1 }, account: s.accounts[0]!, state: s, projectName: (id) => id });
    expect(d.reasons).toEqual([expect.objectContaining({ roleName: 'Responsable (N+1) : lecture seule', scopeText: 'le projet « p1 »' })]);
    const eff = (method: string) => effectiveCapability({ rule: RULES.get(method)!, account: s.accounts[0]!, state: s, projectName: (id) => id, projectId: P1 }).decision;
    expect(eff('items.list')).toBe('granted');
    expect(eff('items.create')).toBe('denied');
    // Ce que le N+1 « détient » pour la délégation : des lectures de projet seulement (par groupe, sans `providers` : étape 1c).
    const held = heldPermissions(s, 'dir');
    expect(held.length).toBeGreaterThan(0);
    expect(held.every((h) => h.scope.kind === 'project' && h.grant.kind === 'group' && h.grant.group !== 'providers' && h.grant.nature === 'read' && h.rule === null)).toBe(true);
  });
});

describe('migration access.0004', () => {
  it('ajoute une colonne manager_id nullable, sans toucher aux lignes existantes', () => {
    const sqls: string[] = [];
    const db = { exec: (q: string) => void sqls.push(q), run: () => ({ changes: 0, lastInsertRowid: 0 }) };
    const m = accessMigrations.find((x) => x.id === 'access.0004_manager')!;
    // S3a-1b : `access.0005_profiles` est ajoutée après elle (avant : `at(-1)`, la dernière du module).
    expect(accessMigrations.at(-2)).toBe(m);
    expect(accessMigrations.at(-1)?.id).toBe('access.0005_profiles');
    m.up(db as never);
    expect(sqls.join(' ')).toMatch(/ALTER TABLE access_accounts ADD COLUMN manager_id TEXT;/);
    expect(sqls.join(' ')).not.toMatch(/NOT NULL|UPDATE|DELETE/);
  });
});
