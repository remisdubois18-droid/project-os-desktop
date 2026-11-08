/**
 * Versions d'une méthode (SM-11, UC-13, ARB-I-06, ARB-R-08) — logique pure, partagée par le serveur (calcul de la version de
 * restauration) et par l'écran (phrases annoncées) : un seul calcul, donc une seule version annoncée et appliquée.
 */
import type { MethodStatus } from '../contracts/method';
import { bumpMinor, compareSemver, maxSemver } from '../domain/semver';

/** Libellés de la colonne « État » (Q-MOT, D-139) ; la valeur stockée d'une version archivée reste `deprecated` (TARGET §7). */
export const METHOD_STATE_LABELS: Record<MethodStatus, string> = { draft: 'Brouillon', published: 'Publiée', deprecated: 'Archivée' };

export interface RestoreTarget {
  /** Version à laquelle le brouillon archivé sera restauré. */
  version: string;
  /** Vrai quand la version d'origine est gardée. */
  kept: boolean;
  /** Pourquoi elle ne l'est pas : version déjà prise, ou plus ancienne qu'une version diffusée. */
  because: 'taken' | 'older' | null;
  /** La version qui empêche de garder la version d'origine (la même si elle est prise, la plus récente diffusée sinon). */
  blockedBy: string | null;
}

/**
 * Cible d'une restauration (ARB-I-06 (3)) : la version d'origine si elle est libre **et** supérieure à la dernière version
 * diffusée de la clé ; sinon la mineure suivante du maximum de la clé (comme `createDraft`).
 * @param existing toutes les versions de la clé aujourd'hui (brouillons compris)
 * @param released les versions diffusées de la clé (publiées ou archivées, jamais les brouillons)
 */
export function restoreTarget(archived: string, existing: readonly string[], released: readonly string[]): RestoreTarget {
  if (existing.includes(archived)) return { version: bumpMinor(maxSemver([...existing]) ?? archived), kept: false, because: 'taken', blockedBy: archived };
  const latest = maxSemver([...released]);
  if (latest !== null && compareSemver(archived, latest) <= 0) {
    return { version: bumpMinor(maxSemver([...existing, ...released]) ?? latest), kept: false, because: 'older', blockedBy: latest };
  }
  return { version: archived, kept: true, because: null, blockedBy: null };
}

/** Phrase montrée avant la restauration (E12). */
export function restoreAnnouncement(archived: string, t: RestoreTarget): string {
  if (t.kept) return `Il sera restauré en version ${t.version}.`;
  return t.because === 'older'
    ? `Il sera restauré en version ${t.version} : la version ${t.blockedBy}, plus récente, existe déjà.`
    : `Il sera restauré en version ${t.version} : la version ${archived} existe déjà.`;
}

/** Phrase montrée après la restauration (canon ARB-I-06 (3)). */
export function restoredSentence(archived: string, t: RestoreTarget): string {
  if (t.kept) return `Le brouillon est restauré en version ${t.version}.`;
  return t.because === 'older'
    ? `Le brouillon est restauré en version ${t.version} : la version ${t.blockedBy}, plus récente, existe déjà.`
    : `Le brouillon est restauré en version ${t.version} : la version ${archived} existe déjà.`;
}

/** Projets qui utilisent encore une version archivée : jamais « (s) ». */
export function projectsUsingPhrase(n: number): string {
  if (n <= 0) return 'aucun projet ne l’utilise';
  return n === 1 ? '1 projet qui l’utilise continue' : `${n} projets qui l’utilisent continuent`;
}

/** Phrase de refus d'une création sous une clé gardée par un brouillon archivé (jamais la clé technique). */
export const ARCHIVED_NAME_TAKEN = 'Ce nom court est déjà pris par un brouillon archivé : restaurez-le depuis « Brouillons archivés », ou choisissez un autre nom court.';
/** Phrase de refus d'une restauration dont la version annoncée n'est plus celle du calcul. */
export const RESTORE_VERSION_CHANGED = 'La version de restauration a changé depuis l’ouverture de la liste : rouvrez « Brouillons archivés ».';
/** Restauration refusée : une autre méthode porte aujourd'hui ce nom (constats 1, 6, 10). Aucune clé technique. */
export const RESTORE_OTHER_METHOD = 'Ce brouillon archivé appartient à une autre méthode que celle qui porte aujourd’hui ce nom : rien n’a été restauré.';
