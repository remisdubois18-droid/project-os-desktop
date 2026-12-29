/**
 * SM-11 (UC-13, UC-04, UC-14, UC-37) — versions d'une méthode dans l'application assemblée (Electron réel, Linux, personne devant
 * l'écran) : publier avec une note (note et auteur relus), « Nouvelle version » (le projet reste sur sa version : Test F), archiver
 * une version (motif obligatoire, clavier seul) et la restaurer, archiver un brouillon et le restaurer (phrase de la version
 * prise), créer sous le nom d'une méthode dont le brouillon est archivé (écran et assistant), Journal, état gardé après relance,
 * 1024×640 et 1366×768 (ARB-E-09).
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { launch, sandbox, shot } from './app';
import { ouvrirReglagesDetailles } from './helpers/studio-reglages';
import { rubrique } from './helpers/espaces';

async function api<T>(page: Page, method: string, params?: unknown): Promise<T> {
  return page.evaluate(
    async ({ method, params }) => {
      const b = (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs;
      const r = await b.invoke(method as never, params as never);
      if (!r.ok) throw new Error(`${method} : ${r.error.message}`);
      return r.data as unknown;
    },
    { method, params },
  ) as Promise<T>;
}
const refused = (page: Page, method: string, params: unknown): Promise<string> =>
  page.evaluate(
    async ({ method, params }) => {
      const b = (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs;
      const r = await b.invoke(method as never, params as never);
      return r.ok ? '' : r.error.message;
    },
    { method, params },
  );

async function createWorkspace(page: Page, dir: string, name: string) {
  await page.getByLabel('Nom de l’Espace de travail').fill(name);
  await page.getByLabel('Dossier de l’Espace de travail').fill(dir);
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText(name);
}
async function openMethods(page: Page) {
  await rubrique(page, 'Méthodes');
  await expect(page.getByRole('heading', { name: 'Méthodes', exact: true })).toBeVisible();
}
/** Clavier seul : le texte du motif est tapé, puis Tab jusqu'au bouton de confirmation, puis Entrée. */
async function confirmByKeyboard(page: Page, buttonName: string, reason: string) {
  await page.keyboard.type(reason);
  for (let i = 0; i < 8; i++) {
    const name = await page.evaluate(() => (globalThis as unknown as { document: { activeElement: { textContent: string | null } | null } }).document.activeElement?.textContent?.trim() ?? '');
    if (name === buttonName) break;
    await page.keyboard.press('Tab');
  }
  await expect(page.getByRole('dialog').getByRole('button', { name: buttonName, exact: true })).toBeFocused();
  await page.keyboard.press('Enter');
}

