/**
 * Personne de l'écran et clé du compte, pour « Mes cartes » (TL3, UC-16) et pour la mémoire du filtre. Même lecture que
 * `currentPerson` de « Mon travail » (fiche « moi » de la liste des personnes, D-319, sinon `profile.get`) : le nom de la fiche, sinon le nom de
 * session du poste ; `null` si rien ou si la lecture échoue. le dossier des projets n'importe pas celui de « Mon travail » (frontières) :
 * la lecture est refaite ici, un essai compare les deux. Aucune écriture.
 */
import { call } from '../../../api/client';
import { useQuery } from '../../../api/hooks';

export interface ScreenScope {
  /** Nom de la personne de l'écran (égalité stricte avec le champ du responsable) ; `null` : inconnu, « Mes cartes » n'est pas proposé. */
  me: string | null;
  /** Même clé que `ProjectPage` : « local » ; `null` : profil pas encore lu. */
  accountKey: string | null;
}

export async function readScreenScope(): Promise<ScreenScope> {
  try {
    // D-319 : la fiche « moi » de la liste des personnes, sinon le nom du profil (même lecture que `currentPerson`).
    const own = (await call('people.list', undefined).catch(() => null))?.people.find((p) => p.me);
    if (own) return { me: own.name, accountKey: 'local' };
    const name = (await call('profile.get')).name.trim();
    return { me: name ? name : null, accountKey: 'local' };
  } catch {
    return { me: null, accountKey: null };
  }
}

/** Lecture une fois à l'ouverture de la vue, relue après un changement de compte ou d'espace. */
export function useCurrentPerson(): ScreenScope {
  const q = useQuery(
    readScreenScope,
    [],
    (n) => n.some((x) => x.entityKind.startsWith('access_') || x.entityKind === 'workspace' || x.entityKind === 'profile'),
  );
  return q.data ?? { me: null, accountKey: null };
}
