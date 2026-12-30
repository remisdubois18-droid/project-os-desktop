/**
 * D-773 à D-778 (UC-18) dans l'application assemblée, méthode « par phases » : une commande reçoit ses articles et son accord, elle est
 * livrée en deux fois avec un refus, le matériel est inscrit puis remis, la facture reçoit son bon à payer puis son paiement. Tout se fait
 * à l'écran. Second essai : le Studio ajoute ces suivis à une méthode qui ne les a pas.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { addDays } from '../../src/core/domain/dates';
import { isoToday, launch, sandbox, shot } from './app';
import { ongletProjet } from './helpers/onglets-projet';
import { ouvrirProjet, rubrique } from './helpers/espaces';
import { ouvrirReglagesSiEditeur } from './helpers/studio-reglages';

const api = <T,>(page: Page, method: string, params: unknown = {}): Promise<T> =>
  page.evaluate(
    async ({ method, params }) => {
      const r = await (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs.invoke(method as never, params as never);
      if (!r.ok) throw new Error(`${method} : ${r.error.message}`);
      return r.data as unknown;
    },
    { method, params },
  ) as Promise<T>;

async function espace(page: Page, s: ReturnType<typeof sandbox>, nom: string): Promise<void> {
  await page.getByLabel('Nom de l’Espace de travail').fill(nom);
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, nom));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
}

test('une commande accordée, livrée en deux fois, son matériel remis, sa facture payée', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  await espace(page, s, 'Achats');
  const p = await api<{ id: string }>(page, 'projects.create', { name: 'Renouveler les écrans', methodKey: 'builtin.phases', methodVersion: '1.16.0' });
  await api(page, 'items.create', { projectId: p.id, typeKey: 'commande', title: 'Écrans des bureaux' });
  await api(page, 'items.create', { projectId: p.id, typeKey: 'facture', title: 'Facture des écrans', fields: { montant: 1500, retenue_garantie: 100, date_echeance: addDays(isoToday(), -3) } });
  await ouvrirProjet(page, 'Renouveler les écrans');
  await ongletProjet(page, 'Marchés et achats', { exact: true });
  const onglets = page.locator('[data-register-tabs="procurement"]');
  const dialog = page.getByRole('dialog');

  await onglets.getByRole('tab', { name: 'Commandes et réceptions' }).click();
  const bc = page.locator('[data-order]');
  await bc.getByRole('button', { name: /^Ajouter des articles/ }).click();
  await dialog.getByLabel('Article 1').fill('Écran 24 pouces');
  await dialog.getByLabel('Quantité 1').fill('10');
  await dialog.getByLabel('Prix unitaire 1').fill('100');
  await dialog.getByLabel('Livraison attendue 1').fill(addDays(isoToday(), -5));
  await dialog.getByRole('button', { name: 'Ajouter une ligne' }).click();
  await dialog.getByLabel('Article 2').fill('Bras articulé');
  await dialog.getByLabel('Quantité 2').fill('cinq');
  await expect(dialog.getByRole('button', { name: 'Ajouter', exact: true })).toBeDisabled();
  await dialog.getByLabel('Quantité 2').fill('5');
  await dialog.getByLabel('Prix unitaire 2').fill('100');
  await shot(page, 'd773-01-articles');
  await dialog.getByRole('button', { name: 'Ajouter', exact: true }).click();
  await expect(dialog).toBeHidden();

  // Commande sans montant : le total de ses articles se prend d'un clic, puis l'accord se demande sans passer par la fiche (D-1410).
  await expect(bc).toContainText(/Le total des articles est de 1\s500,00/);
  await shot(page, 'd1410-01-total');
  await bc.getByRole('button', { name: /^Prendre ce total comme montant/ }).click();
  await expect(bc.getByRole('button', { name: /^Prendre ce total/ })).toHaveCount(0);
  await expect(bc.getByRole('button', { name: /^Demander l’accord/ })).toBeFocused();
  await expect(bc).not.toContainText('Le total des articles');
  expect((await api<{ fields: { montant?: number } }[]>(page, 'items.list', { projectId: p.id, typeKeys: ['commande'] }))[0]!.fields.montant).toBe(1500);

  // Sans accord, rien à recevoir.
  await expect(bc.getByRole('button', { name: /^Recevoir une livraison/ })).toHaveCount(0);
  for (const geste of [/^Demander l’accord/, /^Donner l’accord/, /^Passer la commande/]) await bc.getByRole('button', { name: geste }).click();

  await bc.getByRole('button', { name: /^Recevoir une livraison/ }).click();
  await dialog.getByLabel('Numéro du bon de livraison').fill('BL-7');
  await dialog.getByRole('button', { name: 'Tout est arrivé' }).click();
  await dialog.getByLabel('Quantité livrée : Écran 24 pouces').fill('8');
  await dialog.getByLabel('Quantité refusée : Écran 24 pouces').fill('1');
  await dialog.getByLabel('Motif du refus : Écran 24 pouces').fill('dalle cassée');
  await shot(page, 'd773-02-reception');
  await dialog.getByRole('button', { name: 'Enregistrer la réception' }).click();
  await expect(dialog).toBeHidden();
  const ecran = bc.getByRole('row', { name: /Écran 24 pouces/ });
  await expect(ecran).toHaveAttribute('data-delivery', 'partial');
  await expect(ecran.getByRole('cell').nth(4)).toHaveText('3');
  await expect(ecran).toContainText('retard');
  await bc.locator('.procurement-receipts > summary').click();
  await expect(bc.locator('.procurement-receipts')).toContainText('8 dont 1 refusé (dalle cassée)');
  await shot(page, 'd773-03-commande');

  await ecran.getByRole('button', { name: /^Inscrire/ }).click();
  await dialog.getByLabel('Numéros de série, un par ligne').fill('SN-1\nSN-2\nSN-1');
  await dialog.getByLabel('Fin de garantie').fill(addDays(isoToday(), 700));
  await dialog.getByRole('button', { name: 'Inscrire 2 matériels' }).click();
  await expect(dialog).toBeHidden();

  await onglets.getByRole('tab', { name: 'Matériel', exact: true }).click();
  const sn1 = page.getByRole('row', { name: /SN-1/ });
  await sn1.getByRole('button', { name: /^Remettre/ }).click();
  await expect(dialog.getByRole('button', { name: 'Remettre', exact: true })).toBeDisabled();
  await dialog.getByLabel('Lieu').fill('Bâtiment B, bureau 12');
  await dialog.getByLabel(/Ancien matériel/).fill('Écran 4471');
  await shot(page, 'd773-04-remise');
  await dialog.getByRole('button', { name: 'Remettre', exact: true }).click();
  await expect(sn1).toHaveAttribute('data-equipment', 'handed');
  await shot(page, 'd773-05-materiel');
  await sn1.getByRole('button', { name: /^Ancien repris/ }).click();
  await expect(sn1).toContainText('repris le');

  // D-782 : le second écran rejoint la liste commune, sans son numéro de série ; ses réservations s'ouvrent ensuite d'ici.
  const sn2 = page.getByRole('row', { name: /SN-2/ });
  await sn2.getByRole('button', { name: /^Mettre en réservation/ }).click();
  await expect(dialog.getByRole('textbox', { name: 'Nom' })).toHaveValue('Écran 24 pouces');
  await expect(dialog.getByLabel('Sorte')).toHaveValue('equipment');
  await shot(page, 'd782-01-reservation');
  await dialog.getByRole('button', { name: 'Ajouter', exact: true }).click();
  await expect(sn2.getByRole('button', { name: /^Voir les réservations/ })).toBeVisible();
  const { things } = await api<{ things: { id: string; notes: string; materialId: string | null }[] }>(page, 'bookings.things');
  expect(JSON.stringify(things)).not.toContain('SN-2');
  expect(things).toHaveLength(1);
  await api(page, 'bookings.retireThing', { id: things[0]!.id, retired: true });
  await expect(sn2.getByRole('button', { name: /^Mettre en réservation/ })).toBeVisible();
  await sn2.getByRole('button', { name: /^Mettre en réservation/ }).click();
  await expect(sn2.getByRole('button', { name: /^Voir les réservations/ })).toBeVisible();

  await onglets.getByRole('tab', { name: 'Factures', exact: true }).click();
  const fa = page.getByRole('row', { name: /Facture des écrans/ });
  await expect(fa).toContainText('retard');
  await expect(fa).toContainText(/1\s400,00/);
  await expect(fa.getByRole('button', { name: /^Payer/ })).toHaveCount(0);
  await shot(page, 'd773-06-factures');
  await fa.getByRole('button', { name: /^Bon à payer/ }).click();
  // D-817 : le montant change après le « bon à payer ». Rien ne se paie avant que l'accord soit redonné.
  const [facture] = (await api<{ id: string; rev: number; title: string; fields: { montant: number } }[]>(page, 'items.list', { projectId: p.id })).filter((i) => i.title === 'Facture des écrans');
  await api(page, 'items.update', { id: facture!.id, rev: facture!.rev, fields: { montant: facture!.fields.montant + 100 } });
  await expect(fa).toContainText('Montant changé depuis l’accord');
  await expect(fa.getByRole('button', { name: /^Payer/ })).toHaveCount(0);
  await shot(page, 'd817-01-accord-a-redonner');
  await fa.getByRole('button', { name: /^Redonner l’accord/ }).click();
  await shot(page, 'd817-02-redonner');
  await dialog.getByRole('button', { name: 'Donner l’accord' }).click();
  await expect(fa).not.toContainText('Montant changé depuis l’accord');
  // D-818 : une partie d'abord, puis tout le reste.
  await fa.getByRole('button', { name: /^Payer/ }).click();
  await expect(dialog.getByLabel(/^Somme payée/)).toHaveValue('1500');
  await dialog.getByLabel(/^Somme payée/).fill('2000');
  await expect(dialog.getByRole('button', { name: 'Écrire le paiement' })).toBeDisabled();
  await dialog.getByLabel(/^Somme payée/).fill('500,50');
  await shot(page, 'd818-01-payer-une-partie');
  await dialog.getByRole('button', { name: 'Écrire le paiement' }).click();
  await expect(fa.locator('[data-invoice="left"]')).toContainText(/999,50/);
  await expect(fa).toHaveAttribute('data-paid', 'false');
  await fa.locator('[data-invoice="installments"] summary').click();
  await shot(page, 'd818-02-reste');
  await fa.getByRole('button', { name: /^Payer/ }).click();
  await dialog.getByRole('button', { name: 'Écrire le paiement' }).click();
  await expect(fa).toHaveAttribute('data-paid', 'true');
  await expect(fa.getByRole('button', { name: /^Rendre la retenue/ })).toBeVisible();
  await app.close();
});

test('Studio : ajouter le suivi des paiements, des réceptions et du matériel à une méthode', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  await espace(page, s, 'Studio achats');
  await api(page, 'methods.createDraft', { from: { key: 'builtin.phases', version: '1.15.0' }, key: 'test.achats', name: 'Méthode à compléter' });
  const lire = async () => (await api<{ definition: MethodDefinition }>(page, 'methods.get', { key: 'test.achats', version: '1.0.0' })).definition;
  expect((await lire()).modules!.procurement).not.toHaveProperty('equipment');
  await rubrique(page, 'Méthodes');
  await page.getByRole('link', { name: /Méthode à compléter/ }).or(page.getByRole('button', { name: /Méthode à compléter/ })).first().click();
  await ouvrirReglagesSiEditeur(page);
  await page.getByRole('tab', { name: 'Types d’éléments' }).click();
  const insert = page.getByTestId('procurement-studio');
  await insert.locator('summary', { hasText: /^Marchés et achats$/ }).click();
  await insert.getByRole('button', { name: 'Ajouter l’accord, le bon à payer et l’échéance' }).click();
  await insert.getByRole('button', { name: 'Ajouter les réceptions et le matériel remis' }).click();
  await expect(insert.getByTestId('procurement-issues')).toHaveCount(0);
  await shot(page, 'd773-07-studio');
  await page.getByRole('button', { name: 'Enregistrer le brouillon' }).click();
  await expect(page.getByText('Toutes les modifications sont enregistrées')).toBeVisible();
  const fini = await lire();
  expect(fini.modules!.procurement).toMatchObject({ equipment: [{ typeKey: 'materiel' }], receiptLines: [{ typeKey: 'ligne_reception' }] });
  expect(fini.workflows.map((w) => w.key)).toEqual(expect.arrayContaining(['cycle_commande', 'cycle_facture', 'cycle_materiel']));
  await app.close();
});
