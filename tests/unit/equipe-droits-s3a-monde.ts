/**
 * EQUIPE-DROITS, S3a-1a — monde commun aux essais du calcul pur : des états **en mémoire** qui portent le champ
 * `profileGrants` (le service ne le remplit pas avant S3a-1b). Alpha et Bêta, Marc propriétaire d'Alpha, Paul, Tom,
 * Sophie responsable (N+1) de Carla et de Paul, Dir responsable de Sophie.
 */
import type { AccessAccount, AccessAssignment, AccessPermission, AccessProfile, AccessRole, AssignmentScope } from '../../src/core/contracts/api/access';
import {
  DELETE_SHARING_ROLE_ID,
  DELETE_SHARING_ROLE_NAME,
  SHARING_ROLE_IDS,
  SHARING_ROLE_NAMES,
  SHARING_ROLE_PERMISSIONS,
  decide,
  derivedReads,
  profileGrants,
  type AccessState,
  type CallTarget,
  type ProfileProject,
} from '../../src/core/access';
import { ALPHA, BETA, RULES, TYPES, WORKSPACE, onProject, prof, rule, typed, type Types } from './equipe-droits-s2b-monde';

export { ALPHA, BETA, RULES, TYPES, WORKSPACE, onProject, prof, rule, typed };

export const WS: AssignmentScope = { kind: 'workspace' };
export const ALL: AccessPermission = { grant: { kind: 'all' }, scope: WS };
export const READS: AccessPermission = { grant: { kind: 'nature', nature: 'read' }, scope: WS };
export const WRITES: AccessPermission = { grant: { kind: 'nature', nature: 'write' }, scope: WS };

export const acc = (id: string, managerId: string | null = null): AccessAccount => ({ id, name: id, active: true, note: '', createdAt: '', createdBy: '', rev: 1, managerId });
export const role = (id: string, extra: Partial<AccessRole> = {}): AccessRole => ({ id, name: id, description: '', permissions: [], fromPreset: null, createdAt: '', rev: 1, ...extra });
export const asg = (id: string, accountId: string, roleId: string, projectId: string | null): AccessAssignment => ({
  id,
  accountId,
  roleId,
  scope: projectId === null ? WS : { kind: 'project', projectId },
  createdAt: '',
  createdBy: '',
});

export const ACCOUNTS = [acc('marc'), acc('dir'), acc('sophie', 'dir'), acc('carla', 'sophie'), acc('paul', 'sophie'), acc('tom')];

export const CONTRIBUTEUR = prof({ taches: 'edit', risques: 'edit' });
export const TACHES = prof({ taches: 'edit' });

/** Les trois rôles système d'avant tels que la migration `access.0003` les a écrits (permissions larges), et « Partage : Suppression ». */
export const SYSTEM_ROLES: AccessRole[] = [
  role(SHARING_ROLE_IDS.read, { name: SHARING_ROLE_NAMES[SHARING_ROLE_IDS.read], permissions: [...SHARING_ROLE_PERMISSIONS[SHARING_ROLE_IDS.read]] }),
  role(SHARING_ROLE_IDS.write, { name: SHARING_ROLE_NAMES[SHARING_ROLE_IDS.write], permissions: [...SHARING_ROLE_PERMISSIONS[SHARING_ROLE_IDS.write]] }),
  role(SHARING_ROLE_IDS.owner, { name: SHARING_ROLE_NAMES[SHARING_ROLE_IDS.owner], permissions: [...SHARING_ROLE_PERMISSIONS[SHARING_ROLE_IDS.owner]] }),
  role(DELETE_SHARING_ROLE_ID, { name: DELETE_SHARING_ROLE_NAME }),
];
export const ROLES: AccessRole[] = [
  ...SYSTEM_ROLES,
  role('contributeur', { name: 'Contributeur', profile: CONTRIBUTEUR }),
  role('taches', { name: 'Tâches', profile: TACHES }),
  // Profil enregistré mais illisible : la ligne porte encore des permissions larges, qui ne doivent jamais compter.
  role('illisible', { name: 'Illisible', profile: null, permissions: [ALL] }),
  // Rôle d'avant les profils : lu dans sa ligne.
  role('avant-lecture', { name: 'Lecture d’avant', permissions: [READS] }),
];

export const PROJECTS: ProfileProject[] = [
  { id: ALPHA, types: TYPES },
  { id: BETA, types: TYPES },
];

export interface WorldOptions {
  roles?: AccessRole[];
  projects?: ProfileProject[];
  accounts?: AccessAccount[];
}

/** État **avec** le champ : le calcul de S3a-1a, puis les lectures dérivées qui le lisent. */
export function withField(assignments: AccessAssignment[], { roles = ROLES, projects = PROJECTS, accounts = ACCOUNTS }: WorldOptions = {}): AccessState {
  const grants = profileGrants(accounts, roles, assignments, projects);
  return { accounts, roles, assignments, profileGrants: grants, derivedReads: derivedReads(accounts, assignments, roles, RULES, grants) };
}

/**
 * État **sans** le champ : ce que le service construisait avant S3a-1b. Depuis S3a-1b le type l'interdit (champ obligatoire,
 * le service le remplit toujours) : la conversion forcée ci-dessous garde seulement la preuve que les lecteurs du noyau, face à
 * un état d'avant, répondent comme avant les profils.
 */
export function withoutField(assignments: AccessAssignment[], { roles = ROLES, accounts = ACCOUNTS }: WorldOptions = {}): AccessState {
  return { accounts, roles, assignments, derivedReads: derivedReads(accounts, assignments, roles, RULES) } as unknown as AccessState;
}

export const judge = (state: AccessState, accountId: string, method: string, target: CallTarget) =>
  decide({ rule: rule(method), target, account: { id: accountId, name: accountId, active: true }, state, projectName: (id) => (id === ALPHA ? 'Alpha' : 'Bêta') });
export const can = (state: AccessState, accountId: string, method: string, target: CallTarget): boolean => judge(state, accountId, method, target).allowed;

const TARGETS = (types: Types): [string, CallTarget][] => [
  ['Alpha', onProject(ALPHA)],
  ...types.map((t): [string, CallTarget] => [`Alpha/${t.key}`, typed(ALPHA, t.key)]),
  ['Bêta', onProject(BETA)],
  ...types.map((t): [string, CallTarget] => [`Bêta/${t.key}`, typed(BETA, t.key)]),
  ['espace', WORKSPACE],
];

/** Tout ce qu'un compte peut faire : chaque capacité du catalogue, sur Alpha, chaque type d'Alpha, Bêta, ses types, l'espace. */
export function allowed(state: AccessState, accountId: string, types: Types = TYPES): string[] {
  const out: string[] = [];
  for (const r of RULES.values()) {
    if (r.status === 'always') continue;
    for (const [name, target] of TARGETS(types)) if (can(state, accountId, r.method, target)) out.push(`${r.method} @ ${name}`);
  }
  return out;
}
