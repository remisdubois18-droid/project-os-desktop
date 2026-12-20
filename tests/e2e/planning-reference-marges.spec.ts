/**
 * Planning (D-329 ; UC-16, UC-19, UC-21) sur le produit construit : marge dessinée après une barre, « Chemin critique seulement », référence enregistrée
 * depuis le Gantt puis comparée (barre grise, colonnes « Début réf. », « Fin réf. », « Écart de fin », phrase de fin), et lien posé sur une tâche
 * parente qui repousse sa sous-tâche au recalcul. Dates fixes (octobre 2031, lundi à vendredi) ; valeurs comptées à la main.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { launch, sandbox, shot } from './app';
import { ongletProjet } from './helpers/onglets-projet';
import { nouveauProjet } from './helpers/espaces';

async function api<T>(page: Page, method: string, params: unknown): Promise<T> {
  return page.evaluate(
    async ({ method, params }) => {
      const b = (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs;
      const r = await b.invoke(method as never, params as never);
      if (!r.ok) throw new Error(r.error.message);
      return r.data as never;
    },
    { method, params },
  ) as Promise<T>;
}
type ItemLite = { id: string; ref: string; title: string; fields: Record<string, unknown> };

test('Planning : marges dessinées, chemin critique seul, référence comparée, lien sur une tâche parente', async () => {
  test.setTimeout(300_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’espace').fill('Référence');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Référence'));
  await page.getByLabel('Votre nom').fill('Camille');
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
  await nouveauProjet(page);
  await page.getByRole('radio', { name: /Tableau libre/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill('Déménagement');
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  const projectId = (await api<{ id: string; name: string }[]>(page, 'projects.list', {})).find((p) => p.name === 'Déménagement')!.id;
  const mk = (title: string, fields: Record<string, string>, parentId?: string) =>
    api<ItemLite>(page, 'items.create', { projectId, typeKey: 'carte', title, fields, ...(parentId ? { parentId } : {}) });
  // A 13-17 ; B 20-21 après A ; C 20-20, sans lien, avant D ; D 22-23 après B et C : chemin critique A, B, D ; C a 1 jour de marge.
  const A = await mk('Trier', { debut: '2031-10-13', echeance: '2031-10-17' });
  const B = await mk('Emballer', { debut: '2031-10-20', echeance: '2031-10-21' });
  const C = await mk('Réserver le camion', { debut: '2031-10-20', echeance: '2031-10-20' });
  const D = await mk('Charger', { debut: '2031-10-22', echeance: '2031-10-23' });
  await api(page, 'links.create', { projectId, fromId: B.id, toId: A.id, kind: 'depends_on' });
  await api(page, 'links.create', { projectId, fromId: D.id, toId: B.id, kind: 'depends_on' });
  await api(page, 'links.create', { projectId, fromId: D.id, toId: C.id, kind: 'depends_on' });

  await ongletProjet(page, 'Planning', { exact: true });
  await page.getByRole('radiogroup', { name: 'Affichage du planning' }).getByRole('radio', { name: 'Gantt' }).check();
  const view = page.getByTestId('gantt-view');
  const row = (it: ItemLite) => view.locator(`tr[data-row-id="${it.id}"]`);
  const bar = (it: ItemLite) => view.locator(`.wx-bar[data-id=":${it.id}"]`);
  await expect(view.getByTestId('gantt-plan-finish')).toHaveText('Fin du planning : 23/10/2031 ; 3 éléments critiques.');
  // Marge de C : 1 jour de travail (mardi 21), soit 1 jour civil après sa barre (32 px) ; aucune pour un élément critique.
  await expect(bar(C).getByTestId('gantt-float')).toHaveAttribute('style', /width: 32px/);
  await expect(bar(C).getByTestId('gantt-float')).toHaveAttribute('title', 'Marge totale : 1 jour');
  await expect(bar(B).getByTestId('gantt-float')).toHaveCount(0);
  // Aucune référence encore : ni liste, ni colonnes.
  await expect(view.getByTestId('gantt-ref-select')).toHaveCount(0);
  await expect(view.getByTestId('gantt-ref-end')).toHaveCount(0);

  // Chemin critique seulement : C disparaît du diagramme et de la liste.
  await view.getByTestId('gantt-critical-only').check();
  await expect(view.locator('tbody tr[data-row-id]')).toHaveCount(3);
  await expect(row(C)).toHaveCount(0);
  await expect(bar(C)).toHaveCount(0);
  await view.getByTestId('gantt-critical-only').uncheck();
  await expect(row(C)).toHaveCount(1);

  // Enregistrer une référence depuis le Gantt : elle est aussitôt montrée.
  await view.getByTestId('gantt-more').click(); // D1 : rangé dans « Autres commandes »
  await view.getByRole('menuitem', { name: 'Enregistrer une référence…' }).click();
  await view.getByTestId('gantt-ref-name').fill('Planning validé');
  await view.getByTestId('gantt-ref-save').click();
  await expect(view.getByTestId('gantt-announce')).toHaveText('Référence n° 1 « Planning validé » enregistrée ; le Gantt la montre sous les barres.');
  await expect(view.getByTestId('gantt-ref-select')).toHaveValue(/.+/);
  await expect(row(B).getByTestId('gantt-ref-gap')).toBeVisible(); // C1 (PIL-08) : l'écart reste en colonne de base
  await view.getByTestId('gantt-all-columns').check();
  await expect(row(B).getByTestId('gantt-ref-end')).toHaveText('21/10/2031');
  await expect(row(B).getByTestId('gantt-ref-gap')).toHaveText('à l’heure');
  await expect(bar(B).getByTestId('gantt-ref-bar')).toHaveAttribute('style', /left: 0px; width: 64px/);

  // B glisse d'un jour de travail (Alt + flèche droite) : D est repoussée ; écarts sur la référence : 1 jour de retard, fin du planning le 24.
  await row(B).getByTestId('gantt-row').focus();
  await page.keyboard.press('Alt+ArrowRight');
  await expect(row(B).getByTestId('gantt-ref-gap')).toHaveText('1 jour de retard');
  await expect(row(D).getByTestId('gantt-ref-gap')).toHaveText('1 jour de retard');
  await expect(row(A).getByTestId('gantt-ref-gap')).toHaveText('à l’heure');
  await expect(bar(B).getByTestId('gantt-ref-bar')).toHaveAttribute('style', /left: -32px; width: 64px/);
  await expect(view.getByTestId('gantt-ref-finish')).toHaveText('Référence n° 1 : fin le 23/10/2031 (1 jour de retard).');
  await view.getByTestId('gantt-plan-bar').scrollIntoViewIfNeeded();
  await shot(page, 'planning-reference-marges');

  // « aucune » : plus de barre ni de colonne de référence.
  await view.getByTestId('gantt-ref-select').selectOption('');
  await expect(view.getByTestId('gantt-ref-end')).toHaveCount(0);
  await expect(view.getByTestId('gantt-ref-bar')).toHaveCount(0);

  // Lien sur une tâche parente (D-329 (2)) : P dépend de D ; sa sous-tâche E, écrite le 22, passe au lundi 27 au recalcul ; P n'est pas écrite.
  const P = await mk('Installer', { debut: '2031-10-22', echeance: '2031-10-22' });
  const E = await mk('Monter les meubles', { debut: '2031-10-22', echeance: '2031-10-22' }, P.id);
  await api(page, 'links.create', { projectId, fromId: P.id, toId: D.id, kind: 'depends_on' });
  await expect(row(E)).toHaveCount(1);
  await view.getByTestId('gantt-more').click(); // D1 : rangé dans « Autres commandes »
  await view.getByRole('menuitem', { name: 'Recalculer le planning…' }).click();
  const panel = view.getByTestId('gantt-recalc-panel');
  await expect(panel.getByTestId('gantt-recalc-table').locator('tbody tr')).toHaveText([`${E.ref}22/10/2031${'27/10/2031'}+ 3 jours de travail`]);
  await panel.getByRole('button', { name: 'Appliquer' }).click();
  await expect.poll(async () => (await api<ItemLite>(page, 'items.get', { id: E.id })).fields).toMatchObject({ debut: '2031-10-27', echeance: '2031-10-27' });
  expect((await api<ItemLite>(page, 'items.get', { id: P.id })).fields).toMatchObject({ debut: '2031-10-22', echeance: '2031-10-22' });
  await expect(view.getByTestId('gantt-late')).toHaveCount(0);
  await app.close();
});
