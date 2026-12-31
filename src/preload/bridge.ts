/** Pont vers la partie locale, commun à la fenêtre principale et à la fenêtre « à côté » : chacune a son canal d'appel, seul le principal décide. */
import { ipcRenderer } from 'electron';
import { IPC_EVENT_CHANNEL, type AppEventName, type ProjectOsBridge } from '../core/contracts/bridge';
import { unpackResponse } from '../core/contracts/bridge-pack';

export function bridgeOver(channel: string): ProjectOsBridge {
  const listeners = new Map<string, Set<(payload: unknown) => void>>();
  ipcRenderer.on(IPC_EVENT_CHANNEL, (_event, message: { event: AppEventName; payload: unknown }) => {
    listeners.get(message.event)?.forEach((l) => l(message.payload));
  });
  return {
    // Grande réponse de la partie locale emballée en texte (US-017, `bridge-pack.ts`) : déballée ici, jamais par l'écran.
    invoke: async (method, params, options) => unpackResponse(await ipcRenderer.invoke(channel, options?.batch === undefined ? { method, params } : { method, params, batch: options.batch })) as never,
    on(event, listener) {
      let set = listeners.get(event);
      if (!set) listeners.set(event, (set = new Set()));
      const l = listener as (payload: unknown) => void;
      set.add(l);
      return () => set!.delete(l);
    },
    platform: process.platform,
  };
}
