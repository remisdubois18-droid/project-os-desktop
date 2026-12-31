/**
 * Écrans du quotidien (lot C5 de l'audit du 2026-12-16 : UX-N03, UX-N04, UX-N05, UX-N06, UX-N07, UX-N08, UX-N10, UI-N04),
 * mesurés à 1366×768 sur un projet de la Méthode par phases peuplé :
 * - accueil : règle des 12 caractères visible avant saisie, erreurs rattachées à leur champ et
 *   effacées dès la saisie, « Afficher le mot de passe » ; au relancement, l'espace récent passe avant la création ;
 * - tableau de bord : retards, blocages, prochain jalon et décisions visibles sans défiler ;
 * - planning : le Gantt et la Frise s'ouvrent sur aujourd'hui, bouton « Aujourd'hui » ;
 * - Kanban : au moins cinq cartes entières visibles dans une colonne ;
 * - création : l'élément créé est dans la partie visible et surligné ; le bouton principal suit la rubrique (« + Risque » dans RAID) ;
 * - fiche : « Statut » avant « Archiver », règle d'enregistrement écrite.
 * Captures et mesures : `test-results/c5-ecrans-quotidien/`.
 */
import { expect, test, type Page } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { launch, sandbox } from './app';
import { ongletProjet } from './helpers/onglets-projet';
import { ouvrirProjet } from './helpers/espaces';
import { appelPont } from './helpers/pont';
import { fenetre } from './helpers/sm29-releves';
import { fermerFiche } from './helpers/fiche';

interface Item { id: string; ref: string; rev: number }

const SORTIE = join(process.cwd(), 'test-results', 'c5-ecrans-quotidien');
const HAUTEUR = 768;

