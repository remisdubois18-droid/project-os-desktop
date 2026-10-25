/**
 * Partage simple d'un projet (fiche P1a) : lectures pures sur l'état d'accès (propriétaire, niveau de chaque compte,
 * comptes à inviter). Les écritures (attribution, retrait, journal) restent dans `AccessService`, seule à écrire.
 */
import type { AccessAssignment, AccessAccount, ProjectAccessLevel, ProjectSharesView } from '../../../core/contracts/api/access';
import { SHARING_ROLE_IDS, levelOfRole, type AccessState } from '../../../core/access';

const ORDER: Record<ProjectAccessLevel, number> = { read: 0, write: 1, owner: 2 };

/** Attributions de rôles système portées par ce seul projet. */
export function projectSystemAssignments(state: AccessState, projectId: string): AccessAssignment[] {
  return state.assignments.filter((a) => a.scope.kind === 'project' && a.scope.projectId === projectId && levelOfRole(a.roleId) !== null);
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

export function sharesView(state: AccessState, projectId: string): ProjectSharesView {
  const byName = (a: AccessAccount, b: AccessAccount) => a.name.localeCompare(b.name, 'fr', { sensitivity: 'base' });
  const shares = state.accounts
    .map((account) => ({ account, level: levelOf(state, projectId, account.id) }))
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
