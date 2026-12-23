/**
 * Suites de F1 sur le planning (constats UX-N10 et UI-R01 des audits des 16 et 17/12/2026), à 1366×768 :
 * - échelle automatique du Gantt selon la durée montrée, comme la Frise : jours jusqu'à 120 jours, semaines (au lundi) jusqu'à 365, mois au-delà ;
 *   la liste « Échelle » la choisit à la main (D-440) et le choix reste en revenant au planning ;
 *   aujourd'hui reste marqué et visible à l'ouverture à chaque échelle, et seule la ligne du bas de l'échelle le porte ;
 * - l'annonce d'un geste (« … déplacé… », « Annuler ») flotte dans le bas du diagramme : le diagramme ne bouge pas quand elle paraît,
 *   et « Annuler » reste cliquable ;
 * - fiche d'un élément (reste de UX-N08) : les aides des sections secondaires (copie, répétition, liste vide, raccourcis du texte) sont
 *   repliées, leurs gestes restent visibles ; la colonne de droite d'une action neuve passe de 2 264 à moins de 1 800 px.
 * Captures : `test-results/gantt-echelle-annonce/`.
 */
import { expect, test, type Page } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { launch, sandbox } from './app';
import { ongletProjet } from './helpers/onglets-projet';
import { ouvrirProjet } from './helpers/espaces';
import { appelPont } from './helpers/pont';
import { fenetre } from './helpers/sm29-releves';
import { deplierPlusOptions } from './helpers/blocs-replies';

interface Item { id: string; ref: string; rev: number }

const SORTIE = join(process.cwd(), 'test-results', 'gantt-echelle-annonce');

