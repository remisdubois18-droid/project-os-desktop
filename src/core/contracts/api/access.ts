/**
 * CONTRAT DE MODULE « access » — responsable : Chantier K — Collaboration (UC-36 comptes, rôles et permissions ;
 * préparation d'UC-42). Les méthodes de ce module sont préfixées par `access.`. Seul le responsable du module modifie
 * ce fichier. Décision R-21 : rôles et permissions personnalisables, catalogue de capacités, refus par défaut.
 * Résolution RC-03 : le catalogue est déduit de toutes les méthodes de l'API ; les précisions sont dans
 * `src/core/access/**`.
 *
 * Modèle (ADR proposées dans `docs/chantiers/K-collaboration.md`) :
 * - **capacité** = une méthode d'API ; **sélecteur** = une capacité, un groupe, une nature ou toutes ;
 * - **permission** = sélecteur × portée (espace, projet, type d'objet, objet) × règle facultative (condition) ;
 * - **rôle** = ensemble nommé de permissions, créé, copié d'un préréglage, modifié ou supprimé par l'utilisateur ;
 * - **attribution** = compte × rôle × portée (espace ou projet) ; permissions effectives = union des attributions.
 *
 * Limite écrite : en l'absence de point de synchronisation (lot C3), le contrôle est local : il guide et trace, il ne
 * protège pas contre une personne qui accède directement aux fichiers de l'espace.
 */
import { z } from 'zod';
import type { Condition } from '../method';
import { ConditionSchema } from '../method';
import { idSchema, noParams, revSchema, type ModuleApi } from './common';

/* ------------------------------------------------------------------ Modèle */

export const ACCESS_NATURES = ['read', 'write', 'admin'] as const;
/** Nature d'une capacité : lecture, écriture, administration (précision de K ; règle par défaut : écriture). */
export type AccessNature = (typeof ACCESS_NATURES)[number];

/** Portée d'une permission. `type` : clé d'un type d'objet de la méthode du projet, éventuellement limitée à un projet. */
export type AccessScope =
  | { kind: 'workspace' }
  | { kind: 'project'; projectId: string }
  | { kind: 'type'; typeKey: string; projectId?: string | undefined }
  | { kind: 'object'; objectId: string };

/** Portée d'une attribution : tout l'espace ou un projet. */
export type AssignmentScope = { kind: 'workspace' } | { kind: 'project'; projectId: string };

/**
 * Ce qu'un poste reçoit d'un projet pour le compte qui synchronise (R-48, ADR-K11 v4 §A.1, §C, §E ; lot L0, calculé au
 * lot L3) : `entire` (lecture de tout le projet, sans règle, de portée espace ou projet : projet entier, rejeu) ;
 * `partial` (lecture par type, par objet ou sous règle : copies des seuls objets lisibles, **lecture seule**, Q-10 (ii),
 * Q-11 ; ses permissions d'écriture ne servent pas d'un poste à l'autre) ; `guest` (aucune lecture, invité à au moins une
 * réunion du projet : copies de ces réunions) ; `none`. Affiché comme conséquence à l'écran des droits.
 */
export const PROJECT_REACHES = ['entire', 'partial', 'guest', 'none'] as const;
export type ProjectReach = (typeof PROJECT_REACHES)[number];

/**
 * Réception d'un projet sur le poste d'un compte, montrée dans l'aperçu d'accès (R-48, lot L3). Un projet absent de
 * la liste du compte (masqué, même règle que « (projet non visible) ») n'y figure avec son identifiant ni son nom
 * que s'il y recevrait quelque chose : `projectId` `null` et `projectName` « (projet non visible) » alors.
 */
export interface ProjectReachEntry {
  /** Identifiant du projet ; `null` pour un projet masqué (jamais d'identifiant d'un projet non visible). */
  projectId: string | null;
  /** Nom du projet, ou « (projet non visible) » pour un projet masqué. */
  projectName: string;
  reach: ProjectReach;
}

/**
 * Ce qu'une permission accorde : une capacité (méthode), un groupe de capacités précisées, toutes les capacités
 * précisées d'une nature, ou toutes les capacités (y compris celles ajoutées plus tard). Une méthode sous la règle par
 * défaut (sans précision) n'est accordée que par son nom, par le groupe `default` ou par `all` (RC-03).
 */
export type CapabilitySelector =
  | { kind: 'capability'; method: string }
  | { kind: 'group'; group: string; nature?: AccessNature | undefined }
  | { kind: 'nature'; nature: AccessNature }
  | { kind: 'all' };

export interface AccessPermission {
  grant: CapabilitySelector;
  scope: AccessScope;
  /**
   * Règle explicite facultative : condition sur l'objet visé (langage des conditions des méthodes). La valeur
   * `@moi` désigne le nom du compte courant. Sans objet visé, une permission à règle ne s'applique pas.
   */
  rule?: Condition | null | undefined;
}

export interface AccessAccount {
  id: string;
  name: string;
  /** Faux : compte désactivé, ne peut plus être choisi ; ses attributions sont conservées. */
  active: boolean;
  note: string;
  /** Responsable (N+1) : compte qui lit, en lecture seule, les projets de son équipe ; `null` ou absent : aucun. Renseigné par l'administrateur. */
  managerId?: string | null | undefined;
  createdAt: string;
  createdBy: string;
  rev: number;
}

export interface AccessRole {
  id: string;
  name: string;
  description: string;
  permissions: AccessPermission[];
  /** Préréglage d'origine, s'il a été copié d'un préréglage (information seulement). */
  fromPreset: string | null;
  /**
   * Réglage d'un **profil** (S1, D-275) : présent, ce rôle est un profil et `permissions` est vide — les droits sont calculés
   * à chaque lecture de l'état à partir de ce réglage, jamais enregistrés. Absent : rôle d'avant les profils. `null` : profil
   * **enregistré mais illisible** ; le rôle n'accorde **rien** et ses `permissions` enregistrées sont **ignorées**. Dès que la
   * colonne `profile` est remplie, `permissions` ne compte jamais.
   */
  profile?: AccessProfile | null | undefined;
  createdAt: string;
  rev: number;
}

