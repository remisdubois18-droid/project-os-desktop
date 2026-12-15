/**
 * D-358 (US-039) : le processus principal pose « Ouvrir <hôte> ? » puis ouvre le navigateur du système. Dans un essai, la
 * fenêtre est remplacée (réponse « Ouvrir ») et l'ouverture aussi (adresse relevée) ; l'essai joue ensuite la page de
 * Microsoft avec l'adresse remise (faux fournisseur d'identité).
 */
import type { ElectronApplication } from '@playwright/test';

export async function stubBrowser(app: ElectronApplication): Promise<void> {
  await app.evaluate(({ dialog, shell }) => {
    const seen = { boxes: [] as string[], opened: [] as string[] };
    (globalThis as unknown as { __m365: typeof seen }).__m365 = seen;
    dialog.showMessageBox = (async (...args: unknown[]) => {
      const box = args.at(-1) as { message?: string };
      seen.boxes.push(box.message ?? '');
      return { response: 0, checkboxChecked: false };
    }) as never;
    shell.openExternal = (async (url: string) => {
      seen.opened.push(url);
    }) as never;
  });
}

export const browserSeen = (app: ElectronApplication): Promise<{ boxes: string[]; opened: string[] }> =>
  app.evaluate(() => (globalThis as unknown as { __m365: { boxes: string[]; opened: string[] } }).__m365);
