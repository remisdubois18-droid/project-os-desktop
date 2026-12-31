/** Préchargement de la fenêtre « à côté » (D-1393) : lire, et demander à la fenêtre principale d'ouvrir un projet. Mêmes noms que `beside-window-host.ts`. */
import { contextBridge, ipcRenderer } from 'electron';
import { bridgeOver } from './bridge';

const ARG = '--pos-beside=';
const SHOW_CHANNEL = 'pos:beside-show';
const TO_MAIN_CHANNEL = 'pos:beside-to-main';

const listeners = new Set<(projectId: string) => void>();
ipcRenderer.on(SHOW_CHANNEL, (_event, projectId: string) => {
  listeners.forEach((l) => l(projectId));
});

contextBridge.exposeInMainWorld('projectOs', bridgeOver('pos:beside-invoke'));
contextBridge.exposeInMainWorld('projectOsBesideView', {
  projectId: process.argv.find((a) => a.startsWith(ARG))?.slice(ARG.length) ?? '',
  onShow(listener: (projectId: string) => void): () => void {
    listeners.add(listener);
    return () => void listeners.delete(listener);
  },
  openInMain(projectId: string, tab?: string): void {
    ipcRenderer.send(TO_MAIN_CHANNEL, tab === undefined ? { projectId } : { projectId, tab });
  },
});
