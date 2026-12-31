/**
 * Accessibilité (audit du 21/12/2026), sur l'application assemblée : grand zoom (ERG-04, DSA-01, DSA-02), repères d'état et
 * couleurs forcées (DSA-03, DSA-04, DSA-12, DSA-15), titres (DSA-05), clavier (DSA-10, DSA-16, DSA-17, ERG-18), taille du texte
 * (DSA-23). Un zoom de 150, 200 ou 400 % d'une fenêtre de 1366 × 768 donne à la page 911 × 512, 683 × 384 ou 341 × 192 px :
 * l'essai donne ces tailles à la fenêtre, ce qui revient au même pour la mise en page.
 */
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { launch, sandbox } from './app';
import { decrire, graves, mesurerAccessibilite } from './helpers/accessibilite';
import { ouvrirProjet, partie, rubrique } from './helpers/espaces';
import { ongletProjet } from './helpers/onglets-projet';
import { ouvrirAffichage } from './helpers/affichage-planning';

const ZOOMS = { 100: [1366, 768], 150: [911, 512], 200: [683, 384], 400: [341, 192] } as const;
type Zoom = keyof typeof ZOOMS;

async function zoom(app: ElectronApplication, page: Page, z: Zoom): Promise<void> {
  const [l, h] = ZOOMS[z];
  await app.evaluate(
    ({ BrowserWindow }, [largeur, hauteur]) => {
      const win = BrowserWindow.getAllWindows().find((w) => w.isVisible())!;
      win.setMinimumSize(200, 150);
      win.setContentSize(largeur!, hauteur!);
    },
    [l, h],
  );
  await expect.poll(() => page.evaluate('innerWidth')).toBe(l);
}

/** Espace neuf, projet « Intranet » par phases avec huit actions (la première en retard) et un risque. */
async function preparer(): Promise<{ app: ElectronApplication; page: Page }> {
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’Espace de travail').fill('Audit');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Audit'));
  await page.getByLabel('Votre nom').fill('Claire');
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Audit');
  await page.evaluate(async () => {
    const b = (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs;
    const appel = async (methode: string, params: unknown) => {
      const r = await b.invoke(methode as never, params as never);
      if (!r.ok) throw new Error(`${methode} : ${r.error.message}`);
      return r.data as { id: string };
    };
    const projet = await appel('projects.create', { name: 'Intranet', methodKey: 'builtin.phases' });
    for (let n = 1; n <= 8; n++) {
      const fields = n === 1 ? { echeance: '2020-01-15' } : { debut: `2026-12-0${n}`, echeance: `2027-01-0${n}` };
      await appel('items.create', { projectId: projet.id, typeKey: 'action', title: `Action ${n}`, fields });
    }
    await appel('items.create', { projectId: projet.id, typeKey: 'risque', title: 'Retard du fournisseur', fields: { probabilite: 'possible', impact: 'fort' } });
  });
  await zoom(app, page, 100);
  await ouvrirProjet(page, 'Intranet');
  await expect(page.locator('.project-heading')).toBeVisible();
  return { app, page };
}

const haut = async (page: Page, selecteur: string): Promise<number> => (await page.locator(selecteur).first().boundingBox())!.y;
/** Style calculé du premier élément trouvé. L'élément est attendu : un onglet affiche son titre avant que ses lignes soient lues. */
const style = (page: Page, selecteur: string, propriete: string): Promise<string> =>
  page
    .locator(selecteur)
    .first()
    .evaluate((e, p) => (globalThis as unknown as { getComputedStyle(x: unknown): { getPropertyValue(n: string): string } }).getComputedStyle(e).getPropertyValue(p), propriete);

/** Nom de la commande qui a le focus (libellé, sinon texte). */
const ACTIF = `(() => { const e = document.activeElement; return (e.getAttribute('aria-label') || e.textContent || '').trim(); })()`;

