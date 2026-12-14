/**
 * UC-21 — portefeuille dans l'application assemblée : deux projets de méthodes différentes créés par l'interface,
 * dépendance entre projets ajoutée depuis l'onglet « Dépendances » (conflit expliqué), tableau du portefeuille
 * (indicateurs, « non applicable », dépendance en conflit), valeur cliquée → projet source ouvert sur le bon onglet,
 * jalon de phase dépassé (F-3), charge partagée avec homonymie signalée, onglet « Dépendances » d'un projet dont la
 * méthode n'a aucune date (F-7), puis fermeture et relance : tout est conservé.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import { addDays, formatDateFr } from '../../src/core/domain/dates';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { pilotagePhasesMethod, pilotageSimpleMethod, sansDatesMethod } from '../fixtures/example-methods';
import { isoToday, launch, sandbox, shot } from './app';
import { ongletProjet } from './helpers/onglets-projet';
import { pickPerson } from './helpers/personne';

async function createProject(page: Page, method: RegExp, name: string): Promise<void> {
  await page.getByRole('button', { name: 'Projets', exact: true }).click();
  await page.getByRole('button', { name: 'Nouveau projet' }).click();
  await page.getByRole('radio', { name: method }).first().check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill(name);
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  await expect(page.getByRole('heading', { level: 1, name })).toBeVisible();
}

async function createAction(page: Page, title: string, fields: { start?: string; due: string; who: string; load: string }): Promise<void> {
  const dialog = page.getByRole('dialog');
  await page.getByRole('button', { name: '+ Action' }).click();
  await dialog.getByLabel('Titre').fill(title);
  await pickPerson(dialog.getByLabel('Responsable'), fields.who);
  if (fields.start) await dialog.getByLabel('Début').fill(fields.start);
  await dialog.getByLabel('Échéance').fill(fields.due);
  await dialog.getByLabel('Charge (j)').fill(fields.load);
  await dialog.getByRole('button', { name: 'Créer' }).click();
  await expect(dialog).toBeHidden();
}

test('portefeuille : dépendance entre projets en conflit, indicateurs, remontée au projet source, relance', async () => {
  const s = sandbox();
  const today = isoToday();
  const upDue = addDays(today, 20);
  const downStart = addDays(today, 10);
  let { app, page } = await launch(s);
  await page.getByLabel('Nom de l’espace').fill('Portefeuille');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Portefeuille'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’espace' }).click();

  // Méthodes d'exemple (risques, budget et charge non validés) importées explicitement : les méthodes fournies ne les
  // contiennent pas tant qu'un humain n'a pas décidé des échelles et seuils.
  await page.evaluate(
    async (definitions) => {
      const b = (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs;
      for (const definition of definitions) {
        const r = await b.invoke('methods.importDefinition', { definition });
        if (!r.ok) throw new Error(r.error.message);
      }
    },
    [pilotageSimpleMethod(), pilotagePhasesMethod(), sansDatesMethod()],
  );

  // Deux projets de méthodes différentes, une action chacun (même ressource, même semaine).
  await createProject(page, /Méthode simple — exemple de pilotage/, 'Infrastructure');
  await createAction(page, 'Installer les serveurs', { due: upDue, who: 'Claire', load: '3' });
  await createProject(page, /Méthode par phases — exemple de pilotage/, 'Messagerie');
  await createAction(page, 'Basculer la messagerie', { start: downStart, due: addDays(today, 30), who: 'Claire', load: '4' });

  // Dépendance entre projets depuis l'onglet « Dépendances » du projet aval.
  await ongletProjet(page, 'Dépendances');
  await expect(page.locator('[data-portfolio="conflits-projet"]')).toContainText('0 dépendance de ce projet');
  await page.getByLabel('Élément du projet (aval)').selectOption({ label: 'A-1 — Basculer la messagerie' });
  await page.getByLabel('Rechercher la cible (référence, titre, projet)').fill('serveurs');
  const target = page.getByLabel('Dépend de (amont)');
  await expect(target.locator('option', { hasText: 'Infrastructure — A-1 Installer les serveurs' })).toHaveCount(1);
  await target.selectOption({ label: 'Infrastructure — A-1 Installer les serveurs (Action, À faire)' });
  await page.getByRole('button', { name: 'Ajouter la dépendance' }).click();
  const row = page.locator('[data-portfolio="depend-de"] tr[data-dependency="A-1->A-1"]');
  await expect(row).toContainText('Projet Infrastructure');
  await expect(row).toContainText('⚠ Conflit');
  await expect(row).toContainText(`L’échéance de l’amont A-1 « Installer les serveurs » (projet Infrastructure) (${formatDateFr(upDue)}) dépasse le début de l’aval A-1 « Basculer la messagerie » (projet Messagerie) (${formatDateFr(downStart)}).`);
  await expect(page.locator('[data-portfolio="conflits-projet"]')).toContainText('1 dépendance de ce projet, dont 1 en conflit');
  await shot(page, 'f01-dependances-projet');

  // Jalon de phase de Messagerie planifié dans le passé (F-3) : « date dépassée », comme au tableau de bord.
  const pastEnd = addDays(today, -2);
  await page.evaluate(async (plannedEnd) => {
    const b = (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs;
    const list = await b.invoke('projects.list', undefined);
    if (!list.ok) throw new Error(list.error.message);
    const p = (list.data as { id: string; name: string; currentPhase: string }[]).find((x) => x.name === 'Messagerie')!;
    const r = await b.invoke('phases.plan', { projectId: p.id, phaseKey: p.currentPhase, plannedEnd });
    if (!r.ok) throw new Error(r.error.message);
  }, pastEnd);

  // Le portefeuille : indicateurs par projet, non applicable, dépendance en conflit.
  await page.getByRole('button', { name: 'Portefeuille', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Portefeuille' })).toBeVisible();
  const infra = page.locator('tr[data-project="Infrastructure"]');
  const mess = page.locator('tr[data-project="Messagerie"]');
  await expect(infra).toContainText('Méthode simple');
  // D-274 (moment C de BAO-7 étape 3, CH-259, alignement de la coordination) : la colonne « Météo » suit « Projet », les autres décalent d'un rang.
  await expect(infra.locator('td').nth(2)).toContainText('Sans objet'); // pas de phases dans la méthode simple
  await expect(mess.locator('[data-portfolio-link="phase"]')).toContainText('(1/3)');
  await expect(mess.locator('[data-portfolio-link="milestone"]')).toContainText(`(${formatDateFr(pastEnd)})`);
  await expect(mess.locator('[data-portfolio-link="milestone"]')).toContainText('Date dépassée');
  await expect(page.locator('[data-total="lateMilestones"]')).toContainText('Messagerie');
  await expect(mess.locator('[data-portfolio-link="dependencies"]')).toContainText('⚠ 1');
  await expect(infra.locator('[data-portfolio-link="budget"]')).toContainText('Prévu 0 €');
  await expect(page.locator('[data-total="dependencyConflicts"]')).toContainText('1');
  await expect(page.locator('[data-total="dependencyConflicts"]')).toContainText('Dépendances (« dépend de »)');
  await shot(page, 'f02-portefeuille');

  await page.getByRole('tab', { name: 'Dépendances' }).click();
  await expect(page.locator('[data-portfolio="conflits"]')).toContainText('1 dépendance, dont 1 en conflit');
  await expect(page.locator('[data-portfolio="dependances"]')).toContainText('dépasse le début de l’aval');

  // Charge partagée : Claire, 3 j + 4 j sur deux projets.
  await page.getByRole('tab', { name: 'Charge partagée' }).click();
  // Capacité appliquée nommée (R-12, EC-36) : la capacité partagée ; celles des projets ne sont pas appliquées ici.
  await expect(page.locator('[data-portfolio="capacite-appliquee"]')).toContainText('Capacité appliquée ici : la capacité partagée');
  await expect(page.getByRole('columnheader', { name: 'Capacité partagée, appliquée ici (j / semaine)' })).toBeVisible();
  const claire = page.locator('tr[data-resource="Claire"]');
  await expect(claire.locator('th')).toContainText('Claire');
  await expect(claire.locator('td').last()).toContainText('7 j');
  // Ressource identifiée par son nom dans deux projets : sommée, mais l'homonymie possible est signalée.
  await expect(claire.locator('th')).toContainText('2 projets : homonymie possible');
  await expect(page.locator('[data-portfolio="noms"]')).toContainText('« Claire » apparaît dans 2 projets (Infrastructure, Messagerie)');
  await page.getByText(/^Détail de Claire/).click();
  await expect(page.locator('[data-detail="Claire"]')).toContainText('Infrastructure · A-1 Installer les serveurs');
  await expect(page.locator('[data-detail="Claire"]')).toContainText('Messagerie · A-1 Basculer la messagerie');
  await claire.getByLabel('Capacité partagée de Claire (j par semaine)').fill('0.5');
  await claire.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(page.locator('[data-portfolio="surcharges"]')).toContainText('Surcharge : Claire');
  await expect(claire.locator('th')).toContainText('Surcharge');
  await shot(page, 'f03-charge-partagee');

  // Remontée à la source : le budget d'Infrastructure ouvre l'onglet « Budget » du projet.
  await page.getByRole('tab', { name: 'Indicateurs' }).click();
  await infra.locator('[data-portfolio-link="budget"]').click();
  await expect(page.getByRole('heading', { level: 1, name: 'Infrastructure' })).toBeVisible();
  await expect(page.getByRole('tab', { name: 'Budget', exact: true })).toHaveAttribute('aria-selected', 'true');
  // … et le conflit de Messagerie ouvre ses dépendances.
  await page.getByRole('button', { name: 'Portefeuille', exact: true }).click();
  await mess.locator('[data-portfolio-link="dependencies"]').click();
  await expect(page.getByRole('heading', { level: 1, name: 'Messagerie' })).toBeVisible();
  await expect(page.getByRole('tab', { name: 'Dépendances' })).toHaveAttribute('aria-selected', 'true');
  await expect(page.locator('[data-portfolio="depend-de"]')).toContainText('⚠ Conflit');

  // Le projet amont voit la dépendance entrante ; résoudre le conflit en avançant l'échéance amont.
  await page.getByRole('button', { name: 'Projets', exact: true }).click();
  await page.getByRole('button', { name: 'Infrastructure' }).first().click();
  // Onglet « Charge » du projet (R-12, EC-36) : capacité du projet appliquée, capacité partagée rappelée sans être
  // appliquée ; une capacité du projet plus haute que la charge ne signale aucune surcharge ici.
  await ongletProjet(page, 'Charge', { exact: true });
  await expect(page.locator('[data-finance="capacite-appliquee"]')).toContainText('Capacité appliquée ici : la capacité du projet');
  const claireProjet = page.locator('tr[data-resource="Claire"]');
  await expect(claireProjet.locator('[data-finance="capacite-partagee"]')).toHaveText('Capacité partagée (portefeuille) : 0,5 j — non appliquée ici');
  await claireProjet.getByLabel('Capacité de Claire (j par semaine)').fill('5');
  await claireProjet.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(page.locator('[data-finance="surcharges"]')).toContainText('Aucune surcharge');
  await shot(page, 'f04-capacite-appliquee-projet');
  // Retour à la charge partagée : la capacité du projet est rappelée, la surcharge partagée demeure.
  await page.getByRole('button', { name: 'Portefeuille', exact: true }).click();
  await page.getByRole('tab', { name: 'Charge partagée' }).click();
  await expect(claire.locator('[data-portfolio="capacites-projet"]')).toHaveText('Dans les projets (non appliquées ici) : Infrastructure 5 j / semaine');
  await expect(page.locator('[data-portfolio="surcharges"]')).toContainText('Surcharge : Claire');
  await shot(page, 'f05-capacite-appliquee-portefeuille');
  await page.getByRole('button', { name: 'Projets', exact: true }).click();
  await page.getByRole('button', { name: 'Infrastructure' }).first().click();
  await ongletProjet(page, 'Dépendances');
  await expect(page.locator('[data-portfolio="necessaire-a"]')).toContainText('Basculer la messagerie');
  await expect(page.locator('[data-portfolio="sans-dates"]')).toHaveCount(0);

  // F-7 : l'onglet existe aussi pour une méthode sans aucune date ; il le dit, et la dépendance se gère quand même.
  await createProject(page, /Méthode sans dates — essai/, 'Veille');
  await page.getByRole('button', { name: '+ Action' }).click();
  await page.getByRole('dialog').getByLabel('Titre').fill('Mettre à jour la veille');
  await page.getByRole('dialog').getByRole('button', { name: 'Créer' }).click();
  await expect(page.getByRole('dialog')).toBeHidden();
  await ongletProjet(page, 'Dépendances');
  await expect(page.locator('[data-portfolio="sans-dates"]')).toContainText('ne déclare pas de dates');
  await page.getByLabel('Élément du projet (aval)').selectOption({ label: 'A-1 — Mettre à jour la veille' });
  await page.getByLabel('Rechercher la cible (référence, titre, projet)').fill('serveurs');
  await page.getByLabel('Dépend de (amont)').selectOption({ label: 'Infrastructure — A-1 Installer les serveurs (Action, À faire)' });
  await page.getByRole('button', { name: 'Ajouter la dépendance' }).click();
  await expect(page.locator('[data-portfolio="depend-de"] tr[data-dependency="A-1->A-1"]')).toContainText('Projet Infrastructure');
  await expect(page.locator('[data-portfolio="conflits-projet"]')).toContainText('1 dépendance de ce projet, dont 0 en conflit');

  // Fermer et relancer : dépendance, conflit, capacité et indicateurs conservés.
  await app.close();
  ({ app, page } = await launch(s));
  await page.getByRole('button', { name: 'Portefeuille', exact: true }).click();
  await expect(page.locator('tr[data-project="Messagerie"] [data-portfolio-link="dependencies"]')).toContainText('⚠ 1');
  await expect(page.locator('tr[data-project="Infrastructure"]')).toContainText('Méthode simple');
  await page.getByRole('tab', { name: 'Charge partagée' }).click();
  await expect(page.getByLabel('Capacité partagée de Claire (j par semaine)')).toHaveValue('0.5');
  await expect(page.locator('[data-portfolio="surcharges"]')).toContainText('Surcharge : Claire');
  await app.close();
});
