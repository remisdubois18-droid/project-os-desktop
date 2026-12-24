/** D-612, dans l'application assemblée : une vue limitée à une période, réglée dans le Studio, puis suivie dans un projet. */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { methodeTotaux } from '../fixtures/totaux';
import { addDays, toIsoDate } from '../../src/core/domain/dates';
import { launch, sandbox, shot } from './app';
import { ouvrirProjet, rubrique } from './helpers/espaces';
import { ongletProjet } from './helpers/onglets-projet';
import { ouvrirReglagesDetailles } from './helpers/studio-reglages';

async function api<T>(page: Page, method: string, params: unknown): Promise<T> {
  return page.evaluate(
    async ({ method, params }) => {
      const b = (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs;
      const r = await b.invoke(method as never, params as never);
      if (!r.ok) throw new Error(r.error.message);
      return r.data as never;
    },
    { method, params },
  ) as Promise<T>;
}

test('D-612 : une vue sur une période', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’Espace de travail').fill('Échéances');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Échéances'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Échéances');

  const draft = await api<{ key: string; version: string; definition: MethodDefinition }>(page, 'methods.createDraft', { name: 'Suivi des actions', key: 'local.actions', version: '1.0.0' });
  const { workflows, objectTypes } = methodeTotaux();
  const definition: MethodDefinition = {
    ...draft.definition,
    workflows,
    objectTypes: objectTypes.map(({ rollups: _r, ...t }) => t),
    views: [{ key: 'bientot', label: 'Bientôt', kind: 'list', typeKeys: ['action'], columns: ['ref', 'title', 'echeance'] }],
  };
  await api(page, 'methods.updateDraft', { key: draft.key, version: draft.version, definition });

  // Studio : la période, 30 jours, retards compris.
  await rubrique(page, 'Projets');
  await rubrique(page, 'Méthodes');
  await page.getByRole('button', { name: /Suivi des actions/ }).first().click();
  await ouvrirReglagesDetailles(page);
  await page.getByRole('tab', { name: /^Vues/ }).click();
  const reglages = page.getByRole('group', { name: 'À l’ouverture de la vue Bientôt' });
  await reglages.getByLabel('Montrer seulement une période').check();
  await expect(reglages.getByLabel('Date à lire')).toHaveValue('echeance');
  await reglages.getByLabel('Période', { exact: true }).selectOption({ label: 'Dans les prochains jours, retards compris' });
  // Un champ vidé pendant la saisie ne casse rien.
  await reglages.getByLabel('Nombre de jours').fill('');
  await reglages.getByLabel('Nombre de jours').fill('7');
  await reglages.scrollIntoViewIfNeeded();
  await shot(page, 'd612-01-studio');
  await page.getByRole('button', { name: 'Enregistrer le brouillon' }).click();
  await expect(page.getByRole('button', { name: 'Publier…' })).toBeVisible();
  await api(page, 'methods.publish', { key: draft.key, version: draft.version });

  const project = await api<{ id: string }>(page, 'projects.create', { name: 'Chantier', methodKey: draft.key });
  const jour = toIsoDate(new Date());
  for (const [title, echeance] of [['En retard', addDays(jour, -40)], ['Cette semaine', addDays(jour, 5)], ['Plus tard', addDays(jour, 60)]] as const) {
    await api(page, 'items.create', { projectId: project.id, typeKey: 'action', title, fields: { echeance } });
  }
  await api(page, 'items.create', { projectId: project.id, typeKey: 'action', title: 'Sans date', fields: {} });

  await ouvrirProjet(page, 'Chantier');
  await ongletProjet(page, 'Bientôt');
  const titres = page.locator('.view-list tr[data-item-ref] td button.link-button');
  await expect(titres).toHaveText(['En retard', 'Cette semaine']);
  const condition = page.getByTestId('view-condition');
  await expect(condition).toContainText('Cette vue montre seulement : Échéance déjà passée ou dans les 7 prochains jours. 2 éléments cachés.');
  await shot(page, 'd612-02-liste');

  // Ajouté sans date depuis la liste : la vue le cache, et le dit.
  await page.locator('.view-list').getByRole('button', { name: /^Ajouter/ }).first().click();
  await page.locator('#list-add-title').fill('Nouvelle action');
  await page.keyboard.press('Enter');
  await expect(page.getByText('L’élément a été ajouté, mais la condition de la vue le cache.')).toBeVisible();
  // Même avis quand l'élément est créé par sa fiche, depuis cette vue.
  await page.getByRole('button', { name: /Action$/ }).first().click();
  await page.getByRole('dialog').getByLabel(/^Titre/).fill('Par la fiche');
  await page.getByRole('dialog').getByRole('button', { name: /^Créer/ }).first().click();
  await expect(page.getByText('L’élément a été ajouté, mais la condition de la vue le cache.')).toHaveCount(2);
  await condition.getByRole('button', { name: 'Tout montrer' }).click();
  await expect(titres).toHaveCount(6);
  await app.close();
});
