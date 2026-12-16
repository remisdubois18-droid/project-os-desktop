/**
 * Chantier B2 de l'audit du 16/12/2026 (D-370), sur l'application assemblée, fenêtre 1366×768.
 *
 * UX-N01 — à l'ouverture d'un projet « Méthode par phases », Tableau de bord, Planning, RAID, Réunions, Actions, Kanban,
 * Calendrier et Documents sont visibles dans le menu du projet sans le faire défiler ; « Dépendances » est rangé derrière
 * « Plus (n) » de « Piloter », qui déplie la famille, et ce choix est gardé après un changement de partie.
 *
 * UX-N02 — dans une réunion ouverte, les onglets de la réunion et le titre « Ordre du jour » sont dans la fenêtre sans
 * défilement ; les outils (transcription, sondages, envois) sont dessous, dans un bloc repliable dont le repli est gardé ;
 * la liste des réunions, moins d'un tiers de la largeur, reste en vue quand on descend dans la réunion.
 */
import { expect, test, type ElectronApplication, type Locator, type Page } from '@playwright/test';
import { join } from 'node:path';
import { launch, sandbox, shot } from './app';
import { ongletProjet, rubriqueProjet } from './helpers/onglets-projet';
import { ouvrirProjet, partie } from './helpers/espaces';

async function fenetre(app: ElectronApplication, largeur: number, hauteur: number): Promise<void> {
  await app.evaluate(
    ({ BrowserWindow }, [l, h]) => {
      const win = BrowserWindow.getAllWindows().find((x) => x.isVisible()) ?? BrowserWindow.getAllWindows()[0];
      if (!win) return;
      win.setMinimumSize(200, 200);
      win.setContentSize(l as number, h as number);
    },
    [largeur, hauteur] as const,
  );
}

/** Vrai si l'élément est entièrement dans la fenêtre et dans la partie visible de chaque ancêtre qui défile. */
type Boite = { top: number; bottom: number; height: number };
type Noeud = { getBoundingClientRect(): Boite; parentElement: Noeud | null; scrollHeight: number; clientHeight: number };
/** Les essais e2e se typent sans la bibliothèque DOM : fenêtre et styles lus par `globalThis`. */
type Fenetre = { innerHeight: number; getComputedStyle(n: Noeud): { overflowY: string } };
const visibleSansDefiler = (el: Locator): Promise<boolean> =>
  el.evaluate((node) => {
    const w = globalThis as unknown as Fenetre;
    const e = node as unknown as Noeud;
    const r = e.getBoundingClientRect();
    if (r.height === 0 || r.top < 0 || r.bottom > w.innerHeight) return false;
    for (let a = e.parentElement; a; a = a.parentElement) {
      if (/(auto|scroll|hidden)/.test(w.getComputedStyle(a).overflowY) && a.scrollHeight > a.clientHeight) {
        const b = a.getBoundingClientRect();
        if (r.top < b.top || r.bottom > b.bottom) return false;
      }
    }
    return true;
  });

