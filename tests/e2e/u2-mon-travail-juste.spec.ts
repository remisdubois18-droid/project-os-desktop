/**
 * Chantier U2 de l'audit du 18/12/2026 (« Mon travail » juste), sur l'application assemblée :
 * - PAR-03 : le nom est demandé hors du repli à la création ; « Modifier mon nom » dit qu'il sert à « Ce qui me concerne » ;
 * - TRV-08 : la liste de tête s'appelle « À faire cette semaine », avec « En retard ou pour aujourd’hui » puis « Plus tard dans la
 *   semaine » ; PAR-T19 : avec plusieurs projets, la référence porte le code du projet (« MSG A-1 ») ;
 * - TRV-07 : un livrable dont la personne est responsable et une réunion sans participant paraissent dans « Ce qui me concerne » ;
 * - PAR-04 : avant le changement de nom, l'écran dit « Aucun retard à votre nom ; 1 retard dans vos projets » (jamais « aucun
 *   retard ») ; après « Modifier mon nom », sans quitter la page, la tâche en retard de la personne paraît aussitôt.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { addDays } from '../../src/core/domain/dates';
import { isoToday, launch, sandbox } from './app';
import { rubrique } from './helpers/espaces';

async function api<T>(page: Page, method: string, params: unknown): Promise<T> {
  return page.evaluate(
    async ([m, p]) => {
      const r = await (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs.invoke(m as never, p as never);
      if (!r.ok) throw new Error(`${m as string} : ${r.error.message}`);
      return r.data as T;
    },
    [method, params] as const,
  );
}

test('« Mon travail » juste : livrable et réunion comptés, retards dits, nom pris en compte aussitôt', async () => {
  const s = sandbox();
  const today = isoToday();
  const { app, page } = await launch(s, { depliages: false });
  try {
    // PAR-03 : le nom est demandé directement, prérempli du compte du poste, avec à quoi il sert.
    const creer = page.locator('[data-create-card]');
    await expect(page.getByLabel('Votre nom')).toBeVisible();
    await expect(page.getByLabel('Votre nom')).not.toHaveValue('');
    await expect(creer).toContainText('il sert à trouver ce qui vous concerne dans Mon travail');
    await page.getByLabel('Nom de l’espace').fill('Journée');
    await page.getByLabel('Votre nom').fill('Compte du poste');
    await page.getByText('Changer l’emplacement', { exact: true }).click();
    await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Journée'));
    await page.locator('#ws-password').fill('essai-chiffrement');
    await page.locator('#ws-password2').fill('essai-chiffrement');
    await page.getByRole('button', { name: 'Créer l’espace' }).click();
    await expect(page.getByRole('heading', { name: 'Mon travail', exact: true })).toBeVisible();

    const msg = await api<{ id: string }>(page, 'projects.create', { name: 'Migration', code: 'MSG', methodKey: 'builtin.phases', fields: {} });
    const ref = await api<{ id: string }>(page, 'projects.create', { name: 'Refonte', code: 'REF', methodKey: 'builtin.simple', fields: {} });
    await api(page, 'items.create', { projectId: msg.id, typeKey: 'action', title: 'Faire l’inventaire du matériel', fields: { responsable: 'Léa Durand', echeance: addDays(today, -4) } });
    await api(page, 'items.create', { projectId: msg.id, typeKey: 'livrable', title: 'Cahier des charges', fields: { responsable: 'Léa Durand', echeance: addDays(today, 10) } });
    await api(page, 'items.create', { projectId: msg.id, typeKey: 'reunion', title: 'Comité de pilotage', fields: { date_reunion: addDays(today, 2) } });
    await api(page, 'items.create', { projectId: ref.id, typeKey: 'action', title: 'Relire la maquette', fields: { responsable: 'Nadia', echeance: today } });
    await api(page, 'items.create', { projectId: ref.id, typeKey: 'action', title: 'Préparer la recette', fields: { responsable: 'Nadia', echeance: addDays(today, 3) } });
    await rubrique(page, 'Aide');
    await rubrique(page, 'Mon travail');

    // TRV-08 et PAR-T19, en « Tous mes projets » : titre, deux intertitres, code du projet devant la référence.
    await page.getByRole('button', { name: 'Tous mes projets' }).click();
    const liste = page.locator('[data-cockpit="my-work-today"]');
    await expect(liste.getByRole('heading', { name: /^À faire cette semaine/ })).toBeVisible();
    await expect(liste.locator('[data-today-group="now"] h3')).toHaveText('En retard ou pour aujourd’hui');
    await expect(liste.locator('[data-today-group="now"]')).toContainText('MSG A-1 Faire l’inventaire du matériel');
    await expect(liste.locator('[data-today-group="now"]')).toContainText('REF A-1 Relire la maquette');
    await expect(liste.locator('[data-today-group="later"] h3')).toHaveText('Plus tard dans la semaine');
    await expect(liste.locator('[data-today-group="later"]')).toContainText('Préparer la recette');
    await expect(liste).not.toContainText('À faire aujourd’hui');

    // « Ce qui me concerne » avec le nom du poste : aucune tâche à ce nom, mais la réunion sans participant est à préparer, et
    // les retards des projets sont dits (PAR-04).
    await page.getByRole('button', { name: 'Ce qui me concerne' }).click();
    await expect(page.locator('[data-cockpit="my-work-meetings"]')).toContainText('Comité de pilotage');
    await expect(page.getByTestId('my-work-late-elsewhere')).toHaveText('Aucun retard à votre nom ; 1 retard dans vos projets, voir « Tous mes projets ».');
    await expect(page.locator('main')).not.toContainText('aucun retard,');

    // « Modifier mon nom » : la fenêtre dit à quoi sert le nom ; après l'enregistrement, sans quitter la page, la tâche en retard
    // et le livrable de la personne paraissent (TRV-07, PAR-04).
    await page.getByRole('button', { name: 'Modifier mon nom' }).click();
    const fenetre = page.getByRole('dialog', { name: 'Votre nom' });
    await expect(fenetre).toContainText('Sert aussi à trouver ce qui vous concerne dans Mon travail.');
    await fenetre.getByLabel('Nom affiché dans l’historique').fill('Léa Durand');
    await fenetre.getByRole('button', { name: 'Enregistrer' }).click();
    await expect(fenetre).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Ce qui me concerne' })).toHaveAttribute('aria-pressed', 'true');
    await expect(liste.locator('li[data-today="overdue"]')).toContainText('Faire l’inventaire du matériel');
    await expect(liste.locator('li[data-today="overdue"]')).toHaveCount(1);
    await expect(page.getByTestId('my-work-late-elsewhere')).toHaveCount(0);
    await liste.getByTestId('my-work-upcoming').locator('summary').click();
    await expect(liste.getByTestId('my-work-upcoming')).toContainText('Cahier des charges');
    await expect(page.locator('[data-cockpit="my-work-meetings"]')).toContainText('Comité de pilotage');

    // PAR-03 : dans un champ Responsable, « Moi (Léa Durand) » vient en premier.
    await liste.getByRole('button', { name: /Faire l’inventaire du matériel/ }).click();
    const fiche = page.getByRole('dialog', { name: /Faire l’inventaire du matériel/ });
    const responsable = fiche.getByLabel('Responsable', { exact: true });
    await expect(responsable.locator('option').nth(1)).toHaveText('Moi (Léa Durand)');
    await expect(responsable).toHaveValue('Léa Durand');
  } finally {
    await app.close();
  }
});
