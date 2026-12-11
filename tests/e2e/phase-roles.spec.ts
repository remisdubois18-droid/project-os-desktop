/**
 * UC-09, ADR-R7 (lot R7 du chantier R) : rôles de projet déclarés au Studio (pilote d'une phase, décideur de son
 * jalon), publiés, puis attribués dans un projet (« Phases et jalons ») ; information seulement, aucun droit.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { launch, sandbox, sansCodeSurCePoste } from './app';
import { ongletProjet } from './helpers/onglets-projet';

test('rôles de projet : déclarés au Studio, cités par une phase, attribués dans le projet', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’espace').fill('Rôles');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Rôles'));
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Rôles');
  const nav = page.getByRole('navigation', { name: 'Navigation de l’espace' });

  // Studio : copie de la méthode par phases, deux rôles, pilote et décideur de la première phase.
  await nav.getByRole('button', { name: 'Méthodes', exact: true }).click();
  await page.getByRole('button', { name: /^Copier « Méthode par phases » v/ }).last().click(); // plusieurs versions fournies : la plus récente
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Créer le brouillon' }).click();
  await page.getByRole('tab', { name: 'Étapes' }).click();
  await page.getByLabel('Libellé du nouveau rôle de projet').fill('Chef de projet');
  await page.getByRole('button', { name: 'Ajouter le rôle' }).click();
  await page.getByLabel('Libellé du nouveau rôle de projet').fill('Sponsor');
  await page.getByRole('button', { name: 'Ajouter le rôle' }).click();
  // Rôle jamais cité : signalé par la simulation, sans bloquer.
  // D-168 : avec des points à vérifier, seule la phrase de comptage parle (0 bloquant).
  await expect(page.getByRole('region', { name: 'Validation de la méthode' })).toContainText(/0 bloquant, \d+ à vérifier/);
  await page.getByLabel('Rôle pilote de l’étape 1').selectOption({ label: 'Chef de projet' });
  await page.getByLabel('Rôle décideur du jalon de l’étape 1').selectOption({ label: 'Sponsor' });
  await expect(page.getByRole('button', { name: 'Retirer le rôle Sponsor' })).toBeDisabled();
  await page.getByRole('button', { name: 'Enregistrer le brouillon' }).click();
  await expect(page.getByText('Toutes les modifications sont enregistrées')).toBeVisible();
  await page.getByRole('button', { name: 'Publier…' }).click();
  await dialog.getByRole('button', { name: /^Publier définitivement la version/ }).click();
  await expect(dialog).toBeHidden();

  // Projet : rôles listés, attribution, rappel dans la phase en cours.
  await nav.getByRole('button', { name: 'Projets', exact: true }).click();
  await page.getByRole('button', { name: 'Nouveau projet' }).click();
  await page.getByRole('radio', { name: /Méthode par phases \(copie\)/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill('Projet à rôles');
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  await ongletProjet(page, 'Étapes et jalons');
  const roles = page.locator('[data-phases="roles"]');
  await expect(roles).toContainText('ils ne donnent ni ne retirent aucun droit');
  await expect(roles.locator('tr[data-role="sponsor"]')).toContainText('décide le jalon de');
  await page.getByLabel('Personne du rôle « Sponsor »').fill('Dominique Durand');
  await roles.locator('tr[data-role="sponsor"]').getByRole('button', { name: 'Enregistrer' }).click();
  await expect(page.locator('[data-phases="roles-phase"]')).toContainText('Décideur attendu du jalon : Sponsor (Dominique Durand)');
  await expect(page.locator('[data-phases="roles-phase"]')).toContainText('Pilote : Chef de projet (non attribué)');
  await ongletProjet(page, 'Historique');
  await expect(page.locator('.project-history')).toContainText('Rôle « Sponsor » attribué à Dominique Durand');
  await app.close();
});

type Json = Record<string, any>;

async function api<T = Json>(page: Page, method: string, params?: unknown): Promise<T> {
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

/**
 * Mandat D-288, tranche J1 (EXT-A-10) : au Studio, l'auteur désigne le décideur d'un point de validation et de la clôture (panneau
 * de l'étape), comme celui d'une sortie. Panne : un point qui cite un rôle absent de la méthode est signalé, corrigé à l'écran.
 * Le choix publié atteint le projet : décideur de la clôture affiché, décision du point tracée avec le décideur attendu.
 */
