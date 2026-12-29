/**
 * D-950, D-951, sur le produit construit (méthode par phases) : préparer une campagne, passer ses tests l'un après l'autre, noter un échec avec son
 * anomalie déjà remplie, annuler, finir, puis créer une anomalie depuis « Exécutions en échec ». Aucune date.
 */
import { expect, test } from '@playwright/test';
import { sandbox, shot } from './app';
import { lisibleClairEtSombre } from './helpers/accessibilite';
import { ouvrirProjet } from './helpers/espaces';
import { ongletProjet } from './helpers/onglets-projet';
import { api, setupFree } from './helpers/t6-colonnes';

type ItemLite = { id: string; ref: string; rev: number; typeKey: string; title: string; state: string; fields: Record<string, unknown>; deletedAt: string | null };

test('dérouler une campagne : réussi et suivant, échec avec anomalie remplie, annuler, bilan', async () => {
  test.setTimeout(300_000);
  const { app, page } = await setupFree(sandbox(), 'Premier', 0, false, /Méthode simple/, 'action');
  const erreurs: string[] = [];
  page.on('pageerror', (e) => erreurs.push(e.message));
  const { id: projectId } = await api<{ id: string }>(page, 'projects.create', { name: 'Portail', methodKey: 'builtin.phases' });
  const mk = (typeKey: string, title: string, fields: Record<string, unknown> = {}) => api<ItemLite>(page, 'items.create', { projectId, typeKey, title, fields });
  const list = async (typeKey: string) => (await api<ItemLite[]>(page, 'items.list', { projectId })).filter((i) => i.typeKey === typeKey && !i.deletedAt);
  const c = await mk('campagne', 'Version 2');
  const t1 = await mk('cas_de_test', 'Créer un compte', { scenario: 'Ouvrir la page d’accueil.\nRemplir le formulaire et valider.', resultat_attendu: 'Le compte est créé et un courriel arrive.' });
  const t2 = await mk('cas_de_test', 'Exporter la liste', { scenario: 'Ouvrir la liste, puis « Exporter ».', resultat_attendu: 'Le fichier contient toutes les lignes.' });
  const t3 = await mk('cas_de_test', 'Fermer la session', { scenario: 'Choisir « Quitter ».', resultat_attendu: 'La page de connexion s’affiche.' });

  await ouvrirProjet(page, 'Portail');
  await ongletProjet(page, 'Recette', { exact: true });
  const tab = page.locator('[data-quality="onglet"]');
  const prep = tab.locator('[data-quality="preparer"]');
  await prep.getByLabel('Campagne').selectOption({ label: `${c.ref} — Version 2` });
  for (const t of [t1, t2, t3]) await prep.getByRole('checkbox', { name: new RegExp(t.title) }).check();
  await prep.getByRole('button', { name: 'Préparer 3 exécutions' }).click();
  await prep.getByRole('button', { name: 'Dérouler les tests' }).click();

  const run = page.getByRole('dialog', { name: `Dérouler ${c.ref} — Version 2` });
  const titre = run.locator('#campaign-run-title');
  await expect(titre).toHaveText(`${t1.ref} — Créer un compte`);
  await expect(run).toContainText('Le compte est créé et un courriel arrive.');
  await expect(run.getByLabel('Testeur')).toHaveValue('Camille');
  await expect(run).toContainText('Aucun test passé sur 3.');
  await shot(page, 'd950-1-test');

  // Un double clic ne note qu'un test ; le suivant s'ouvre, lu depuis son titre.
  await run.getByRole('button', { name: 'Réussi et suivant' }).dblclick();
  await expect(titre).toHaveText(`${t2.ref} — Exporter la liste`);
  await expect(titre).toBeFocused();
  await expect(run).toContainText('1 test passé sur 3 : 1 réussi.');
  const e1 = (await list('execution')).find((e) => e.fields.cas_de_test === t1.id)!;
  expect(e1).toMatchObject({ state: 'reussie', fields: { testeur: 'Camille' } });

  // Échec : le constat manque, rien n'est écrit ; puis l'anomalie reprend le constat, le scénario et l'attendu.
  await run.getByRole('button', { name: 'En échec…' }).click();
  await expect(run.getByLabel('Résultat obtenu')).toBeFocused();
  await run.getByRole('button', { name: 'Noter l’échec et suivant' }).click();
  await expect(run.getByRole('alert')).toContainText('Notez le résultat obtenu.');
  expect(await list('anomalie')).toHaveLength(0);
  await run.getByLabel('Résultat obtenu').fill('Il manque la dernière ligne.');
  await expect(run.getByLabel('Titre')).toHaveValue(`Échec de ${t2.ref} : Exporter la liste`);
  await expect(run.getByLabel('Description')).toHaveValue(/Il manque la dernière ligne\.[\s\S]*Ouvrir la liste[\s\S]*toutes les lignes/);
  await run.getByLabel('Gravité').selectOption({ label: 'Majeure' });
  await shot(page, 'd950-2-echec');
  await lisibleClairEtSombre(page, 'Échec d’un test');
  await run.getByRole('button', { name: 'Noter l’échec et suivant' }).click();
  await expect(titre).toHaveText(`${t3.ref} — Fermer la session`);
  const [a] = await list('anomalie');
  const e2 = (await list('execution')).find((e) => e.fields.cas_de_test === t2.id)!;
  expect(e2.state).toBe('en_echec');
  expect(a!.fields).toMatchObject({ execution: e2.id, gravite: 'majeure' });
  await expect(run.getByRole('button', { name: `Ouvrir ${a!.ref}` })).toBeVisible();
  await shot(page, 'd950-3-suivant');

  // « Annuler » : retour au test, anomalie à la corbeille ; l'échec est ensuite noté sans anomalie.
  await run.getByRole('button', { name: 'Annuler', exact: true }).click();
  await expect(titre).toHaveText(`${t2.ref} — Exporter la liste`);
  await expect(titre).toBeFocused();
  await expect(run.getByLabel('Résultat obtenu')).toHaveValue('Il manque la dernière ligne.');
  expect(await list('anomalie')).toHaveLength(0);
  await run.getByRole('button', { name: 'En échec…' }).click();
  await run.getByRole('checkbox', { name: 'Créer une anomalie' }).uncheck();
  await run.getByRole('button', { name: 'Noter l’échec et suivant' }).click();
  await expect(titre).toHaveText(`${t3.ref} — Fermer la session`);

  // Une saisie non notée est gardée d'un test à l'autre, et la fermeture la demande.
  await run.getByLabel('Résultat obtenu').fill('Conforme.');
  await run.locator(`[data-run-test="${e1.ref}"]`).click();
  await run.locator('[data-outcome="todo"]').click();
  await expect(run.getByLabel('Résultat obtenu')).toHaveValue('Conforme.');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog', { name: 'Quitter sans enregistrer ?' })).toBeVisible();
  await page.keyboard.press('Escape');
  await run.getByRole('button', { name: 'Réussi et suivant' }).click();
  await expect(titre).toHaveText('Tous les tests de la campagne sont passés');
  await expect(run).toContainText('3 tests passés sur 3 : 2 réussis, 1 en échec.');
  await shot(page, 'd950-4-bilan');
  await lisibleClairEtSombre(page, 'Bilan de la campagne');
  await run.locator('.modal-footer').getByRole('button', { name: 'Fermer' }).click();
  await expect(run).toBeHidden();

  // Depuis la page : l'échec resté sans anomalie, avec le même formulaire.
  await expect(tab.getByRole('button', { name: `Revoir les tests de la campagne ${c.ref} — Version 2` })).toBeVisible();
  await shot(page, 'd950-5-recette');
  await tab.getByRole('button', { name: `Créer une anomalie pour ${e2.ref}` }).click();
  await run.getByRole('button', { name: 'Créer l’anomalie' }).click();
  await expect(run).toContainText('créée.');
  const [b] = await list('anomalie');
  expect(b!.fields).toMatchObject({ execution: e2.id });
  await run.locator('.modal-footer').getByRole('button', { name: 'Fermer' }).click();
  await expect(tab.locator('[data-quality="anomalies-echec"]')).toContainText(b!.ref);
  expect(erreurs).toEqual([]);
  await app.close();
});
