/** D-613, dans l'application assemblée : un champ « Plusieurs personnes » posé dans le Studio, puis rempli dans une fiche. */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { methodeTotaux } from '../fixtures/totaux';
import { launch, sandbox, shot } from './app';
import { ouvrirProjet, rubrique } from './helpers/espaces';
import { ouvrirAffichage } from './helpers/affichage-planning';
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
    objectTypes: objectTypes.map(({ rollups: _r, ...t }) => (t.key === 'action' ? { ...t, roles: { due: 'echeance' }, fields: [{ key: 'participants', label: 'Participants', type: 'text' }, { key: 'echeance', label: 'Échéance', type: 'date' }] } : t)),
    views: [{ key: 'toutes', label: 'Toutes', kind: 'list', typeKeys: ['action'], columns: ['ref', 'title', 'participants'] }, { key: 'tableau', label: 'Tableau', kind: 'kanban', typeKeys: ['action'] }, { key: 'frise', label: 'Frise', kind: 'timeline', typeKeys: ['action'] }],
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
  const item = await api<{ id: string }>(page, 'items.create', { projectId: project.id, typeKey: 'action', title: 'Atelier', fields: { participants: ['Alex Durand'], echeance: '2026-12-30' } });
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

  // Liste regroupée : l'élément est sous chacune de ses personnes.
  await page.getByRole('button', { name: 'Affichage…' }).click();
  await page.getByLabel('Regrouper par').selectOption({ label: 'Participants' });
  await page.getByRole('dialog').getByRole('button', { name: 'Fermer' }).last().click();
  await expect(page.locator('.view-list').getByRole('button', { name: 'Atelier' })).toHaveCount(2);
  await shot(page, 'd613-03-liste-regroupee');

  // Kanban en lignes : au clavier, la carte passe de Sam à la personne suivante et garde les autres.
  await api(page, 'items.create', { projectId: project.id, typeKey: 'action', title: 'Bilan', fields: { participants: ['Zoe Martin'] } });
  await ongletProjet(page, 'Tableau', { exact: true });
  await page.getByTestId('kanban-display-open').click();
  const fenetre = page.getByRole('dialog', { name: 'Affichage du tableau' });
  await fenetre.getByTestId('kanban-display-lanes').selectOption({ label: 'Participants' });
  await fenetre.getByRole('button', { name: 'Fermer' }).last().click();
  const dans = (nom: string) => page.getByRole('group', { name: nom, exact: true }).locator('.kanban-card', { hasText: 'Atelier' });
  await expect(dans('Alex Durand')).toHaveCount(1);
  await expect(page.getByText('Une carte qui cite plusieurs personnes paraît dans plusieurs lignes.')).toBeVisible();
  await shot(page, 'd613-04-kanban');
  await dans('Sam Petit').locator('.kanban-card-open').focus();
  await page.keyboard.press('Alt+Shift+ArrowDown');
  await expect.poll(cites).toEqual(['Zoe Martin', 'Alex Durand']);
  await expect(dans('Zoe Martin').locator('.kanban-card-open')).toBeFocused();
  await page.getByRole('button', { name: 'Annuler', exact: true }).click();
  await expect.poll(cites).toEqual(['Sam Petit', 'Alex Durand']);
  // Une carte créée dans une ligne cite la personne de cette ligne.
  await page.getByRole('group', { name: 'Zoe Martin', exact: true }).getByRole('button', { name: /Ajouter une carte/ }).first().click();
  await page.keyboard.type('Relecture');
  await page.keyboard.press('Enter');
  await expect.poll(async () => (await api<{ title: string; fields: Record<string, unknown> }[]>(page, 'items.list', { projectId: project.id })).find((i) => i.title === 'Relecture')?.fields.participants).toEqual(['Zoe Martin']);

  // Frise du Planning : la barre est sous chacune de ses personnes, et la fenêtre du PDF dit ce regroupement.
  await ongletProjet(page, 'Frise', { exact: true });
  await ouvrirAffichage(page);
  await page.getByRole('radiogroup', { name: 'Regrouper par' }).getByRole('radio', { name: 'Participants' }).check();
  await expect(page.getByTestId('timeline-display')).toContainText('Affichage · Participants');
  for (const nom of ['Alex Durand', 'Sam Petit']) await expect(page.getByRole('group', { name: `Participants : ${nom} · 1 élément` }).locator('.timeline-bar')).toHaveCount(1);
  await expect(page.getByText('Un élément qui cite plusieurs personnes apparaît dans le groupe de chacune.')).toBeVisible();
  await page.keyboard.press('Escape');
  await shot(page, 'd613-05-frise');
  await app.close();
});