async function creerEspaceEtProjet(page: Page, s: ReturnType<typeof sandbox>): Promise<void> {
  await page.getByLabel('Nom de l’espace').fill('Espace B2');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Espace B2'));
  await page.getByLabel('Votre nom').fill('Camille Test');
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
  await page.getByRole('button', { name: 'Nouveau projet' }).click();
  await page.getByRole('radio', { name: /Méthode par phases/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill('Refonte B2');
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  await expect(page.getByRole('heading', { name: /Refonte B2/ })).toBeVisible();
  // D-371 (B5) : la question « Où garder une copie de cet espace ? » s'affiche une fois après la création ; on la remet à plus tard.
  const plusTard = page.getByRole('button', { name: 'Plus tard', exact: true });
  if (await plusTard.waitFor({ timeout: 5_000 }).then(() => true, () => false)) await plusTard.click();
  await expect(plusTard).toBeHidden();
}

test('B2 : rubriques du quotidien visibles sans défiler, réunion ouverte sur ses trois temps', async () => {
  test.setTimeout(300_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  await creerEspaceEtProjet(page, s);
  await fenetre(app, 1366, 768);
  await page.waitForTimeout(300);

  // UX-N01 — les huit rubriques du critère, sans défilement du menu, à l'ouverture du projet.
  await expect(rubriqueProjet(page, 'Tableau de bord')).toHaveAttribute('aria-current', 'page');
  for (const nom of ['Tableau de bord', 'Planning', 'RAID', 'Réunions', 'Actions', 'Kanban', 'Calendrier', 'Documents']) {
    const entree = rubriqueProjet(page, nom, { exact: true });
    await expect(entree, `rubrique « ${nom} »`).toHaveCount(1);
    expect.soft(await visibleSansDefiler(entree), `« ${nom} » visible sans faire défiler le menu à 1366×768`).toBe(true);
  }
  await shot(page, 'b2-menu-projet-1366x768');

  // « Dépendances » rangé derrière « Plus » de « Piloter » ; « Plus » déplie, « Moins » replie ; le choix est gardé.
  const menu = page.getByRole('navigation', { name: 'Menu du projet' });
  await expect(rubriqueProjet(page, 'Dépendances', { exact: true })).toHaveCount(0);
  const plus = menu.locator('[data-plus="piloter"]');
  await expect(plus).toHaveAttribute('aria-expanded', 'false');
  await expect(plus).toHaveText(/^Plus \(\d+\)/);
  await plus.click();
  await expect(plus).toHaveAttribute('aria-expanded', 'true');
  await expect(plus).toHaveText(/^Moins/);
  await expect(rubriqueProjet(page, 'Dépendances', { exact: true })).toBeVisible();
  await partie(page, 'Portefeuille');
  await ouvrirProjet(page, 'Refonte B2');
  await expect(rubriqueProjet(page, 'Dépendances', { exact: true })).toBeVisible();
  await menu.locator('[data-plus="piloter"]').click();
  await expect(rubriqueProjet(page, 'Dépendances', { exact: true })).toHaveCount(0);
  // Une rubrique rangée ouverte (lien, aide d'essai) reste visible, sa famille repliée.
  await ongletProjet(page, 'Historique', { exact: true });
  await menu.locator('[data-plus="gouverner"]').click();
  await expect(menu.locator('[data-plus="gouverner"]')).toHaveAttribute('aria-expanded', 'false');
  await expect(rubriqueProjet(page, 'Historique', { exact: true })).toHaveAttribute('aria-current', 'page');

  // UX-N02 — une réunion ouverte.
  await ongletProjet(page, 'Réunions', { exact: true });
  for (const objet of ['Comité de suivi', 'Point d’équipe']) {
    await page.getByRole('button', { name: 'Planifier une réunion' }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('Objet').fill(objet);
    await dialog.getByRole('button', { name: 'Planifier' }).click();
    await expect(dialog).toBeHidden();
  }
  const liste = page.getByRole('navigation', { name: 'Réunions du projet' });
  await liste.getByRole('button', { name: /Comité de suivi/ }).click();
  const reunion = page.locator('.meetings-meeting');
  await expect(reunion).toBeVisible();
  await expect(page.locator('.spinner')).toHaveCount(0, { timeout: 15_000 });
  const onglets = reunion.getByRole('tablist', { name: /Zones de la réunion/ });
  await expect(onglets).toBeVisible();
  expect.soft(await visibleSansDefiler(onglets), 'onglets de la réunion visibles sans défiler').toBe(true);
  expect.soft(await visibleSansDefiler(reunion.getByRole('heading', { name: 'Ordre du jour' })), '« Ordre du jour » visible sans défiler').toBe(true);
  // Onglets sur une seule ligne.
  const hauteurOnglets = await onglets.evaluate((e) => e.getBoundingClientRect().height);
  const hauteurOnglet = await onglets.getByRole('tab').first().evaluate((e) => e.getBoundingClientRect().height);
  expect.soft(hauteurOnglets, 'onglets de la réunion sur une ligne').toBeLessThan(hauteurOnglet * 1.6);
  await shot(page, 'b2-reunion-1366x768');

  // Outils sous les trois temps, ouverts par défaut.
  const outils = reunion.locator('details.meetings-tools');
  await expect(outils).toHaveAttribute('open', '');
  const yOnglets = await onglets.evaluate((e) => e.getBoundingClientRect().top);
  const yOutils = await outils.evaluate((e) => e.getBoundingClientRect().top);
  expect(yOutils).toBeGreaterThan(yOnglets);

  // Liste des réunions : moins d'un tiers de la largeur, et en vue après être descendu dans la réunion.
  const largeurs = await page.evaluate(`(() => ({ liste: document.querySelector('.meetings-list').getBoundingClientRect().width, zone: document.querySelector('.meetings-layout').getBoundingClientRect().width }))()`) as { liste: number; zone: number };
  expect.soft(largeurs.liste, 'liste des réunions : moins d’un tiers de la largeur').toBeLessThan(largeurs.zone / 3);
  await page.evaluate(`document.querySelector('main.content').scrollTop = 2000`);
  await page.waitForTimeout(200);
  expect.soft(await visibleSansDefiler(liste.getByRole('button', { name: /Point d’équipe/ })), 'liste des réunions en vue une fois descendu').toBe(true);

  // Repli gardé : replié ici, il l'est encore à l'ouverture d'une autre réunion.
  await outils.locator(':scope > summary').click();
  await expect(outils).not.toHaveAttribute('open', '');
  await liste.getByRole('button', { name: /Point d’équipe/ }).click();
  await expect(page.locator('.meetings-meeting')).toContainText('Point d’équipe');
  await expect(page.locator('.meetings-meeting details.meetings-tools')).not.toHaveAttribute('open', '');
  await page.locator('.meetings-meeting details.meetings-tools > summary').click();
  await expect(page.locator('.meetings-meeting details.meetings-tools')).toHaveAttribute('open', '');
  await app.close();
});
