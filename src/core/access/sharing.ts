/**
 * Partage simple d'un projet (fiche P1a ; décisions RC-4, RC-16, RC-17) : trois rôles système à identifiants fixes —
 * Lecture, Modification, Propriétaire — posés sur le moteur de droits existant, sans montrer les cinq rôles. Logique
 * pure : identifiants, permissions et niveaux. Les rôles sont insérés par la migration `access.0003` (mêmes lignes sur
 * tous les postes, aucun identifiant tiré au sort, donc rien à rejouer).
 */
import type { AccessAccount, AccessAssignment, AccessPermission, AccessRole } from '../contracts/api/access';

/** Identifiants fixes des rôles système de partage. */
export const SHARING_ROLE_IDS = {
  read: 'systeme-lecture',
  write: 'systeme-modification',
  owner: 'systeme-proprietaire',
} as const;

export type SharingRoleId = (typeof SHARING_ROLE_IDS)[keyof typeof SHARING_ROLE_IDS];

/** Niveau de partage choisi à l'écran : jamais plus fin que Lecture ou Modification. `none` retire l'accès. */
export type ShareLevel = 'read' | 'write' | 'none';
/** Niveau d'un accès existant sur un projet. */
export type HeldLevel = 'read' | 'write' | 'owner';

/** Les trois méthodes de gestion de la liste des accès d'un projet : seules à pouvoir attribuer Propriétaire. */
export const SHARING_METHODS = ['access.projectShares', 'access.shareProject', 'access.transferProjectOwner'] as const;

const WS = { kind: 'workspace' } as const;
const READS: AccessPermission = { grant: { kind: 'nature', nature: 'read' }, scope: WS };
const WRITES: AccessPermission = { grant: { kind: 'nature', nature: 'write' }, scope: WS };

/**
 * Permissions des rôles système (portée « espace » dans le rôle, restreinte au projet par l'attribution).
 * Modification = lectures + écritures (préréglage « Responsable de projet »), sans administration : la gestion de la
 * liste des accès est de nature administration et n'en fait pas partie. Propriétaire = Modification + les trois
 * méthodes de partage, **sans** `access.assign` ni `access.unassign` génériques (aucun deuxième propriétaire sans transfert).
 */
export const SHARING_ROLE_PERMISSIONS: Readonly<Record<SharingRoleId, readonly AccessPermission[]>> = {
  [SHARING_ROLE_IDS.read]: [READS],
  [SHARING_ROLE_IDS.write]: [READS, WRITES],
  [SHARING_ROLE_IDS.owner]: [READS, WRITES, ...SHARING_METHODS.map((method): AccessPermission => ({ grant: { kind: 'capability', method }, scope: WS }))],
};

/** Noms stockés : préfixés « Partage : » pour ne jamais heurter un rôle libre déjà nommé « Lecture » ou « Modification ». */
export const SHARING_ROLE_NAMES: Readonly<Record<SharingRoleId, string>> = {
  [SHARING_ROLE_IDS.read]: 'Partage : Lecture',
  [SHARING_ROLE_IDS.write]: 'Partage : Modification',
  [SHARING_ROLE_IDS.owner]: 'Partage : Propriétaire',
};

export function isSharingRole(roleId: string): roleId is SharingRoleId {
  return (Object.values(SHARING_ROLE_IDS) as string[]).includes(roleId);
}

/**
 * Rôle système de l'**accès personnalisé** (grille fine, tranche G1a ; conception § 3.5 C5 ; contrat `api/access.ts`,
 * `AccessAssignment.grid`) : identifiant et nom fixes, sans aucune permission enregistrée (la grille de l'attribution est
 * compilée à la décision). Volontairement **hors** de `SHARING_ROLE_IDS`, `isSharingRole`, `levelOfRole` et des niveaux
 * Lecture et Modification : l'accès personnalisé n'est pas un partage simple (il n'ouvre aucune lecture au N+1, C8) et
 * rien n'est branché avant G1b, qui décidera de l'y ranger.
 */
export const CUSTOM_SHARING_ROLE_ID = 'systeme-personnalise';
export const CUSTOM_SHARING_ROLE_NAME = 'Partage : Personnalisé';

export function levelOfRole(roleId: string): HeldLevel | null {
  switch (roleId) {
    case SHARING_ROLE_IDS.read:
      return 'read';
    case SHARING_ROLE_IDS.write:
      return 'write';
    case SHARING_ROLE_IDS.owner:
      return 'owner';
    default:
      return null;
  }
}

