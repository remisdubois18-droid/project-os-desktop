/**
 * BAO-21, étapes 1 et 2 (UC-16, UC-37, UC-42), application assemblée, deux comptes sur un poste d'équipe :
 * - étape 1 : dans la fiche d'une carte, « @ » ouvre la liste des personnes au clavier (flèches, Entrée, Échap sans fermer la fiche),
 *   annoncée au lecteur d'écran ; le texte publié est celui qui est montré ; la mention est mise en évidence (balisage, pas un lien) ;
 *   modifier un commentaire avec mention ;
 * - étape 2 : le compte mentionné voit « Pour vous 1 » à côté du bouton « Rappels » (nombre des rappels inchangé) et la ligne ouvre la
 *   carte ; « Tout marquer comme vu » retire le compteur ; le compte auteur n'a rien.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { launch, sandbox, sansCodeSurCePoste } from './app';
import { ongletProjet } from './helpers/onglets-projet';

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

test('mentions : saisie au clavier, publication, modification ; « Pour vous » chez la personne mentionnée', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’espace').fill('Équipe');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Equipe'));
  await page.getByLabel('Votre nom').fill('Camille Test');
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.getByRole('heading', { name: 'Mon travail', exact: true })).toBeVisible();
  const owner = await api<{ currentAccount: { id: string } }>(page, 'access.enableTeam', { confirm: true });
  await sansCodeSurCePoste(page);
  const lucie = await api<{ id: string }>(page, 'access.createAccount', { name: 'Lucie' });
  await api(page, 'access.createAccount', { name: 'Jean Martin' });
  await api(page, 'access.createAccount', { name: 'Jean' });
  const p = await api<{ id: string }>(page, 'projects.create', { name: 'Projet mentions', methodKey: 'builtin.simple', methodVersion: '1.3.0', fields: {} });
  await api(page, 'access.shareProject', { projectId: p.id, accountId: lucie.id, level: 'write' });
  await api(page, 'items.create', { projectId: p.id, typeKey: 'action', title: 'Relire le cahier' });
  await page.getByTestId('menu-model-choice').getByRole('button', { name: 'Décider plus tard' }).click();
  await expect(page.getByTestId('menu-model-choice')).toBeHidden();
  const remindersBefore = await page.getByTestId('reminders-button').getAttribute('aria-label');

  // Ouvrir la carte depuis le tableau.
  await page.getByRole('navigation', { name: 'Navigation de l’espace' }).getByRole('button', { name: 'Projets', exact: true }).click();
  await page.locator('.project-card', { hasText: 'Projet mentions' }).click();
  await ongletProjet(page, 'Kanban');
  await page.locator('.kanban-card[data-item-ref="A-1"] .kanban-card-open').click();
  const dialog = page.getByRole('dialog');
  const block = dialog.getByTestId('comments-block');
  const field = block.getByLabel('Votre commentaire');

  // « @ » ouvre la liste ; la saisie la resserre ; elle est annoncée.
  await field.click();
  await field.pressSequentially('Merci @Je');
  const list = block.getByRole('listbox', { name: 'Personnes à mentionner' });
  await expect(list.getByRole('option')).toHaveText(['Jean', 'Jean Martin']);
  await expect(block.getByTestId('mention-status').first()).toHaveText('2 personnes proposées : flèches pour choisir, Entrée pour écrire le nom, Échap pour fermer.');
  await expect(field).toHaveAttribute('aria-activedescendant', /.+/);
  // Flèche basse : « Jean Martin » ; Entrée écrit le nom, suivi d'une espace, sans publier.
  await field.press('ArrowDown');
  await expect(list.getByRole('option', { name: 'Jean Martin' })).toHaveAttribute('aria-selected', 'true');
  await field.press('Enter');
  await expect(field).toHaveValue('Merci @Jean Martin ');
  await expect(list).toBeHidden();
  await expect(block.locator('.card-comment')).toHaveCount(0);
  // Échap ferme la liste sans fermer la fiche ; la saisie reste libre.
  await field.pressSequentially('et @Lu');
  await expect(list.getByRole('option')).toHaveText(['Lucie']);
  await field.press('Escape');
  await expect(list).toBeHidden();
  await expect(dialog).toBeVisible();
  await field.pressSequentially('cie, voir <b>x</b> ou lucie@exemple.fr');
  const typed = 'Merci @Jean Martin et @Lucie, voir <b>x</b> ou lucie@exemple.fr';
  await expect(field).toHaveValue(typed);
  // Ctrl + Entrée publie : le texte montré est le texte publié ; les deux mentions sont balisées, le reste est du texte.
  await field.press('Control+Enter');
  const text = block.locator('.card-comment .card-comment-text').first();
  await expect(text).toHaveText(typed);
  await expect(text.locator('mark.mention')).toHaveText(['@Jean Martin', '@Lucie']);
  await expect(text.locator('b, a')).toHaveCount(0);
  const weight = await text.locator('mark.mention').first().evaluate((el) => (globalThis as unknown as { getComputedStyle: (e: unknown) => { fontWeight: string } }).getComputedStyle(el).fontWeight);
  expect(Number(weight)).toBeGreaterThanOrEqual(600);

  // Modifier : la même zone de saisie avec « @ » ; Ctrl + Entrée enregistre.
  await block.locator('[data-action="edit"]').first().click();
  const edit = block.getByLabel('Modifier votre commentaire');
  await edit.press('Control+End');
  await edit.pressSequentially(' @Ca');
  await expect(block.getByRole('listbox').getByRole('option')).toHaveText(['Camille Test']);
  await edit.press('Tab');
  await expect(edit).toHaveValue(`${typed} @Camille Test `);
  await edit.press('Control+Enter');
  await expect(text.locator('mark.mention')).toHaveText(['@Jean Martin', '@Lucie', '@Camille Test']);
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();

  // L'auteur n'a rien dans « Pour vous » ; le nom accessible du bouton est inchangé.
  await expect(page.getByTestId('activity-count')).toHaveCount(0);
  await expect(page.getByTestId('reminders-button')).toHaveAttribute('aria-label', remindersBefore!);

  // Lucie : « Pour vous 1 », la ligne ouvre la carte ; « Tout marquer comme vu » retire le compteur.
  await api(page, 'access.selectAccount', { accountId: lucie.id });
  await expect(page.getByTestId('current-account')).toContainText('Lucie');
  await page.getByTestId('menu-model-choice').getByRole('button', { name: 'Décider plus tard' }).click();
  // Quitter la page du projet : l'itinéraire d'une ligne ouvre la fiche à l'arrivée sur le projet (comme une ligne des rappels).
  await page.getByRole('navigation', { name: 'Navigation de l’espace' }).getByRole('button', { name: 'Mon travail', exact: true }).click();
  await expect(page.getByTestId('activity-count')).toHaveText('Pour vous 1');
  await expect(page.getByTestId('reminders-button')).toHaveAttribute('aria-label', /; 1 nouveauté pour vous$/);
  await page.getByTestId('reminders-button').click();
  const section = page.getByTestId('activity-section');
  // La section est dans le panneau flottant des rappels, après les rappels du jour et avant « Réglages des rappels ».
  await expect(page.getByTestId('reminders-panel').getByTestId('activity-section')).toBeVisible();
  expect(await page.getByTestId('reminders-panel').evaluate((panel) => {
    // Enfant direct du panneau (emplacement déclaré de `ReminderPanel`, relance 1), plus d'enveloppe posée par un portail.
    const kids = Array.from((panel as unknown as { children: ArrayLike<{ getAttribute: (n: string) => string | null }> }).children);
    const slot = kids.findIndex((k) => k.getAttribute('data-testid') === 'activity-section');
    const settings = kids.findIndex((k) => k.getAttribute('data-testid') === 'reminders-settings');
    return slot >= 0 && slot === settings - 1;
  })).toBe(true);
  await expect(section.getByRole('heading')).toHaveText('Pour vous (1, dont 1 nouveau)');
  await expect(section.locator('[data-activity-kind="mention"]')).toContainText('Camille Test vous a mentionné · Projet mentions');
  await section.getByTestId('activity-mark-seen').click();
  await expect(page.getByTestId('activity-count')).toHaveCount(0);
  await expect(section.getByRole('heading')).toHaveText('Pour vous (1)');
  await section.locator('[data-activity-kind="mention"]').click();
  await expect(page.getByRole('dialog').getByLabel('Titre')).toHaveValue('Relire le cahier');
  await page.keyboard.press('Escape');

  await api(page, 'access.selectAccount', { accountId: owner.currentAccount.id });
  await app.close();
});
