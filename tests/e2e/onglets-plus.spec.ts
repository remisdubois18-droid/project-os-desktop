/**
 * ONGLETS-PLUS, étape 2 (D-260), sur l'application assemblée — barre d'onglets du projet sur une ligne, menu « Plus ».
 * Vérifié : à 1280×813 et 1008×663, thème clair et sombre, puis zoom 125 % à 1280 : la liste tient sur une ligne, chaque
 * onglet est soit visible (entier dans la liste), soit dans « Plus », rien n'est perdu ; l'onglet choisi dans « Plus »
 * devient visible et actif, et celui qu'il déplace est dans le menu. Clavier (UI-04, W3C APG) : flèches, Origine, Fin dans
 * la liste sans en sortir, Tab vers « Plus », Entrée / Espace / Bas ouvrent, Haut / Bas / Origine / Fin circulent, Échap
 * ferme et rend le focus, un choix met le focus sur l'onglet ouvert, la garde « saisie non enregistrée » (UI-02) annulée
 * le laisse sur « Plus ». Liens directs : encart du tableau de bord (`showTab('reports')`), `tab:meetings` depuis la page
 * des réunions (`initialTab`) vers un onglet rangé, mémoire UI-10 d'un onglet rangé.
 *
 * Règle d'essai (D-261) : l'onglet s'ouvre et la liste se lit par l'aide commune (`ongletProjet`, `ongletsProjet`).
 * Les mesures de place, le clavier et le menu lisent la barre par ses classes propres (`.tab-bar-list`, bouton
 * `tab-bar-more`) : c'est la barre elle-même qui est essayée ici.
 * Captures : `test-results/screens/onglets-plus-*`.
 */
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { isoToday, launch, sandbox, shot } from './app';
import { ongletProjet, ongletsProjet } from './helpers/onglets-projet';

