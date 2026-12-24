/**
 * D-602 sur l'application assemblée : « Me le rappeler » dans la fiche, un rappel arrivé à l'heure (notification du poste sans texte, message,
 * nombre du bouton), « Plus tard », « Fait » et son annulation, un rappel libre, la reprise après un nouvel affichage.
 */
import { expect, test } from '@playwright/test';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { launch, sandbox } from './app';
import { ouvrirProjet, partie } from './helpers/espaces';
import { appelPont } from './helpers/pont';
import { fenetre } from './helpers/sm29-releves';

const CAPTURES = process.env.D600_CAPTURES;
/** L'application installée ignore `PROJECT_OS_FAKE_NOTIFICATION` (comme dans `rappels.spec.ts`) : le reste du parcours y est joué, sans lire de notification. */
const SANS_DOUBLE_NOTIFICATION = !!process.env.PROJECT_OS_E2E_EXECUTABLE;

test('D-602 : poser, recevoir, reporter et retirer un rappel', async () => {
  test.setTimeout(180_000);
  const s = sandbox();
  const journal = join(s.root, 'notifications.jsonl');
  const { app, page } = await launch(s, { env: { PROJECT_OS_FAKE_NOTIFICATION: journal } });
  const capture = async (nom: string) => {
    if (CAPTURES) await page.screenshot({ path: `${CAPTURES}/${nom}.png` });
  };
  const demandes = () => (existsSync(journal) ? readFileSync(journal, 'utf8').split('\n').filter((l) => l.includes('pour maintenant')) : []);
  try {
    await fenetre(app, 1366, 768, 1);
    await page.getByLabel('Nom de l’Espace de travail').fill('Bureau Projets');
    await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Bureau Projets'));
    await page.getByLabel('Votre nom').fill('Camille Martin');
    await page.locator('#ws-password').fill('essai-chiffrement');
    await page.locator('#ws-password2').fill('essai-chiffrement');
    await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
    await expect(page.locator('.sidebar-ws-name')).toHaveText('Bureau Projets');
    const plusTard = page.getByRole('button', { name: 'Plus tard' });
    if (await plusTard.count()) await plusTard.first().click();
    const projet = (await appelPont(page, 'projects.create', { name: 'Refonte de l’intranet', code: 'INTRA', methodKey: 'builtin.simple', fields: {} })) as { id: string };
    const tache = (await appelPont(page, 'items.create', { projectId: projet.id, typeKey: 'action', title: 'Relire le cahier des charges', fields: { echeance: '2099-05-10' } })) as { id: string };
    await page.reload();
    await ouvrirProjet(page, 'Refonte de l’intranet');
    await page.getByText('Relire le cahier des charges').first().click();

    // Dans la fiche : un moment tout fait, puis la liste de l'élément.
    const encart = page.getByTestId('item-reminders');
    await encart.getByRole('button', { name: 'Me le rappeler' }).click();
    await capture('rappel-menu');
    await page.getByRole('menuitem', { name: 'La veille de l’échéance à 9 h' }).click();
    await expect(encart.getByRole('listitem')).toHaveCount(1);
    await expect(encart).toContainText('veille de l’échéance');
    // Une heure passée est refusée au champ.
    await encart.getByRole('button', { name: 'Me le rappeler' }).click();
    await page.getByRole('menuitem', { name: 'Choisir la date et l’heure…' }).click();
    const fen = page.getByRole('dialog', { name: 'Me le rappeler' });
    await fen.getByLabel('Date').fill('2020-01-01');
    await fen.getByRole('button', { name: 'Poser le rappel' }).click();
    await expect(fen).toContainText('Ce moment est passé');
    await capture('rappel-fenetre');
    // La date a changé : Échap pose la question, « Continuer » garde la saisie, « Abandonner » ferme.
    await fen.getByLabel('Note (facultatif)').fill('Appeler avant midi');
    await page.keyboard.press('Escape');
    const quitter = page.getByRole('dialog', { name: 'Quitter sans enregistrer ?' });
    await capture('rappel-abandon');
    await quitter.getByRole('button', { name: 'Continuer la saisie' }).click();
    await expect(fen.getByLabel('Note (facultatif)')).toHaveValue('Appeler avant midi');
    await page.keyboard.press('Escape');
    await quitter.getByRole('button', { name: 'Abandonner les modifications' }).click();
    await expect(fen).toHaveCount(0);
    await capture('rappel-fiche');
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);

    // À l'heure : une notification sans titre, un message, le nombre du bouton. Une seule fois, même après un nouvel affichage.
    await appelPont(page, 'reminder.create', { itemId: tache.id, note: 'Appeler le fournisseur', when: { kind: 'at', at: new Date(Date.now() - 1000).toISOString() } });
    await page.reload();
    await partie(page, 'Ma journée');
    await expect(page.getByText('Rappel : Appeler le fournisseur')).toBeVisible();
    if (!SANS_DOUBLE_NOTIFICATION) {
      await expect.poll(() => demandes().length).toBe(1);
      expect(demandes()[0]).toContain('1 rappel pour maintenant');
      expect(demandes()[0]).not.toContain('fournisseur');
    }
    await page.reload();
    await partie(page, 'Ma journée');
    await page.getByTestId('reminders-button').click();
    const vos = page.getByTestId('personal-reminders');
    await expect(vos.locator('[data-reminder-due="true"]')).toHaveCount(1);
    await expect(vos).toContainText('Maintenant');
    await capture('rappels-panneau');
    if (!SANS_DOUBLE_NOTIFICATION) expect(demandes()).toHaveLength(1);

    // Plus tard, puis Fait, défait par « Annuler ».
    await vos.locator('[data-reminder-due="true"]').getByRole('button', { name: /^Plus tard/ }).click();
    await page.getByRole('menuitem', { name: 'Demain à 9 h' }).click();
    await expect(vos.locator('[data-reminder-due="true"]')).toHaveCount(0);
    await expect(vos.getByRole('listitem')).toHaveCount(2);
    await vos.getByRole('button', { name: 'Fait : Appeler le fournisseur' }).click();
    await expect(vos.getByRole('listitem')).toHaveCount(1);
    await expect(vos.locator(':focus')).toHaveCount(1);
    await page.getByRole('button', { name: 'Annuler', exact: true }).click();
    await expect(vos.getByRole('listitem')).toHaveCount(2);

    // Un rappel sans élément demande une note.
    await vos.getByRole('button', { name: 'Nouveau rappel' }).click();
    const neuf = page.getByRole('dialog', { name: 'Nouveau rappel' });
    // Échap ferme la fenêtre, pas le panneau.
    await neuf.getByLabel('Que faut-il vous rappeler ?').press('Escape');
    await expect(neuf).toHaveCount(0);
    await vos.getByRole('button', { name: 'Nouveau rappel' }).click();
    await neuf.getByRole('button', { name: 'Poser le rappel' }).click();
    await expect(neuf).toContainText('Écrivez ce qu’il faut vous rappeler.');
    await neuf.getByLabel('Que faut-il vous rappeler ?').fill('Réserver la salle');
    await neuf.getByRole('button', { name: 'Poser le rappel' }).click();
    await expect(neuf).toHaveCount(0);
    await expect(vos).toContainText('Réserver la salle');
    await vos.getByRole('button', { name: /Relire le cahier des charges/ }).first().click();
    await expect(page.getByTestId('item-reminders')).toBeVisible();
  } finally {
    await app.close();
  }
});
