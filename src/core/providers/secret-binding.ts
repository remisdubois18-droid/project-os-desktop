/**
 * Secret **lié à son adresse** (revue du moment C de la relance 1, R1-M-1) : la valeur conservée dans le coffre du poste
 * porte l'origine (protocole, hôte, port) et, s'il y a lieu, l'identifiant pour lesquels le secret a été saisi. À
 * l'usage, un secret lié à une autre origine ou à un autre identifiant n'est **jamais envoyé** : il est « à
 * ressaisir ». Ainsi un changement d'adresse fait sur un autre poste, ou une sauvegarde restaurée avec une autre
 * adresse, ne fait jamais partir le secret de ce poste vers le nouvel hôte. Fonctions pures.
 */

interface Bound {
  v: 1;
  origin: string;
  username: string;
  secret: string;
}

/** Valeur à conserver dans le coffre. */
export function bindSecret(secret: string, origin: string, username = ''): string {
  const b: Bound = { v: 1, origin, username, secret };
  return JSON.stringify(b);
}

export type BoundSecret =
  | { state: 'absent'; secret: null }
  | { state: 'ok'; secret: string }
  /** Secret lié à une autre adresse ou à un autre identifiant (ou valeur illisible) : jamais envoyé, à ressaisir. */
  | { state: 'other-address'; secret: null; raw: string };

/** Lecture d'une valeur du coffre pour une origine et un identifiant donnés. */
export function readBoundSecret(stored: string | null, origin: string | null, username = ''): BoundSecret {
  if (stored === null) return { state: 'absent', secret: null };
  let b: Partial<Bound> | null = null;
  try {
    b = JSON.parse(stored) as Partial<Bound>;
  } catch {
    b = null;
  }
  if (!b || b.v !== 1 || typeof b.secret !== 'string' || typeof b.origin !== 'string') return { state: 'other-address', secret: null, raw: stored };
  if (!origin || b.origin !== origin || (b.username ?? '') !== username) return { state: 'other-address', secret: null, raw: b.secret };
  return { state: 'ok', secret: b.secret };
}

/** Le secret en clair d'une valeur du coffre, quelle que soit son adresse (seulement pour le masquer dans un message). */
export function rawSecret(stored: string | null): string | null {
  if (stored === null) return null;
  try {
    const b = JSON.parse(stored) as Partial<Bound>;
    return typeof b.secret === 'string' ? b.secret : stored;
  } catch {
    return stored;
  }
}

export const SECRET_OTHER_ADDRESS =
  'Le secret enregistré sur ce poste a été saisi pour une autre adresse ou un autre identifiant : il n’est jamais envoyé ailleurs. Ressaisissez-le pour l’adresse actuelle.';
