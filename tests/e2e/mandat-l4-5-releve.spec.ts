/**
 * Mandat D-288, tranche l4-5 (S12-a à S12-d, S11-a) sur l'application assemblée — relève d'une personne indisponible, données fictives.
 *
 * Paul devient indisponible la veille d'une intervention. Il est responsable de A-3 « Baies » (École Ferry), A-7 « Fibre » (École Jaurès) et A-9
 * « Réception » (Ancien site, projet clos). Dans Portefeuille → Charge partagée, Claire clique « Relève… » sur la ligne de Paul, choisit Marie
 * Martin et « Réaffecter ». Panne : A-7 a changé entre la lecture et l'écriture (révision dépassée) → « 1 réaffectée, 1 refusée » ; A-7, relue,
 * est réaffectée à son tour ; un seul « Annuler » défait le tout ; la relève refaite écrit les deux. La ligne de Marie Martin, la fiche de A-3 et l'historique disent Marie Martin. « Préparer le
 * message… », « Copier » : le presse-papiers porte le message de Ferry ; rien n'est envoyé. Panne : projet archivé entre-temps → rien n'est écrit.
 * Fermer, rouvrir l'application : tout est retrouvé. Puis S11-a : visa retiré, 1 j déplacé, nouveau visa (geste existant, onglet « Temps »).
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { dayLongName } from '../../src/core/domain/calendar-weeks';
import { addDays, formatDateFr, toIsoDate } from '../../src/core/domain/dates';
import { periodBounds } from '../../src/core/timesheets';
import { pilotageSimpleMethod } from '../fixtures/example-methods';
import { launch, sandbox, shot } from './app';
import { ongletProjet } from './helpers/onglets-projet';
import { pickPerson } from './helpers/personne';
import { setPersonCapacity } from './helpers/capacite';
import { rubrique } from './helpers/espaces';
import { vuePortefeuille } from './helpers/vues-portefeuille';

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
type Item = { id: string; ref: string; rev: number; fields: Record<string, unknown> };
const responsable = async (page: Page, id: string) => (await api<Item>(page, 'items.get', { id })).fields.responsable;

async function openPortfolio(page: Page) {
  await rubrique(page, 'Vue d’ensemble');
  await vuePortefeuille(page, 'Charge partagée');
}

test('relève de Paul par Marie Martin : révision dépassée, « Annuler », relève refaite, message copié, projet archivé, relance ; S11-a', async () => {
  test.setTimeout(400_000);
  const s = sandbox();
  let { app, page } = await launch(s);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.getByLabel('Nom de l’Espace de travail').fill('Relève');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Releve'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
  await api(page, 'methods.importDefinition', { definition: pilotageSimpleMethod() });
  const project = (name: string) => api<{ id: string; rev: number }>(page, 'projects.create', { name, methodKey: 'exemple.simple_pilotage', fields: {} });
  const ferry = await project('École Ferry');
  const jaures = await project('École Jaurès');
  const ancien = await project('Ancien site');
  for (const name of ['Claire', 'Paul', 'Marie Martin']) await api(page, 'people.add', { name });
  const action = (projectId: string, title: string, fields: Record<string, string | number>) => api<Item>(page, 'items.create', { projectId, typeKey: 'action', title, fields });
  const today = toIsoDate(new Date());
  // Ferry : A-1 et A-2 (Claire, servent à S11-a), A-3 « Baies » (Paul). Jaurès : A-1 à A-6 (Claire), A-7 « Fibre » (Paul). Ancien site : A-9 (Paul).
  const releve = await action(ferry.id, 'Relevé', { responsable: 'Claire', charge: 4 });
  const planP = await action(ferry.id, 'Plan', { responsable: 'Claire', charge: 4 });
  const baies = await action(ferry.id, 'Baies', { responsable: 'Paul', charge: 3, debut: today, echeance: today });
  for (let i = 1; i <= 6; i += 1) await action(jaures.id, `Tâche ${i}`, { responsable: 'Claire' });
  const fibre = await action(jaures.id, 'Fibre', { responsable: 'Paul', charge: 2, debut: today, echeance: today });
  for (let i = 1; i <= 8; i += 1) await action(ancien.id, `Lot ${i}`, { responsable: 'Claire' });
  const reception = await action(ancien.id, 'Réception', { responsable: 'Paul' });
  expect([baies.ref, fibre.ref, reception.ref]).toEqual(['A-3', 'A-7', 'A-9']);
  await api(page, 'projects.close', { id: ancien.id, rev: (await api<{ project: { rev: number } }>(page, 'projects.get', { id: ancien.id })).project.rev, kind: 'approved', comment: 'Terminé' });
  for (const resource of ['Paul', 'Marie Martin']) await setPersonCapacity(page, resource, 4, 'j', 'week');

  // 1. « Relève… » sur la ligne de Paul : A-3 et A-7 cochées, A-9 comptée (projet clos).
  await openPortfolio(page);
  await page.locator('tr[data-resource="Paul"]').getByRole('button', { name: 'Relève de Paul : réaffecter ses actions ouvertes' }).click();
  const dialog = page.getByRole('dialog', { name: 'Relève de Paul' });
  const candidate = (ref: string) => dialog.locator(`[data-handover="candidate"][data-item-ref="${ref}"]`);
  await expect(candidate('A-3')).toContainText('A-3 Baies (École Ferry)');
  await expect(candidate('A-7')).toContainText('A-7 Fibre (École Jaurès)');
  await expect(candidate('A-3').getByRole('checkbox')).toBeChecked();
  await expect(dialog.getByRole('group', { name: '2 actions de Paul à réaffecter' })).toBeVisible();
  await expect(dialog.locator('[data-handover="non-proposees"]')).toHaveText('Non proposées : 1 action dans un projet clos, archivé ou une copie (Ancien site : A-9).');
  await pickPerson(dialog.getByLabel('Reprise par'), 'Marie Martin');
  await expect(dialog.locator('[data-handover="hors-liste"]')).toHaveCount(0);
  await shot(page, 'mandat-l4-5-01-releve', { hideNotifications: true });

  // 2. Panne : A-7 change entre la lecture et l'écriture (révision dépassée). A-3 est écrite, A-7 refusée et dite.
  const f0 = await api<Item>(page, 'items.get', { id: fibre.id });
  await api(page, 'items.update', { id: fibre.id, rev: f0.rev, fields: { charge: 2.5 } });
  await dialog.getByRole('button', { name: 'Réaffecter' }).click();
  const message = dialog.locator('[data-handover="message"]');
  await expect(message).toHaveText(
    '1 réaffectée à Marie Martin, 1 refusée : A-7 (École Jaurès) — révision dépassée : l’élément a changé depuis sa lecture. Un seul « Annuler » défait la relève.',
  );
  await expect(dialog.locator('[data-handover="repris"][data-item-ref="A-3"]')).toHaveText('A-3 Baies (École Ferry) : reprise par Marie Martin');
  expect(await responsable(page, baies.id)).toBe('Marie Martin');
  expect(await responsable(page, fibre.id)).toBe('Paul');

  // 3. La liste relue repropose A-7 seule (révision fraîche) : elle est réaffectée, la relève se complète. Un seul « Annuler » défait le tout ;
  // la liste relue propose de nouveau A-3 et A-7 ; la relève refaite écrit les deux.
  await expect(candidate('A-3')).toHaveCount(0);
  await expect(candidate('A-7').getByRole('checkbox')).toBeChecked();
  await dialog.getByRole('button', { name: 'Réaffecter' }).click();
  await expect(message).toHaveText('1 réaffectée à Marie Martin, aucune refusée. Un seul « Annuler » défait la relève.');
  await expect(dialog.locator('[data-handover="repris"]')).toHaveCount(2);
  expect(await responsable(page, fibre.id)).toBe('Marie Martin');
  await dialog.getByRole('button', { name: 'Annuler', exact: true }).click();
  await expect(message).toHaveText('Relève annulée. Remis comme avant : A-3 (École Ferry), A-7 (École Jaurès).');
  expect(await responsable(page, fibre.id)).toBe('Paul');
  expect(await responsable(page, baies.id)).toBe('Paul');
  await expect(candidate('A-3').getByRole('checkbox')).toBeChecked();
  await expect(candidate('A-7').getByRole('checkbox')).toBeChecked();
  await dialog.getByRole('button', { name: 'Réaffecter' }).click();
  await expect(message).toHaveText('2 réaffectées à Marie Martin, aucune refusée. Un seul « Annuler » défait la relève.');
  await expect(dialog.locator('[data-handover="aucune"]')).toBeVisible();
  expect(await responsable(page, baies.id)).toBe('Marie Martin');
  expect(await responsable(page, fibre.id)).toBe('Marie Martin');
  expect(await responsable(page, reception.id)).toBe('Paul');

  // 4. « Préparer le message… » : un message par projet ; « Copier » met le message de Ferry dans le presse-papiers ; rien n'est envoyé.
  await dialog.getByRole('button', { name: 'Préparer le message…' }).click();
  const ferryMessage = dialog.locator('[data-handover-message="École Ferry"]');
  await expect(ferryMessage.locator('textarea')).toHaveValue(/Objet : Relève de Paul par Marie Martin — École Ferry/);
  await expect(ferryMessage.locator('textarea')).toHaveValue(/- A-3 Baies \(échéance/);
  await expect(dialog.locator('[data-handover-message="École Jaurès"] textarea')).toHaveValue(/- A-7 Fibre/);
  await ferryMessage.getByRole('button', { name: 'Copier le message pour « École Ferry »' }).click();
  await expect(ferryMessage.locator('[data-handover="copie"]')).toHaveText('Message pour « École Ferry » copié : collez-le dans votre messagerie. Rien n’a été envoyé.');
  const clipboard = await app.evaluate(({ clipboard }) => clipboard.readText());
  expect(clipboard).toContain('Marie Martin reprend, dans le projet « École Ferry », 1 action :');
  expect(clipboard).not.toContain('Fibre');
  await shot(page, 'mandat-l4-5-02-message', { hideNotifications: true });
  await dialog.getByRole('button', { name: 'Fermer' }).last().click();
  await expect(dialog).toHaveCount(0);

  // 5. S12-d : la ligne de Marie Martin dit ce qu'elle reprend ; sa charge compte les deux actions.
  const marie = page.locator('tr[data-resource="Marie Martin"]');
  const taken = marie.locator('[data-portfolio="repris"]');
  await expect(taken).toContainText('2 actions de Paul reprises par Marie Martin — ');
  await expect(taken).toContainText('A-3 (École Ferry)');
  await expect(taken).toContainText('A-7 (École Jaurès)');
  await expect(page.locator('[data-detail="Marie Martin"] summary')).toContainText('École Ferry');
  await expect(page.locator('[data-detail="Marie Martin"] summary')).toContainText('École Jaurès');

  // 6. Panne : « École Jaurès » archivé entre la lecture et l'écriture → rien n'est écrit, dans aucun projet.
  await marie.getByRole('button', { name: 'Relève de Marie Martin : réaffecter ses actions ouvertes' }).click();
  const back = page.getByRole('dialog', { name: 'Relève de Marie Martin' });
  await expect(back.locator('[data-handover="candidate"][data-item-ref="A-7"]')).toBeVisible();
  const j = await api<{ project: { rev: number } }>(page, 'projects.get', { id: jaures.id });
  const closed = await api<{ rev: number }>(page, 'projects.close', { id: jaures.id, rev: j.project.rev, kind: 'approved', comment: 'Terminé' });
  await api(page, 'projects.archive', { id: jaures.id, rev: closed.rev });
  await pickPerson(back.getByLabel('Reprise par'), 'Paul');
  await back.getByRole('button', { name: 'Réaffecter' }).click();
  await expect(back.locator('[data-handover="message"]')).toHaveText('Rien n’est écrit : ce projet n’est pas modifiable (clos, archivé, ou copie) (« École Jaurès »).');
  expect(await responsable(page, baies.id)).toBe('Marie Martin');
  await back.getByRole('button', { name: 'Fermer' }).last().click();

  // 7. Fermer, puis rouvrir l'application : la fiche de A-3 et l'historique disent Marie Martin.
  await app.close();
  ({ app, page } = await launch(s));
  await page.setViewportSize({ width: 1440, height: 900 });
  expect(await responsable(page, baies.id)).toBe('Marie Martin');
  expect(await responsable(page, fibre.id)).toBe('Marie Martin');
  const history = await api<{ changes: { key?: string; field?: string; before?: unknown; after?: unknown }[] }[]>(page, 'history.list', { entityId: baies.id });
  expect(JSON.stringify(history)).toContain('Marie Martin');
  await rubrique(page, 'Projets');
  await page.locator('.project-card', { hasText: 'École Ferry' }).click();
  await ongletProjet(page, 'Kanban');
  await page.locator('.kanban-card[data-item-ref="A-3"] .kanban-card-open').click();
  const fiche = page.getByRole('dialog');
  await expect(fiche.getByLabel('Responsable', { exact: true })).toHaveValue('Marie Martin');
  await shot(page, 'mandat-l4-5-03-fiche', { hideNotifications: true });
  await page.keyboard.press('Escape');

  // 8. S11-a (geste existant) : 2 j saisis sur « Relevé » au lieu de « Plan » le mois dernier ; visa ; retrait ; 1 j déplacé ; nouveau visa.
  const last = periodBounds('month', addDays(periodBounds('month', today).start, -1));
  const day = addDays(last.start, 9);
  const cell = (item: string) => page.getByLabel(`${item}, ${dayLongName(day)}, temps en j`);
  await ongletProjet(page, 'Temps', { exact: true });
  await page.getByLabel('Personne', { exact: true }).selectOption({ label: 'Claire' });
  await page.getByLabel('Aller à la semaine du').fill(day);
  await cell(`${releve.ref} Relevé`).fill('2');
  await page.getByRole('button', { name: 'Enregistrer la semaine' }).click();
  await expect(page.getByText('Temps de la semaine enregistrés (1 case modifiée)').first()).toBeVisible();
  const section = page.locator('[data-timesheets="validation"]');
  await section.getByLabel('Visa du chef de projet').check();
  await section.getByLabel('Période du visa').selectOption('month');
  await section.getByRole('button', { name: 'Enregistrer le réglage' }).click();
  const of = `les temps de Claire du ${formatDateFr(last.start)} au ${formatDateFr(last.end)}`;
  const states = section.locator('[data-timesheets="validation-etats"]');
  await section.getByRole('button', { name: `Viser ${of}` }).click();
  await expect(states.locator('tbody tr[data-state="approved"]')).toHaveCount(1);
  await expect(cell(`${releve.ref} Relevé`)).toBeDisabled();
  await section.getByRole('button', { name: `Retirer le visa des temps de Claire du ${formatDateFr(last.start)} au ${formatDateFr(last.end)}` }).click();
  await expect(cell(`${releve.ref} Relevé`)).toBeEnabled();
  await cell(`${releve.ref} Relevé`).fill('1');
  await cell(`${planP.ref} Plan`).fill('1');
  await page.getByRole('button', { name: 'Enregistrer la semaine' }).click();
  await expect(page.getByText('Temps de la semaine enregistrés (2 cases modifiées)').first()).toBeVisible();
  await section.getByRole('button', { name: `Viser ${of}` }).click();
  await expect(states.locator('tbody tr[data-state="approved"]')).toHaveCount(1);
  const summary = await api<{ rows: { title: string; actual: number }[] }>(page, 'timesheets.summary', { projectId: ferry.id });
  expect(Object.fromEntries(summary.rows.filter((r) => r.title === 'Relevé' || r.title === 'Plan').map((r) => [r.title, r.actual]))).toEqual({ Relevé: 1, Plan: 1 });
  await shot(page, 'mandat-l4-5-04-s11a', { hideNotifications: true });
  await app.close();
});
