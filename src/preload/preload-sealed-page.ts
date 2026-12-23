/**
 * Préchargement des pages de lecture des fichiers reçus (SAP-06, audit du 21/12/2026), fenêtres cachées **en bac à sable** : un
 * seul pont, `posSealedPage`, qui reçoit une fois l'entrée (`take`) et rend une fois le résultat (`done`). Aucun autre accès : ni
 * fichiers, ni réseau, ni appel à la partie locale. Le processus principal n'écoute que cette fenêtre (`webContents.ipc`).
 */
import { contextBridge, ipcRenderer } from 'electron';
import { SEALED_DONE_CHANNEL, SEALED_INPUT_CHANNEL, type SealedPageBridge } from '../core/documents/sealed-readers';

const input = new Promise<unknown>((resolve) => {
  ipcRenderer.once(SEALED_INPUT_CHANNEL, (_event, data: unknown) => resolve(data));
});
let sent = false;

contextBridge.exposeInMainWorld('posSealedPage', {
  take: () => input,
  done: (result: unknown) => {
    if (sent) return;
    sent = true;
    ipcRenderer.send(SEALED_DONE_CHANNEL, result);
  },
} satisfies SealedPageBridge);
