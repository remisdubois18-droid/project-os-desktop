/**
 * F3C-MESSAGE-INCONNU (D-129, UC-42 partiel, UC-36) — dans l'application assemblée : deux applications Electron réelles (Paul et
 * Marie, le même dossier partagé). Paul dépose un projet ; Marie, qui ne le reconnaît pas, relance : un message neutre (ni nom de
 * projet, ni nom de personne, ni nombre), au clavier « Fermer » garde le focus visible, « Voir » ouvre Partage ; fermé, il ne
 * revient pas à la relance (réglage du poste) ; après « C'est bien cette personne », plus de message. Aucun essai ne dépend du jour.
 */
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { mkdirSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { ensureTestVault, launch, sandbox, type Sandbox } from './app';

test.describe.configure({ mode: 'serial' });

const paulBox = sandbox();
const marieBox = sandbox();
const share = join(paulBox.root, 'partage');
const reserved = join(share, 'projets-partages');
/**
 * Poste de Marie sans trousseau du système (D-226) : son coffre applicatif est verrouillé à chaque relance, précondition de
 * l'« échec sûr » vérifié plus bas. Sous Windows le trousseau (DPAPI) est toujours là : sans cette précondition explicite,
 * le coffre ne serait jamais verrouillé. Aiguillage ignoré en empaqueté (CH-88) : l'assertion qui en dépend y est sautée.
 */
const SANS_TROUSSEAU_IGNORE = !!process.env.PROJECT_OS_E2E_EXECUTABLE;
const MARIE = { noKeyring: !SANS_TROUSSEAU_IGNORE };
const nav = (page: Page) => page.getByRole('navigation', { name: 'Navigation de l’espace' });
const section = (page: Page, name: string) => nav(page).getByRole('button', { name, exact: true });
const NEUTRAL = 'Un fichier d’une personne non reconnue est dans le dossier partagé.';

async function stubChoose(app: ElectronApplication, path: string): Promise<void> {
  await app.evaluate(({ dialog }, dir) => {
    (dialog as unknown as Record<string, unknown>).showOpenDialog = async () => ({ canceled: false, filePaths: [dir] });
  }, path);
}
async function invoke<T = any>(page: Page, method: string, params: unknown = {}): Promise<T> {
  return page.evaluate(
    async ([m, p]) => {
      const b = (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs;
      const r = await b.invoke(m as never, p as never);
      if (!r.ok) throw Object.assign(new Error(r.error.message), { details: r.error.details });
      return r.data;
    },
    [method, params] as [string, unknown],
  ) as Promise<T>;
}
async function createSpace(page: Page, s: Sandbox, space: string, person: string): Promise<void> {
  await page.getByLabel('Nom de l’espace').fill(space);
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, space));
  await page.getByLabel('Votre nom').fill(person);
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText(space);
}
async function chooseSharedFolder(app: ElectronApplication, page: Page): Promise<void> {
  await section(page, 'Dossier des documents').click();
  const screen = page.locator('.documents-folder');
  await expect(screen.getByRole('heading', { name: 'Dossier des documents' })).toBeVisible();
  await stubChoose(app, share);
  await screen.getByRole('button', { name: 'Choisir un dossier…' }).click();
  await expect(screen.getByRole('status')).toContainText('Réglage enregistré');
}

test('un fichier d’une personne non reconnue : message neutre au lancement, Voir, Fermer, relance, puis reconnaissance', async () => {
  test.setTimeout(480_000);
  mkdirSync(share, { recursive: true });
  const paul = await launch(paulBox);
  let marie = await launch(marieBox, MARIE);
  try {
    const p = paul.page;
    await createSpace(p, paulBox, 'Espace de Paul', 'Paul');
    await ensureTestVault(p);
    const project = await invoke(p, 'projects.create', { name: 'Déménagement secret', code: 'DEM', methodKey: 'builtin.simple' });
    await chooseSharedFolder(paul.app, p);
    await invoke(p, 'projectfile.deposit', { projectId: project.id, plain: true });
    const file = readdirSync(reserved).find((f) => f.endsWith('.posprojet'))!;

    let m = marie.page;
    await createSpace(m, marieBox, 'Espace de Marie', 'Marie');
    await ensureTestVault(m);
    await chooseSharedFolder(marie.app, m);

    /* Lancement : le message neutre apparaît (relance de Marie, qui ne connaît pas Paul). */
    await marie.app.close();
    marie = await launch(marieBox, MARIE);
    m = marie.page;
    await expect(m.locator('.sidebar-ws-name')).toHaveText('Espace de Marie');
    const notice = m.locator('[data-end-notice="unknown-file"]');
    /* Coffre verrouillé au lancement : ce poste ne sait pas reconnaître ses propres fichiers, donc aucune fausse alerte (échec sûr). */
    if (!SANS_TROUSSEAU_IGNORE) {
      await expect.poll(async () => (await invoke(m, 'projectfile.endNotices', {})).unknownFile).toBeUndefined();
      await expect(notice).toHaveCount(0);
    }
    await ensureTestVault(m); // déverrouille le coffre, puis le message se lit de nouveau au lancement de l'écran
    await m.reload();
    await expect(m.locator('.sidebar-ws-name')).toHaveText('Espace de Marie');
    await expect(notice).toHaveCount(1);
    await expect(notice).toHaveAttribute('role', 'status');
    await expect(notice).toHaveText(new RegExp(`^${NEUTRAL}`));
    await expect(notice).not.toContainText(/Paul|Déménagement|secret|\d|empreinte|signature/i);

    /* « Voir » ouvre Partage de projets ; le titre reçoit le focus ; le bandeau reste. */
    await notice.getByRole('button', { name: /^Voir/ }).click();
    await expect(m.getByRole('heading', { name: 'Partage de projets', level: 1 })).toBeVisible();
    await expect.poll(() => m.evaluate('document.activeElement && document.activeElement.tagName')).toBe('H1');
    await expect(notice).toHaveCount(1);

    /* « Fermer » d'un clic : le message disparaît, le focus n'est pas perdu. */
    await notice.getByRole('button', { name: /^Fermer/ }).click();
    await expect(notice).toHaveCount(0);
    await expect.poll(() => m.evaluate('document.activeElement === document.body')).toBe(false);

    /* Relance : fermé = réglage du poste, il ne revient pas. */
    await marie.app.close();
    marie = await launch(marieBox, MARIE);
    m = marie.page;
    await expect(m.locator('.sidebar-ws-name')).toHaveText('Espace de Marie');
    await ensureTestVault(m);
    await expect.poll(async () => (await invoke(m, 'projectfile.endNotices', {})).unknownFile).toBeUndefined();
    await m.reload();
    await expect(m.locator('.sidebar-ws-name')).toHaveText('Espace de Marie');
    await expect(m.locator('[data-end-notice="unknown-file"]')).toHaveCount(0);

    /* Une autre personne inconnue ferait revenir le message : ici, après « C'est bien cette personne », plus rien (même sans fermeture). */
    await invoke(m, 'projectfile.recognize', { filePath: join(reserved, file), name: 'Paul' });
    await expect.poll(async () => (await invoke(m, 'projectfile.endNotices', {})).unknownFile).toBeUndefined();
  } finally {
    await paul.app.close().catch(() => undefined);
    await marie.app.close().catch(() => undefined);
  }
});
