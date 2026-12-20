/**
 * S7 (audit de simplicité du 17/12/2026, règle C1) — garde « un seul bouton bleu par page » : le parcours de l'audit
 * (/audit-simplicite-2026-12-17/parcours-audit.spec.ts) ouvre chaque page de chaque partie et chaque rubrique du projet, et
 * compte les boutons bleus visibles (`.btn-primary`, fenêtres de dialogue exclues). Une page en montre au plus un : l'action
 * de la page. Une page sans création n'en montre aucun. Les rubriques sont lues dans les menus au moment de l'essai : une
 * rubrique ajoutée ou un menu remanié (lot S6) est couvert sans changer cet essai.
 *
 * Le premier lancement et la réouverture (lot S1) sont mesurés aussi. Toutes les fautes sont listées ensemble à la fin.
 */
import { expect, test, type Page } from '@playwright/test';
import { launch, sandbox } from './app';
import { deplierGroupes, ouvrirProjet, partie } from './helpers/espaces';
import { ongletProjet } from './helpers/onglets-projet';
import { appelPont } from './helpers/pont';
import { fenetre } from './helpers/sm29-releves';
import { creerDepuisModele } from './helpers/documents-gestes';

function jour(delta: number): string {
  const d = new Date();
  d.setDate(d.getDate() + delta);
  return d.toISOString().slice(0, 10);
}

/** Boutons bleus visibles hors des fenêtres de dialogue (une fenêtre ouverte par la page a sa propre action). */
const BLEUS = `(() => {
  const vis = (e) => { const r = e.getBoundingClientRect(); const s = getComputedStyle(e); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden'; };
  return Array.from(document.querySelectorAll('.btn-primary'))
    .filter((b) => vis(b) && !b.closest('[role=dialog], [role=alertdialog], dialog, .modal, .toast'))
    .map((b) => (b.innerText || b.getAttribute('aria-label') || '?').trim().replace(/\\s+/g, ' '));
})()`;

/**
 * D1 (GES-04, audit du 18/12/2026) : une fenêtre ouverte a, elle aussi, au plus un bouton bleu — son action. Une entrée par fenêtre
 * visible : son nom et ses boutons bleus visibles.
 */
const BLEUS_FENETRES = `(() => {
  const vis = (e) => { const r = e.getBoundingClientRect(); const s = getComputedStyle(e); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden'; };
  return Array.from(document.querySelectorAll('[role=dialog], [role=alertdialog], dialog[open]'))
    .filter((d) => vis(d) && !d.parentElement.closest('[role=dialog], [role=alertdialog], dialog[open]'))
    .map((d) => ({
      nom: (d.getAttribute('aria-label') || (d.querySelector('h1, h2') || {}).textContent || '?').trim(),
      bleus: Array.from(d.querySelectorAll('.btn-primary')).filter(vis).map((b) => (b.innerText || b.getAttribute('aria-label') || '?').trim().replace(/\\s+/g, ' ')),
    }));
})()`;

const fautes: string[] = [];
const vues: string[] = [];

async function mesurer(page: Page, nom: string): Promise<void> {
  await expect(page.locator('.spinner')).toHaveCount(0, { timeout: 15_000 }).catch(() => undefined);
  await page.waitForTimeout(400);
  const bleus = (await page.evaluate(BLEUS)) as string[];
  vues.push(nom);
  if (bleus.length > 1) fautes.push(`${nom} : ${bleus.length} boutons bleus (${bleus.join(' | ')})`);
  for (const f of (await page.evaluate(BLEUS_FENETRES)) as { nom: string; bleus: string[] }[]) {
    if (f.bleus.length > 1) fautes.push(`${nom}, fenêtre « ${f.nom} » : ${f.bleus.length} boutons bleus (${f.bleus.join(' | ')})`);
  }
}

