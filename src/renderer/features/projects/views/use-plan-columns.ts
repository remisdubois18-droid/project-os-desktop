/**
 * Colonnes du planning choisies par la personne (D-941), gardées dans ses préférences (`plan:<projet>`), par vue. L'écran change tout de suite ; l'écriture
 * suit, dans une file unique qui relit d'abord, et un échec est dit sans défaire ce que l'on voit.
 */
import { useState } from 'react';
import { planScope, type PlanLayout } from '../../../../core/ui/layout';
import { call, toApiError } from '../../../api/client';
import { usePrefs, type Preferences } from '../../../shell/menu/usePreferences';

let tail: Promise<unknown> = Promise.resolve();
function keepColumns(save: Preferences['save'], projectId: string, viewKey: string, columns: string[] | null): Promise<void> {
  const scope = planScope(projectId);
  const run = async () => {
    const doc = (await call('ui.getPreferences', undefined)).entries.find((e) => e.scope === scope)?.data as PlanLayout | undefined;
    // Par les préférences partagées, qui se relisent : l'écran rouvert retrouve ce choix.
    await save(scope, { format: 'project-os/ui-plan', version: 1, projectId, views: { ...doc?.views, [viewKey]: { columns } } });
  };
  const done = tail.then(run, run);
  tail = done.catch(() => undefined);
  return done;
}

/** `null` : aucun choix, les colonnes suivent la largeur du tableau. */
export function usePlanColumns(projectId: string, viewKey: string, onFailed: (text: string) => void): [readonly string[] | null, (columns: string[] | null) => void] {
  const prefs = usePrefs();
  // Ce que l'écran vient de choisir passe devant la lecture, qui arrive après l'écriture.
  const [local, setLocal] = useState<Record<string, string[] | null>>({});
  const place = `${projectId} ${viewKey}`;
  const stored = prefs?.plan?.(projectId)?.views[viewKey]?.columns ?? null;
  const columns = place in local ? local[place]! : stored;
  const choose = (next: string[] | null) => {
    setLocal((all) => ({ ...all, [place]: next }));
    if (prefs && !prefs.cannotSaveReason) void keepColumns(prefs.save, projectId, viewKey, next).catch((e: unknown) => onFailed(`Les colonnes du planning n’ont pas été gardées : ${toApiError(e).message}`));
  };
  return [columns, choose];
}
