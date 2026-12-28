/**
 * D-803 à D-805, sur le produit construit. (a) Scrum 2.6.0 : une anomalie se range dans un sprint avec le carnet, et « Versions » dit ce qu'il reste
 * à finir. (b) Méthode simple : un enseignement noté dans un projet clos se lit à la création du suivant, et s'ouvre. Dates fixes.
 */
import { expect, test } from '@playwright/test';
import { iterationsCourtes_2_6_0 } from '../../src/core/methods/library/iterations-courtes-2.6.0';
import { sandbox, shot } from './app';
import { lisibleClairEtSombre } from './helpers/accessibilite';
import { nouveauProjet, rubrique } from './helpers/espaces';
import { ongletProjet } from './helpers/onglets-projet';
import { tousLesProjets } from './helpers/projets-filtre';
import { api, setupFree } from './helpers/t6-colonnes';

type ItemLite = { id: string; ref: string; rev: number; fields: Record<string, unknown> };

test('anomalies et versions en agile ; enseignements d’un projet clos proposés au suivant', async () => {
  test.setTimeout(300_000);
  const { app, page, projectId: ancien } = await setupFree(sandbox(), 'Ancien site', 0, false, /Méthode simple/, 'action');
  const erreurs: string[] = [];
  page.on('pageerror', (e) => erreurs.push(e.message));
  const make = (projectId: string, typeKey: string, title: string, fields: Record<string, unknown> = {}) => api<ItemLite>(page, 'items.create', { projectId, typeKey, title, fields });
  const walk = async (i: ItemLite, ...states: string[]) => {
    for (const to of states) await api(page, 'items.transition', { id: i.id, rev: (await api<ItemLite>(page, 'items.get', { id: i.id })).rev, to });
  };
  const dark = (on: boolean) => page.evaluate(`document.documentElement.setAttribute('data-theme', '${on ? 'dark' : 'light'}')`);

  // (a)
  await api(page, 'methods.importDefinition', { definition: iterationsCourtes_2_6_0 });
  const { id: projectId } = await api<{ id: string }>(page, 'projects.create', { name: 'Nouveau site', methodKey: 'pret.iterations_courtes' });
  const v1 = await make(projectId, 'version_produit', 'Version 1', { date_livraison: '2031-02-03' });
  await make(projectId, 'version_produit', 'Version 2', { date_livraison: '2031-04-07' });
  const s1 = await make(projectId, 'sprint', 'Sprint 1', { debut: '2031-01-06', fin: '2031-01-17', objectif_sprint: 'Ouvrir un compte' });
  const fait = await make(projectId, 'histoire', 'Page d’accueil', { criteres_acceptation: 'Vérifiée', estimation: 8, sprint: s1.id, version: v1.id });
  await walk(fait, 'prete', 'en_cours', 'terminee');
  await make(projectId, 'histoire', 'Créer un compte', { criteres_acceptation: 'Vérifié', estimation: 5, version: v1.id });
  const bug = await make(projectId, 'anomalie', 'Le mot de passe est refusé', { gravite: 'bloquante', estimation: 2, version: v1.id });

  await rubrique(page, 'Projets');
  await tousLesProjets(page);
  await page.locator('.project-card', { hasText: 'Nouveau site' }).click();
  await expect(page.getByText('Anomalies ouvertes')).toBeVisible();
  await ongletProjet(page, 'Anomalies', { exact: true });
  const ligne = page.locator(`.view-list tr[data-item-ref="${bug.ref}"]`);
  await expect(ligne).toContainText('Bloquante');
  await expect(ligne).toContainText('Version 1');
  await shot(page, 'd803-anomalies');

  await ongletProjet(page, 'Suivi des sprints', { exact: true });
  const versions = page.locator('[data-agile="versions"]');
  const row = versions.locator(`tr[data-version="${v1.ref}"]`);
  await expect(row.locator('[data-total="prevu"]')).toHaveText('15 points');
  await expect(row.locator('[data-total="fait"]')).toHaveText('8 points');
  await expect(row.locator('[data-total="restant"]')).toHaveText('7 points');
  await expect(row.locator('[data-total="a-finir"]')).toHaveText('Élément du carnet : 1, Anomalie : 1');
  await versions.getByText(`Éléments de ${v1.ref} · Version 1`).click();
  await expect(versions.getByText('Anomalie · 2 points · Ouverte · Bloquante')).toBeVisible();
  await versions.scrollIntoViewIfNeeded();
  await shot(page, 'd803-versions-clair');
  await lisibleClairEtSombre(page, 'Suivi des versions');
  await dark(true);
  await shot(page, 'd803-versions-sombre');
  await dark(false);

  // L'anomalie se range avec le carnet, puis compte une fois vérifiée.
  await page.getByRole('button', { name: 'Préparer un sprint' }).click();
  await page.getByRole('button', { name: `Ajouter ${bug.ref} au sprint` }).click();
  await expect(page.locator('[data-agile="plan-charge"]')).toContainText('10 points');
  await shot(page, 'd803-preparer');
  await page.getByRole('button', { name: 'Revenir au suivi' }).click();
  await walk(bug, 'en_correction', 'corrigee', 'verifiee');
  await expect(row.locator('[data-total="a-finir"]')).toHaveText('Élément du carnet : 1');
  await row.getByRole('button', { name: /Version 1/ }).click();
  await expect(page.getByRole('dialog').getByLabel(/Contenu attendu/)).toBeVisible();
  await page.keyboard.press('Escape');

  // (b)
  await rubrique(page, 'Projets');
  await tousLesProjets(page);
  await page.locator('.project-card', { hasText: 'Ancien site' }).click();
  await ongletProjet(page, 'Enseignements', { exact: true });
  await expect(page.locator('.view-list')).toBeVisible();
  await walk(await make(ancien, 'enseignement', 'Prévenir le support plus tôt', { description: 'Le support a découvert le site le jour de son ouverture.', recommandation: 'L’inviter dès la recette.' }), 'partage');
  await walk(await make(ancien, 'enseignement', 'Idée écartée'), 'ecarte');
  for (const n of [1, 2, 3, 4]) await make(ancien, 'enseignement', `Autre point ${n}`);
  await api(page, 'projects.close', { id: ancien, rev: (await api<{ project: { rev: number } }>(page, 'projects.get', { id: ancien })).project.rev, kind: 'approved', comment: 'Fin' });
  await rubrique(page, 'Projets');
  await nouveauProjet(page);
  await page.getByRole('radio', { name: /Méthode simple/ }).check();
  const encart = page.getByTestId('closed-lessons');
  await expect(encart.locator('[data-lesson-item]')).toHaveCount(4);
  await expect(encart.locator('[data-lesson-item]').first()).toContainText('Prévenir le support plus tôt');
  await expect(encart).toContainText('Recommandation : L’inviter dès la recette.');
  await expect(encart).toContainText('1 autre enseignement dans « Ancien site ».');
  await expect(encart).not.toContainText('Idée écartée');
  await encart.scrollIntoViewIfNeeded();
  await shot(page, 'd805-encart-clair');
  await lisibleClairEtSombre(page, 'Enseignements des projets clos');
  await dark(true);
  await shot(page, 'd805-encart-sombre');
  await dark(false);
  await encart.getByRole('button', { name: 'Ouvrir son registre : Ancien site' }).click();
  await expect(page.locator('.view-list')).toContainText('Prévenir le support plus tôt');
  await rubrique(page, 'Projets');
  await nouveauProjet(page);
  await page.getByRole('radio', { name: /Méthode simple/ }).check();
  await encart.getByRole('button', { name: 'Ouvrir l’enseignement « Prévenir le support plus tôt » du projet Ancien site' }).click();
  await expect(page.getByRole('dialog', { name: /Prévenir le support plus tôt/ })).toBeVisible();

  expect(erreurs).toEqual([]);
  await app.close();
});
