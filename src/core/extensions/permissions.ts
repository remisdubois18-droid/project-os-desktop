/**
 * Catalogue des permissions des extensions qui exécutent du code (R-17, R-29 ; ADR-N3 de la fiche du chantier N).
 * Logique pure : identifiants stables, capacités du courtier rattachées à chaque permission. La portée d'un accord suit le
 * modèle unique du produit (`AccessScope`, `scopeCovers`, `scopeText` de `src/core/access`, chantier K ; CH-35).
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
  /** Portée à choisir explicitement à l'accord (`AccessScope` : espace, projet, type d'objet, objet). */
  scoped: boolean;
}

export const EXTENSION_PERMISSIONS: readonly ExtensionPermissionDef[] = [
  {
    id: 'data.read',
    label: 'Lire des données',
    description: 'Lire des données dans la portée choisie : tout l’espace, un projet (fiche et objets), un type d’objet ou un objet. Aucune écriture.',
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

/** Exécutions simultanées au plus, toutes extensions confondues (hôte isolé). */
export const MAX_CONCURRENT_RUNS = 4;

/** Taille maximale du fichier de code d'une extension. */
export const EXTENSION_CODE_MAX_BYTES = 1024 * 1024;