test('grand zoom : rien ne dépasse, le contenu paraît sur le premier écran, le menu se replie et le choix est retenu', async () => {
  test.setTimeout(240_000);
  const { app, page } = await preparer();
  const menu = page.locator('.nav-toggle');

  for (const onglet of ['Tableau de bord', 'Kanban', 'Actions', 'Planning', 'RAID']) {
    await zoom(app, page, 100);
    await ongletProjet(page, onglet, { exact: true });
    for (const z of [150, 200, 400] as const) {
      await zoom(app, page, z);
      const larges = await page.evaluate(`['html', '.spaces-bar', 'main.content'].filter((s) => { const e = document.querySelector(s); return e.scrollWidth > e.clientWidth + 1; })`);
      expect(larges, `${onglet} à ${z} % : défilement de côté`).toEqual([]);
      if (z === 150) continue;
      const v = graves((await mesurerAccessibilite(page, [], ['target-size'])).violations);
      expect(v, `${onglet} à ${z} %\n${decrire(v)}`).toEqual([]);
    }
  }

  // D-1516 : les autres parties aussi (leur nom, plus long que « Projet », poussait la barre du haut), une rubrique à longs boutons et
  // un tableau de réglages. Une seule mesure par taille : rien ne défile de côté.
  const cote = () => page.evaluate(`['html', '.spaces-bar', 'main.content'].filter((s) => { const e = document.querySelector(s); return e.scrollWidth > e.clientWidth + 1; })`);
  const ailleurs: [string, () => Promise<void>][] = [
    ['Étapes et jalons', () => ongletProjet(page, 'Étapes et jalons', { exact: true })],
    ['Ma journée', () => partie(page, 'Ma journée')],
    ['Portefeuille', () => partie(page, 'Portefeuille')],
    ['Studio', () => partie(page, 'Studio')],
    ['Paramètres', () => partie(page, 'Paramètres')],
    ['Services d’IA', () => rubrique(page, 'Services d’IA')],
  ];
  for (const [nom, ouvrir] of ailleurs) {
    await zoom(app, page, 100);
    await ouvrir();
    for (const z of [200, 400] as const) {
      await zoom(app, page, z);
      expect(await cote(), `${nom} à ${z} % : défilement de côté`).toEqual([]);
    }
    // Même avec cent rappels, le bouton ne recouvre pas celui d'à côté.
    const place = await page.evaluate(`(() => { const b = document.querySelector('.reminders-button'), n = b.querySelector('.reminders-count') ?? b.appendChild(Object.assign(document.createElement('span'), { className: 'reminders-count' })), avant = n.textContent; n.textContent = '143'; const g = b.getBoundingClientRect().left - Math.max(...[...document.querySelectorAll('.spaces-bar button')].filter((x) => x !== b && x.checkVisibility()).map((x) => x.getBoundingClientRect().right)); if (avant) n.textContent = avant; else n.remove(); return g; })()`);
    expect(place, `${nom} : « Rappels » recouvre un bouton`).toBeGreaterThanOrEqual(0);
    // Le mot « Rappels » n'est plus écrit à 400 % : il reste lu.
    await expect(page.getByTestId('reminders-button'), nom).toHaveAccessibleName(/^Rappels/);
  }
  await zoom(app, page, 100);
  await partie(page, 'Projet');

  // DSA-02 : à 200 %, la première carte est entière sur le premier écran (403 px et 302 px avant correction).
  await zoom(app, page, 100);
  await ongletProjet(page, 'Tableau de bord', { exact: true });
  await zoom(app, page, 200);
  expect(await haut(page, '.cockpit-card:not([hidden])')).toBeLessThan(260);
  await zoom(app, page, 100);
  await ongletProjet(page, 'Kanban', { exact: true });
  await expect(menu).toHaveAttribute('aria-expanded', 'true');
  await zoom(app, page, 200);
  const carte = (await page.locator('.kanban-card').first().boundingBox())!;
  expect(carte.y + carte.height).toBeLessThan(384);
  // Les outils repliés restent à un clic ; « Exporter… » est à côté du titre (D-1286).
  const outils = page.getByTestId('view-tools');
  await expect(outils.getByRole('button', { name: 'Affichage' })).toBeHidden();
  await outils.getByRole('button', { name: 'Outils' }).click();
  await expect(outils.getByRole('button', { name: 'Affichage' })).toBeVisible();
  await expect(page.locator('.page-export').getByRole('button', { name: 'Exporter…' })).toBeVisible();

  // DSA-01 : à 400 %, les cinq parties sont sous un bouton qui porte le nom de la partie ouverte.
  await zoom(app, page, 400);
  const parties = page.locator('.spaces-toggle');
  await expect(parties).toHaveAccessibleName('Projet : changer de partie');
  await parties.click();
  await expect(page.locator('.space-tab')).toHaveCount(5);
  for (const b of await page.locator('.space-tab').all()) await expect(b).toBeVisible();
  await page.locator('.space-tab').first().focus();
  await page.keyboard.press('Escape');
  await expect(page.locator('.space-tab').first()).toBeHidden();
  await expect(parties).toBeFocused();
  await partie(page, 'Studio');
  await expect(parties).toHaveAccessibleName('Studio : changer de partie');
  await partie(page, 'Projet');

  // ERG-04 : à 150 %, le menu est replié de lui-même ; trois colonnes entières du Kanban sont visibles.
  await zoom(app, page, 150);
  await expect(menu).toHaveAttribute('aria-expanded', 'false');
  await expect(page.locator('.sidebar')).toBeHidden();
  // Le menu vient de se replier : les colonnes prennent sa place au rendu suivant.
  await expect.poll(() => page.evaluate(`[...document.querySelectorAll('.kanban-cards')].filter((c) => c.getBoundingClientRect().right <= innerWidth).length`)).toBeGreaterThanOrEqual(3);
  // Le clavier était dans le menu quand il se replie : il passe au bouton « Menu », jamais perdu.
  await zoom(app, page, 100);
  // La page connaît sa nouvelle largeur avant que le menu ne reparaisse : tant qu'il est caché, il ne prend pas le focus.
  const courante = page.locator('.sidebar [data-tab][aria-current="page"]');
  await expect(courante).toBeVisible();
  await courante.focus();
  await expect(courante).toBeFocused();
  await zoom(app, page, 150);
  await expect(menu).toBeFocused();
  // Masqué en grande fenêtre par la personne : le choix tient après un nouveau chargement, sans toucher à l'autre taille.
  await zoom(app, page, 100);
  await expect(menu).toHaveAttribute('aria-expanded', 'true');
  await menu.click();
  await expect(page.locator('.sidebar')).toBeHidden();
  await page.reload();
  await expect(menu).toHaveAttribute('aria-expanded', 'false');
  await menu.click();
  await expect(page.locator('.sidebar')).toBeVisible();
  await app.close();
});

