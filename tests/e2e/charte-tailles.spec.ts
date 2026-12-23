/**
 * Charte d'apparence (`docs/ergonomie/CHARTE.md` §4 ; ERG-13, DSA-06 de l'audit du 21/12/2026), mesurée sur l'application
 * assemblée : chaque texte affiché d'un écran courant a l'une des cinq tailles et l'une des trois graisses, jamais moins de
 * 12 px. L'essai `tests/unit-web/charte-apparence.test.ts` lit les feuilles ; celui-ci voit aussi ce que dessinent les
 * composants externes et le navigateur.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { launch, sandbox } from './app';
import { nouveauProjet, partie, rubrique } from './helpers/espaces';
import { ongletProjet, ongletsProjet } from './helpers/onglets-projet';

const TAILLES = ['12px', '14px', '16px', '20px', '24px'];
const GRAISSES = ['400', '560', '650'];

/** Textes affichés hors charte : « élément taille graisse “début du texte” ». Script en texte : les parcours se typent sans DOM. */
const RELEVE = `((tailles, graisses) => {
  const hors = new Set();
  const suite = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (suite.nextNode()) {
    const texte = suite.currentNode.data.trim();
    const e = suite.currentNode.parentElement;
    if (!texte || !e || e.closest('script, style, svg, .sr-only') || !e.checkVisibility({ visibilityProperty: true })) continue;
    const s = getComputedStyle(e);
    if (e.classList.contains('text-size-sample')) continue; // aperçu des trois tailles offertes par le réglage
    if (s.fontSize === '0px' || (tailles.includes(s.fontSize) && graisses.includes(s.fontWeight))) continue;
    hors.add(e.tagName.toLowerCase() + '.' + [...e.classList].join('.') + ' ' + s.fontSize + ' ' + s.fontWeight + ' « ' + texte.slice(0, 40) + ' »');
  }
  for (const e of document.querySelectorAll('input:not([type=checkbox]):not([type=radio]), select, textarea, button')) {
    const s = getComputedStyle(e);
    if (e.checkVisibility() && !tailles.includes(s.fontSize)) hors.add(e.tagName.toLowerCase() + '.' + [...e.classList].join('.') + ' ' + s.fontSize);
  }
  return [...hors];
})`;

async function mesurer(page: Page, ecran: string, hors: Record<string, string[]>): Promise<void> {
  await expect(page.locator('.spinner')).toHaveCount(0);
  await page.evaluate(`document.querySelectorAll('details:not([open])').forEach((d) => { d.open = true; d.dataset.releve = '1'; })`);
  const trouve = (await page.evaluate(`${RELEVE}(${JSON.stringify(TAILLES)}, ${JSON.stringify(GRAISSES)})`)) as string[];
  await page.evaluate(`document.querySelectorAll('details[data-releve]').forEach((d) => { d.open = false; delete d.dataset.releve; })`);
  if (trouve.length > 0) hors[ecran] = trouve;
}

test('charte — cinq tailles et trois graisses sur les écrans courants', async () => {
  test.setTimeout(240_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  const hors: Record<string, string[]> = {};
  try {
    await expect(page.getByLabel('Nom de l’Espace de travail')).toBeVisible();
    await mesurer(page, 'Accueil', hors);
    await page.getByLabel('Nom de l’Espace de travail').fill('Espace');
    await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Espace'));
    await page.getByLabel('Votre nom').fill('Camille Test');
    await page.locator('#ws-password').fill('essai-chiffrement');
    await page.locator('#ws-password2').fill('essai-chiffrement');
    await page.locator('#ws-remember').check();
    await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
    await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace');
    await rubrique(page, 'Projets');
    await nouveauProjet(page);
    await mesurer(page, 'Nouveau projet', hors);
    await page.getByRole('button', { name: 'Continuer' }).click();
    await page.getByLabel('Nom du projet').fill('Projet essai');
    await page.getByRole('button', { name: 'Créer le projet' }).click();
    await expect(page.getByRole('heading', { name: /Projet essai/ })).toBeVisible();
    await page.evaluate(async () => {
      const b = (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs;
      const list = await b.invoke('projects.list', {} as never);
      if (!list.ok) throw new Error(list.error.message);
      const projectId = (list.data as { id: string }[])[0]!.id;
      const j = (n: number) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
      for (const [typeKey, title, fields] of [
        ['action', 'Recenser les besoins du service', { responsable: 'Camille Test', echeance: j(5), priorite: 'haute' }],
        ['action', 'Relancer le prestataire', { responsable: 'Camille Test', echeance: j(-4), priorite: 'haute' }],
        ['action', 'Préparer la salle', { debut: j(-3), echeance: j(8), priorite: 'haute' }],
        ['risque', 'Retard du fournisseur', { probabilite: 'probable', impact: 'fort' }],
      ] as const) {
        const r = await b.invoke('items.create', { projectId, typeKey, title, fields } as never);
        if (!r.ok) throw new Error(r.error.message);
      }
    });
    for (const famille of await ongletsProjet(page)) {
      for (const onglet of famille.onglets) {
        await ongletProjet(page, onglet, { exact: true });
        await mesurer(page, `Projet, ${onglet}`, hors);
        const gantt = page.locator('.gantt-switch-option', { hasText: 'Gantt' });
        if (await gantt.count()) {
          await gantt.first().click();
          await expect(page.locator('.wx-bar').first()).toBeVisible();
          await mesurer(page, `Projet, ${onglet}, Gantt`, hors);
          await page.locator('.gantt-switch-option', { hasText: 'Frise' }).first().click();
        }
      }
    }
    await ongletProjet(page, 'Actions', { exact: true });
    await page.getByText('Recenser les besoins du service', { exact: true }).first().click();
    await expect(page.locator('.modal')).toBeVisible();
    await mesurer(page, 'Fiche', hors);
    await page.keyboard.press('Escape');
    // Gestes du menu qui n'ouvrent pas une rubrique.
    const gestes = new Set(['Modifier mon nom', 'Changer d’Espace de travail', 'Rechercher', 'Changer de projet']);
    for (const p of ['Ma journée', 'Portefeuille', 'Studio', 'Paramètres'] as const) {
      await partie(page, p);
      const noms = (await page.locator('[data-space-menu] button.nav-item .nav-label').allInnerTexts()).map((t) => t.trim()).filter((t) => t && !gestes.has(t));
      for (const nom of noms) {
        await rubrique(page, nom);
        await mesurer(page, `${p}, ${nom}`, hors);
      }
    }
    expect(hors).toEqual({});
  } finally {
    await app.close().catch(() => undefined);
  }
});
