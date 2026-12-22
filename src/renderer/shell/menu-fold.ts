/**
 * Menu de gauche repliable à toute largeur (ERG-04, audit du 21/12/2026). Trois tailles de fenêtre, zoom compris :
 * - petite (720 px et moins) : le menu s'ouvre par-dessus la page, à la demande (UI-12) ; rien n'est retenu ;
 * - moyenne (moins de 1200 px, soit le zoom de 150 % sur un écran de 1366 px) : replié au départ, pour laisser la place au
 *   contenu ;
 * - grande : montré au départ.
 * En fenêtre moyenne ou grande, le bouton « Menu » le montre ou le masque ; ce choix est retenu **sur ce poste**, à part pour
 * chacune de ces deux tailles : masquer le menu au grand zoom ne le masque pas en temps normal. Le contenu et l'ordre du menu
 * ne changent pas (D-348, D-443).
 */
export type WindowSize = 'petite' | 'moyenne' | 'grande';

/** Largeurs limites, les mêmes que dans `accessibilite.css` et `styles.css`. */
export const SMALL_QUERY = '(max-width: 720px)';
export const MEDIUM_QUERY = '(max-width: 1199.98px)';

const STORAGE_KEYS = { moyenne: 'projectos.ui.menu.moyenne', grande: 'projectos.ui.menu.grande' } as const;

type FoldStorage = Pick<Storage, 'getItem' | 'setItem'>;

const stationStorage = (): FoldStorage | null => {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
};

export function windowSize(match: ((query: string) => { matches: boolean }) | undefined = typeof matchMedia === 'function' ? matchMedia : undefined): WindowSize {
  if (!match) return 'grande';
  if (match(SMALL_QUERY).matches) return 'petite';
  return match(MEDIUM_QUERY).matches ? 'moyenne' : 'grande';
}

/** Le menu est-il montré à côté de la page ? Le choix du poste pour cette taille, sinon la règle de départ. */
export function menuShown(size: WindowSize, storage: FoldStorage | null = stationStorage()): boolean {
  if (size === 'petite') return false;
  try {
    const kept = storage?.getItem(STORAGE_KEYS[size]);
    if (kept === 'montre') return true;
    if (kept === 'masque') return false;
  } catch {
    // Stockage refusé : la règle de départ s'applique.
  }
  return size === 'grande';
}

export function keepMenuShown(size: WindowSize, shown: boolean, storage: FoldStorage | null = stationStorage()): void {
  if (size === 'petite') return;
  try {
    storage?.setItem(STORAGE_KEYS[size], shown ? 'montre' : 'masque');
  } catch {
    // Stockage refusé : le choix vaut pour la session seulement.
  }
}

/** Prévient à chaque changement de taille de fenêtre (redimensionnement ou zoom) ; rend la fonction d'arrêt. */
export function onWindowSize(listener: (size: WindowSize) => void): () => void {
  if (typeof matchMedia !== 'function') return () => undefined;
  const lists = [matchMedia(SMALL_QUERY), matchMedia(MEDIUM_QUERY)];
  const onChange = () => listener(windowSize());
  lists.forEach((l) => l.addEventListener('change', onChange));
  return () => lists.forEach((l) => l.removeEventListener('change', onChange));
}
