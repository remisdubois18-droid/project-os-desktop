/**
 * Accords d'exécution planifiée d'extension liés à CE poste, rangés hors base dans les réglages du poste (D-1476), sur le modèle
 * des connexions choisies sur ce poste (D-1200, `connectors/places.ts`). L'accord porte déjà le poste où il a été donné (`node`),
 * mais ce champ vit dans la base de l'espace, qu'une autre personne peut avoir trafiquée avant de la donner. Le lien d'ici, lui,
 * n'est jamais dans l'espace : une planification ne tourne que si elle figure aussi ici, avec le même moment que l'accord.
 */
import type { AppSettingsStore } from '../../app/settings';

interface SchedulePlaceGrant {
  id: string;
  granted_at: string;
}

/** Note qu'une planification vient d'être accordée sur ce poste. */
export function recordSchedulePlace(settings: AppSettingsStore, workspaceId: string, grantId: string, at: string): void {
  settings.update((draft) => {
    const places = { ...draft.extensionSchedulePlaces[workspaceId] };
    places[grantId] = { at };
    draft.extensionSchedulePlaces[workspaceId] = places;
  });
}

/** Oublie des planifications de ce poste (accord retiré, extension désinstallée). */
export function forgetSchedulePlaces(settings: AppSettingsStore, workspaceId: string, grantIds: readonly string[]): void {
  if (grantIds.length === 0) return;
  settings.update((draft) => {
    const places = draft.extensionSchedulePlaces[workspaceId];
    if (!places) return;
    const kept = { ...places };
    let changed = false;
    for (const id of grantIds)
      if (id in kept) {
        delete kept[id];
        changed = true;
      }
    if (!changed) return;
    if (Object.keys(kept).length === 0) delete draft.extensionSchedulePlaces[workspaceId];
    else draft.extensionSchedulePlaces[workspaceId] = kept;
  });
}

/** Vrai si cette planification a été accordée sur ce poste, pour l'accord qu'elle porte maintenant (même moment). */
export function scheduleBoundHere(settings: AppSettingsStore, workspaceId: string, grant: SchedulePlaceGrant): boolean {
  const record = settings.get().extensionSchedulePlaces[workspaceId]?.[grant.id];
  return record !== undefined && record.at === grant.granted_at;
}

/** À l'ouverture : ne garde que les planifications encore vivantes (un accord retiré ou absent ne laisse rien). */
export function pruneSchedulePlaces(settings: AppSettingsStore, workspaceId: string, liveGrantIds: ReadonlySet<string>): void {
  const places = settings.get().extensionSchedulePlaces[workspaceId];
  if (!places) return;
  const kept = Object.entries(places).filter(([id]) => liveGrantIds.has(id));
  if (kept.length === Object.keys(places).length) return;
  settings.update((draft) => {
    if (kept.length === 0) delete draft.extensionSchedulePlaces[workspaceId];
    else draft.extensionSchedulePlaces[workspaceId] = Object.fromEntries(kept);
  });
}
