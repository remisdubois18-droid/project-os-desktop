/**
 * D-422 (audit du 16/12/2026, lot D « écrans métier ») sur le produit assemblé, un seul parcours :
 * - UX-N11 : une action à moi à J+7 se voit dans « Mon travail » (« À venir (30 jours) », replié par défaut) ; « Tous mes éléments
 *   ouverts » les liste ; le panneau « Rappels » dit de quoi est fait son nombre ;
 * - UX-N12 : une réunion d'hier encore « Planifiée » est signalée « À clore » dans « Passées », avec « Marquer tenue » et « Annuler » ;
 * - FUN-N20 : depuis le point d'ordre du jour qui traite D-1, « Enregistrer la décision prise en séance » : D-1 « Prise », réunion R-1
 *   dans le registre des décisions ;
 * - FUN-N23 : l'avancement du tableau de bord ne compte pas la partie prenante ni la décision, et la liste des projets montre le même
 *   compte ;
 * - UX-N14 : la recherche trouve un marché par son numéro, rangé dans « Éléments ».
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { addDays } from '../../src/core/domain/dates';
import { isoToday, launch, sandbox, shot } from './app';
import { ouvrirProjet, rubrique } from './helpers/espaces';
import { ongletProjet } from './helpers/onglets-projet';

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

test('Mon travail « À venir », rappels détaillés, réunion « À clore », décision prise en séance, avancement du travail, marché retrouvé', async () => {
  test.setTimeout(240_000);
  const s = sandbox();
  const today = isoToday();
  const yesterday = addDays(today, -1);
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’Espace de travail').fill('Lot D');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'LotD'));
  await page.getByLabel('Votre nom').fill('Léa Martin');
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.getByRole('heading', { name: 'Mon travail', exact: true })).toBeVisible();

  const projet = await api<{ id: string }>(page, 'projects.create', { name: 'Refonte du site', methodKey: 'builtin.simple' });
  const create = (typeKey: string, title: string, fields: Record<string, unknown> = {}) => api<{ id: string; ref: string }>(page, 'items.create', { projectId: projet.id, typeKey, title, fields });
  await create('action', 'Préparer la recette', { responsable: 'Léa Martin', echeance: addDays(today, 7) });
  await create('action', 'Relancer le prestataire', { responsable: 'Léa Martin', echeance: addDays(today, -3) });
  const decision = await create('decision', 'Choisir l’hébergeur'); // sans décideur : la fenêtre le demande
  await create('partie_prenante', 'Direction des finances');
  const reunion = await api<{ meeting: { id: string; ref: string } }>(page, 'meetings.schedule', { projectId: projet.id, title: 'Comité de pilotage', date: yesterday });
  await api(page, 'meetings.addAgendaPoint', { meetingId: reunion.meeting.id, itemId: decision.id });
  const achats = await api<{ id: string }>(page, 'projects.create', { name: 'Achats informatiques', methodKey: 'builtin.phases' });
  await api(page, 'items.create', { projectId: achats.id, typeKey: 'marche', title: 'Maintenance des copieurs', fields: { numero: '2026-DSI-014' } });

  // UX-N11 — « À venir (30 jours) », replié par défaut, puis « Tous mes éléments ouverts ».
  await rubrique(page, 'Aide');
  await rubrique(page, 'Mon travail');
  const upcoming = page.getByTestId('my-work-upcoming');
  await expect(upcoming.locator('summary')).toContainText('À venir (30 jours)');
  await expect(upcoming.getByRole('button', { name: /Préparer la recette/ })).toBeHidden();
  await upcoming.locator('summary').click();
  await expect(upcoming.getByRole('button', { name: /Préparer la recette/ })).toBeVisible();
  await shot(page, 'd422-01-a-venir');
  await upcoming.getByRole('button', { name: /Tous mes éléments ouverts/ }).click();
  const list = page.getByRole('dialog', { name: 'Tous mes éléments ouverts' });
  await expect(list.locator('li[data-item-ref]')).toHaveCount(2);
  await expect(list).toContainText('Relancer le prestataire');
  await expect(list).toContainText('Préparer la recette');
  await list.getByRole('button', { name: 'Fermer' }).first().click();
  await expect(list).toBeHidden();

  // UX-N11 — le nombre du bouton « Rappels » est décomposé.
  await page.getByTestId('reminders-button').click();
  await expect(page.getByTestId('reminders-breakdown')).toContainText(/^Le nombre \d+ du bouton additionne\s: .*1 en retard/);
  await page.getByTestId('reminders-button').click();

  // UX-N12 — réunion d'hier encore planifiée : « À clore » et deux gestes directs.
  await ouvrirProjet(page, 'Refonte du site');
  await ongletProjet(page, 'Réunions', { exact: true });
  const toClose = page.locator(`[data-testid="meeting-to-close"][data-meeting-ref="${reunion.meeting.ref}"]`);
  await expect(toClose).toContainText('À clore');
  await expect(toClose.getByRole('button', { name: /^Marquer tenue/ })).toBeVisible();
  await expect(toClose.getByRole('button', { name: /^Annuler/ })).toBeVisible();
  await shot(page, 'd422-02-a-clore');

  // FUN-N20 — depuis le point d'ordre du jour qui traite D-1, en Tenue.
  await page.locator('.meetings-list').getByRole('button', { name: /Comité de pilotage/ }).click();
  const r1 = page.locator(`.meetings-meeting[data-meeting-ref="${reunion.meeting.ref}"]`);
  await r1.getByRole('tab', { name: 'Tenue' }).click();
  await r1.getByRole('button', { name: /Enregistrer la décision prise en séance/ }).click();
  const decide = page.getByRole('dialog', { name: 'Enregistrer la décision prise en séance' });
  await expect(decide.getByLabel('Date de décision')).toHaveValue(yesterday);
  await expect(decide).toContainText('Nouvel état : « Prise »');
  const save = decide.getByRole('button', { name: 'Enregistrer la décision prise en séance' });
  await expect(save).toBeDisabled();
  await decide.getByLabel('Décideur (exigé par la méthode)').selectOption('Léa Martin');
  await expect(save).toBeEnabled();
  await save.click();
  await expect(decide).toBeHidden();
  await expect(r1.locator(`[data-decided-here="${decision.ref}"]`)).toContainText('enregistrée prise en séance');

  // UX-N12 — « Marquer tenue » : le signal disparaît.
  await toClose.getByRole('button', { name: /^Marquer tenue/ }).click();
  await expect(toClose).toHaveCount(0);

  await ongletProjet(page, 'Registre des décisions', { exact: true });
  const row = page.locator(`.decision-register-table tr[data-item-ref="${decision.ref}"]`);
  await expect(row).toContainText('Prise');
  await expect(row).toContainText(reunion.meeting.ref);

  // FUN-N23 — avancement du travail seulement, même compte sur la carte du projet.
  await ongletProjet(page, 'Tableau de bord');
  const avancement = page.locator('[data-cockpit="avancement"]');
  // ERG-11 (audit du 21/12) : un seul type suivi, la ligne dit déjà « 0 terminé sur 2 » ; pas de total qui la répète.
  await expect(page.locator('[data-cockpit="avancement"]')).toContainText('0 terminé sur 2');
  await expect(page.getByTestId('avancement-total')).toHaveCount(0);
  await expect(avancement).not.toContainText('Parties prenantes');
  await expect(avancement).not.toContainText('Décisions');
  await rubrique(page, 'Projets');
  await expect(page.locator('.project-card', { hasText: 'Refonte du site' })).toContainText('2 en cours ou à faire · 0 terminé');

  // UX-N14 — un marché par son numéro, dans « Éléments ».
  await page.getByRole('navigation', { name: 'Parties de l’application' }).getByRole('button', { name: 'Rechercher ou demander', exact: true }).click();
  const search = page.getByRole('dialog', { name: 'Rechercher ou demander' });
  await search.getByRole('combobox', { name: 'Rechercher ou demander' }).fill('2026-DSI-014');
  await expect(search.getByRole('group', { name: 'Éléments' }).getByRole('option', { name: /Maintenance des copieurs/ })).toBeVisible();
  await shot(page, 'd422-03-recherche-marche', { hideNotifications: true });
  await app.close();
});