export interface AccessAssignment {
  id: string;
  accountId: string;
  roleId: string;
  scope: AssignmentScope;
  createdAt: string;
  createdBy: string;
  /**
   * Grille d'un **accès personnalisé** à un projet (G0, D-274 (1)) : présente seulement sur l'attribution du rôle système
   * « Partage : Personnalisé », de portée projet ; absente ou `null` partout ailleurs. Elle n'est jamais développée en
   * permissions enregistrées : la décision la compile à chaque lecture de l'état (tranche G1b).
   */
  grid?: AccessGrid | null | undefined;
}

/** Préréglage : aide seulement, copié dans un rôle modifiable ; jamais appliqué tel quel. */
export interface AccessPreset {
  key: string;
  name: string;
  description: string;
  permissions: AccessPermission[];
}

/** Entrée du catalogue des capacités, déduit de toutes les méthodes de l'API (RC-03). */
export interface CapabilityEntry {
  method: string;
  /** Module qui déclare la méthode (clé de `API_MODULE_PARAMS`). */
  module: string;
  label: string;
  nature: AccessNature;
  group: string;
  groupLabel: string;
  /** Comment la portée est déterminée à partir des paramètres (texte lisible). */
  scopeText: string;
  /** `precise` : précisée par K ; `default` : règle par défaut (espace, écriture, permission explicite) ; `always` : toujours permise. */
  status: 'precise' | 'default' | 'always';
  /** Motif, pour une capacité toujours permise. */
  alwaysReason?: string | undefined;
}

export interface AccessGroup {
  key: string;
  label: string;
}

/** Pourquoi une capacité est accordée : l'attribution, le rôle et la permission qui l'accordent. */
export interface AccessGrantReason {
  assignmentId: string;
  roleId: string;
  roleName: string;
  permissionIndex: number;
  /** Portée effective (intersection de la portée de l'attribution et de celle de la permission), en clair. */
  scopeText: string;
  ruleText: string | null;
}

export interface EffectiveCapability {
  method: string;
  label: string;
  nature: AccessNature;
  group: string;
  status: CapabilityEntry['status'];
  /** `always` : toujours permise ; `granted` : accordée pour la cible demandée ; `partial` : accordée ailleurs seulement ; `denied`. */
  decision: 'always' | 'granted' | 'partial' | 'denied';
  reasons: AccessGrantReason[];
  explanation: string;
}

export interface EffectivePermissions {
  account: { id: string; name: string; active: boolean } | null;
  /** Cible de l'aperçu : tout l'espace ou un projet. */
  target: { kind: 'workspace' } | { kind: 'project'; projectId: string; projectName: string };
  capabilities: EffectiveCapability[];
  counts: { always: number; granted: number; partial: number; denied: number };
  /** Règles et limites du contrôle à lire avec l'aperçu (élévation de privilèges, listes, fichiers, écritures indirectes). */
  notices: string[];
  /**
   * Conséquences propres à ce compte (M2R2-K-6, mission 3 point 5) : projets où il a des droits sans les voir dans sa
   * liste (refus « (projet non visible) »), permissions limitées à un objet ou à un type qui ne suffisent pas à
   * l'extraction des actions (M2R3-K-1). Vide en mode individuel. Aucun nom de projet (nombres seulement).
   */
  consequences: string[];
  /**
   * Ce que le poste de ce compte recevra de chaque projet de l'espace (R-48, lot L3 ; `ProjectReach`, calcul
   * `projectReach` du module `access` — même code au point) : une ligne par projet. Un projet masqué qui ne serait
   * pas reçu (`none`) n'y figure pas ; un projet masqué reçu en partie ou en invité garde nom et identifiant masqués.
   * Vide hors mode équipe ou sans compte. `guest` reste inatteignable tant que le module des réunions ne fournit pas
   * le port `guestsOf` (lot L4) — les invitations y seront alors listées ici (« Membres et rôles »).
   */
  reach: ProjectReachEntry[];
}

/**
 * Niveau d'accès d'un compte sur un projet (partage simple, P1a). `write` : « Modification **sans** Suppression » (D-276,
 * réponse 2). La Suppression n'est pas un quatrième niveau : c'est un profil (rôle système « Partage : Suppression »),
 * montré dans `ProjectSharesView.profileShares` (S3a-2a).
 */
export type ProjectAccessLevel = 'read' | 'write' | 'owner';

export interface ProjectShareEntry {
  accountId: string;
  name: string;
  /** Faux : compte désactivé (son accès est conservé mais il ne peut plus agir). */
  active: boolean;
  level: ProjectAccessLevel;
}

/** Liste des accès d'un projet, avec de quoi choisir une personne sans droit d'administration des comptes. */
export interface ProjectSharesView {
  projectId: string;
  /** Propriétaire du projet (jamais absent dans un espace d'équipe ; `null` seulement si la liste est inconnue). */
  ownerId: string | null;
  shares: ProjectShareEntry[];
  /** Comptes actifs qui n'ont pas encore d'accès à ce projet (choix des personnes à inviter). */
  candidates: { accountId: string; name: string }[];
  /** Responsables (N+1) qui lisent ce projet en lecture seule parce qu'un membre de leur équipe y a accès (rien à gérer ici). */
  managerReaders: { accountId: string; name: string; viaName: string }[];
  /**
   * Accès personnalisés du projet (G0, D-274 (1)) : un compte y figure **au lieu** de figurer dans `shares` ; jamais le
   * propriétaire. Absent tant que la tranche G1b n'est pas livrée (aucun accès personnalisé ne peut alors exister).
   */
  gridShares?: ProjectGridShareEntry[] | undefined;
  /**
   * Profils donnés sur le projet (S1, D-275) : un compte y figure **au lieu** de figurer dans `shares` ; jamais le
   * propriétaire. Servi depuis S3a-2a (liste vide : aucun profil donné). Un compte qui tient plusieurs profils sur le projet
   * (posés par `access.assign`) y a une ligne par profil ; la Lecture, comprise dans tout profil, n'y est pas répétée.
   */
  profileShares?: ProjectProfileShareEntry[] | undefined;
  /**
   * Profils que **ce compte** peut donner sur ce projet (les trois de base et les exemples compris), servis par
   * `access.projectShares` : jamais plus que ce qu'il a lui-même (« pas d'élévation »). Servi depuis S3a-2a ; un profil
   * illisible n'y figure jamais.
   */
  profiles?: { profileId: string; profileName: string; profile: AccessProfile }[] | undefined;
}

