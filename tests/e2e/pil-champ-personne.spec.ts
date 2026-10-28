/**
 * Tranche PIL-P (REV-PI-3 : liste des comptes de l'équipe + saisie libre) : en espace d'équipe, les champs « personne » de
 * l'assistant de création de projet, d'une action et des rôles de projet proposent les comptes actifs ; l'aide « Vouliez-vous
 * dire » remplace une saisie approchée par le nom exact du compte, sur clic seulement ; un nom libre (prestataire sans compte)
 * reste enregistré tel quel ; un rôle de projet attribué à un nom de compte est relié à ce compte (`accountId`). Le Studio ne
 * reçoit pas la liste (D-PIL-13) ; un compte créé pendant que l'écran est ouvert est proposé à la saisie suivante. Les noms sont tapés : la liste native du `<datalist>` ne se pilote pas au clavier dans
 * Playwright, ses options sont lues dans le DOM.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { launch, sandbox } from './app';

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

test('champ « personne » : comptes de l’équipe proposés, saisie libre gardée, rôle relié au compte, Studio sans liste', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’espace').fill('Équipe PIL');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'EquipePIL'));
  await page.getByLabel('Votre nom').fill('Léa Martin');
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.getByRole('heading', { name: 'Mon travail', exact: true })).toBeVisible();
  const nav = page.getByRole('navigation', { name: 'Navigation de l’espace' });

  // Équipe : Léa (administratrice, compte courant), Carla et Bruno actifs, Ancien désactivé.
  await api(page, 'access.enableTeam', { confirm: true });
  const carla = await api<{ id: string }>(page, 'access.createAccount', { name: 'Carla' });
  await api(page, 'access.createAccount', { name: 'Bruno' });
  const ancien = await api<{ id: string; rev: number }>(page, 'access.createAccount', { name: 'Ancien' });
  await api(page, 'access.updateAccount', { id: ancien.id, rev: ancien.rev, active: false });

  // Studio : copie de la méthode par phases avec un rôle « Sponsor » décideur du premier jalon. Aucune liste de personnes.
  await nav.getByRole('button', { name: 'Méthodes', exact: true }).click();
  await page.getByRole('button', { name: /^Copier « Méthode par phases » v/ }).last().click(); // plusieurs versions fournies : la plus récente
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Créer le brouillon' }).click();
  await page.getByRole('tab', { name: 'Phases' }).click();
  await page.getByLabel('Libellé du nouveau rôle de projet').fill('Sponsor');
  await page.getByRole('button', { name: 'Ajouter le rôle' }).click();
  await page.getByLabel('Rôle décideur du jalon de la phase 1').selectOption({ label: 'Sponsor' });
  // Champ « personne » du Studio (valeur par défaut du « Responsable » d'une action) : saisie simple, aucune liste.
  await page.getByRole('tab', { name: 'Types d’éléments' }).click();
  await page.getByRole('button', { name: /^Action/ }).click();
  const defaut = page.getByRole('group', { name: 'Champ Responsable' }).getByLabel('Valeur par défaut');
  await expect(defaut).toBeVisible();
  await expect(defaut).not.toHaveAttribute('list', /.*/);
  await defaut.fill('carla');
  await expect(page.getByText(/Vouliez-vous dire/)).toHaveCount(0);
  await defaut.fill('');
  await expect(page.locator('datalist')).toHaveCount(0);
  await page.getByRole('button', { name: 'Enregistrer le brouillon' }).click();
  await expect(page.getByText('Toutes les modifications sont enregistrées')).toBeVisible();
  await page.getByRole('button', { name: 'Publier…' }).click();
  await dialog.getByRole('button', { name: /^Publier définitivement la version/ }).click();
  await expect(dialog).toBeHidden();

  // Assistant de création : le champ « Responsable » du projet propose les comptes actifs (pas le compte désactivé).
  await nav.getByRole('button', { name: 'Projets', exact: true }).click();
  await page.getByRole('button', { name: 'Nouveau projet' }).click();
  await page.getByRole('radio', { name: /Méthode par phases \(copie\)/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill('Travaux');
  await page.getByRole('button', { name: 'Paramètres avancés' }).click();
  const owner = page.getByLabel('Responsable du projet', { exact: true });
  const ownerList = await owner.getAttribute('list');
  expect(ownerList).toBeTruthy();
  expect(await page.locator(`datalist[id="${ownerList}"] option`).evaluateAll((os) => os.map((o) => o.getAttribute('value')))).toEqual([
    'Bruno',
    'Carla',
    'Léa Martin',
  ]);
  await owner.fill('lea martin');
  await page.getByRole('button', { name: 'Utiliser « Léa Martin »' }).click();
  await expect(owner).toHaveValue('Léa Martin');
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  await expect(page.getByRole('heading', { name: /Travaux/ })).toBeVisible();

  // Action : « carla » proposé comme « Carla » (sur clic) ; « Sophie », prestataire sans compte, reste un nom libre.
  await page.getByRole('tab', { name: 'Actions' }).click();
  await page.getByRole('button', { name: '+ Action' }).click();
  const editor = page.getByRole('dialog');
  await editor.getByLabel('Titre').fill('Relancer le fournisseur');
  const responsable = editor.getByLabel('Responsable', { exact: true });
  await responsable.fill('carla');
  await expect(editor.getByText('Vouliez-vous dire « Carla » (compte de l’équipe) ?')).toBeVisible();
  await expect(responsable).toHaveValue('carla');
  await editor.getByRole('button', { name: 'Utiliser « Carla »' }).click();
  await expect(responsable).toHaveValue('Carla');
  await editor.getByRole('button', { name: 'Créer' }).click();
  await expect(editor).toBeHidden();
  await page.getByRole('button', { name: '+ Action' }).click();
  await editor.getByLabel('Titre').fill('Chiffrer la reprise');
  await editor.getByLabel('Responsable', { exact: true }).fill('Sophie');
  await expect(editor.getByText(/Vouliez-vous dire/)).toHaveCount(0);
  await editor.getByRole('button', { name: 'Créer' }).click();
  await expect(editor).toBeHidden();

  const projects = await api<{ id: string; name: string }[]>(page, 'projects.list', {});
  const travaux = projects.find((p) => p.name === 'Travaux')!;
  const detail = await api<{ project: { fields: Record<string, unknown> } }>(page, 'projects.get', { id: travaux.id });
  expect(detail.project.fields.responsable).toBe('Léa Martin');
  const items = await api<{ title: string; fields: Record<string, unknown> }[]>(page, 'items.list', { projectId: travaux.id });
  expect(Object.fromEntries(items.map((i) => [i.title, i.fields.responsable]))).toEqual({ 'Relancer le fournisseur': 'Carla', 'Chiffrer la reprise': 'Sophie' });

  // Compte créé pendant que le projet est ouvert : proposé dès la saisie suivante, sans fermer l'écran.
  await api(page, 'access.createAccount', { name: 'Dora' });
  await page.getByRole('button', { name: '+ Action' }).click();
  const list = await editor.getByLabel('Responsable', { exact: true }).getAttribute('list');
  await expect(editor.locator(`datalist[id="${list}"] option[value="Dora"]`)).toHaveCount(1);
  await editor.getByRole('button', { name: 'Annuler' }).click();
  await expect(editor).toBeHidden();

  // Rôle de projet : un nom de compte relie le rôle au compte ; un nom libre ne relie rien ; un rôle déjà attribué au même
  // nom sans compte se relie au compte (bouton « Enregistrer » actif).
  await page.getByRole('tab', { name: 'Phases et jalons' }).click();
  const roles = page.locator('[data-phases="roles"]');
  await page.getByLabel('Personne du rôle « Sponsor »').fill('Carla');
  await roles.locator('tr[data-role="sponsor"]').getByRole('button', { name: 'Enregistrer' }).click();
  await expect(page.locator('[data-phases="roles-phase"]')).toContainText('Décideur attendu du jalon : Sponsor (Carla)');
  let overview = await api<{ roles: { key: string; person: string | null; accountId: string | null }[] }>(page, 'phases.overview', { projectId: travaux.id });
  expect(overview.roles.find((r) => r.key === 'sponsor')).toMatchObject({ person: 'Carla', accountId: carla.id });
  await page.getByLabel('Personne du rôle « Sponsor »').fill('Sophie');
  await roles.locator('tr[data-role="sponsor"]').getByRole('button', { name: 'Enregistrer' }).click();
  await expect(page.locator('[data-phases="roles-phase"]')).toContainText('Décideur attendu du jalon : Sponsor (Sophie)');
  overview = await api(page, 'phases.overview', { projectId: travaux.id });
  expect(overview.roles.find((r) => r.key === 'sponsor')).toMatchObject({ person: 'Sophie', accountId: null });
  await api(page, 'phases.assignRole', { projectId: travaux.id, roleKey: 'sponsor', person: 'Bruno' });
  await page.getByRole('tab', { name: 'Tableau de bord' }).click();
  await page.getByRole('tab', { name: 'Phases et jalons' }).click();
  await expect(page.getByLabel('Personne du rôle « Sponsor »')).toHaveValue('Bruno');
  await roles.locator('tr[data-role="sponsor"]').getByRole('button', { name: 'Enregistrer' }).click();
  await expect.poll(async () => (await api<typeof overview>(page, 'phases.overview', { projectId: travaux.id })).roles.find((r) => r.key === 'sponsor')?.accountId).toBeTruthy();
  await app.close();
});
