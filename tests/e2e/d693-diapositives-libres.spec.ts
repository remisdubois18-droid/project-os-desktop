/** D-693, D-694, dans l'application assemblée : une diapositive libre se compose à la souris et au clavier, puis se remplit dans un projet. */
import { expect, test, type Locator, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { emptyDiagram } from '../../src/core/diagrams';
import { launch, sandbox, shot } from './app';
import { rubrique } from './helpers/espaces';

const api = <T>(page: Page, method: string, params: unknown): Promise<T> =>
  page.evaluate(
    async ([m, p]) => {
      const r = await (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs.invoke(m as never, p as never);
      if (!r.ok) throw new Error(r.error.message);
      return r.data as T;
    },
    [method, params] as const,
  );
const milieu = async (l: Locator) => {
  const b = (await l.boundingBox())!;
  return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
};
async function glisser(page: Page, quoi: Locator, dx: number, dy: number) {
  const { x, y } = await milieu(quoi);
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + dx / 2, y + dy / 2, { steps: 4 });
  await page.mouse.move(x + dx, y + dy, { steps: 4 });
  await page.mouse.up();
}

test('D-693, D-694 : poser, déplacer, relier et produire une diapositive libre', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.setViewportSize({ width: 1500, height: 950 });
  await page.getByLabel('Nom de l’Espace de travail').fill('Diapositives');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Diapositives'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Diapositives');
  const [methode] = (await api<{ key: string; status: string }[]>(page, 'methods.list', {})).filter((m) => m.status === 'published');
  const projet = await api<{ id: string }>(page, 'projects.create', { name: 'Accueil des nouveaux', code: 'ACC', methodKey: methode!.key });
  await api(page, 'documents.createDiagramTemplate', { title: 'Parcours d’accueil', content: emptyDiagram('mindmap', 'Accueil') });

  await rubrique(page, 'Modèles');
  await page.locator('main [data-create="pptx"]').click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Nom du modèle').fill('Point libre');
  await shot(page, 'd693-00-creer');
  // La fenêtre choisit d'elle-même la méthode du projet, puis son premier type de document : rien à choisir à sa place, seulement à attendre.
  for (const nom of ['Méthode', 'Type de document']) await expect(dialog.getByLabel(nom)).not.toHaveValue('', { timeout: 30_000 });
  await dialog.getByRole('button', { name: 'Créer et écrire' }).click();
  await expect(page.getByTestId('template-deck')).toBeVisible();

  // Une disposition toute prête, déjà reliée au projet.
  await page.getByTestId('template-add-slide').click();
  await page.getByRole('menuitem', { name: 'Diapositive libre' }).click();
  await shot(page, 'd693-01-vide');
  await page.getByRole('button', { name: /^Messages et frise/ }).click();
  const blocs = page.locator('[data-free-block]');
  await expect(blocs).toHaveCount(4);
  await page.getByLabel('Titre de la diapositive').fill('Où en est le projet');

  // Un clic choisit, un second écrit ; Échap rend la main au bloc.
  await blocs.nth(0).click();
  await expect(blocs.nth(0)).toHaveAttribute('data-selected', 'true');
  await blocs.nth(0).click();
  await page.keyboard.type('Le calendrier tient');
  await page.keyboard.press('Escape');
  await expect(blocs.nth(0)).toBeFocused();
  await blocs.nth(1).click();
  await blocs.nth(1).click();
  await page.getByRole('button', { name: 'Placer : Projet — Nom' }).click();
  await expect(blocs.nth(1).locator('textarea')).toHaveValue('‹Projet — Nom›');
  await page.keyboard.press('Escape');

  // Glisser, agrandir, puis annuler.
  const style = (i: number) => blocs.nth(i).getAttribute('style');
  const avant = await style(2);
  await glisser(page, blocs.nth(2), 0, 60);
  const apres = await style(2);
  expect(apres).not.toBe(avant);
  await glisser(page, page.getByTestId('free-corner'), -80, -30);
  expect(await style(2)).not.toBe(apres);
  await page.getByRole('button', { name: 'Annuler la dernière modification' }).click();
  expect(await style(2)).toBe(apres);
  await page.getByRole('button', { name: 'Annuler la dernière modification' }).click();
  expect(await style(2)).toBe(avant);

  // Au clavier : déplacer, puis retirer.
  await blocs.nth(2).focus();
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  expect(await style(2)).not.toBe(avant);
  await page.keyboard.press('Delete');
  await expect(blocs).toHaveCount(3);

  // Un graphique, réglé par ses listes.
  await page.getByTestId('template-palette').getByRole('button', { name: 'Graphique' }).click();
  await expect(blocs).toHaveCount(4);
  await page.getByRole('combobox', { name: 'Forme' }).selectOption({ label: 'Barres' });
  await page.getByRole('combobox', { name: 'Liste', exact: true }).selectOption({ label: 'Risques' });
  await page.getByLabel('Titre du graphique').fill('Risques du projet');
  await expect(blocs.nth(3)).toContainText('Exemple. Risques : nombre par statut');
  await page.keyboard.press('Escape');
  await shot(page, 'd693-02-composee');

  // Un schéma du Studio, posé comme une image.
  await page.getByTestId('template-palette').getByRole('button', { name: 'Schéma' }).click();
  await shot(page, 'd693-03-schemas');
  await page.getByRole('dialog').getByRole('button', { name: /^Parcours d’accueil/ }).click();
  await expect(blocs).toHaveCount(5);
  await expect(blocs.nth(4).getByRole('img', { name: 'Parcours d’accueil', includeHidden: true })).toBeAttached();
  await shot(page, 'd693-04-schema');

  await page.keyboard.press('Control+s');
  await expect(page.locator('.template-editor-head')).toContainText('Tout est enregistré');
  await page.getByTestId('template-publish').click();
  await expect(page.locator('button[data-template="Point libre"]')).toContainText('Publiée v1');
  await api(page, 'items.create', { projectId: projet.id, typeKey: 'risque', title: 'Retard' });
  const [modele] = await api<{ id: string }[]>(page, 'documents.listTemplates', {});
  const fait = await api<{ document: { item: { id: string } } }>(page, 'documents.generate', { projectId: projet.id, templateId: modele!.id, title: 'Point du mois' });
  const texte = (await api<{ paragraphs: string[] }>(page, 'documents.previewFile', { documentId: fait.document.item.id })).paragraphs.join('\n');
  expect(texte).toContain('Le calendrier tient');
  expect(texte).toContain('Accueil des nouveaux');
  await app.close();
});