/* ------------------------------------------------- Droits simples d'un projet (S1 ; D-275) */
/*
 * Décision du propriétaire du 2026-12-01 (D-275) : trois droits — Lecture, Modification, Suppression. La Lecture porte sur un
 * projet entier ; Modification et Suppression se donnent rubrique par rubrique ; dans une rubrique, Suppression comprend
 * Modification, qui comprend Lecture. Un **profil** est un réglage nommé (un choix par rubrique) donné à des comptes ; le
 * changer change les droits de tous ceux qui l'ont. Ce contrat ne porte que cela. La grille fine (G0, plus bas) est arrêtée :
 * rien ne la branche ; son texte reste jusqu'à la tranche de retrait.
 */

/** Les trois droits, du plus étroit au plus large. Chacun comprend les précédents. */
export const ACCESS_RIGHTS = ['read', 'edit', 'delete'] as const;
export type AccessRight = (typeof ACCESS_RIGHTS)[number];

/** Vrai si `right` vaut au moins `wanted` dans l'ordre Lecture < Modification < Suppression. */
export function accessRightAtLeast(right: AccessRight, wanted: AccessRight): boolean {
  return ACCESS_RIGHTS.indexOf(right) >= ACCESS_RIGHTS.indexOf(wanted);
}

/**
 * Les neuf rubriques d'un projet, dans l'ordre d'affichage. Libellés, types d'éléments rattachés et méthodes couvertes :
 * `src/core/access/` (tranche du noyau). Une rubrique se donne en entier.
 */
export const ACCESS_RUBRICS = ['pilotage', 'taches', 'risques', 'decisions', 'budget', 'temps', 'reunions', 'documents', 'autres'] as const;
export type AccessRubricKey = (typeof ACCESS_RUBRICS)[number];

/** Ce qu'une case d'un profil peut porter : Modification ou Suppression. Une case absente vaut Lecture. */
export const ACCESS_PROFILE_CELL_RIGHTS = ['edit', 'delete'] as const;
export type AccessProfileCellRight = (typeof ACCESS_PROFILE_CELL_RIGHTS)[number];

export const ACCESS_PROFILE_FORMAT = 'project-os/access-profile';
export const ACCESS_PROFILE_VERSION = 1;

/** Réglage d'un profil : un droit par rubrique. Une rubrique absente reste en Lecture ; un profil sans case est « Lecture ». */
export interface AccessProfile {
  format: typeof ACCESS_PROFILE_FORMAT;
  version: typeof ACCESS_PROFILE_VERSION;
  cells: Partial<Record<AccessRubricKey, AccessProfileCellRight>>;
}

/** Droit d'une rubrique dans un profil : la case, sinon Lecture. */
export function accessProfileRight(profile: AccessProfile, rubric: AccessRubricKey): AccessRight {
  return profile.cells[rubric] ?? 'read';
}

/** Schéma d'écriture d'un profil, strict : autre format, autre version, propriété ou rubrique inconnue, droit hors liste — refusés. */
export const accessProfileSchema: z.ZodType<AccessProfile> = z
  .unknown()
  .superRefine((raw, ctx) => {
    const cells = raw !== null && typeof raw === 'object' ? (raw as { cells?: unknown }).cells : undefined;
    if (cells === null || typeof cells !== 'object' || Array.isArray(cells)) return;
    for (const rubric of Object.keys(cells)) {
      if (!(ACCESS_RUBRICS as readonly string[]).includes(rubric)) ctx.addIssue({ code: 'custom', path: ['cells', rubric], message: `Rubrique inconnue du profil : « ${rubric} ».` });
    }
  })
  .pipe(
    z.strictObject({
      format: z.literal(ACCESS_PROFILE_FORMAT),
      version: z.literal(ACCESS_PROFILE_VERSION),
      cells: z.partialRecord(z.enum(ACCESS_RUBRICS), z.enum(ACCESS_PROFILE_CELL_RIGHTS)),
    }),
  );

/**
 * Règle de lecture d'un profil enregistré (colonne `access_roles.profile`, texte JSON ; tranche du stockage) : tout ce que
 * `accessProfileSchema` refuse — texte illisible, autre version, rubrique ou droit écrits par une version plus récente — rend
 * `null`. Un profil `null` n'accorde **rien**, pas même la Lecture : jamais plus de droits pour un poste ou un point qui ne
 * le comprend pas. Colonne vide (`NULL`) : rôle d'avant, `profile` reste **absent** ; cette fonction n'est appelée que sur
 * une colonne remplie.
 */
export function parseStoredAccessProfile(value: string): AccessProfile | null {
  let raw: unknown;
  try {
    raw = JSON.parse(value);
  } catch {
    return null;
  }
  const parsed = accessProfileSchema.safeParse(raw);
  return parsed.success ? parsed.data : null;
}

/** Profil donné à un compte sur un projet, tel que la liste des accès le montre. */
export interface ProjectProfileShareEntry {
  accountId: string;
  name: string;
  /** Faux : compte désactivé (son accès est conservé mais il ne peut plus agir). */
  active: boolean;
  /** Rôle qui porte le profil (`AccessRole.profile`), et son nom. */
  profileId: string;
  profileName: string;
  profile: AccessProfile;
}

