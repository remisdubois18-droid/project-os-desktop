/**
 * Accès de l'interface au micro (R-31 ; D2-3 ; pré-câblage P3-3 du moment A des missions 3, D3-6 a). Refusé par
 * défaut ; accordé **seulement pendant une capture armée par le module d'enregistrement** (`recordings`, chantier M :
 * accord d'enregistrement en vigueur, capture démarrée), jamais pour la caméra, l'écran ni une autre permission.
 * Le processus principal consulte `allows()` dans ses gestionnaires de permissions. Un armement expire sans
 * renouvellement (`ttlMs`, au plus `MICROPHONE_MAX_ARM_MS`) : une capture longue le renouvelle ; un arrêt, une pause ou
 * un incident le retire.
 *
 * Son du poste (mandat D-288, tranche rd-0e ; RD-0e) : une capture armée **avec le son du poste** permet en plus une
 * demande d'écran (`getDisplayMedia`, qu'Electron présente au gestionnaire de permissions comme `media` sans type), dont
 * le gestionnaire du processus principal n'accorde que le son `loopback` (`displayMediaGrant`). L'armement porte la
 * source : chaque renouvellement la redit ; la pause, l'arrêt ou un incident la retirent avec le micro.
 *
 * Une seule demande d'écran par capture (relecture de rd-0e) : Electron présente aussi un `getUserMedia` de source
 * `desktop` comme `media` sans type, et celui-ci ne passe jamais par le gestionnaire de demande d'écran. La permission
 * sans type est donc **à usage unique** pour une capture donnée (ni le renouvellement, ni la reprise après une pause ne la
 * rendent) : l'interface la consomme aussitôt après le démarrage ; une seconde demande, de quelque voie que ce soit, est
 * refusée. Reste connu : une demande qui devancerait celle de l'interface dans cet instant ferait échouer, visiblement, la
 * demande de l'interface (capture abandonnée).
 */
import { PosError } from '../../core/contracts/errors';

/** Durée maximale d'un armement sans renouvellement. */
export const MICROPHONE_MAX_ARM_MS = 5 * 60 * 1000;

/** Options d'un armement : `systemAudio` permet aussi le son du poste (demande d'écran, son seul). */
export interface ArmOptions {
  systemAudio?: boolean | undefined;
}

/** Vue d'un module sur l'accès au micro (seul le module `recordings` peut armer). */
export interface MediaGate {
  /** Arme l'accès au micro pour la capture donnée ; renouvelle l'armement de la même capture (la source suit l'appel). */
  armMicrophone(captureId: string, ttlMs: number, options?: ArmOptions): void;
  /** Retire l'armement de la capture donnée (sans effet pour une autre capture). */
  disarmMicrophone(captureId: string): void;
}

/** État d'armement transmis au processus principal (US-017, D-331), qui décide seul des permissions du navigateur. */
export type MicrophoneState = { captureId: string; until: number; systemAudio: boolean } | null;

export class MicrophoneGate implements MediaGate {
  private armed: MicrophoneState = null;
  private readonly listeners = new Set<(state: MicrophoneState) => void>();
  /** Captures dont la demande d'écran (usage unique) a déjà été accordée. */
  private readonly displayUsed = new Set<string>();

  constructor(private readonly now: () => number = Date.now) {}

  armMicrophone(captureId: string, ttlMs: number, options: ArmOptions = {}): void {
    if (!captureId || captureId.length > 128) throw new PosError('VALIDATION', 'Identifiant de capture invalide.');
    if (!Number.isFinite(ttlMs) || ttlMs <= 0 || ttlMs > MICROPHONE_MAX_ARM_MS) {
      throw new PosError('VALIDATION', `Durée d’armement du micro invalide (au plus ${MICROPHONE_MAX_ARM_MS / 60000} minutes).`);
    }
    if (this.armed && this.armed.captureId !== captureId && this.armed.until > this.now()) {
      throw new PosError('CONFLICT', 'Une autre capture utilise déjà le micro.');
    }
    this.armed = { captureId, until: this.now() + ttlMs, systemAudio: options.systemAudio === true };
    this.changed();
  }

