/**
 * Affichage choisi d'une liste (D-561) : colonnes, regroupement et vues enregistrées, gardés dans les préférences de la personne
 * (`lists:<projet>`). L'écran change tout de suite ; l'écriture suit, et un échec est dit sans défaire ce que l'on voit.
 */
import { useRef, useState } from 'react';
import { SAVED_LISTS_MAX, type ListDisplay, type ListsLayout } from '../../../../core/ui/layout';
import { toApiError } from '../../../api/client';
import { useToast } from '../../../components/toast';
import { usePrefs } from '../../../shell/menu/usePreferences';

type ListEntry = ListsLayout['lists'][string];
const NOTHING: ListEntry = { current: null, saved: [] };
const nameKey = (name: string) => name.trim().toLocaleLowerCase('fr');

/** Vues enregistrées avec celle-ci en plus ; un nom déjà pris est remplacé. `null` : plus de place. */
export function withSaved(saved: ListEntry['saved'], name: string, display: ListDisplay): ListEntry['saved'] | null {
  const at = saved.findIndex((s) => nameKey(s.name) === nameKey(name));
  if (at >= 0) return saved.map((s, i) => (i === at ? { name: name.trim(), display } : s));
  return saved.length >= SAVED_LISTS_MAX ? null : [...saved, { name: name.trim(), display }];
}

export interface ListDisplayState {
  current: ListDisplay | null;
  saved: ListEntry['saved'];
  /** Les choix se gardent d'une ouverture à l'autre. */
  keeps: boolean;
  setCurrent: (display: ListDisplay | null) => void;
  /** Rend `false` s'il n'y a plus de place. */
  saveAs: (name: string, display: ListDisplay) => boolean;
  forget: (name: string) => void;
}

export function useListDisplay(projectId: string, viewKey: string): ListDisplayState {
  const prefs = usePrefs();
  const toast = useToast();
  const stored = prefs?.lists?.(projectId) ?? null;
  // Ce que l'écran vient de choisir passe devant la lecture, qui arrive après l'écriture.
  const [local, setLocal] = useState<Record<string, Partial<ListEntry>>>({});
  const latest = useRef<Record<string, Partial<ListEntry>>>({});
  const queue = useRef<Promise<void>>(Promise.resolve());
  const merged = (key: string, mine: Partial<ListEntry> | undefined): ListEntry => ({ ...(stored?.lists[key] ?? NOTHING), ...mine });
  const entry = merged(viewKey, local[viewKey]);
  // Un choix fait avant la lecture des préférences ne garde que lui-même : les vues enregistrées ne sont pas remplacées par « aucune ».
  const write = (next: Partial<ListEntry>) => {
    latest.current = { ...latest.current, [viewKey]: { ...latest.current[viewKey], ...next } };
    setLocal(latest.current);
    if (!prefs?.canSave) return;
    const lists = { ...(stored?.lists ?? {}), ...Object.fromEntries(Object.entries(latest.current).map(([key, mine]) => [key, merged(key, mine)])) };
    queue.current = queue.current
      .then(() => prefs.save(`lists:${projectId}`, { format: 'project-os/ui-lists', version: 1, projectId, lists }))
      .catch((e: unknown) => toast.error('L’affichage de la liste n’a pas été gardé', [toApiError(e).message]));
  };
  return {
    current: entry.current,
    saved: entry.saved,
    keeps: prefs?.canSave === true,
    setCurrent: (current) => write({ current }),
    saveAs: (name, display) => {
      const saved = withSaved(entry.saved, name, display);
      if (!saved) return false;
      write({ current: display, saved });
      return true;
    },
    forget: (name) => write({ saved: entry.saved.filter((s) => s.name !== name) }),
  };
}