/* ------------------------------------------------- Grille fine des droits d'un projet (G0 ; D-274 (1)) */
/*
 * Décision du propriétaire du 2026-11-27 (D-274 (1)) : « Construire la grille fine » — Aucun / Voir / Modifier / Valider,
 * sujet par sujet. Ce contrat ne porte que cela : quatre niveaux ordonnés, une case par sujet, pour **un compte sur un
 * projet**. La grille s'ajoute au partage simple (RC-16) comme un troisième choix, « Personnalisé », à côté de Lecture et
 * de Modification ; elle se règle par la même méthode (`access.shareProject`) et sous le même contrôle (propriétaire du
 * projet ou administrateur, RC-17).
 *
 * Hors de ce contrat, volontairement (questions posées au propriétaire ; ajouts possibles sans rien casser) : la case
 * « seulement ce qui le concerne », les modèles tout faits, une grille sur tout l'espace, des lignes réglables.
 */

/** Niveaux d'une case, du plus étroit au plus large : Aucun, Voir, Modifier, Valider. Chacun comprend les précédents. */
export const ACCESS_LEVELS = ['none', 'view', 'edit', 'validate'] as const;
export type AccessLevel = (typeof ACCESS_LEVELS)[number];

/** Vrai si `level` vaut au moins `wanted` dans l'ordre Aucun < Voir < Modifier < Valider. */
export function accessLevelAtLeast(level: AccessLevel, wanted: AccessLevel): boolean {
  return ACCESS_LEVELS.indexOf(level) >= ACCESS_LEVELS.indexOf(wanted);
}

/** Ligne (sujet) de la grille : sa clé, le niveau d'une case absente (`min`) et le niveau le plus haut qu'elle admet (`max`). */
export interface AccessGridLineSpec {
  key: string;
  min: AccessLevel;
  max: AccessLevel;
}

/**
 * Les seize sujets d'un projet, dans l'ordre d'affichage. Libellés, types d'éléments rattachés et méthodes couvertes :
 * `src/core/access/domains.ts`. `projet` ne descend pas sous Voir : un accès personnalisé ouvre toujours la fiche du projet.
 * `historique` s'arrête à Voir ; `enregistrements`, `import` et `ia` à Modifier (rien à valider).
 */
export const ACCESS_GRID_LINES = [
  { key: 'projet', min: 'view', max: 'edit' },
  { key: 'phases', min: 'none', max: 'validate' },
  { key: 'actions', min: 'none', max: 'validate' },
  { key: 'decisions', min: 'none', max: 'validate' },
  { key: 'risques', min: 'none', max: 'validate' },
  { key: 'changements', min: 'none', max: 'validate' },
  { key: 'livrables', min: 'none', max: 'validate' },
  { key: 'budget', min: 'none', max: 'validate' },
  { key: 'temps', min: 'none', max: 'validate' },
  { key: 'reunions', min: 'none', max: 'validate' },
  { key: 'enregistrements', min: 'none', max: 'edit' },
  { key: 'documents', min: 'none', max: 'validate' },
  { key: 'autres', min: 'none', max: 'validate' },
  { key: 'historique', min: 'none', max: 'view' },
  { key: 'import', min: 'none', max: 'edit' },
  { key: 'ia', min: 'none', max: 'edit' },
] as const satisfies readonly AccessGridLineSpec[];
export type AccessGridLineKey = (typeof ACCESS_GRID_LINES)[number]['key'];

export const ACCESS_GRID_FORMAT = 'project-os/access-grid';
export const ACCESS_GRID_VERSION = 1;

/** Grille d'un accès personnalisé : un niveau par sujet. Une case absente vaut le `min` de sa ligne (Aucun, sauf `projet`). */
export interface AccessGrid {
  format: typeof ACCESS_GRID_FORMAT;
  version: typeof ACCESS_GRID_VERSION;
  cells: Partial<Record<AccessGridLineKey, AccessLevel>>;
}

/** Niveau d'un sujet dans une grille : la case, sinon le `min` de la ligne. */
export function accessGridLevel(grid: AccessGrid, line: AccessGridLineKey): AccessLevel {
  return grid.cells[line] ?? ACCESS_GRID_LINES.find((l) => l.key === line)!.min;
}

/** Accès personnalisé d'un compte à un projet, tel que la liste des accès le montre. */
export interface ProjectGridShareEntry {
  accountId: string;
  name: string;
  /** Faux : compte désactivé (son accès est conservé mais il ne peut plus agir). */
  active: boolean;
  grid: AccessGrid;
}

/**
 * Schéma d'écriture d'une grille, strict : autre format, `version` différente de 1, propriété ou ligne inconnue, niveau
 * hors liste, niveau sous le `min` ou au-dessus du `max` de sa ligne, `enregistrements` plus haut que `reunions` — refusés.
 */
export const accessGridSchema: z.ZodType<AccessGrid> = z
  .unknown()
  .superRefine((raw, ctx) => {
    const cells = raw !== null && typeof raw === 'object' ? (raw as { cells?: unknown }).cells : undefined;
    if (cells === null || typeof cells !== 'object' || Array.isArray(cells)) return;
    for (const lineKey of Object.keys(cells)) {
      if (!ACCESS_GRID_LINES.some((l) => l.key === lineKey)) ctx.addIssue({ code: 'custom', path: ['cells', lineKey], message: `Sujet inconnu de la grille : « ${lineKey} ».` });
    }
  })
  .pipe(
    z
      .strictObject({
        format: z.literal(ACCESS_GRID_FORMAT),
        version: z.literal(ACCESS_GRID_VERSION),
        cells: z.partialRecord(z.enum(ACCESS_GRID_LINES.map((l) => l.key)), z.enum(ACCESS_LEVELS)),
      })
      .superRefine((grid, ctx) => {
        for (const line of ACCESS_GRID_LINES) {
          const level = grid.cells[line.key];
          if (level === undefined) continue;
          if (!accessLevelAtLeast(level, line.min)) ctx.addIssue({ code: 'custom', path: ['cells', line.key], message: `Le sujet « ${line.key} » ne descend pas sous « ${line.min} ».` });
          if (!accessLevelAtLeast(line.max, level)) ctx.addIssue({ code: 'custom', path: ['cells', line.key], message: `Le sujet « ${line.key} » ne dépasse pas « ${line.max} ».` });
        }
        const recordings = grid.cells.enregistrements ?? 'none';
        if (!accessLevelAtLeast(grid.cells.reunions ?? 'none', recordings)) {
          ctx.addIssue({ code: 'custom', path: ['cells', 'enregistrements'], message: 'Les enregistrements suivent les réunions : leur niveau ne dépasse pas celui des réunions.' });
        }
      }),
  );

