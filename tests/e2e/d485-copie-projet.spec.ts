/**
 * D-485, chantier `etat-depose` — la copie du projet se dépose toute seule dans son dossier, dans l'application assemblée : travailler,
 * fermer, rouvrir, dossier absent, dossier revenu. Un dossier renommé joue la coupure : aucun vrai serveur n'est essayé ici.
 */
import { expect, test, type Page } from '@playwright/test';
import { mkdirSync, readdirSync, readFileSync, renameSync } from 'node:fs';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { noteMethod } from '../fixtures/documents/method';
import { ensureTestVault, launch, sandbox, shot } from './app';
import { ouvrirProjet, rubrique } from './helpers/espaces';
import { ongletProjet } from './helpers/onglets-projet';

const PASSWORD = 'essai-chiffrement';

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

const part = (page: Page) => page.getByTestId('project-copy');
const line = (page: Page) => page.getByTestId('project-copy-line');
const openSheet = async (page: Page) => {
  await rubrique(page, 'Projets');
  await ouvrirProjet(page, 'École');
  await ongletProjet(page, 'Fiche projet');
  await expect(part(page)).toBeVisible();
};

test('copie du projet : travailler, fermer, rouvrir, dossier absent, dossier revenu', async () => {
  test.setTimeout(180_000);
  const s = sandbox();
  const folder = join(s.root, 'entreprise', 'École');
  mkdirSync(folder, { recursive: true });
  const directory = join(s.workspaces, 'Structure');
  const copies = () => readdirSync(join(folder, '.project-os')).filter((name) => /^copie-.*\.project-os$/.test(name));

  let { app, page } = await launch(s);
  const reopen = async () => {
    ({ app, page } = await launch(s));
    await api(page, 'workspace.open', { directory, password: PASSWORD });
    await page.reload();
    await openSheet(page);
  };
  try {
    await page.getByLabel('Nom de l’Espace de travail').fill('Structure');
    await page.getByLabel('Dossier de l’Espace de travail').fill(directory);
    await page.locator('#ws-password').fill(PASSWORD);
    await page.locator('#ws-password2').fill(PASSWORD);
    await page.locator('#ws-remember').check();
    await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
    await expect(page.locator('.sidebar-ws-name')).toHaveText('Structure');
    await ensureTestVault(page);
    await api(page, 'methods.importDefinition', { definition: noteMethod() });
    const { id: projectId } = await api<{ id: string }>(page, 'projects.create', { name: 'École', code: 'ECO', methodKey: 'test.documents' });
    await api(page, 'projectfolder.move', { projectId, folderPath: folder });

    // 1. Le bouton : la copie est dans le dossier, et rien ne s'y lit.
    await openSheet(page);
    await part(page).getByRole('button', { name: 'Mettre à jour la copie maintenant' }).click();
    await expect(line(page)).toContainText('Copie du projet à jour, faite le');
    expect(copies().length).toBeGreaterThan(0);
    expect(readFileSync(join(folder, '.project-os', copies()[0]!), 'latin1')).not.toContain('cole');
    await shot(page, 'd485-copie-a-jour');

    // 2. Travailler, puis fermer aussitôt : ce qui a changé part avec la fermeture.
    const before = copies();
    await api(page, 'items.create', { projectId, typeKey: 'action', title: 'Réserver le camion' });
    await expect(line(page)).toContainText('Vos changements depuis seront copiés bientôt.');
    await app.close();
    expect(copies().filter((name) => !before.includes(name))).toHaveLength(1);

    // 3. Rouvrir : à jour, sans rien de plus dans le dossier.
    const closed = copies();
    await reopen();
    await expect(line(page)).toContainText('Copie du projet à jour');
    expect(copies()).toEqual(closed);

    // 4. Coffre refermé par le redémarrage (Linux ; sous Windows, il ne se ferme pas) : la copie attend, et le bouton le fait ouvrir.
    await api(page, 'items.create', { projectId, typeKey: 'action', title: 'Commander les cartons' });
    await part(page).getByRole('button', { name: 'Mettre à jour la copie maintenant' }).click();
    const vault = page.getByRole('dialog', { name: 'Déverrouiller le coffre' });
    if (await vault.waitFor({ state: 'visible', timeout: 5_000 }).then(() => true, () => false)) {
      await vault.getByLabel('Mot de passe du coffre').fill('mot-de-passe-coffre-fictif-QA-004');
      await vault.getByRole('button', { name: 'Déverrouiller et réessayer' }).click();
      await expect(vault).toBeHidden();
    }
    await expect(line(page)).toContainText('Copie du projet à jour');
    expect(copies().filter((name) => !closed.includes(name))).toHaveLength(1);

    // 5. Dossier absent : le travail continue, la copie attend et c'est dit ; l'application se ferme sans attendre.
    renameSync(folder, `${folder}-parti`);
    await api(page, 'items.create', { projectId, typeKey: 'action', title: 'Prévenir les parents' });
    await part(page).getByRole('button', { name: 'Mettre à jour la copie maintenant' }).click();
    await expect(line(page)).toContainText('En attente.');
    await expect(line(page)).toContainText('La copie se fera quand le dossier sera de nouveau joignable. Dernière copie :');
    await shot(page, 'd485-copie-en-attente');
    const start = Date.now();
    await app.close();
    expect(Date.now() - start).toBeLessThan(15_000);
    await reopen();
    await expect(line(page)).toContainText('En attente.');
    await ensureTestVault(page);
    const gone = readdirSync(join(`${folder}-parti`, '.project-os'));

    // 6. Dossier revenu : la copie reprend toute seule, au premier contrôle qui répond.
    renameSync(`${folder}-parti`, folder);
    await page.getByTestId('project-folder').getByRole('button', { name: 'Réessayer' }).click();
    await expect(line(page)).toContainText('Copie du projet à jour', { timeout: 60_000 });
    expect(copies().filter((name) => !gone.includes(name))).toHaveLength(1);
    expect(copies().length).toBeLessThanOrEqual(3);
    await shot(page, 'd485-copie-reprise');
  } finally {
    await app.close().catch(() => undefined);
  }
});