async function api<T>(page: Page, method: string, params: unknown): Promise<T> {
  return page.evaluate(
    async ([m, p]) => {
      const r = await (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs.invoke(m as never, p as never);
      if (!r.ok) throw new Error(r.error.message);
      return r.data as T;
    },
    [method, params] as const,
  );
}

/** Onglets de la méthode simple avec tous ses modules, dans l'ordre des familles (« Schémas » dans Documents, D-260). */
const TOUS = [
  { famille: 'Synthèse', onglets: ['Tableau de bord'] },
  { famille: 'Travail', onglets: ['Actions', 'Kanban', 'Planning', 'Calendrier', 'Mises en production'] }, // D-317 : « Décisions » remplacée par le registre ; D-335 : vue « Mises en production »
  { famille: 'Pilotage', onglets: ['Points d’avancement', 'RAID', 'Parties prenantes', 'Registre des décisions', 'Dépendances', 'Sondages'] }, // « Risques » fusionné dans « RAID » (audit US-020, D-321) ; D-352 : « Parties prenantes »
  { famille: 'Réunions', onglets: ['Réunions', 'Registre des réunions'] },
  { famille: 'Documents', onglets: ['Documents', 'Schémas'] },
  { famille: 'Projet', onglets: ['Fiche projet', 'Historique', 'Éléments supprimés', 'Imports'] },
  { famille: 'Suivi', onglets: ['Communications'] },
];
const NOMS = TOUS.flatMap((f) => f.onglets);

const liste = (page: Page) => page.locator('.tab-bar-list');
const visibles = (page: Page) => liste(page).locator(':scope > button');
/** Onglet ouvert de la liste (la règle le garde toujours visible, priorité 1). */
const ouvert = (page: Page) => liste(page).locator(':scope > button[aria-selected="true"]');
const plus = (page: Page) => page.getByTestId('tab-bar-more');
const menu = (page: Page) => page.getByRole('menu');
const CONFIRM = (page: Page) => page.getByRole('dialog', { name: 'Quitter sans enregistrer ?' });

async function nomsVisibles(page: Page): Promise<string[]> {
  return (await visibles(page).allTextContents()).map((t) => t.trim());
}

/** Entrées du menu « Plus », lues en l'ouvrant puis en le refermant (Échap). */
async function nomsRanges(page: Page): Promise<string[]> {
  if ((await plus(page).count()) === 0) return [];
  await plus(page).click();
  await expect(menu(page)).toBeVisible();
  const noms = (await menu(page).getByRole('menuitem').allTextContents()).map((t) => t.trim());
  await page.keyboard.press('Escape');
  await expect(menu(page)).toHaveCount(0);
  return noms;
}

/** La barre a fini de se ranger : le nombre annoncé par « Plus » et le nombre d'onglets visibles font le total. */
async function attendreRangement(page: Page): Promise<void> {
  await expect
    .poll(async () => {
      const n = await visibles(page).count();
      const label = (await plus(page).count()) > 0 ? ((await plus(page).getAttribute('aria-label')) ?? '') : '';
      return n + Number(/^Plus \((\d+)\)/.exec(label)?.[1] ?? 0);
    })
    .toBe(NOMS.length);
}

/** Une ligne : hauteur de la liste au plus celle d'un onglet + 4 px ; chaque onglet visible entier dans la liste, sur la même ligne. */
async function verifierUneLigne(page: Page, cas: string): Promise<void> {
  const boite = (await liste(page).boundingBox())!;
  const onglet = (await ouvert(page).boundingBox())!;
  expect(boite.height, `${cas} : hauteur de la liste`).toBeLessThanOrEqual(onglet.height + 4);
  for (const b of await visibles(page).evaluateAll((els) => els.map((e) => (e as unknown as { getBoundingClientRect(): { left: number; right: number; top: number } }).getBoundingClientRect()).map((r) => ({ left: r.left, right: r.right, top: r.top })))) {
    expect(b.right, `${cas} : onglet coupé au bout de la liste`).toBeLessThanOrEqual(boite.x + boite.width + 0.5);
    expect(Math.abs(b.top - onglet.y), `${cas} : onglet sur une autre ligne`).toBeLessThanOrEqual(1);
  }
  // Le bouton « Plus » est sur la même ligne que la liste et dans la fenêtre.
  if ((await plus(page).count()) > 0) {
    const p = (await plus(page).boundingBox())!;
    const largeur = await page.evaluate(() => (globalThis as unknown as { innerWidth: number }).innerWidth);
    expect(p.x + p.width, `${cas} : « Plus » dans la fenêtre`).toBeLessThanOrEqual(largeur);
    expect(p.y, `${cas} : « Plus » sur la ligne`).toBeLessThan(boite.y + boite.height);
  }
}

/** Chaque onglet est soit visible, soit dans « Plus », une seule fois ; l'aide commune rend la liste complète. */
async function verifierRienPerdu(page: Page, cas: string): Promise<{ vus: string[]; ranges: string[] }> {
  const vus = await nomsVisibles(page);
  const ranges = await nomsRanges(page);
  expect([...vus, ...ranges].sort(), `${cas} : barre + Plus`).toEqual([...NOMS].sort());
  expect(await ongletsProjet(page), `${cas} : aide commune`).toEqual(TOUS);
  return { vus, ranges };
}

async function theme(page: Page, t: 'light' | 'dark'): Promise<void> {
  await page.evaluate((v) => (globalThis as unknown as { document: { documentElement: { setAttribute(n: string, v: string): void } } }).document.documentElement.setAttribute('data-theme', v), t);
}

async function zoom(app: ElectronApplication, z: number): Promise<void> {
  await app.evaluate(({ BrowserWindow }, f) => BrowserWindow.getAllWindows()[0]!.webContents.setZoomFactor(f), z);
}

async function demarrer(nom: string) {
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’espace').fill(nom);
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, nom));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await page.getByRole('button', { name: 'Nouveau projet' }).click();
  const wizard = page.getByRole('dialog', { name: /Nouveau projet/ });
  await wizard.getByRole('button', { name: 'Continuer' }).click();
  await wizard.getByLabel('Nom du projet').fill('Projet barre');
  await wizard.getByRole('button', { name: 'Créer le projet' }).click();
  await expect(page.getByRole('heading', { name: /Projet barre/ })).toBeVisible();
  return { app, page };
}

