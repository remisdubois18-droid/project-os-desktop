/**
 * Argent à recevoir et comparaison des offres dans l'application assemblée (D-795 à D-798 ; UC-18) : une facture au temps passé, une somme
 * reçue en deux fois, un justificatif remis ; des devis comparés dans la méthode par phases, une offre retenue avec son motif.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import type { Item } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { addDays } from '../../src/core/domain/dates';
import { withRecommendedIncome } from '../../src/core/income';
import { isoToday, launch, sandbox, shot } from './app';
import { lisibleClairEtSombre } from './helpers/accessibilite';
import { nouveauProjet, rubrique } from './helpers/espaces';
import { ongletProjet } from './helpers/onglets-projet';
import { ouvrirReglagesSiEditeur } from './helpers/studio-reglages';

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

async function espace(page: Page, dossier: string, nom: string): Promise<void> {
  await page.getByLabel('Nom de l’Espace de travail').fill(nom);
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(dossier, nom));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
}

async function projet(page: Page, methode: RegExp): Promise<string> {
  await nouveauProjet(page);
  await page.getByRole('radio', { name: methode }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill('Projet essai');
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Projet essai' })).toBeVisible();
  return (await api<{ id: string }[]>(page, 'projects.list', {}))[0]!.id;
}

test('argent à recevoir : facturer des jours, noter deux versements, remettre un justificatif', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  await espace(page, s.workspaces, 'Argent');
  const draft = await api<{ key: string; version: string; definition: MethodDefinition }>(page, 'methods.createDraft', { from: { key: 'builtin.simple', version: '1.3.0' }, key: 'test.argent', name: 'Méthode de test' });
  await api(page, 'methods.updateDraft', { key: draft.key, version: draft.version, definition: withRecommendedIncome(draft.definition) });
  await api(page, 'methods.publish', { key: draft.key, version: draft.version });
  const projectId = await projet(page, /Méthode de test/);
  const make = (typeKey: string, title: string, fields: object = {}) => api<Item>(page, 'items.create', { projectId, typeKey, title, fields });
  const go = (i: Item, to: string) => api<Item>(page, 'items.transition', { id: i.id, rev: i.rev, to });
  const today = isoToday();

  await ongletProjet(page, 'Argent à recevoir', { exact: true });
  await shot(page, 'd795-01-vide');
  const contrat = await go(await make('financement', 'Contrat de service', { payeur: 'Société Alpha', prix_journee: 600 }), 'accorde');
  const aide = await go(await make('financement', 'Aide à l’équipement', { payeur: 'Fonds d’aide', montant: 10000 }), 'accorde');
  const versement = await go(await make('somme_a_recevoir', 'Premier versement', { financement: aide.id, montant: 4000, attendue_le: addDays(today, -6), justificatif_avant: addDays(today, 8) }), 'demandee');

  const dialog = page.getByRole('dialog');
  await page.getByRole('button', { name: `Facturer des jours pour ${contrat.ref}` }).click();
  await dialog.getByLabel('Jours à facturer').fill('5');
  await dialog.getByLabel('Numéro de facture ou de demande').fill('F-12');
  await expect(dialog).toContainText(/3\s000/);
  await shot(page, 'd795-02-facturer');
  await dialog.getByRole('button', { name: 'Ajouter la facture' }).click();
  await expect(dialog).toBeHidden();
  await expect(page.locator(`[data-funding="${contrat.ref}"]`)).toContainText(/3\s000/);
  await shot(page, 'd795-03-financements');
  await lisibleClairEtSombre(page, 'Argent à recevoir');

  await page.getByRole('tab', { name: /^Toutes les sommes/ }).click();
  const row = page.locator(`[data-payment="${versement.ref}"]`);
  await expect(row).toHaveAttribute('data-late', 'true');
  await row.getByRole('button', { name: `Noter une somme reçue pour ${versement.ref}` }).click();
  await dialog.getByLabel(/^Somme reçue/).fill('5000');
  await shot(page, 'd1413-01-trop-recu');
  await expect(dialog.getByRole('status')).toHaveText(/C’est 1\s000,00\s€ de plus que le montant attendu/);
  await expect(dialog.getByRole('button', { name: 'Noter la somme' })).toBeEnabled();
  await dialog.getByLabel(/^Somme reçue/).fill('1500');
  await expect(dialog).not.toContainText('de plus que le montant attendu');
  await shot(page, 'd795-04-recu');
  await dialog.getByRole('button', { name: 'Noter la somme' }).click();
  await expect(dialog).toBeHidden();
  await expect(row).toHaveAttribute('data-status', 'partial');
  await row.getByRole('button', { name: `Justificatif remis pour ${versement.ref}` }).click();
  await dialog.getByRole('button', { name: 'Écrire la date' }).click();
  await expect(dialog).toBeHidden();
  await row.getByRole('button', { name: `Noter une somme reçue pour ${versement.ref}` }).click();
  await expect(dialog.getByLabel(/^Somme reçue/)).toHaveValue(/2\s?500/);
  await dialog.getByRole('button', { name: 'Noter la somme' }).click();
  await expect(dialog).toBeHidden();
  await expect.poll(async () => (await api<Item[]>(page, 'items.list', { projectId })).find((i) => i.id === versement.id)).toMatchObject({ state: 'recue', fields: { deja_recu: 4000, justificatif_remis: today } });
  await shot(page, 'd795-05-sommes');
  await lisibleClairEtSombre(page, 'Sommes à recevoir');

  await ongletProjet(page, 'Tableau de bord');
  await page.getByText(/^Voir le détail \(/).click();
  const card = page.locator('[data-cockpit="argent"]');
  await card.scrollIntoViewIfNeeded();
  await expect(card).toBeVisible();
  await shot(page, 'd795-06-encart');

  const { project } = await api<{ project: { rev: number } }>(page, 'projects.get', { id: projectId });
  await api(page, 'projects.close', { id: projectId, rev: project.rev, kind: 'approved', comment: 'Terminé' });
  await ongletProjet(page, 'Argent à recevoir', { exact: true });
  await expect(page.locator(`[data-funding="${aide.ref}"]`)).toBeVisible();
  await expect(page.getByRole('button', { name: /^(Ajouter|Noter|Facturer|Demander|Justificatif)/ })).toHaveCount(0);
  await app.close();
});

test('offres : comparer trois devis dans la méthode par phases, retenir l’un avec son motif', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  await espace(page, s.workspaces, 'Offres');
  const projectId = await projet(page, /phases/i);
  const make = (typeKey: string, title: string, fields: object = {}) => api<Item>(page, 'items.create', { projectId, typeKey, title, fields });
  const noms = ['Société Alpha', 'Société Beta', 'Société Gamma'];
  const devis: Item[] = [];
  for (const [i, nom] of noms.entries()) devis.push(await make('devis', `Matériel, offre ${i + 1}`, { fournisseur: (await make('fournisseur', nom)).id, montant: [12000, 9000, 15000][i] }));

  await ongletProjet(page, 'Marchés et achats');
  await page.getByRole('tab', { name: /^Comparer les offres/ }).click();
  await page.getByRole('button', { name: 'Comparer des offres…' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel(/^Vos critères/).fill('Qualité\nDélai de livraison');
  await shot(page, 'd797-01-nouvelle');
  await dialog.getByRole('button', { name: 'Créer la comparaison' }).click();
  await expect(dialog).toBeHidden();
  const row = (i: number) => page.locator(`[data-offer="${devis[i]!.ref}"]`);
  await expect(row(1)).toContainText('la moins chère');
  await expect(row(0)).toContainText(/3\s000/);
  await expect(row(0)).toContainText('Notes à compléter');
  const recu = (await api<{ data: { criteria: { id: string }[]; options: { scores: Record<string, number> }[] } & object; id: string; rev: number; title: string }[]>(page, 'analysis.list', { projectId, includeArchived: false }))[0]!;
  recu.data.options.forEach((o, i) => Object.assign(o.scores, { c1: [5, 3, 4][i], c2: [4, 2, 3][i] }));
  await api(page, 'analysis.update', { projectId, id: recu.id, rev: recu.rev, title: recu.title, data: recu.data });
  await expect(row(0)).not.toContainText('Notes à compléter');
  await shot(page, 'd797-02-comparaison');
  await lisibleClairEtSombre(page, 'Comparer les offres');

  // Un montant change : la note de prix se reprend d'un clic, puis s'enregistre avec la matrice.
  const lu = await api<Item>(page, 'items.get', { id: devis[2]!.id });
  await api(page, 'items.update', { id: lu.id, rev: lu.rev, fields: { montant: 4500 } });
  await expect(row(2)).toContainText('la moins chère');
  await page.getByRole('button', { name: 'Noter le prix d’après les montants' }).click();
  // Des notes pas encore enregistrées ne se perdent pas en changeant d'onglet.
  await page.getByRole('tab', { name: /^Factures/ }).click();
  await page.getByRole('button', { name: 'Continuer la saisie' }).click();
  await page.getByRole('button', { name: 'Enregistrer', exact: true }).click();
  await expect.poll(async () => (await api<(typeof recu)[]>(page, 'analysis.list', { projectId, includeArchived: false }))[0]!.data.options.map((o) => o.scores.prix)).toEqual([2, 3, 5]);

  await page.getByRole('button', { name: `Retenir ${devis[0]!.ref}` }).click();
  await expect(dialog.getByRole('button', { name: 'Retenir cette offre' })).toBeDisabled();
  await dialog.getByLabel('Pourquoi cette offre ?').fill('Matériel plus solide, livré en deux semaines.');
  await shot(page, 'd798-01-retenir');
  await dialog.getByRole('button', { name: 'Retenir cette offre' }).click();
  await expect(dialog).toBeHidden();
  await expect(row(0)).toHaveAttribute('data-retained', 'true');
  await expect(row(0)).toContainText('Matériel plus solide');
  await expect(row(1)).toContainText('Écartée');
  await expect(page.getByRole('button', { name: /^Retenir/ })).toHaveCount(0);
  await shot(page, 'd798-02-retenue');
  await lisibleClairEtSombre(page, 'Offre retenue');
  expect((await api<Item[]>(page, 'items.list', { projectId })).find((i) => i.typeKey === 'commande')).toMatchObject({ fields: { devis: devis[0]!.id, montant: 12000 } });
  await app.close();
});

test('Studio : les réglages « Argent à recevoir » et « Motif du choix »', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  await espace(page, s.workspaces, 'Studio');
  await rubrique(page, 'Méthodes');
  await page.getByRole('button', { name: 'Créer une méthode vide' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Nom de la méthode').fill('Méthode à régler');
  await dialog.getByRole('button', { name: 'Créer le brouillon' }).click();
  await ouvrirReglagesSiEditeur(page);
  await page.getByRole('tab', { name: 'Types d’éléments' }).click();
  const income = page.getByTestId('income-studio');
  await income.locator('summary').click();
  await income.getByRole('button', { name: 'Partir de l’exemple recommandé' }).click();
  await income.scrollIntoViewIfNeeded();
  await shot(page, 'd795-07-studio');
  await lisibleClairEtSombre(page, 'Réglages du Studio');
  await page.getByRole('button', { name: 'Enregistrer le brouillon' }).click();
  await expect(page.getByText('Toutes les modifications sont enregistrées')).toBeVisible();
  const draft = (await api<{ key: string; version: string; status: string }[]>(page, 'methods.list', { includeDrafts: true })).find((d) => d.status === 'draft')!;
  const read = async () => (await api<{ definition: MethodDefinition }>(page, 'methods.get', { key: draft.key, version: draft.version })).definition;
  expect((await read()).modules).toMatchObject({ income: { funding: { typeKey: 'financement' }, payments: { typeKey: 'somme_a_recevoir' } } });
  await income.getByRole('button', { name: 'Retirer ce réglage de la méthode' }).click();
  await page.getByRole('button', { name: 'Enregistrer le brouillon' }).click();
  await expect(page.getByText('Toutes les modifications sont enregistrées')).toBeVisible();
  expect((await read()).modules ?? {}).not.toHaveProperty('income');
  await app.close();
});
