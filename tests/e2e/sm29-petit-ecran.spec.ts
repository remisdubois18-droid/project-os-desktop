/**
 * SM-29 (§32, critère 2) — le Studio reste utilisable sur trois tailles d'écran : 1024×640, 1366×768 et 1920×1080 (fenêtre de
 * l'application réelle, Electron sous Linux, personne devant l'écran). À chaque taille : la galerie, l'éditeur (chaque onglet), « Essayer
 * ma méthode », la fenêtre de publication et l'assistant « Créer ma méthode » n'ont ni défilement horizontal de la page, ni fenêtre ouverte
 * qui déborde, ni contrôle dont le bord sort de la fenêtre. Un second passage fait la même vérification au zoom 200 %.
 */
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { atelier } from '../helpers/sm22-atelier';
import { launch, sandbox } from './app';
import { partie } from './helpers/espaces';
import { fenetre, releveDebordement } from './helpers/sm29-releves';
import { ouvrirToutesLesVersions } from './helpers/studio-galerie';
import { ouvrirReglagesDetailles } from './helpers/studio-reglages';

async function api<T>(page: Page, method: string, params?: unknown): Promise<T> {
  return page.evaluate(
    async ({ method, params }) => {
      const r = await (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs.invoke(method as never, params as never);
      if (!r.ok) throw new Error(`${method} : ${r.error.message}`);
      return r.data as unknown;
    },
    { method, params },
  ) as Promise<T>;
}

const TAILLES = [
  [1024, 640, '1024×640'],
  [1366, 768, '1366×768'],
  [1920, 1080, '1920×1080'],
] as const;
const ONGLETS = ['Général', 'Champs du projet', 'Étapes', 'Règles de la méthode', 'Vues', 'Tableau de bord', 'Modules', 'Simulation'];

/** Rien ne déborde : ni la page, ni une fenêtre ouverte, ni un contrôle. `contexte` dit où l'on est quand cela échoue. */
async function sansDebordement(page: Page, contexte: string): Promise<void> {
  const d = await releveDebordement(page);
  expect(d.defilementHorizontal, `${contexte} : défilement horizontal de la page`).toBe(false);
  expect(d.exemples, `${contexte} : contrôles hors de la fenêtre`).toEqual([]);
  const dialogue = (await page.evaluate(`(() => {
    const m = document.querySelector('[role="dialog"]');
    return m ? { dedans: m.scrollWidth <= m.clientWidth + 1, nom: m.getAttribute('aria-label') || '' } : null;
  })()`)) as { dedans: boolean; nom: string } | null;
  if (dialogue) expect(dialogue.dedans, `${contexte} : la fenêtre « ${dialogue.nom} » défile horizontalement`).toBe(true);
}

async function parcours(page: Page, taille: string): Promise<void> {
  const nav = page.getByRole('navigation', { name: 'Navigation de l’Espace de travail' });
  // Galerie.
  // Fenêtre étroite (zoom 200 %) : le menu de l'espace est replié derrière « Menu ».
  // D-348 : la partie « Studio » d'abord (barre du haut, toujours visible), puis son menu.
  await partie(page, 'Studio');
  const entree = nav.getByRole('button', { name: 'Méthodes', exact: true });
  if (!(await entree.isVisible())) await page.getByRole('button', { name: /^Menu/ }).first().click();
  await entree.click();
  await expect(page.getByRole('heading', { name: 'Méthodes', exact: true })).toBeVisible();
  await sansDebordement(page, `${taille} : galerie`);

  // Éditeur du brouillon, chaque onglet.
  await ouvrirToutesLesVersions(page);
  await page.getByRole('button', { name: /^Modifier «\sMéthode Atelier\s» v1\.1\.0/ }).first().click();
  await expect(page.getByRole('heading', { name: /Méthode Atelier v1\.1\.0/ })).toBeVisible();
  await sansDebordement(page, `${taille} : éditeur, frise des étapes`);
  await ouvrirReglagesDetailles(page);
  for (const onglet of ONGLETS) {
    await page.getByRole('tab', { name: onglet, exact: true }).click();
    await sansDebordement(page, `${taille} : éditeur, onglet « ${onglet} »`);
  }

  // Essai, puis publication depuis l'essai.
  await page.getByRole('button', { name: 'Essayer ma méthode' }).first().click();
  const essai = page.getByRole('dialog', { name: 'Essayer ma méthode' });
  await expect(essai).toBeVisible();
  await sansDebordement(page, `${taille} : « Essayer ma méthode »`);
  await essai.getByRole('button', { name: 'Publier…' }).click();
  const publication = page.getByRole('dialog', { name: /^Publier «\sMéthode Atelier\s»/ });
  await expect(publication).toBeVisible();
  await sansDebordement(page, `${taille} : publication`);
  await page.keyboard.press('Escape');
  await expect(publication).toBeHidden();
  if (await essai.isVisible()) await page.keyboard.press('Escape');
  await expect(essai).toBeHidden();

  // Assistant : chaque page.
  await page.getByRole('button', { name: /^Retour aux méthodes/ }).first().click();
  await page.getByRole('button', { name: 'Créer avec un assistant' }).click();
  const assistant = page.getByRole('dialog', { name: 'Créer ma méthode' });
  await expect(assistant).toBeVisible();
  await assistant.getByLabel('Nom de la méthode').fill('Méthode petit écran');
  for (let p = 1; p <= 7; p++) {
    await expect(assistant).toContainText(`Page ${p} sur 7`);
    if (p === 2) await assistant.getByLabel('Vos étapes, une par ligne').fill('Demande\nÉtude\nRéalisation');
    await sansDebordement(page, `${taille} : assistant, page ${p}`);
    if (p < 7) await assistant.getByRole('button', { name: 'Suivant' }).click();
  }
  await assistant.getByRole('button', { name: 'Annuler' }).click();
  // « Annuler » demande une confirmation quand des réponses existent : fenêtre de l'application (W5-1), « Quitter sans enregistrer ».
  const quitter = page.getByRole('dialog', { name: 'Quitter sans enregistrer ?' });
  await expect(quitter).toBeVisible();
  await quitter.getByRole('button', { name: 'Quitter sans enregistrer' }).click();
  await expect(assistant).toBeHidden();
}

test('Studio : trois tailles d’écran, puis zoom 200 %, sans défilement horizontal', async () => {
  test.setTimeout(600_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  // Aucune boîte du système n'est attendue (les confirmations sont des fenêtres de l'application) : une boîte fait échouer l'essai.
  const natives: string[] = [];
  page.on('dialog', (d) => {
    natives.push(d.message());
    void d.dismiss();
  });
  const erreurs: string[] = [];
  page.on('pageerror', (e) => erreurs.push(e.message));
  await page.getByLabel('Nom de l’Espace de travail').fill('Petit écran');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'PetitEcran'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Petit écran');
  await api(page, 'methods.importDefinition', { definition: atelier() });
  await api(page, 'methods.createDraft', { from: { key: 'user.atelier_sm22', version: '1.0.0' } });

  // Vérification de l'instrument : une page qui défile et un bouton hors de la fenêtre, posés exprès, doivent être vus.
  await page.evaluate(`(() => {
    const d = document.createElement('div');
    d.id = 'sonde-debordement';
    d.innerHTML = '<div style="width:5000px;height:1px"></div><button style="position:absolute;left:4000px;top:0">Hors fenêtre</button>';
    document.body.prepend(d);
  })()`);
  const sonde = await releveDebordement(page);
  expect(sonde.defilementHorizontal, 'l’instrument doit voir le défilement horizontal posé exprès').toBe(true);
  expect(sonde.exemples.join(' ')).toContain('Hors fenêtre');
  await page.evaluate(`document.getElementById('sonde-debordement').remove()`);

  for (const [largeur, hauteur, nom] of TAILLES) {
    await fenetre(app as ElectronApplication, largeur, hauteur, 1);
    await parcours(page, nom);
  }
  // Zoom 200 % : fenêtre de 1280×800, soit 640×400 utiles (§31).
  await fenetre(app as ElectronApplication, 1280, 800, 2);
  await parcours(page, 'zoom 200 %');
  expect(erreurs).toEqual([]);
  expect(natives, 'aucune boîte du système').toEqual([]);
  await app.close();
});