test('publier avec une note, nouvelle version, archiver et restaurer une version, archiver et restaurer un brouillon, Journal, relance', async () => {
  const s = sandbox();
  let { app, page } = await launch(s);
  await page.setViewportSize({ width: 1366, height: 768 });
  await createWorkspace(page, join(s.workspaces, 'Versions'), 'Versions');
  await openMethods(page);

  // Publier 1.0.0 avec une note : note et auteur relus sur la page de la version.
  await page.getByRole('button', { name: 'Créer une méthode vide' }).click();
  await page.getByRole('dialog').getByRole('textbox', { name: /^Nom de la méthode/ }).fill('Méthode Chantiers');
  await page.getByRole('button', { name: 'Créer le brouillon' }).click();
  await expect(page.getByRole('heading', { name: /Méthode Chantiers v1\.0\.0/ })).toBeVisible();
  // SM-24 (ARB-R-29) : une méthode sans étape ni sorte d'élément ne se publie plus ; le témoin lui donne une sorte d'élément.
  await ouvrirReglagesDetailles(page);
  await page.getByRole('tab', { name: 'Types d’éléments' }).click();
  await page.getByLabel('Nouveau type d’élément').fill('Tâche');
  await page.getByRole('button', { name: 'Ajouter le type' }).click();
  await page.getByRole('button', { name: 'Enregistrer le brouillon' }).click();
  await page.getByRole('button', { name: 'Publier…' }).click();
  const publish = page.getByRole('dialog', { name: /Publier «\sMéthode Chantiers\s» version 1\.0\.0/ });
  await expect(publish).toContainText('Une fois publiée, cette version ne peut plus être modifiée ; pour la faire évoluer');
  await expect(publish).not.toContainText('supprimée');
  // Constat 21 : la fenêtre s'ouvre sur la note (premier champ, règle de focus de Modal).
  await expect(publish.getByLabel('Note de version (facultatif)')).toBeFocused();
  await publish.getByLabel('Note de version (facultatif)').fill('Première version pour les chantiers.');
  await publish.getByRole('button', { name: /Publier définitivement la version 1\.0\.0/ }).click();
  await expect(publish).toBeHidden();
  await expect(page.getByRole('heading', { name: /Méthode Chantiers v1\.0\.0/ })).toBeVisible();
  await expect(page.locator('[data-release-note]')).toContainText('Note de version : Première version pour les chantiers.');
  await expect(page.locator('[data-method-authorship]')).toContainText(/Publiée le .+ par .+/);
  await expect(page.locator('[data-method-versions]')).toContainText('Version actuelle 1.0.0');
  await shot(page, 'sm11-01-version-publiee');

  // Projet A en 1.0.0, puis publication de 1.1.0 : A reste en 1.0.0 (Test F).
  const key = 'user.methode_chantiers';
  const projectA = await api<{ id: string }>(page, 'projects.create', { name: 'Projet A', methodKey: key, methodVersion: '1.0.0' });
  await page.getByRole('button', { name: 'Nouvelle version', exact: true }).click();
  await page.getByRole('button', { name: 'Créer le brouillon' }).click();
  await expect(page.getByRole('heading', { name: /Méthode Chantiers v1\.1\.0/ })).toBeVisible();
  await page.getByRole('button', { name: 'Publier…' }).click();
  await page.getByRole('dialog').getByRole('button', { name: /Publier définitivement la version 1\.1\.0/ }).click();
  await expect(page.getByRole('heading', { name: /Méthode Chantiers v1\.1\.0/ })).toBeVisible();
  expect((await api<{ project: { methodVersion: string } }>(page, 'projects.get', { id: projectA.id })).project.methodVersion).toBe('1.0.0');

  // « Nouvelle version » est offerte sur chaque version publiée du catalogue, pas seulement la dernière.
  await page.getByRole('button', { name: 'Retour aux méthodes' }).click();
  await expect(page.getByRole('button', { name: 'Nouvelle version de « Méthode Chantiers » v1.0.0' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Nouvelle version de « Méthode Chantiers » v1.1.0' })).toBeVisible();
  await expect(page.getByRole('columnheader', { name: 'État' })).toBeVisible();

  // Archiver 1.0.0 : motif obligatoire (bouton désactivé tant qu'il est vide), clavier seul.
  await page.getByRole('button', { name: 'Consulter « Méthode Chantiers » v1.0.0' }).click();
  await page.getByRole('button', { name: 'Archiver la version 1.0.0 de « Méthode Chantiers »' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toContainText('1 projet qui l’utilise continue');
  await expect(dialog.getByRole('button', { name: 'Archiver la version', exact: true })).toBeDisabled();
  await shot(page, 'sm11-02-archiver-version');
  await confirmByKeyboard(page, 'Archiver la version', 'Remplacée par 1.1.0');
  await expect(dialog).toBeHidden();
  await expect(page.locator('[data-deprecation]')).toContainText('Remplacée par 1.1.0');
  await page.getByRole('button', { name: 'Retour aux méthodes' }).click();
  await expect(page.locator(`tr[data-method="${key}@1.0.0"]`)).toContainText('Archivée');
  // L'archivée n'est plus choisissable ; le projet A continue.
  expect(await refused(page, 'projects.create', { name: 'B', methodKey: key, methodVersion: '1.0.0' })).toContain('archivée');
  await api(page, 'items.list', { projectId: projectA.id });
  expect((await api<{ project: { methodVersion: string } }>(page, 'projects.get', { id: projectA.id })).project.methodVersion).toBe('1.0.0');

  // Restaurer : de nouveau proposée.
  await page.getByRole('button', { name: 'Consulter « Méthode Chantiers » v1.0.0' }).click();
  await expect(page.getByText('La version redevient proposée pour les nouveaux projets ; son contenu ne change pas.')).toBeVisible();
  await page.getByRole('button', { name: 'Restaurer la version 1.0.0 de « Méthode Chantiers »' }).click();
  await expect(page.locator('[data-deprecation]')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Archiver la version 1.0.0 de « Méthode Chantiers »' })).toBeVisible();

  // Archiver un brouillon depuis l'éditeur (motif facultatif, clavier seul), puis le retrouver dans « Brouillons archivés ».
  await page.getByRole('button', { name: 'Nouvelle version', exact: true }).click();
  await page.getByRole('button', { name: 'Créer le brouillon' }).click();
  await expect(page.getByRole('heading', { name: /Méthode Chantiers v1\.2\.0/ })).toBeVisible();
  // Geste rare : dans le menu « … » de la barre de l'éditeur, atteint et choisi au clavier.
  await page.getByRole('button', { name: 'Autres gestes sur ce brouillon' }).press('Enter');
  await expect(page.getByRole('menuitem', { name: 'Archiver ce brouillon…' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog')).toContainText('rien n’est effacé');
  await shot(page, 'sm11-03-archiver-brouillon');
  await confirmByKeyboard(page, 'Archiver le brouillon', 'Fausse piste');
  await expect(page.getByRole('heading', { name: 'Méthodes', exact: true })).toBeVisible();
  await expect(page.locator(`tr[data-method="${key}@1.2.0"]`)).toHaveCount(0);
  const section = page.locator('[data-archived-drafts]');
  await expect(section.locator('summary')).toHaveText('Brouillons archivés (1)');
  await section.locator('summary').click();
  await expect(section).toContainText('Il sera restauré en version 1.2.0.');
  await expect(section).toContainText('Fausse piste');

  // Version prise : la phrase annonce la mineure suivante, et la restauration l'applique.
  await api(page, 'methods.createDraft', { from: { key, version: '1.1.0' } }); // 1.2.0 est de nouveau prise
  await page.reload();
  await openMethods(page);
  await page.locator('[data-archived-drafts] summary').click();
  await expect(page.locator('[data-archived-drafts]')).toContainText('Il sera restauré en version 1.3.0 : la version 1.2.0 existe déjà.');
  await shot(page, 'sm11-04-brouillons-archives');
  await page.getByRole('button', { name: 'Restaurer le brouillon 1.2.0 de « Méthode Chantiers »' }).click();
  await expect(page.getByText('Le brouillon est restauré en version 1.3.0 : la version 1.2.0 existe déjà.')).toBeVisible();
  await expect(page.locator(`tr[data-method="${key}@1.3.0"]`)).toContainText('Brouillon');
  await expect(page.locator('[data-archived-drafts]')).toHaveCount(0);

  // Créer sous le nom d'une méthode dont le brouillon est archivé : aucune erreur, clé libre (écran, puis assistant).
  await api(page, 'methods.createDraft', { name: 'Reprise' });
  const reprise = await api<{ key: string; version: string; checksum: string }>(page, 'methods.get', { key: 'user.reprise', version: '1.0.0' });
  await api(page, 'methods.archiveDraft', { key: reprise.key, version: reprise.version, checksum: reprise.checksum });
  await page.reload();
  await openMethods(page);
  await page.getByRole('button', { name: 'Créer une méthode vide' }).click();
  await page.getByRole('dialog').getByRole('textbox', { name: /^Nom de la méthode/ }).fill('Reprise');
  await page.getByRole('button', { name: 'Créer le brouillon' }).click();
  await expect(page.getByRole('heading', { name: /Reprise v1\.0\.0/ })).toBeVisible();
  await expect(page.getByRole('alert')).toHaveCount(0);
  await page.getByRole('button', { name: 'Retour aux méthodes' }).click();
  await page.getByRole('button', { name: 'Créer avec un assistant' }).click();
  const wizard = page.getByRole('dialog', { name: 'Créer ma méthode' });
  // SM-25 : l'assistant s'ouvre en 7 pages ; ce parcours (clés prises, nouvelle tentative) passe par l'assistant actuel.
  await wizard.getByRole('button', { name: 'Préciser davantage' }).click();
  await wizard.getByLabel('Nom de la méthode').fill('Reprise');
  for (let i = 0; i < 12; i++) {
    const next = wizard.getByRole('button', { name: 'Suivant' });
    if (await wizard.getByRole('button', { name: 'Créer le brouillon' }).isVisible().catch(() => false)) break;
    if (await wizard.getByLabel('Des actions').isVisible().catch(() => false)) await wizard.getByLabel('Des actions').check();
    await next.click();
  }
  await wizard.getByRole('button', { name: 'Créer le brouillon' }).click();
  await expect(page.getByRole('heading', { name: /Reprise v1\.0\.0/ })).toBeVisible();
  const keys = (await api<{ key: string }[]>(page, 'methods.list', { includeDrafts: true })).map((m) => m.key);
  expect(keys).toEqual(expect.arrayContaining(['user.reprise_2', 'user.reprise_3']));
  expect(keys).not.toContain('user.reprise');

  // Journal : Archivage, Restauration, Brouillon archivé.
  await rubrique(page, 'Journal');
  await expect(page.locator('.history-audit-table')).toContainText('Archivage');
  await expect(page.locator('.history-audit-table')).toContainText('Restauration');
  await expect(page.locator('.history-audit-table')).toContainText('Brouillon archivé');
  await app.close();

  // Après relance : l'état est gardé ; 1024×640.
  ({ app, page } = await launch(s));
  await page.setViewportSize({ width: 1024, height: 640 });
  await openMethods(page);
  await expect(page.locator(`tr[data-method="${key}@1.3.0"]`)).toContainText('Brouillon');
  await expect(page.locator(`tr[data-method="${key}@1.0.0"]`)).toContainText('Publiée');
  await expect(page.locator('[data-archived-drafts]')).toContainText('Brouillons archivés (1)');
  await shot(page, 'sm11-05-catalogue-1024');
  await app.close();
});
