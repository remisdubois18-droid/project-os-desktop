/**
 * Mandat D-288, tranche x-t-essais (CH-379), situations S07-c et S07-d sur l'application construite. Données fictives, dates fixes
 * (lundi 1er mars 2027 ; le site est fermé le mercredi 3 mars).
 *
 * Gestes de Claire : le site (une école) est fermé le 3 mars : fermeture notée dans « Mes jours de travail », jours de l'équipe (pas
 * de calendrier par site : question ouverte, choix prudent) ; le jalon « Livraison du fournisseur » glisse du 1er au 3 mars (fiche) ;
 * la même date se lit au planning (frise et Gantt), sur la feuille de route du portefeuille et dans le rapport du point
 * d'avancement ; l'écart à la référence initiale est le même dans l'onglet « Références » et dans le rapport : « +1 jour de travail »
 * (le mercredi fermé n'est pas compté). Panne : la fermeture retirée (donnée manquante), l'onglet « Références » compte « +2 jours de
 * travail » (le rapport d'un point déjà enregistré reste figé).
 *
 * Second essai (dates proches d'aujourd'hui) : « Mon travail », « Jalons à surveiller », signale le jalon posé sur le jour fermé
 * (« tombe un jour non travaillé ») ; la frise le signale aussi, avec la même règle (tranche jalon-ferme, CH-390, écart 2 de
 * x-t-essais) : mot « Jour non travaillé » devant le titre, nom accessible « …, jalon le …, jour non travaillé », aussi à l'échelle
 * « Par semaine » (sans hachure). Panne : la fermeture retirée, la frise ne dit plus rien.
 */
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { methodeJalons, XT_JALONS_KEY } from '../fixtures/mandat-x-t/methode-jalons';
import { addDays } from '../../src/core/domain/dates';
import { isoToday, launch, sandbox, shot, type Sandbox } from './app';
import { ongletProjet } from './helpers/onglets-projet';
import { ouvrirProjet as ouvrirLeProjet, rubrique } from './helpers/espaces';
import { vuePortefeuille } from './helpers/vues-portefeuille';
import { deplierDetailTableauDeBord } from './helpers/blocs-replies';
import { enregistrerEtFermer } from './helpers/fiche';
import { ouvrirAffichage } from './helpers/affichage-planning';

const FERME = '2027-03-03';

async function api<T>(page: Page, method: string, params?: unknown): Promise<T> {
  return page.evaluate(
    async ([m, p]) => {
      const r = await (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs.invoke(m as never, p as never);
      if (!r.ok) throw new Error(r.error.message);
      return r.data as T;
    },
    [method, params] as const,
  );
}


/** Espace, méthode d'essai, projet, action, jalon au 1er mars, référence initiale (préparation par le pont). */
async function prepare(s: Sandbox): Promise<{ app: ElectronApplication; page: Page; projectId: string }> {
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’Espace de travail').fill('Écoles');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Ecoles'));
  await page.getByLabel('Votre nom').fill('Claire Petit');
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Écoles');
  await api(page, 'methods.importDefinition', { definition: methodeJalons() });
  const projectId = (await api<{ id: string }>(page, 'projects.create', { name: 'Équipement des écoles', methodKey: XT_JALONS_KEY })).id;
  await api(page, 'items.create', { projectId, typeKey: 'action', title: 'Préparer les salles', fields: { debut: '2027-02-15', echeance: '2027-02-26' } });
  await api(page, 'items.create', { projectId, typeKey: 'jalon', title: 'Livraison du fournisseur', fields: { date_jalon: '2027-03-01' } });
  await api(page, 'baselines.capture', { projectId, label: 'Référence initiale' });
  return { app, page, projectId };
}

async function fermerLeSite(page: Page, jour = FERME): Promise<void> {
  await rubrique(page, 'Projets');
  await rubrique(page, 'Mes jours de travail');
  const team = page.getByTestId('workdays-team');
  await team.getByRole('button', { name: 'Ajouter une fermeture' }).click();
  await team.getByLabel('Fermeture de l’équipe : début 1').fill(jour);
  await team.getByLabel('Fermeture de l’équipe : fin 1').fill(jour);
  await team.getByRole('button', { name: 'Enregistrer pour l’équipe' }).click();
  await expect(team.getByTestId('workdays-team-saved')).toHaveText('Jours de l’équipe enregistrés.');
}

