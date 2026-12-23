/**
 * D-501 (D-485, question 6), par l'écran, dans l'application assemblée : poste perdu et mot de passe oublié.
 * Sur le premier poste, une sauvegarde faite avant la clé de secours, puis la feuille, puis une seconde sauvegarde. Sur un poste neuf :
 * la première ne s'ouvre qu'avec son mot de passe, et l'écran le dit ; la seconde s'ouvre avec la feuille, au clavier et en très grand
 * texte. L'espace restauré s'ouvre avec la même feuille, un nouveau mot de passe est choisi et le projet est là.
 */
import { expect, test, type ElectronApplication, type Locator, type Page } from '@playwright/test';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { IPC_INVOKE_CHANNEL, type ProjectOsBridge } from '../../src/core/contracts/bridge';
import { launch, sandbox, shot } from './app';
import { rubrique } from './helpers/espaces';
import { tabUntilFocused } from './helpers/keyboard';

const WS_PW = 'essai-chiffrement';
const NEW_PW = 'marteau citron nuage piano';

async function api<T = any>(page: Page, method: string, params: unknown = {}): Promise<T> {
  return page.evaluate(
    async ([m, q]) => {
      const b = (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs;
      const r = await b.invoke(m as never, q as never);
      if (!r.ok) throw new Error(r.error.message);
      return r.data as never;
    },
    [method, params] as [string, unknown],
  ) as Promise<T>;
}
/** « Parcourir… » de la fenêtre de restauration, le dialogue du système répondant `path`. */
async function browse(app: ElectronApplication, dialog: Locator, path: string): Promise<void> {
  await app.evaluate(({ dialog: d }, p) => {
    (d as unknown as Record<string, unknown>).showOpenDialog = async () => ({ canceled: false, filePaths: [p] });
  }, path);
  await dialog.getByRole('button', { name: 'Parcourir…' }).first().click();
  // L'aide du fichier précédent a disparu avec lui : celle qui suit est repliée.
  await expect(dialog.getByLabel('Fichier de sauvegarde')).toHaveValue(path);
  await expect(dialog.getByRole('button', { name: 'Mot de passe oublié ?' })).toHaveAttribute('aria-expanded', 'false');
}
/**
 * La vérification suivante répond comme pour une copie automatique du même poste : enveloppe ouverte par le coffre, clé de l'espace absente.
 * Une vraie copie de ce genre demande une mise à jour de l'espace ; la réponse elle-même est essayée dans `cle-de-secours-sauvegarde.test.ts`.
 */
const nextAsksWorkspaceKey = (app: ElectronApplication, sheet: { mark: string; createdAt: string }) =>
  app.evaluate(
    ({ ipcMain }, [channel, recoverySheet]) => {
      const handlers = (ipcMain as unknown as { _invokeHandlers: Map<string, (event: unknown, payload: unknown) => Promise<unknown>> })._invokeHandlers;
      const original = handlers.get(channel)!;
      handlers.set(channel, async (event, payload) => {
        if ((payload as { method?: string }).method !== 'backup.inspect') return original(event, payload);
        handlers.set(channel, original);
        return { ok: false, error: { code: 'WORKSPACE_KEY_NEEDED', message: 'Clé absente (essai)', details: { wrongPassword: false, passwordSet: true, recoverySheet } } };
      });
    },
    [IPC_INVOKE_CHANNEL, sheet] as const,
  );
const fold = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const noOverflow = (page: Page) =>
  page.evaluate<number>(`Math.max(...[document.documentElement, ...document.querySelectorAll('.modal-body')].map((e) => e.scrollWidth - e.clientWidth))`);

test('la feuille et une sauvegarde rendent l’espace sur un poste neuf, sans aucun mot de passe', async () => {
  test.setTimeout(240_000);
  const lost = sandbox();
  const before = join(lost.root, 'avant-la-cle.posbackup');
  const after = join(lost.root, 'apres-la-cle.posbackup');
  let { app, page } = await launch(lost);
  let words: string[] = [];
  let mark = '';
  try {
    await page.getByLabel('Nom de l’Espace de travail').fill('Structure');
    await page.getByLabel('Dossier de l’Espace de travail').fill(join(lost.workspaces, 'Structure'));
    await page.locator('#ws-password').fill(WS_PW);
    await page.locator('#ws-password2').fill(WS_PW);
    await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
    await expect(page.locator('.sidebar-ws-name')).toHaveText('Structure');
    await api(page, 'projects.create', { name: 'Salle des fêtes', methodKey: 'builtin.simple' });
    await api(page, 'backup.create', { destination: before, password: WS_PW });

    // La feuille dit, là où elle se crée, que qui la trouve avec une sauvegarde peut tout lire.
    await rubrique(page, 'Coffre à mots de passe');
    await page.locator('[data-recovery-panel]').getByRole('button', { name: 'Créer la clé de secours…' }).click();
    await expect(page.locator('[data-recovery-understand]')).toContainText('Qui trouve la feuille et une sauvegarde peut tout lire');
    await page.getByRole('dialog').getByLabel('Mot de passe de l’Espace de travail').fill(WS_PW);
    await page.keyboard.press('Enter');
    const sheet = page.locator('[data-recovery-sheet]');
    await expect(sheet).toContainText('Ordinateur perdu');
    words = await sheet.locator('.recovery-words strong').allTextContents();
    mark = (await sheet.locator('dd').nth(2).textContent())!;
    await shot(page, 'cle-secours-sauvegarde-01-feuille');
    await page.getByRole('button', { name: 'J’ai ma feuille' }).click();
    const check = page.getByRole('dialog', { name: 'Vérifiez votre feuille' });
    for (const label of await check.locator('label').allTextContents()) {
      const n = Number(/Mot (\d+)/.exec(label)![1]);
      await check.getByLabel(new RegExp(`^Mot ${n}\\b`)).fill(words[n - 1]!);
    }
    await page.keyboard.press('Enter');
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await api(page, 'backup.create', { destination: after, password: WS_PW });
  } finally {
    await app.close();
  }

  const station = sandbox();
  ({ app, page } = await launch(station, { depliages: false }));
  try {
    await page.evaluate(`localStorage.setItem('projectos.ui.text-size', 'tres-grande')`);
    await page.reload();
    await page.getByRole('button', { name: 'Restaurer une sauvegarde…' }).click();
    const dialog = page.getByRole('dialog', { name: 'Restaurer une sauvegarde' });
    const forgotten = dialog.getByTestId('backup-password-forgotten');

    await browse(app, dialog, before);
    await forgotten.getByRole('button', { name: 'Mot de passe oublié ?' }).click();
    await expect(forgotten).toContainText('elle ne s’ouvre qu’avec son mot de passe');
    await expect(dialog.getByRole('button', { name: 'J’ai ma clé de secours' })).toHaveCount(0);
    await shot(page, 'cle-secours-sauvegarde-02-avant-la-cle');

    await browse(app, dialog, after);
    // Revenir au mot de passe : le curseur y est, et la feuille reste proposée.
    await forgotten.getByRole('button', { name: 'Mot de passe oublié ?' }).click();
    await dialog.getByRole('button', { name: 'J’ai ma clé de secours' }).click();
    await dialog.getByRole('button', { name: 'Revenir au mot de passe' }).click();
    await expect(dialog.getByLabel('Mot de passe de la sauvegarde')).toBeFocused();

    // Copie dont l'espace demande son mot de passe : la feuille est proposée là aussi, et l'on peut en revenir.
    await nextAsksWorkspaceKey(app, { mark, createdAt: new Date().toISOString() });
    await browse(app, dialog, after);
    await expect(dialog.getByLabel('Mot de passe de l’Espace de travail sauvegardé')).toBeVisible();
    await forgotten.getByRole('button', { name: 'Mot de passe oublié ?' }).click();
    await expect(forgotten).toContainText(mark);
    await dialog.getByRole('button', { name: 'J’ai ma clé de secours' }).click();
    await expect(dialog.getByLabel('Mot de passe de l’Espace de travail sauvegardé')).toHaveCount(0);
    await dialog.getByRole('button', { name: 'Revenir au mot de passe' }).click();
    await expect(dialog.getByLabel('Mot de passe de l’Espace de travail sauvegardé')).toBeFocused();

    await browse(app, dialog, after);
    await tabUntilFocused(page, forgotten.getByRole('button', { name: 'Mot de passe oublié ?' }));
    await page.keyboard.press('Enter');
    await expect(forgotten).toContainText(mark);
    await tabUntilFocused(page, dialog.getByRole('button', { name: 'J’ai ma clé de secours' }));
    await page.keyboard.press('Enter');
    const entry = dialog.locator('[data-backup-sheet]');
    await expect(entry).toContainText(mark);
    await expect(entry).toContainText('Une feuille refaite n’ouvre pas les sauvegardes d’avant.');
    await expect(entry.getByLabel('Mot 1', { exact: true })).toBeFocused();
    await expect(dialog.getByRole('button', { name: 'Vérifier la sauvegarde' })).toBeDisabled();

    // Un mot qui n'est pas de la feuille est signalé à sa place.
    await page.keyboard.type(words.map((w, i) => (i === 6 ? 'zzzinconnu' : fold(w))).join(' '));
    expect(await noOverflow(page)).toBeLessThanOrEqual(0);
    await shot(page, 'cle-secours-sauvegarde-03-mots');
    await page.keyboard.press('Enter');
    await expect(entry.locator('.has-error')).toHaveCount(1);
    await expect(entry.getByLabel('Mot 7')).toBeFocused();
    await page.keyboard.press('ControlOrMeta+a');
    await page.keyboard.type(words[6]!);
    await page.keyboard.press('Enter');

    await expect(dialog.getByTestId('backup-check-result')).toContainText('Sauvegarde valide.');
    await expect(entry).toHaveCount(0);
    const directory = join(station.workspaces, 'Structure retrouvée');
    await dialog.getByLabel('Dossier du nouvel Espace de travail').fill(directory);
    await dialog.getByRole('button', { name: 'Restaurer', exact: true }).click();
    const done = page.getByRole('dialog', { name: 'Espace de travail restauré' });
    await expect(done.locator('[data-restored-with-sheet]')).toBeVisible();
    await shot(page, 'cle-secours-sauvegarde-04-restaure');
    await done.getByRole('button', { name: 'Ouvrir l’Espace de travail restauré' }).click();

    const choose = page.getByRole('dialog', { name: 'Choisissez un nouveau mot de passe' });
    await choose.getByLabel('Nouveau mot de passe').fill(NEW_PW);
    await choose.getByLabel('Confirmer le mot de passe').fill(NEW_PW);
    await page.keyboard.press('Enter');
    await expect(choose).toHaveCount(0);
    await expect(page.locator('.sidebar-ws-name')).toHaveText('Structure');
    expect((await api<{ name: string }[]>(page, 'projects.list')).map((p) => p.name)).toEqual(['Salle des fêtes']);
    await app.close();

    // Rouvert plus tard : le nouveau mot de passe suffit.
    ({ app, page } = await launch(station));
    await page.locator('[data-workspace-key-prompt]').getByLabel('Mot de passe de l’Espace de travail').fill(NEW_PW);
    await page.getByRole('button', { name: 'Ouvrir l’Espace de travail' }).click();
    await expect(page.locator('.sidebar-ws-name')).toHaveText('Structure');
    await app.close();

    // Aucun fichier du poste neuf ne porte deux mots qui se suivent sur la feuille.
    const pairs = words.slice(1).map((w, i) => new RegExp(`${fold(words[i]!)}[^a-z]{1,8}${fold(w)}`));
    const files = readdirSync(station.root, { recursive: true, encoding: 'utf8' }).map((n) => join(station.root, n)).filter((p) => statSync(p, { throwIfNoEntry: false })?.isFile());
    expect(files.filter((p) => [readFileSync(p).toString('utf8'), readFileSync(p).toString('utf16le')].map(fold).some((t) => pairs.some((r) => r.test(t))))).toEqual([]);
  } finally {
    await app.close().catch(() => undefined);
  }
});
