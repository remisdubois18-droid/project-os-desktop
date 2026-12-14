/**
 * BAO-19, étapes 1 et 2 (UC-16, UC-11, UC-07 en partie) — sur le produit construit : la personne écrit le bloc `modules.agile`
 * par l'emplacement « Suivi agile » du brouillon (choix des types et des champs), enregistre et publie ; l'onglet « Suivi des sprints »
 * n'apparaît que pour la méthode qui porte le bloc ; deux sprints, totaux lus à l'écran (engagé, fait, restant, carnet), élément
 * annulé exclu, vélocité (phrase, barres « engagé / fait » et tableau équivalent), clic qui ouvre une fiche, thème sombre, et
 * aucune requête hors du poste. Dates fixes (janvier 2031) : aucun essai ne dépend du jour.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { iterationsCourtes_2_0_0 } from '../../src/core/methods/library/iterations-courtes-2.0.0';
import { launch, sandbox, shot } from './app';
import { ouvrirReglagesDetailles } from './helpers/studio-reglages';
import { ongletProjet, ongletsProjet } from './helpers/onglets-projet';

async function api<T>(page: Page, method: string, params: unknown): Promise<T> {
  return page.evaluate(
    async ({ method, params }) => {
      const b = (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs;
      const r = await b.invoke(method as never, params as never);
      if (!r.ok) throw new Error(`${method} : ${r.error.message}`);
      return r.data as never;
    },
    { method, params },
  ) as Promise<T>;
}
type ItemLite = { id: string; ref: string; title: string; rev: number };
const nav = (page: Page) => page.getByRole('navigation', { name: 'Navigation de l’espace' });

/** Fait passer un élément par les statuts donnés (transitions existantes de la méthode). */
async function walk(page: Page, item: ItemLite, states: string[]): Promise<void> {
  for (const to of states) {
    const cur = await api<ItemLite>(page, 'items.get', { id: item.id });
    await api(page, 'items.transition', { id: item.id, rev: cur.rev, to, ...(to === 'abandonnee' ? { comment: 'Essai' } : {}) });
  }
}