test('barre sur une ligne à 1280 et 1008, clair et sombre, zoom 125 % : rien de perdu, l’onglet choisi dans « Plus » devient visible', async () => {
  test.setTimeout(240_000);
  const { app, page } = await demarrer('Barre');
  for (const [largeur, hauteur] of [
    [1280, 813],
    [1008, 663],
  ] as const) {
    await page.setViewportSize({ width: largeur, height: hauteur });
    for (const t of ['light', 'dark'] as const) {
      const cas = `${largeur}×${hauteur} ${t === 'light' ? 'clair' : 'sombre'}`;
      await theme(page, t);
      await ongletProjet(page, 'Tableau de bord', { exact: true });
      await attendreRangement(page);
      await verifierUneLigne(page, cas);
      const { vus, ranges } = await verifierRienPerdu(page, cas);
      expect(ranges.length, `${cas} : la méthode simple ne tient pas sans « Plus »`).toBeGreaterThan(0);
      // Priorité (Q3) : Tableau de bord et les vues de travail d'abord.
      expect(vus.slice(0, 2), cas).toEqual(['Tableau de bord', 'Actions']);
      await shot(page, `onglets-plus-${largeur}-${t === 'light' ? 'clair' : 'sombre'}`, { hideNotifications: true });

      // L'onglet choisi dans « Plus » devient visible et actif ; s'il en déplace un autre, celui-ci est dans le menu.
      const choisi = ranges[ranges.length - 1]!;
      await ongletProjet(page, choisi, { exact: true });
      await attendreRangement(page);
      await expect(ouvert(page)).toHaveText(choisi);
      await verifierUneLigne(page, `${cas}, ${choisi} ouvert`);
      const apres = await verifierRienPerdu(page, `${cas}, ${choisi} ouvert`);
      expect(apres.vus).toContain(choisi);
      expect(apres.ranges).not.toContain(choisi);
      const deplaces = vus.filter((n) => !apres.vus.includes(n));
      for (const d of deplaces) expect(apres.ranges, `${cas} : ${d} déplacé dans « Plus »`).toContain(d);
      expect(deplaces.length, `${cas} : la ligne était pleine, un onglet a cédé sa place`).toBeGreaterThan(0);
    }
  }

  // Zoom 125 % à 1280 : la même promesse.
  await page.setViewportSize({ width: 1280, height: 813 });
  await theme(page, 'light');
  await zoom(app, 1.25);
  await ongletProjet(page, 'Tableau de bord', { exact: true });
  await attendreRangement(page);
  await verifierUneLigne(page, '1280 zoom 125 %');
  await verifierRienPerdu(page, '1280 zoom 125 %');
  await shot(page, 'onglets-plus-1280-zoom-125', { hideNotifications: true });
  await zoom(app, 1);
  await app.close();
});