async function ouvrirProjet(page: Page): Promise<void> {
  await rubrique(page, 'Projets');
  await ouvrirLeProjet(page, 'Équipement des écoles');
}

async function glisserLeJalon(page: Page, jour = FERME): Promise<void> {
  await ouvrirProjet(page);
  await ongletProjet(page, 'Planning');
  await page.locator('.timeline-row[data-item-ref="J-1"]').getByRole('button', { name: /Livraison du fournisseur/ }).first().click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Date du jalon').fill(jour);
  await enregistrerEtFermer(dialog);
  await expect(dialog).toBeHidden();
}

/** Écart lu dans l'onglet « Références » (le rapport du point est lu par le parcours lui-même). */
async function ecartsLus(page: Page, attendu: string): Promise<void> {
  await ouvrirProjet(page);
  await ongletProjet(page, 'Références du planning');
  const gap = page.locator('.baseline-compare tr[data-item-ref="J-1"][data-field="due"]');
  await expect(gap).toContainText('01/03/2027');
  await expect(gap).toContainText('03/03/2027');
  await expect(gap).toContainText(attendu);
}

test('S07-c, S07-d : site fermé, jalon glissé ; même date au planning, au Gantt, à la feuille de route et au point ; même écart', async () => {
  test.setTimeout(300_000);
  const s = sandbox();
  const { app, page, projectId } = await prepare(s);
  try {
    await fermerLeSite(page);
    await glisserLeJalon(page);

    // Planning : frise (le jalon est un point à sa date) puis Gantt (mêmes dates).
    const point = page.locator('.timeline-row[data-item-ref="J-1"] .timeline-bar.is-milestone');
    await expect(point).toHaveAttribute('aria-label', 'J-1 Livraison du fournisseur, jalon le 3 mars 2027, jour non travaillé');
    const sw = page.getByRole('radiogroup', { name: 'Affichage du planning' });
    await sw.getByRole('radio', { name: 'Gantt' }).check();
    const row = page.getByTestId('gantt-table').locator('tr', { has: page.getByTestId('gantt-row').filter({ hasText: 'J-1' }) });
    await expect(row).toContainText('03/03/2027');
    await shot(page, 'mandat-x-t-s07-gantt');
    await sw.getByRole('radio', { name: 'Frise' }).check();

    // Feuille de route du portefeuille : le même jalon, la même date.
    await rubrique(page, 'Vue d’ensemble');
    await vuePortefeuille(page, 'Feuille de route');
    await expect(page.locator('[data-roadmap-row="Équipement des écoles"] [data-roadmap-milestone="J-1"]')).toHaveAttribute('title', /^Équipement des écol…\s·\sJ-1 Livraison du fournisseur\s: 03\/03\/2027$/);

    // Écart : « +1 jour de travail » (mercredi fermé non compté), aux Références puis au rapport du point.
    await ecartsLus(page, '+1 jour de travail');
    await ongletProjet(page, 'Tableau de bord');
    await deplierDetailTableauDeBord(page); // ERG-11 (audit du 21/12) : encarts des modules sous « Voir le détail »
    await page.locator('[data-cockpit="meteo"]').getByRole('button', { name: 'Points d’avancement' }).click();
    const tab = page.getByTestId('reports-tab');
    await page.getByRole('button', { name: '+ Point d’avancement' }).click();
    const form = page.getByRole('form', { name: 'Enregistrer le point' });
    await form.getByRole('radio', { name: 'À surveiller' }).check();
    await form.getByLabel('Commentaire').fill('Livraison décalée au 3 mars, jour où l’école est fermée');
    await form.getByRole('button', { name: 'Enregistrer le point' }).click();
    await expect(tab.locator('.report-entry')).toHaveCount(1);
    const listed = (await api<{ id: string }[]>(page, 'report.list', { projectId }))[0]!;
    const report = await api<{ snapshot: { ref: string; due: string | null }[] }>(page, 'report.get', { id: listed.id });
    expect(report.snapshot.find((x) => x.ref === 'J-1')!.due).toBe(FERME);
    await tab.getByRole('button', { name: /Préparer le rapport du point/ }).click();
    await page.getByLabel('Partir d’un modèle').selectOption({ label: 'Rapport d’avancement ou de comité' });
    await page.getByRole('button', { name: 'Ajouter ce standard' }).click();
    const apercu = page.locator('[data-comm="apercu"]');
    await expect(apercu).toContainText('Échéance : J-1 — Livraison du fournisseur, du 01/03/2027 au 03/03/2027 (+1 jour de travail), référence n° 1');
    await shot(page, 'mandat-x-t-s07-rapport');

    // Panne : la fermeture est retirée (donnée manquante) ; l'onglet « Références » compte le mercredi.
    await api(page, 'workcal.setTeam', { rhythm: null, closed: [], worked: [], alsaceMoselle: false, holidaysOff: [] });
    await ecartsLus(page, '+2 jours de travail');
    // La frise ne dit plus « jour non travaillé » pour le mercredi rouvert (jalon-ferme).
    await ongletProjet(page, 'Planning');
    await expect(point).toHaveAttribute('aria-label', 'J-1 Livraison du fournisseur, jalon le 3 mars 2027');
    await expect(page.locator('.timeline-row[data-item-ref="J-1"] [data-milestone-off]')).toHaveCount(0);
  } finally {
    await app.close();
  }
});

