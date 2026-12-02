/**
 * EQUIPE-DROITS, étape 1c (D-274 ; demande 3 de G-0, règle des fuites D-267) : le responsable (N+1) ne lit jamais plus que
 * son subordonné. Logique pure : la lecture dérivée ne naît que d'une attribution limitée au projet dont **le rôle** couvre
 * la lecture de chaque groupe du catalogue sauf l'assistant (`providers`) ; la comparaison est celle de `canDelegate`.
 *
 * Premier import : `sharing.ts` seul (correction 2 du moment A) — l'import `sharing.ts` → `delegation.ts` ferme un cycle
 * déjà présent dans l'autre sens ; il doit tenir quand `sharing.ts` est chargé en premier.
 */
import { MANAGER_READ_PERMISSIONS, SHARING_ROLE_IDS, SHARING_ROLE_NAMES, SHARING_ROLE_PERMISSIONS, derivedReads, profileGrants, type SharingRoleId } from '../../src/core/access/sharing';
import { describe, expect, it } from 'vitest';
import type { AccessAccount, AccessAssignment, AccessPermission, AccessRole } from '../../src/core/contracts/api/access';
import { API_MODULE_PARAMS } from '../../src/core/contracts/api';
import { ACCESS_GROUPS, ACCESS_PRESETS, DEFAULT_GROUP, WORKSPACE_TARGET, buildRules, decide, type AccessState } from '../../src/core/access';

const RULES = buildRules(API_MODULE_PARAMS);
const ALPHA = 'alpha';
const BETA = 'beta';
const WS = { kind: 'workspace' } as const;
const ME_RULE = { op: 'eq', field: 'responsable', value: '@moi' } as const;

const acc = (id: string, managerId: string | null = null): AccessAccount => ({ id, name: id, active: true, note: '', createdAt: '', createdBy: '', rev: 1, managerId });
const role = (id: string, permissions: readonly AccessPermission[]): AccessRole => ({ id, name: id, description: '', permissions: permissions.map((p) => structuredClone(p)), fromPreset: null, createdAt: '', rev: 1 });
const preset = (key: string): AccessRole => role(`preset-${key}`, ACCESS_PRESETS.find((p) => p.key === key)!.permissions);
const asg = (id: string, accountId: string, roleId: string, projectId: string): AccessAssignment => ({ id, accountId, roleId, scope: { kind: 'project', projectId }, createdAt: '', createdBy: '' });

/** Moitiés de la lecture : chaque groupe lu par l'une ou par l'autre, aucune ne lit tout. */
const readGroups = ACCESS_GROUPS.filter((g) => g.key !== DEFAULT_GROUP && g.key !== 'providers').map((g) => g.key);
const half = (keys: string[]): AccessPermission[] => keys.map((group) => ({ grant: { kind: 'group', group, nature: 'read' }, scope: WS }));
const firstHalf = readGroups.filter((_, i) => i % 2 === 0);
const secondHalf = readGroups.filter((_, i) => i % 2 === 1);

const ROLES: AccessRole[] = [
  ...(Object.values(SHARING_ROLE_IDS) as SharingRoleId[]).map((id) => ({ ...role(id, SHARING_ROLE_PERMISSIONS[id]), name: SHARING_ROLE_NAMES[id] })),
  preset('administrateur'),
  preset('responsable-projet'),
  preset('contributeur'),
  preset('valideur'),
  preset('observateur'),
  // Rôle fait main « Actions d'Alpha » : lecture des objets, limitée au type « action ».
  role('actions-alpha', [{ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'type', typeKey: 'action' } }]),
  // Toutes les lectures, mais seulement « ce dont je suis responsable ».
  role('lecture-moi', [{ grant: { kind: 'nature', nature: 'read' }, scope: WS, rule: ME_RULE }]),
  // « Lire un projet » seul : la fiche, rien d'autre (patron `entire` de `reach.ts`).
  role('fiche-seule', [{ grant: { kind: 'capability', method: 'projects.get' }, scope: WS }]),
  // Toutes les lectures, mais de portée « Beta » : attribué sur Alpha, il n'y donne rien.
  role('lecture-beta', [{ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'project', projectId: BETA } }]),
  // Lecture et plus (écriture des objets) : contient Lecture.
  role('lecture-et-objets', [{ grant: { kind: 'nature', nature: 'read' }, scope: WS }, { grant: { kind: 'group', group: 'items', nature: 'write' }, scope: WS }]),
  role('moitie-1', half(firstHalf)),
  role('moitie-2', half(secondHalf)),
  // Accès personnalisé (conception § 3.5 C5, C8) : rôle système sans aucune permission enregistrée, grille sur l'attribution.
  role('systeme-personnalise', []),
];

