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
/**
 * Verrouillage de l'espace (FDP-04, D-465) : le processus principal demande à l'écran de mettre à l'abri la saisie en cours ; l'écran
 * répond par un mot d'une liste fermée. Aucune donnée ne passe : seulement le numéro de la demande. Mêmes noms que dans `main.ts`.
 */
const SHELTER_REQUEST_CHANNEL = 'pos:workspace-shelter-request';
const SHELTER_ANSWER_CHANNEL = 'pos:workspace-shelter-answer';
const LOCK_REFUSED_CHANNEL = 'pos:workspace-lock-refused';
const LOCK_NOW_CHANNEL = 'pos:workspace-lock-now';
const shelterListeners = new Set<(id: number, closing: boolean) => void>();
const refusedListeners = new Set<(why: 'busy' | 'failed' | 'later') => void>();
ipcRenderer.on(SHELTER_REQUEST_CHANNEL, (_event, id: number, closing: boolean) => {
  // Aucun écran d'espace affiché (pas encore dessiné, ou tombé en erreur) : aucune saisie à mettre à l'abri.
  if (shelterListeners.size === 0) ipcRenderer.send(SHELTER_ANSWER_CHANNEL, id, 'ok');
  shelterListeners.forEach((l) => l(id, closing === true));
});
ipcRenderer.on(LOCK_REFUSED_CHANNEL, (_event, why: 'busy' | 'failed' | 'later') => {
  refusedListeners.forEach((l) => l(why));
});
contextBridge.exposeInMainWorld('projectOsLock', {
  onShelter(listener: (id: number, closing: boolean) => void): () => void {
    shelterListeners.add(listener);
    return () => void shelterListeners.delete(listener);
  },
  answer(id: number, word: 'ok' | 'busy' | 'failed'): void {
    ipcRenderer.send(SHELTER_ANSWER_CHANNEL, id, word);
  },
  /** La personne demande le verrouillage (D-888) ; la suite arrive par les deux écoutes. */
  now(): void {
    ipcRenderer.send(LOCK_NOW_CHANNEL);
  },
  /** L'espace reste ouvert après la demande : l'écran rend la main, ou le dit. */
  onRefused(listener: (why: 'busy' | 'failed' | 'later') => void): () => void {
    refusedListeners.add(listener);
    return () => void refusedListeners.delete(listener);
  },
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
/**
 * Petite fenêtre d'ajout (D-747) : le processus principal remet ici la phrase écrite ; l'écran la lit, crée la tâche et répond. Mêmes noms
 * que dans `quick-window-host.ts`. `onAsk` dit aussi que l'écran est prêt.
 */
const QUICK_ASK_CHANNEL = 'pos:quick-add-ask';
const QUICK_ANSWER_CHANNEL = 'pos:quick-add-answer';
const QUICK_READY_CHANNEL = 'pos:quick-add-host-ready';
const quickListeners = new Set<(message: unknown) => void>();
ipcRenderer.on(QUICK_ASK_CHANNEL, (_event, message: unknown) => {
  quickListeners.forEach((l) => l(message));
});
/** Demandes venues de Windows (D-1105, D-1106) : lien d'une fiche, gestes de la barre des tâches. Mêmes noms que dans `main.ts`. */
const LAUNCH_CHANNEL = 'pos:launch-request';
const LAUNCH_READY_CHANNEL = 'pos:launch-host-ready';
const launchListeners = new Set<(message: unknown) => void>();
ipcRenderer.on(LAUNCH_CHANNEL, (_event, message: unknown) => {
  launchListeners.forEach((l) => l(message));
});
contextBridge.exposeInMainWorld('projectOsLaunch', {
  onRequest(listener: (message: unknown) => void): () => void {
    launchListeners.add(listener);
    ipcRenderer.send(LAUNCH_READY_CHANNEL);
    return () => void launchListeners.delete(listener);
  },
});
contextBridge.exposeInMainWorld('projectOsQuickAdd', {
  onAsk(listener: (message: unknown) => void): () => void {
    quickListeners.add(listener);
    ipcRenderer.send(QUICK_READY_CHANNEL);
    return () => void quickListeners.delete(listener);
  },
  answer(message: unknown): void {
    ipcRenderer.send(QUICK_ANSWER_CHANNEL, message);
  },
});
