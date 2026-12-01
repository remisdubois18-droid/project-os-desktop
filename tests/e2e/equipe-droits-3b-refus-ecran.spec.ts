/**
 * EQUIPE-DROITS, étape 3b (UC-36, UC-08 ; n° 27 seconde moitié, demande W3-5-A reprise de `w3-5-equipe-deux-postes.spec.ts`) —
 * mots des droits et des refus à l'écran, par le produit assemblé :
 * - Paul (droit de créer limité au type « risque ») ouvre Alpha : « + Action » est montré avec la note de 3a ; il crée une
 *   action : l'alerte dit « Opération refusée » et « Créer un objet », sans aucun nom de méthode (attente de W3-5-A, telle quelle) ;
 * - Tom (Observateur) ouvre « Membres et rôles », « Mes permissions » : ni « (s) » ni « dérogation ».
 * Données fictives.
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

test('refus sans nom de méthode, aperçu sans « (s) » ni « dérogation »', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’espace').fill('Équipe mots');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'EquipeMots'));
  await page.getByLabel('Votre nom').fill('Nadia');
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.getByRole('heading', { name: 'Mon travail', exact: true })).toBeVisible();
  const nav = page.getByRole('navigation', { name: 'Navigation de l’espace' });
  await nav.getByRole('button', { name: 'Aide', exact: true }).click();

  await api<{ id: string }>(page, 'projects.create', { name: 'Alpha', methodKey: 'builtin.phases', methodVersion: '1.0.0' });
  await api(page, 'access.enableTeam', { confirm: true });
  await sansCodeSurCePoste(page);
  const observateur = await api<{ id: string }>(page, 'access.createRole', { name: 'Observateur', fromPreset: 'observateur' });
  const risques = await api<{ id: string }>(page, 'access.createRole', {
    name: 'Saisie des risques',
    permissions: [{ grant: { kind: 'capability', method: 'items.create' }, scope: { kind: 'type', typeKey: 'risque' } }],
  });
  const account = (name: string) => api<{ id: string }>(page, 'access.createAccount', { name });
  const assign = (accountId: string, roleId: string) => api(page, 'access.assign', { accountId, roleId, scope: { kind: 'workspace' } });
  const paul = await account('Paul');
  await assign(paul.id, observateur.id);
  await assign(paul.id, risques.id);
  const tom = await account('Tom');
  await assign(tom.id, observateur.id);

  const as = async (id: string, name: string) => {
    await nav.getByRole('button', { name: 'Aide', exact: true }).click();
    await api(page, 'access.selectAccount', { accountId: id });
    await expect(page.getByTestId('current-account')).toContainText(name);
  };

  // Paul : « + Action » montré avec la note « selon le type » ; la création d'une action est refusée, sans nom de méthode.
  await as(paul.id, 'Paul');
  await nav.getByRole('button', { name: 'Projets', exact: true }).click();
  await page.locator('.project-card', { hasText: 'Alpha' }).click();
  await expect(page.getByRole('heading', { name: 'Alpha' })).toBeVisible();
  await ongletProjet(page, 'Fiche projet', { exact: true });
  await expect(page.locator('[data-create-right-note="partial"]')).toHaveText('Vos droits de création dépendent du type d’élément : l’enregistrement peut être refusé.');
  await page.getByRole('button', { name: '+ Action', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Titre').fill('Action refusée');
  await dialog.getByRole('button', { name: 'Créer' }).click();
  const alert = page.getByRole('alert').first();
  await expect(alert).toContainText('Opération refusée');
  await expect(alert).toContainText('« Créer un objet »');
  await expect(alert).not.toContainText(/\b[a-z]+\.[a-zA-Z]+\b/);
  // La saisie n'est pas enregistrée : la fenêtre se ferme par la garde « Quitter sans enregistrer ? ».
  const creation = page.getByRole('dialog', { name: 'Action — création' });
  await creation.getByRole('button', { name: 'Annuler' }).click();
  await page.getByRole('dialog', { name: 'Quitter sans enregistrer ?' }).getByRole('button', { name: 'Abandonner les modifications' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);

  // Tom : « Membres et rôles », « Mes permissions » — ni « (s) » ni « dérogation » ; le texte de la règle du poste est bien là.
  await as(tom.id, 'Tom');
  await nav.getByRole('button', { name: 'Membres et rôles', exact: true }).click();
  await page.getByRole('tab', { name: 'Mes permissions' }).click();
  const apercu = page.locator('.access-effective');
  await expect(apercu.locator('p.muted').first()).toContainText(/\d+ accordées?, /);
  await expect(apercu.locator('tr[data-method="access.setStationPolicy"]')).toContainText('(exception justifiée, tracée)');
  const texte = (await apercu.textContent()) ?? '';
  expect(texte).not.toContain('(s)');
  expect(texte).not.toMatch(/dérogation/i);
  await app.close();
});
