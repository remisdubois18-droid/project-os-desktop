/**
 * Partage simple d'un projet (fiche P1a) : lectures pures sur l'état d'accès (propriétaire, niveau de chaque compte,
 * comptes à inviter). Les écritures (attribution, retrait, journal) restent dans `AccessService`, seule à écrire.
 */
import type { AccessAssignment, AccessProfile, AccessRole, ProjectAccessLevel, ProjectProfileShareEntry, ProjectSharesView } from '../../../core/contracts/api/access';
import { DELETE_SHARING_ROLE_ID, SHARING_ROLE_IDS, levelOfRole, profileOfRole, type AccessState } from '../../../core/access';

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

/** Ordre des profils de base dans les listes ; tout autre profil vient après, par nom. */
const BASE_PROFILE_ORDER: readonly string[] = [SHARING_ROLE_IDS.read, SHARING_ROLE_IDS.write, DELETE_SHARING_ROLE_ID];
const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name, 'fr', { sensitivity: 'base' });

/** Rôles à profil **lisible**, profils de base d'abord (Lecture, Modification, Suppression), puis les autres par nom. */
export function readableProfileRoles(state: AccessState): { role: AccessRole; profile: AccessProfile }[] {
  const out: { role: AccessRole; profile: AccessProfile }[] = [];
  for (const role of state.roles) {
    const profile = profileOfRole(role);
    if (profile) out.push({ role, profile });
  }
  const rank = (id: string) => (BASE_PROFILE_ORDER.includes(id) ? BASE_PROFILE_ORDER.indexOf(id) : BASE_PROFILE_ORDER.length);
  return out.sort((x, y) => rank(x.role.id) - rank(y.role.id) || byName(x.role, y.role) || x.role.id.localeCompare(y.role.id));
}

/**
 * Profils d'un compte **montrés** dans `profileShares` (S3a-2a, point 3) : dès qu'il tient sur ce projet un profil lisible
 * autre que la Lecture et la Modification de base (« Partage : Suppression » ou un profil ordinaire), il figure là **au lieu**
 * de figurer dans `shares` — une ligne par profil tenu, la Modification de base comprise s'il la tient aussi (rien n'est
 * caché), la Lecture jamais (tout profil la comprend). Liste vide : le compte relève de `shares` (Lecture ou Modification
 * seules) ou n'a pas d'accès. Un profil illisible n'accorde rien et ne figure nulle part. Plusieurs lignes n'arrivent que
 * par `access.assign` : `access.shareProject` remplace (point 2).
 */
function shownProfiles(state: AccessState, readable: readonly { role: AccessRole; profile: AccessProfile }[], projectId: string, accountId: string): { role: AccessRole; profile: AccessProfile }[] {
  const held = new Set(projectShareAssignments(state, projectId, accountId).map((a) => a.roleId));
  const mine = readable.filter((x) => held.has(x.role.id) && x.role.id !== SHARING_ROLE_IDS.read);
  return mine.some((x) => x.role.id !== SHARING_ROLE_IDS.write) ? mine : [];
}

export function sharesView(state: AccessState, projectId: string): ProjectSharesView {
  const readable = readableProfileRoles(state);
  const rows = state.accounts.map((account) => {
    const level = levelOf(state, projectId, account.id);
    // Le propriétaire ne figure jamais dans `profileShares`, quoi qu'il tienne d'autre sur son projet.
    const profiles = level === 'owner' ? [] : shownProfiles(state, readable, projectId, account.id);
    return { account, level: profiles.length > 0 ? null : level, profiles };
  });
  const shares = rows
    .filter((x): x is typeof x & { level: ProjectAccessLevel } => x.level !== null)
    .sort((x, y) => ORDER[y.level] - ORDER[x.level] || byName(x.account, y.account))
    .map(({ account, level }) => ({ accountId: account.id, name: account.name, active: account.active, level }));
  const profileShares: ProjectProfileShareEntry[] = rows
    .filter((x) => x.profiles.length > 0)
    .sort((x, y) => byName(x.account, y.account) || x.account.id.localeCompare(y.account.id))
    .flatMap(({ account, profiles }) => profiles.map(({ role, profile }) => ({ accountId: account.id, name: account.name, active: account.active, profileId: role.id, profileName: role.name, profile })));
  const nameOf = (id: string) => state.accounts.find((a) => a.id === id)?.name ?? id;
  const held = new Set([...shares.map((s) => s.accountId), ...profileShares.map((s) => s.accountId)]);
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
    profileShares,
  };
}
