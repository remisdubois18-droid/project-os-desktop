/**
 * Chantier B2 de l'audit du 16/12/2026 (D-370), sur l'application assemblée, fenêtre 1366×768.
 *
 * UX-N01 (repris par S6, D-443) — à l'ouverture d'un projet « Méthode par phases », les huit espaces du menu du projet sont
 * visibles sans faire défiler le menu ; les rubriques d'un espace (Planning, RAID, Réunions, Actions, Kanban, Calendrier,
 * Documents) apparaissent quand on l'ouvre, elles aussi sans défilement.
 *
 * UX-N02 — dans une réunion ouverte, les onglets de la réunion et le titre « Ordre du jour » sont dans la fenêtre sans
 * défilement ; les outils (transcription, sondages, envois) sont dessous, dans un bloc repliable dont le repli est gardé ;
 * la liste des réunions, moins d'un tiers de la largeur, reste en vue quand on descend dans la réunion.
 */
import { expect, test, type ElectronApplication, type Locator, type Page } from '@playwright/test';
import { join } from 'node:path';
import { launch, sandbox, shot } from './app';
import { espaceProjet, ongletProjet, rubriqueProjet } from './helpers/onglets-projet';
import { nouveauProjet } from './helpers/espaces';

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
  await page.getByLabel('Nom de l’Espace de travail').fill('Espace B2');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Espace B2'));
  await page.getByLabel('Votre nom').fill('Camille Test');
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
  await nouveauProjet(page);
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
  await expect.poll(() => page.evaluate('[window.innerWidth, window.innerHeight]')).toEqual([1366, 768]);

  // UX-N01 (S6) — les huit espaces, sans défilement du menu, à l'ouverture du projet ; les rubriques de chaque espace, une fois ouvert.
  await expect(rubriqueProjet(page, 'Tableau de bord')).toHaveAttribute('aria-current', 'page');
  const espaces = ['Tableau de bord', 'Tâches', 'Planning', 'Risques et décisions', 'Réunions et communication', 'Budget et achats', 'Documents', 'Fiche projet'];
  for (const nom of espaces) expect.soft(await visibleSansDefiler(espaceProjet(page, nom)), `espace « ${nom} » visible sans faire défiler à 1366×768`).toBe(true);
  await shot(page, 'b2-menu-projet-1366x768');
  for (const nom of ['Planning', 'RAID', 'Réunions', 'Actions', 'Kanban', 'Calendrier', 'Documents']) {
    await ongletProjet(page, nom, { exact: true });
    const entree = rubriqueProjet(page, nom, { exact: true });
    await expect(entree, `rubrique « ${nom} »`).toHaveCount(1);
    expect.soft(await visibleSansDefiler(entree), `« ${nom} » visible sans faire défiler le menu à 1366×768`).toBe(true);
  }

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

  // Outils sous les trois temps : repliés dans « Préparation », ouverts dans « Tenue » tant que rien n'est choisi (NOV-06, audit
  // du 21/12, choix du propriétaire).
  const outils = reunion.locator('details.meetings-tools');
  await expect(outils).not.toHaveAttribute('open', '');
  await reunion.getByRole('tab', { name: 'Tenue' }).click();
  await expect(outils).toHaveAttribute('open', '');
  // Ouvert une fois en Tenue, il le reste pour cette réunion (boutons d'un enregistrement en cours en vue, relecture du 21/12).
  await reunion.getByRole('tab', { name: /^Préparation/ }).click();
  await expect(outils).toHaveAttribute('open', '');
  const yOnglets = await onglets.evaluate((e) => e.getBoundingClientRect().top);
  const yOutils = await outils.evaluate((e) => e.getBoundingClientRect().top);
  expect(yOutils).toBeGreaterThan(yOnglets);

  // Liste des réunions : moins d'un tiers de la largeur, et en vue après être descendu dans la réunion.
  const largeurs = await page.evaluate(`(() => ({ liste: document.querySelector('.meetings-list').getBoundingClientRect().width, zone: document.querySelector('.meetings-layout').getBoundingClientRect().width }))()`) as { liste: number; zone: number };
  expect.soft(largeurs.liste, 'liste des réunions : moins d’un tiers de la largeur').toBeLessThan(largeurs.zone / 3);
  await page.evaluate(`document.querySelector('main.content').scrollTop = 2000`);
  // Défilement pris en compte (au bas de la zone si elle est moins haute).
  await expect.poll(() => page.evaluate(`(() => { const c = document.querySelector('main.content'); return Math.abs(c.scrollTop - Math.min(2000, c.scrollHeight - c.clientHeight)) <= 1; })()`)).toBe(true);
  expect.soft(await visibleSansDefiler(liste.getByRole('button', { name: /Point d’équipe/ })), 'liste des réunions en vue une fois descendu').toBe(true);

  // Choix gardé : replié ici, il l'est encore à l'ouverture d'une autre réunion, même en Tenue ; déplié ensuite, il le reste.
  await outils.locator(':scope > summary').click();
  await expect(outils).not.toHaveAttribute('open', '');
  await liste.getByRole('button', { name: /Point d’équipe/ }).click();
  await expect(page.locator('.meetings-meeting')).toContainText('Point d’équipe');
  const autres = page.locator('.meetings-meeting details.meetings-tools');
  await expect(autres).not.toHaveAttribute('open', '');
  await page.locator('.meetings-meeting').getByRole('tab', { name: 'Tenue' }).click();
  await expect(autres).not.toHaveAttribute('open', '');
  await autres.locator(':scope > summary').click();
  await expect(autres).toHaveAttribute('open', '');
  await page.locator('.meetings-meeting').getByRole('tab', { name: /^Préparation/ }).click();
  await expect(autres).toHaveAttribute('open', '');
  await app.close();
});