/** Dir (N+2) > Sophie (N+1) > Carla ; Zoé hors équipe. */
const ACCOUNTS = [acc('dir'), acc('sophie', 'dir'), acc('carla', 'sophie'), acc('zoe')];

/** S3a-1b : champ obligatoire, toujours calculé, et passé aux lectures dérivées (comme le service). Projets sans type. */
const stateWith = (assignments: AccessAssignment[], roles: AccessRole[] = ROLES): AccessState => {
  const grants = profileGrants(ACCOUNTS, roles, assignments, [
    { id: ALPHA, types: [] },
    { id: BETA, types: [] },
  ]);
  return { accounts: ACCOUNTS, roles, assignments, profileGrants: grants, derivedReads: derivedReads(ACCOUNTS, assignments, roles, RULES, grants) };
};
const can = (method: string, s: AccessState, accountId: string, projectId: string | null) => {
  const account = s.accounts.find((a) => a.id === accountId) ?? null;
  return decide({ rule: RULES.get(method)!, target: projectId ? { projectId } : WORKSPACE_TARGET, account, state: s, projectName: (id) => id }).allowed;
};
const readsOf = (s: AccessState, id: string) => (s.derivedReads ?? []).filter((d) => d.accountId === id).map((d) => d.projectId).sort();
/** Carla a une seule attribution, ce rôle sur Alpha. */
const carlaWith = (roleId: string) => stateWith([asg('1', 'carla', roleId, ALPHA)]);
/** Ce que Sophie lit d'Alpha : ni la fiche, ni les objets, ni leur liste, ni l'historique. */
const SAMPLE_READS = ['projects.get', 'items.list', 'items.get', 'history.list'];

