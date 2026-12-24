/** D-613, dans l'application assemblée : un champ « Plusieurs personnes » posé dans le Studio, puis rempli dans une fiche. */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { methodeTotaux } from '../fixtures/totaux';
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

test('D-613 : plusieurs personnes', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’Espace de travail').fill('Participants');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Participants'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Participants');

  const draft = await api<{ key: string; version: string; definition: MethodDefinition }>(page, 'methods.createDraft', { name: 'Suivi des actions', key: 'local.actions', version: '1.0.0' });
  const { workflows, objectTypes } = methodeTotaux();
  const definition: MethodDefinition = {
    ...draft.definition,
    workflows,
    objectTypes: objectTypes.map(({ rollups: _r, ...t }) => (t.key === 'action' ? { ...t, fields: [{ key: 'participants', label: 'Participants', type: 'text' }] } : t)),
    views: [{ key: 'toutes', label: 'Toutes', kind: 'list', typeKeys: ['action'], columns: ['ref', 'title', 'participants'] }],
  };
  await api(page, 'methods.updateDraft', { key: draft.key, version: draft.version, definition });

  // Studio : le genre du champ.
  await rubrique(page, 'Projets');
  await rubrique(page, 'Méthodes');
  await page.getByRole('button', { name: /Suivi des actions/ }).first().click();
  await ouvrirReglagesDetailles(page);
  await page.getByRole('tab', { name: /^Types/ }).click();
  await page.getByRole('button', { name: /^Action/ }).first().click();
  const champ = page.locator('.studio-fields fieldset.studio-field').filter({ hasText: 'Participants' });
  await champ.getByRole('button', { name: /Participants/ }).first().click();
  await champ.getByLabel('Type de champ').selectOption({ label: 'Plusieurs personnes' });
  await shot(page, 'd613-01-studio');
  await page.getByRole('button', { name: 'Enregistrer le brouillon' }).click();
  await expect(page.getByRole('button', { name: 'Publier…' })).toBeVisible();
  await api(page, 'methods.publish', { key: draft.key, version: draft.version });

  const project = await api<{ id: string }>(page, 'projects.create', { name: 'Chantier', methodKey: draft.key });
  const item = await api<{ id: string }>(page, 'items.create', { projectId: project.id, typeKey: 'action', title: 'Atelier', fields: { participants: ['Alex Durand'] } });
  const cites = async () => (await api<{ fields: Record<string, unknown> }>(page, 'items.get', { id: item.id })).fields.participants;

  await ouvrirProjet(page, 'Chantier');
  await ongletProjet(page, 'Toutes');
  await page.locator('.view-list').getByRole('button', { name: 'Atelier' }).click();
  const groupe = page.locator('[data-people-input]');
  await expect(groupe).toContainText('Alex Durand');
  const choix = groupe.getByLabel('Ajouter une personne à « Participants »');
  // Une personne déjà citée n'est plus proposée.
  await expect(choix.locator('option', { hasText: 'Alex Durand' })).toHaveCount(0);
  await choix.selectOption({ label: 'Ajouter une personne…' });
  await groupe.getByLabel('Nom de la nouvelle personne').fill('Sam Petit');
  await page.keyboard.press('Enter');
  await expect.poll(cites).toEqual(['Alex Durand', 'Sam Petit']);
  await shot(page, 'd613-02-fiche');
  await groupe.getByRole('button', { name: 'Retirer Alex Durand' }).click();
  await expect.poll(cites).toEqual(['Sam Petit']);
  await expect(choix).toBeFocused();
  // Retirée, la personne est proposée à nouveau : un seul choix suffit.
  await choix.selectOption('Alex Durand');
  await expect.poll(cites).toEqual(['Sam Petit', 'Alex Durand']);
  // Aux flèches, les noms défilent sans entrer dans la liste ; Entrée ajoute celui qui est montré.
  await api(page, 'people.add', { name: 'Zoe Martin' });
  await api(page, 'people.add', { name: 'Bo Leroy' });
  await page.getByRole('dialog').getByRole('button', { name: 'Fermer', exact: true }).last().click();
  await page.reload();
  await ouvrirProjet(page, 'Chantier');
  await ongletProjet(page, 'Toutes');
  await page.locator('.view-list').getByRole('button', { name: 'Atelier' }).click();
  await expect(choix.locator('option', { hasText: 'Zoe Martin' })).toHaveCount(1);
  await choix.focus();
  for (let i = 0; i < 6 && (await choix.inputValue()) !== 'Zoe Martin'; i++) await page.keyboard.press('ArrowDown');
  await expect(choix).toHaveValue('Zoe Martin');
  await expect(groupe.getByRole('button', { name: 'Retirer Bo Leroy' })).toHaveCount(0);
  await page.keyboard.press('Enter');
  await expect.poll(cites).toEqual(['Sam Petit', 'Alex Durand', 'Zoe Martin']);
  await groupe.getByRole('button', { name: 'Retirer Zoe Martin' }).click();
  await expect.poll(cites).toEqual(['Sam Petit', 'Alex Durand']);
  await page.getByRole('dialog').getByRole('button', { name: 'Fermer', exact: true }).last().click();
  await expect(page.locator('.view-list')).toContainText('Sam Petit, Alex Durand');
  await app.close();
});