test('C1 : au plus un bouton bleu sur chaque page', async () => {
  test.setTimeout(900_000);
  const s = sandbox();
  let { app, page } = await launch(s);
  await expect(page.getByLabel('Nom de l’espace')).toBeVisible();
  await fenetre(app, 1366, 768, 1);
  await mesurer(page, 'Ouverture / premier lancement');

  await page.getByLabel('Nom de l’espace').fill('Bureau Projets');
  await page.getByLabel('Votre nom').fill('Camille Martin');
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Bureau Projets');
  await mesurer(page, 'Ouverture / espace neuf');
  const plusTard = page.getByRole('button', { name: 'Plus tard' });
  if (await plusTard.count()) await plusTard.first().click();
  await mesurer(page, 'Ouverture / espace neuf, copie remise à plus tard');

  for (const nom of ['Nadia Benali', 'Thomas Girard']) await appelPont(page, 'people.add', { name: nom }).catch(() => undefined);
  const projet = await appelPont<{ id: string }>(page, 'projects.create', { name: 'Refonte de l’intranet', code: 'INTRA', methodKey: 'builtin.phases', fields: {} });
  await appelPont(page, 'projects.create', { name: 'Migration de la messagerie', code: 'MSG', methodKey: 'builtin.simple', fields: {} });
  const creer = (typeKey: string, title: string, fields: Record<string, unknown>) => appelPont(page, 'items.create', { projectId: projet.id, typeKey, title, fields }).catch(() => undefined);
  await creer('action', 'Rédiger le cahier des charges', { responsable: 'Camille Martin', priorite: 'haute', debut: jour(-10), echeance: jour(-2) });
  await creer('action', 'Préparer l’environnement de test', { responsable: 'Thomas Girard', priorite: 'normale', debut: jour(1), echeance: jour(8) });
  await creer('livrable', 'Cahier des charges', { responsable: 'Camille Martin', echeance: jour(10) });
  await creer('jalon', 'Comité de pilotage n°1', { echeance: jour(12) });
  await page.reload();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();

  for (const p of ['Ma journée', 'Portefeuille', 'Studio', 'Paramètres'] as const) {
    await partie(page, p);
    await mesurer(page, `${p} (arrivée)`);
    // Audit du 18/12/2026 (C3) : « Avancé » déplié d'abord ; seules les rubriques comptent, pas le bouton du groupe.
    await deplierGroupes(page);
    const noms = (await page.locator('[data-space-menu] button.nav-item').allInnerTexts()).map((x) => x.trim()).filter(Boolean);
    for (const nom of noms) {
      await partie(page, p);
      await deplierGroupes(page);
      await page.locator('[data-space-menu]').getByRole('button', { name: nom, exact: true }).first().click({ timeout: 5000 });
      await mesurer(page, `${p} / ${nom}`);
      const garde = page.getByRole('dialog', { name: /sans enregistrer/ });
      if (await garde.count()) await page.keyboard.press('Escape');
    }
  }
  const aide = page.locator('.sidebar-bottom').getByRole('button', { name: 'Aide' }).first();
  if (await aide.count()) {
    await aide.click();
    await mesurer(page, 'Aide');
  }

  await partie(page, 'Ma journée');
  await ouvrirProjet(page, 'Refonte de l’intranet');
  await mesurer(page, 'Projet (arrivée)');
  // S6 (D-443) : le menu montre les espaces ; chaque espace porte la liste de ses rubriques (`data-rubriques`).
  const menuProjet = page.getByRole('navigation', { name: 'Menu du projet' });
  const cles = (
    await menuProjet.locator('[data-espace]').evaluateAll((els) => els.map((e) => JSON.parse(e.getAttribute('data-rubriques') ?? '[]') as { key: string; label: string }[]))
  ).flat();
  expect(cles.length).toBeGreaterThan(5);
  for (const { key: cle, label: nom } of cles) {
    await ongletProjet(page, nom, { exact: true, cle });
    await mesurer(page, `Projet / ${nom || cle}`);
    const gantt = page.getByTestId('planning-switch').getByText('Gantt', { exact: true });
    if (await gantt.count()) {
      await gantt.click();
      await mesurer(page, `Projet / ${nom || cle} (Gantt)`);
      await page.getByTestId('planning-switch').getByText('Frise', { exact: true }).click().catch(() => undefined);
    }
  }

  // D1 (GES-04, audit du 18/12/2026) : les écrans les plus chargés, que le parcours des menus n'ouvre pas.
  // Réunion d'hier encore « Planifiée » (« À clore »), ouverte, chacun de ses onglets.
  await appelPont(page, 'meetings.schedule', { projectId: projet.id, title: 'Comité de bascule', date: jour(-1) });
  await ongletProjet(page, 'Réunions', { exact: true });
  await expect(page.getByTestId('meeting-to-close')).toBeVisible();
  await mesurer(page, 'Projet / Réunions (réunion passée à clore)');
  await page.locator('.meetings-list').getByRole('button', { name: /Comité de bascule/ }).first().click();
  const reunion = page.locator('.meetings-meeting').first();
  await expect(reunion).toBeVisible();
  await mesurer(page, 'Projet / Réunions / réunion ouverte');
  for (const onglet of await reunion.getByRole('tab').allInnerTexts()) {
    await reunion.getByRole('tab', { name: onglet.trim(), exact: true }).first().click().catch(() => undefined);
    await mesurer(page, `Projet / Réunions / réunion ouverte, onglet « ${onglet.trim()} »`);
  }
  // Fenêtre « Créer un livrable » (une ligne par modèle, un seul « Créer ce livrable »).
  await ongletProjet(page, 'Documents', { exact: true });
  await creerDepuisModele(page, 'Créer un livrable…'); // C2 : rangé sous « Créer à partir d’un modèle… »
  await expect(page.getByRole('dialog', { name: 'Créer un livrable' })).toBeVisible();
  await mesurer(page, 'Projet / Documents / fenêtre « Créer un livrable »');
  await page.keyboard.press('Escape');
  // Fiche d'une action existante (commentaire « Publier » et « Enregistrer »).
  await ongletProjet(page, 'Liste des tâches', { exact: true });
  await page.getByText('Rédiger le cahier des charges').first().click();
  await expect(page.getByRole('dialog').first()).toBeVisible();
  await mesurer(page, 'Projet / Actions / fiche d’une action');
  await page.keyboard.press('Escape');
  await app.close();

  ({ app, page } = await launch(s));
  await fenetre(app, 1366, 768, 1);
  await expect(page.locator('#ws-unlock-password, input[type=password]').first()).toBeVisible();
  await mesurer(page, 'Ouverture / réouverture');
  await app.close();

  expect(vues.length).toBeGreaterThan(50);
  expect(fautes, `Pages avec plus d’un bouton bleu :\n${fautes.join('\n')}`).toEqual([]);
});