test('décideur d’un point de validation et de la clôture désigné au Studio, puis rappelé et tracé dans le projet', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  const erreurs: string[] = [];
  page.on('pageerror', (e) => erreurs.push(e.message));
  await page.getByLabel('Nom de l’espace').fill('Décideurs');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Décideurs'));
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Décideurs');
  const nav = page.getByRole('navigation', { name: 'Navigation de l’espace' });

  // Brouillon préparé : deux rôles, un point sur la première étape qui cite un rôle retiré de la méthode (donnée manquante).
  const key = 'user.methode_decideurs';
  const source = (await api(page, 'methods.get', { key: 'builtin.phases', version: '1.3.0' })).definition as Json;
  Object.assign(source, { key, version: '1.0.0', name: 'Méthode à décideurs', formatVersion: 2 });
  source.projectRoles = [{ key: 'chef', label: 'Chef de projet' }, { key: 'sponsor', label: 'Sponsor' }];
  source.phases[0].points = [{ id: 'pt_revue', label: 'Revue du dossier', level: 'info', deciderRole: 'comite_retire', checks: [] }];
  await api(page, 'methods.createDraft', { key, version: '1.0.0', name: source.name, definition: source });

  await nav.getByRole('button', { name: 'Méthodes', exact: true }).click();
  await page.locator(`tr[data-method="${key}@1.0.0"]`).getByRole('button', { name: /Modifier/ }).click();
  await expect(page.getByRole('heading', { name: /Méthode à décideurs v1\.0\.0/ })).toBeVisible();
  const frise = page.getByRole('region', { name: 'Frise des étapes' });
  const premiere = source.phases[0].label as string;
  const derniere = source.phases[source.phases.length - 1].label as string;
  await frise.getByRole('button', { name: new RegExp(`^1\\. ${premiere}`) }).click();
  let panneau = page.getByRole('region', { name: `Étape ${premiere}` });
  const decideurPoint = panneau.getByLabel('Rôle décideur du point « Revue du dossier »');
  // Panne : le rôle cité n'existe plus ; il reste affiché pour être corrigé, et la validation le signale.
  await expect(decideurPoint.locator('option:checked')).toHaveText('Rôle absent de la méthode');
  await expect(page.getByRole('region', { name: 'Validation de la méthode' })).toContainText(/[1-9]\d* bloquant/);
  // Choix vide : le rôle est retiré du point (aucun décideur), puis le Sponsor est choisi.
  await decideurPoint.selectOption({ label: '— Aucun —' });
  await expect(decideurPoint).toHaveValue('');
  await expect(page.getByRole('region', { name: 'Validation de la méthode' })).toContainText(/0 bloquant/);
  await decideurPoint.selectOption({ label: 'Sponsor' });
  await expect(decideurPoint).toHaveValue('sponsor');
  await expect(page.getByRole('region', { name: 'Validation de la méthode' })).toContainText(/0 bloquant/);
  // Clôture : réglée depuis le panneau de la dernière étape.
  await frise.getByRole('button', { name: new RegExp(`^${source.phases.length}\\. ${derniere}`) }).click();
  panneau = page.getByRole('region', { name: `Étape ${derniere}` });
  await panneau.getByLabel('Rôle décideur du jalon de clôture').selectOption({ label: 'Sponsor' });
  await page.getByRole('button', { name: 'Enregistrer le brouillon' }).click();
  await expect(page.getByText('Toutes les modifications sont enregistrées')).toBeVisible();
  const enregistre = (await api(page, 'methods.get', { key, version: '1.0.0' })).definition as Json;
  expect(enregistre.phases[0].points[0].deciderRole).toBe('sponsor');
  expect(enregistre.closure.deciderRole).toBe('sponsor');
  expect(await page.locator('body').innerText()).not.toContain('comite_retire');
  await page.getByRole('button', { name: 'Publier…' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: /^Publier définitivement la version/ }).click();
  await expect(dialog).toBeHidden();

  // Projet : Sponsor attribué ; clôture rappelée ; décision du point par une autre personne, tracée avec le décideur attendu.
  await nav.getByRole('button', { name: 'Projets', exact: true }).click();
  await page.getByRole('button', { name: 'Nouveau projet' }).click();
  await page.getByRole('radio', { name: /Méthode à décideurs/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill('Projet à décideurs');
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  await ongletProjet(page, 'Étapes et jalons');
  const roles = page.locator('[data-phases="roles"]');
  await page.getByLabel('Personne du rôle « Sponsor »').fill('Dominique Durand');
  await roles.locator('tr[data-role="sponsor"]').getByRole('button', { name: 'Enregistrer' }).click();
  await page.getByRole('button', { name: 'Décider le point « Revue du dossier »…' }).click();
  await dialog.getByRole('radio', { name: 'Validé', exact: true }).check();
  await dialog.getByRole('button', { name: 'Enregistrer la décision' }).click();
  await expect(dialog).toBeHidden();
  await ongletProjet(page, 'Fiche projet', { exact: true });
  await expect(page.locator('.closure-panel [data-closure="decider"]')).toContainText('Décideur attendu de la clôture : Sponsor (Dominique Durand)');
  await ongletProjet(page, 'Historique');
  await expect(page.locator('.project-history')).toContainText('décideur attendu : Dominique Durand (rôle « Sponsor »)');
  expect(erreurs).toEqual([]);
  await app.close();
});

/**
 * Mandat D-288, tranche J1 (EXT-A-3), espace d'équipe : l'écart de décideur se compare par compte. Le Sponsor est attribué au compte
 * de Dominique, renommé ensuite ; un second compte porte le nom « Dominique Durand ». À l'écran, la décision du point par le compte
 * homonyme est tracée « (autre compte) » à l'historique ; celle du compte attribué, renommé, ne l'est pas.
 */
test('espace d’équipe : la décision d’un compte homonyme du décideur attendu est tracée, celle du compte attribué non', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  const erreurs: string[] = [];
  page.on('pageerror', (e) => erreurs.push(e.message));
  await page.getByLabel('Nom de l’espace').fill('Équipe décideurs');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Equipe'));
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Équipe décideurs');
  const nav = page.getByRole('navigation', { name: 'Navigation de l’espace' });

  // Méthode publiée : un point « pour information » de la première étape décidé par le Sponsor ; un projet qui la suit.
  const key = 'user.methode_equipe';
  const definition = (await api(page, 'methods.get', { key: 'builtin.phases', version: '1.3.0' })).definition as Json;
  Object.assign(definition, { key, version: '1.0.0', name: 'Méthode d’équipe', formatVersion: 2 });
  definition.projectRoles = [{ key: 'sponsor', label: 'Sponsor' }];
  definition.phases[0].points = [{ id: 'pt_revue', label: 'Revue du dossier', level: 'info', deciderRole: 'sponsor', checks: [] }];
  await api(page, 'methods.importDefinition', { definition });
  const project = await api<{ id: string }>(page, 'projects.create', { name: 'Projet d’équipe', methodKey: key, methodVersion: '1.0.0' });

  // Équipe : compte attribué puis renommé, compte homonyme ; les deux peuvent décider.
  await api(page, 'access.enableTeam', { confirm: true, accountName: 'Camille' });
  await sansCodeSurCePoste(page);
  const titulaire = await api<{ id: string; rev: number }>(page, 'access.createAccount', { name: 'Dominique Durand' });
  await api(page, 'phases.assignRole', { projectId: project.id, roleKey: 'sponsor', person: 'Dominique Durand', accountId: titulaire.id });
  await api(page, 'access.updateAccount', { id: titulaire.id, rev: titulaire.rev, name: 'Dominique Durand (DSI)' });
  const homonyme = await api<{ id: string }>(page, 'access.createAccount', { name: 'Dominique Durand' });
  const pilotes = await api<{ id: string }>(page, 'access.createRole', { name: 'Pilotes', fromPreset: 'responsable-projet' });
  for (const a of [titulaire, homonyme]) await api(page, 'access.assign', { accountId: a.id, roleId: pilotes.id, scope: { kind: 'workspace' } });

  const decider = async () => {
    await nav.getByRole('button', { name: 'Projets', exact: true }).click();
    await page.getByRole('button', { name: 'Tous', exact: true }).click();
    await page.locator('.project-card', { hasText: 'Projet d’équipe' }).click();
    await ongletProjet(page, 'Étapes et jalons');
    await page.getByRole('button', { name: 'Décider le point « Revue du dossier »…' }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('radio', { name: 'Validé', exact: true }).check();
    await dialog.getByRole('button', { name: 'Enregistrer la décision' }).click();
    await expect(dialog).toBeHidden();
    await ongletProjet(page, 'Historique');
  };
  const historique = page.locator('.project-history');

  await api(page, 'access.selectAccount', { accountId: homonyme.id });
  await expect(page.getByTestId('current-account')).toContainText('Dominique Durand');
  await decider();
  await expect(historique).toContainText('décision prise par Dominique Durand (autre compte), décideur attendu : Dominique Durand (rôle « Sponsor »)');

  await api(page, 'access.selectAccount', { accountId: titulaire.id });
  await expect(page.getByTestId('current-account')).toContainText('Dominique Durand (DSI)');
  await decider();
  await expect(historique.getByText(/Point « Revue du dossier » : validé/)).toHaveCount(2);
  await expect(historique.getByText(/décideur attendu/)).toHaveCount(1);
  expect(erreurs).toEqual([]);
  await app.close();
});
