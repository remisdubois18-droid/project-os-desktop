/**
 * BAO-4 étape 1 sur l'application assemblée (UC-18) — onglet « Temps » d'un projet : saisie d'une semaine dans la grille, correction,
 * réestimation du reste à faire, tableau « prévu, réalisé, reste à faire, écart » juste ; puis, en espace d'équipe, chacun voit les
 * siens, le Responsable de projet voit le détail, l'Observatrice lit sa feuille sans pouvoir saisir (D-260), la Valideuse saisit ses
 * propres temps et le reste de l'élément dont elle a la charge, sans choix d'une autre personne (D-261), et aucune lecture de l'écran
 * n'inscrit de refus au Journal.
 * Semaine écrite en dur (lundi 16 au dimanche 22 novembre 2026), choisie à l'écran par « Aller à la semaine du ».
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import { ACCESS_PRESETS } from '../../src/core/access/presets';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import type { TimesheetWeek } from '../../src/core/contracts/api/timesheets';
import { pilotageSimpleMethod } from '../fixtures/example-methods';
import { launch, sandbox, sansCodeSurCePoste, shot } from './app';
import { ongletProjet } from './helpers/onglets-projet';

async function api<T>(page: Page, method: string, params?: unknown): Promise<T> {
  return page.evaluate(
    async ({ method, params }) => {
      const b = (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs;
      const r = await b.invoke(method as never, params as never);
      if (!r.ok) throw new Error(`${method} : ${r.error.message}`);
      return r.data as unknown;
    },
    { method, params },
  ) as Promise<T>;
}

const WED = '2026-11-18';
const cell = (page: Page, item: string, day: string) => page.getByLabel(`${item}, ${day}, temps en j`);

async function openSpace(page: Page, s: { workspaces: string }, name: string) {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.getByLabel('Nom de l’espace').fill(name);
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, name.replace(/\s/g, '')));
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await api(page, 'methods.importDefinition', { definition: pilotageSimpleMethod() });
  const project = await api<{ id: string }>(page, 'projects.create', { name: 'Chantier', methodKey: 'exemple.simple_pilotage', fields: {} });
  const action = (title: string, fields: Record<string, string | number>) => api<{ id: string; ref: string }>(page, 'items.create', { projectId: project.id, typeKey: 'action', title, fields });
  const migration = await action('Migration', { responsable: 'Claire', charge: 10 });
  const recette = await action('Recette', { responsable: 'Paul', charge: 2 });
  await api(page, 'people.add', { name: 'Claire' });
  const people = (await api<{ people: { id: string; name: string }[] }>(page, 'people.add', { name: 'Paul' })).people;
  return { project, migration, recette, person: (n: string) => people.find((p) => p.name === n)!.id };
}

async function openTab(page: Page) {
  await page.getByRole('button', { name: 'Projets', exact: true }).click();
  await page.getByRole('button', { name: 'Chantier' }).first().click();
  await ongletProjet(page, 'Temps', { exact: true });
  await page.getByLabel('Aller à la semaine du').fill(WED);
  await expect(page.locator('[data-timesheets="titre-semaine"]')).toContainText('Semaine du 16 au 22 novembre 2026');
}

test('onglet « Temps » : saisie d’une semaine, correction, réestimation, tableau juste ; clavier et en-têtes de la grille', async () => {
  test.setTimeout(300_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  const w = await openSpace(page, s, 'Temps passes');
  // Mercredi 18 novembre : fermeture de l'équipe. Un temps y est permis, et signalé.
  await api(page, 'workcal.setTeam', { rhythm: null, closed: [{ from: WED, to: WED, part: 'day' }], worked: [], alsaceMoselle: false, holidaysOff: [] });

  await openTab(page);
  // Espace individuel, aucune personne au nom du profil : la personne se choisit dans la liste.
  await expect(page.locator('[data-timesheets="sans-personne"]')).toContainText('Choisissez la personne');
  await page.getByLabel('Personne', { exact: true }).selectOption({ label: 'Claire' });
  const grid = page.locator('[data-timesheets="grille"]');
  await expect(grid.locator('caption')).toHaveText('Temps de Claire, en j — Semaine du 16 au 22 novembre 2026');
  // Lecteur d'écran : en-têtes de colonnes et de lignes ; le jour fermé est dit dans son en-tête, pas par la seule couleur.
  await expect(grid.locator('thead th[scope="col"]')).toHaveCount(9);
  await expect(grid.locator('tbody th[scope="row"]')).toHaveCount(2);
  await expect(grid.locator(`thead th[data-day="${WED}"]`)).toContainText('(non travaillé)');
  await expect(grid.locator('thead th[data-day="2026-11-17"]')).not.toContainText('non travaillé');

  // Saisie de la semaine.
  await cell(page, 'A-1 Migration', 'lundi 16 novembre').fill('1,5');
  await cell(page, 'A-1 Migration', 'mardi 17 novembre').fill('2');
  await cell(page, 'A-2 Recette', 'mercredi 18 novembre').fill('0,5');
  await expect(grid.locator('tr[data-item="A-1"] [data-timesheets="total-element"]')).toHaveText('3,5');
  await expect(grid.locator('[data-timesheets="total-jour"][data-day="2026-11-16"]')).toHaveText('1,5');
  await expect(grid.locator('[data-timesheets="total-semaine"]')).toHaveText('4');
  await expect(page.locator('[data-timesheets="jours-non-travailles"]')).toContainText('Le mercredi 18 novembre n’est pas un jour travaillé de Claire');
  // Clavier : flèche bas, même jour de la ligne suivante ; flèche haut, retour.
  await cell(page, 'A-1 Migration', 'mardi 17 novembre').focus();
  await page.keyboard.press('ArrowDown');
  await expect(cell(page, 'A-2 Recette', 'mardi 17 novembre')).toBeFocused();
  await page.keyboard.press('ArrowUp');
  await expect(cell(page, 'A-1 Migration', 'mardi 17 novembre')).toBeFocused();
  // Une saisie qui n'est pas un nombre : dite, et rien ne s'enregistre.
  await cell(page, 'A-2 Recette', 'jeudi 19 novembre').fill('deux');
  await expect(page.getByRole('button', { name: 'Enregistrer la semaine' })).toBeDisabled();
  await cell(page, 'A-2 Recette', 'jeudi 19 novembre').fill('');
  await shot(page, 'bao4-temps-01-saisie', { hideNotifications: true });
  await page.getByRole('button', { name: 'Enregistrer la semaine' }).click();
  await expect(page.getByText('Temps de la semaine enregistrés (3 cases modifiées)')).toBeVisible();

  const table = page.locator('[data-timesheets="tableau"]');
  const row = (ref: string) => table.locator(`tbody tr[data-item="${ref}"]`);
  const values = async (ref: string) => Promise.all(['prevu', 'realise', 'reste', 'origine', 'ecart'].map((c) => row(ref).locator(`[data-col="${c}"]`).first().evaluate((el) => (el.firstChild?.textContent ?? '').trim())));
  expect(await values('A-1')).toEqual(['10', '3,5', '6,5', 'calculé', '0']);
  expect(await values('A-2')).toEqual(['2', '0,5', '1,5', 'calculé', '0']);
  await expect(table.locator('tfoot [data-col="realise"]')).toHaveText('4 charge réalisée');

  // Correction : une case changée, une case vidée (le temps est retiré).
  await cell(page, 'A-1 Migration', 'lundi 16 novembre').fill('1');
  await cell(page, 'A-1 Migration', 'mardi 17 novembre').fill('');
  await page.getByRole('button', { name: 'Enregistrer la semaine' }).click();
  await expect(page.getByText('Temps de la semaine enregistrés (2 cases modifiées)')).toBeVisible();
  await expect.poll(() => values('A-1')).toEqual(['10', '1', '9', 'calculé', '0']);
  const saved = await api<TimesheetWeek>(page, 'timesheets.week', { projectId: w.project.id, weekOf: WED, personId: w.person('Claire') });
  expect(saved.rows.map((r) => [r.ref, r.cells])).toEqual([
    ['A-1', [{ day: '2026-11-16', quantity: 1 }]],
    ['A-2', [{ day: WED, quantity: 0.5 }]],
  ]);

  // Réestimation du reste à faire : elle passe avant le calcul, sa source est dite ; « Revenir au calcul » la retire.
  await page.getByLabel('Reste à faire réestimé de A-1 Migration, en j').fill('4');
  await row('A-1').getByRole('button', { name: 'Réestimer' }).click();
  await expect(row('A-1').locator('[data-col="reste"]')).toHaveText('4');
  await expect(row('A-1').locator('[data-col="origine"]')).toContainText('réestimé par ');
  await expect(row('A-1').locator('[data-col="ecart"]')).toHaveText('− 5 (en deçà du prévu)');
  await shot(page, 'bao4-temps-02-tableau', { hideNotifications: true });
  await row('A-1').getByRole('button', { name: 'Revenir au calcul' }).click();
  await expect.poll(() => values('A-1')).toEqual(['10', '1', '9', 'calculé', '0']);

  // La semaine suivante est vide ; la semaine précédente retrouve la saisie.
  await page.getByRole('button', { name: 'Semaine suivante' }).click();
  await expect(page.locator('[data-timesheets="titre-semaine"]')).toContainText('Semaine du 23 au 29 novembre 2026');
  await expect(cell(page, 'A-1 Migration', 'lundi 23 novembre')).toHaveValue('');
  await page.getByRole('button', { name: 'Semaine précédente' }).click();
  await expect(cell(page, 'A-1 Migration', 'lundi 16 novembre')).toHaveValue('1');

  // Thème sombre : les blocs suivent les jetons (fond et texte changent ensemble), rien n'est écrit en dur.
  const colors = () =>
    page.evaluate(`(() => {
      const css = getComputedStyle(document.querySelector('.timesheets-block'));
      const note = getComputedStyle(document.querySelector('.timesheets-notes'));
      return [css.backgroundColor, css.color, note.backgroundColor];
    })()`) as Promise<string[]>;
  const setTheme = (t: string) => page.evaluate(`document.documentElement.setAttribute('data-theme', '${t}')`);
  const light = await colors();
  await setTheme('dark');
  const dark = await colors();
  expect(dark[0]).not.toBe(light[0]);
  expect(dark[1]).not.toBe(light[1]);
  expect(dark[2]).not.toBe(light[2]);
  expect(dark[0]).not.toBe(dark[1]);
  await shot(page, 'bao4-temps-04-sombre', { hideNotifications: true });
  await setTheme('light');

  // R-a (D-264, question 9 : « Autorisé ») — élément terminé : sa ligne va dans le groupe « Terminés et annulés » ; ouvert d'office
  // cette semaine (il porte un temps), replié la semaine suivante (aucun temps) ; ses cases se saisissent.
  let item = await api<{ rev: number }>(page, 'items.get', { id: w.migration.id });
  item = await api<{ rev: number }>(page, 'items.transition', { id: w.migration.id, rev: item.rev, to: 'en_cours' });
  await api(page, 'items.transition', { id: w.migration.id, rev: item.rev, to: 'terminee' });
  await page.getByRole('button', { name: 'Semaine suivante' }).click();
  await expect(page.locator('[data-timesheets="titre-semaine"]')).toContainText('Semaine du 23 au 29 novembre 2026');
  const closedGroup = grid.locator('[data-timesheets="groupe-fermes"]');
  const toggle = closedGroup.getByRole('button', { name: /Terminés et annulés \(1\)/ });
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  await expect(cell(page, 'A-1 Migration (terminé)', 'lundi 23 novembre')).toHaveCount(0);
  await expect(page.locator('[data-timesheets="cases-fermees"]')).toHaveCount(0);
  await shot(page, 'bao4-temps-06-groupe-replie', { hideNotifications: true });
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
  await expect(grid.locator('tr[data-item="A-1"] th[scope="row"]')).toContainText('(terminé)');
  await cell(page, 'A-1 Migration (terminé)', 'lundi 23 novembre').fill('2');
  await page.getByRole('button', { name: 'Enregistrer la semaine' }).click();
  await expect(page.getByText('Temps de la semaine enregistrés (1 case modifiée)')).toBeVisible();
  await page.getByRole('button', { name: 'Semaine précédente' }).click();
  await expect(grid.locator('[data-timesheets="groupe-fermes"]').getByRole('button', { name: /Terminés et annulés/ })).toHaveAttribute('aria-expanded', 'true');
  await expect(cell(page, 'A-1 Migration (terminé)', 'lundi 16 novembre')).toHaveValue('1');
  await expect(cell(page, 'A-1 Migration (terminé)', 'dimanche 22 novembre')).toBeEnabled();
  // Clavier : la flèche bas passe de la ligne ouverte (A-2) à la ligne du groupe (A-1).
  await cell(page, 'A-2 Recette', 'lundi 16 novembre').focus();
  await page.keyboard.press('ArrowDown');
  await expect(cell(page, 'A-1 Migration (terminé)', 'lundi 16 novembre')).toBeFocused();

  // R-a (D-264, questions 8 et 11) — « Recette » annulée (2 j prévus, 0,5 j faits) : prévu retiré du total, réalisé gardé ; pied du
  // tableau en trois mots : charge totale (10, le terminé compris), charge réalisée (1 + 2 + 0,5), charge restante (0).
  const recette = await api<{ rev: number }>(page, 'items.get', { id: w.recette.id });
  await api(page, 'items.transition', { id: w.recette.id, rev: recette.rev, to: 'annulee' });
  await page.getByRole('button', { name: 'Semaine suivante' }).click();
  await page.getByRole('button', { name: 'Semaine précédente' }).click();
  await expect(row('A-2').locator('[data-col="prevu"]')).toHaveText('2 — retiré du prévu (élément annulé)');
  await expect(row('A-2').locator('[data-col="reste"]')).toHaveText('—');
  await expect(row('A-2').locator('[data-col="ecart"]')).toHaveText('—');
  await expect.poll(() => values('A-1')).toEqual(['10', '3', '0', 'élément terminé', '− 7 (en deçà du prévu)']);
  await expect(table.locator('tfoot [data-col="prevu"]')).toHaveText('10 charge totale');
  await expect(table.locator('tfoot [data-col="realise"]')).toHaveText('3,5 charge réalisée');
  await expect(table.locator('tfoot [data-col="reste"]')).toHaveText('0 charge restante');
  await shot(page, 'bao4-temps-06b-pied-trois-mots', { hideNotifications: true });

  // Étape 2 et R-a — l'onglet « Charge » compte le reste à faire d'un élément qui a des temps (8 j prévus, 3 j passés : 5 j), la charge
  // entière d'un élément sans temps (« Bilan », 1 j), réparti à partir d'aujourd'hui inclus ; ni le terminé ni l'annulé.
  await api(page, 'items.create', { projectId: w.project.id, typeKey: 'action', title: 'Bilan', fields: { charge: 1 } });
  const suite = await api<{ id: string }>(page, 'items.create', { projectId: w.project.id, typeKey: 'action', title: 'Suite', fields: { responsable: 'Claire', charge: 8 } });
  await api(page, 'timesheets.setFor', { projectId: w.project.id, personId: w.person('Claire'), entries: [{ itemId: suite.id, day: WED, quantity: 3 }] });
  await ongletProjet(page, 'Charge', { exact: true });
  const unscheduled = page.locator('[data-finance="non-planifiee"] li');
  // Mandat D-288, tranche l4-1b : aucun élément n'a de date ici, donc aucun retard — une seule liste, « sans date ».
  await expect(page.getByRole('heading', { name: 'Charge non planifiée (sans date)' })).toBeVisible();
  await expect(page.locator('[data-finance="a-replanifier"]')).toHaveCount(0);
  await expect(unscheduled.filter({ hasText: 'Suite' })).toContainText(': 5 j');
  await expect(unscheduled.filter({ hasText: 'Bilan' })).toContainText(': 1 j');
  await expect(unscheduled.filter({ hasText: 'Migration' })).toHaveCount(0);
  await expect(unscheduled.filter({ hasText: 'Recette' })).toHaveCount(0);
  await expect(page.locator('[data-finance="explications-charge"]')).toContainText('compte pour son reste à faire, réparti à partir du');
  await expect(page.locator('[data-finance="explications-charge"]')).toContainText('l’onglet montre le travail qui reste à faire');
  await expect(page.locator('[data-finance="explications-charge"]')).not.toContainText('pas de « reste à faire » calculé');
  await shot(page, 'bao4-temps-07-charge-reste', { hideNotifications: true });
  await app.close();
});

test('R-a (D-265, question 14) : méthode qui coche « compter les terminés » — l’onglet « Charge » ne montre jamais un élément terminé', async () => {
  test.setTimeout(300_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.getByLabel('Nom de l’espace').fill('Termines comptes');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'TerminesComptes'));
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  const def = structuredClone(pilotageSimpleMethod()) as ReturnType<typeof pilotageSimpleMethod> & { modules: { finance: { workload: { includeDone?: boolean } } } };
  def.key = 'exemple.simple_pilotage_termines';
  def.name = 'Méthode simple — terminés comptés';
  def.modules.finance.workload.includeDone = true;
  await api(page, 'methods.importDefinition', { definition: def });
  const project = await api<{ id: string }>(page, 'projects.create', { name: 'Chantier', methodKey: def.key, fields: {} });
  const livre = await api<{ id: string; rev: number }>(page, 'items.create', { projectId: project.id, typeKey: 'action', title: 'Livré', fields: { responsable: 'Claire', charge: 4 } });
  await api(page, 'items.create', { projectId: project.id, typeKey: 'action', title: 'Ouvert', fields: { responsable: 'Claire', charge: 1 } });
  const started = await api<{ rev: number }>(page, 'items.transition', { id: livre.id, rev: livre.rev, to: 'en_cours' });
  await api(page, 'items.transition', { id: livre.id, rev: started.rev, to: 'terminee' });
  await page.getByRole('button', { name: 'Projets', exact: true }).click();
  await page.getByRole('button', { name: 'Chantier' }).first().click();
  await ongletProjet(page, 'Charge', { exact: true });
  const unscheduled = page.locator('[data-finance="non-planifiee"] li');
  // Mandat D-288, tranche l4-1b : élément sans date, sous « Charge non planifiée (sans date) ».
  await expect(page.getByRole('heading', { name: 'Charge non planifiée (sans date)' })).toBeVisible();
  await expect(unscheduled.filter({ hasText: 'Ouvert' })).toContainText(': 1 j');
  await expect(unscheduled.filter({ hasText: 'Livré' })).toHaveCount(0);
  const explain = page.locator('[data-finance="explications-charge"]');
  await expect(explain).toContainText('éléments terminés et annulés exclus : l’onglet montre le travail qui reste à faire (1 élément terminé ignoré).');
  await expect(explain).not.toContainText('réglage de la méthode');
  await shot(page, 'bao4-temps-08-termines-exclus', { hideNotifications: true });
  await app.close();
});

test('espace d’équipe : chacun voit et saisit les siens, le Responsable de projet voit le détail, l’Observatrice lit seulement, la Valideuse saisit les siens ; aucun refus inscrit par l’écran', async () => {
  test.setTimeout(300_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  const w = await openSpace(page, s, 'Temps equipe');
  const olgaPerson = (await api<{ people: { id: string; name: string }[] }>(page, 'people.add', { name: 'Olga' })).people.find((p) => p.name === 'Olga')!.id;
  const owner = await api<{ currentAccount: { id: string } }>(page, 'access.enableTeam', { confirm: true });
  await sansCodeSurCePoste(page);
  const veraPerson = (await api<{ people: { id: string; name: string }[] }>(page, 'people.add', { name: 'Véra' })).people.find((p) => p.name === 'Véra')!.id;
  const account = async (name: string, preset: string, personId = w.person(name), more: readonly string[] = []) => {
    const acc = await api<{ id: string }>(page, 'access.createAccount', { name });
    const permissions = [...ACCESS_PRESETS.find((p) => p.key === preset)!.permissions, ...more.map((method) => ({ grant: { kind: 'capability', method }, scope: { kind: 'workspace' } }))];
    const role = await api<{ id: string }>(page, 'access.createRole', { name: `Rôle de ${name}`, permissions });
    await api(page, 'access.assign', { accountId: acc.id, roleId: role.id, scope: { kind: 'workspace' } });
    // La personne de la liste, inscrite avant le passage en équipe, est liée à son compte.
    await api(page, 'people.setAccount', { id: personId, accountId: acc.id });
    return acc.id;
  };
  const paul = await account('Paul', 'responsable-projet');
  const claire = await account('Claire', 'contributeur');
  const olga = await account('Olga', 'observateur', olgaPerson);
  // Véra : le rôle prédéfini « Valideur » seul, qui porte le droit nommé de saisir ses temps (D-261, demande D14 versée).
  const vera = await account('Véra', 'valideur', veraPerson);
  const before = await api<{ seq: number }[]>(page, 'history.list', { limit: 1 });
  const fromSeq = before[0]?.seq ?? 0;

  // Paul, Responsable de projet : il saisit ses temps, et choisit une autre personne.
  await api(page, 'access.selectAccount', { accountId: paul });
  await expect(page.getByTestId('current-account')).toContainText('Paul');
  await openTab(page);
  await expect(page.locator('[data-timesheets="grille"] caption')).toContainText('Temps de Paul');
  await expect(page.getByLabel('Personne', { exact: true })).toHaveValue(w.person('Paul'));
  await cell(page, 'A-1 Migration', 'lundi 16 novembre').fill('3');
  await page.getByRole('button', { name: 'Enregistrer la semaine' }).click();
  await expect(page.getByText('Temps de la semaine enregistrés (1 case modifiée)')).toBeVisible();

  // Claire, Contributrice : sa grille seulement, aucun choix de personne ; le tableau donne le cumul et sa part, jamais le détail.
  await api(page, 'access.selectAccount', { accountId: claire });
  await expect(page.getByTestId('current-account')).toContainText('Claire');
  await openTab(page);
  await expect(page.locator('[data-timesheets="grille"] caption')).toContainText('Temps de Claire');
  await expect(page.getByLabel('Personne', { exact: true })).toHaveCount(0);
  await expect(page.locator('[data-timesheets="usage"]')).toContainText('Vous voyez et saisissez vos propres temps');
  await expect(page.locator('[data-timesheets="usage"]')).toContainText('pour un élément porté par une seule personne, ce total est le sien');
  await expect(cell(page, 'A-1 Migration', 'lundi 16 novembre')).toHaveValue('');
  await cell(page, 'A-1 Migration', 'mardi 17 novembre').fill('1');
  await page.getByRole('button', { name: 'Enregistrer la semaine' }).click();
  // La notification de la saisie de Paul peut être encore affichée : deux notifications du même texte.
  await expect(page.getByText('Temps de la semaine enregistrés (1 case modifiée)')).toHaveCount(2);
  const table = page.locator('[data-timesheets="tableau"]');
  const migration = table.locator('tbody tr[data-item="A-1"]');
  await expect(migration.locator('[data-col="realise"]')).toHaveText('4');
  await expect(migration.locator('[data-col="mes-temps"]')).toHaveText('1 sur 10 prévus pour moi');
  await expect(table.locator('details')).toHaveCount(0);
  await expect(table).not.toContainText('Paul');
  // Claire est en charge de « Migration » : elle peut en réestimer le reste, pas celui de « Recette ».
  await expect(migration.getByRole('button', { name: 'Réestimer' })).toBeVisible();
  await expect(table.locator('tbody tr[data-item="A-2"]').getByRole('button', { name: 'Réestimer' })).toHaveCount(0);
  await shot(page, 'bao4-temps-03-contributrice', { hideNotifications: true });

  // Paul lit le détail par personne, et la semaine de Claire.
  await api(page, 'access.selectAccount', { accountId: paul });
  await expect(page.getByTestId('current-account')).toContainText('Paul');
  await openTab(page);
  const detail = page.locator('[data-timesheets="tableau"] tbody tr[data-item="A-1"] details');
  await detail.locator('summary').click();
  // Étape 2 : le prévu de la personne en charge (part × charge ; sans affectation, tout le prévu) à côté de son réalisé.
  await expect(detail.locator('li')).toHaveText(['Claire : 1 j passé, 10 j prévus', 'Paul : 3 j']);
  await page.getByLabel('Personne', { exact: true }).selectOption({ label: 'Claire' });
  await expect(page.locator('[data-timesheets="grille"] caption')).toContainText('Temps de Claire');
  await expect(cell(page, 'A-1 Migration', 'mardi 17 novembre')).toHaveValue('1');

  // Paul saisit un temps pour Olga (Observatrice) ; elle le lit dans sa feuille, en lecture seule (réponse du propriétaire, D-260).
  await page.getByLabel('Personne', { exact: true }).selectOption({ label: 'Olga' });
  await expect(page.locator('[data-timesheets="grille"] caption')).toContainText('Temps de Olga');
  await cell(page, 'A-2 Recette', 'lundi 16 novembre').fill('0,5');
  await page.getByRole('button', { name: 'Enregistrer la semaine' }).click();
  await expect(cell(page, 'A-2 Recette', 'lundi 16 novembre')).toHaveValue('0,5');
  await expect(page.getByRole('button', { name: 'Enregistrer la semaine' })).toBeDisabled();
  await api(page, 'access.selectAccount', { accountId: olga });
  await expect(page.getByTestId('current-account')).toContainText('Olga');
  await openTab(page);
  const readOnly = page.locator('[data-timesheets="grille"]');
  await expect(readOnly.locator('caption')).toContainText('Temps de Olga');
  await expect(page.getByLabel('Personne', { exact: true })).toHaveCount(0);
  await expect(cell(page, 'A-2 Recette', 'lundi 16 novembre')).toHaveValue('0,5');
  // Toutes les cases sont désactivées ; la raison est dite à côté et rattachée à chaque case (`aria-describedby`), pas par une infobulle.
  await expect(readOnly.locator('tbody input')).toHaveCount(14);
  await expect(readOnly.locator('tbody input:disabled')).toHaveCount(14);
  const reason = page.locator('[data-timesheets="lecture-seule"]');
  await expect(reason).toContainText('Votre rôle permet de lire les temps de ce projet, pas d’en saisir');
  const reasonId = await reason.getAttribute('id');
  expect(reasonId).toBeTruthy();
  await expect(readOnly.locator(`tbody input[aria-describedby="${reasonId}"]`)).toHaveCount(14);
  await expect(cell(page, 'A-2 Recette', 'lundi 16 novembre')).toHaveAccessibleDescription(/pas d’en saisir/);
  // Ni enregistrement, ni réestimation offerts ; le texte d'usage dit la lecture seule.
  await expect(page.getByRole('button', { name: 'Enregistrer la semaine' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Annuler les modifications' })).toHaveCount(0);
  await expect(page.locator('[data-timesheets="tableau"]').getByRole('button', { name: 'Réestimer' })).toHaveCount(0);
  await expect(page.locator('[data-timesheets="usage"]')).toContainText('Vous voyez vos propres temps, sans pouvoir en saisir');
  await expect(page.locator('[data-timesheets="tableau"] tbody tr[data-item="A-2"] [data-col="mes-temps"]')).toHaveText('0,5');
  await shot(page, 'bao4-temps-05-observatrice', { hideNotifications: true });

  // Véra, Valideuse (réponse du propriétaire, D-261 : « Oui, ses propres temps ») : elle ne modifie aucun élément, mais saisit ses temps
  // et réestime le reste de l'élément dont elle a la charge ; aucun choix d'une autre personne.
  await api(page, 'access.selectAccount', { accountId: owner.currentAccount.id });
  await api(page, 'items.create', { projectId: w.project.id, typeKey: 'action', title: 'Visa', fields: { responsable: 'Véra', charge: 3 } });
  await api(page, 'access.selectAccount', { accountId: vera });
  await expect(page.getByTestId('current-account')).toContainText('Véra');
  await openTab(page);
  const own = page.locator('[data-timesheets="grille"]');
  await expect(own.locator('caption')).toContainText('Temps de Véra');
  await expect(page.getByLabel('Personne', { exact: true })).toHaveCount(0);
  await expect(own.locator('tbody input')).toHaveCount(21);
  await expect(own.locator('tbody input:disabled')).toHaveCount(0);
  await expect(page.locator('[data-timesheets="lecture-seule"]')).toHaveCount(0);
  await expect(page.locator('[data-timesheets="usage"]')).toContainText('Vous voyez et saisissez vos propres temps');
  await cell(page, 'A-3 Visa', 'lundi 16 novembre').fill('1');
  await cell(page, 'A-1 Migration', 'mercredi 18 novembre').fill('0,5');
  await page.getByRole('button', { name: 'Enregistrer la semaine' }).click();
  await expect(page.getByRole('button', { name: 'Enregistrer la semaine' })).toBeDisabled();
  await expect(cell(page, 'A-3 Visa', 'lundi 16 novembre')).toHaveValue('1');
  const veraTable = page.locator('[data-timesheets="tableau"]');
  await expect(veraTable.locator('tbody tr[data-item="A-3"] [data-col="mes-temps"]')).toHaveText('1 sur 3 prévus pour moi');
  await expect(veraTable.locator('tbody tr[data-item="A-1"] [data-col="mes-temps"]')).toHaveText('0,5');
  // Réestimation : offerte sur « Visa » seulement ; le détail par personne ne lui est pas rendu.
  await expect(veraTable.getByRole('button', { name: 'Réestimer' })).toHaveCount(1);
  await page.getByLabel('Reste à faire réestimé de A-3 Visa, en j').fill('4');
  await veraTable.locator('tbody tr[data-item="A-3"]').getByRole('button', { name: 'Réestimer' }).click();
  await expect(veraTable.locator('tbody tr[data-item="A-3"] [data-col="reste"]')).toHaveText('4');
  await expect(veraTable.locator('details')).toHaveCount(0);
  await shot(page, 'bao4-temps-06-valideuse', { hideNotifications: true });

  // Aucun refus inscrit au Journal par ces écrans.
  await api(page, 'access.selectAccount', { accountId: owner.currentAccount.id });
  const events = await api<{ seq: number; entityKind: string }[]>(page, 'history.list', { limit: 1000 });
  expect(events.filter((e) => e.seq > fromSeq && e.entityKind === 'access_denial')).toEqual([]);
  await app.close();
});