describe('1c : la lecture dérivée du N+1 ne naît que d’un accès qui lit tout le projet', () => {
  it('Lecture, Modification, Propriétaire, Responsable de projet, Administrateur sur Alpha : Sophie et Dir lisent Alpha', () => {
    for (const roleId of [SHARING_ROLE_IDS.read, SHARING_ROLE_IDS.write, SHARING_ROLE_IDS.owner, 'preset-responsable-projet', 'preset-administrateur', 'lecture-et-objets']) {
      const s = carlaWith(roleId);
      expect(readsOf(s, 'sophie'), roleId).toEqual([ALPHA]);
      expect(readsOf(s, 'dir'), `${roleId} (N+2)`).toEqual([ALPHA]);
      for (const m of SAMPLE_READS) expect(can(m, s, 'sophie', ALPHA), `${roleId} ${m}`).toBe(true);
      expect(can('items.create', s, 'sophie', ALPHA), `${roleId} écriture`).toBe(false);
      expect(readsOf(s, 'zoe'), `${roleId} hors équipe`).toEqual([]);
    }
  });

  it('préréglages Contributeur, Valideur, Observateur (lectures sans l’assistant) : Sophie lit Alpha, mais pas l’historique des demandes à l’assistant', () => {
    for (const roleId of ['preset-contributeur', 'preset-valideur', 'preset-observateur']) {
      const s = carlaWith(roleId);
      expect(readsOf(s, 'sophie'), roleId).toEqual([ALPHA]);
      for (const m of SAMPLE_READS) expect(can(m, s, 'sophie', ALPHA), `${roleId} ${m}`).toBe(true);
      for (const m of ['providers.runs', 'providers.preview', 'providers.askPreview', 'providers.askRuns']) {
        expect(can(m, s, 'carla', ALPHA), `${roleId} : Carla elle-même ne lit pas ${m}`).toBe(false);
        expect(can(m, s, 'sophie', ALPHA), `${roleId} : Sophie ne lit pas ${m}`).toBe(false);
      }
    }
  });

  it('Lecture sur Alpha : Sophie lit Alpha, mais pas l’historique des demandes à l’assistant (groupe `providers` retiré)', () => {
    const s = carlaWith(SHARING_ROLE_IDS.read);
    // S3a-1b, perte décidée (conception § 3, cas 1) : la Lecture ne donne plus les lectures de l'assistant. Avant : `true`.
    expect(can('providers.runs', s, 'carla', ALPHA)).toBe(false);
    // Le même geste par le propriétaire passe.
    expect(can('providers.runs', carlaWith(SHARING_ROLE_IDS.owner), 'carla', ALPHA)).toBe(true);
    // S3a-1b, perte décidée (réponse 28 de D-274) : ni Carla en Lecture ni Sophie par elle ne lisent la liste des personnes.
    expect(can('people.list', s, 'carla', ALPHA)).toBe(false);
    expect(can('people.list', s, 'sophie', ALPHA)).toBe(false);
    expect(can('people.list', carlaWith(SHARING_ROLE_IDS.owner), 'sophie', ALPHA)).toBe(true);
    for (const m of ['providers.runs', 'providers.preview', 'providers.askPreview', 'providers.askRuns', 'assistantFill.marks']) {
      expect(can(m, s, 'sophie', ALPHA), m).toBe(false);
    }
  });

  it('rôle limité à un type (« Actions d’Alpha »), règle « @moi », « Lire un projet » seul, portée Beta : aucune lecture dérivée, refus neutre', () => {
    for (const roleId of ['actions-alpha', 'lecture-moi', 'fiche-seule', 'lecture-beta']) {
      const s = carlaWith(roleId);
      expect(s.derivedReads, roleId).toEqual([]);
      for (const m of SAMPLE_READS) {
        expect(can(m, s, 'sophie', ALPHA), `${roleId} ${m} (N+1)`).toBe(false);
        expect(can(m, s, 'dir', ALPHA), `${roleId} ${m} (N+2)`).toBe(false);
      }
      // La liste des projets (permise à tout compte, puis filtrée) est vérifiée sur les API réelles (essai d'intégration).
    }
    // Carla, elle, lit ce que son rôle donne (la règle ne retire rien au subordonné).
    expect(can('items.list', carlaWith('actions-alpha'), 'carla', ALPHA)).toBe(false);
    expect(can('projects.get', carlaWith('fiche-seule'), 'carla', ALPHA)).toBe(true);
  });

  it('portée de l’attribution : le rôle « portée Beta » attribué sur Beta fait lire Beta ; attribué aussi sur Alpha, il n’y donne rien', () => {
    for (const order of [
      [asg('1', 'carla', 'lecture-beta', BETA), asg('2', 'carla', 'lecture-beta', ALPHA)],
      [asg('2', 'carla', 'lecture-beta', ALPHA), asg('1', 'carla', 'lecture-beta', BETA)],
    ]) {
      const s = stateWith(order);
      expect(readsOf(s, 'sophie')).toEqual([BETA]);
      expect(can('projects.get', s, 'sophie', BETA)).toBe(true);
      expect(can('projects.get', s, 'sophie', ALPHA)).toBe(false);
    }
  });

  it('chaque attribution est jugée seule : deux attributions qui ensemble couvriraient la lecture n’en donnent aucune', () => {
    const s = stateWith([asg('1', 'carla', 'moitie-1', ALPHA), asg('2', 'carla', 'moitie-2', ALPHA)]);
    // Carla, par l'union, lit chaque groupe.
    expect(can('items.list', s, 'carla', ALPHA)).toBe(true);
    expect(can('history.list', s, 'carla', ALPHA)).toBe(true);
    expect(s.derivedReads).toEqual([]);
    expect(can('projects.get', s, 'sophie', ALPHA)).toBe(false);
  });

  it('accès personnalisé (`systeme-personnalise`, grille sur l’attribution) et rôle introuvable : aucune lecture dérivée', () => {
    const grid = { format: 'project-os/access-grid', version: 1, cells: {} } as unknown as AccessAssignment['grid'];
    const custom = stateWith([{ ...asg('1', 'carla', 'systeme-personnalise', ALPHA), grid }]);
    expect(custom.derivedReads).toEqual([]);
    expect(can('projects.get', custom, 'sophie', ALPHA)).toBe(false);
    const unknown = stateWith([asg('1', 'carla', 'role-supprime', ALPHA)]);
    expect(unknown.derivedReads).toEqual([]);
  });

  it('un seul témoin par projet ; le rôle limité d’un collègue n’empêche pas la lecture née d’un autre', () => {
    const s = stateWith([asg('1', 'carla', 'actions-alpha', ALPHA), asg('2', 'carla', SHARING_ROLE_IDS.read, BETA)]);
    expect(readsOf(s, 'sophie')).toEqual([BETA]);
    expect(s.derivedReads?.find((d) => d.accountId === 'sophie')?.viaAccountId).toBe('carla');
    const both = stateWith([asg('1', 'carla', 'actions-alpha', ALPHA), asg('2', 'carla', SHARING_ROLE_IDS.read, ALPHA)]);
    // S3a-1b : née d'un profil (« Partage : Lecture »), la lecture dérivée porte ce que Sophie lit — les lectures de Carla,
    // donc sans la liste des personnes (perte décidée, réponse 28). Avant : l'entrée seule, sans `permissions` (tout).
    const derived = both.derivedReads?.filter((d) => d.accountId === 'sophie') ?? [];
    expect(derived).toEqual([{ accountId: 'sophie', projectId: ALPHA, viaAccountId: 'carla', permissions: expect.any(Array) }]);
    const carried = derived[0]!.permissions!.map((p) => (p.grant as { method: string }).method);
    expect(carried).toEqual(expect.arrayContaining(['projects.get', 'items.list', 'history.list']));
    expect(carried).not.toContain('people.list');
    // Née du Propriétaire : l'entrée seule, comme avant (tout ce que lit le N+1).
    const owned = stateWith([asg('1', 'carla', SHARING_ROLE_IDS.owner, ALPHA)]);
    expect(owned.derivedReads?.filter((d) => d.accountId === 'sophie')).toEqual([{ accountId: 'sophie', projectId: ALPHA, viaAccountId: 'carla' }]);
  });

  it('rôle de Carla modifié pour perdre une lecture : la lecture de Sophie disparaît au calcul suivant', () => {
    const before = carlaWith('lecture-et-objets');
    expect(readsOf(before, 'sophie')).toEqual([ALPHA]);
    // Rôle réécrit : chaque groupe lu sauf l'historique.
    const shrunk = ROLES.map((r) => (r.id === 'lecture-et-objets' ? role(r.id, half(readGroups.filter((g) => g !== 'history'))) : r));
    const after = stateWith([asg('1', 'carla', 'lecture-et-objets', ALPHA)], shrunk);
    expect(readsOf(after, 'sophie')).toEqual([]);
    expect(can('projects.get', after, 'sophie', ALPHA)).toBe(false);
  });

  it('S3a-1a (conception § 4.6) : avec les droits calculés des profils, un profil lisible donne la lecture au N+1, un profil illisible non', () => {
    const profile = { format: 'project-os/access-profile', version: 1, cells: { taches: 'edit' } } as const;
    const roles: AccessRole[] = [...ROLES, { ...role('profil-lisible', []), profile }, { ...role('profil-illisible', [{ grant: { kind: 'nature', nature: 'read' }, scope: WS }]), profile: null }];
    const readsWith = (roleId: string) => {
      const assignments = [asg('1', 'carla', roleId, ALPHA)];
      const grants = profileGrants(ACCOUNTS, roles, assignments, [{ id: ALPHA, types: [] }]);
      const s: AccessState = { accounts: ACCOUNTS, roles, assignments, profileGrants: grants, derivedReads: derivedReads(ACCOUNTS, assignments, roles, RULES, grants) };
      return { s, sophie: readsOf(s, 'sophie'), dir: readsOf(s, 'dir') };
    };
    const readable = readsWith('profil-lisible');
    expect(readable.sophie).toEqual([ALPHA]);
    expect(readable.dir).toEqual([ALPHA]);
    for (const m of SAMPLE_READS) expect(can(m, readable.s, 'sophie', ALPHA), m).toBe(true);
    expect(can('items.create', readable.s, 'sophie', ALPHA)).toBe(false);
    const unreadable = readsWith('profil-illisible');
    expect(unreadable.s.derivedReads).toEqual([]);
    for (const m of SAMPLE_READS) expect(can(m, unreadable.s, 'sophie', ALPHA), m).toBe(false);
  });

  it('`MANAGER_READ_PERMISSIONS` : la lecture de chaque groupe sauf `providers` (et le groupe « sans précision », qui ne couvre aucune lecture)', () => {
    expect(MANAGER_READ_PERMISSIONS).toEqual(readGroups.map((group) => ({ grant: { kind: 'group', group, nature: 'read' }, scope: WS })));
    // Le groupe « sans précision » ne couvre aucune méthode de lecture : l'écarter ne retire rien.
    expect([...RULES.values()].filter((r) => r.status === 'default' && r.nature === 'read')).toEqual([]);
    // Chaque méthode de lecture du catalogue appartient à un groupe listé (sinon Lecture la couvrirait et pas le N+1).
    const listed = new Set(ACCESS_GROUPS.map((g) => g.key));
    expect([...RULES.values()].filter((r) => r.nature === 'read' && !listed.has(r.group)).map((r) => r.method)).toEqual([]);
  });
});
