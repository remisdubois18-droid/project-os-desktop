/**
 * D-786 à D-788 (UC-18, UC-21) dans l'application assemblée : deux projets ont le même fournisseur, son téléphone s'écrit une fois et se lit dans les
 * deux ; la page réunit marchés, montants et alertes ; un projet prend un fournisseur dans l'annuaire. Tout se fait à l'écran.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { launch, sandbox, shot } from './app';
import { ouvrirProjet, rubrique } from './helpers/espaces';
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

async function projet(page: Page, name: string, supplier: string, montant: number): Promise<void> {
  const { id: projectId } = await api<{ id: string }>(page, 'projects.create', { name, methodKey: 'builtin.phases', methodVersion: '1.16.0' });
  const creer = (typeKey: string, title: string, fields: Record<string, unknown> = {}) => api<{ id: string }>(page, 'items.create', { projectId, typeKey, title, fields });
  const f = await creer('fournisseur', supplier, { contact: 'Camille Petit' });
  const m = await creer('marche', `Marché ${name}`, { titulaire: f.id, montant_initial: montant, numero: 'N-12', date_fin: '2030-01-31' });
  await creer('facture', `Facture ${name}`, { marche: m.id, montant: 250 });
}

test('un fournisseur de deux projets, sa fiche commune, ses marchés et ses alertes', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’Espace de travail').fill('Fournisseurs');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Fournisseurs'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
  await projet(page, 'Renouveler les écrans', 'Nord Services', 1200);
  await projet(page, 'Refaire le réseau', 'NORD services', 3000);
  await projet(page, 'Aménager l’accueil', 'Nord Services SA', 500);
  const dialog = page.getByRole('dialog');

  // Marchés de tous les projets.
  await rubrique(page, 'Fournisseurs et marchés');
  const marches = page.getByRole('table', { name: 'Marchés de tous les projets' });
  await expect(marches.getByRole('row')).toHaveCount(4);
  await expect(page.locator('[data-figure="current"]')).toContainText(/4\s700,00\s€/);
  await expect(page.locator('[data-figure="invoiced"]')).toContainText('750,00 €');
  await shot(page, 'd786-01-marches');

  // L'annuaire se remplit depuis les projets.
  await page.getByRole('tab', { name: 'Fournisseurs' }).click();
  await page.getByRole('button', { name: 'Ajouter Nord Services à l’annuaire' }).click();
  const annuaire = page.getByRole('table', { name: 'Annuaire des fournisseurs' });
  const nord = annuaire.locator('[data-supplier="nord services" i]');
  await expect(nord).toContainText('2 projets');
  await page.getByRole('button', { name: 'Nord Services SA est déjà dans l’annuaire sous un autre nom' }).click();
  await dialog.getByLabel('Sous quel nom ?').selectOption({ label: 'NORD services' });
  await dialog.getByRole('button', { name: 'C’est le même' }).click();
  await expect(dialog).toBeHidden();
  await expect(nord).toContainText('3 projets');
  await expect(page.locator('.suppliers-outside')).toHaveCount(0);

  await nord.getByRole('button', { name: 'NORD services', exact: true }).click();
  await dialog.getByRole('textbox', { name: /^Nom(\s|$)/ }).fill('Nord Services');
  await dialog.getByLabel('Téléphone').fill('01 23 45 67 89');
  await dialog.getByLabel('Courriel').fill('contact@');
  await dialog.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(dialog).toContainText('Cette adresse n’est pas complète');
  await dialog.getByLabel('Courriel').fill('contact@exemple.fr');
  await shot(page, 'd786-02-fiche');
  await dialog.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(nord).toContainText('01 23 45 67 89');

  // Un fournisseur retiré par erreur revient.
  await page.getByRole('button', { name: 'Ajouter un fournisseur…' }).click();
  await dialog.getByRole('textbox', { name: /^Nom(\s|$)/ }).fill('Atelier du Sud');
  await dialog.getByRole('button', { name: 'Ajouter', exact: true }).click();
  await page.getByRole('button', { name: 'Gestes de « Atelier du Sud »' }).click();
  await page.getByRole('menuitem', { name: 'Retirer de l’annuaire…' }).click();
  await dialog.getByRole('button', { name: 'Retirer', exact: true }).click();
  await expect(annuaire.locator('[data-supplier="Atelier du Sud"]')).toHaveCount(0);
  await page.getByRole('button', { name: 'Annuler', exact: true }).click();
  await expect(annuaire.locator('[data-supplier="Atelier du Sud"]')).toBeVisible();
  await shot(page, 'd786-03-annuaire');

  // Ses marchés, puis une fiche qui se referme ici.
  await nord.getByRole('button', { name: /^Voir 3 marchés en cours/ }).click();
  await page.getByLabel('Rechercher', { exact: true }).fill('reseau');
  await expect(page.getByTestId('markets-count')).toHaveText('1 sur 3 marchés');
  await marches.getByRole('button', { name: /Marché Refaire le réseau — ouvrir la fiche/ }).click();
  await expect(dialog).toContainText('Marché Refaire le réseau');
  await page.keyboard.press('Escape');
  await expect(marches.getByRole('button', { name: /Marché Refaire le réseau/ })).toBeFocused();
  await page.getByRole('button', { name: 'Tout montrer' }).click();
  // Trois factures reçues sur des marchés pas encore signés (D-866) s'ajoutent aux trois premières alertes.
  await page.getByRole('tab', { name: 'Alertes (6)' }).click();
  await expect(page.getByRole('table', { name: 'Alertes des achats de tous les projets' }).getByRole('row')).toHaveCount(7);
  await shot(page, 'd786-04-alertes');

  // Dans un projet : les coordonnées communes, et un fournisseur pris dans l'annuaire.
  await ouvrirProjet(page, 'Refaire le réseau');
  await ongletProjet(page, 'Marchés et achats', { exact: true });
  await page.getByRole('button', { name: 'NORD services', exact: true }).click();
  await expect(dialog.getByTestId('item-supplier')).toContainText('01 23 45 67 89');
  await shot(page, 'd786-05-dans-un-projet');
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await page.getByRole('button', { name: 'Choisir dans l’annuaire…' }).click();
  await expect(dialog.getByRole('checkbox')).toHaveCount(1);
  await dialog.getByLabel('Atelier du Sud').check();
  await shot(page, 'd786-06-choisir');
  await dialog.getByRole('button', { name: 'Ajouter au projet' }).click();
  await expect(dialog).toBeHidden();
  await page.getByRole('button', { name: 'Choisir dans l’annuaire…' }).click();
  await expect(dialog).toContainText('déjà dans ce projet');
  await app.close();
});