test('Suivi agile : bloc écrit dans le Studio, onglet « Suivi des sprints », totaux, vélocité, fiche ouverte, thème sombre, aucune requête hors du poste', async () => {
  test.setTimeout(300_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  const requests: string[] = [];
  page.context().on('request', (r) => requests.push(r.url()));
  page.on('request', (r) => requests.push(r.url()));
  const erreurs: string[] = [];
  page.on('pageerror', (e) => erreurs.push(e.message));

  await page.getByLabel('Nom de l’espace').fill('Agile');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Agile'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(nav(page)).toBeVisible();
  // Méthode de la bibliothèque (figée, sans bloc) importée telle quelle, puis copiée dans un brouillon.
  await api(page, 'methods.importDefinition', { definition: iterationsCourtes_2_0_0 });
  const draft = await api<{ key: string; version: string }>(page, 'methods.createDraft', { from: { key: 'pret.iterations_courtes', version: '2.0.0' }, key: 'essai.agile', name: 'Agile d’essai' });

  // 1. Studio : emplacement « Suivi agile », choix de la personne, rien d'enregistré avant « Enregistrer le brouillon ».
  await nav(page).getByRole('button', { name: 'Méthodes', exact: true }).click();
  await page.getByRole('button', { name: `Modifier « Agile d’essai » v${draft.version}` }).click();
  await ouvrirReglagesDetailles(page);
  await page.getByRole('tab', { name: 'Types d’éléments' }).click();
  await page.getByText('Suivi agile (sprints et points)').click();
  await page.getByLabel('Type qui représente le sprint').selectOption({ label: 'Sprint' });
  await page.getByLabel('Type qui porte les points').selectOption({ label: 'Élément du carnet' });
  await page.getByLabel('Champ des points (nombre)').selectOption({ label: 'Estimation (points)' });
  await page.getByLabel('Champ qui relie l’élément à son sprint').selectOption({ label: 'Sprint' });
  await expect(page.getByLabel('Unité affichée (exemple, modifiable)')).toHaveValue('points');
  await page.getByLabel('Sprints terminés pris dans la vélocité moyenne (exemple, modifiable)').fill('2');
  await page.getByRole('button', { name: 'Écrire le suivi agile dans le brouillon' }).click();
  const before = await api<{ definition: { modules?: Record<string, unknown> } }>(page, 'methods.get', { key: draft.key, version: draft.version });
  expect(before.definition.modules?.agile).toBeUndefined();
  await page.getByRole('button', { name: 'Enregistrer le brouillon' }).click();
  await expect(page.getByText('Toutes les modifications sont enregistrées')).toBeVisible();
  const saved = await api<{ definition: { modules?: Record<string, unknown> } }>(page, 'methods.get', { key: draft.key, version: draft.version });
  expect(saved.definition.modules?.agile).toEqual({ sprintType: 'sprint', items: [{ typeKey: 'histoire', pointsField: 'estimation', sprintField: 'sprint' }], unit: 'points', velocityWindow: 2 });
  expect(saved.definition.modules?.meetings).toBeDefined();
  await shot(page, 'bao19-studio-suivi-agile');
  await page.getByRole('button', { name: 'Publier…' }).click();
  await page.getByRole('dialog').getByRole('button', { name: `Publier définitivement la version ${draft.version}` }).click();
  await expect(page.getByRole('heading', { name: new RegExp(`Agile d’essai v${draft.version.replace(/\./g, '\\.')}`) })).toBeVisible();

  // 2. Données : deux sprints (le premier terminé), éléments du carnet.
  const project = await api<{ id: string }>(page, 'projects.create', { name: 'Portail citoyen', methodKey: draft.key });
  const other = await api<{ id: string }>(page, 'projects.create', { name: 'Sans suivi agile', methodKey: 'pret.iterations_courtes' });
  expect(other.id).toBeTruthy();
  const mk = (typeKey: string, title: string, fields: Record<string, unknown>) => api<ItemLite>(page, 'items.create', { projectId: project.id, typeKey, title, fields });
  const s1 = await mk('sprint', 'Sprint 1', { debut: '2031-01-06', fin: '2031-01-17', objectif_sprint: 'Déclarer un incident', bilan: 'Fait' });
  const s2 = await mk('sprint', 'Sprint 2', { debut: '2031-01-20', fin: '2031-01-31', objectif_sprint: 'Suivre un incident' });
  const crit = { criteres_acceptation: 'Accusé de réception' };
  const a = await mk('histoire', 'Formulaire de déclaration', { ...crit, estimation: 5, sprint: s1.id });
  const b = await mk('histoire', 'Accusé de réception', { ...crit, estimation: 3, sprint: s1.id });
  const c = await mk('histoire', 'Carte des incidents', { ...crit, estimation: 8, sprint: s2.id });
  const d = await mk('histoire', 'Notifications', { ...crit, estimation: 2, sprint: s2.id });
  const e = await mk('histoire', 'Export', { ...crit, estimation: 13, sprint: s2.id });
  await mk('histoire', 'Statistiques', { ...crit, estimation: 5 });
  await mk('histoire', 'Idée non estimée', {});
  await walk(page, a, ['prete', 'en_cours', 'terminee']);
  await walk(page, b, ['prete', 'en_cours', 'terminee']);
  await walk(page, d, ['prete', 'en_cours', 'terminee']);
  await walk(page, c, ['prete', 'en_cours']);
  await walk(page, e, ['abandonnee']);
  await walk(page, s1, ['en_cours', 'termine']);
  await walk(page, s2, ['en_cours']);

  // 3. Onglet « Suivi des sprints » : absent sans bloc, présent avec.
  await nav(page).getByRole('button', { name: 'Projets', exact: true }).click();
  await page.getByRole('button', { name: 'Tous', exact: true }).click();
  await page.locator('.project-card', { hasText: 'Sans suivi agile' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Sans suivi agile' })).toBeVisible();
  await expect.poll(async () => (await ongletsProjet(page)).flatMap((f) => f.onglets)).not.toContain('Suivi des sprints');
  await nav(page).getByRole('button', { name: 'Projets', exact: true }).click();
  await page.getByRole('button', { name: 'Tous', exact: true }).click();
  await page.locator('.project-card', { hasText: 'Portail citoyen' }).click();
  await ongletProjet(page, 'Suivi des sprints', { exact: true });
  const tab = page.locator('[data-agile="onglet"]');
  const row1 = tab.locator(`tr[data-sprint="${s1.ref}"]`);
  const row2 = tab.locator(`tr[data-sprint="${s2.ref}"]`);
  await expect(row1.locator('[data-total="engage"]')).toHaveText('8 points');
  await expect(row1.locator('[data-total="fait"]')).toHaveText('8 points');
  await expect(row1.locator('[data-total="restant"]')).toHaveText('0 points');
  await expect(row1).toContainText('terminé');
  await expect(row2.locator('[data-total="engage"]')).toHaveText('10 points');
  await expect(row2.locator('[data-total="fait"]')).toHaveText('2 points');
  await expect(row2.locator('[data-total="restant"]')).toHaveText('8 points');
  await expect(tab.locator('[data-agile="perimetre"]')).toContainText('1 élément annulé est exclu des totaux.');
  await expect(tab.locator('[data-total="carnet"]')).toContainText('5 points pour 2 éléments ni faits ni annulés, rangés dans aucun sprint (dont 1 élément sans points).');
  await expect(tab.locator('[data-agile="velocite-phrase"]')).toHaveText(
    'Vélocité moyenne sur 1 sprint terminé (la méthode en prévoit 2) : 8 points, d’après l’appartenance actuelle des éléments aux sprints.',
  );
  const chart = tab.locator('[data-chart="agile-velocite"]');
  await expect(chart).toHaveAttribute('data-chart-status', 'ready');
  await expect(chart.locator('table.chart-table')).toContainText(`${s1.ref} · Sprint 1`);
  await expect(chart.locator('[data-chart-description]')).toContainText('engagé 8 points, fait 8 points');

  // 4. Un clic sur un sprint ou un élément ouvre sa fiche.
  await row2.getByRole('button', { name: `${s2.ref} · Sprint 2` }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toContainText('Sprint 2');
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await tab.getByText(`Éléments de ${s2.ref} · Sprint 2`).click();
  await tab.getByRole('button', { name: `${c.ref} · Carte des incidents` }).click();
  await expect(page.getByRole('dialog')).toContainText('Carte des incidents');
  await page.keyboard.press('Escape');

  // 5. Thème sombre : jetons existants relus (fond de la section différent du thème clair).
  const surface = () => page.evaluate(`getComputedStyle(document.querySelector('section[data-agile="totaux"]')).backgroundColor`) as Promise<string>;
  const light = await surface();
  await page.evaluate(() => (globalThis as unknown as { document: { documentElement: { setAttribute(n: string, v: string): void } } }).document.documentElement.setAttribute('data-theme', 'dark'));
  await expect.poll(surface).not.toBe(light);
  await shot(page, 'bao19-sprints-sombre');
  await page.evaluate(() => (globalThis as unknown as { document: { documentElement: { setAttribute(n: string, v: string): void } } }).document.documentElement.setAttribute('data-theme', 'light'));

  // 6. Aucune requête hors du poste ; aucune erreur de page.
  const outside = requests.filter((u) => !/^(file|data|blob|devtools|chrome-extension|about):/i.test(u));
  expect(outside).toEqual([]);
  expect(erreurs).toEqual([]);
  await app.close();
});