test('repères d’état, titres, couleurs forcées et taille du texte', async () => {
  test.setTimeout(180_000);
  const { app, page } = await preparer();

  // DSA-05 : la rubrique est dite dans le titre de la fenêtre et dans la page, puis annoncée.
  for (const onglet of ['Kanban', 'Actions', 'Planning']) {
    await ongletProjet(page, onglet, { exact: true });
    await expect(page).toHaveTitle(`${onglet} — Intranet — Audit — Project OS`);
    await expect(page.getByTestId('project-tab-title')).toHaveText(onglet);
    await expect(page.getByTestId('project-tab-announce')).toContainText(onglet);
  }
  await expect(page.locator('main h1:visible')).toHaveCount(1);

  // DSA-03 : trait de la rubrique, soulignement de la partie, coche et bordure d'un filtre enfoncé.
  expect(await style(page, '.nav-sub.active, .nav-item.active', 'box-shadow')).toContain('3px 0px 0px');
  // D-513 (Frise) : dans la barre de gauche, la partie ouverte porte le même trait que la rubrique ; en haut, elle est soulignée.
  expect(await style(page, '.space-tab.active', 'box-shadow')).toContain('3px 0px 0px');
  await ongletProjet(page, 'Calendrier', { exact: true });
  // Choix entre des vues (D-646) : le choix en cours est cerclé et plus gras, les autres n'ont pas de bord.
  await expect(page.locator('.view-choice > [aria-pressed="true"]').first()).toBeVisible();
  expect(await style(page, '.view-choice > [aria-pressed="true"]', 'border-top-color')).not.toContain(', 0)');
  expect(await style(page, '.view-choice > [aria-pressed="false"]', 'border-top-color')).toContain(', 0)');
  expect(Number(await style(page, '.view-choice > [aria-pressed="true"]', 'font-weight'))).toBeGreaterThan(Number(await style(page, '.view-choice > [aria-pressed="false"]', 'font-weight')));
  await ongletProjet(page, 'RAID', { exact: true });
  await expect(page.getByRole('group', { name: 'Légende des niveaux' })).toHaveCount(1);

  // DSA-04 : un lien d'action est souligné au repos, pas le titre d'un élément dans une liste.
  expect(await style(page, '.sidebar-link', 'text-decoration-line')).toBe('underline');
  await ongletProjet(page, 'Actions', { exact: true });
  expect(await style(page, '.table .link-button', 'text-decoration-line')).toBe('none');

  // DSA-15 : choix du Planning d'au moins 32 px de haut.
  await ongletProjet(page, 'Planning', { exact: true });
  await ouvrirAffichage(page);
  for (const r of await page.locator('.timeline-radio, .gantt-switch-option').all()) expect((await r.boundingBox())!.height).toBeGreaterThanOrEqual(32);

  // DSA-12 : couleurs forcées. Barre d'avancement remplie, retard marqué par une vraie bordure, liens soulignés.
  await page.emulateMedia({ forcedColors: 'active' });
  await ongletProjet(page, 'Kanban', { exact: true });
  expect(await style(page, '.kanban-card.is-overdue', 'border-left-width')).toBe('5px');
  const barre = await page.evaluate(`(() => { const p = document.createElement('div'); p.className = 'progress'; p.innerHTML = '<div class="progress-bar" style="width:40%"></div>'; document.querySelector('main').append(p); const c = getComputedStyle(p.firstChild).backgroundColor; const fond = getComputedStyle(p).backgroundColor; p.remove(); return [c, fond]; })()`);
  expect((barre as string[])[0]).not.toBe((barre as string[])[1]);
  await page.emulateMedia({ forcedColors: 'none' });

  // DSA-23 : la taille choisie s'applique tout de suite et tient après un nouveau chargement.
  await rubrique(page, 'Apparence');
  expect(await style(page, 'html', 'font-size')).toBe('14px');
  await page.getByRole('radio', { name: 'Très grande' }).check();
  expect(await style(page, 'html', 'font-size')).toBe('18px');
  await page.reload();
  await expect.poll(() => style(page, 'html', 'font-size')).toBe('18px');
  await ouvrirProjet(page, 'Intranet');
  for (const onglet of ['Tableau de bord', 'Kanban', 'Planning']) {
    await ongletProjet(page, onglet, { exact: true });
    expect(await page.evaluate(`(() => { const c = document.querySelector('main.content'); return c.scrollWidth - c.clientWidth; })()`), onglet).toBeLessThanOrEqual(1);
  }
  await app.close();
});

