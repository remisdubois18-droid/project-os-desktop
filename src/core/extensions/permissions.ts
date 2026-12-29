/**
 * Catalogue des permissions des extensions qui exécutent du code (R-17, R-29 ; ADR-N3 de la fiche du chantier N).
 * Logique pure : identifiants stables, capacités du courtier rattachées à chaque permission. La portée d'un accord suit le
 * modèle du produit (`ExtensionScope` du contrat, `scopeCovers`, `scopeText` de `src/core/extensions/scope.ts`).
 *
 * Lot X2 : lecture de données (`data.read`). Lot X3, partie 1 (mission 2) : propositions de création (`data.write`,
 * D2-8), lecture d'un fichier choisi dans le dialogue du système (`files.choose`), hôtes réseau déclarés et accordés
 * (`network.hosts`). Lot X3, partie 2 (mission 3) : exécutions planifiées (`schedule`) et panneaux (`ui.panel`, ADR-N8 : portée espace
 * ou projet, description rendue par l'application) ; toute autre est inconnue. Une permission n'est jamais accordée sans un accord
 * explicite enregistré (R-29).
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
    description: 'Lire des données dans la portée choisie : tout l’Espace de travail, un projet (fiche et éléments), un type d’élément ou un élément. Aucune écriture.',
    available: true,
    scoped: true,
  },
  {
    id: 'data.write',
    label: 'Proposer des écritures',
    description:
      'Proposer, dans la portée choisie, la création d’éléments (Espace de travail, projet ou type d’élément) et la modification ou le changement d’état d’éléments existants (aussi un élément précis) ; une modification ou un changement d’état n’est proposé que sur la révision de l’élément lue par l’extension pendant l’exécution (il faut donc aussi « Lire des données » sur cet élément). Chaque proposition attend la validation d’une personne. Aucune suppression.',
    available: true,
    scoped: true,
  },
  {
    id: 'data.apply',
    label: 'Appliquer sans confirmation',
    description:
      'Appliquer, dans la portée choisie, les propositions de l’extension sans confirmation ligne à ligne (politique de l’Espace de travail) ; jamais une décision arrivant dans un état terminé ni une opération sensible, toujours confirmées par une personne. Sans effet tant que l’extension a l’accès au réseau (accord « Réseau : hôtes déclarés » en vigueur), et jamais accordée à une extension qui relaie la sortie d’un assistant (IA) : tout contenu qui en vient exige une acceptation humaine consignée. Exige aussi « Proposer des écritures ».',
    available: true,
    scoped: true,
  },
  {
    id: 'files.choose',
    label: 'Lire un fichier choisi',
    description: 'Lire, sans le modifier, un fichier que vous choisissez vous-même dans le dialogue du système, à chaque fois. Aucun autre fichier.',
    available: true,
    scoped: false,
  },
  {
    id: 'network.hosts',
    label: 'Réseau : hôtes déclarés',
    description: 'Envoyer des requêtes HTTPS aux seuls hôtes déclarés par l’extension et accordés, sans identifiant de l’application.',
    available: true,
    scoped: false,
  },
  {
    id: 'ui.panel',
    label: 'Panneaux',
    description:
      'Afficher un panneau dans l’accueil de l’Espace de travail ou dans l’écran d’un projet (selon la portée choisie : l’Espace de travail ou un projet), sur votre demande : texte, listes, tableaux et liens vers des éléments que l’extension peut lire ; aucun autre élément d’interface.',
    available: true,
    scoped: true,
  },
  {
    id: 'schedule',
    label: 'Planification',
    description:
      'S’exécuter à intervalle régulier (au plus une fois tous les quarts d’heure), seulement pendant que l’application est ouverte ; mêmes permissions et mêmes limites qu’une exécution lancée à la main.',
    available: true,
    scoped: false,
  },
];

export function permissionDef(id: string): ExtensionPermissionDef | undefined {
  return EXTENSION_PERMISSIONS.find((p) => p.id === id);
}

/** Nom d'une permission tel que la personne le lit ; une permission inconnue garde son identifiant, faute de mieux. */
export const permissionName = (id: string): string => permissionDef(id)?.label ?? id;