export function roleOfLevel(level: ShareLevel | 'owner'): SharingRoleId | null {
  return level === 'read' ? SHARING_ROLE_IDS.read : level === 'write' ? SHARING_ROLE_IDS.write : level === 'owner' ? SHARING_ROLE_IDS.owner : null;
}

export const LEVEL_LABELS: Readonly<Record<HeldLevel, string>> = { read: 'Lecture', write: 'Modification', owner: 'Propriétaire' };

/** Rôle système lisible tel que stocké (pour comparer à la ligne de la migration dans les essais). */
export function sharingRole(roleId: SharingRoleId): Pick<AccessRole, 'id' | 'name' | 'permissions'> {
  return { id: roleId, name: SHARING_ROLE_NAMES[roleId], permissions: SHARING_ROLE_PERMISSIONS[roleId].map((p) => structuredClone(p)) };
}

/* ------------------------------------------------------------ Responsable (N+1), lecture seule (fiche P1b ; RC-21, RC-23) */

/**
 * Lecture dérivée du N+1 : **calculée à la décision**, jamais enregistrée. Un responsable lit (lecture seule) tout projet
 * sur lequel un de ses subordonnés — direct ou indirect — a une attribution limitée à ce projet (propriétaire ou accès
 * partagé). Aucune ligne n'est écrite dans `access_assignments` : rien à retirer à la main, rien à rejouer, et retirer le
 * lien hiérarchique retire la lecture dans la même transaction.
 */
export interface DerivedRead {
  /** Le responsable (N+1) qui lit. */
  accountId: string;
  projectId: string;
  /** Un subordonné (direct ou non) dont l'attribution fait de ce projet un projet de l'équipe. */
  viaAccountId: string;
}

/** Rôle fictif d'explication des lectures dérivées (jamais stocké, jamais attribuable). */
export const MANAGER_READ_ROLE_ID = 'derive-n-plus-un';
export const MANAGER_READ_ROLE_NAME = 'Responsable (N+1) : lecture seule';

/** Permissions des lectures dérivées : exactement celles du rôle système Lecture, rien d'autre. */
export const MANAGER_READ_PERMISSIONS: readonly AccessPermission[] = SHARING_ROLE_PERMISSIONS[SHARING_ROLE_IDS.read];

type Hierarchy = Pick<AccessAccount, 'id' | 'managerId'>;

/** Subordonnés d'un compte : toute la chaîne (directs et indirects), sans lui-même. Sûr même si des données contiennent un cycle. */
export function subordinatesOf(accounts: readonly Hierarchy[], managerId: string): Set<string> {
  const children = new Map<string, string[]>();
  for (const a of accounts) if (a.managerId) children.set(a.managerId, [...(children.get(a.managerId) ?? []), a.id]);
  const out = new Set<string>();
  const todo = [managerId];
  while (todo.length > 0) {
    for (const child of children.get(todo.pop()!) ?? []) {
      if (child === managerId || out.has(child)) continue;
      out.add(child);
      todo.push(child);
    }
  }
  return out;
}

/** Vrai si faire de `managerId` le responsable de `accountId` crée un cycle (y compris « son propre responsable »). */
export function wouldCreateCycle(accounts: readonly Hierarchy[], accountId: string, managerId: string): boolean {
  return managerId === accountId || subordinatesOf(accounts, accountId).has(managerId);
}

/** Lectures dérivées de tout l'espace : une entrée par (responsable, projet), avec un subordonné témoin. */
export function derivedReads(accounts: readonly Hierarchy[], assignments: readonly AccessAssignment[]): DerivedRead[] {
  const projectsOf = new Map<string, Set<string>>();
  for (const a of assignments) {
    if (a.scope.kind !== 'project') continue;
    (projectsOf.get(a.accountId) ?? projectsOf.set(a.accountId, new Set()).get(a.accountId)!).add(a.scope.projectId);
  }
  const out: DerivedRead[] = [];
  for (const manager of accounts) {
    const seen = new Map<string, string>();
    for (const sub of subordinatesOf(accounts, manager.id)) for (const projectId of projectsOf.get(sub) ?? []) if (!seen.has(projectId)) seen.set(projectId, sub);
    for (const [projectId, viaAccountId] of seen) out.push({ accountId: manager.id, projectId, viaAccountId });
  }
  return out;
}
