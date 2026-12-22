/**
 * Preload (bac à sable) : expose uniquement le pont `window.projectOs` défini par le contrat.
 */
import { contextBridge, ipcRenderer } from 'electron';
import { IPC_EVENT_CHANNEL, IPC_INVOKE_CHANNEL, type AppEventName, type ProjectOsBridge } from '../core/contracts/bridge';
import { unpackResponse } from '../core/contracts/bridge-pack';

const listeners = new Map<string, Set<(payload: unknown) => void>>();

ipcRenderer.on(IPC_EVENT_CHANNEL, (_event, message: { event: AppEventName; payload: unknown }) => {
  listeners.get(message.event)?.forEach((l) => l(message.payload));
});

const bridge: ProjectOsBridge = {
  // Grande réponse de la partie locale emballée en texte (US-017, `bridge-pack.ts`) : déballée ici, jamais par l'écran.
  invoke: async (method, params, options) =>
    unpackResponse(await ipcRenderer.invoke(IPC_INVOKE_CHANNEL, options?.batch === undefined ? { method, params } : { method, params, batch: options.batch })) as never,
  on(event, listener) {
    let set = listeners.get(event);
    if (!set) listeners.set(event, (set = new Set()));
    const l = listener as (payload: unknown) => void;
    set.add(l);
    return () => set!.delete(l);
  },
  platform: process.platform,
};

contextBridge.exposeInMainWorld('projectOs', bridge);

/**
 * Garde de fermeture de la fenêtre (SM-10, ARB-R-17) : une notification SANS donnée du processus principal (« la fenêtre
 * demande à se fermer ») et une réponse booléenne (fermer ou non). Rien d'autre ne passe : ni donnée de l'espace, ni objet
 * d'événement d'Electron (l'écoute ne transmet aucun argument), ni autre canal. Mêmes noms que dans `main.ts`.
 */
const CLOSE_REQUEST_CHANNEL = 'pos:window-close-request';
const CLOSE_ANSWER_CHANNEL = 'pos:window-close-answer';
const closeListeners = new Set<() => void>();
ipcRenderer.on(CLOSE_REQUEST_CHANNEL, () => {
  closeListeners.forEach((l) => l());
});
/**
 * Écritures en attente vidées avant la fermeture de la fenêtre (SAP-01) : notification SANS donnée du processus principal,
 * réponse SANS donnée une fois toutes les écritures de l'écran terminées (réussies ou non). Mêmes noms que dans `main.ts`.
 */
const FLUSH_REQUEST_CHANNEL = 'pos:window-flush-request';
const FLUSH_DONE_CHANNEL = 'pos:window-flush-done';
const flushListeners = new Set<() => unknown>();
ipcRenderer.on(FLUSH_REQUEST_CHANNEL, () => {
  void Promise.allSettled([...flushListeners].map((l) => Promise.resolve().then(l))).then(() => ipcRenderer.send(FLUSH_DONE_CHANNEL));
});
contextBridge.exposeInMainWorld('projectOsClose', {
  onRequest(listener: () => void): () => void {
    closeListeners.add(listener);
    return () => {
      closeListeners.delete(listener);
    };
  },
  answer(close: boolean): void {
    ipcRenderer.send(CLOSE_ANSWER_CHANNEL, close === true);
  },
  /** Écritures à terminer avant la fermeture de la fenêtre ; rend la fonction de retrait. */
  onFlush(listener: () => unknown): () => void {
    flushListeners.add(listener);
    return () => {
      flushListeners.delete(listener);
    };
  },
});
