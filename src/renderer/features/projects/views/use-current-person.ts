/**
 * Personne de l'écran et clé du compte, pour « Mes cartes » (TL3, UC-16) et pour la mémoire du filtre. Même lecture que
 * `currentPerson` de « Mon travail » (fiche « moi » de la liste des personnes, D-319, sinon `profile.get`) : le nom de la fiche, sinon le nom de
 * session du poste ; `null` si rien ou si la lecture échoue. le dossier des projets n'importe pas celui de « Mon travail » (frontières) :
 * la lecture est refaite ici, un essai compare les deux. Aucune écriture.
 */
import { call, onAppEvent } from '../../../api/client';
import { useQuery } from '../../../api/hooks';

export interface ScreenScope {
  /** Nom de la personne de l'écran (égalité stricte avec le champ du responsable) ; `null` : inconnu, « Mes cartes » n'est pas proposé. */
  me: string | null;
  /** Même clé que `ProjectPage` : « local » ; `null` : profil pas encore lu. */
  accountKey: string | null;
}

const UNKNOWN: ScreenScope = { me: null, accountKey: null };

/**
 * Dernière lecture réussie dans l'espace ouvert : une vue ouverte ensuite part d'elle pendant sa propre lecture. Sans elle, chaque
 * changement de vue montrait un instant la vue sans son filtre, et « Exporter… » cliqué à cet instant n'offrait pas « Seulement ce qui est
 * affiché » (passage des parcours du 22/12/2026). Oubliée quand l'espace change.
 */
let known: ScreenScope | null = null;
let watching = false;
function remember(scope: ScreenScope): ScreenScope {
  known = scope;
  if (!watching) {
    watching = true;
    onAppEvent('workspace.changed', () => {
      known = null;
    });
  }
  return scope;
}

/** Personne connue avant toute lecture de la vue. */
export function knownScreenScope(): ScreenScope {
  return known ?? UNKNOWN;
}

/** Personne lue ; un échec est levé (`useQuery` le dit), et la dernière personne connue est oubliée. */
export async function loadScreenScope(): Promise<ScreenScope> {
  try {
    // D-319 : la fiche « moi » de la liste des personnes, sinon le nom du profil (même lecture que `currentPerson`).
    const own = (await call('people.list', undefined).catch(() => null))?.people.find((p) => p.me);
    if (own) return remember({ me: own.name, accountKey: 'local' });
    const name = (await call('profile.get')).name.trim();
    return remember({ me: name ? name : null, accountKey: 'local' });
  } catch (e) {
    known = null;
    throw e;
  }
}

/** Même lecture pour un geste : personne inconnue si elle échoue, chaque geste dit alors ce qu'il ne peut pas faire. */
export const readScreenScope = (): Promise<ScreenScope> => loadScreenScope().catch(() => UNKNOWN);

/** Lecture à l'ouverture de la vue (la dernière connue sert en attendant), relue après un changement de profil ou d'espace. */
export function useCurrentPerson(): ScreenScope {
  const q = useQuery(
    loadScreenScope,
    [],
    (n) => n.some((x) => x.entityKind === 'workspace' || x.entityKind === 'profile'),
  );
  return q.data ?? knownScreenScope();
}
