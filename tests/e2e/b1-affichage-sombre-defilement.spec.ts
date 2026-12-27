/**
 * Chantier B1 de l'audit du 16/12/2026 (D-367), sur l'application assemblée.
 *
 * ACC-N01 — thème sombre : les entrées des menus déroulants (« Autre élément… », « Menu du tableau » et « Menu » de colonne du
 * Kanban) et les éléments du calendrier (normal, en retard, terminé) ont un contraste d'au moins 4,5:1, en clair et en
 * sombre ; axe ne relève aucune violation grave sur ces écrans, menus ouverts.
 *
 * UI-N01 — une seule zone qui défile : sur Portefeuille, RAID, Sauvegarde et une réunion ouverte, la page n'est jamais
 * plus haute ni plus large que la fenêtre, et la zone de contenu n'a pas de barre horizontale, à 1280×840, 1366×768,
 * 960×600, 1920×1080 et au zoom 150 %.
 */
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { join } from 'node:path';
import { isoToday, launch, sandbox, shot } from './app';
import { decrire, graves, mesurerAccessibilite } from './helpers/accessibilite';
import { ongletProjet } from './helpers/onglets-projet';
import { appelPont } from './helpers/pont';
import { ouvrirProjet, partie, rubrique, nouveauProjet } from './helpers/espaces';

type Contraste = { texte: string; ratio: number; couleur: string; fond: string };

/** Contraste texte/fond de chaque élément visé, le fond pris au premier ancêtre non transparent. */
async function contrastes(page: Page, selecteur: string): Promise<Contraste[]> {
  // Script passé en texte : les essais e2e se typent sans la bibliothèque DOM.
  return page.evaluate(`(() => {
    const rgb = (c) => {
      const m = c.match(/rgba?\\(([^)]+)\\)/);
      if (!m) return [0, 0, 0, 1];
      const p = m[1].split(/[ ,/]+/).filter(Boolean).map(Number);
      return [p[0], p[1], p[2], p.length > 3 ? p[3] : 1];
    };
    const lum = ([r, g, b]) => {
      const f = (v) => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; };
      return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
    };
    const fondDe = (el) => {
      for (let e = el; e; e = e.parentElement) {
        const b = getComputedStyle(e).backgroundColor;
        if (rgb(b)[3] > 0) return b;
      }
      return 'rgb(255, 255, 255)';
    };
    return Array.from(document.querySelectorAll(${JSON.stringify(selecteur)}))
      .filter((e) => e.offsetParent !== null)
      .map((e) => {
        const couleur = getComputedStyle(e).color;
        const fond = fondDe(e);
        const a = lum(rgb(couleur)), b = lum(rgb(fond));
        const ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
        return { texte: (e.textContent || '').trim().slice(0, 40), ratio: Math.round(ratio * 100) / 100, couleur, fond };
      });
  })()`);
}

/** Chaque élément visé, en clair puis en sombre : contraste ≥ 4,5:1 et aucune violation axe grave. */
async function lisibleDansLesDeuxThemes(page: Page, ecran: string, selecteur: string, attendus: number): Promise<void> {
  for (const theme of ['light', 'dark'] as const) {
    await page.evaluate(`document.documentElement.setAttribute('data-theme', '${theme}')`);
    const mesures = await contrastes(page, selecteur);
    expect(mesures.length, `${ecran} (${theme}) : éléments mesurés`).toBeGreaterThanOrEqual(attendus);
    const faibles = mesures.filter((m) => m.ratio < 4.5);
    expect.soft(faibles, `${ecran} (${theme}) : contraste < 4,5:1`).toEqual([]);
    const axe = graves((await mesurerAccessibilite(page)).violations);
    expect.soft(axe, `${ecran} (${theme}) : violations axe graves\n${decrire(axe)}`).toEqual([]);
    if (theme === 'dark') await shot(page, `b1-${ecran.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}-sombre`);
  }
  await page.evaluate(`document.documentElement.setAttribute('data-theme', 'light')`);
}

