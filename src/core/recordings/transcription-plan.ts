/**
 * Durées d'une transcription (C2, UC-31) : niveaux d'avertissement avant de lancer, délai du moteur du poste,
 * estimation prudente et durées écrites. Noyau pur, sans accès au disque ni à l'écran.
 *
 * **Tous les seuils ci-dessous sont des hypothèses non mesurées sur le poste du propriétaire.** Seule mesure connue :
 * le chantier M a relevé 0,30 fois la durée de l'audio avec quatre fils et 0,52 avec un seul, sur une machine Linux plus
 * rapide qu'un poste de bureau, hors de l'application (`docs/chantiers/M-fournisseurs.md`) ; l'estimation sans mesure
 * majore donc (0,8). L'essai réel (`docs/qualite/ESSAI_REEL_TRANSCRIPTION.md`) les remplace par ce qu'il rapporte.
 */
import { LOCAL_STT_MAX_SECONDS } from '../providers/localStt';

export const TRANSCRIPTION_PLAN = {
  /** Avertissement : la transcription sera longue. */
  warnFromSeconds: 60 * 60,
  /** « Très long » : la mémoire peut manquer (tout le son est préparé en mémoire) ; on laisse essayer. */
  veryLongFromSeconds: 2 * 60 * 60,
  /** Refus clair au-delà (borne du moteur, une seule source). */
  refuseAboveSeconds: LOCAL_STT_MAX_SECONDS,
  /** Délai du moteur : deux fois la durée du son, entre une et huit heures. */
  timeoutFactor: 2,
  timeoutMinMs: 60 * 60 * 1000,
  timeoutMaxMs: 8 * 60 * 60 * 1000,
  /** Rapport durée de travail / durée du son supposé tant qu'aucune mesure du poste n'existe. */
  cautiousRatio: 0.8,
} as const;

export type DurationLevel = 'ok' | 'long' | 'very_long' | 'refused';

const clean = (seconds: number): number => (Number.isFinite(seconds) && seconds > 0 ? seconds : 0);

/** Durée écrite : « 1 h 12 », « 2 h », « 8 min », « moins d’une minute ». */
export function formatDuration(seconds: number): string {
  const total = Math.round(clean(seconds) / 60);
  if (total < 1) return 'moins d’une minute';
  const h = Math.floor(total / 60);
  const m = total % 60;
  if (h === 0) return `${m} min`;
  return m === 0 ? `${h} h` : `${h} h ${String(m).padStart(2, '0')}`;
}

/** Niveau de la durée et phrase à montrer avant de lancer (aucune phrase sous une heure). */
export function planDuration(seconds: number): { level: DurationLevel; message: string | null } {
  const s = clean(seconds);
  const maxH = Math.round(TRANSCRIPTION_PLAN.refuseAboveSeconds / 3600);
  if (s > TRANSCRIPTION_PLAN.refuseAboveSeconds) {
    return { level: 'refused', message: `Cet enregistrement dure ${formatDuration(s)} : au-delà de ${maxH} h, la transcription n’est pas possible sur ce poste. Découpez l’enregistrement en parties plus courtes.` };
  }
  if (s >= TRANSCRIPTION_PLAN.veryLongFromSeconds) {
    return { level: 'very_long', message: `Cet enregistrement est très long (${formatDuration(s)}). La mémoire du poste peut manquer : vous pouvez essayer, mais découper l’enregistrement est plus sûr.` };
  }
  if (s >= TRANSCRIPTION_PLAN.warnFromSeconds) {
    return { level: 'long', message: `Cet enregistrement est long (${formatDuration(s)}). La transcription prendra du temps ; gardez l’application ouverte jusqu’à la fin.` };
  }
  return { level: 'ok', message: null };
}

/** Délai laissé au moteur du poste (millisecondes) : deux fois la durée du son, entre une et huit heures. */
export function engineTimeoutMs(audioSeconds: number): number {
  const ms = clean(audioSeconds) * 1000 * TRANSCRIPTION_PLAN.timeoutFactor;
  return Math.min(TRANSCRIPTION_PLAN.timeoutMaxMs, Math.max(TRANSCRIPTION_PLAN.timeoutMinMs, ms));
}

/** Durée de travail estimée (secondes) : médiane des rapports mesurés sur ce poste si elle existe, sinon 0,8 fois le son. */
export function estimateSeconds(audioSeconds: number, medianRatio: number | null): number {
  const ratio = medianRatio !== null && Number.isFinite(medianRatio) && medianRatio > 0 ? medianRatio : TRANSCRIPTION_PLAN.cautiousRatio;
  return clean(audioSeconds) * ratio;
}
