/**
 * BAO-24, étape 2b et relance 2 de 2a (UC-18 ; D-274, réponses 18 et 19 ; règle des fuites D-267) — application construite :
 * section « Valeur acquise » de l'onglet Budget. Postes simulés, jamais Windows. La date d'état est celle du jour : la tâche est donc placée dans une
 * semaine passée (du lundi au vendredi, cinq semaines avant aujourd'hui), pour que tout son prévu soit échu.
 *
 *   « Recette » : Paul (500 €/j), charge 4 j → coût budgété 2 000 € ; non terminée ; reste à faire jamais réestimé.
 *   4 j passés sur 4 prévus : reste calculé 0, non terminée → jamais 100 %, au plus 90 % (réponse 19) : VP 2 000 €, VA 1 800 €,
 *     CR 2 000 €, CPI 0,90, SPI 0,90, projection 2 222,22 € — copie d'écran `bao24-01-…`.
 *   5 j passés sur 4 prévus (exemple du propriétaire) : plafond 4 ÷ 5 = 80 % → VA 1 600 €, CR 2 500 €, CPI 0,64, SPI 0,80.
 *   Ligne « Licences » (prévu 1 000 €) : la méthode ne date pas ses lignes → écartée, dite à part.
 *
 * Les cas de comptes limités (taux, valeur acquise non lue) ont été retirés avec le travail en équipe (D-313).
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { withRecommendedFinance } from '../../src/core/finance/recommended';
import { isoToday, launch, sandbox, shot } from './app';
import { ouvrirProjet, nouveauProjet } from './helpers/espaces';
import { ongletProjet } from './helpers/onglets-projet';
import { deplierDetailBudget } from './helpers/blocs-replies';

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

/** Lundi de la semaine située cinq semaines avant aujourd'hui, puis les quatre jours suivants (calcul en jours civils, sans fuseau). */
function pastWeek(): string[] {
  const [y, m, d] = isoToday().split('-').map(Number) as [number, number, number];
  const today = new Date(Date.UTC(y, m - 1, d));
  const monday = new Date(today.getTime() - (((today.getUTCDay() + 6) % 7) + 35) * 86_400_000);
  return [0, 1, 2, 3, 4].map((k) => {
    const x = new Date(monday.getTime() + k * 86_400_000);
    return `${x.getUTCFullYear()}-${String(x.getUTCMonth() + 1).padStart(2, '0')}-${String(x.getUTCDate()).padStart(2, '0')}`;
  });
}

