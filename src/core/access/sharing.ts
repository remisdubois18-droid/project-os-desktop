/**
 * Partage simple d'un projet (fiche P1a ; décisions RC-4, RC-16, RC-17) : trois rôles système à identifiants fixes —
 * Lecture, Modification, Propriétaire — posés sur le moteur de droits existant, sans montrer les cinq rôles. Logique
 * pure : identifiants, permissions et niveaux. Les rôles sont insérés par la migration `access.0003` (mêmes lignes sur
 * tous les postes, aucun identifiant tiré au sort, donc rien à rejouer).
 */
import type { AccessPermission, AccessRole } from '../contracts/api/access';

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
