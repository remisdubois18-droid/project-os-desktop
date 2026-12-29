/**
 * GANTT-LIENS (D-258 ; UC-16, UC-21) — liens typés avec décalage sur le produit construit : un lien « début → début, + 2 » ajouté au clavier
 * (formulaire Type et Décalage) et écrit en toutes lettres dans la liste ; « Changer… » le passe à « fin → début, + 3 » et repousse les successeurs ;
 * un geste (Alt + →) repousse la chaîne ; l'annonce de la zone `aria-live` dit combien d'éléments ont bougé ; un seul « Annuler » remet toutes les dates
 * (et le lien) ; une flèche de SVAR prend son type ; un successeur n'est jamais avancé. Dates fixes (octobre 2031, lundi à vendredi) ; valeurs
 * comptées à la main.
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
type LinkLite = { id: string; fromId: string; toId: string; dependencyType?: string; lagDays?: number };

test('Gantt : lien typé au clavier, « Changer… », successeurs repoussés, un seul « Annuler », jamais avancés', async () => {
  test.setTimeout(300_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’Espace de travail').fill('Liens');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Liens'));
  await page.getByLabel('Votre nom').fill('Camille');
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
  await nouveauProjet(page);
  await page.getByRole('radio', { name: /Tableau libre/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill('Déménagement');
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  const projectId = (await api<{ id: string; name: string }[]>(page, 'projects.list', {})).find((p) => p.name === 'Déménagement')!.id;
  const mk = (title: string, fields: Record<string, string>) => api<ItemLite>(page, 'items.create', { projectId, typeKey: 'carte', title, fields });
  // A 13-17 ; B 20-22 ; C 23-24 après B (fin → début, posé par la méthode).
  const A = await mk('Trier', { debut: '2031-10-13', echeance: '2031-10-17' });
  const B = await mk('Emballer', { debut: '2031-10-20', echeance: '2031-10-22' });
  const C = await mk('Charger', { debut: '2031-10-23', echeance: '2031-10-24' });
  await api(page, 'links.create', { projectId, fromId: C.id, toId: B.id, kind: 'depends_on' });

  await ongletProjet(page, 'Planning', { exact: true });
  await page.getByRole('radiogroup', { name: 'Affichage du planning' }).getByRole('radio', { name: 'Gantt' }).check();
  const view = page.getByTestId('gantt-view');
  const row = (it: ItemLite) => view.locator(`tr[data-row-id="${it.id}"]`);
  const announce = view.getByTestId('gantt-announce');
  const fields = async (it: ItemLite) => (await api<ItemLite>(page, 'items.get', { id: it.id })).fields;
  const links = () => api<LinkLite[]>(page, 'links.list', { projectId, kind: 'depends_on' });
  await expect(row(C).getByTestId('gantt-pred-text')).toHaveText(B.ref);

  // Clavier : « B dépend de A », début → début, + 2 jours de travail. Pv = 13 + 2 = 15 ; B commence le 20 : rien à repousser.
  await view.getByTestId('gantt-link-succ').selectOption(B.id);
  await view.getByTestId('gantt-link-pred').selectOption(A.id);
  await view.getByTestId('gantt-link-type').selectOption('ss');
  await view.getByTestId('gantt-link-lag').fill('2');
  await view.getByRole('button', { name: 'Ajouter le lien' }).click();
  await expect(announce).toHaveText(`Lien ajouté : ${B.ref} dépend de ${A.ref} (début → début, + 2 jours).`);
  await expect.poll(async () => (await links()).find((l) => l.fromId === B.id && l.toId === A.id)).toMatchObject({ dependencyType: 'ss', lagDays: 2 });
  await expect(row(B).getByTestId('gantt-pred-text')).toHaveText(`${A.ref} (début → début, + 2 j)`);
  // La flèche de SVAR prend son type (début → début) : SVAR la dessine d'un début à l'autre.
  await expect(page.getByRole('region', { name: 'Diagramme de Gantt' }).locator('.wx-links polyline, .wx-links path, .wx-line')).not.toHaveCount(0);
  await expect(view.getByTestId('gantt-late')).toHaveCount(0);
  await shot(page, 'gantt-liens-type');

  // « Changer… » : fin → début, + 3. Pv = 17 + 3 = 22 ; B doit commencer le 23 : repoussé de 3 jours (20 → 23, 22 → 27) ;
  // C (après B, fin 27) commençait le 23 : écart ]27, 22] = −3 → repoussé de 3 jours (23 → 28, 24 → 29).
  await row(B).getByRole('button', { name: `Changer le type ou le décalage du lien vers ${A.ref}` }).click();
  await view.getByTestId('gantt-change-type').selectOption('fs');
  await view.getByTestId('gantt-change-lag').fill('3');
  await view.getByRole('button', { name: 'Enregistrer le lien' }).click();
  await expect(announce).toHaveText(`Lien changé : ${B.ref} dépend de ${A.ref} (fin → début, + 3 jours). 2 éléments repoussés : ${B.ref} (+ 3 j), ${C.ref} (+ 3 j).`);
  await expect.poll(() => fields(B)).toMatchObject({ debut: '2031-10-23', echeance: '2031-10-27' });
  await expect.poll(() => fields(C)).toMatchObject({ debut: '2031-10-28', echeance: '2031-10-29' });
  await expect(row(B).getByTestId('gantt-pred-text')).toHaveText(`${A.ref} (fin → début, + 3 j)`);
  await expect(view.getByTestId('gantt-late')).toHaveCount(0);
  await shot(page, 'gantt-liens-repousses');
  // Un seul « Annuler », au clavier : dates remises à rebours, puis le lien revient à « début → début, + 2 ».
  await view.getByTestId('gantt-undo').focus();
  await page.keyboard.press('Enter');
  await expect(announce).toHaveText('Changement annulé.');
  await expect.poll(() => fields(B)).toMatchObject({ debut: '2031-10-20', echeance: '2031-10-22' });
  await expect.poll(() => fields(C)).toMatchObject({ debut: '2031-10-23', echeance: '2031-10-24' });
  await expect.poll(async () => (await links()).find((l) => l.fromId === B.id && l.toId === A.id)).toMatchObject({ dependencyType: 'ss', lagDays: 2 });

  // Geste : Alt + → sur A (13-17 → 14-20). B (début → début + 2) : Pv = 14 + 2 = 16 ≤ 20, rien ; la chaîne ne bouge pas.
  await row(A).getByTestId('gantt-row').focus();
  await page.keyboard.press('Alt+ArrowRight');
  await expect(announce).toHaveText(`${A.ref} déplacé : du 14/10/2031 au 20/10/2031.`);
  await expect.poll(() => fields(B)).toMatchObject({ debut: '2031-10-20', echeance: '2031-10-22' });
  // Alt + → sur B (20-22 → 21-23) : C (fin → début) repoussé d'un jour (23 → 24, 24 → 27).
  await row(B).getByTestId('gantt-row').focus();
  await page.keyboard.press('Alt+ArrowRight');
  await expect(announce).toHaveText(`${B.ref} déplacé : du 21/10/2031 au 23/10/2031. 1 élément repoussé : ${C.ref} (+ 1 j).`);
  await expect.poll(() => fields(C)).toMatchObject({ debut: '2031-10-24', echeance: '2031-10-27' });
  // Alt + ← sur B (21-23 → 20-22) : C n'est jamais avancé (D-258 : seulement repousser).
  await row(B).getByTestId('gantt-row').focus();
  await page.keyboard.press('Alt+ArrowLeft');
  await expect(announce).toHaveText(`${B.ref} déplacé : du 20/10/2031 au 22/10/2031.`);
  await expect.poll(() => fields(B)).toMatchObject({ debut: '2031-10-20', echeance: '2031-10-22' });
  expect(await fields(C)).toMatchObject({ debut: '2031-10-24', echeance: '2031-10-27' });

  // L'historique du projet inscrit le changement de lien, avant et après.
  await ongletProjet(page, 'Historique', { exact: true });
  await expect(page.getByText(/début → début, \+ 2 jours \(avant\s: fin → début, \+ 3 jours\)/).first()).toBeVisible();
  await app.close();
});
