/**
 * Accès de l'interface au micro (R-31 ; D2-3 ; pré-câblage P3-3 du moment A des missions 3, D3-6 a). Refusé par
 * défaut ; accordé **seulement pendant une capture armée par le module d'enregistrement** (`recordings`, chantier M :
 * accord d'enregistrement en vigueur, capture démarrée), jamais pour la caméra, l'écran ni une autre permission.
 * Le processus principal consulte `allows()` dans ses gestionnaires de permissions. Un armement expire sans
 * renouvellement (`ttlMs`, au plus `MICROPHONE_MAX_ARM_MS`) : une capture longue le renouvelle ; un arrêt, une pause ou
 * un incident le retire.
 */
import { PosError } from '../../core/contracts/errors';

/** Durée maximale d'un armement sans renouvellement. */
export const MICROPHONE_MAX_ARM_MS = 5 * 60 * 1000;

/** Vue d'un module sur l'accès au micro (seul le module `recordings` peut armer). */
export interface MediaGate {
  /** Arme l'accès au micro pour la capture donnée ; renouvelle l'armement de la même capture. */
  armMicrophone(captureId: string, ttlMs: number): void;
  /** Retire l'armement de la capture donnée (sans effet pour une autre capture). */
  disarmMicrophone(captureId: string): void;
}

export class MicrophoneGate implements MediaGate {
  private armed: { captureId: string; until: number } | null = null;

  constructor(private readonly now: () => number = Date.now) {}

  armMicrophone(captureId: string, ttlMs: number): void {
    if (!captureId || captureId.length > 128) throw new PosError('VALIDATION', 'Identifiant de capture invalide.');
    if (!Number.isFinite(ttlMs) || ttlMs <= 0 || ttlMs > MICROPHONE_MAX_ARM_MS) {
      throw new PosError('VALIDATION', `Durée d’armement du micro invalide (au plus ${MICROPHONE_MAX_ARM_MS / 60000} minutes).`);
    }
    if (this.armed && this.armed.captureId !== captureId && this.armed.until > this.now()) {
      throw new PosError('CONFLICT', 'Une autre capture utilise déjà le micro.');
    }
    this.armed = { captureId, until: this.now() + ttlMs };
  }

  disarmMicrophone(captureId: string): void {
    if (this.armed?.captureId === captureId) this.armed = null;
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

  /**
   * Décision des gestionnaires de permissions du processus principal : `media` avec l'audio seul (aucune vidéo),
   * pendant une capture armée. Toute autre permission reste refusée.
   */
  allows(permission: string, mediaTypes: readonly string[] | undefined): boolean {
    if (permission !== 'media') return false;
    if (!mediaTypes || mediaTypes.length === 0 || mediaTypes.some((t) => t !== 'audio')) return false;
    return this.isMicrophoneArmed();
  }
}

/** Vue d'un module : seul `recordings` arme le micro ; tout autre module reçoit un refus explicite. */
export function scopedMediaGate(gate: MediaGate, moduleId: string): MediaGate {
  if (moduleId === 'recordings') return gate;
  const refuse = (): never => {
    throw new PosError('FORBIDDEN', 'Seul le module d’enregistrement peut utiliser le micro.');
  };
  return { armMicrophone: refuse, disarmMicrophone: refuse };
}