test('clavier : flèches dans la liste, Tab vers « Plus », menu au clavier, focus après un choix et après la garde UI-02 annulée', async () => {
  test.setTimeout(180_000);
  const { app, page } = await demarrer('Clavier');
  await page.setViewportSize({ width: 1280, height: 813 });
  await ongletProjet(page, 'Tableau de bord', { exact: true });
  await attendreRangement(page);
  const vus = await nomsVisibles(page);
  const premier = visibles(page).first();
  const dernier = visibles(page).last();

  // Liste : Fin, Origine, flèches qui bouclent sans sortir de la liste (activation manuelle).
  await ouvert(page).focus();
  await page.keyboard.press('End');
  await expect(dernier).toBeFocused();
  await expect(dernier).toHaveText(vus[vus.length - 1]!);
  await page.keyboard.press('ArrowRight');
  await expect(premier).toBeFocused();
  await page.keyboard.press('ArrowLeft');
  await expect(dernier).toBeFocused();
  await page.keyboard.press('Home');
  await expect(premier).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await expect(visibles(page).nth(1)).toBeFocused();
  await expect(ouvert(page)).toHaveText('Tableau de bord'); // le focus a bougé, rien n'est activé
  // Tab : de la liste au bouton « Plus » (un seul arrêt dans la liste).
  await page.keyboard.press('Tab');
  await expect(plus(page)).toBeFocused();
  await expect(plus(page)).toHaveAccessibleName(/^Plus \(\d+\) : onglets rangés$/);
  await expect(plus(page)).toHaveText(/^Plus \(\d+\) ▾$/);

  // Menu : Entrée ouvre sur la première entrée ; Bas, Haut, Fin, Origine circulent ; Échap ferme et rend le focus.
  await page.keyboard.press('Enter');
  const entrees = menu(page).getByRole('menuitem');
  const n = await entrees.count();
  expect(n).toBeGreaterThan(1);
  await expect(entrees.first()).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(entrees.nth(1)).toBeFocused();
  await page.keyboard.press('ArrowUp');
  await expect(entrees.first()).toBeFocused();
  await page.keyboard.press('End');
  await expect(entrees.nth(n - 1)).toBeFocused();
  await page.keyboard.press('Home');
  await expect(entrees.first()).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(menu(page)).toHaveCount(0);
  await expect(plus(page)).toBeFocused();
  // Espace et Bas ouvrent aussi.
  await page.keyboard.press(' ');
  await expect(entrees.first()).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(plus(page)).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(entrees.first()).toBeFocused();

  // Un choix au clavier : l'onglet s'ouvre, visible, et prend le focus.
  const choisi = (await entrees.first().textContent())!.trim();
  await page.keyboard.press('Enter');
  await expect(ouvert(page)).toHaveText(choisi);
  await expect(ouvert(page)).toBeFocused();

  // Garde UI-02 : fiche projet modifiée, choix dans « Plus » → fenêtre ; « Continuer la saisie » → focus sur « Plus ».
  await ongletProjet(page, 'Fiche projet', { exact: true });
  await page.getByLabel('Nom du projet').fill('Projet barre modifié');
  await expect(page.getByText('Modifications non enregistrées')).toBeVisible();
  await attendreRangement(page);
  await plus(page).focus();
  await page.keyboard.press('Enter');
  const garde = (await entrees.first().textContent())!.trim();
  await page.keyboard.press('Enter');
  await expect(CONFIRM(page)).toBeVisible();
  await CONFIRM(page).getByRole('button', { name: 'Continuer la saisie' }).click();
  await expect(CONFIRM(page)).toBeHidden();
  await expect(ouvert(page)).toHaveText('Fiche projet');
  await expect(page.getByLabel('Nom du projet')).toHaveValue('Projet barre modifié');
  await expect(plus(page)).toBeFocused();
  // Puis on accepte de quitter : l'onglet choisi s'ouvre et prend le focus.
  await page.keyboard.press('Enter');
  await expect(entrees.first()).toHaveText(garde);
  await page.keyboard.press('Enter');
  await CONFIRM(page).getByRole('button', { name: 'Quitter sans enregistrer' }).click();
  await expect(ouvert(page)).toHaveText(garde);
  await expect(ouvert(page)).toBeFocused();
  await app.close();
});

