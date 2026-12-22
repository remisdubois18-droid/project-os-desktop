/**
 * Taille du texte de l'interface (DSA-23, audit du 21/12/2026) : « Normale », « Grande » ou « Très grande », gardée **par poste**
 * à côté du thème (`theme.ts`) et posée sur la racine du document (`data-text-size`, `accessibilite.css`). Seul le texte grandit,
 * avec ce qui se mesure en `rem` ; pour tout agrandir, le zoom de la fenêtre (Ctrl + +) reste là et s'ajoute à ce réglage.
 */
export type TextSize = 'normale' | 'grande' | 'tres-grande';

/** `px` : taille de base du texte, pour l'aperçu du réglage ; les valeurs appliquées sont dans `accessibilite.css`. */
export const TEXT_SIZES: readonly { value: TextSize; label: string; px: number }[] = [
  { value: 'normale', label: 'Normale', px: 14 },
  { value: 'grande', label: 'Grande', px: 16 },
  { value: 'tres-grande', label: 'Très grande', px: 18 },
];

export const TEXT_SIZE_STORAGE_KEY = 'projectos.ui.text-size';

export function parseTextSize(value: unknown): TextSize {
  return TEXT_SIZES.find((s) => s.value === value)?.value ?? 'normale';
}

const listeners = new Set<() => void>();
let current: TextSize = 'normale';
let installed = false;

const read = (): TextSize => {
  try {
    return parseTextSize(typeof localStorage === 'undefined' ? null : localStorage.getItem(TEXT_SIZE_STORAGE_KEY));
  } catch {
    return 'normale';
  }
};

const apply = () => {
  if (typeof document !== 'undefined') {
    if (current === 'normale') document.documentElement.removeAttribute('data-text-size');
    else document.documentElement.setAttribute('data-text-size', current);
  }
  listeners.forEach((l) => l());
};

export const getTextSize = (): TextSize => current;
export const subscribeTextSize = (l: () => void): (() => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};

export function setTextSize(size: TextSize): void {
  current = size;
  try {
    localStorage.setItem(TEXT_SIZE_STORAGE_KEY, size);
  } catch {
    // Stockage refusé : le choix vaut pour la session seulement.
  }
  apply();
}

/** Au démarrage : relit le choix du poste, l'applique et suit une autre fenêtre du même poste. */
export function installTextSize(): void {
  if (installed) return;
  installed = true;
  current = read();
  apply();
  if (typeof window === 'undefined') return;
  window.addEventListener('storage', (e: { key: string | null }) => {
    if (e.key !== null && e.key !== TEXT_SIZE_STORAGE_KEY) return;
    current = read();
    apply();
  });
}
