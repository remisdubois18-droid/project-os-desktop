/**
 * Catalogue des permissions des extensions qui exécutent du code (R-17, R-29 ; ADR-N3 de la fiche du chantier N).
 * Logique pure : identifiants stables, capacités du courtier rattachées à chaque permission, contrôle de portée.
 *
 * Lot X2 : seule la lecture de données (`data.read`) est disponible. Les autres permissions du catalogue de la
 * conception (`docs/conception/EXTENSIONS_CODE.md` §3) sont connues et refusées à l'inspection comme « prévues, pas
 * encore disponibles » ; toute autre est inconnue et refusée. Une permission n'est jamais accordée sans un accord
 * explicite enregistré (propriétaire de l'espace en attendant les comptes, R-29).
 */

/** Version de l'interface offerte au code d'une extension (`execution.api` du manifeste). */
export const EXTENSION_CODE_API_VERSION = 1 as const;

export interface ExtensionPermissionDef {
  id: string;
  label: string;
  description: string;
  /** Faux : prévue au catalogue, pas encore disponible dans cette version du logiciel. */
  available: boolean;
  /** Portée à choisir à l'accord : projet (ou tout l'espace) et, facultativement, types d'objets. */
  scoped: boolean;
}

export const EXTENSION_PERMISSIONS: readonly ExtensionPermissionDef[] = [
  {
    id: 'data.read',
    label: 'Lire des données',
    description: 'Lire la fiche et les objets d’un projet choisi (ou de tous les projets de l’espace), éventuellement limités à certains types d’objets. Aucune écriture.',
    available: true,
    scoped: true,
  },
  { id: 'data.write', label: 'Modifier des données', description: 'Créer, modifier ou faire avancer des objets par le noyau, selon une politique explicite.', available: false, scoped: true },
  { id: 'files.choose', label: 'Fichiers choisis', description: 'Lire ou écrire un fichier ou un dossier choisi dans un dialogue.', available: false, scoped: false },
  { id: 'network.hosts', label: 'Réseau', description: 'Joindre une liste d’hôtes déclarés.', available: false, scoped: false },
  { id: 'ui.panel', label: 'Interface', description: 'Ajouter un panneau, une action de menu ou un encart.', available: false, scoped: false },
  { id: 'schedule', label: 'Planification', description: 'S’exécuter périodiquement.', available: false, scoped: false },
];

export function permissionDef(id: string): ExtensionPermissionDef | undefined {
  return EXTENSION_PERMISSIONS.find((p) => p.id === id);
}

/** Capacités du courtier (appels permis au code d'une extension) et permission qui les ouvre. Lecture seule en X2. */
export const BROKER_CAPABILITIES: Readonly<Record<string, string>> = {
  'projects.get': 'data.read',
  'items.list': 'data.read',
  'items.get': 'data.read',
};

export function capabilityPermission(capability: string): string | null {
  return Object.prototype.hasOwnProperty.call(BROKER_CAPABILITIES, capability) ? BROKER_CAPABILITIES[capability]! : null;
}

/** Portée d'un accord : un projet (`null` = tous les projets de l'espace) et des types d'objets (`null` = tous). */
export interface GrantScopeFacts {
  projectId: string | null;
  objectTypes: string[] | null;
}

/** Vrai si la portée couvre le projet (et le type d'objet, s'il est donné). */
export function scopeAllows(scope: GrantScopeFacts, target: { projectId: string; typeKey?: string }): boolean {
  if (scope.projectId !== null && scope.projectId !== target.projectId) return false;
  if (target.typeKey !== undefined && scope.objectTypes !== null && !scope.objectTypes.includes(target.typeKey)) return false;
  return true;
}

/**
 * Types d'objets lisibles dans un projet d'après les accords : `null` = tous ; tableau (éventuellement vide) sinon.
 * Aucun accord ne couvre le projet : `[]`.
 */
export function allowedTypes(scopes: GrantScopeFacts[], projectId: string): string[] | null {
  const covering = scopes.filter((s) => s.projectId === null || s.projectId === projectId);
  if (covering.some((s) => s.objectTypes === null)) return null;
  return [...new Set(covering.flatMap((s) => s.objectTypes ?? []))];
}

/** Libellé d'une portée, pour l'affichage et le journal. */
export function scopeText(scope: GrantScopeFacts, projectName?: string): string {
  const where = scope.projectId === null ? 'tous les projets de l’espace' : `le projet « ${projectName ?? scope.projectId} »`;
  const what = scope.objectTypes === null ? 'tous les types d’objets' : `types ${scope.objectTypes.map((t) => `« ${t} »`).join(', ')}`;
  return `${where}, ${what}`;
}

/** Limites d'une exécution (ADR-N2) ; valeurs par défaut prudentes, réversibles. */
export interface ExtensionRunLimits {
  /** Durée maximale d'une exécution. */
  timeoutMs: number;
  /** Mémoire maximale du processus isolé (octets). */
  memoryBytes: number;
  /** Messages par seconde au plus (appels compris). */
  maxMessagesPerSecond: number;
  /** Appels au courtier par exécution au plus. */
  maxCalls: number;
  /** Appels en attente de réponse au plus. */
  maxPending: number;
  /** Taille maximale d'un message entrant (octets, JSON). */
  maxMessageBytes: number;
  /** Taille maximale d'une réponse du courtier (octets, JSON). */
  maxReplyBytes: number;
  /** Taille maximale du résultat final (octets, JSON). */
  maxResultBytes: number;
}

export const DEFAULT_RUN_LIMITS: Readonly<ExtensionRunLimits> = {
  timeoutMs: 10_000,
  memoryBytes: 256 * 1024 * 1024,
  maxMessagesPerSecond: 50,
  maxCalls: 500,
  maxPending: 8,
  maxMessageBytes: 64 * 1024,
  maxReplyBytes: 1024 * 1024,
  maxResultBytes: 256 * 1024,
};

/** Taille maximale du fichier de code d'une extension. */
export const EXTENSION_CODE_MAX_BYTES = 1024 * 1024;
