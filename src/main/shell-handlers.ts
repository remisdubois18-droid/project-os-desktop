/** Capacités natives du shell desktop (dialogues, ouverture de fichiers) — contrat ShellApi. */
import { dialog, shell, type BrowserWindow } from 'electron';
import { resolve } from 'node:path';
import type { ShellApi } from '../core/contracts/api';
import { PosError } from '../core/contracts/errors';
import type { Handlers } from '../backend/modules/types';
import { isWithinDirectory } from '../backend/util/paths';

export function createShellHandlers(
  getWindow: () => BrowserWindow | null,
  getWorkspaceDir: () => string | null,
): Handlers<keyof ShellApi & string> {
  const withWindow = <T>(fn: (w: BrowserWindow | undefined) => Promise<T>) => fn(getWindow() ?? undefined);
  return {
    'shell.chooseDirectory': (p) =>
      withWindow(async (w) => {
        const opts = { title: p?.title ?? 'Choisir un dossier', defaultPath: p?.defaultPath, properties: ['openDirectory', 'createDirectory'] as ('openDirectory' | 'createDirectory')[] };
        const r = w ? await dialog.showOpenDialog(w, opts) : await dialog.showOpenDialog(opts);
        return r.canceled ? null : (r.filePaths[0] ?? null);
      }),
    'shell.chooseFile': (p) =>
      withWindow(async (w) => {
        const opts = { title: p?.title ?? 'Choisir un fichier', defaultPath: p?.defaultPath, filters: p?.filters, properties: ['openFile'] as 'openFile'[] };
        const r = w ? await dialog.showOpenDialog(w, opts) : await dialog.showOpenDialog(opts);
        return r.canceled ? null : (r.filePaths[0] ?? null);
      }),
    'shell.chooseSaveFile': (p) =>
      withWindow(async (w) => {
        const opts = { title: p?.title ?? 'Enregistrer sous', defaultPath: p?.defaultPath, filters: p?.filters };
        const r = w ? await dialog.showSaveDialog(w, opts) : await dialog.showSaveDialog(opts);
        return r.canceled ? null : (r.filePath ?? null);
      }),
    'shell.openPath': async (p) => {
      const dir = getWorkspaceDir();
      // Chemin réel (écart EC-32) : un lien de l'espace vers un fichier extérieur n'ouvre pas ce fichier.
      if (!dir || !isWithinDirectory(dir, p.path, { strict: true })) {
        throw new PosError('FORBIDDEN', 'Seuls les fichiers de l’espace de travail ouvert peuvent être ouverts ainsi.');
      }
      const error = await shell.openPath(resolve(p.path));
      if (error) throw new PosError('INTERNAL', `Impossible d’ouvrir le fichier : ${error}`);
      return null;
    },
    'shell.showItemInFolder': (p) => {
      shell.showItemInFolder(resolve(p.path));
      return null;
    },
  };
}
