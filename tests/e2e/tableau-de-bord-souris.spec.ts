/**
 * D-698 et D-699, dans l'application construite : dans un projet, un encart glissé à la souris, un autre étiré, un graphique ajouté puis réglé,
 * le tout gardé après la relance et pour ce projet seulement ; les mêmes gestes au clavier, Échap pendant un geste, la saisie non enregistrée ;
 * une barre montre ses lignes ; aucune faute d'accessibilité, en lecture comme pendant la composition.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { launch, sandbox, shot } from './app';
import { lisibleClairEtSombre } from './helpers/accessibilite';
import { ajouterEncart, encart, etirerEncart, gesteEncart, glisserEncart } from './helpers/encarts';
import { ouvrirProjet } from './helpers/espaces';

async function invoke<T>(page: Page, method: string, params: unknown): Promise<T> {
  return page.evaluate(
    async ([m, p]) => {
      const b = (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs;
      const r = await b.invoke(m as never, p as never);
      if (!r.ok) throw new Error(r.error.message);
      return r.data as unknown;
    },
    [method, params] as const,
  ) as Promise<T>;
}

const ordre = (page: Page) => page.locator('.blocks > .block').evaluateAll((els) => els.map((e) => e.getAttribute('data-block')));

test('un projet composé à la souris, son graphique, et le projet voisin inchangé', async () => {
  test.setTimeout(240_000);
  const s = sandbox();
  let { app, page } = await launch(s);
  await page.getByLabel('Nom de l’Espace de travail').fill('Essais');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Essais'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Essais');
  for (const name of ['Portail', 'Voisin']) {
    const p = await invoke<{ id: string }>(page, 'projects.create', { name, methodKey: 'builtin.simple' });
    for (let i = 1; i <= 6; i += 1) {
      const it = await invoke<{ id: string; rev: number }>(page, 'items.create', { projectId: p.id, typeKey: 'action', title: `Action ${i}`, fields: { echeance: i <= 2 ? '2020-01-06' : `2999-0${i}-06` } });
      if (i > 3) await invoke(page, 'items.transition', { id: it.id, rev: it.rev, to: 'en_cours' });
    }
  }
  await page.reload();
  await ouvrirProjet(page, 'Portail');
  await page.getByRole('button', { name: 'Personnaliser le tableau de bord' }).click();

  // Le curseur suit : la barre est lue, et le fichier exporté ne peut pas différer de l'écran.
  await expect(page.getByRole('heading', { name: 'Personnaliser le tableau de bord' })).toBeFocused();
  await expect(page.getByRole('button', { name: /^Exporter/ })).toHaveCount(0);

  // Glisser : « Avancement » passe devant tout ; Échap pendant un geste ne change rien.
  await glisserEncart(page, 'Avancement', 'Blocages', 'avant');
  await expect.poll(async () => (await ordre(page))[0]).toBe('builtin:avancement');
  const poignee = page.getByRole('button', { name: 'Déplacer « Avancement »' });
  await poignee.hover();
  const b = (await poignee.boundingBox())!;
  await page.mouse.down();
  await page.mouse.move(b.x + 200, b.y + 300, { steps: 4 });
  await expect(page.locator('.block[data-drop]')).toHaveCount(1);
  await page.keyboard.press('Escape');
  await expect(page.locator('.block[data-drop]')).toHaveCount(0);
  await page.mouse.up();
  expect((await ordre(page))[0]).toBe('builtin:avancement');

  // Étirer : en largeur seule, la hauteur suit toujours le contenu ; vers le bas, elle se fixe.
  await etirerEncart(page, 'Avancement', 170, 0);
  await expect(encart(page, 'Avancement')).toHaveAttribute('data-size', /^[78]$/);
  await etirerEncart(page, 'Avancement', 0, 120);
  await expect(encart(page, 'Avancement')).toHaveAttribute('data-size', /^[78]x\d+$/);
  await gesteEncart(page, 'Avancement', 'Hauteur selon le contenu');
  await expect(encart(page, 'Avancement')).toHaveAttribute('data-size', /^[78]$/);

  // Clavier : reculer puis avancer, le curseur reste sur la poignée.
  await poignee.focus();
  await page.keyboard.press('ArrowRight');
  await expect.poll(async () => (await ordre(page))[1]).toBe('builtin:avancement');
  await page.keyboard.press('ArrowLeft');
  await expect.poll(async () => (await ordre(page))[0]).toBe('builtin:avancement');
  await expect(poignee).toBeFocused();
  // Trois appuis sur le coin font une seule taille ; « Hauteur selon le contenu » revient par la touche Début.
  const large = Number(await encart(page, 'Avancement').getAttribute('data-size'));
  await page.getByRole('button', { name: 'Étirer « Avancement »' }).focus();
  for (const touche of ['ArrowRight', 'ArrowRight', 'ArrowDown']) await page.keyboard.press(touche);
  await expect(encart(page, 'Avancement')).toHaveAttribute('data-size', new RegExp(`^${large + 2}x\\d+$`));
  for (const touche of ['Home', 'ArrowLeft', 'ArrowLeft', 'Tab']) await page.keyboard.press(touche);
  await expect(encart(page, 'Avancement')).toHaveAttribute('data-size', String(large));

  // Un graphique tout prêt, réglé ensuite ; un encart de la méthode retiré puis repris.
  await ajouterEncart(page, 'Graphique : Éléments par statut');
  await expect(page.getByRole('button', { name: 'Déplacer « Éléments par statut »' })).toBeFocused();
  await gesteEncart(page, 'Éléments par statut', 'Régler…');
  const reglage = page.getByRole('dialog', { name: 'Régler l’encart' });
  await reglage.getByLabel('Titre').fill('Où en sont les actions');
  await reglage.getByRole('button', { name: 'Enregistrer', exact: true }).click();
  await glisserEncart(page, 'Où en sont les actions', 'Avancement', 'apres');
  await expect.poll(async () => (await ordre(page))[1]).toBe('mine:g1');
  await etirerEncart(page, 'Où en sont les actions', 0, 160);
  await gesteEncart(page, 'Prochaine action', 'Retirer');
  await expect(encart(page, 'Prochaine action')).toHaveCount(0);
  await ajouterEncart(page, 'Prochaine action');
  await expect(encart(page, 'Prochaine action')).toHaveCount(1);
  await gesteEncart(page, 'Dernières modifications', 'Retirer');
  await page.mouse.move(5, 5);
  await page.evaluate(`document.querySelector('.blocks').scrollIntoView()`);
  await shot(page, 'd698-01-composition');
  await lisibleClairEtSombre(page, 'tableau de bord en composition');

  // Partir sans enregistrer pose la question.
  await page.getByTestId('dashboard-customize').getByRole('button', { name: 'Annuler', exact: true }).click();
  await page.getByRole('dialog', { name: 'Quitter sans enregistrer ?' }).getByRole('button', { name: 'Continuer la saisie' }).click();
  await page.getByRole('button', { name: 'Enregistrer le tableau de bord' }).click();
  await expect(page.getByTestId('dashboard-customize')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Personnaliser le tableau de bord' })).toBeFocused();

  // Sur le papier, un encart sans contenu ne laisse pas de cadre vide.
  expect(await page.locator('.block.is-empty').count()).toBeGreaterThan(0);
  await page.emulateMedia({ media: 'print' });
  await expect(page.locator('.block.is-empty').first()).toHaveCSS('display', 'none');
  await page.emulateMedia({ media: null });

  // Une barre montre ses lignes.
  await page.locator('[data-block="mine:g1"]').getByRole('button', { name: 'Voir les lignes : Où en sont les actions' }).click();
  const lignes = page.getByRole('dialog', { name: 'Où en sont les actions' });
  await expect(lignes.getByRole('row')).toHaveCount(7);
  await page.keyboard.press('Escape');
  await expect(lignes).toBeHidden();
  await shot(page, 'd698-02-lecture');
  await lisibleClairEtSombre(page, 'tableau de bord composé');

  await app.close();
  ({ app, page } = await launch(s));
  await ouvrirProjet(page, 'Portail');
  await expect(page.locator('[data-block="mine:g1"]')).toHaveAttribute('data-size', /^6x\d+$/);
  expect((await ordre(page)).slice(0, 2)).toEqual(['builtin:avancement', 'mine:g1']);
  await expect(page.locator('[data-cockpit="activite"]')).toHaveCount(0);
  // Le voisin suit la même méthode et garde son tableau de bord.
  await ouvrirProjet(page, 'Voisin');
  await expect(page.getByTestId('cockpit-synthese')).toBeVisible();
  await expect(page.locator('.blocks')).toHaveCount(0);

  // « Pour tous mes projets » : le voisin suit, puis tout revient à la méthode.
  await ouvrirProjet(page, 'Portail');
  await page.getByRole('button', { name: 'Personnaliser le tableau de bord' }).click();
  await page.getByRole('button', { name: 'Autres gestes sur le tableau de bord' }).click();
  await page.getByRole('menuitem', { name: 'Enregistrer pour tous mes projets de cette méthode' }).click();
  await ouvrirProjet(page, 'Voisin');
  await expect(page.locator('[data-block="mine:g1"]')).toBeVisible();
  await page.getByRole('button', { name: 'Personnaliser le tableau de bord' }).click();
  await page.getByRole('button', { name: 'Autres gestes sur le tableau de bord' }).click();
  await page.getByRole('menuitem', { name: 'Revenir à la méthode, pour tous mes projets' }).click();
  await expect(page.getByTestId('cockpit-synthese')).toBeVisible();
  await app.close();
});
