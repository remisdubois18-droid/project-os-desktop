/**
 * BAO-12, étape 4 — « Reprendre d'un autre projet » dans l'application assemblée : par défaut le titre et la personne seulement,
 * les appréciations décochées et dites, ce qui n'est pas repris dit avant de valider ; les parties prenantes sont créées dans le
 * projet courant ; une seconde reprise signale celles déjà présentes.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { NOMS, methodeEssai } from '../fixtures/bao12/methode';
import { launch, sandbox, shot } from './app';
import { ongletProjet } from './helpers/onglets-projet';
import { ouvrirProjet, rubrique } from './helpers/espaces';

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

test('reprise de parties prenantes d’un autre projet : titre et personne par défaut, appréciations sur choix explicite', async () => {
  test.setTimeout(240_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’Espace de travail').fill('Reprise');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Reprise'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Reprise');
  const nav = page.getByRole('navigation', { name: 'Navigation de l’Espace de travail' });
  const dialog = page.getByRole('dialog');

  await api(page, 'methods.importDefinition', { definition: methodeEssai() });
  const origine = await api<{ id: string }>(page, 'projects.create', { name: 'Projet d’origine', methodKey: 'test.parties', fields: {} });
  const courant = await api<{ id: string }>(page, 'projects.create', { name: 'Projet courant', methodKey: 'test.parties', fields: {} });
  await api(page, 'projects.create', { name: 'Sans parties prenantes', methodKey: 'builtin.simple', methodVersion: '1.3.0', fields: {} });
  const pp = (title: string, fields: Record<string, string>) => api(page, 'items.create', { projectId: origine.id, typeKey: 'partie_prenante', title, fields });
  await pp(NOMS.claire, { personne: NOMS.claire, influence: 'forte', interet: 'fort', attentes: 'Valider chaque jalon' });
  await pp('Riverains du chantier', { influence: 'faible', interet: 'fort' });
  const parties = async () => (await api<{ title: string; fields: Record<string, unknown> }[]>(page, 'items.list', { projectId: courant.id, typeKeys: ['partie_prenante'] })).map((i) => [i.title, i.fields]);

  await rubrique(nav, 'Projets');
  await ouvrirProjet(page, 'Projet courant');
  await ongletProjet(page, 'Parties prenantes', { exact: true });

  // 1. Choix du projet : le projet courant n'est pas proposé ; un projet sans configuration le dit.
  await page.getByRole('button', { name: 'Reprendre d’un autre projet…' }).click();
  const projets = dialog.getByLabel('Projet d’origine', { exact: true });
  await expect(projets.locator('option')).toHaveText(['— choisir —', 'Projet d’origine', 'Sans parties prenantes']);
  await projets.selectOption({ label: 'Sans parties prenantes' });
  await expect(dialog.locator('[data-stk="reprise-non-configure"]')).toBeVisible();
  await projets.selectOption({ label: 'Projet d’origine' });

  // Changer de projet d'origine ne garde jamais la liste du projet précédent (ni son bouton).
  await expect(dialog.getByRole('checkbox', { name: new RegExp(NOMS.claire) })).toBeVisible();
  await projets.selectOption({ label: 'Sans parties prenantes' });
  await expect(dialog.locator('[data-stk="reprise-non-configure"]')).toBeVisible();
  await expect(dialog.getByRole('checkbox', { name: new RegExp(NOMS.claire) })).toHaveCount(0);
  await expect(dialog.getByRole('button', { name: 'Reprendre', exact: true })).toBeDisabled();
  await projets.selectOption({ label: 'Projet d’origine' });

  // 2. Par défaut : tout candidat coché, la personne cochée, les appréciations décochées ; le résumé dit ce qui n'est pas repris.
  await expect(dialog.getByRole('checkbox', { name: new RegExp(NOMS.claire) })).toBeChecked();
  await expect(dialog.getByRole('checkbox', { name: /Riverains du chantier/ })).toBeChecked();
  await expect(dialog.getByRole('checkbox', { name: 'Personne', exact: true })).toBeChecked();
  for (const nom of ['Influence', 'Intérêt', 'Attentes']) await expect(dialog.getByRole('checkbox', { name: new RegExp(`^${nom}`) })).not.toBeChecked();
  const resume = dialog.locator('[data-stk="reprise-resume"]');
  await expect(resume).toContainText('Repris : le titre, personne.');
  await expect(resume).toContainText('Non repris : influence, intérêt, attentes, façon de l’associer, le statut, les lettres de la matrice RACI, les lignes du plan de communication.');
  // La fenêtre ne montre aucune appréciation du projet d'origine.
  await expect(dialog).not.toContainText('Valider chaque jalon');
  await expect(dialog.locator('[data-stk="reprise-appreciations"]')).toHaveCount(0);
  await shot(page, 'bao12-e4-reprise');

  // 3. Choix explicite d'une appréciation : l'écran prévient ; on la décoche et on valide avec le défaut.
  await dialog.getByRole('checkbox', { name: /^Influence/ }).check();
  await expect(dialog.locator('[data-stk="reprise-appreciations"]')).toContainText('Vous reprenez des appréciations sur des personnes (influence)');
  await dialog.getByRole('checkbox', { name: /^Influence/ }).uncheck();
  await dialog.getByRole('button', { name: 'Reprendre 2 parties prenantes' }).click();
  await expect(dialog.locator('[data-stk="reprise-resultat"]')).toContainText('2 parties prenantes créées sur 2.');
  await dialog.getByRole('button', { name: 'Fermer' }).first().click();
  await expect(dialog).toBeHidden();
  expect(await parties()).toEqual([
    [NOMS.claire, { personne: NOMS.claire }],
    ['Riverains du chantier', {}],
  ]);
  const registre = page.locator('[data-stk="registre"]');
  await expect(registre.locator('tbody tr')).toHaveCount(2);
  await expect(page.locator('[data-stk="non-placees"]')).toContainText('Non placées sur la carte : 2');

  // 4. Seconde reprise : déjà présentes, donc décochées ; rien à reprendre par défaut.
  await page.getByRole('button', { name: 'Reprendre d’un autre projet…' }).click();
  await dialog.getByLabel('Projet d’origine', { exact: true }).selectOption({ label: 'Projet d’origine' });
  await expect(dialog.getByRole('checkbox', { name: new RegExp(NOMS.claire) })).not.toBeChecked();
  await expect(dialog).toContainText('déjà présente dans ce projet');
  await expect(dialog.getByRole('button', { name: 'Reprendre', exact: true })).toBeDisabled();
  await dialog.getByRole('button', { name: 'Annuler' }).click();
  expect(await parties()).toHaveLength(2);
  await app.close();
});
