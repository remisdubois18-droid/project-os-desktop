/** Pannes de lecture simulées dans le processus principal : les méthodes listées échouent tant qu'elles sont dans la liste. */
import type { ElectronApplication } from '@playwright/test';
import { IPC_INVOKE_CHANNEL } from '../../../src/core/contracts/bridge';

export async function installerPannes(app: ElectronApplication): Promise<void> {
  await app.evaluate(({ ipcMain }, channel) => {
    const g = globalThis as unknown as { __pannes: string[]; __refus: number };
    g.__pannes = [];
    g.__refus = 0;
    const handlers = (ipcMain as unknown as { _invokeHandlers: Map<string, (...a: unknown[]) => unknown> })._invokeHandlers;
    const original = handlers.get(channel);
    if (!original) throw new Error('canal du pont introuvable');
    ipcMain.removeHandler(channel);
    ipcMain.handle(channel, (event, payload: { method?: string }) => {
      if (!g.__pannes.includes(String(payload?.method))) return original(event, payload);
      g.__refus++;
      return { ok: false, error: { code: 'INTERNAL', message: 'Panne de lecture simulée.' } };
    });
  }, IPC_INVOKE_CHANNEL);
}
export const pannes = (app: ElectronApplication, methods: string[]) =>
  app.evaluate((_e, m) => {
    (globalThis as unknown as { __pannes: string[] }).__pannes = m;
  }, methods);
/** Nombre de lectures refusées depuis le lancement : attendre qu'il monte prouve que l'écran a relu, et échoué de nouveau. */
export const lecturesRefusees = (app: ElectronApplication): Promise<number> => app.evaluate(() => (globalThis as unknown as { __refus: number }).__refus);
