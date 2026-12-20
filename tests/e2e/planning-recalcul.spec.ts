/**
 * Recalcul du planning (D-323 ; audit FUN-05 ; UC-16, UC-21) sur le produit construit : « Recalculer le planning… » dans le Gantt montre la
 * proposition sans rien écrire ; « Appliquer » écrit en un seul lot ; « dès que possible » avance aussi une tâche trop loin ; un seul « Annuler »
 * remet les dates ; le chemin critique suit les nouvelles dates. Dates fixes (octobre 2031, lundi à vendredi) ; valeurs comptées à la main.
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

test('Planning : recalcul proposé, appliqué en un lot, « dès que possible », un seul « Annuler »', async () => {
  test.setTimeout(300_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’espace').fill('Recalcul');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Recalcul'));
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
  const mk = (title: string, fields: Record<string, string>) => api<ItemLite>(page, 'items.create', { projectId, typeKey: 'carte', title, fields });
  // A 13-17 ; B 15-16 après A (en retard : elle chevauche A) ; C 27-28 après B (déjà loin).
  const A = await mk('Trier', { debut: '2031-10-13', echeance: '2031-10-17' });
  const B = await mk('Emballer', { debut: '2031-10-15', echeance: '2031-10-16' });
  const C = await mk('Charger', { debut: '2031-10-27', echeance: '2031-10-28' });
  await api(page, 'links.create', { projectId, fromId: B.id, toId: A.id, kind: 'depends_on' });
  await api(page, 'links.create', { projectId, fromId: C.id, toId: B.id, kind: 'depends_on' });

  await ongletProjet(page, 'Planning', { exact: true });
  await page.getByRole('radiogroup', { name: 'Affichage du planning' }).getByRole('radio', { name: 'Gantt' }).check();
  const view = page.getByTestId('gantt-view');
  const row = (it: ItemLite) => view.locator(`tr[data-row-id="${it.id}"]`);
  const announce = view.getByTestId('gantt-announce');
  const fields = async (it: ItemLite) => (await api<ItemLite>(page, 'items.get', { id: it.id })).fields;
  await expect(view.getByTestId('gantt-late')).toContainText(B.ref);

  // Proposition « seulement repousser » : B passe au 20-21 (3 jours) ; C reste ; rien n'est écrit avant « Appliquer ».
  await view.getByTestId('gantt-more').click(); // D1 : rangé dans « Autres commandes »
  await view.getByRole('menuitem', { name: 'Recalculer le planning…' }).click();
  const panel = view.getByTestId('gantt-recalc-panel');
  await expect(panel.getByTestId('gantt-recalc-push')).toBeChecked();
  await expect(panel.getByTestId('gantt-recalc-sentence')).toHaveText('1 tâche à déplacer. Fin du planning inchangée : 28/10/2031.');
  await expect(panel.getByTestId('gantt-recalc-table').locator('tbody tr')).toHaveText([`${B.ref}15/10/2031 → 16/10/2031${'20/10/2031 → 21/10/2031'}+ 3 jours de travail`]);
  expect(await fields(B)).toMatchObject({ debut: '2031-10-15', echeance: '2031-10-16' });
  await shot(page, 'planning-recalcul-proposition');
  await panel.getByRole('button', { name: 'Appliquer' }).click();
  await expect(announce).toHaveText('Planning recalculé : 1 tâche déplacée. Fin du planning inchangée : 28/10/2031.');
  await expect.poll(() => fields(B)).toMatchObject({ debut: '2031-10-20', echeance: '2031-10-21' });
  expect(await fields(C)).toMatchObject({ debut: '2031-10-27', echeance: '2031-10-28' });
  await expect(view.getByTestId('gantt-late')).toHaveCount(0);

  // « Dès que possible » : C est avancée juste après B (22-23) ; la fin du planning passe du 28 au 23.
  await view.getByTestId('gantt-more').click(); // D1 : rangé dans « Autres commandes »
  await view.getByRole('menuitem', { name: 'Recalculer le planning…' }).click();
  await panel.getByTestId('gantt-recalc-asap').check();
  await expect(panel.getByTestId('gantt-recalc-sentence')).toHaveText('1 tâche à déplacer. Fin du planning : 28/10/2031 → 23/10/2031.');
  await expect(panel.getByTestId('gantt-recalc-table').locator('tbody tr')).toHaveText([`${C.ref}27/10/2031 → 28/10/2031${'22/10/2031 → 23/10/2031'}− 3 jours de travail`]);
  await panel.getByRole('button', { name: 'Appliquer' }).click();
  await expect(announce).toHaveText('Planning recalculé : 1 tâche déplacée. Fin du planning : 28/10/2031 → 23/10/2031.');
  await expect.poll(() => fields(C)).toMatchObject({ debut: '2031-10-22', echeance: '2031-10-23' });
  // Chaîne sans marge : les trois tâches sont critiques.
  for (const it of [A, B, C]) await expect(row(it)).toHaveAttribute('data-critical', 'true');
  await shot(page, 'planning-recalcul-applique');

  // Un seul « Annuler » remet C ; un nouveau recalcul ne trouve plus rien à faire en « seulement repousser ».
  await view.getByTestId('gantt-undo').click();
  await expect(announce).toHaveText('Changement annulé.');
  await expect.poll(() => fields(C)).toMatchObject({ debut: '2031-10-27', echeance: '2031-10-28' });
  await view.getByTestId('gantt-more').click(); // D1 : rangé dans « Autres commandes »
  await view.getByRole('menuitem', { name: 'Recalculer le planning…' }).click();
  await expect(panel.getByTestId('gantt-recalc-sentence')).toHaveText('Le planning est déjà à jour : aucun élément à déplacer. Fin du planning inchangée : 28/10/2031.');
  await expect(panel.getByRole('button', { name: 'Appliquer' })).toHaveCount(0);
  await panel.getByRole('button', { name: 'Fermer' }).click();
  await expect(panel).toHaveCount(0);
  await app.close();
});