test('M1 (D-267) : un choix dans « Plus » arrêté par la garde UI-02 ne rend pas le focus à l’onglet le jour où il s’ouvre autrement', async () => {
  test.setTimeout(180_000);
  const { app, page } = await demarrer('FocusEnAttente');
  await page.setViewportSize({ width: 1008, height: 663 });
  await ongletProjet(page, 'Fiche projet', { exact: true });
  await page.getByLabel('Nom du projet').fill('Projet barre modifié');
  await expect(page.getByText('Modifications non enregistrées')).toBeVisible();
  await attendreRangement(page);
  // Choix dans « Plus » ; la garde s'ouvre ; « Continuer la saisie » : le choix n'a pas abouti.
  await plus(page).focus();
  await page.keyboard.press('Enter');
  const entree = menu(page).getByRole('menuitem').first();
  const nom = (await entree.textContent())!.trim();
  await page.keyboard.press('Enter');
  await CONFIRM(page).getByRole('button', { name: 'Continuer la saisie' }).click();
  await expect(plus(page)).toBeFocused();
  // L'onglet devient visible (fenêtre élargie), puis actif par un autre chemin que le menu : clic sans prise de focus.
  await page.setViewportSize({ width: 1920, height: 1080 });
  const onglet = visibles(page).filter({ hasText: new RegExp(`^${nom}$`) });
  await expect(onglet).toBeVisible();
  await onglet.dispatchEvent('click');
  await CONFIRM(page).getByRole('button', { name: 'Quitter sans enregistrer' }).click();
  await expect(onglet).toHaveAttribute('aria-selected', 'true');
  // Le choix ancien ne doit pas faire sauter le focus sur lui.
  await expect(onglet).not.toBeFocused();
  await app.close();
});

test('liens directs vers un onglet rangé : encart du tableau de bord, réunion depuis la page des réunions, mémoire de session', async () => {
  test.setTimeout(180_000);
  const { app, page } = await demarrer('Liens');
  await page.setViewportSize({ width: 1008, height: 663 });
  const projets = await api<{ id: string; name: string }[]>(page, 'projects.list', {});
  const projet = projets.find((p) => p.name === 'Projet barre')!;
  await api(page, 'meetings.schedule', { projectId: projet.id, typeKey: 'reunion', title: 'Comité de suivi', date: isoToday() });

  // Encart « Points d'avancement » du tableau de bord (`ctx.showTab('reports')`) : onglet rangé, ouvert et visible.
  await ongletProjet(page, 'Tableau de bord', { exact: true });
  await attendreRangement(page);
  expect(await nomsRanges(page)).toContain('Points d’avancement');
  await page.locator('.tab-panel').getByRole('button', { name: 'Points d’avancement', exact: true }).click();
  await expect(ouvert(page)).toHaveText('Points d’avancement');
  await attendreRangement(page);
  expect(await nomsRanges(page)).not.toContain('Points d’avancement');

  // `tab:meetings` depuis la page de toutes les réunions (lien → `initialTab`) : « Réunions » rangé à cette largeur, ouvert.
  await ongletProjet(page, 'Communications', { exact: true });
  await attendreRangement(page);
  const avantLien = await nomsRanges(page);
  expect(avantLien, 'Réunions est rangé à 1008 quand un onglet moins prioritaire est ouvert').toContain('Réunions');
  const nav = page.getByRole('navigation', { name: 'Navigation de l’espace' });
  await nav.getByRole('button', { name: 'Réunions', exact: true }).click();
  await page.getByTestId('meetings-all').getByRole('button', { name: /Comité de suivi/ }).click();
  await expect(ouvert(page)).toHaveText('Réunions');
  await attendreRangement(page);
  expect(await nomsVisibles(page)).toContain('Réunions');

  // Mémoire UI-10 : un onglet rangé ouvert, on quitte le projet puis on y revient : il est rendu, visible et actif.
  await ongletProjet(page, 'Communications', { exact: true });
  await page.getByRole('button', { name: 'Projets', exact: true }).click();
  await page.getByRole('button', { name: /Projet barre/ }).first().click();
  await expect(ouvert(page)).toHaveText('Communications');
  await attendreRangement(page);
  expect(await nomsVisibles(page)).toContain('Communications');
  await app.close();
});