test('S07-c : jalon proche posé sur le jour fermé : « Mon travail » et la frise le signalent, même règle', async () => {
  test.setTimeout(240_000);
  // Dates proches d'aujourd'hui (horizon des rappels : SOON_DAYS = 3 jours de travail) : le premier mardi, mercredi ou jeudi à partir de
  // J+2, hors 25 décembre et 1er janvier. Partir de J+3 menait, un mardi, au mardi suivant : 4 jours de travail, hors de l'horizon.
  let ferme = addDays(isoToday(), 2);
  while (![2, 3, 4].includes(new Date(`${ferme}T00:00:00Z`).getUTCDay()) || /-(12-25|01-01)$/.test(ferme)) ferme = addDays(ferme, 1);
  const s = sandbox();
  const { app, page } = await prepare(s);
  try {
    await fermerLeSite(page, ferme);
    await glisserLeJalon(page, ferme);
    // Frise : le point du jalon dit sa date et « jour non travaillé » ; le mot est écrit devant le titre (jalon-ferme, CH-390).
    const ligne = page.locator('.timeline-row[data-item-ref="J-1"]');
    const point = ligne.locator('.timeline-bar.is-milestone');
    await expect(point).toHaveAttribute('aria-label', /^J-1 Livraison du fournisseur, jalon le [^,]+, jour non travaillé$/);
    await expect(point).toHaveAttribute('title', /^J-1 — Livraison du fournisseur\s: jalon le [^,]+, jour non travaillé$/);
    await expect(ligne.locator('.timeline-label-col [data-milestone-off]')).toHaveText('Jour non travaillé');
    await expect(ligne.locator('.timeline-label-col [data-milestone-off]')).toBeVisible();
    await shot(page, 'mandat-jalon-ferme-frise');
    // Échelle « Par semaine » : le signal reste, sans hachure ni colonne grisée.
    await ouvrirAffichage(page);
    await page.getByRole('radiogroup', { name: 'Échelle du temps' }).getByRole('radio', { name: 'Par semaine' }).check();
    await expect(point).toHaveAttribute('aria-label', /, jour non travaillé$/);
    await expect(page.locator('.timeline-off-band, .timeline-bar-off, .timeline-day[data-off]')).toHaveCount(0);
    await ouvrirAffichage(page);
    await page.getByRole('radiogroup', { name: 'Échelle du temps' }).getByRole('radio', { name: 'Automatique' }).check();
    // « Mon travail », « Jalons à surveiller » : la même date est signalée.
    await rubrique(page, 'Mon travail');
    const line = page.locator('[data-cockpit="my-work-milestones"] [data-milestone-ref="J-1"]');
    await expect(line.locator('[data-milestone-due]')).toContainText('tombe un jour non travaillé');
    await shot(page, 'mandat-x-t-s07-mon-travail');
  } finally {
    await app.close();
  }
});
