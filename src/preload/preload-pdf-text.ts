/**
 * Préchargement de la page de lecture des PDF (SAP-06, audit du 21/12/2026), fenêtre cachée **en bac à sable** : un seul pont,
 * `posPdfText`, qui reçoit une fois les octets du PDF (`take`) et rend une fois le résultat (`done`). Aucun autre accès : ni
 * fichiers, ni réseau, ni appel à la partie locale. Le processus principal n'écoute que cette fenêtre (`webContents.ipc`).
 */
import { contextBridge, ipcRenderer } from 'electron';

const BYTES = 'pos-pdf-text:bytes';
const DONE = 'pos-pdf-text:done';

const bytes = new Promise<Uint8Array>((resolve) => {
  ipcRenderer.once(BYTES, (_event, data: Uint8Array) => resolve(data));
});
let sent = false;

contextBridge.exposeInMainWorld('posPdfText', {
  take: () => bytes,
  done: (result: unknown) => {
    if (sent) return;
    sent = true;
    ipcRenderer.send(DONE, result);
  },
});