function jour(decalage: number): string {
  const d = new Date();
  d.setDate(d.getDate() + decalage);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

async function stable(page: Page) {
  await expect(page.locator('.spinner')).toHaveCount(0, { timeout: 15_000 });
  await page.waitForTimeout(300); // attente voulue : rendus qui suivent le chargement, sans signe commun aux écrans
}

/** `el` est-il dans la largeur du `cadre` et, au moins en partie, dans la hauteur de la fenêtre ? */
async function dansLeCadre(page: Page, el: string, cadre: string): Promise<boolean> {
  return page.evaluate(`(() => {
    const a = document.querySelector(${JSON.stringify(el)})?.getBoundingClientRect();
    const b = document.querySelector(${JSON.stringify(cadre)})?.getBoundingClientRect();
    if (!a || !b) return false;
    return a.width > 0 && a.left >= b.left - 1 && a.right <= b.right + 1 && a.top < window.innerHeight && a.bottom > 0;
  })()`);
}

test('écrans du quotidien : accueil, tableau de bord, planning, Kanban, création, fiche', async () => {
  test.setTimeout(600_000);
  mkdirSync(SORTIE, { recursive: true });
  const mesures: Record<string, unknown> = {};
  const s = sandbox();
  let { app, page } = await launch(s);
  await fenetre(app, 1366, HAUTEUR, 1);

  // --- Accueil (UX-N03, UX-N04) ---
  await expect(page.getByLabel('Nom de l’Espace de travail')).toBeVisible();
  await expect(page.getByText(/12 caractères au minimum/)).toBeVisible();
  await page.getByLabel('Nom de l’Espace de travail').fill('Bureau Projets');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Bureau Projets'));
  await page.getByLabel('Votre nom').fill('Camille Martin');
  await page.locator('#ws-password').fill('court');
  await page.locator('#ws-password2').fill('court');
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  // D-1315 : le curseur va dans le champ en défaut, son erreur est lue avec lui, sans annonce à part.
  const erreur = page.locator('.field-error');
  await expect(erreur).toHaveCount(1);
  await expect(erreur).toContainText(/12 caractères/);
  await expect(page.locator('#ws-password')).toBeFocused();
  await expect(page.locator('#ws-password')).toHaveAttribute('aria-describedby', /ws-password-error/);
  await expect(page.locator('.welcome .banner-error, .welcome [role="alert"].banner')).toHaveCount(0);
  await page.screenshot({ path: join(SORTIE, 'accueil-erreur-1366x768.png') });
  await page.locator('#ws-password').fill('essai-chiffrement');
  await expect(erreur).toHaveCount(0);
  await page.locator('#ws-password2').fill('essai-chiffremenT');
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(erreur).toHaveCount(1);
  await expect(page.locator('#ws-password2')).toBeFocused();
  await page.getByLabel('Afficher le mot de passe').check();
  await expect(page.locator('#ws-password')).toHaveAttribute('type', 'text');
  await page.getByLabel('Afficher le mot de passe').uncheck();
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await expect(erreur).toHaveCount(0);
  await page.locator('#ws-remember').check();
  const creerEspace = page.getByRole('button', { name: 'Créer l’Espace de travail' });
  const boite = (await creerEspace.boundingBox())!;
  mesures['accueil-creer-bas'] = Math.round(boite.y + boite.height);
  expect.soft(boite.y + boite.height, 'Accueil : bas de « Créer l’espace »').toBeLessThanOrEqual(HAUTEUR);
  await creerEspace.click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Bureau Projets');
  const plusTard = page.getByRole('button', { name: 'Plus tard' });
  if (await plusTard.count()) await plusTard.first().click();

  // --- Données : projet sur dix mois, aujourd'hui au milieu ---
  for (const nom of ['Nadia Benali', 'Julien Morel', 'Thomas Girard']) await appelPont(page, 'people.add', { name: nom }).catch(() => undefined);
  const projet = await appelPont<{ id: string }>(page, 'projects.create', { name: 'Refonte de l’intranet', code: 'INTRA', methodKey: 'builtin.phases', fields: {} });
  const creer = (typeKey: string, title: string, fields: Record<string, unknown>) => appelPont<Item>(page, 'items.create', { projectId: projet.id, typeKey, title, fields });
  await creer('action', 'Lancer le projet', { responsable: 'Camille Martin', debut: jour(-150), echeance: jour(-140) });
  for (let n = 1; n <= 12; n++) {
    await creer('action', `Tâche de la vague ${n}`, { responsable: ['Nadia Benali', 'Julien Morel', 'Thomas Girard'][n % 3], priorite: n % 2 ? 'haute' : 'normale', debut: jour(-20 + n * 3), echeance: jour(-10 + n * 3) });
  }
  await creer('action', 'Clore le projet', { responsable: 'Camille Martin', debut: jour(140), echeance: jour(150) });
  await creer('livrable', 'Cahier des charges', { responsable: 'Camille Martin', echeance: jour(-5) });
  await ouvrirProjet(page, 'Refonte de l’intranet');

  // --- Tableau de bord (UX-N06) ---
  await ongletProjet(page, 'Tableau de bord');
  await stable(page);
  const synthese = page.getByTestId('cockpit-synthese');
  await expect(synthese).toBeVisible();
  const bs = (await synthese.boundingBox())!;
  mesures['tableau-de-bord-synthese'] = { haut: Math.round(bs.y), bas: Math.round(bs.y + bs.height) };
  expect.soft(bs.y + Math.min(bs.height, 200), 'Tableau de bord : synthèse dans le premier écran').toBeLessThanOrEqual(HAUTEUR);
  // Audit de simplicité (S3) : « Blocages » et « Décisions à prendre » ne paraissent que s'ils ont un élément (aucun ici).
  // D-513 (Frise) : les tâches dessinées dans le temps d'abord ; le prochain jalon vient dessous.
  for (const titre of ['En retard', 'À venir']) await expect(synthese.getByRole('heading', { name: new RegExp(titre) })).toBeInViewport();
  for (const titre of ['Blocages', 'Décisions à prendre']) await expect(synthese.getByRole('heading', { name: new RegExp(titre) })).toHaveCount(0);
  await page.screenshot({ path: join(SORTIE, 'tableau-de-bord-1366x768.png') });

  // --- Planning (UX-N10) ---
  await ongletProjet(page, 'Planning', { exact: true });
  await stable(page);
  await page.getByTestId('planning-switch').getByText('Gantt', { exact: true }).click();
  await expect(page.getByTestId('gantt-chart')).toBeVisible();
  await stable(page);
  await expect.poll(() => dansLeCadre(page, '.pos-gantt .pos-gantt-today', '.pos-gantt .wx-chart'), { message: 'Gantt : aujourd’hui visible à l’ouverture' }).toBe(true);
  // Le trait du jour est dessiné (fond teinté, pas transparent).
  expect(await page.evaluate(`getComputedStyle(document.querySelector('.pos-gantt .wx-gantt-holidays > .pos-gantt-today')).backgroundColor`)).not.toBe('rgba(0, 0, 0, 0)');
  await page.screenshot({ path: join(SORTIE, 'gantt-1366x768.png') });
  await page.evaluate(`(() => { const c = document.querySelector('.pos-gantt .wx-chart'); if (c) c.scrollLeft = 0; })()`);
  await expect.poll(() => dansLeCadre(page, '.pos-gantt .pos-gantt-today', '.pos-gantt .wx-chart')).toBe(false);
  await page.getByTestId('gantt-today').click();
  await expect.poll(() => dansLeCadre(page, '.pos-gantt .pos-gantt-today', '.pos-gantt .wx-chart'), { message: 'Gantt : « Aujourd’hui » ramène au jour' }).toBe(true);
  const frise = page.getByTestId('planning-switch').getByText('Frise', { exact: true });
  if (await frise.count()) {
    await frise.click();
    await stable(page);
    await expect.poll(() => dansLeCadre(page, '.timeline-today', '.timeline-scroll'), { message: 'Frise : aujourd’hui visible à l’ouverture' }).toBe(true);
  }

  // --- Kanban (UI-N04) ---
  await ongletProjet(page, 'Kanban', { exact: true });
  await stable(page);
  const entieres = await page.evaluate(`(() => {
    let best = 0;
    for (const col of document.querySelectorAll('[data-project-panel] .kanban-col')) {
      const n = Array.from(col.querySelectorAll('.kanban-card')).filter((c) => { const r = c.getBoundingClientRect(); return r.height > 0 && r.top >= 0 && r.bottom <= window.innerHeight; }).length;
      best = Math.max(best, n);
    }
    return best;
  })()`);
  mesures['kanban-cartes-entieres'] = entieres;
  expect.soft(entieres as number, 'Kanban : cartes entières visibles dans une colonne').toBeGreaterThanOrEqual(5);
  await page.screenshot({ path: join(SORTIE, 'kanban-1366x768.png') });
  const carte = page.locator('[data-project-panel] .kanban-card').first();
  await carte.locator('.kanban-card-open').focus();
  await page.keyboard.press('Tab');
  await expect(carte.locator('.kanban-card-actions')).toHaveCSS('opacity', '1');

  // --- Création montrée (UX-N05) et bouton principal (UX-N07) ---
  await ongletProjet(page, 'Actions', { exact: true });
  await stable(page);
  const dialog = page.getByRole('dialog');
  await page.getByRole('button', { name: '+ Action' }).click();
  await dialog.getByLabel('Titre').fill('Action créée à l’instant');
  // Ordre des deux gestes, relevé dans la page : la fenêtre rend le focus au bouton du haut, puis la liste défile vers l'élément créé.
  // Poste lent simulé : une image est dessinée dès que la page change, donc entre la sortie de la fenêtre et le retour du focus.
  await page.evaluate(`(() => {
    window.__ordre = [];
    const attente = [];
    const dessiner = () => { for (const f of attente.splice(0)) f(performance.now()); };
    const image = window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame = (f) => { attente.push(f); return image(dessiner); };
    new MutationObserver(dessiner).observe(document.body, { childList: true, subtree: true });
    document.addEventListener('focusin', (e) => { if (!e.target.closest('[role="dialog"]')) window.__ordre.push('focus'); });
    const defiler = Element.prototype.scrollIntoView;
    Element.prototype.scrollIntoView = function (o) { if (this.matches('[data-item-ref]')) window.__ordre.push('defilement'); return defiler.call(this, o); };
  })()`);
  await dialog.getByRole('button', { name: 'Créer' }).click();
  await expect(dialog).toBeHidden();
  const ligne = page.locator('[data-project-panel] tr', { hasText: 'Action créée à l’instant' });
  await expect(ligne).toBeInViewport();
  await expect(ligne).toHaveClass(/just-created/);
  expect(await page.evaluate('window.__ordre'), 'le focus est rendu avant le défilement').toEqual(['focus', 'defilement']);
  await page.screenshot({ path: join(SORTIE, 'element-cree-1366x768.png') });

  await ongletProjet(page, 'RAID', { exact: true });
  await stable(page);
  await expect(page.locator('.create-group').getByRole('button', { name: /^\+ Risque/ })).toBeVisible();
  await page.locator('.create-group').getByRole('button', { name: /^Autre élément…|^Créer un autre type/ }).click();
  const menu = page.getByRole('menu');
  const bm = (await menu.boundingBox())!;
  expect.soft(bm.y + bm.height, 'Menu « Autre élément… » dans la fenêtre').toBeLessThanOrEqual(HAUTEUR);
  await expect(menu.getByRole('separator').first()).toBeAttached();
  await page.keyboard.press('Escape');

  // --- Fiche (UX-N08) ---
  await ongletProjet(page, 'Actions', { exact: true });
  await page.getByRole('button', { name: 'Tâche de la vague 1', exact: true }).click();
  await expect(dialog.getByTestId('item-state-now')).toBeVisible();
  await expect(dialog.getByTestId('item-save-state')).toBeVisible();
  const ordre = await dialog.evaluate((d) => {
    const titres = Array.from(d.querySelectorAll('.editor-side h3')).map((h) => String((h as { textContent?: unknown }).textContent ?? ''));
    return { statut: Array.from(d.querySelectorAll('[data-testid="item-state-now"], #item-form, .editor-side')).findIndex((e) => (e as { matches(s: string): boolean }).matches('[data-testid="item-state-now"]')), historique: titres.findIndex((t) => t.startsWith('Historique')), titres };
  });
  mesures['fiche-colonne'] = ordre.titres;
  expect(ordre.statut).toBe(0);
  await page.screenshot({ path: join(SORTIE, 'fiche-1366x768.png') });
  await fermerFiche(dialog);

  // --- Relancement : l'espace récent avant la création (UX-N03) ---
  await app.close();
  ({ app, page } = await launch(s));
  await fenetre(app, 1366, HAUTEUR, 1);
  const ouvrir = page.getByRole('heading', { name: 'Ouvrir un Espace de travail existant' });
  const creation = page.locator('[data-create-card]');
  if ((await ouvrir.count()) && (await creation.count())) {
    const yo = (await ouvrir.boundingBox())!.y;
    const yc = (await creation.boundingBox())!.y;
    mesures['relance-ouvrir-creation'] = { ouvrir: Math.round(yo), creation: Math.round(yc) };
    expect(yo).toBeLessThan(yc);
  }
  writeFileSync(join(SORTIE, 'mesures.json'), JSON.stringify(mesures, null, 2));
  await app.close();
});
