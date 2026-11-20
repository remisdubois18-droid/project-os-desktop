/**
 * Chantier Q — droits en mode équipe vus depuis l'interface (UC-36) : un compte observateur d'un projet ouvre ce
 * projet. On relève ce que l'interface lui propose (boutons d'écriture) et ce qui se passe s'il les utilise : refus
 * clair attendu, rien d'écrit.
 */
import { expect, test, type Page } from '@playwright/test';
import { api, createWorkspace, launch, nav, sandbox } from './aides';
import { ongletProjet } from '../e2e/helpers/onglets-projet';

/**
 * Échap sur un formulaire modifié ouvre la garde de sortie (UI-02, « Quitter sans enregistrer ? ») au lieu de
 * fermer : il faut « Abandonner les modifications » pour sortir. Sur un formulaire non modifié, Échap ferme
 * directement — la garde est attendue un court instant seulement.
 */
async function quitterFormulaire(page: Page): Promise<void> {
  await page.keyboard.press('Escape');
  const garde = page.getByRole('dialog', { name: 'Quitter sans enregistrer' });
  const visible = await garde.waitFor({ state: 'visible', timeout: 2_000 }).then(() => true).catch(() => false);
  if (visible) await garde.getByRole('button', { name: 'Abandonner les modifications' }).click();
}

test('observateur : actions d’écriture proposées ou non, refus expliqué, rien d’écrit', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  await createWorkspace(page, s, 'Espace droits interface', 'Camille');
  const project = await api<{ id: string }>(page, 'projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
  const item = await api<{ id: string; ref: string }>(page, 'items.create', { projectId: project.id, typeKey: 'action', title: 'Action existante' });
  await api(page, 'access.enableTeam', { confirm: true });
  const bob = await api<{ id: string }>(page, 'access.createAccount', { name: 'Bob' });
  const role = await api<{ id: string }>(page, 'access.createRole', { name: 'Lecture', fromPreset: 'observateur' });
  await api(page, 'access.assign', { accountId: bob.id, roleId: role.id, scope: { kind: 'project', projectId: project.id } });
  await api(page, 'access.selectAccount', { accountId: bob.id });
  await page.reload();

  await nav(page).getByRole('button', { name: 'Projets', exact: true }).click();
  await page.getByRole('button', { name: 'Alpha' }).first().click();
  await ongletProjet(page, 'Actions');
  await expect(page.locator(`.view-list tr[data-item-ref="${item.ref}"]`)).toBeVisible();
  const add = page.getByRole('button', { name: '+ Action' });
  const offered = (await add.count()) > 0 && (await add.isEnabled());
  console.log('Bouton « + Action » proposé à un observateur :', offered);
  if (offered) {
    await add.click();
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('Titre').fill('Écrit par un observateur');
    await dialog.getByRole('button', { name: 'Créer' }).click();
    await expect(dialog.getByRole('alert')).toContainText('Opération refusée');
    await expect(dialog.getByRole('alert')).toContainText('« Créer un objet » (items.create)');
    // Le titre saisi rend le formulaire « modifié » : Échap ouvre la garde de sortie, qui est abandonnée.
    await quitterFormulaire(page);
    await expect(dialog).toBeHidden();
  }
  // Fiche de l'objet : modification proposée ? refus expliqué, rien d'écrit.
  await page.locator(`.view-list tr[data-item-ref="${item.ref}"]`).getByRole('button', { name: 'Action existante' }).click();
  const fiche = page.getByRole('dialog');
  const title = fiche.getByLabel('Titre', { exact: true });
  const editable = (await title.count()) > 0 && (await title.isEditable());
  console.log('Titre modifiable par un observateur dans la fiche :', editable);
  if (editable) {
    await title.fill('Modifié par un observateur');
    const save = fiche.getByRole('button', { name: /Enregistrer/ });
    if (await save.count()) {
      await save.first().click();
      await expect(fiche.getByRole('alert')).toContainText('Opération refusée');
    }
  }
  await quitterFormulaire(page);
  const items = await api<{ title: string }[]>(page, 'items.list', { projectId: project.id });
  expect(items.map((i) => i.title)).toEqual(['Action existante']);
  await app.close();
});