/**
 * Règle de lecture d'une grille enregistrée (colonne `access_assignments.grid`, texte JSON ; tranche G1b) : tout ce que
 * `accessGridSchema` refuse — texte illisible, autre version, sujet inconnu écrit par une version plus récente — rend
 * `null`. Une grille `null` n'accorde **rien** : jamais plus de droits pour un poste ou un point qui ne la comprend pas.
 */
export function parseStoredAccessGrid(value: string | null | undefined): AccessGrid | null {
  if (typeof value !== 'string') return null;
  let raw: unknown;
  try {
    raw = JSON.parse(value);
  } catch {
    return null;
  }
  const parsed = accessGridSchema.safeParse(raw);
  return parsed.success ? parsed.data : null;
}

/** Projet dont le propriétaire n'est plus actif (compte désactivé ou disparu), ou qui n'en a aucun : à transférer par l'administrateur. */
export interface OwnerlessProject {
  projectId: string;
  projectName: string;
  /** `inactive` : propriétaire désactivé ; `missing` : propriétaire inconnu de l'espace ; `none` : aucun propriétaire. */
  reason: 'inactive' | 'missing' | 'none';
  ownerId: string | null;
  ownerName: string | null;
}

export interface AccessStatus {
  /** Vrai si l'espace est passé en équipe (refus par défaut appliqué). */
  team: boolean;
  enabledAt: string | null;
  enabledBy: string | null;
  /** Compte courant sur ce poste (mode équipe), sinon `null`. */
  currentAccount: { id: string; name: string } | null;
  /**
   * Comptes actifs, pour le choix du compte (identifiant et nom seulement). `hasCode` (CH-96, SEC-B-15) : protection déclarée sur ce poste, y compris si le vérificateur manque dans le coffre actif ;
   * un code local protège le choix de ce compte **sur ce poste** (empreinte dans le coffre du poste, clé
   * `access/pin.<id>`) ; `null` = indéterminé (coffre verrouillé ou illisible — la sélection le demandera).
   */
  selectableAccounts: { id: string; name: string; hasCode: boolean | null }[];
  /**
   * Politique du poste pour cet espace (CH-96) : exiger un code local pour choisir n'importe quel compte.
   * Un compte sans code reçoit alors l'invitation d'en définir un à sa sélection (jamais un blocage destructif).
   * Réglage propre au poste (`access_station_settings`), `false` par défaut.
   */
  requireCode: boolean;
  /**
   * Exigence de code **effective** sur ce poste (UC-36, D-50), calculée et non écrite : `team = 1`, sauf dérogation
   * du poste. `source` : `team-default` (défaut de l'équipe), `station` (exigence posée explicitement sur ce poste, ou
   * absence d'exigence propre hors équipe), `waived` (retirée en connaissance de cause : `waivedBy`, `waivedAt`,
   * `reason`, jamais un secret). Les codes déjà posés restent exigés quoi qu'il arrive.
   */
  codeRequirement: {
    effective: boolean;
    source: 'team-default' | 'station' | 'waived';
    waivedBy?: string;
    waivedAt?: string;
    reason?: string;
  };
  /** Vrai si l'exigence s'applique et que le compte courant n'a pas encore de code sur ce poste (rattrapage non bloquant). */
  needsOwnCode: boolean;
  /** Vrai si le compte courant peut gérer les comptes et les droits (ou mode individuel). */
  canManage: boolean;
  /**
   * Invitations de ce poste (UC-36 / UC-42, D-52 O2), par identifiant de compte : **état seulement, jamais la valeur**
   * (propre au poste, jamais répliquée). Un compte absent de la liste n'a jamais été invité sur ce poste.
   */
  invitation: Record<string, InvitationInfo>;
  /**
   * Clé de récupération de ce poste (UC-36, D-52 O5), **état seulement, jamais la valeur** : propre au poste, jamais
   * répliquée. `present` : une empreinte est gardée ; `confirmed` : la clé a été ressaisie (seule une clé confirmée sert).
   */
  recoveryKey: RecoveryKeyInfo;
  /** Limite du contrôle local, à afficher telle quelle. */
  limitNotice: string;
}

/**
 * État d'une invitation (sans valeur) : `pending` en attente ; `expired` échéance passée (jamais « nettoyée » en silence) ;
 * `locked` caduque après cinq essais refusés ; `consumed` utilisée ; `revoked` annulée ; `unusable` repère présent mais
 * empreinte absente du coffre (coffre remplacé, sauvegarde restaurée) : à réémettre.
 */
export type InvitationState = 'pending' | 'expired' | 'locked' | 'consumed' | 'revoked' | 'unusable';

export interface InvitationInfo {
  state: InvitationState;
  issuedAt: string;
  expiresAt: string;
  /** Nom du compte qui a émis l'invitation (affiché, jamais un secret). */
  issuedBy: string;
  /** Essais refusés depuis l'émission (compteur persistant) et essais restants avant la caducité. */
  failures: number;
  remainingAttempts: number;
}

/** État de la clé de récupération du poste (sans valeur). */
export interface RecoveryKeyInfo {
  present: boolean;
  confirmed: boolean;
  createdAt: string | null;
  /** Nom du compte qui a créé la clé (affiché, jamais un secret). */
  createdBy: string | null;
  /**
   * Renseigné quand la clé actuelle est née de l'usage de la précédente (rotation forcée) : instant et compte repris. Sert au
   * bandeau d'information ; disparaît à la régénération ou à la révocation.
   */
  afterUse?: { at: string; accountName: string } | null;
}

