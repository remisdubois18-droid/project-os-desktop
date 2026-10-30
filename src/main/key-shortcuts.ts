/**
 * Réglage des touches `f` et `x` du filtre des vues d'un projet, côté poste (TL3, UC-16) : un seul interrupteur, activé au départ.
 * Réglage de ce poste (`settings.json`), jamais dans l'espace, jamais synchronisé, jamais sauvegardé avec lui. Même forme que
 * `board-reminders.ts`, sans notification ni service d'arrière-plan.
 */
import type { ShortcutSettings } from '../core/contracts/api/shell';

export type { ShortcutSettings };

/** Magasin de réglages du poste (`AppSettingsStore`), réduit à ce qui sert ici. */
export interface ShortcutSettingsStore {
  get(): { keyShortcuts?: boolean | undefined };
  update(fn: (draft: { keyShortcuts?: boolean | undefined }) => void): unknown;
}

/** Absent ou illisible : activé. */
export function readShortcutSettings(store: Pick<ShortcutSettingsStore, 'get'>): ShortcutSettings {
  return { enabled: store.get().keyShortcuts ?? true };
}

export function writeShortcutSettings(store: ShortcutSettingsStore, patch: ShortcutSettings): ShortcutSettings {
  store.update((draft) => {
    draft.keyShortcuts = patch.enabled;
  });
  return readShortcutSettings(store);
}

export interface KeyShortcutsDeps {
  read: () => ShortcutSettings;
  write: (patch: ShortcutSettings) => ShortcutSettings;
}

export class KeyShortcuts {
  constructor(private readonly deps: KeyShortcutsDeps) {}

  getSettings(): ShortcutSettings {
    return this.deps.read();
  }

  setSettings(patch: ShortcutSettings): ShortcutSettings {
    return this.deps.write(patch);
  }
}
