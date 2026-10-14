/**
 * Preload (bac à sable) : expose uniquement le pont `window.projectOs` défini par le contrat.
 */
import { contextBridge, ipcRenderer } from 'electron';
import { IPC_EVENT_CHANNEL, IPC_INVOKE_CHANNEL, type AppEventName, type ProjectOsBridge } from '../core/contracts/bridge';

const listeners = new Map<string, Set<(payload: unknown) => void>>();

ipcRenderer.on(IPC_EVENT_CHANNEL, (_event, message: { event: AppEventName; payload: unknown }) => {
  listeners.get(message.event)?.forEach((l) => l(message.payload));
});

const bridge: ProjectOsBridge = {
  invoke: (method, params, options) =>
    ipcRenderer.invoke(IPC_INVOKE_CHANNEL, options?.expectedAccountId === undefined ? { method, params } : { method, params, expectedAccountId: options.expectedAccountId }),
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
