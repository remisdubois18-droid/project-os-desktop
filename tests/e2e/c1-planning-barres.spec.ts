/**
 * C1 de l'audit du 18/12/2026 (planning en barres), sur l'application assemblée :
 * - PIL-04 : seule la tâche en retard est rouge dans le Gantt (« En retard » écrit) ; les tâches critiques n'ont ni rouge ni « ! », et ne sont
 *   entourées de gris qu'avec « Chemin critique seulement » coché ; une échéance un dimanche est signalée dans la fiche ;
 * - PIL-08 : colonne « Tâche » à gauche du diagramme, diagramme à la hauteur de ses lignes, tableau sur ses colonnes de base ;
 * - PIL-07 : frise avec réglages repliés sous « Affichage », phrase des jours grisés repliée ;
 * - PIL-09 : « Lier deux tâches » mène au formulaire de la rubrique « Dépendances », qui lie avec ses options avancées.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { launch, sandbox, shot } from './app';
import { ongletProjet } from './helpers/onglets-projet';
import { ouvrirProjet } from './helpers/espaces';

async function api<T>(page: Page, method: string, params: unknown): Promise<T> {
  return page.evaluate(
    async ({ method, params }) => {
      const b = (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs;
      const r = await b.invoke(method as never, params as never);
      if (!r.ok) throw new Error(r.error.message);
      return r.data as never;
    },
    { method, params },
  ) as Promise<T>;
}
type ItemLite = { id: string; ref: string; title: string };
type LinkLite = { id: string; fromId: string; toId: string; dependencyType?: string; lagDays?: number };

const iso = (offset: number) => {
  const d = new Date();
  d.setHours(12, 0, 0, 0);
  d.setDate(d.getDate() + offset);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
/** Prochain dimanche (au moins dans 7 jours). */
const nextSunday = () => {
  const d = new Date();
  d.setHours(12, 0, 0, 0);
  d.setDate(d.getDate() + 7 + ((7 - d.getDay()) % 7));
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

test('C1 : rouge = retard, colonne « Tâche », frise repliée, un seul formulaire « Lier deux tâches »', async () => {
  test.setTimeout(300_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.getByLabel('Nom de l’espace').fill('Barres');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Barres'));
  await page.getByLabel('Votre nom').fill('Camille');
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
  // Méthode simple : l'action a une échéance (rôle « due »), donc un retard au sens du noyau.
  const projectId = (await api<{ id: string }>(page, 'projects.create', { name: 'Déménagement', methodKey: 'builtin.simple', fields: {} })).id;
  const mk = (title: string, fields: Record<string, string>) => api<ItemLite>(page, 'items.create', { projectId, typeKey: 'action', title, fields });
  await ouvrirProjet(page, 'Déménagement');
  // A : en retard (échéance passée). B puis C : chaîne critique à venir.
  const A = await mk('Trier les cartons', { debut: iso(-10), echeance: iso(-3) });
  const B = await mk('Emballer la vaisselle', { debut: iso(5), echeance: iso(8) });
  const C = await mk('Charger le camion', { debut: iso(9), echeance: iso(10) });
  await api(page, 'links.create', { projectId, fromId: C.id, toId: B.id, kind: 'depends_on' });

  // ---- Gantt (PIL-04, PIL-08)
  await ongletProjet(page, 'Planning', { exact: true });
  await page.getByRole('radiogroup', { name: 'Affichage du planning' }).getByRole('radio', { name: 'Gantt' }).check();
  // D6 (PIL-01, D-479) : Méthode simple 1.15.0 — chemin critique, colonnes et « Autres commandes » sous « Planification avancée ».
  await page.getByTestId('gantt-advanced-toggle').click();
  const view = page.getByTestId('gantt-view');
  const chart = page.getByRole('region', { name: 'Diagramme de Gantt' });
  const bar = (it: ItemLite) => chart.locator(`.wx-bar[data-task-id=":${it.id}"]`);
  await expect(chart.locator('.wx-bar[data-task-id]')).toHaveCount(3);
  // Colonne « Tâche » : en-tête écrit, un nom entier par ligne, « En retard » écrit devant la tâche en retard.
  await expect(chart.getByText('Tâche', { exact: true })).toBeVisible();
  const names = chart.getByTestId('gantt-name-cell');
  await expect(names).toHaveCount(3);
  await expect(names.filter({ hasText: `${A.ref} Trier les cartons` })).toContainText('En retard');
  await expect(names.filter({ hasText: `${B.ref} Emballer la vaisselle` })).not.toContainText('En retard');
  // Rouge = retard seul : A rouge, B et C (critiques, en avance) ni rouges ni « ! ».
  const bg = (it: ItemLite) => bar(it).evaluate((el) => (globalThis as unknown as { getComputedStyle(e: unknown): { backgroundColor: string; outlineStyle: string } }).getComputedStyle(el));
  const danger = await page.evaluate(() => {
    const g = globalThis as unknown as { document: { createElement(t: string): { style: { color: string } }; body: { appendChild(e: unknown): void; removeChild(e: unknown): void } }; getComputedStyle(e: unknown): { color: string } };
    const el = g.document.createElement('span');
    el.style.color = 'var(--danger)';
    g.document.body.appendChild(el);
    const c = g.getComputedStyle(el).color;
    g.document.body.removeChild(el);
    return c;
  });
  await expect.poll(async () => (await bg(A)).backgroundColor).toBe(danger);
  expect((await bg(B)).backgroundColor).not.toBe(danger);
  await expect(bar(B).locator('[data-pos-critical="true"]')).toBeAttached();
  await expect(bar(B)).not.toContainText('!');
  expect((await bg(B)).outlineStyle).toBe('none');
  // Hauteur : trois lignes, pas de grille vide jusqu'à 520 px.
  const h = (await chart.locator('.wx-gantt').first().boundingBox())!.height;
  expect(h).toBeLessThan(300);
  // Tableau sur ses colonnes de base ; « Toutes les colonnes » montre le reste.
  await expect(view.getByTestId('gantt-total-float')).toHaveCount(0);
  await expect(view.locator(`tr[data-row-id="${A.id}"]`)).toContainText('En retard');
  await shot(page, 'c1-gantt-retard-rouge');
  // « Chemin critique seulement » : B et C, entourés de tirets gris (jamais de rouge).
  await view.getByTestId('gantt-critical-only').check();
  await expect(chart.locator('.wx-bar[data-task-id]')).toHaveCount(2);
  await expect.poll(async () => (await bg(B)).outlineStyle).toBe('dashed');
  expect((await bg(B)).backgroundColor).not.toBe(danger);
  await shot(page, 'c1-gantt-chemin-critique');
  await view.getByTestId('gantt-critical-only').uncheck();
  await view.getByTestId('gantt-all-columns').check();
  await expect(view.locator(`tr[data-row-id="${B.id}"]`).getByTestId('gantt-critical')).toHaveText('oui');

  // ---- Un seul formulaire de lien (PIL-09)
  await expect(view.getByRole('button', { name: 'Ajouter le lien' })).toHaveCount(0);
  await view.getByTestId('gantt-link-tasks').click();
  const form = page.getByTestId('link-tasks-form');
  await expect(form).toBeVisible();
  await expect(form.getByLabel('Cette tâche')).toBeFocused();
  await form.getByLabel('Cette tâche').selectOption({ label: `${B.ref} — Emballer la vaisselle` });
  await form.getByLabel('attend la fin de').selectOption({ index: 1 });
  const targetLabel = await form.getByLabel('attend la fin de').locator('option:checked').textContent();
  expect(targetLabel).toContain(A.ref);
  await form.getByText('Options avancées').click();
  await form.getByTestId('link-tasks-type').selectOption('ss');
  await expect(form.getByLabel('attend le début de')).toBeVisible();
  await form.getByTestId('link-tasks-gap').fill('999');
  await form.getByRole('button', { name: 'Lier les deux tâches' }).click();
  await expect(form).toContainText('Jours d’écart : un nombre entier, de −365 à 365.');
  await form.getByTestId('link-tasks-gap').fill('2');
  await shot(page, 'c1-lier-deux-taches');
  await form.getByRole('button', { name: 'Lier les deux tâches' }).click();
  await expect(page.getByRole('status').filter({ hasText: `Tâches liées : ${B.ref} attend le début de ${A.ref}, 2 jours d’attente.` })).toBeVisible();
  await expect.poll(async () => (await api<LinkLite[]>(page, 'links.list', { projectId, kind: 'depends_on' })).find((l) => l.fromId === B.id && l.toId === A.id)).toMatchObject({ dependencyType: 'ss', lagDays: 2 });

  // ---- Fiche : échéance un dimanche signalée, sans bloquer (PIL-04)
  const sunday = nextSunday();
  await ongletProjet(page, 'Planning', { exact: true });
  await page.getByRole('radiogroup', { name: 'Affichage du planning' }).getByRole('radio', { name: 'Frise' }).check();

  // ---- Frise (PIL-07) : réglages repliés, phrase des jours grisés repliée, un seul « Exporter… »
  await expect(page.getByRole('radiogroup', { name: 'Échelle du temps' })).toHaveCount(0);
  await expect(page.getByTestId('timeline-display-toggle')).toContainText('Affichage · automatique, sans regroupement');
  await expect(page.getByTestId('timeline-days-sentence')).toBeHidden();
  await expect(page.getByRole('button', { name: 'Exporter…' })).toHaveCount(1);
  await shot(page, 'c1-frise-repliee');
  await page.getByTestId('timeline-display-toggle').click();
  await expect(page.getByRole('radiogroup', { name: 'Échelle du temps' })).toBeVisible();
  // La méthode simple n'a pas de tableau pour les actions : « Colonne » n'est pas proposé.
  await expect(page.getByRole('radiogroup', { name: 'Regrouper par' }).getByRole('radio')).toHaveCount(3);
  await expect(page.getByRole('radiogroup', { name: 'Regrouper par' })).not.toContainText('Colonne');

  await page.locator('.timeline-row').filter({ hasText: C.ref }).locator('.timeline-label-col button').click();
  const due = page.locator('#item-f-echeance');
  await expect(due).toBeVisible();
  await due.fill(sunday);
  await expect(page.getByTestId('item-off-day')).toContainText('Dimanche');
  await expect(page.getByTestId('item-off-day')).toContainText('jour non travaillé de l’équipe. Gardez cette date si c’est voulu.');
  await shot(page, 'c1-echeance-dimanche');
  await app.close();
});
