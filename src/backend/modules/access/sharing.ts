/**
 * Partage simple d'un projet (fiche P1a) : lectures pures sur l'état d'accès (propriétaire, niveau de chaque compte,
 * comptes à inviter). Les écritures (attribution, retrait, journal) restent dans `AccessService`, seule à écrire.
 */
import type { AccessAssignment, AccessAccount, ProjectAccessLevel, ProjectSharesView } from '../../../core/contracts/api/access';
import { DELETE_SHARING_ROLE_ID, SHARING_ROLE_IDS, levelOfRole, type AccessState } from '../../../core/access';

const ORDER: Record<ProjectAccessLevel, number> = { read: 0, write: 1, owner: 2 };

/** Attributions de rôles système portées par ce seul projet. */
export function projectSystemAssignments(state: AccessState, projectId: string): AccessAssignment[] {
  return state.assignments.filter((a) => a.scope.kind === 'project' && a.scope.projectId === projectId && levelOfRole(a.roleId) !== null);
}

/**
 * Accès **de partage** d'un compte sur un projet, Propriétaire exclu (S3a-2a, point 2) : ses attributions limitées à ce
 * projet dont le rôle est Lecture, Modification, « Partage : Suppression » ou **tout profil** (colonne `profile` remplie,
 * lisible ou non). Ce sont elles que donner un accès remplace. Une attribution d'un rôle d'avant, du Propriétaire ou d'un
 * rôle introuvable n'en fait pas partie.
 */
export function projectShareAssignments(state: AccessState, projectId: string, accountId: string): AccessAssignment[] {
  const roles = new Map(state.roles.map((r) => [r.id, r]));
  return state.assignments.filter((a) => {
    if (a.accountId !== accountId || a.scope.kind !== 'project' || a.scope.projectId !== projectId || a.roleId === SHARING_ROLE_IDS.owner) return false;
    const role = roles.get(a.roleId);
    return levelOfRole(a.roleId) !== null || a.roleId === DELETE_SHARING_ROLE_ID || (role !== undefined && role.profile !== undefined);
  });
}

/** Attributions « Propriétaire » d'un projet (une seule en régime normal). */
export function ownerAssignments(state: AccessState, projectId: string): AccessAssignment[] {
  return projectSystemAssignments(state, projectId).filter((a) => a.roleId === SHARING_ROLE_IDS.owner);
}

/** Niveau le plus élevé d'un compte sur un projet par les rôles système, ou `null`. */
export function levelOf(state: AccessState, projectId: string, accountId: string): ProjectAccessLevel | null {
  let best: ProjectAccessLevel | null = null;
  for (const a of projectSystemAssignments(state, projectId)) {
    if (a.accountId !== accountId) continue;
    const level = levelOfRole(a.roleId)!;
    if (best === null || ORDER[level] > ORDER[best]) best = level;
  }
  return best;
}

/**
 * Niveau **montré** dans la liste du partage. Un compte qui tient « Partage : Suppression » sur ce projet (seule, avec la
 * Lecture ou avec la Modification) y figure en « Modification » : il y est donc visible et retirable (S3a-1b, relance 1, R1).
 * Limite jusqu'à S3a-2a (`profileShares`) : la liste dit « Modification » pour un compte qui supprime aussi.
 */
function shownLevel(state: AccessState, projectId: string, accountId: string): ProjectAccessLevel | null {
  const level = levelOf(state, projectId, accountId);
  if (level === 'owner') return level;
  const deletes = state.assignments.some((a) => a.accountId === accountId && a.roleId === DELETE_SHARING_ROLE_ID && a.scope.kind === 'project' && a.scope.projectId === projectId);
  return deletes ? 'write' : level;
}

export function sharesView(state: AccessState, projectId: string): ProjectSharesView {
  const byName = (a: AccessAccount, b: AccessAccount) => a.name.localeCompare(b.name, 'fr', { sensitivity: 'base' });
  const shares = state.accounts
    .map((account) => ({ account, level: shownLevel(state, projectId, account.id) }))
    .filter((x): x is { account: AccessAccount; level: ProjectAccessLevel } => x.level !== null)
    .sort((x, y) => ORDER[y.level] - ORDER[x.level] || byName(x.account, y.account))
    .map(({ account, level }) => ({ accountId: account.id, name: account.name, active: account.active, level }));
  const nameOf = (id: string) => state.accounts.find((a) => a.id === id)?.name ?? id;
  const held = new Set(shares.map((s) => s.accountId));
  const owner = shares.find((s) => s.level === 'owner');
  return {
    projectId,
    ownerId: owner?.accountId ?? null,
    shares,
    candidates: state.accounts
      .filter((a) => a.active && !held.has(a.id))
      .sort(byName)
      .map((a) => ({ accountId: a.id, name: a.name })),
    // Responsables (N+1) qui lisent ce projet par la hiérarchie : information seulement, rien à gérer ici (aucune ligne d'attribution).
    managerReaders: (state.derivedReads ?? [])
      .filter((d) => d.projectId === projectId)
      .map((d) => ({ accountId: d.accountId, name: nameOf(d.accountId), viaName: nameOf(d.viaAccountId) }))
      .sort((x, y) => x.name.localeCompare(y.name, 'fr', { sensitivity: 'base' })),
  };
}
