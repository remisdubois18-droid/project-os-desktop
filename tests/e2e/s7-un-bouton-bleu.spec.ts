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
import { ouvrirProjet, partie } from './helpers/espaces';
import { ongletProjet } from './helpers/onglets-projet';
import { appelPont } from './helpers/pont';
import { phrasesARevoir } from './helpers/phrases';
import { fenetre } from './helpers/sm29-releves';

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

const fautes: string[] = [];
/** NOV-04 et NOV-22 (audit du 21/12/2026) : phrases trop longues ou mots bannis, mesurés sur les mêmes pages. */
const phrases: string[] = [];
const vues: string[] = [];

async function mesurer(page: Page, nom: string): Promise<void> {
  await expect(page.locator('.spinner')).toHaveCount(0, { timeout: 15_000 }).catch(() => undefined);
  await page.waitForTimeout(400); // attente voulue : rendus qui suivent le chargement, sans signe commun aux écrans
  const bleus = (await page.evaluate(BLEUS)) as string[];
  vues.push(nom);
  for (const f of await phrasesARevoir(page)) phrases.push(`${nom} : ${f}`);
  if (bleus.length > 1) fautes.push(`${nom} : ${bleus.length} boutons bleus (${bleus.join(' | ')})`);
}

test('C1 : au plus un bouton bleu sur chaque page ; NOV-22 : phrases courtes, sans mot banni', async () => {
  test.setTimeout(900_000);
  const s = sandbox();
  let { app, page } = await launch(s);
  await expect(page.getByLabel('Nom de l’Espace de travail')).toBeVisible();
  await fenetre(app, 1366, 768, 1);
  await mesurer(page, 'Ouverture / premier lancement');

  await page.getByLabel('Nom de l’Espace de travail').fill('Bureau Projets');
  await page.getByLabel('Votre nom').fill('Camille Martin');
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Bureau Projets');
  await mesurer(page, 'Ouverture / espace neuf');
  const plusTard = page.getByRole('button', { name: 'Plus tard' });
  if (await plusTard.count()) await plusTard.first().click();
  await mesurer(page, 'Ouverture / espace neuf, copie remise à plus tard');

  for (const nom of ['Nadia Benali', 'Thomas Girard']) await appelPont(page, 'people.add', { name: nom }).catch(() => undefined);
  const projet = await appelPont<{ id: string }>(page, 'projects.create', { name: 'Refonte de l’intranet', code: 'INTRA', methodKey: 'builtin.phases', fields: {} });
  await appelPont(page, 'projects.create', { name: 'Renouvellement de la messagerie', code: 'MSG', methodKey: 'builtin.simple', fields: {} });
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
    const noms = (await page.locator('[data-space-menu] button').allInnerTexts()).map((x) => x.trim()).filter(Boolean);
    for (const nom of noms) {
      await partie(page, p);
      await page.locator('[data-space-menu]').getByRole('button', { name: nom, exact: true }).first().click({ timeout: 5000 });
      await mesurer(page, `${p} / ${nom}`);
      const garde = page.getByRole('dialog', { name: /sans enregistrer|^Mes favoris/ });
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
  await app.close();

  ({ app, page } = await launch(s));
  await fenetre(app, 1366, 768, 1);
  await expect(page.locator('#ws-unlock-password, input[type=password]').first()).toBeVisible();
  await mesurer(page, 'Ouverture / réouverture');
  await app.close();

  expect(vues.length).toBeGreaterThan(50);
  expect.soft(phrases, `Phrases de plus de 25 mots ou mots bannis :\n${phrases.join('\n')}`).toEqual([]);
  expect(fautes, `Pages avec plus d’un bouton bleu :\n${fautes.join('\n')}`).toEqual([]);
});
