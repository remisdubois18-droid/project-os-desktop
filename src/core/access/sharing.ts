/**
 * Partage simple d'un projet (fiche P1a ; décisions RC-4, RC-16, RC-17) : trois rôles système à identifiants fixes —
 * Lecture, Modification, Propriétaire — posés sur le moteur de droits existant, sans montrer les cinq rôles. Logique
 * pure : identifiants, permissions et niveaux. Les rôles sont insérés par la migration `access.0003` (mêmes lignes sur
 * tous les postes, aucun identifiant tiré au sort, donc rien à rejouer).
 */
import { ACCESS_RUBRICS, type AccessAccount, type AccessAssignment, type AccessPermission, type AccessProfile, type AccessRole } from '../contracts/api/access';
import { ACCESS_GROUPS, DEFAULT_GROUP, type CapabilityRule } from './catalog';
import { selectorCovers } from './decision';
import { asGranted, canDelegate, type GrantedPermission } from './delegation';
import type { GridTypeDef } from './grid';
import { BASE_PROFILES, compileProfile, compileProfileWorkspace, mergeProfiles } from './profiles';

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

/**
 * Rôle système « Partage : Suppression » (droits simples, S3a-1a ; D-275, D-276) : identifiant et nom fixes ; ses droits sont
 * ceux du profil de base `BASE_PROFILES.delete`, jamais ceux de sa ligne. Volontairement **hors** de `SHARING_ROLE_IDS`,
 * `SHARING_ROLE_PERMISSIONS`, `SHARING_ROLE_NAMES`, `isSharingRole`, `levelOfRole`, `HeldLevel` et `ProjectAccessLevel`
 * (comme `CUSTOM_SHARING_ROLE_ID`) : la Suppression est un profil, pas un quatrième niveau de partage. La ligne est créée
 * par la migration de S3a-1b ; rien n'est branché ici.
 */
export const DELETE_SHARING_ROLE_ID = 'systeme-suppression';
export const DELETE_SHARING_ROLE_NAME = 'Partage : Suppression';

/**
 * Rôle système **verrouillé** : ni changé ni supprimé par `access.updateRole` et `access.deleteRole` (le service l'appellera
 * en S3a-1b). Les trois rôles de partage d'avant et « Partage : Suppression ». `isSharingRole` et son type ne changent pas.
 */
