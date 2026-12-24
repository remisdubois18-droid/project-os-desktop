/**
 * Registres au clavier (D-570 à D-574 ; UC-17, UC-19, UC-09, UC-18) : après « Créer une action », « Remplacer », « Le risque s'est réalisé »,
 * « Remettre », « Valider » et « Refuser », le focus reste sur la ligne, jamais en haut de la page ; il ne bouge pas si la personne est
 * partie ailleurs pendant l'enregistrement.
 */
import { expect, test, type Locator, type Page } from '@playwright/test';
import { join } from 'node:path';
import { launch, sandbox } from './app';
import { ouvrirProjet } from './helpers/espaces';
import { ongletProjet } from './helpers/onglets-projet';
import { appelPont } from './helpers/pont';

type Element = { id: string; ref: string; rev: number };

/** Geste au clavier : le bouton reçoit le focus, puis Entrée. */
async function entree(page: Page, bouton: Locator) {
  await bouton.focus();
  await page.keyboard.press('Enter');
}

test('après un geste, le focus reste sur la ligne', async () => {
  test.setTimeout(180_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.setContentSize(1440, 900));
  await page.getByLabel('Nom de l’Espace de travail').fill('Mes projets');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Mes projets'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();

  const { id: projectId } = await appelPont<{ id: string }>(page, 'projects.create', { name: 'Nouveau site internet', code: 'SITE', methodKey: 'builtin.phases' });
  const creer = (typeKey: string, title: string, fields: Record<string, unknown> = {}) => appelPont<Element>(page, 'items.create', { projectId, typeKey, title, fields });
  const passer = (i: Element, to: string, comment?: string) => appelPont<Element>(page, 'items.transition', { id: i.id, rev: i.rev, to, ...(comment ? { comment } : {}) });
  await passer(await creer('decision', 'Héberger le site en interne', { decideur: 'Camille Martin', motif: 'Prix', date_decision: '2026-01-10' }), 'prise');
  await creer('risque', 'Retard du prestataire', { probabilite: 'probable', impact: 'fort' });
  await creer('livrable', 'Maquette des pages');
  await passer(await creer('livrable', 'Plan de reprise'), 'a_valider');
  const reserve = await creer('ligne_budgetaire', 'Réserve pour imprévus', { categorie: 'reserve', montant_prevu: 2000 });
  const ligne = await creer('ligne_budgetaire', 'Hébergement', { categorie: 'materiel', montant_prevu: 12000 });
  await creer('virement', 'Hébergement plus cher', { ligne_origine: reserve.id, ligne_arrivee: ligne.id, montant: 500 });
  await ouvrirProjet(page, 'Nouveau site internet');

  await test.step('décision : « Ouvrir » après la création, le geste de nouveau offert après « Annuler »', async () => {
    await ongletProjet(page, 'Registre des décisions', { exact: true });
    const d1 = page.locator('.decision-register tr[data-item-ref="D-1"]');
    await d1.locator('.decision-details > summary').click();
    const action = d1.getByRole('button', { name: /^Créer une action/ });
    await entree(page, action);
    await expect(d1.getByRole('button', { name: /^Ouvrir A-1/ })).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(d1.getByRole('button', { name: 'Annuler' })).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(action).toBeFocused();
    await entree(page, d1.getByRole('button', { name: /^Remplacer/ }));
    await expect(d1.getByRole('button', { name: /^Ouvrir D-2/ })).toBeFocused();
    // Partie ailleurs aussitôt après le clic : le focus n'est pas repris.
    const ailleurs = page.locator('[data-rubrique="RAID"]');
    await action.focus();
    await page.evaluate(`document.activeElement.click(); document.querySelector('[data-rubrique="RAID"]').focus();`);
    await expect(d1.getByRole('button', { name: /^Ouvrir A-2/ })).toBeEnabled();
    await expect(d1.getByRole('button', { name: 'Annuler' }).first()).toBeEnabled();
    await expect(ailleurs).toBeFocused();
  });

  await test.step('risque réalisé', async () => {
    await ongletProjet(page, 'RAID', { exact: true });
    const r = page.locator('[data-raid-section="risks"] tbody tr').first();
    await entree(page, r.getByRole('button', { name: /le risque s’est réalisé$/ }));
    await expect(r.getByRole('button', { name: /^Ouvrir PB-1/ })).toBeFocused();
    // Après « Annuler », le geste n'est offert qu'une fois les liens relus : le focus reste dans sa zone.
    await entree(page, r.getByRole('button', { name: 'Annuler' }));
    await expect(r).toContainText('PB-1 mis à la corbeille');
    await expect(r.locator('.linked-create:focus, .linked-create :focus')).toHaveCount(1);
    // Même geste dans la fiche du risque : le focus reste dans la fenêtre.
    await r.getByRole('button', { name: /ouvrir la fiche$/ }).click();
    const fiche = page.getByRole('dialog');
    await entree(page, fiche.getByRole('button', { name: /^Créer une action de traitement/ }));
    await expect(fiche.getByRole('button', { name: /^Ouvrir A-/ })).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(fiche).toHaveCount(0);
  });

  await test.step('livrables : geste suivant de la ligne, sinon son titre, sinon la ligne voisine', async () => {
    await ongletProjet(page, 'Suivi des livrables', { exact: true });
    const fenetre = page.getByRole('dialog');
    const l1 = page.locator('tr[data-deliverable="L-1"]');
    const l2 = page.locator('tr[data-deliverable="L-2"]');
    await entree(page, l1.getByRole('button', { name: 'Remettre L-1 pour validation' }));
    await expect(l1.getByRole('button', { name: 'Valider L-1', exact: true })).toBeFocused();
    // Fenêtre fermée sans rien enregistrer : le geste garde le focus.
    await page.keyboard.press('Enter');
    await expect(fenetre).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(l1.getByRole('button', { name: 'Valider L-1', exact: true })).toBeFocused();
    await entree(page, l2.getByRole('button', { name: 'Refuser L-2' }));
    await fenetre.getByLabel('Ce qui doit être repris').fill('Sommaire à revoir.');
    await entree(page, fenetre.getByRole('button', { name: 'Refuser', exact: true }));
    await expect(l2.getByRole('button', { name: 'Remettre L-2 pour validation' })).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(l2.getByRole('button', { name: 'Valider L-2', exact: true })).toBeFocused();

    // La ligne validée quitte la liste filtrée : la voisine, puis la rubrique quand il n'en reste plus.
    await page.locator('#deliverables-show').selectOption('submitted');
    const valider = async (ref: string) => {
      await entree(page, page.getByRole('button', { name: `Valider ${ref}`, exact: true }));
      await entree(page, fenetre.getByRole('button', { name: 'Valider', exact: true }));
      await expect(page.locator(`tr[data-deliverable="${ref}"]`)).toHaveCount(0);
    };
    await valider('L-1');
    await expect(l2.getByRole('button', { name: 'L-2 Plan de reprise' })).toBeFocused();
    await valider('L-2');
    await expect(page.getByRole('region', { name: 'Suivi des livrables' })).toBeFocused();
    await page.locator('#deliverables-show').selectOption('');
    await expect(l1).toHaveAttribute('data-status', 'accepted');
  });

  await test.step('virement validé : le titre de sa ligne', async () => {
    await ongletProjet(page, 'Budget', { exact: true });
    const v = page.locator('[data-finance="virements"] tbody tr').first();
    await entree(page, v.getByRole('button', { name: /^Valider/ }));
    await expect(v).toHaveAttribute('data-transfer', 'counted');
    await expect(v.getByRole('button', { name: 'Hébergement plus cher' })).toBeFocused();
  });
  await app.close();
});