test('budget : section « Valeur acquise » (4 j sur 4, plafond à 5 j, compte sans les taux, compte sans le droit)', async () => {
  test.setTimeout(300_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’Espace de travail').fill('Valeur acquise');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Valeur acquise'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
  const draft = await api<{ key: string; version: string; definition: MethodDefinition }>(page, 'methods.createDraft', { from: { key: 'builtin.simple', version: '1.3.0' }, key: 'test.bao24e', name: 'Méthode valeur acquise' });
  await api(page, 'methods.updateDraft', { key: draft.key, version: draft.version, definition: withRecommendedFinance(draft.definition) });
  await api(page, 'methods.publish', { key: draft.key, version: draft.version });
  await nouveauProjet(page);
  await page.getByRole('radio', { name: /Méthode valeur acquise/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill('Refonte intranet');
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Refonte intranet' })).toBeVisible();
  const projectId = (await api<{ id: string; name: string }[]>(page, 'projects.list', {})).find((p) => p.name === 'Refonte intranet')!.id;
  const paul = (await api<{ people: { id: string; name: string }[] }>(page, 'people.add', { name: 'Paul Petit' })).people.find((p) => p.name === 'Paul Petit')!.id;
  const week = pastWeek();
  const recette = await api<{ id: string }>(page, 'items.create', { projectId, typeKey: 'action', title: 'Recette', fields: { responsable: 'Paul Petit', charge: 4, debut: week[0], echeance: week[4] } });
  await api(page, 'items.create', { projectId, typeKey: 'ligne_budgetaire', title: 'Licences', fields: { montant_prevu: 1000 } });
  await api(page, 'resources.setRate', { personId: paul, amount: 500, currency: '€', unit: 'j' });
  const spend = (day: string) => api(page, 'timesheets.setFor', { projectId, personId: paul, entries: [{ itemId: recette.id, day, quantity: 1 }] });
  for (const day of week.slice(0, 4)) await spend(day);

  const section = page.locator('[data-finance="valeur-acquise"]');
  const kpi = (key: string) => section.locator(`[data-finance="valeur-acquise-${key}"] .finance-kpi-value`);
  /** Titre de la section en haut de l'écran : la copie d'écran montre les chiffres, puis la règle de calcul. */
  const top = () => section.locator('h2').first().evaluate((el) => el.scrollIntoView({ block: 'start' }));
  const open = async () => {
    await page.reload();
    await ouvrirProjet(page, 'Refonte intranet');
    await ongletProjet(page, 'Budget');
    // NOV-12 (audit du 21/12) : la valeur acquise est sous « Détail des calculs », replié.
    await deplierDetailBudget(page);
  };

  // 4 j passés sur 4 prévus, non terminée, reste seulement calculé : au plus 90 % (D-274, réponse 19) → VA 1 800 €.
  await open();
  await expect(section).toHaveAttribute('data-finance-ev', 'counted');
  const [y, m, d] = isoToday().split('-');
  // Date d'état : jour UTC lu par le serveur ; autour de minuit, il peut être la veille ou le lendemain du jour local.
  await expect(section.locator('[data-finance="valeur-acquise-date"]')).toHaveText(/^Date d’état\s: \d{2}\/\d{2}\/\d{4}$/);
  if (new Date().getUTCHours() >= 3 && new Date().getUTCHours() < 21) await expect(section.locator('[data-finance="valeur-acquise-date"]')).toHaveText(`Date d’état : ${d}/${m}/${y}`);
  await expect(kpi('plannedValue')).toHaveText(/^2\s000,00\s€$/);
  await expect(kpi('earnedValue')).toHaveText(/^1\s800,00\s€$/);
  await expect(kpi('actualCost')).toHaveText(/^2\s000,00\s€$/);
  await expect(kpi('budgetAtCompletion')).toHaveText(/^2\s000,00\s€$/);
  await expect(kpi('cpi')).toHaveText('0,90');
  await expect(kpi('spi')).toHaveText('0,90');
  await expect(section.locator('[data-finance="valeur-acquise-regle"]')).toContainText('au plus 90 % ; quand le temps passé dépasse le prévu, au plus prévu ÷ passé');
  await expect(section.locator('[data-finance="valeur-acquise-regle"]')).toContainText(/Projection par la valeur acquise\s: 2\s222,22/);
  await expect(section.locator('[data-finance="valeur-acquise-notes"]')).toContainText('celui du jour de chaque travail');
  await expect(section.locator('[data-finance="valeur-acquise-ecartes"]')).toContainText('hors de la valeur acquise');
  await expect(section.locator('[data-finance="valeur-acquise-periodes"] tbody tr').first()).toBeVisible();
  await expect(section.locator('[data-chart="valeur-acquise"]')).toBeVisible();
  // Aucun nom de personne ni titre de tâche (le taux de 500 € ne se lit nulle part ; « 500 € » peut être une graduation du graphique).
  await expect(section).not.toContainText(/Paul|Recette|taux de/);
  // La section suit le coût des ressources ; la prévision de BAO-8 garde son coût final estimé (lignes seules : 1 000 €).
  await expect(page.locator('[data-finance="cout-ressources"] ~ [data-finance="valeur-acquise"]')).toHaveCount(1);
  await expect(page.locator('[data-finance="prevision-forecast"] .finance-kpi-value')).toHaveText(/^1\s000,00\s€$/);
  await top();
  await shot(page, 'bao24-01-valeur-acquise-4j-sur-4', { hideNotifications: true });

  // 5 j passés sur 4 prévus : exemple du propriétaire (réponse 18) → 80 %, 1 600 €.
  await spend(week[4]!);
  await expect(kpi('earnedValue')).toHaveText(/^1\s600,00\s€$/);
  await expect(kpi('actualCost')).toHaveText(/^2\s500,00\s€$/);
  await expect(kpi('cpi')).toHaveText('0,64');
  await expect(kpi('spi')).toHaveText('0,80');
  await expect(section.locator('[data-finance="valeur-acquise-cpi"]')).toContainText('moins de 1 : plus cher que prévu.');
  await top();
  await shot(page, 'bao24-02-valeur-acquise-5j-sur-4', { hideNotifications: true });

  // Courbe en S (BAO-24 étape 3, FINITIONS-D280 F1) : trois courbes (forme `line` du modèle commun), aucune barre ; le tableau
  // par période reste ; le tableau équivalent et la phrase de l'enveloppe commune disent les trois séries.
  const chart = section.locator('[data-chart="valeur-acquise"]');
  await expect(chart).toHaveAttribute('data-chart-status', 'ready');
  const svg = chart.locator('.chart-canvas svg');
  for (const label of ['Valeur planifiée cumulée', 'Valeur acquise cumulée', 'Coût réel cumulé']) await expect(svg).toContainText(label);
  // Une courbe est un chemin ouvert, sans remplissage, de trait 2 (forme `line` du modèle commun) ; la grille et les axes ont un trait 1,
  // une barre est un chemin rempli. Coût réel : trait plein ; valeur planifiée : trait pointillé (distinguée autrement que par la couleur).
  const paths = await svg.locator('path').evaluateAll((list) =>
    list.map((p) => ({ fill: p.getAttribute('fill'), width: p.getAttribute('stroke-width'), dash: p.getAttribute('stroke-dasharray'), d: p.getAttribute('d') ?? '' })),
  );
  const curves = paths.filter((p) => (p.fill === 'none' || p.fill === null) && p.width === '2' && /L/.test(p.d));
  expect(curves.filter((p) => !p.dash).length).toBeGreaterThanOrEqual(1);
  expect(curves.filter((p) => p.dash).length).toBeGreaterThanOrEqual(1);
  await expect(section.locator('[data-finance="valeur-acquise-periodes"]')).toBeVisible();
  await expect(chart.locator('[data-chart-description]')).toContainText('Valeur acquise : courbe en S des cumuls par période');
  // D-1053 : la fin du mois dernier d'un clic, une date au clavier, puis aujourd'hui.
  const stateDate = page.locator('[data-finance="valeur-acquise-date"]');
  const now = await stateDate.innerText();
  await page.getByRole('button', { name: 'Fin du mois dernier' }).click();
  await expect(stateDate).not.toHaveText(now);
  await expect(page.locator('[data-finance="valeur-acquise-notes"]')).toContainText('relus dans le Journal');
  await stateDate.scrollIntoViewIfNeeded();
  await shot(page, 'd1053-valeur-acquise');
  await page.getByTestId('ev-date').fill(week[2]!);
  await expect(stateDate).toContainText(week[2]!.split('-').reverse().join('/'));
  await page.locator('[data-finance="valeur-acquise-choix-date"]').getByRole('button', { name: 'Aujourd’hui' }).click();
  await expect(stateDate).toHaveText(now);
  await chart.scrollIntoViewIfNeeded();
  await shot(page, 'bao24-04-courbe-en-s', { hideNotifications: true });

  // Thème sombre : même courbe, tons du thème.
  const surface = () => page.evaluate(`getComputedStyle(document.querySelector('[data-finance="valeur-acquise"]')).backgroundColor`) as Promise<string>;
  const light = await surface();
  // Choix du thème comme la personne (événement `storage`) : le graphique est redessiné aux jetons sombres (relecture du moment C de F1).
  await page.evaluate("localStorage.setItem('projectos.ui.theme', 'sombre'); window.dispatchEvent(new StorageEvent('storage', { key: 'projectos.ui.theme' }))");
  await expect.poll(surface).not.toBe(light);
  await expect(chart).toHaveAttribute('data-chart-status', 'ready');
  await chart.scrollIntoViewIfNeeded();
  await shot(page, 'bao24-05-courbe-en-s-sombre', { hideNotifications: true });
  await page.evaluate("localStorage.setItem('projectos.ui.theme', 'clair'); window.dispatchEvent(new StorageEvent('storage', { key: 'projectos.ui.theme' }))");

  await app.close();
});