/** Capacités du courtier (appels permis au code d'une extension) et permission qui les ouvre. */
export const BROKER_CAPABILITIES: Readonly<Record<string, string>> = {
  'ui.render': 'ui.panel',
  'projects.get': 'data.read',
  'items.list': 'data.read',
  'items.get': 'data.read',
  'proposals.create': 'data.write',
  'files.choose': 'files.choose',
  'network.fetch': 'network.hosts',
};

/** Origines accordées lisibles : « origine (local) » quand l'accès au réseau local est accordé (M2R1-N-2). */
export function grantHostsText(hosts: readonly { origin: string; local: boolean }[]): string {
  return hosts.map((h) => (h.local ? `${h.origin} (local)` : h.origin)).join(', ');
}

/** Texte d'un accord : portée, suivie des hôtes pour `network.hosts`. */
export function grantText(g: { scopeText: string; hosts: readonly { origin: string; local: boolean }[] | null }): string {
  return g.hosts ? `${g.scopeText} ; hôtes : ${grantHostsText(g.hosts)}` : g.scopeText;
}

/**
 * Capacités à EFFET (M2-N-6) : si l'accord est retiré ou l'exécution arrêtée pendant l'appel, l'effet a déjà eu lieu
 * (proposition créée, requête envoyée) ; il est tracé « effectué, résultat retenu », jamais « refusé ».
 */
export const EFFECT_CAPABILITIES: ReadonlySet<string> = new Set(['proposals.create', 'network.fetch']);

/**
 * Écritures directes refusées à une extension, avec un message clair (D2-8) : une extension écrit seulement par des
 * propositions du noyau (création, modification, changement d'état ; P3-6), validées par une personne ou appliquées
 * par une politique accordée (`data.apply`) ; jamais de suppression.
 */
export const REFUSED_WRITE_CAPABILITIES: ReadonlySet<string> = new Set([
  'items.create',
  'items.update',
  'items.transition',
  'items.undoTransition',
  'items.delete',
  'items.restore',
  'items.setParent',
  'items.setProgress',
  'items.setScheduling',
  'items.setPlanPlace',
  'projects.create',
  'projects.update',
  'projects.close',
  'projects.archive',
  'links.create',
  'links.delete',
  'links.update',
  'proposals.accept',
  'proposals.reject',
  'phases.decide',
]);

export const REFUSED_WRITE_MESSAGE =
  'Une extension n’écrit que par des propositions (proposals.create : création, modification avec kind « update », changement d’état avec kind « transition »), validées par une personne ou appliquées par une politique accordée : écriture directe et suppression refusées.';

/** Permissions sans portée de données : l'accord porte sur tout l'espace (`{ kind: 'workspace' }`). */
export function isUnscopedPermission(id: string): boolean {
  return permissionDef(id)?.scoped === false;
}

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

/** Fichier choisi : taille maximale lue, et choix au plus par exécution (chaque choix ouvre un dialogue). */
export const CHOSEN_FILE_MAX_BYTES = 512 * 1024;
export const CHOSEN_FILES_PER_RUN = 3;
/** Planification (mission 3) : intervalle permis, en minutes (un quart d'heure à une semaine). */
export const SCHEDULE_MIN_MINUTES = 15;
export const SCHEDULE_MAX_MINUTES = 10_080;
/** Période de vérification des échéances pendant que l'application est ouverte. */
export const SCHEDULE_TICK_MS = 30_000;
/**
 * Attente d'un choix de fichier (M2-N-4) : la durée maximale d'exécution est suspendue pendant que la personne choisit
 * (le calcul du code reste compté) ; le choix a sa propre limite, au-delà de laquelle il est abandonné.
 */
export const CHOICE_WAIT_MAX_MS = 120_000;
/** Longueur maximale du texte de l'extension repris dans le titre du dialogue. */
export const CHOSEN_FILE_TITLE_MAX = 80;
/** Réseau : requêtes au plus par exécution, taille des corps, délai d'une requête. */
export const NETWORK_REQUESTS_PER_RUN = 20;
/**
 * Corps de requête : nettement sous la limite des messages de l'hôte (`maxMessageBytes`, 64 Kio), pour qu'un corps trop
 * gros reçoive un refus clair du courtier au lieu de l'arrêt du processus (M2-N-10).
 */