/**
 * Clé de récupération rendue par la génération : la **seule** fois où la valeur est rendue (à afficher puis oublier).
 * `confirmGroups` : les groupes (numérotés à partir de 1) à ressaisir pour la confirmer ; `expiresAt` : fin de l'attente
 * de confirmation (dix minutes, mémoire seulement) ; `replacing` : une clé confirmée existe déjà et sera remplacée à la
 * confirmation.
 */
export interface GeneratedRecoveryKey {
  recoveryKey: string;
  confirmGroups: number[];
  expiresAt: string;
  replacing: boolean;
}

/** Résultat d'une reprise : l'état d'après le geste, et la **nouvelle** clé (non confirmée), à ranger tout de suite. */
export type RecoveredAdministrator = AccessStatus & { newRecoveryKey: GeneratedRecoveryKey };

/** Résultat de l'émission : la **seule** fois où la valeur est rendue (à afficher puis oublier). */
export interface IssuedInvitation {
  accountId: string;
  accountName: string;
  /** Valeur en trois groupes de quatre (`K7MQ-4XWD-9TNP`). */
  invitation: string;
  expiresAt: string;
  /** Vrai si une invitation précédente a été remplacée (elle ne vaut plus). */
  reissued: boolean;
}

/* --------------------------------------------------------------- Schémas */

const name = z.string().trim().min(1).max(120);
const key = z.string().trim().min(1).max(120);

export const accessScopeSchema: z.ZodType<AccessScope> = z.union([
  z.strictObject({ kind: z.literal('workspace') }),
  z.strictObject({ kind: z.literal('project'), projectId: idSchema }),
  z.strictObject({ kind: z.literal('type'), typeKey: key, projectId: idSchema.optional() }),
  z.strictObject({ kind: z.literal('object'), objectId: idSchema }),
]);

export const assignmentScopeSchema: z.ZodType<AssignmentScope> = z.union([
  z.strictObject({ kind: z.literal('workspace') }),
  z.strictObject({ kind: z.literal('project'), projectId: idSchema }),
]);

export const capabilitySelectorSchema: z.ZodType<CapabilitySelector> = z.union([
  z.strictObject({ kind: z.literal('capability'), method: z.string().min(1).max(120) }),
  z.strictObject({ kind: z.literal('group'), group: key, nature: z.enum(ACCESS_NATURES).optional() }),
  z.strictObject({ kind: z.literal('nature'), nature: z.enum(ACCESS_NATURES) }),
  z.strictObject({ kind: z.literal('all') }),
]);

export const accessPermissionSchema: z.ZodType<AccessPermission> = z.strictObject({
  grant: capabilitySelectorSchema,
  scope: accessScopeSchema,
  rule: ConditionSchema.nullable().optional(),
});

const permissions = z.array(accessPermissionSchema).max(500);

