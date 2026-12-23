/**
 * Accord d'un envoi (chantier `accord-envoi`, suite de l'audit du 21/12/2026) : règle **unique** des trois envois confirmés —
 * messagerie du projet (`mail-service.ts`), courriel et invitation Microsoft 365 (`microsoft/service.ts`), dépôt d'un
 * document dans Microsoft 365 (`microsoft/service-suite.ts`).
 *
 * L'accord est l'empreinte de l'aperçu, et l'aperçu porte sa minute (date du message, identifiants). L'aperçu montré est donc
 * retenu ici avec sa minute : l'envoi refait le même contenu avec **la minute de l'aperçu**, jamais avec celle de l'horloge.
 *
 * - **Durée** : `ACCORD_MINUTES` à partir du dernier affichage. Un aperçu jamais montré par ce processus (application
 *   redémarrée), trop ancien ou postérieur à l'heure du poste (horloge reculée) ne vaut rien.
 * - **Usage unique** : un envoi abouti ou d'issue inconnue consomme son accord **et** tout accord donné sur le même contenu
 *   avant lui (deuxième fenêtre). Seul un aperçu fait à une minute suivante permet de recommencer.
 *
 * En mémoire du processus, comme l'aperçu exigé avant un envoi à une IA (D-344) : fermer puis rouvrir l'espace ne rend pas un
 * accord ; redémarrer l'application les annule tous. Après un redémarrage, la trace en base (`content_sha256`,
 * `connectors.0014`) refuse encore le même contenu jusqu'à la minute annoncée. Un dépôt n'a pas de trace de ce genre : il est
 * alors protégé par le refus d'un nom déjà pris dans le dossier, jamais remplacé.
 */
import { PosError } from '../../../core/contracts/errors';

/** Durée de validité d'un aperçu, en minutes : le temps de relire un compte rendu joint. Choix réversible. */
export const ACCORD_MINUTES = 10;
const MINUTE_MS = 60_000;
/** Au-delà, plus aucun accord antérieur à l'envoi ne peut valoir : l'usage est oublié. */
const USED_KEPT_MS = (ACCORD_MINUTES + 2) * MINUTE_MS;

/** Usage d'un contenu : `minute` est celle de la fin de l'envoi. */
export interface AccordUse {
  fate: 'sent' | 'unknown';
  minute: string;
}

/** `served` : envoi du même contenu fait depuis cet aperçu ; il ne servira plus, quoi que fasse l'horloge du poste. */
const shown = new Map<string, { minute: string; at: number; content: string; served: AccordUse | null }>();
const used = new Map<string, AccordUse>();
const sending = new Set<string>();

/** Début de la minute d'un instant ISO. */
export const minuteOf = (iso: string): string => `${iso.slice(0, 16)}:00.000Z`;

/**
 * Aperçu montré : son empreinte vaut accord pendant `ACCORD_MINUTES`, avec la minute qu'il porte. `content` : empreinte du
 * contenu sans la minute, commune à deux fenêtres.
 */
export function rememberPreview(fingerprint: string, content: string, minute: string, now: string): void {
  const at = Date.parse(now);
  for (const [key, x] of shown) if (at - x.at > ACCORD_MINUTES * MINUTE_MS) shown.delete(key);
  for (const [key, x] of used) if (Math.abs(at - Date.parse(x.minute)) > USED_KEPT_MS) used.delete(key);
  shown.set(fingerprint, { minute, at, content, served: shown.get(fingerprint)?.served ?? null });
}

/** Minute de l'aperçu qui porte cette empreinte, s'il vaut encore ; sinon `null`. */
export function previewMinute(fingerprint: string, now: string): string | null {
  const x = shown.get(fingerprint);
  const age = x ? Date.parse(now) - x.at : -1;
  return x && age >= 0 && age <= ACCORD_MINUTES * MINUTE_MS ? x.minute : null;
}

/** Contrôle de l'accord : aperçu encore valable (`minute`), et contenu inchangé (`fingerprint` refaite avec sa minute). */
export function assertAccord(given: string, minute: string | null, fingerprint: string, what: string): asserts minute is string {
  if (minute === null) throw new PosError('CONFLICT', `Cet aperçu n’est plus valable : il sert pendant ${ACCORD_MINUTES} minutes, tant que Project OS reste ouvert. Revoyez l’aperçu. Rien n’a été envoyé.`);
  if (given !== fingerprint) throw new PosError('CONFLICT', `${what} a changé depuis l’aperçu : revoyez l’aperçu. Rien n’a été envoyé.`);
}

/** Phrases propres à chaque voie d'envoi. */
export interface AccordWords {
  /** « Ce message vient d'être envoyé ». */
  done: string;
  /** Ce qu'il faut vérifier après une issue inconnue. */
  check: string;
  /** « Pour un nouvel envoi ». */
  again: string;
}

/** Refus d'un accord déjà servi ; l'heure annoncée est la première où un nouvel aperçu sera accepté, tue si elle est passée. */
export function usedError(use: AccordUse, now: string, words: AccordWords): PosError {
  const next = Date.parse(use.minute) + MINUTE_MS;
  // Heure du poste, comme le reste de l'écran (`formatDateTime`, MC15-M-4).
  const from = Date.parse(now) < next ? ` à partir de ${new Date(next).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}, heure du poste` : '';
  if (use.fate === 'sent') return new PosError('CONFLICT', `${words.done} : un accord ne sert qu’une fois. ${words.again}, revoyez l’aperçu${from}. Rien n’a été envoyé.`);
  return new PosError('CONFLICT', `Accord déjà consommé : cet envoi a déjà été tenté et son issue est inconnue (${words.check}). ${words.again}, revoyez l’aperçu${from}${from ? ' (avant, l’envoi serait encore refusé)' : ''}. Rien n’a été envoyé.`);
}

export interface AccordReservation {
  /** Envoi abouti ou d'issue inconnue : à appeler **avant** d'écrire la trace, qui peut échouer. */
  consume(fate: AccordUse['fate'], now: string): void;
  /** Fin de l'envoi, dans tous les cas ; sans `consume`, l'accord peut resservir (rien n'est parti). */
  end(): void;
}

/**
 * Réserve l'envoi de ce contenu juste avant de l'envoyer ; refuse s'il est en cours, ou s'il a été envoyé depuis l'aperçu
 * montré (`fingerprint`, `minute`).
 */
export function reserveAccord(fingerprint: string, content: string, minute: string, now: string, words: AccordWords): AccordReservation {
  if (sending.has(content)) throw new PosError('CONFLICT', 'Cet envoi est déjà en cours : un accord ne sert qu’une fois. Rien n’a été envoyé.');
  const served = shown.get(fingerprint)?.served;
  if (served) throw usedError(served, now, words);
  const before = used.get(content);
  if (before && before.minute >= minute) throw usedError(before, now, words);
  sending.add(content);
  return {
    consume: (fate, at) => {
      // Horloge reculée pendant l'envoi : jamais avant la minute de l'aperçu, sans quoi l'aperçu refait dans cette minute servirait.
      const end = minuteOf(at);
      const use: AccordUse = { fate, minute: end > minute ? end : minute };
      used.set(content, use);
      for (const x of shown.values()) if (x.content === content) x.served = use;
    },
    end: () => void sending.delete(content),
  };
}