export const NETWORK_REQUEST_BODY_MAX_BYTES = 32 * 1024;
/**
 * Paramètres d'un appel au courtier, mesurés SEULS en JSON (corps et en-têtes échappés compris, sans l'enveloppe du
 * message ; M2R1-N-4, M2R3-N-1) : sous la limite des messages de l'hôte (64 Kio). Refus clair par le code d'appel du
 * processus isolé AVANT l'envoi, et par le courtier.
 */
export const CALL_PARAMS_MAX_BYTES = 48 * 1024;
/** Longueur maximale d'un nom de capacité (contrôlée avant l'envoi et par le courtier). */
export const CAPABILITY_NAME_MAX = 64;
/** Motif d'un nom de capacité (M2R3-N-5) : 1 à 64 caractères parmi a-z, 0-9, « . », « _ » (avant l'envoi et au courtier). */
export const CAPABILITY_NAME_PATTERN = /^[a-z0-9._]{1,64}$/;
export const NETWORK_RESPONSE_MAX_BYTES = 512 * 1024;
export const NETWORK_TIMEOUT_MS = 8_000;

/** Taille maximale du fichier de code d'une extension. */
export const EXTENSION_CODE_MAX_BYTES = 1024 * 1024;

/**
 * FDP-12 : version qui demande à la fois « Lire des données » et « Réseau : hôtes déclarés ». Elle ne lit qu'un seul projet à
 * la fois (choix du propriétaire du 23/12/2026) : règle décidée sur ce que la version DÉCLARE, que l'accord réseau soit déjà
 * donné ou non, et appliquée à l'accord, à la mise à jour et à chaque appel (`oneProjectScopes`).
 */
export const readsAndSends = (permissions: readonly string[]): boolean => permissions.includes('data.read') && permissions.includes('network.hosts');
export const ONE_PROJECT_RULE = 'Cette extension peut envoyer des données sur le réseau : elle ne lit qu’un seul projet à la fois.';
/** Description de « Lire des données » pour une telle version : tout l'espace n'y est pas proposé. */
export const ONE_PROJECT_READ_DESCRIPTION = 'Lire des données d’un seul projet à la fois : le projet (fiche et éléments), un de ses types d’élément ou un élément. Aucune écriture.';

/**
 * FDP-12 (audit du 21/12/2026) : « Lire des données » et « Réseau : hôtes déclarés » ensemble. Les envois d'une extension ne
 * passent ni par le masquage ni par un aperçu (contrairement à l'assistant IA) : la personne est avertie, adresses à l'appui,
 * avant d'accorder la lecture.
 */
export const readNetworkWarning = (origins: readonly string[]): string =>
  `Cette extension peut lire vos données et les envoyer${origins.length > 0 ? ` à : ${origins.join(', ')}` : ' aux adresses qu’elle déclare'}. ` +
  'Ses envois ne sont ni masqués ni montrés avant de partir, contrairement à l’assistant IA. Elle ne peut lire qu’un seul projet à la fois : n’accordez « Lire des données » que si vous faites confiance à ces adresses.';

/**
 * SEC-G-1 (CH-86, décision du propriétaire) : « Appliquer sans confirmation » est incompatible avec l’accès au
 * réseau — une extension reliée au réseau ne peut pas appliquer elle-même ses résultats. Constat BLOQUANT à
 * l’inspection (`apply_network` : la combinaison est refusée, jamais accordée) ; texte repris dans la fenêtre
 * d’accord. Défense en profondeur : tant qu’un accord réseau est en vigueur, le courtier laisse toute proposition
 * en attente d’une acceptation humaine consignée (motif fermé `confirmation_required`), même pour une version
 * installée avant la règle.
 */
export const APPLY_NETWORK_WARNING =
  'Cette extension demande aussi l’accès au réseau : une extension reliée au réseau ne peut pas appliquer elle-même ses résultats — tout contenu obtenu par le réseau, y compris la réponse d’un assistant (IA), exige une acceptation humaine consignée. « Appliquer sans confirmation » ne peut donc pas être déclarée ni accordée avec l’accès au réseau.';
