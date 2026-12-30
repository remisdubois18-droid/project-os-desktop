/**
 * D-1330 à D-1332 (UC-18) dans l'application assemblée : un PDF Factur-X choisi à l'écran est lu dans la page protégée, la personne relit, ajoute la
 * facture et son fournisseur ; la même facture relue est signalée, un PDF ordinaire est refusé, un avoir rejoint sa facture. Dernier geste : elle se paie
 * du montant exact.
 */
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { cii, pdfWithFiles, type FactureEssai } from '../fixtures/facture-electronique';
import { launch, sandbox, shot } from './app';
import { ouvrirProjet } from './helpers/espaces';
import { ongletProjet } from './helpers/onglets-projet';

const api = <T,>(page: Page, method: string, params: unknown = {}): Promise<T> =>
  page.evaluate(
    async ({ method, params }) => {
      const r = await (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs.invoke(method as never, params as never);
      if (!r.ok) throw new Error(`${method} : ${r.error.message}`);
      return r.data as unknown;
    },
    { method, params },
  ) as Promise<T>;

/** La fenêtre de choix du système ne se pilote pas : elle rend ce fichier. */
const choisir = (app: ElectronApplication, path: string) =>
  app.evaluate(({ dialog }, path) => {
    (dialog as unknown as Record<string, unknown>).showOpenDialog = async () => ({ canceled: false, filePaths: [path] });
  }, path);

test('lire une facture électronique, l’ajouter, la reconnaître, la payer', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’Espace de travail').fill('Factures');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Factures'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();

  const p = await api<{ id: string; rev: number }>(page, 'projects.create', { name: 'Renouveler les écrans', methodKey: 'builtin.phases', methodVersion: '1.16.0' });
  await api(page, 'projects.update', { id: p.id, rev: p.rev, fields: { outil_tva_suivi: 'ht', outil_tva_saisie: 'ht', outil_tva_taux: 20 } });
  const cde = await api<{ ref: string }>(page, 'items.create', { projectId: p.id, typeKey: 'commande', title: 'Écrans des bureaux', fields: { montant: 1500 } });
  await ouvrirProjet(page, 'Renouveler les écrans');
  await ongletProjet(page, 'Marchés et achats', { exact: true });
  await page.locator('[data-register-tabs="procurement"]').getByRole('tab', { name: 'Factures', exact: true }).click();

  const dialog = page.getByRole('dialog');
  const lire = page.getByRole('button', { name: 'Lire une facture électronique…' });
  const prendre = async (nom: string, f: FactureEssai | null) => {
    const path = join(s.workspaces, nom);
    writeFileSync(path, pdfWithFiles(f ? [{ name: 'factur-x.xml', content: cii(f) }] : []));
    await choisir(app, path);
    await lire.click();
  };
  const facture: FactureEssai = { taxes: [[20, 833.33, 166.67], [5.5, 10.01, 0.55]], prepaid: 100.05, due: '2027-01-20', order: cde.ref };

  await prendre('ordinaire.pdf', null);
  await expect(page.getByText('Cette facture n’a pas été lue.')).toBeVisible();
  await shot(page, 'd1330-01-pdf-ordinaire');

  await prendre('facture.pdf', facture);
  await expect(dialog.getByTestId('e-invoice')).toContainText(/1\s010,56/);
  await expect(dialog.getByRole('option', { name: 'Ajouter « Lumen & Fils » au projet' })).toBeAttached();
  await expect(dialog.getByText(`Le fichier cite « ${cde.ref} ».`)).toBeVisible();
  await dialog.getByLabel(/Déduire l’acompte/).check();
  await shot(page, 'd1330-02-relire');
  expect((await api<{ typeKey: string }[]>(page, 'items.list', { projectId: p.id })).filter((i) => i.typeKey === 'facture')).toHaveLength(0);
  await dialog.getByRole('button', { name: 'Ajouter la facture' }).click();
  await expect(dialog).toBeHidden();

  const fa = page.getByRole('row', { name: /Facture F-2026-118/ });
  await expect(fa).toContainText(/910,51/);
  await expect(fa).toContainText('Lumen & Fils');
  await shot(page, 'd1330-03-ajoutee');
  const items = await api<{ id: string; typeKey: string; fields: Record<string, unknown> }[]>(page, 'items.list', { projectId: p.id });
  const added = items.find((i) => i.typeKey === 'facture')!;
  expect(added.fields).toMatchObject({ numero_facture: 'F-2026-118', date_piece: '2026-11-20', date_echeance: '2027-01-20' });
  expect(added.fields.commande).toBeTruthy();
  expect(JSON.stringify(await api(page, 'cardfile.list', { itemId: added.id }))).toContain('facture.pdf');

  await prendre('encore.pdf', facture);
  await expect(dialog).toContainText('Cette facture est déjà dans le projet');
  await expect(dialog.getByRole('button', { name: 'Ajouter la facture' })).toBeDisabled();
  await shot(page, 'd1330-04-deja-la');
  await dialog.getByLabel('L’ajouter quand même').check();
  await expect(dialog.getByRole('button', { name: 'Ajouter la facture' })).toBeEnabled();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();

  // Le même numéro sous un autre nom de fournisseur : signalé, puis bloqué si la personne choisit celui de la fiche.
  await prendre('autre-nom.pdf', { ...facture, seller: 'Lumen Groupe' });
  await expect(dialog).toContainText('porte déjà ce numéro, chez Lumen & Fils');
  await expect(dialog.getByRole('button', { name: 'Ajouter la facture' })).toBeEnabled();
  await dialog.getByLabel('Fournisseur').selectOption({ index: 2 });
  await expect(dialog.getByRole('button', { name: 'Ajouter la facture' })).toBeDisabled();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();

  // L'avoir cite la facture : il en reprend tout, et vient en moins.
  await prendre('avoir.pdf', { type: '381', number: 'AV-3', previous: 'F-2026-118', taxes: [[20, 50, 10]] });
  await expect(dialog).toContainText('C’est un avoir sur la facture F-2026-118');
  await expect(dialog.getByLabel('Facture concernée')).toHaveValue(added.id);
  await expect(dialog.getByLabel('Commande facturée')).toHaveCount(0);
  await shot(page, 'd1330-05-avoir');
  await dialog.getByRole('button', { name: 'Ajouter l’avoir' }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole('row', { name: /Avoir AV-3/ })).toContainText(/[-−–]60,00/);
  await shot(page, 'd1330-06-avoir-ajoute');

  await fa.getByRole('button', { name: /^Bon à payer/ }).click();
  await fa.getByRole('button', { name: /^Payer/ }).click();
  await expect(dialog.getByLabel(/^Somme payée/)).toHaveValue('910,51');
  await app.close();
});
