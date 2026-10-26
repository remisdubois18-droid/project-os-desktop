/**
 * Préload de la fenêtre « Écran public » (SCR-E4, UC-30) : n'expose que `onState(cb)`. Aucun appel ni envoi vers
 * le processus principal : la fenêtre publique n'a aucun droit d'appel.
 */
import { contextBridge, ipcRenderer } from 'electron';

const channel = 'pos:public-state';

contextBridge.exposeInMainWorld('publicScreen', {
  onState(cb: (state: unknown) => void): () => void {
    const l = (_e: unknown, state: unknown) => cb(state);
    ipcRenderer.on(channel, l);
    return () => void ipcRenderer.removeListener(channel, l);
  },
});
