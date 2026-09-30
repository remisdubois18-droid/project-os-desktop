/**
 * EC-51 (décision R-41, V7-08 ; lot R3 du chantier R) : `shell.chooseSaveTarget` dans l'application construite
 * (Electron réel, fenêtres du système remplacées dans le processus principal). Sous Linux : question de remplacement
 * demandée à la fenêtre (`showOverwriteConfirmation`), `replaceConfirmed` vrai pour un fichier existant ; nouveau
 * nom : faux ; annulation : `null`. Le comportement réel des fenêtres natives (Windows, macOS, GTK) n'est pas vérifié
 * ici (recette).
 */
import { expect, test, type Page } from '@playwright/test';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { launch, sandbox } from './app';

async function api<T>(page: Page, method: string, params: unknown): Promise<T> {
  return page.evaluate(
    async ([m, p]) => {
      const r = await (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs.invoke(m as never, p as never);
      if (!r.ok) throw new Error(r.error.message);
      return r.data as T;
    },
    [method, params] as const,
  );
}

test('choix de la destination d’un export : nouveau nom, nom existant confirmé par la fenêtre, annulation', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  const existing = join(s.root, 'rapport.csv');
  writeFileSync(existing, 'ancien');
  const fresh = join(s.root, 'nouveau.csv');
  const stub = (answer: string | null) =>
    app.evaluate(({ dialog }, a) => {
      const g = globalThis as unknown as { __saveOptions?: unknown[] };
      g.__saveOptions = [];
      (dialog as unknown as Record<string, unknown>).showSaveDialog = async (...args: unknown[]) => {
        g.__saveOptions!.push(args.at(-1));
        return a === null ? { canceled: true, filePath: '' } : { canceled: false, filePath: a };
      };
    }, answer);

  await stub(fresh);
  expect(await api(page, 'shell.chooseSaveTarget', { title: 'Exporter', filters: [{ name: 'CSV', extensions: ['csv'] }] })).toEqual({ path: fresh, replaceConfirmed: false });
  const options = await app.evaluate(() => (globalThis as unknown as { __saveOptions: unknown[] }).__saveOptions);
  expect(options[0]).toMatchObject({ title: 'Exporter', properties: expect.arrayContaining(['showOverwriteConfirmation']) });

  await stub(existing);
  expect(await api(page, 'shell.chooseSaveTarget', {})).toEqual({ path: existing, replaceConfirmed: true });

  await stub(null);
  expect(await api(page, 'shell.chooseSaveTarget', undefined)).toBeNull();
  // `shell.chooseSaveFile` inchangée.
  await stub(existing);
  expect(await api(page, 'shell.chooseSaveFile', {})).toBe(existing);
  await app.close();
});
