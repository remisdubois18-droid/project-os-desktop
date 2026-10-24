/**
 * Port de l'hôte isolé des extensions à code (ADR-N2 de la fiche du chantier N). Le backend ne dépend pas d'Electron :
 * le processus principal crée l'hôte (`src/main/extension-host`) et le branche sur l'application par
 * `registerExtensionHost`. Sans hôte branché (tests, backend seul), toute exécution échoue explicitement : il n'existe
 * aucun repli, ni dans ce processus, ni dans un processus Node ordinaire.
 */
import type { ExtensionRunOutcome, IsolationReport, IsolationStatus } from '../../../core/contracts/api/extensions';
import type { ExtensionRunLimits } from '../../../core/extensions';

export interface HostRunRequest {
  runId: string;
  /** Jeton de capacité de l'exécution : porté par chaque appel, vérifié par le courtier. */
  token: string;
  extensionId: string;
  version: string;
  /** Code de l'extension (texte), déjà vérifié contre son empreinte et celle du paquet installé. */
  code: string;
  /** Entrée transmise au code (JSON). */
  input: unknown;
  limits: ExtensionRunLimits;
}

/** Appel du code isolé, relayé par l'hôte (forme contrôlée par l'hôte puis par le courtier). */
export interface HostCall {
  token: string;
  seq: number;
  capability: string;
  params: unknown;
}

/**
 * Décompte de la durée maximale d'une exécution (M2-N-4) : `pause()` le suspend pendant qu'une PERSONNE répond (dialogue
 * de choix de fichier) et rend la fonction de reprise. Le temps de calcul du code, lui, reste compté par l'hôte.
 */
export interface RunClock {
  pause(): () => void;
}

/** Décompte sans suspension (hôte sans mesure du calcul) : la pause n'a aucun effet. */
export const FIXED_CLOCK: RunClock = { pause: () => () => undefined };

export type HostReply = { ok: true; data: unknown } | { ok: false; error: { code: string; message: string } };

export interface HostRunOutcome {
  outcome: Exclude<ExtensionRunOutcome, 'running'>;
  message: string;
  /** Résultat du code (JSON), seulement pour `completed`. */
  result?: unknown;
  /** Contrôles de l'isolation faits sur le processus avant l'envoi du code ; `null` si aucun processus n'a été créé. */
  isolation: IsolationReport | null;
  /** Requêtes du processus isolé coupées par l'isolation (session), tracées au journal de l'exécution (X4-3). */
  blockedRequests?: number;
}

export interface ExtensionHost {
  /** Disponibilité de l'isolation sur ce poste (plateforme activée, bac à sable non désactivé), sans rien créer. */
  status(): IsolationStatus;
  /**
   * Crée un processus isolé, le vérifie, puis seulement alors lui transmet le code ; relaie chaque appel au courtier ;
   * applique les limites ; détruit le processus à la fin. Ne lève pas : toute issue est rendue.
   */
  run(request: HostRunRequest, broker: (call: HostCall, clock: RunClock) => Promise<HostReply>): Promise<HostRunOutcome>;
  /** Arrête une exécution (processus détruit) ; `false` si elle n'est pas en cours. */
  stop(runId: string, reason: string): boolean;
  /** Arrête tout (fermeture de l'application). */
  dispose(): void;
}

const hosts = new WeakMap<object, ExtensionHost>();

/** Branche l'hôte isolé sur une application backend (processus principal ; demande N-1). */
export function registerExtensionHost(app: object, host: ExtensionHost): void {
  hosts.set(app, host);
}

/** Débranche l'hôte (fermeture, essais) : sans hôte, la règle des extensions à code refuse le code (`code-rule.ts`). */
export function unregisterExtensionHost(app: object): void {
  hosts.delete(app);
}

export function extensionHostFor(app: object): ExtensionHost | null {
  return hosts.get(app) ?? null;
}

/** Statut rendu quand aucun hôte n'est branché. */
export const NO_HOST_STATUS: IsolationStatus = {
  available: false,
  platform: 'inconnue',
  mechanism: null,
  reason:
    'Aucun environnement isolé n’est branché dans ce contexte : le code d’une extension n’est pas exécuté (aucun repli dans l’application ni dans un processus ordinaire).',
};