export const accessParams = {
  /** État du contrôle d'accès et compte courant sur ce poste (toujours permis). */
  'access.status': noParams,
  /** Passage en espace d'équipe (action explicite) : le compte courant devient le premier compte administrateur. */
  'access.enableTeam': z.strictObject({ confirm: z.literal(true), accountName: name.optional() }),
  /** Retour au mode individuel : comptes, rôles, attributions et historique conservés ; réactivable. */
  'access.disableTeam': z.strictObject({ reason: z.string().trim().min(1).max(2000) }),
  /**
   * Choix du compte courant sur ce poste (toujours permis). `secret` (CH-96, SEC-B-15) : code local du compte
   * sur ce poste, exigé seulement si le compte en a un — nom réservé aux secrets (`SECRET_PARAM` : l'appel
   * n'est jamais capté et ses paramètres jamais transmis au journal de synchronisation).
   * Erreurs `VALIDATION` : `details.accountCode` ∈ `missing-verifier` (rétablir le coffre d’origine ou faire intervenir un autre gestionnaire utilisable), `required` (code attendu), `invalid` (code faux — avec
   * `retryAfterMs`, temporisation progressive), `setup-required` (politique « code exigé » : définir d'abord
   * le code par `access.setAccountCode`), `throttled` (trop de tentatives, `retryAfterMs`).
   */
  'access.selectAccount': z.strictObject({ accountId: idSchema, secret: z.string().min(1).max(200).optional() }),
  /** Quitte le compte courant sur ce poste (toujours permis). */
  'access.leaveAccount': noParams,

  /**
   * Définit ou change le code local d'un compte sur ce poste (CH-96) : seule une empreinte dérivée (scrypt)
   * est conservée dans le coffre du poste. `currentSecret` est exigé quand un code existe déjà, sauf pour un
   * compte détenant « Modifier ou désactiver un compte » (réinitialisation d'un code oublié, tracée).
   * `secret` : le nouveau code (4 caractères au moins) ; jamais journalisé (paramètre de secret).
   */
  'access.setAccountCode': z.strictObject({
    accountId: idSchema,
    secret: z.string().min(4).max(200),
    currentSecret: z.string().min(1).max(200).optional(),
  }),
  /**
   * Retire le code local d'un compte sur ce poste (CH-96) : `secret` = le code actuel, ou omission si le
   * compte courant détient « Modifier ou désactiver un compte » (chemin de récupération d'un code oublié,
   * tracé). Aucun retrait « à blanc » ni passe : sans l'une de ces deux preuves, `FORBIDDEN`.
   */
  'access.clearAccountCode': z.strictObject({ accountId: idSchema, secret: z.string().min(1).max(200).optional() }),
  /**
   * Politique du poste pour cet espace (CH-96) : exiger un code local pour choisir un compte (`access_station_settings`,
   * donnée propre au poste, jamais répliquée). Un compte sans code reçoit l'invitation d'en poser un à la sélection.
   */
  'access.setStationPolicy': z.strictObject({
    requireCode: z.boolean(),
    /** Retrait (`requireCode: false`) : avertissement reconnu, raison (1 à 500 caractères) et preuve du code propre (`secret`). */
    acknowledged: z.boolean().optional(),
    reason: z.string().max(500).optional(),
    secret: z.string().min(1).max(200).optional(),
  }),

  /**
   * Émet un code d'invitation à usage unique pour un compte **sans code** (UC-36 / UC-42, D-52 O2), propre à ce poste :
   * la valeur n'est rendue que dans la réponse (affichage unique), seule son empreinte salée est gardée (coffre du poste).
   * `validityHours` : 72 par défaut, 720 (30 jours) au plus. `secret` : preuve du code de l'administrateur qui émet.
   * Réémettre remplace l'invitation en cours. Erreurs `VALIDATION` : `details.accountCode` ∈ `has-code`, `required`,
   * `invalid`, `setup-required`, `throttled`.
   */
  'access.issueInvitation': z.strictObject({
    accountId: idSchema,
    validityHours: z.number().int().min(1).max(720).optional(),
    secret: z.string().min(1).max(200).optional(),
  }),
  /** Annule l'invitation en cours d'un compte (même droit que l'émission). */
  'access.revokeInvitation': z.strictObject({ accountId: idSchema }),
  /**
   * Prend un compte sans code (toujours permis : l'appelant n'a aucun compte utilisable). `invitationSecret` : la valeur
   * remise par l'administrateur (omise seulement par le titulaire du jeton du point confirmé, D-G) ; `secret` : le code
   * personnel choisi (6 caractères au moins). Réussite : code posé, invitation consommée, compte choisi sur ce poste.
   * Erreurs `VALIDATION` : `details.accountCode` ∈ `invitation-required`, `invitation-none`, `invitation-invalid`
   * (`remainingAttempts`), `invitation-expired`, `invitation-locked`, `invitation-revoked`, `invitation-unusable`,
   * `has-code`, `code-too-short`.
   */
  'access.claimAccount': z.strictObject({
    accountId: idSchema,
    invitationSecret: z.string().min(1).max(200).optional(),
    secret: z.string().min(6).max(200),
  }),

  /**
   * Génère une clé de récupération (UC-36, D-52 O5), **première moitié** : la clé est gardée en mémoire seulement, dix
   * minutes, pour un seul appel de confirmation ; rien n'est écrit tant qu'elle n'est pas confirmée. Droit « toutes les
   * capacités » et preuve du code de l'appelant (`secret`). Erreurs `VALIDATION` : `details.accountCode` ∈ `setup-required`,
   * `required`, `invalid`, `throttled`, `no-vault` ; `FORBIDDEN` : `recovery-forbidden`.
   */
  'access.generateRecoveryKey': z.strictObject({ secret: z.string().min(1).max(200).optional() }),
  /**
   * **Seconde moitié** : `confirmSecret` = le 2ᵉ et le 4ᵉ groupe de la clé affichée. Un seul appel : une saisie fausse
   * abandonne la génération (aucune empreinte). Réussite : empreinte seule gardée dans les réglages du poste (jamais dans
   * le coffre), l'éventuelle clé précédente est remplacée. Erreurs : `recovery-nothing-pending`, `recovery-confirm-mismatch`.
   */
  'access.confirmRecoveryKey': z.strictObject({ confirmSecret: z.string().min(1).max(100) }),
  /**
   * Reprend un compte administrateur de ce poste avec la clé de récupération (toujours permis : l'appelant n'a aucun compte
   * utilisable). `recoverySecret` : la clé ; `secret` : le **nouveau code**, choisi par le porteur (6 caractères au moins).
   * Réussite : code posé, compte choisi, clé consommée, nouvelle clé émise. Erreurs `VALIDATION` : `details.accountCode`
   * ∈ `recovery-none`, `recovery-typo` (somme de contrôle : aucun essai compté), `recovery-invalid` (`retryAfterMs`),
   * `throttled`, `recovery-not-admin`, `recovery-disabled`, `code-too-short`, `no-vault`.
   */
  'access.recoverAdministrator': z.strictObject({
    accountId: idSchema,
    recoverySecret: z.string().min(1).max(200),
    secret: z.string().min(6).max(200),
  }),
  /** Supprime la clé de récupération du poste (mêmes conditions que la génération). Erreur : `recovery-none`. */
  'access.revokeRecoveryKey': z.strictObject({ secret: z.string().min(1).max(200).optional() }),

  'access.catalog': noParams,
  'access.presets': noParams,

  'access.accounts': noParams,
  'access.createAccount': z.strictObject({ name, note: z.string().trim().max(2000).optional() }),
  'access.updateAccount': z.strictObject({
    id: idSchema,
    rev: revSchema,
    name: name.optional(),
    note: z.string().trim().max(2000).optional(),
    active: z.boolean().optional(),
    /** Responsable (N+1) du compte (`null` : le retirer) ; refus si un compte devenait son propre supérieur. */
    managerId: idSchema.nullable().optional(),
  }),

  'access.roles': noParams,
  /**
   * Crée un rôle vide, copié d'un préréglage (`fromPreset`) ou d'un rôle existant (`fromRole`). `profile` (S1, D-275) : crée un
   * **profil** ; il ne se combine ni avec `permissions` ni avec `fromPreset` (pour copier un profil : `fromRole` seul, qui
   * copie son réglage ; copier un profil de base donne un profil ordinaire). Disponible depuis S3a-2a ; « pas d'élévation » :
   * l'appelant détient lui-même, sur tout l'espace, ce que le profil peut donner (`FORBIDDEN` sinon).
   */
  'access.createRole': z
    .strictObject({
      name,
      description: z.string().trim().max(2000).optional(),
      permissions: permissions.optional(),
      fromPreset: key.optional(),
      fromRole: idSchema.optional(),
      profile: accessProfileSchema.optional(),
    })
    .refine((p) => p.profile === undefined || (p.permissions === undefined && p.fromPreset === undefined && p.fromRole === undefined), 'Un profil se crée avec son réglage seul, sans permissions ni copie.'),
  /**
   * `profile` (S1, D-275) : change le réglage d'un profil, pour tous les comptes qui l'ont ; jamais avec `permissions`.
   * `permissions` est refusé sur un rôle qui porte un profil ; `profile` est refusé sur un rôle d'avant. Disponible depuis
   * S3a-2a ; les rôles système restent verrouillés.
   */
  'access.updateRole': z
    .strictObject({
      id: idSchema,
      rev: revSchema,
      name: name.optional(),
      description: z.string().trim().max(2000).optional(),
      permissions: permissions.optional(),
      profile: accessProfileSchema.optional(),
    })
    .refine((p) => p.profile === undefined || p.permissions === undefined, 'Un profil porte un réglage, jamais des permissions.'),
  /** Supprime un rôle qui n'est plus attribué (sinon CONFLICT : retirer d'abord les attributions). */
  'access.deleteRole': z.strictObject({ id: idSchema, rev: revSchema }),

  'access.assignments': noParams,
  'access.assign': z.strictObject({ accountId: idSchema, roleId: idSchema, scope: assignmentScopeSchema }),
  'access.unassign': z.strictObject({ id: idSchema }),

  /** Aperçu des permissions effectives d'un compte, pour l'espace ou pour un projet, avec le « pourquoi ». */
  'access.effective': z.strictObject({ accountId: idSchema, projectId: idSchema.optional() }),
  /** Aperçu des permissions effectives du compte courant (toujours permis). */
  'access.myPermissions': z.strictObject({ projectId: idSchema.optional() }).optional(),
  /**
   * Nombre de comptes actifs qui lisent un projet (lot K-14, §9.3) : calcul local sur l'état d'accès répliqué du poste,
   * montré avant de partager (« lecteurs »). Nombre seulement, jamais de nom.
   */
  'access.projectReaderCount': z.strictObject({ projectId: idSchema }),

  /** Liste des accès d'un projet (propriétaire du projet ou administrateur seulement). */
  'access.projectShares': z.strictObject({ projectId: idSchema }),
  /** Projets sans propriétaire actif (administrateur) : de quoi appeler `access.transferProjectOwner`. */
  'access.ownerlessProjects': noParams,
  /**
   * Donne, change ou retire (`none`) l'accès d'un compte à un projet ; jamais le propriétaire. `read` : Lecture ; `write` :
   * Modification ; `custom` (G0, D-274 (1)) : accès personnalisé, avec sa grille (`grid`), qui remplace Lecture ou
   * Modification. `grid` est exigée avec `custom` et refusée avec tout autre niveau. Tant que la tranche G1b n'est pas
   * livrée, `custom` répond `UNSUPPORTED`. `profile` (S1, D-275) : donne le profil `profileId` (un rôle qui porte un
   * `profile`), qui remplace Lecture ou Modification ; `profileId` est exigé avec `profile` et refusé avec tout autre niveau.
   * Un `profileId` qui ne nomme pas un rôle à profil lisible (rôle d'avant, profil `null`, inconnu) est refusé (essai en S3a).
   * Disponible depuis S3a-2a. Tout niveau, `none` compris, **remplace** les accès de partage du compte sur ce projet
   * (Lecture, Modification, « Suppression », tout profil) ; un rôle d'avant n'est pas touché. « Suppression » se donne par
   * `level: 'profile'` avec le rôle système « Suppression » et figure dans `profileShares` ; `write` veut dire
   * « Modification sans Suppression » (D-276, réponse 2).
   */
  'access.shareProject': z
    .strictObject({
      projectId: idSchema,
      accountId: idSchema,
      level: z.enum(['read', 'write', 'none', 'custom', 'profile']),
      grid: accessGridSchema.optional(),
      profileId: idSchema.optional(),
    })
    .refine((p) => (p.level === 'custom') === (p.grid !== undefined), 'Un accès personnalisé demande sa grille ; Lecture, Modification et le retrait n’en portent pas.')
    .refine((p) => (p.level === 'profile') === (p.profileId !== undefined), 'Donner un profil demande de le nommer ; Lecture, Modification et le retrait n’en portent pas.'),
  /**
   * Change le propriétaire d'un projet (propriétaire du projet ou administrateur) : le motif est obligatoire,
   * l'ancien propriétaire garde Lecture, Modification ou rien (`formerAccess`). Un projet a toujours un propriétaire.
   */
  'access.transferProjectOwner': z.strictObject({
    projectId: idSchema,
    newOwnerId: idSchema,
    formerAccess: z.enum(['read', 'write', 'none']),
    motif: z.string().trim().min(1).max(2000),
  }),
} as const;

