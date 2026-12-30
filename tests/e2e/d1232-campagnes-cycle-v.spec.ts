/**
 * D-1232, sur le produit construit : un projet en Cycle en V 2.6.0 reçoit « Recette : campagnes et résultats », prépare une campagne et déroule ses
 * tests ; chaque cas de test prend le résultat noté, et « Annuler » lui rend celui d'avant. Aucune date.
 */
import { expect, test } from '@playwright/test';
import { METHOD_LIBRARY } from '../../src/core/methods/library';
import { sandbox, shot } from './app';
import { lisibleClairEtSombre } from './helpers/accessibilite';
import { ouvrirProjet } from './helpers/espaces';
import { ongletProjet } from './helpers/onglets-projet';
import { api, setupFree } from './helpers/t6-colonnes';

type ItemLite = { id: string; ref: string; state: string; fields: Record<string, unknown> };

test('Cycle en V : ajouter les campagnes, dérouler les tests, le cas de test suit', async () => {
  test.setTimeout(240_000);
  const { app, page } = await setupFree(sandbox(), 'Premier', 0, false, /Méthode simple/, 'action');
  const erreurs: string[] = [];
  page.on('pageerror', (e) => erreurs.push(e.message));
  await api(page, 'methods.importDefinition', { definition: METHOD_LIBRARY.find((e) => e.definition.key === 'pret.cycle_v' && e.definition.version === '2.6.0')!.definition });
  const { id: projectId } = await api<{ id: string }>(page, 'projects.create', { name: 'Calculateur', methodKey: 'pret.cycle_v' });
  const mk = (typeKey: string, title: string, fields: Record<string, unknown> = {}) => api<ItemLite>(page, 'items.create', { projectId, typeKey, title, fields });
  const lu = async (i: ItemLite) => {
    const x = await api<ItemLite>(page, 'items.get', { id: i.id });
    return [x.state, x.fields.resultat_obtenu ?? null];
  };
  const exigence = await mk('exigence', 'Le total est juste');
  const [t1, t2] = [await mk('cas_test', 'Panier vide', { niveau: 'unitaire', exigence: exigence.id }), await mk('cas_test', 'Panier de trois articles', { niveau: 'unitaire', exigence: exigence.id })];

  await ouvrirProjet(page, 'Calculateur');
  await page.getByRole('button', { name: 'Ajouter une rubrique…' }).click();
  const ajout = page.getByRole('dialog', { name: 'Ajouter une rubrique' });
  await ajout.getByRole('checkbox', { name: /Recette : campagnes et résultats/ }).check();
  await expect(ajout.getByTestId('add-space-preview')).toContainText('campagnes de recette');
  await shot(page, 'd1232-1-ajouter');
  await ajout.getByRole('button', { name: 'Ajouter cette rubrique' }).click();
  await expect(ajout).toBeHidden();

  const c = await mk('campagne', 'Version 1');
  await ongletProjet(page, 'Recette', { exact: true });
  const prep = page.locator('[data-quality="onglet"] [data-quality="preparer"]');
  await prep.getByLabel('Campagne').selectOption({ label: `${c.ref} — Version 1` });
  for (const t of ['Panier vide', 'Panier de trois articles']) await prep.getByRole('checkbox', { name: new RegExp(t) }).check();
  await prep.getByRole('button', { name: 'Préparer 2 exécutions' }).click();
  await prep.getByRole('button', { name: 'Dérouler les tests' }).click();

  const run = page.getByRole('dialog', { name: `Dérouler ${c.ref} — Version 1` });
  await run.getByLabel('Résultat obtenu').fill('Zéro affiché.');
  await run.getByRole('button', { name: 'Réussi et suivant' }).click();
  await expect(run).toContainText(`Le cas de test ${t1.ref} passe à « Réussi ».`);
  await expect.poll(() => lu(t1)).toEqual(['reussi', 'Zéro affiché.']);

  await run.getByLabel('Résultat obtenu').fill('Un centime de trop.');
  await run.getByRole('button', { name: 'En échec…' }).click();
  await run.getByRole('button', { name: 'Noter l’échec et suivant' }).click();
  await expect(run).toContainText(`Le cas de test ${t2.ref} passe à « En échec ».`);
  await expect.poll(() => lu(t2)).toEqual(['en_echec', 'Un centime de trop.']);
  await lisibleClairEtSombre(page, 'Tests déroulés en Cycle en V');
  await shot(page, 'd1232-2-cas-de-test');

  await run.getByRole('button', { name: 'Annuler', exact: true }).click();
  await expect(run).toContainText(`Le cas de test ${t2.ref} revient à « À exécuter ».`);
  await expect.poll(() => lu(t2)).toEqual(['a_executer', null]);
  await run.getByRole('button', { name: 'Fermer', exact: true }).last().click();
  await expect(page.locator('[data-quality="onglet"]')).toContainText('Réussi (CA-1)');
  expect(erreurs).toEqual([]);
  await app.close();
});
