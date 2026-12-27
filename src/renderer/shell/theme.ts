/**
 * UI-SOMBRE — thème de l'interface : « Clair », « Sombre » ou « Comme le système ». Le choix est gardé **par poste**
 * (stockage local du navigateur de l'application, jamais dans l'espace de travail ni sur un serveur) et appliqué à la
 * racine du document par l'attribut `data-theme` (`light` | `dark`) ; toutes les couleurs sont des variables de `jetons.css`.
 * Sans choix enregistré, « Clair » s'applique : l'interface reste telle qu'avant.
 * Le fond de la fenêtre native suit (D-649) : `<meta name="theme-color">` le donne à la partie principale, qui le garde pour le lancement suivant.
 */
import { WINDOW_BACKGROUND } from '../../core/ui/window-background';

export type ThemeChoice = 'clair' | 'sombre' | 'systeme';
export type ResolvedTheme = 'light' | 'dark';

export const THEME_CHOICES: readonly { value: ThemeChoice; label: string }[] = [
  { value: 'clair', label: 'Clair' },
  { value: 'sombre', label: 'Sombre' },
  { value: 'systeme', label: 'Comme le système' },
];

export const THEME_STORAGE_KEY = 'projectos.ui.theme';

/** Partie du stockage utilisée (compatible `localStorage`). */
export interface ThemeStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export function parseThemeChoice(value: unknown): ThemeChoice {
  return value === 'sombre' || value === 'systeme' || value === 'clair' ? value : 'clair';
}

export function resolveTheme(choice: ThemeChoice, systemDark: boolean): ResolvedTheme {
  return choice === 'sombre' || (choice === 'systeme' && systemDark) ? 'dark' : 'light';
}

export function readStoredThemeChoice(storage: ThemeStorage | null): ThemeChoice {
  try {
    return parseThemeChoice(storage?.getItem(THEME_STORAGE_KEY));
  } catch {
    return 'clair';
  }
}

export function writeStoredThemeChoice(choice: ThemeChoice, storage: ThemeStorage | null): void {
  try {
    storage?.setItem(THEME_STORAGE_KEY, choice);
  } catch {
    // Stockage refusé : le choix vaut pour la session seulement.
  }
}

/** Élément racine : seulement ce que le thème y pose. */
export interface ThemeRoot {
  setAttribute(name: string, value: string): void;
  style: { colorScheme: string };
}

export function applyTheme(root: ThemeRoot, choice: ThemeChoice, systemDark: boolean): ResolvedTheme {
  const theme = resolveTheme(choice, systemDark);
  root.setAttribute('data-theme', theme);
  root.style.colorScheme = theme;
  return theme;
}

// ---- État du poste (un seul, partagé par le branchement et le panneau) ----

const QUERY = '(prefers-color-scheme: dark)';
const listeners = new Set<() => void>();
let current: ThemeChoice = 'clair';
let installed = false;

const storage = (): ThemeStorage | null => {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
};
const systemDark = (): boolean => typeof matchMedia === 'function' && matchMedia(QUERY).matches;
/** Couleur annoncée par la page : une seule balise, créée au premier besoin. */
const announceBackground = (theme: ResolvedTheme) => {
  let meta = document.head?.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  if (!meta) {
    if (!document.head) return;
    meta = document.createElement('meta');
    meta.name = 'theme-color';
    document.head.append(meta);
  }
  meta.content = WINDOW_BACKGROUND[theme];
};
const apply = () => {
  if (typeof document !== 'undefined') announceBackground(applyTheme(document.documentElement, current, systemDark()));
  listeners.forEach((l) => l());
};

export const getThemeChoice = (): ThemeChoice => current;
export const subscribeTheme = (l: () => void): (() => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};

/** Choisit le thème du poste : appliqué tout de suite, gardé pour les ouvertures suivantes. */
export function setThemeChoice(choice: ThemeChoice): void {
  current = choice;
  writeStoredThemeChoice(choice, storage());
  apply();
}

/** Au démarrage : relit le choix du poste, l'applique, suit le système et suit une autre fenêtre du même poste (événement `storage`). */
export function installTheme(): void {
  if (installed) return;
  installed = true;
  current = readStoredThemeChoice(storage());
  apply();
  if (typeof matchMedia === 'function') matchMedia(QUERY).addEventListener('change', () => current === 'systeme' && apply());
  // Une seconde fenêtre change le choix (ou vide le stockage : clé nulle) : celle-ci le relit et l'applique.
  if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
    window.addEventListener('storage', (e: { key: string | null }) => {
      if (e.key !== null && e.key !== THEME_STORAGE_KEY) return;
      current = readStoredThemeChoice(storage());
      apply();
    });
  }
}