export interface AccessResults {
  'access.status': AccessStatus;
  'access.enableTeam': AccessStatus;
  'access.disableTeam': AccessStatus;
  'access.selectAccount': AccessStatus;
  'access.leaveAccount': AccessStatus;
  'access.setAccountCode': null;
  'access.clearAccountCode': null;
  'access.setStationPolicy': AccessStatus;
  'access.issueInvitation': IssuedInvitation;
  'access.revokeInvitation': null;
  'access.claimAccount': AccessStatus;
  'access.generateRecoveryKey': GeneratedRecoveryKey;
  'access.confirmRecoveryKey': AccessStatus;
  'access.recoverAdministrator': RecoveredAdministrator;
  'access.revokeRecoveryKey': AccessStatus;
  'access.catalog': { capabilities: CapabilityEntry[]; groups: AccessGroup[] };
  'access.presets': AccessPreset[];
  'access.accounts': AccessAccount[];
  'access.createAccount': AccessAccount;
  'access.updateAccount': AccessAccount;
  'access.roles': AccessRole[];
  'access.createRole': AccessRole;
  'access.updateRole': AccessRole;
  'access.deleteRole': null;
  'access.assignments': AccessAssignment[];
  'access.assign': AccessAssignment;
  'access.unassign': null;
  'access.effective': EffectivePermissions;
  'access.myPermissions': EffectivePermissions;
  'access.projectReaderCount': { count: number };
  'access.projectShares': ProjectSharesView;
  'access.ownerlessProjects': OwnerlessProject[];
  'access.shareProject': ProjectSharesView;
  'access.transferProjectOwner': ProjectSharesView;
}

export type AccessApi = ModuleApi<typeof accessParams, AccessResults>;
