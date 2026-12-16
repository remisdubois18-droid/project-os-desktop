import { useEffect, useState } from 'react';

export type ThemeName = 'light' | 'dark';

const read = (): ThemeName => (globalThis.document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light');

/**
 * Thème posé par `shell/theme.ts` sur la racine (`data-theme`), suivi en direct. Sert aux composants tiers qui lisent les
 * couleurs une seule fois au montage (quadrillage du Gantt SVAR) : les remonter au changement de thème (`key`).
 */
export function useThemeName(): ThemeName {
  const [name, setName] = useState<ThemeName>(read);
  useEffect(() => {
    const observer = new MutationObserver(() => setName(read()));
    observer.observe(globalThis.document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    return () => observer.disconnect();
  }, []);
  return name;
}
