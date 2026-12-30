/**
 * Affichage choisi d'une liste (D-561) : colonnes, regroupement et vues enregistrées, gardés dans les préférences de la personne
 * (`lists:<projet>`). L'écran change tout de suite ; l'écriture suit, et un échec est dit sans défaire ce que l'on voit.
 */
import { useState } from 'react';
import type { ListDisplay } from '../../../../core/ui/layout';
import { toApiError } from '../../../api/client';
import { useToast } from '../../../components/toast';
import { screenOwner } from '../../../components/undo/last-gestures';
import { usePrefs } from '../../../shell/menu/usePreferences';
import { NOTHING, changeList, forgetView, saveView, withoutFilter, type GoneView, type ListStore, type SavedViews } from './list-views';

export interface ListDisplayState {
  current: ListDisplay | null;
  saved: SavedViews;
  /** Les choix se gardent d'une ouverture à l'autre. */
  keeps: boolean;
  setCurrent: (display: ListDisplay | null) => void;
  /** Un remplacement est dit, avec « Annuler ». */
  saveAs: (name: string, display: ListDisplay) => Promise<'saved' | 'full' | 'failed'>;
  forget: (name: string) => Promise<void>;
}

export function useListDisplay(projectId: string, viewKey: string): ListDisplayState {
  const prefs = usePrefs();
  const toast = useToast();
  const stored = prefs?.lists?.(projectId)?.lists[viewKey] ?? NOTHING;
  // Ce que l'écran vient de choisir passe devant la lecture, qui arrive après l'écriture.
  const [local, setLocal] = useState<Record<string, ListDisplay | null>>({});
  const place = `${projectId} ${viewKey}`;
  const store: ListStore | null = prefs && !prefs.cannotSaveReason ? { projectId, viewKey, save: prefs.save } : null;
  const show = (current: ListDisplay | null) => setLocal((all) => ({ ...all, [place]: current }));
  const failed = (what: string) => (e: unknown) => toast.error(what, [toApiError(e).message]);
  const announce = (title: string, view: GoneView) => {
    const undo = async (byKey?: true) => {
      const refusal = await view.undo();
      if (refusal) toast.error(refusal);
      else if (byKey) toast.success(`La vue « ${view.name} » est remise.`);
    };
    toast.success(title, { actions: [{ label: 'Annuler', run: (byKey) => undo(byKey).catch(failed(`La vue « ${view.name} » n’a pas été remise`)) }], owner: screenOwner() });
  };
  return {
    current: place in local ? local[place]! : stored.current,
    saved: stored.saved,
    keeps: prefs?.canSave === true,
    setCurrent: (next) => {
      const current = next && withoutFilter(next);
      show(current);
      if (store) void changeList(store, (entry) => ({ ...(entry ?? NOTHING), current })).catch(failed('L’affichage de la liste n’a pas été gardé'));
    },
    saveAs: async (name, display) => {
      if (!store) return 'failed';
      try {
        const { full, replaced } = await saveView(store, name, display);
        if (full) return 'full';
        show(withoutFilter(display));
        if (replaced) announce(`Vue « ${replaced.name} » remplacée`, replaced);
        return 'saved';
      } catch (e) {
        failed('La vue n’a pas été enregistrée')(e);
        return 'failed';
      }
    },
    forget: async (name) => {
      if (!store) return;
      try {
        const view = await forgetView(store, name);
        if (view) announce(`Vue « ${view.name} » supprimée`, view);
      } catch (e) {
        failed(`La vue « ${name} » n’a pas été supprimée`)(e);
      }
    },
  };
}