export function isLockedSystemRole(roleId: string): boolean {
  return isSharingRole(roleId) || roleId === DELETE_SHARING_ROLE_ID;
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

/* ------------------------------------------------------------------ Droits calculés d'un profil (S3a-1a ; D-275, D-276) */

/** Rôles système dont les droits sont un profil de base, **lu dans le code**, jamais dans leur ligne (S0-D6). */
const BASE_PROFILE_OF_SYSTEM_ROLE: Readonly<Record<string, keyof typeof BASE_PROFILES>> = {
  [SHARING_ROLE_IDS.read]: 'read',
  [SHARING_ROLE_IDS.write]: 'write',
  [DELETE_SHARING_ROLE_ID]: 'delete',
};

/**
 * Profil d'un rôle, tel que le calcul le lit :
 * - `systeme-lecture`, `systeme-modification`, `systeme-suppression` : leur profil de base, **quoi que porte la ligne**
 *   (colonne vide, illisible, permissions larges d'avant : même réponse) ;
 * - « Partage : Propriétaire » : `undefined`, toujours — il reste lu dans sa ligne, comme un rôle d'avant ;
 * - tout autre rôle : sa colonne `profile` — un réglage, `null` (enregistré mais illisible : n'accorde rien) ou
 *   `undefined` (rôle d'avant : ses `permissions` enregistrées font foi).
 *
 * Réponse autre que `undefined` : quand l'état porte `profileGrants`, **aucun lecteur ne lit `permissions`** de ce rôle.
 */
export function profileOfRole(role: Pick<AccessRole, 'id' | 'profile'>): AccessProfile | null | undefined {
  if (Object.hasOwn(BASE_PROFILE_OF_SYSTEM_ROLE, role.id)) return BASE_PROFILES[BASE_PROFILE_OF_SYSTEM_ROLE[role.id]!];
  if (role.id === SHARING_ROLE_IDS.owner) return undefined;
  return role.profile;
}

/** Un projet de l'espace et les types de **sa** méthode (ce que lit le service par `projects.methodOf`). */
export interface ProfileProject {
  id: string;
  types: readonly GridTypeDef[];
}

/**
 * Droits calculés d'une attribution dont le rôle porte un profil lisible, sur **un** projet (`projectId`) ou hors des
 * projets (`projectId: null`, attribution d'espace seulement). Jamais enregistrés. Les permissions sont celles du calcul :
 * sélecteurs « capacité », sans règle, de portée « projet » ou « type » de ce projet, ou « espace » quand `projectId` est nul.
 */
export interface ProfileGrant {
  accountId: string;
  /** L'attribution et le rôle qui expliquent ces permissions (raisons de la décision). */
  assignmentId: string;
  roleId: string;
  roleName: string;
  projectId: string | null;
  permissions: readonly AccessPermission[];
}

interface ProfileSource {
  assignmentId: string;
  roleId: string;
  roleName: string;
  profile: AccessProfile;
}

/**
 * **Le** calcul des droits simples (une seule implémentation, CH-12) : pour chaque compte, par projet, ses profils sont
 * fusionnés (`mergeProfiles` : le plus large par rubrique) puis calculés avec les types de la méthode **de ce projet**
 * (`compileProfile`). Fonction pure ; rend le champ `profileGrants` de l'état de décision, lu par `grantsFor`,
 * `heldPermissions` et `derivedReads`.
 *
 * - Attribution limitée à un projet : le profil compte sur ce projet seulement.
 * - Attribution d'espace : `compileProfileWorkspace` (hors des projets) **et** le profil sur **chaque** projet de
 *   `projects`, fusionné avec les profils du compte sur ce projet. Un projet créé plus tard y entre au calcul suivant.
 * - Profil illisible (`null`, ou refusé par le schéma), rôle introuvable, compte inconnu : rien, pas même la Lecture.
 * - Rôle d'avant et « Partage : Propriétaire » : aucune entrée ici ; leurs `permissions` enregistrées restent lues.
 * - Projet absent de `projects` (types inconnus) : calculé sans aucun type — jamais plus que la Lecture et les gestes
 *   ouverts sur le projet entier.
 *
 * Chaque permission est rangée sous l'attribution dont le profil la donne **à lui seul** ; une permission qui ne naît que
 * de la fusion (« toutes les rubriques ») est rangée sous chacune des attributions fusionnées.
 *
 * **Jamais périmé** : rien n'est gardé d'un appel à l'autre (la mémoire ci-dessous vit le temps d'un appel). L'appelant
 * refait le calcul à chaque état qu'il construit, avec les types du moment (S3a-1b).
 */
export function profileGrants(
  accounts: readonly Pick<AccessAccount, 'id'>[],
  roles: readonly Pick<AccessRole, 'id' | 'name' | 'profile'>[],
  assignments: readonly AccessAssignment[],
  projects: readonly ProfileProject[],
): ProfileGrant[] {
  const known = new Set(accounts.map((a) => a.id));
  const roleById = new Map(roles.map((r) => [r.id, r]));
  const typesOf = new Map(projects.map((p) => [p.id, p.types]));

  const byAccount = new Map<string, { workspace: ProfileSource[]; projects: Map<string, ProfileSource[]> }>();
  for (const a of assignments) {
    if (!known.has(a.accountId)) continue;
    const role = roleById.get(a.roleId);
    if (!role) continue;
    const stored = profileOfRole(role);
    if (stored === undefined) continue;
    // Passage par le schéma du contrat : illisible → `null` → aucune entrée.
    const profile = mergeProfiles([stored]);
    if (!profile) continue;
    const held = byAccount.get(a.accountId) ?? byAccount.set(a.accountId, { workspace: [], projects: new Map() }).get(a.accountId)!;
    const source: ProfileSource = { assignmentId: a.id, roleId: role.id, roleName: role.name, profile };
    if (a.scope.kind === 'workspace') held.workspace.push(source);
    else (held.projects.get(a.scope.projectId) ?? held.projects.set(a.scope.projectId, []).get(a.scope.projectId)!).push(source);
  }

  const memo = new Map<string, AccessPermission[]>();
  const compiled = (profile: AccessProfile | null, projectId: string | null): AccessPermission[] => {
    if (!profile) return [];
    const key = `${projectId ?? ''}\u0000${projectId === null ? 'espace' : 'projet'}\u0000${ACCESS_RUBRICS.map((r) => profile.cells[r] ?? '-').join(',')}`;
    let out = memo.get(key);
    if (out === undefined) memo.set(key, (out = projectId === null ? compileProfileWorkspace(profile) : compileProfile(profile, projectId, typesOf.get(projectId) ?? [])));
    return out;
  };

  const out: ProfileGrant[] = [];
  const emit = (accountId: string, projectId: string | null, sources: readonly ProfileSource[]) => {
    if (sources.length === 0) return;
    const merged = compiled(mergeProfiles(sources.map((s) => s.profile)), projectId);
    const entry = (s: ProfileSource, permissions: readonly AccessPermission[]): ProfileGrant => ({ accountId, assignmentId: s.assignmentId, roleId: s.roleId, roleName: s.roleName, projectId, permissions });
    if (sources.length === 1) {
      out.push(entry(sources[0]!, merged));
      return;
    }
    const alone = sources.map((s) => new Set(compiled(s.profile, projectId).map((p) => JSON.stringify(p))));
    const lists: AccessPermission[][] = sources.map(() => []);
    for (const permission of merged) {
      const key = JSON.stringify(permission);
      const givers = lists.filter((_, i) => alone[i]!.has(key));
      for (const list of givers.length > 0 ? givers : lists) list.push(permission);
    }
    sources.forEach((s, i) => out.push(entry(s, lists[i]!)));
  };

  for (const [accountId, held] of byAccount) {
    emit(accountId, null, held.workspace);
    const projectIds = held.workspace.length > 0 ? [...new Set([...projects.map((p) => p.id), ...held.projects.keys()])] : [...held.projects.keys()];
    for (const projectId of projectIds) emit(accountId, projectId, [...held.workspace, ...(held.projects.get(projectId) ?? [])]);
  }
  return out;
}

/* ------------------------------------------------------------ Responsable (N+1), lecture seule (fiche P1b ; RC-21, RC-23) */

/**
 * Lecture dérivée du N+1 : **calculée à la décision**, jamais enregistrée. Un responsable lit (lecture seule) tout projet
 * sur lequel un de ses subordonnés — direct ou indirect — a une attribution limitée à ce projet **dont le rôle couvre
 * `MANAGER_READ_PERMISSIONS`** (étape 1c, D-274, D-267 : le N+1 ne lit jamais plus que son subordonné). Aucune ligne n'est
 * écrite dans `access_assignments` : rien à retirer à la main, rien à rejouer, et retirer le lien hiérarchique, l'accès du
 * subordonné ou une lecture de son rôle retire la lecture dans la même transaction (l'état est relu après chaque écriture).
 */
export interface DerivedRead {
  /** Le responsable (N+1) qui lit. */
  accountId: string;
  projectId: string;
  /** Un subordonné (direct ou non) dont l'attribution fait de ce projet un projet de l'équipe. */
  viaAccountId: string;
  /**
   * Lecture née **seulement de profils** (S3a-1a) : ce que le responsable lit — les lectures de `MANAGER_READ_PERMISSIONS`
   * que les profils de ses subordonnés donnent sur ce projet (union entre subordonnés), jamais plus. **Absent** : lecture
   * née d'un rôle d'avant couvrant ou du Propriétaire — tout `MANAGER_READ_PERMISSIONS`, comme avant les profils.
   */
  permissions?: readonly AccessPermission[] | undefined;
}

/** Rôle fictif d'explication des lectures dérivées (jamais stocké, jamais attribuable). */
export const MANAGER_READ_ROLE_ID = 'derive-n-plus-un';
export const MANAGER_READ_ROLE_NAME = 'Responsable (N+1) : lecture seule';

/**
 * Permissions des lectures dérivées (étape 1c, D-274) : la lecture de **chaque groupe du catalogue sauf l'assistant**
 * (`providers` : aperçu, historique des demandes et des questions, marques de remplissage), c'est-à-dire Lecture sans le
 * groupe `providers` — ce que lisent aussi les préréglages Contributeur, Valideur et Observateur. Jamais d'écriture ni
 * d'administration. Le groupe « sans précision » (`default`) est écarté : il ne couvre aucune lecture (la règle par défaut
 * est une écriture) et, demandé tel quel, aucun rôle de lecture ne le couvrirait. Un groupe ajouté plus tard est repris.
 */
export const MANAGER_READ_PERMISSIONS: readonly AccessPermission[] = ACCESS_GROUPS.filter((g) => g.key !== DEFAULT_GROUP && g.key !== 'providers').map(
  (g): AccessPermission => ({ grant: { kind: 'group', group: g.key, nature: 'read' }, scope: WS }),
);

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

/** Aucun objet n'est consulté : la portée voulue est toujours le projet entier (`scopeContains` ne lit un objet que pour une portée « objet » ou « type » voulue). */
const NO_ITEM = { item: () => null };

/**
 * Le rôle d'une attribution limitée au projet couvre-t-il, **à lui seul**, chaque permission du N+1 sur ce projet ? Même
 * comparaison que « pas d'élévation » (`canDelegate` sur les permissions du rôle passées par `asGranted`) : une portée
 * « type », « objet » ou d'un autre projet, une règle (« @moi »), une capacité isolée (« Lire un projet » seul) ne couvrent pas.
 * Les rôles ne sont jamais reconnus par leur identifiant : seules les permissions décident.
 */
function roleCoversManagerRead(role: Pick<AccessRole, 'permissions'>, scope: { kind: 'project'; projectId: string }, rules: Map<string, CapabilityRule>): boolean {
  const held = role.permissions.map((p) => asGranted(p, scope)).filter((g): g is GrantedPermission => g !== null);
  return MANAGER_READ_PERMISSIONS.every((p) => {
    const wanted = asGranted(p, scope);
    return wanted !== null && canDelegate(held, wanted, rules, NO_ITEM, (id) => id).ok;
  });
}

/**
 * Lectures dérivées de tout l'espace : une entrée par (responsable, projet), avec un subordonné témoin. Règle de l'étape 1c
 * (D-274 ; demande 3 de G-0, D-267) : une attribution limitée à un projet ne compte que si **son** rôle couvre
 * `MANAGER_READ_PERMISSIONS` (Propriétaire, Lecture, Modification, préréglages Responsable de projet, Contributeur,
 * Valideur, Observateur, Administrateur, ou un rôle libre qui contient ces lectures). Chaque attribution est jugée seule :
 * deux rôles qui ensemble couvriraient n'en font naître aucune. Rôle introuvable, accès personnalisé (rôle système sans
 * permission enregistrée, conception § 3.5 C8) : aucune. Une attribution d'espace n'en donne aucune (inchangé).
 * `rules` : le catalogue (`ACCESS_RULES`), fourni par l'appelant, jamais importé ici. L'import `sharing.ts` →
 * `delegation.ts` ferme un cycle déjà présent dans l'autre sens : toléré, car rien n'est lu au chargement des modules,
 * seulement dans les fonctions.
 *
 * `grants` (S3a-1a) : les droits calculés des profils (`profileGrants`). **Absent** : tout ce qui précède, à l'identique.
 * **Présent** : un rôle qui porte un profil (les trois rôles système à profil compris) n'est **jamais** jugé sur ses
 * `permissions` enregistrées ; son attribution limitée à un projet fait naître la lecture si elle figure dans `grants`
 * pour ce projet (profil lisible), et pas sinon (profil illisible). Le responsable lit alors `MANAGER_READ_PERMISSIONS` **∩**
 * les lectures calculées du subordonné sur ce projet (tous ses profils fusionnés) : la lecture dérivée les porte
 * (`permissions`). Plusieurs subordonnés sur un projet : l'**union** de ce que chacun fait naître, jamais le premier
 * trouvé ; si l'un d'eux tient un rôle d'avant couvrant ou est propriétaire : tout `MANAGER_READ_PERMISSIONS` (aucune
 * `permissions` portée). Le témoin (`viaAccountId`) reste le premier subordonné trouvé.
 */
export function derivedReads(
  accounts: readonly Hierarchy[],
  assignments: readonly AccessAssignment[],
  roles: readonly Pick<AccessRole, 'id' | 'permissions' | 'profile'>[],
  rules: Map<string, CapabilityRule>,
  grants?: readonly ProfileGrant[] | undefined,
): DerivedRead[] {
  const roleById = new Map(roles.map((r) => [r.id, r]));
  const bornOfProfile = new Set((grants ?? []).filter((g) => g.projectId !== null).map((g) => `${g.assignmentId}\u0000${g.projectId}`));
  // Un rôle dont toutes les permissions sont d'espace donne le même verdict sur tout projet : jugé une fois.
  const verdicts = new Map<string, boolean>();
  const counts = (roleId: string, projectId: string): boolean => {
    const role = roleById.get(roleId);
    if (!role) return false;
    // Rôle d'avant ou Propriétaire seulement quand `grants` est fourni (un rôle à profil ne passe jamais ici).
    const key = role.permissions.every((p) => p.scope.kind === 'workspace') ? roleId : `${roleId}\u0000${projectId}`;
    let ok = verdicts.get(key);
    if (ok === undefined) verdicts.set(key, (ok = roleCoversManagerRead(role, { kind: 'project', projectId }, rules)));
    return ok;
  };
  /** Par subordonné et par projet : `true`, né d'un rôle d'avant couvrant ou du Propriétaire (tout) ; `false`, né de profils seulement. */
  const projectsOf = new Map<string, Map<string, boolean>>();
  for (const a of assignments) {
    if (a.scope.kind !== 'project') continue;
    const projectId = a.scope.projectId;
    const role = roleById.get(a.roleId);
    const byProfile = grants !== undefined && role !== undefined && profileOfRole(role) !== undefined;
    if (byProfile ? !bornOfProfile.has(`${a.id}\u0000${projectId}`) : !counts(a.roleId, projectId)) continue;
    const held = projectsOf.get(a.accountId) ?? projectsOf.set(a.accountId, new Map()).get(a.accountId)!;
    held.set(projectId, !byProfile || held.get(projectId) === true);
  }
  /** Lectures calculées d'un subordonné sur un projet, réduites à celles que couvre `MANAGER_READ_PERMISSIONS`. */
  const managerReadsOf = (accountId: string, projectId: string): AccessPermission[] =>
    (grants ?? [])
      .filter((g) => g.accountId === accountId && g.projectId === projectId)
      .flatMap((g) => g.permissions)
      .filter((p) => {
        const rule = p.grant.kind === 'capability' && !p.rule ? rules.get(p.grant.method) : undefined;
        return rule !== undefined && MANAGER_READ_PERMISSIONS.some((m) => selectorCovers(m.grant, rule));
      });
  const out: DerivedRead[] = [];
  for (const manager of accounts) {
    const seen = new Map<string, { via: string; whole: boolean; profiled: string[] }>();
    for (const sub of subordinatesOf(accounts, manager.id)) {
      for (const [projectId, whole] of projectsOf.get(sub) ?? []) {
        const entry = seen.get(projectId) ?? seen.set(projectId, { via: sub, whole: false, profiled: [] }).get(projectId)!;
        if (whole) entry.whole = true;
        else entry.profiled.push(sub);
      }
    }
    for (const [projectId, entry] of seen) {
      if (entry.whole) {
        out.push({ accountId: manager.id, projectId, viaAccountId: entry.via });
        continue;
      }
      // Union entre subordonnés, sans doublon, dans un ordre qui ne dépend ni de l'ordre des comptes ni de celui des attributions.
      const union = new Map<string, AccessPermission>();
      for (const sub of entry.profiled) for (const p of managerReadsOf(sub, projectId)) union.set(JSON.stringify(p), p);
      const permissions = [...union.keys()].sort().map((key) => union.get(key)!);
      out.push({ accountId: manager.id, projectId, viaAccountId: entry.via, permissions });
    }
  }
  return out;
}
