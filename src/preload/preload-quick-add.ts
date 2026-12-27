/**
 * Préload de la petite fenêtre d'ajout (D-747) : des messages, aucun appel. Le processus principal contrôle chacun d'eux
 * (`core/ui/quick-window.ts`). Mêmes noms de canaux que dans `quick-window-host.ts`.
 */
import { contextBridge, ipcRenderer } from 'electron';

contextBridge.exposeInMainWorld('quickAddWindow', {
  onMessage(cb: (message: unknown) => void): void {
    ipcRenderer.on('pos:quick-add-show', (_event, message: unknown) => cb(message));
  },
  send(message: unknown): void {
    ipcRenderer.send('pos:quick-add-window', message);
  },
});
