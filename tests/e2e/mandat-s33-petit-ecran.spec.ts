/**
 * Situation 33 du mandat D-288 (S33-b, tranche X-F2) sur le produit assemblé : « Mon travail » (avec l'encart « Jalons à surveiller » et ses
 * prédécesseurs en retard), une fiche d'élément, le centre « Rappels » et la recherche globale restent utilisables sur trois tailles d'écran
 * (1024×640, 1366×768, 1920×1080) puis au zoom 200 % : ni défilement horizontal de la page, ni fenêtre ouverte qui défile en largeur, ni
 * contrôle dont le bord sort de la fenêtre. Instruments de SM-29 (`sm29-releves`), dont la sonde est rejouée ici. Electron sous Linux ;
 * la mise à l'échelle de Windows (125 et 150 %) reste à qualifier sur un poste réel.
 */
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { addDays } from '../../src/core/domain/dates';
import { simpleMethod_1_3_0 } from '../../src/core/methods/builtin/simple-1.3.0';
import { isoToday, launch, sandbox } from './app';
import { fenetre, releveDebordement } from './helpers/sm29-releves';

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

function jalonsMethod(): MethodDefinition {
  const d = structuredClone(simpleMethod_1_3_0) as MethodDefinition;
  d.key = 'exemple.jalons_ecran';
  d.version = '1.0.0';
  d.name = 'Méthode avec jalons (petit écran)';
  d.objectTypes.push({
    key: 'jalon',
    label: 'Jalon',
    pluralLabel: 'Jalons',
    refPrefix: 'J',
    traits: ['milestone'],
    workflow: 'action',
    fields: [
      { key: 'date_jalon', label: 'Date', type: 'date' },
      { key: 'porteur', label: 'Responsable', type: 'person' },
    ],
    roles: { date: 'date_jalon', assignee: 'porteur' },
  } as never);
  return d;
}

const TAILLES = [
  [1024, 640, '1024×640'],
  [1366, 768, '1366×768'],
  [1920, 1080, '1920×1080'],
] as const;

/** Rien ne déborde : ni la page, ni une fenêtre ouverte, ni un contrôle (règle de `sm29-petit-ecran.spec.ts`). */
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

/** Ouvre une rubrique du menu de l'espace ; fenêtre étroite : le menu est replié derrière « Menu ». */
async function rubrique(page: Page, nom: string): Promise<void> {
  const entree = page.getByRole('navigation', { name: 'Navigation de l’Espace de travail' }).getByRole('button', { name: nom, exact: true });
  if (!(await entree.isVisible())) await page.getByRole('button', { name: /^Menu/ }).first().click();
  await entree.click();
}

async function parcours(page: Page, taille: string): Promise<void> {
  // « Mon travail », ce qui me concerne puis tous les projets.
  await rubrique(page, 'Mon travail');
  await expect(page.getByRole('heading', { name: 'Mon travail', exact: true })).toBeVisible();
  const jalons = page.locator('[data-cockpit="my-work-milestones"]');
  await expect(jalons).toContainText('Prédécesseur en retard');
  await sansDebordement(page, `${taille} : Mon travail, ce qui me concerne`);
  await page.getByRole('button', { name: 'Tous mes projets' }).click();
  await expect(jalons).toContainText('Visite du chantier');
  await sansDebordement(page, `${taille} : Mon travail, tous mes projets`);

  // Fiche d'un jalon ouverte depuis l'encart.
  await jalons.getByRole('button', { name: /\s·\sJ-\d+ Ouverture au public$/ }).click();
  const fiche = page.getByRole('dialog', { name: /Ouverture au public/ });
  await expect(fiche).toBeVisible();
  await sansDebordement(page, `${taille} : fiche d’un jalon`);
  await page.keyboard.press('Escape');
  await expect(fiche).toBeHidden();

  // Centre « Rappels ».
  await page.getByTestId('reminders-button').click();
  const rappels = page.getByTestId('reminders-panel');
  await expect(rappels).toBeVisible();
  await sansDebordement(page, `${taille} : Rappels`);
  await page.keyboard.press('Escape');
  await expect(rappels).toBeHidden();

  // Recherche globale.
  await page.getByRole('navigation', { name: 'Parties de l’application' }).getByRole('button', { name: 'Rechercher ou demander', exact: true }).click();
  const recherche = page.getByRole('dialog', { name: 'Rechercher ou demander' });
  await expect(recherche).toBeVisible();
  await recherche.getByRole('combobox', { name: 'Rechercher ou demander' }).fill('câblage');
  await expect(recherche.getByRole('listbox').getByRole('option').first()).toBeVisible();
  await sansDebordement(page, `${taille} : recherche globale`);
  await page.keyboard.press('Escape');
  await expect(recherche).toBeHidden();
}

test('S33-b — Mon travail, fiche, Rappels et recherche : trois tailles d’écran, puis zoom 200 %, sans défilement horizontal', async () => {
  test.setTimeout(400_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  const erreurs: string[] = [];
  page.on('pageerror', (e) => erreurs.push(e.message));
  await page.getByLabel('Nom de l’Espace de travail').fill('Petit écran');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'PetitEcran'));
  await page.getByLabel('Votre nom').fill('Bruno Morel');
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.getByRole('heading', { name: 'Mon travail', exact: true })).toBeVisible();

  // Données fictives aux libellés longs : décision, action en retard, jalons dépassé, proche et menacé.
  const today = isoToday();
  await api(page, 'methods.importDefinition', { definition: jalonsMethod() });
  const projet = await api<{ id: string }>(page, 'projects.create', { name: 'Rénovation énergétique de la médiathèque intercommunale', methodKey: 'exemple.jalons_ecran', methodVersion: '1.0.0', fields: {} });
  const cablage = await api<{ id: string }>(page, 'items.create', { projectId: projet.id, typeKey: 'action', title: 'Livrer le câblage du réseau informatique des salles de lecture', fields: { responsable: 'Bruno Morel', echeance: addDays(today, -6) } });
  await api(page, 'items.create', { projectId: projet.id, typeKey: 'decision', title: 'Choisir le prestataire de la maintenance des équipements de chauffage', fields: { decideur: 'Bruno Morel', date_decision: addDays(today, 2) } });
  await api(page, 'items.create', { projectId: projet.id, typeKey: 'jalon', title: 'Réception du premier lot de travaux de rénovation', fields: { date_jalon: addDays(today, -1), porteur: 'Bruno Morel' } });
  await api(page, 'items.create', { projectId: projet.id, typeKey: 'jalon', title: 'Visite du chantier', fields: { date_jalon: addDays(today, 1), porteur: 'Carla Petit' } });
  const ouverture = await api<{ id: string }>(page, 'items.create', { projectId: projet.id, typeKey: 'jalon', title: 'Ouverture au public', fields: { date_jalon: addDays(today, 40), porteur: 'Bruno Morel' } });
  await api(page, 'links.create', { projectId: projet.id, fromId: ouverture.id, toId: cablage.id, kind: 'depends_on' });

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
  await app.close();
});