function jour(decalage: number): string {
  const d = new Date();
  d.setDate(d.getDate() + decalage);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

async function stable(page: Page) {
  await expect(page.locator('.spinner')).toHaveCount(0, { timeout: 15_000 });
  await page.waitForTimeout(300); // attente voulue : rendus qui suivent le chargement, sans signe commun aux écrans
}

/** Aujourd'hui marqué dans la partie visible du diagramme. */
async function aujourdhuiVisible(page: Page): Promise<boolean> {
  return page.evaluate(`(() => {
    const a = document.querySelector('.pos-gantt .wx-gantt-holidays > .pos-gantt-today')?.getBoundingClientRect();
    const b = document.querySelector('.pos-gantt .wx-chart')?.getBoundingClientRect();
    if (!a || !b) return false;
    return a.width > 0 && a.left >= b.left - 1 && a.right <= b.right + 1;
  })()`);
}

/** Textes de la ligne du bas de l'échelle (dernière rangée de cellules de l'en-tête). */
async function ligneDuBas(page: Page): Promise<string[]> {
  return page.evaluate(`(() => {
    const rows = document.querySelectorAll('.pos-gantt .wx-scale .wx-row');
    const last = rows[rows.length - 1];
    return last ? Array.from(last.querySelectorAll('.wx-cell')).map((c) => (c.textContent || '').trim()) : [];
  })()`);
}

async function ouvrirGantt(page: Page, nom: string) {
  await ouvrirProjet(page, nom);
  await ongletProjet(page, 'Planning', { exact: true });
  await stable(page);
  await page.getByTestId('planning-switch').getByText('Gantt', { exact: true }).click();
  await expect(page.getByTestId('gantt-chart')).toBeVisible();
  await stable(page);
}

test('Gantt : échelle selon la durée, aujourd’hui marqué, annonce d’un geste sans décaler le diagramme', async () => {
  test.setTimeout(600_000);
  mkdirSync(SORTIE, { recursive: true });
  const s = sandbox();
  const { app, page } = await launch(s);
  await fenetre(app, 1366, 768, 1);

  await page.getByLabel('Nom de l’Espace de travail').fill('Bureau Projets');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Bureau Projets'));
  await page.getByLabel('Votre nom').fill('Camille Martin');
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Bureau Projets');
  const plusTard = page.getByRole('button', { name: 'Plus tard' });
  if (await plusTard.count()) await plusTard.first().click();

  // Trois projets : un mois, dix mois, deux ans ; aujourd'hui au milieu de chacun.
  const plans: [string, string, number][] = [
    ['Projet court', 'COURT', 15],
    ['Projet moyen', 'MOYEN', 150],
    ['Projet long', 'LONG', 330],
  ];
  const premiers: Record<string, Item> = {};
  for (const [nom, code, demi] of plans) {
    const projet = await appelPont<{ id: string }>(page, 'projects.create', { name: nom, code, methodKey: 'builtin.simple', fields: {} });
    const creer = (title: string, fields: Record<string, unknown>) => appelPont<Item>(page, 'items.create', { projectId: projet.id, typeKey: 'action', title, fields });
    premiers[code] = await creer('Lancer le projet', { responsable: 'Camille Martin', debut: jour(-demi), echeance: jour(-demi + 5) });
    for (let n = 1; n <= 4; n++) await creer(`Tâche ${n}`, { responsable: 'Camille Martin', debut: jour(-6 + n * 2), echeance: jour(n * 2) });
    await creer('Clore le projet', { responsable: 'Camille Martin', debut: jour(demi - 5), echeance: jour(demi) });
  }

  const attendu: Record<string, { echelle: string; bas: RegExp }> = {
    COURT: { echelle: 'day', bas: /^\d{1,2}$/ },
    MOYEN: { echelle: 'week', bas: /^\d{1,2} (janv\.|févr\.|mars|avr\.|mai|juin|juil\.|août|sept\.|oct\.|nov\.|déc\.)$/ },
    LONG: { echelle: 'month', bas: /^(janv\.|févr\.|mars|avr\.|mai|juin|juil\.|août|sept\.|oct\.|nov\.|déc\.)$/ },
  };
  for (const [nom, code] of plans) {
    await ouvrirGantt(page, nom);
    const chart = page.getByTestId('gantt-chart');
    await expect(chart, `${nom} : échelle`).toHaveAttribute('data-scale', attendu[code]!.echelle);
    const bas = await ligneDuBas(page);
    expect(bas.length, `${nom} : ligne du bas de l'échelle`).toBeGreaterThan(2);
    for (const t of bas.filter((x) => x !== '')) expect(t, `${nom} : graduation`).toMatch(attendu[code]!.bas);
    await expect.poll(() => aujourdhuiVisible(page), { message: `${nom} : aujourd’hui visible à l’ouverture` }).toBe(true);
    // Une seule colonne marquée, dans la ligne du bas seulement (pas le mois ni l'année au-dessus).
    expect(await page.locator('.pos-gantt .wx-scale .wx-row').first().locator('.pos-gantt-today').count(), `${nom} : ligne du haut neutre`).toBe(0);
    await expect(page.locator('.pos-gantt .wx-gantt-holidays > .pos-gantt-today')).toHaveCount(1);
    await page.screenshot({ path: join(SORTIE, `gantt-${code.toLowerCase()}-1366x768.png`) });
  }

  // Semaines au lundi : la première graduation de la semaine d'aujourd'hui est le lundi de cette semaine.
  await ouvrirGantt(page, 'Projet moyen');
  const lundi = new Date();
  lundi.setDate(lundi.getDate() - ((lundi.getDay() + 6) % 7));
  const mois = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'][lundi.getMonth()];
  expect(await ligneDuBas(page)).toContain(`${lundi.getDate()} ${mois}`);

  // D-440 : échelle choisie à la main, comme la Frise ; gardée en revenant au projet ; « Automatique » revient à la règle de durée.
  const choix = page.getByTestId('gantt-scale-select');
  await expect(choix).toHaveValue('auto');
  await choix.selectOption('day');
  await expect(page.getByTestId('gantt-chart')).toHaveAttribute('data-scale', 'day');
  await expect(page.getByTestId('gantt-announce')).toContainText('Échelle du diagramme : par jour.');
  for (const t of (await ligneDuBas(page)).filter((x) => x !== '')) expect(t, 'graduation par jour').toMatch(/^\d{1,2}$/);
  await choix.selectOption('month');
  await expect(page.getByTestId('gantt-chart')).toHaveAttribute('data-scale', 'month');
  await expect.poll(() => aujourdhuiVisible(page), { message: 'aujourd’hui visible par mois' }).toBe(true);
  expect.soft(Math.round((await page.getByTestId('gantt-chart').boundingBox())!.y), 'haut du diagramme avec la liste « Échelle »').toBeLessThanOrEqual(200);
  await page.screenshot({ path: join(SORTIE, 'gantt-moyen-par-mois-1366x768.png') });
  await ongletProjet(page, 'Actions', { exact: true });
  await stable(page);
  await ongletProjet(page, 'Planning', { exact: true });
  await stable(page);
  await expect(page.getByTestId('gantt-scale-select')).toHaveValue('month');
  await page.getByTestId('gantt-scale-select').selectOption('auto');
  await expect(page.getByTestId('gantt-chart')).toHaveAttribute('data-scale', 'week');

  // Annonce d'un geste : le diagramme ne bouge pas, l'annonce est dans le cadre du diagramme, « Annuler » marche.
  await ouvrirGantt(page, 'Projet court');
  const chart = page.getByTestId('gantt-chart');
  const outils = page.getByTestId('gantt-plan-bar');
  // Écart entre la ligne d'outils et le diagramme : la page peut défiler jusqu'à la liste, cet écart ne doit pas changer.
  const ecart = async () => Math.round((await chart.boundingBox())!.y - (await outils.boundingBox())!.y);
  const avant = (await chart.boundingBox())!;
  expect.soft(Math.round(avant.y), 'haut du diagramme').toBeLessThanOrEqual(200);
  const ecartAvant = await ecart();
  const ligne = page.locator(`tr[data-row-id="${premiers.COURT!.id}"]`).getByTestId('gantt-row');
  await ligne.focus();
  await page.keyboard.press('Alt+ArrowRight');
  const annonce = page.getByTestId('gantt-announce');
  await expect(annonce).toContainText(premiers.COURT!.ref);
  expect(await ecart(), 'le diagramme ne saute pas').toBe(ecartAvant);
  await chart.scrollIntoViewIfNeeded();
  const apres = (await chart.boundingBox())!;
  const boite = (await page.getByTestId('gantt-status').boundingBox())!;
  expect(boite.y, 'annonce dans le diagramme').toBeGreaterThanOrEqual(apres.y);
  expect(boite.y + boite.height, 'annonce dans le diagramme').toBeLessThanOrEqual(apres.y + apres.height);
  await page.screenshot({ path: join(SORTIE, 'gantt-annonce-1366x768.png') });
  await page.getByTestId('gantt-undo').click();
  await expect(page.getByTestId('gantt-undo')).toHaveCount(0);

  // Fiche d'un élément (reste de UX-N08) : les aides des sections secondaires sont repliées, les gestes restent visibles.
  await ongletProjet(page, 'Actions', { exact: true });
  await stable(page);
  await page.getByRole('button', { name: 'Tâche 1', exact: true }).click();
  const fiche = page.getByRole('dialog');
  await expect(fiche.getByTestId('item-state-now')).toBeVisible();
  await stable(page);
  // Hauteur du contenu de la colonne de droite (premier enfant → dernier), la grille étirant les deux colonnes à la même hauteur.
  const hauteurs = await page.evaluate<{ colonne: number }>(`(() => {
    const side = document.querySelector('[role="dialog"] .editor-side');
    const k = side ? Array.from(side.children).filter((c) => c.getBoundingClientRect().height > 0) : [];
    return { colonne: k.length ? Math.round(k[k.length - 1].getBoundingClientRect().bottom - k[0].getBoundingClientRect().top) : 0 };
  })()`);
  writeFileSync(join(SORTIE, 'fiche.json'), JSON.stringify(hauteurs, null, 2));
  // Colonne de droite d'une action neuve à 1366×768 : 2 264 px avant (aides dépliées), 1 742 px après.
  expect.soft(hauteurs.colonne, 'hauteur de la colonne de droite de la fiche').toBeLessThanOrEqual(1800);
  await deplierPlusOptions(fiche); // NOV-17 (audit du 21/12) : répétition sous « Plus d’options »
  await expect(fiche.getByTestId('status-repeat-toggle')).toBeVisible();
  await expect(fiche.getByText('Quand vous passez cette action', { exact: false })).toBeHidden();
  await expect(fiche.getByTestId('card-reuse-copy')).toBeVisible();
  await expect(fiche.getByText('Copier l’élément reprend le titre', { exact: false })).toBeHidden();
  await fiche.getByRole('button', { name: 'Qu’est-ce qui est repris ?' }).click();
  await expect(fiche.getByText('Copier l’élément reprend le titre', { exact: false })).toBeVisible();
  await page.screenshot({ path: join(SORTIE, 'fiche-1366x768.png') });

  await app.close();
});
