/**
 * Réglage du poste « raccourcis du filtre » (lu et écrit au poste, jamais dans le projet). Mis à part pour que le filtre
 * commun (`use-shared-filter.ts`) n'appelle lui-même aucune méthode (essai `tl3-sans-effet`).
 */
import { call } from '../../../api/client';

export const readFilterShortcutSetting = () => call('shell.getShortcutSettings', undefined);
export const writeFilterShortcutSetting = (enabled: boolean) => call('shell.setShortcutSettings', { enabled });
