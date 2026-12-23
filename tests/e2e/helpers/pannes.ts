/** Pannes de lecture simulées dans le processus principal : les méthodes listées échouent tant qu'elles sont dans la liste. */
import type { ElectronApplication } from '@playwright/test';
import { IPC_INVOKE_CHANNEL } from '../../../src/core/contracts/bridge';

export async function installerPannes(app: ElectronApplication): Promise<void> {
  await app.evaluate(({ ipcMain }, channel) => {
    const g = globalThis as unknown as { __pannes: string[] };
    g.__pannes = [];
    const handlers = (ipcMain as unknown as { _invokeHandlers: Map<string, (...a: unknown[]) => unknown> })._invokeHandlers;
    const original = handlers.get(channel);
    if (!original) throw new Error('canal du pont introuvable');
    ipcMain.removeHandler(channel);
    ipcMain.handle(channel, (event, payload: { method?: string }) => {
      if (g.__pannes.includes(String(payload?.method))) return { ok: false, error: { code: 'INTERNAL', message: 'Panne de lecture simulée.' } };
      return original(event, payload);
    });
  }, IPC_INVOKE_CHANNEL);
}
export const pannes = (app: ElectronApplication, methods: string[]) =>
  app.evaluate((_e, m) => {
    (globalThis as unknown as { __pannes: string[] }).__pannes = m;
  }, methods);
