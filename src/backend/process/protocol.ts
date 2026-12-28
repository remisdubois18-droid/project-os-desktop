/**
 * Forme des échanges entre le processus principal et le processus séparé de la partie locale (US-017, D-331). Un seul
 * responsable : ce fichier ; `entry.ts` (côté partie locale) et `src/main/backend-host.ts` (côté principal) s'y tiennent.
 *
 * Demandes du principal vers la partie locale : `init`, `invoke`, `prepareReopen`, `reopenLast`, `lockReadiness`,
 * `lockWorkspace`, `shutdown`, `settings.patch`, `ext.broker`. Avis du principal : `abortBatch`, `dispose`, `node.out`, `node.exit`, `node.error`,
 * `node.message`.
 *
 * Demandes de la partie locale vers le principal (capacités qui n'existent que là) : `host` (méthodes servies par le
 * principal : dialogues, presse-papiers, notifications…), `print`, `ext.run`, `proxy.find`. Avis de la partie locale : `mirror`,
 * `data.changed`, `workspace.changed`, `workspace.opening`, `ext.stop`, `ext.pause`, `ext.resume`, `node.fork`, `node.kill`,
 * `node.send`.
 */
import type { IsolationStatus } from '../../core/contracts/api/extensions';
import type { AppBuild, WorkspaceInfo } from '../../core/contracts/entities';
import type { MicrophoneState } from '../app/media-gate';
import type { AppSettings } from '../app/settings';
import type { NodeForkOptions } from '../util/node-process';

export interface BackendInit {
  settingsDir: string;
  appName: string;
  appVersion: string;
  /** Construction d'où vient l'application (OPS-N01), lue par le principal ; `null` hors application construite. */
  appBuild: AppBuild | null;
  platform: string;
  desktop: boolean;
  defaultWorkspacesDir: string;
  defaultUserName: string;
  /** Application installée (`app.isPackaged`) : les aiguillages de développement sont ignorés. */
  packaged: boolean;
  /** Module natif de SQLite (D-315) ; `null` : celui du paquet installé (essais sous Node). */
  sqliteBinding: string | null;
  /** Module natif de l'identification de Windows auprès d'un proxy (D-749), déjà contrôlé ; `null` : hors de Windows, ou écarté. */
  windowsLogin: string | null;
  /** Dossier du journal technique du poste (SM-05) ; `null` : aucun journal (essais). */
  techLogDir: string | null;
  /** Clé du poste ouverte par la protection du système (`station-key.ts`) ; `null` : protection indisponible. */
  stationKey: Uint8Array | null;
  /** Poste simulé sans trousseau (aiguillage de développement `PROJECT_OS_NO_KEYRING=1`, jamais en empaqueté). */
  noKeyring: boolean;
  /**
   * Aiguillage d'essai (D-396, sources seulement, ignoré si `packaged`) : « Se souvenir sur ce poste » permis sans protection
   * du système (Linux sans trousseau des essais de bout en bout, `PROJECT_OS_REMEMBER_UNPROTECTED=1`). Faux en usage normal.
   */
  rememberWithoutProtection: boolean;
  /** Avertissements du durcissement des dossiers du poste, rendus par `vault.status`. */
  storageWarnings: string[];
  /** Méthodes de l'API servies par le processus principal (dialogues, presse-papiers, rappels…). */
  hostMethods: string[];
  /**
   * Processus principal : s'il disparaît sans prévenir (arrêt brutal, plantage), la partie locale ferme l'espace (verrou et
   * base libérés) puis s'arrête, au lieu de survivre seule. `null` : aucune surveillance (essais).
   */
  parentPid: number | null;
  /** Disponibilité de l'isolation des extensions à code, connue du processus principal (fixe pendant la session). */
  extensionStatus: IsolationStatus;
  /**
   * Aiguillage d'essai (sources seulement, ignoré si `packaged`) : module chargé dans la partie locale avant tout, ex.
   * horloge décalée des essais de bout en bout (`tests/e2e/helpers/horloge-decalee.cjs`). `null` en usage normal.
   */
  testRequire: string | null;
  /**
   * Aiguillage d'essai (sources seulement, ignoré si `packaged`) : dossiers dont les chemins sont tenus pour choisis dans une
   * fenêtre du système (SEC-N11, D-425), pour que les essais de bout en bout qui posent leurs fichiers par le pont gardent
   * leurs appels. Absent ou `null` en usage normal : seuls les chemins choisis passent.
   */
  e2eChosenRoots?: string[] | null;
  /** Aiguillage d'essai (sources seulement, ignoré si `packaged`) : dossiers du poste qui jouent un serveur de fichiers (`TEST_SERVERS`). */
  e2eServers?: string[] | null;
}

/**
 * Ce que le processus principal doit savoir sans attendre (permissions du navigateur, arrière-plan, rappels) :
 * recopié à chaque changement, avant la réponse de l'appel qui l'a causé.
 */
export interface BackendMirror {
  settings: AppSettings;
  /** Dernier changement de réglages demandé par le principal et appliqué ici (`settings.patch`). */
  settingsAck: number;
  workspace: WorkspaceInfo | null;
  /** Ouverture d'espace en cours. */
  opening: boolean;
  /** Dossier des documents réglé sur ce poste pour l'espace ouvert (P4B). */
  documentsDir: string | null;
  /** Dossiers des projets de l'espace ouvert (D-485) : leurs documents s'ouvrent comme ceux de l'espace. */
  projectFolders: string[];
  microphone: MicrophoneState;
}

export interface InvokeRequest {
  method: string;
  params?: unknown;
  batch?: string;
}

export interface SettingsPatch {
  seq: number;
  /** Réglages de premier niveau remplacés. */
  patch: Partial<AppSettings>;
}

export interface NodeForkRequest {
  id: number;
  modulePath: string;
  args: string[];
  options: NodeForkOptions;
}

/** Message d'un processus Node séparé à la partie locale (`node.message`), ou l'inverse (`node.send`). */
export interface NodeMessage {
  id: number;
  message: unknown;
}

export type NodeOut = { id: number; stream: 'stdout' | 'stderr'; chunk: Uint8Array };