test('clavier : ordre de la barre du haut, un arrêt par colonne de cartes, Gantt nommé, raccourcis', async () => {
  test.setTimeout(180_000);
  const { app, page } = await preparer();

  // DSA-16 : « Rappels » suit « Rechercher ou demander », avant le menu de gauche.
  await page.getByRole('button', { name: 'Rechercher ou demander', exact: true }).focus();
  await page.keyboard.press('Tab');
  expect(await page.evaluate(ACTIF)).toMatch(/^Rappels/);

  // DSA-17 : sept cartes, un seul arrêt ; les flèches passent d'une carte à l'autre, Alt + flèche déplace encore.
  await ongletProjet(page, 'Kanban', { exact: true });
  const ouvrir = page.locator('.kanban-card-open');
  const tabulables = page.locator('.kanban-card-open:not([tabindex="-1"])');
  await expect.poll(() => ouvrir.count()).toBeGreaterThan(5);
  const groupes = await page.locator('.kanban-cards:has(.kanban-card)').count();
  await expect(tabulables).toHaveCount(groupes);
  await tabulables.first().focus();
  const titres = await ouvrir.locator('.kanban-card-title').allTextContents();
  await page.keyboard.press('ArrowDown');
  await expect(ouvrir.nth(1)).toBeFocused();
  await expect(tabulables).toHaveCount(groupes);
  await page.keyboard.press('Alt+ArrowUp');
  await expect.poll(() => ouvrir.locator('.kanban-card-title').allTextContents()).toEqual([titres[1], titres[0], ...titres.slice(2)]);
  await expect(ouvrir.nth(0)).toBeFocused();

  // Ctrl + S dans une fiche qui s'enregistre seule (D-478) : dit, sans rien faire.
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('item-save-state')).toBeVisible();
  await page.keyboard.press('Control+s');
  await expect(page.getByText('Cette fiche s’enregistre toute seule.')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('item-save-state')).toHaveCount(0);

  // DSA-10 : l'arrêt dans le diagramme a un rôle, un nom et un contour ; un lien mène à la liste.
  await ongletProjet(page, 'Planning', { exact: true });
  await page.getByRole('radio', { name: 'Gantt' }).check();
  await expect(page.getByTestId('gantt-chart')).toBeVisible();
  const evitement = page.getByRole('button', { name: 'Aller à la liste des éléments du planning' });
  await evitement.focus();
  await expect(evitement).toBeInViewport();
  await page.keyboard.press('Tab');
  // D-555 : le tableau du planning vient d'abord, puis le diagramme.
  await expect(page.getByTestId('plan-table').locator(':focus')).toHaveCount(1);
  const zone = page.getByRole('group', { name: /^Dates du diagramme/ });
  await page.getByTestId('plan-table').getByRole('button').last().focus();
  // Poignée de largeur, puis diagramme.
  await page.keyboard.press('Tab');
  await expect(page.getByRole('separator', { name: 'Largeur du tableau du planning' })).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(zone).toBeFocused();
  expect(await page.evaluate('getComputedStyle(document.activeElement).outlineStyle')).toBe('solid');
  await evitement.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('gantt-table')).toBeFocused();

  // ERG-18 : Ctrl + S enregistre la fiche en cours de saisie ; jamais une décision, même le curseur dans son formulaire.
  await ongletProjet(page, 'Fiche projet', { exact: true });
  await page.locator('#ps-desc').fill('Refaire l’intranet');
  await page.keyboard.press('Control+s');
  await expect(page.getByTestId('sheet-save-state')).toHaveText('Toutes les modifications sont enregistrées');
  await page.evaluate(`(() => { const f = document.createElement('form'); f.id = 'essai-decision'; f.innerHTML = '<input id="essai-note"><button type="submit" class="btn btn-primary">Enregistrer la décision</button>'; f.addEventListener('submit', (e) => { e.preventDefault(); f.dataset.parti = 'oui'; }); document.querySelector('main').prepend(f); document.getElementById('essai-note').focus(); })()`);
  await page.keyboard.press('Control+s');
  await expect(page.getByText('Ctrl + S ne sert pas ici : utilisez les boutons de l’écran.').last()).toBeVisible();
  expect(await page.evaluate(`document.getElementById('essai-decision').dataset.parti ?? 'non'`)).toBe('non');
  await page.evaluate(`document.getElementById('essai-decision').remove()`);

  // ERG-18 : Ctrl + 1 à 5, Ctrl + N.
  // D-601 : la liste des raccourcis par-dessus l'écran, puis un espace du projet par son rang.
  await page.keyboard.press('Control+/');
  const raccourcis = page.getByRole('dialog', { name: 'Raccourcis clavier' });
  await raccourcis.getByLabel('Rechercher un raccourci').fill('enregistrer');
  await expect(raccourcis.getByRole('rowheader', { name: 'Ctrl + S' })).toBeVisible();
  await expect(raccourcis.getByRole('rowheader', { name: 'Ctrl + K' })).toHaveCount(0);
  if (process.env.D600_CAPTURES) await page.screenshot({ path: join(process.env.D600_CAPTURES, 'raccourcis.png') });
  await page.keyboard.press('Escape');
  await expect(raccourcis).toHaveCount(0);
  const deuxieme = page.locator('.project-spaces button[data-espace]').nth(1);
  await page.keyboard.press('Control+Shift+Digit2');
  await expect(deuxieme).toHaveAttribute('aria-current', /page|true/);
  await page.keyboard.press('Control+Digit2');
  await expect(page.locator('.space-tab[aria-current="true"]')).toHaveText('Portefeuille');
  await rubrique(page, 'Projets');
  await page.keyboard.press('Control+n');
  await expect(page.getByRole('dialog', { name: /Nouveau projet/ })).toBeVisible();
  // Une fenêtre ouverte garde la main.
  await page.keyboard.press('Control+Digit1');
  await expect(page.getByRole('dialog', { name: /Nouveau projet/ })).toBeVisible();
  await expect(page.locator('.space-tab[aria-current="true"]')).toHaveText('Portefeuille');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await rubrique(page, 'Aide');
  await page.keyboard.press('Control+s');
  await expect(page.getByText('Ctrl + S ne sert pas ici : utilisez les boutons de l’écran.').last()).toBeVisible();
  await page.getByRole('tab', { name: 'Raccourcis' }).click();
  await expect(page.getByTestId('help-shortcuts').getByRole('rowheader', { name: 'Ctrl + N', exact: true })).toBeVisible();

  // DSA-17 : dans la galerie des méthodes, une carte par section dans l'ordre de tabulation.
  await rubrique(page, 'Méthodes');
  await expect(page.locator('.studio-gallery-card').first()).toBeVisible();
  const sections = await page.locator('.studio-gallery-cards').count();
  const cartes = await page.evaluate(`[...document.querySelectorAll('.studio-gallery-card')].filter((c) => c.querySelector('button:not([tabindex="-1"])')).length`);
  expect(cartes).toBe(sections);
  await app.close();
});
