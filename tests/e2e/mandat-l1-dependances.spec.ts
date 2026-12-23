/**
 * MANDAT-AUTONOMIE, lot 1, tranche L1-A — sur le produit construit, le Gantt et le portefeuille disent la même chose d'une dépendance.
 *
 * Cas du mandat (données fictives) : deux tâches ordinaires A et B, lundi à vendredi, dates comprises, lien fin → début sans décalage. A du lundi
 * au mardi, B du mardi au mercredi (le lundi 7 décembre 2026 le jour de la tranche ; sinon le lundi qui vient, pour que l'amont ne soit jamais
 * « en retard » à la date de l'essai ; une semaine plus tard tant que le lundi, le mardi ou le mercredi est chômé dans le calendrier de départ du
 * produit, fériés de métropole compris : un mardi férié, le 1er mai 2029 par exemple, annulerait l'écart). Le Gantt montre « B commence 1 jour de travail avant la fin de A » ; l'onglet « Dépendances » du projet et
 * celui de la section « Portefeuille » montrent le même conflit, avec le même jour de retard. B déplacé au mercredi : aucun retard, aucun conflit.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { addDays, dayNumber, formatDateFr } from '../../src/core/domain/dates';
import { calendarFor } from '../../src/core/domain/workcal-resolve';
import { isWorkday } from '../../src/core/domain/workdays';
import { isoToday, launch, sandbox, shot } from './app';
import { ongletProjet } from './helpers/onglets-projet';
import { ouvrirProjet, rubrique, nouveauProjet } from './helpers/espaces';
import { vuePortefeuille } from './helpers/vues-portefeuille';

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
type ItemLite = { id: string; ref: string; title: string; rev: number; fields: Record<string, unknown> };

/** Lundi du cas : aujourd'hui si c'est un lundi, sinon le lundi qui vient (1970-01-01, jour 0, était un jeudi). */
function monday(today: string): string {
  const weekday = (((dayNumber(today) + 3) % 7) + 7) % 7; // 0 = lundi
  return weekday === 0 ? today : addDays(today, 7 - weekday);
}

/** Lundi du cas : `monday(today)`, repoussé d'une semaine tant que le lundi, le mardi ou le mercredi est chômé dans le calendrier de départ. */
function caseMonday(today: string): string {
  const start = calendarFor(null, { team: null, people: [], project: null }).calendar;
  let lundi = monday(today);
  while (![0, 1, 2].every((d) => isWorkday(start, addDays(lundi, d)))) lundi = addDays(lundi, 7);
  return lundi;
}

test('dépendance fin → début : même retard au Gantt et aux onglets « Dépendances », aucun conflit quand B commence le mercredi', async () => {
  test.setTimeout(240_000);
  const lundi = caseMonday(isoToday());
  const [mardi, mercredi] = [addDays(lundi, 1), addDays(lundi, 2)];
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’Espace de travail').fill('Mandat');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Mandat'));
  await page.getByLabel('Votre nom').fill('Camille');
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
  await nouveauProjet(page);
  await page.getByRole('radio', { name: /Tableau libre/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill('Bascule');
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  const projectId = (await api<{ id: string; name: string }[]>(page, 'projects.list', {})).find((p) => p.name === 'Bascule')!.id;
  const A = await api<ItemLite>(page, 'items.create', { projectId, typeKey: 'carte', title: 'Préparer', fields: { debut: lundi, echeance: mardi } });
  const B = await api<ItemLite>(page, 'items.create', { projectId, typeKey: 'carte', title: 'Basculer', fields: { debut: mardi, echeance: mercredi } });
  await api(page, 'links.create', { projectId, fromId: B.id, toId: A.id, kind: 'depends_on' });

  // Gantt : le retard sur la dépendance, en jours de travail.
  await ongletProjet(page, 'Planning', { exact: true });
  await page.getByRole('radiogroup', { name: 'Affichage du planning' }).getByRole('radio', { name: 'Gantt' }).check();
  const view = page.getByTestId('gantt-view');
  await expect(view.getByTestId('gantt-late')).toContainText('Retards sur une dépendance');
  await expect(view.getByTestId('gantt-late').locator('li')).toHaveText([`${B.ref} commence 1 jour de travail avant la fin de ${A.ref}.`]);
  await shot(page, 'mandat-l1-gantt-retard');

  // Onglet « Dépendances » du projet : le même conflit, le même jour de retard.
  const message = `L’aval ${B.ref} « Basculer » commence le ${formatDateFr(mardi)}, jour où finit l’amont ${A.ref} « Préparer » (${formatDateFr(mardi)}) : les dates étant comprises, il ne peut commencer que le premier jour de travail suivant (1 jour de travail de retard).`;
  await ongletProjet(page, 'Dépendances');
  const row = page.locator(`[data-portfolio="depend-de"] tr[data-dependency="${B.ref}->${A.ref}"]`);
  await expect(row).toContainText('Conflit');
  await expect(row).toContainText(message);
  await expect(page.locator('[data-portfolio="conflits-projet"]')).toContainText('1 dépendance de ce projet, dont 1 en conflit');
  await shot(page, 'mandat-l1-onglet-dependances');

  // Section « Portefeuille », onglet « Dépendances » : idem.
  await rubrique(page, 'Vue d’ensemble');
  await expect(page.getByRole('heading', { level: 1, name: 'Portefeuille' })).toBeVisible();
  // Vue « Dépendances » de l'écran du portefeuille (sous « Autres vues », D-447), pas la barre du projet.
  await vuePortefeuille(page, 'Dépendances');
  await expect(page.locator('[data-portfolio="dependances"]')).toContainText(message);

  // B commence le mercredi : début valide, plus aucun retard ni conflit.
  const b = await api<ItemLite>(page, 'items.get', { id: B.id });
  await api(page, 'items.update', { id: B.id, rev: b.rev, fields: { debut: mercredi } });
  await rubrique(page, 'Projets');
  await ouvrirProjet(page, 'Bascule');
  await ongletProjet(page, 'Dépendances');
  await expect(page.locator('[data-portfolio="conflits-projet"]')).toContainText('1 dépendance de ce projet, dont 0 en conflit');
  await expect(row).not.toContainText('Conflit');
  await ongletProjet(page, 'Planning', { exact: true });
  await page.getByRole('radiogroup', { name: 'Affichage du planning' }).getByRole('radio', { name: 'Gantt' }).check();
  await expect(page.getByTestId('gantt-view').locator(`tr[data-row-id="${B.id}"]`)).toBeVisible();
  await expect(page.getByTestId('gantt-view').getByTestId('gantt-late')).toHaveCount(0);
  await shot(page, 'mandat-l1-gantt-sans-retard');
  await app.close();
});
