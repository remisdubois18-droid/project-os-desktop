import { PosError } from '../../core/contracts/errors';

/**
 * Lecture des colonnes JSON persistées : seule une vraie absence optionnelle prend le
 * repli. Une valeur illisible n'est jamais remplacée silencieusement avant une écriture.
 * Le repli décrit aussi la forme attendue (objet/tableau) lorsqu'elle est connue.
 */
export function parseJson<T>(text: unknown, fallback: T): T {
  if (text === null || text === undefined) return fallback;
  let value: unknown;
  try {
    if (typeof text !== 'string') throw new Error('type de colonne inattendu');
    value = JSON.parse(text);
    if (Array.isArray(fallback) && !Array.isArray(value)) throw new Error('tableau attendu');
    if (fallback !== null && typeof fallback === 'object' && !Array.isArray(fallback) &&
        (value === null || typeof value !== 'object' || Array.isArray(value))) throw new Error('objet attendu');
  } catch {
    // Ne pas recopier le contenu potentiellement sensible dans les journaux d'erreur.
    throw new PosError('WORKSPACE_INVALID', 'Une donnée JSON enregistrée est illisible ou de forme invalide. Elle a été conservée sans modification : faites une copie du dossier de l’Espace de travail pour sa récupération.');
  }
  return value as T;
}

/** Texte JSON venu d'ailleurs ; `null` : illisible. SQLite en accepte que `JSON.parse` refuse, par exemple suivi d'un caractère nul. */
export function readJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}