async function fenetre(app: ElectronApplication, largeur: number, hauteur: number, zoom: number): Promise<void> {
  await app.evaluate(
    ({ BrowserWindow }, [l, h, z]) => {
      const win = BrowserWindow.getAllWindows().find((x) => x.isVisible()) ?? BrowserWindow.getAllWindows()[0];
      if (!win) return;
      win.setMinimumSize(200, 200);
      win.setContentSize(l as number, h as number);
      win.webContents.setZoomFactor(z as number);
    },
    [largeur, hauteur, zoom] as const,
  );
}

type Geometrie = { hauteur: number; visible: number; largeur: number; largeurVisible: number; defile: number; zone: number; zoneVisible: number };
const geometrie = (page: Page): Promise<Geometrie> =>
  page.evaluate(`(() => {
    const de = document.documentElement;
    window.scrollTo(0, 600);
    const defile = window.scrollY;
    window.scrollTo(0, 0);
    const zone = document.querySelector('main.content');
    return { hauteur: de.scrollHeight, visible: de.clientHeight, largeur: de.scrollWidth, largeurVisible: de.clientWidth, defile, zone: zone.scrollWidth, zoneVisible: zone.clientWidth };
  })()`);

test('B1 : menus et calendrier lisibles en sombre ; la page ne défile jamais, seule la zone de contenu défile', async () => {
  test.setTimeout(600_000);
  const s = sandbox();
  const { app, page } = await launch(s);

  await page.getByLabel('Nom de l’Espace de travail').fill('Espace B1');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Espace B1'));
  await page.getByLabel('Votre nom').fill('Camille Test');
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace B1');
  await rubrique(page, 'Projets');
  await nouveauProjet(page);
  await page.getByRole('radio', { name: /Méthode simple/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill('Projet B1');
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  await expect(page.getByRole('heading', { name: /Projet B1/ })).toBeVisible();

  // Trois éléments datés du mois affiché : un normal (aujourd'hui), un en retard (le 1er, sauf un 1er du mois), un terminé.
  const today = isoToday();
  const premier = `${today.slice(0, 8)}01`;
  const projets = await appelPont<{ id: string }[]>(page, 'projects.list', {});
  const projectId = projets[0]!.id;
  const creer = (title: string, echeance: string) => appelPont<{ id: string; rev: number }>(page, 'items.create', { projectId, typeKey: 'action', title, fields: { echeance } });
  await creer('Échéance normale', today);
  if (premier !== today) await creer('Échéance en retard', premier);
  let fini = await creer('Échéance terminée', today);
  for (let i = 0; i < 3; i += 1) {
    const tr = await appelPont<{ to: string; allowed: boolean }[]>(page, 'items.availableTransitions', { id: fini.id });
    const cible = tr.find((t) => t.allowed && /termin/.test(t.to)) ?? tr.find((t) => t.allowed && /cours/.test(t.to));
    if (!cible) break;
    await appelPont(page, 'items.transition', { id: fini.id, rev: fini.rev, to: cible.to });
    fini = await appelPont<{ id: string; rev: number }>(page, 'items.get', { id: fini.id });
    if (/termin/.test(cible.to)) break;
  }

  // ACC-N01 — calendrier : chaque étiquette d'élément (normale, en retard, terminée).
  await ongletProjet(page, 'Calendrier', { exact: true });
  await expect(page.locator('.calendar-chip.closed')).toHaveCount(1);
  if (premier !== today) await expect(page.locator('.calendar-chip.is-overdue')).toHaveCount(1);
  await lisibleDansLesDeuxThemes(page, 'Calendrier', '.calendar-chip', premier !== today ? 3 : 2);

  // ACC-N01 — menu « Autre élément… » (créer un autre type d'élément).
  const autre = page.getByRole('button', { name: 'Autre élément… : créer un autre type d’élément' });
  await autre.click();
  await expect(page.getByRole('menu')).toBeVisible();
  await lisibleDansLesDeuxThemes(page, 'Menu Autre', '[role="menu"] [role="menuitem"]', 5);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('menu')).toBeHidden();

  // ACC-N01 — Kanban : « Menu du tableau », puis « Menu » de la première colonne.
  await ongletProjet(page, 'Kanban', { exact: true });
  await page.getByTestId('kanban-board-menu').click();
  await expect(page.getByRole('menu')).toBeVisible();
  await lisibleDansLesDeuxThemes(page, 'Kanban menu du tableau', '[role="menu"] [role="menuitem"]', 3);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('menu')).toBeHidden();
  await page.getByRole('button', { name: /^Menu de la colonne/ }).first().click();
  await expect(page.getByRole('menu')).toBeVisible();
  await lisibleDansLesDeuxThemes(page, 'Kanban menu de colonne', '[role="menu"] [role="menuitem"]', 2);
  await page.keyboard.press('Escape');

  // UI-N01 — une réunion ouverte dans le projet, pour l'écran « Réunion ouverte ».
  await ongletProjet(page, 'Réunions', { exact: true });
  await page.getByRole('button', { name: 'Planifier une réunion' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Objet').fill('Comité de suivi');
  await dialog.getByRole('button', { name: 'Planifier' }).click();
  await expect(dialog).toBeHidden();

  const ECRANS: [string, () => Promise<void>][] = [
    ['Portefeuille', async () => { await partie(page, 'Portefeuille'); await rubrique(page, 'Vue d’ensemble'); }],
    ['RAID', async () => { await ouvrirProjet(page, 'Projet B1'); await ongletProjet(page, 'RAID', { exact: true }); }],
    ['Réunion ouverte', async () => {
      await ongletProjet(page, 'Réunions', { exact: true });
      const reunion = page.locator('.meetings-meeting[data-meeting-ref="R-1"]');
      if (!(await reunion.isVisible())) await page.locator('.meetings-row[data-item-ref="R-1"]').click();
      await expect(reunion).toBeVisible();
    }],
    ['Sauvegarde', async () => { await rubrique(page, 'Sauvegarde et restauration'); }],
  ];
  const TAILLES: [string, number, number, number][] = [
    ['1280x840', 1280, 840, 1],
    ['1366x768', 1366, 768, 1],
    ['960x600', 960, 600, 1],
    ['1920x1080', 1920, 1080, 1],
    ['zoom150', 1366, 768, 1.5],
  ];
  for (const [taille, l, h, z] of TAILLES) {
    await fenetre(app, l, h, z);
    await page.waitForTimeout(300); // attente voulue : taille accordée selon l'écran (1920×1080, zoom 150 %) : pas d'état sûr
    for (const [ecran, aller] of ECRANS) {
      await aller();
      await expect(page.locator('.spinner')).toHaveCount(0, { timeout: 15_000 });
      await page.waitForTimeout(200); // attente voulue : rendus qui suivent le chargement, sans signe commun aux écrans
      const g = await geometrie(page);
      const lieu = `${ecran} à ${taille}`;
      expect.soft(g.hauteur, `${lieu} : hauteur de la page`).toBeLessThanOrEqual(g.visible);
      expect.soft(g.largeur, `${lieu} : largeur de la page`).toBeLessThanOrEqual(g.largeurVisible);
      expect.soft(g.defile, `${lieu} : la page défile`).toBe(0);
      // Pas de barre horizontale dans la zone de contenu non plus : un tableau large défile dans son propre cadre.
      expect.soft(g.zone, `${lieu} : largeur de la zone de contenu`).toBeLessThanOrEqual(g.zoneVisible);
      if (taille === '960x600' && ecran === 'Portefeuille') await shot(page, 'b1-portefeuille-960x600');
    }
  }
  // La barre des parties reste en haut de la fenêtre.
  await expect.poll(() => page.getByRole('navigation', { name: 'Parties de l’application' }).evaluate((n) => Math.round(n.getBoundingClientRect().top))).toBeGreaterThanOrEqual(0);
  await app.close();
});