  disarmMicrophone(captureId: string): void {
    if (this.armed?.captureId !== captureId) return;
    this.armed = null;
    this.changed();
  }

  /** Armement en cours (copie), pour le processus principal (US-017). */
  snapshot(): MicrophoneState {
    return this.armed ? { ...this.armed } : null;
  }

  /** Reprend l'armement décidé par la partie locale (processus principal, US-017) ; l'expiration reste comptée ici. */
  adopt(state: MicrophoneState): void {
    this.armed = state ? { ...state } : null;
  }

  /** Avis à chaque armement ou désarmement (pas à l'expiration, que chaque côté compte lui-même). */
  onChange(listener: (state: MicrophoneState) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private changed(): void {
    const s = this.snapshot();
    for (const l of this.listeners) l(s);
  }

  /** Vrai tant qu'une capture est armée et non expirée. */
  isMicrophoneArmed(): boolean {
    if (!this.armed) return false;
    if (this.armed.until <= this.now()) {
      this.armed = null;
      return false;
    }
    return true;
  }

  /** Vrai tant qu'une capture armée avec le son du poste est en cours (et non expirée). */
  isSystemAudioArmed(): boolean {
    return this.isMicrophoneArmed() && this.armed?.systemAudio === true;
  }

  /**
   * Décision des gestionnaires de permissions du processus principal : `media` avec l'audio seul (aucune vidéo),
   * pendant une capture armée ; `media` sans type (demande d'écran, rd-0e) pendant une capture armée avec le son du
   * poste seulement, **une fois par capture**, le gestionnaire de demande d'écran n'accordant ensuite que le son. Toute autre permission reste
   * refusée.
   */
  allows(permission: string, mediaTypes: readonly string[] | undefined): boolean {
    if (permission !== 'media' || !mediaTypes) return false;
    if (mediaTypes.length === 0) {
      if (!this.isSystemAudioArmed() || !this.armed || this.displayUsed.has(this.armed.captureId)) return false;
      this.displayUsed.add(this.armed.captureId);
      return true;
    }
    if (mediaTypes.some((t) => t !== 'audio')) return false;
    return this.isMicrophoneArmed();
  }
}

/** Demande d'écran vue par le processus principal (champs utiles de la requête d'Electron). */
export interface DisplayMediaAsk {
  /** Origine de l'interface de l'application (même règle que les autres gestionnaires). */
  trusted: boolean;
  audioRequested: boolean;
  videoRequested: boolean;
  /** La demande vient du cadre principal de la fenêtre qui la fait (jamais d'un cadre inclus). */
  ownTopFrame: boolean;
}

/**
 * Décision du gestionnaire de demande d'écran (rd-0e) : refus (`null`) hors capture armée avec le son du poste, hors
 * interface de l'application, sans son demandé ou depuis un cadre inclus. Sinon, le son du poste (`loopback`) ; quand
 * Chromium exige une image (`getDisplayMedia` la demande toujours), la seule fenêtre qui demande, jamais l'écran ni la
 * fenêtre d'une autre application : l'interface l'arrête aussitôt, sans l'enregistrer.
 */
export function displayMediaGrant(ask: DisplayMediaAsk, systemAudioArmed: boolean): { audio: 'loopback'; ownWindowVideo: boolean } | null {
  if (!systemAudioArmed || !ask.trusted || !ask.audioRequested || !ask.ownTopFrame) return null;
  return { audio: 'loopback', ownWindowVideo: ask.videoRequested };
}

/** Vue d'un module : seul `recordings` arme le micro ; tout autre module reçoit un refus explicite. */
export function scopedMediaGate(gate: MediaGate, moduleId: string): MediaGate {
  if (moduleId === 'recordings') return gate;
  const refuse = (): never => {
    throw new PosError('FORBIDDEN', 'Seul le module d’enregistrement peut utiliser le micro.');
  };
  return { armMicrophone: refuse, disarmMicrophone: refuse };
}
