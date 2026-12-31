/**
 * D-1090 à D-1093 dans l'application assemblée : une formule tapée au clavier, des totaux au pied de la liste, des couleurs selon une condition
 * dans les quatre vues, gardées après un redémarrage, puis le retour à la version d'avant de la méthode sans perdre le travail.
 */
import { expect, test, type Page } from '@playwright/test';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { isoToday, launch, sandbox, shot } from './app';
import { lisibleClairEtSombre } from './helpers/accessibilite';
import { ouvrirProjet, rubrique } from './helpers/espaces';
import { ongletProjet } from './helpers/onglets-projet';
import { ouvrirToutesLesVersions } from './helpers/studio-galerie';
import { ouvrirReglagesDetailles } from './helpers/studio-reglages';
import { api, setupFree } from './helpers/t6-colonnes';
import { addDays } from '../../src/core/domain/dates';
import { cocher } from './helpers/cocher';

type Lite = { id: string; ref: string; rev: number };
type Draft = { key: string; version: string; definition: MethodDefinition };
const fond = (page: Page, selector: string) => page.locator(selector).first().evaluate((e) => (globalThis as unknown as { getComputedStyle: (e: unknown) => { backgroundColor: string } }).getComputedStyle(e).backgroundColor);

test('formule tapée, totaux, couleurs partout, retour à la version d’avant', async () => {
  test.setTimeout(240_000);
  const box = sandbox();
  let { app, page } = await setupFree(box, 'Autre projet', 0, false, /Méthode simple/, 'action');
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.setContentSize(1440, 900));

  // Une copie de la Méthode simple avec deux nombres ; le calcul est tapé à l'écran.
  const source = (await api<{ key: string; version: string }[]>(page, 'methods.list', {})).filter((m) => m.key === 'builtin.simple').at(-1)!;
  const draft = await api<Draft>(page, 'methods.createDraft', { from: { key: 'builtin.simple', version: source.version }, key: 'org.chiffre', name: 'Méthode chiffrée' });
  const definition = structuredClone(draft.definition);
  definition.objectTypes.find((t) => t.key === 'action')!.fields.push({ key: 'charge', label: 'Charge', type: 'number' }, { key: 'prix', label: 'Prix', type: 'number', format: 'amount' }, { key: 'cout', label: 'Coût', type: 'number', format: 'amount' });
  for (const v of definition.views) if (v.kind === 'list' && v.typeKeys.includes('action')) v.columns = ['title', 'state', 'priorite', 'charge', 'cout'];
  await api(page, 'methods.updateDraft', { key: draft.key, version: draft.version, definition });
  await rubrique(page, 'Méthodes');
  await ouvrirToutesLesVersions(page);
  await page.locator('tr[data-method^="org.chiffre@"]').getByRole('button', { name: /^Modifier/ }).click();
  await ouvrirReglagesDetailles(page);
  await page.getByRole('tab', { name: 'Types d’éléments', exact: true }).click();
  await page.getByRole('tablist', { name: /^Parties du type/ }).getByRole('tab', { name: /^Champs/ }).click();
  const cout = page.getByRole('group', { name: /^Champ Coût/  });
  await cout.getByRole('button', { name: /^Modifier/ }).click();
  await cout.getByLabel('Champ calculé (formule)').check();
  const texte = cout.getByLabel('Formule', { exact: true });
  await texte.click();
  await texte.fill('=ARRONDI([Charge]*[Prix');
  await expect(cout.getByRole('listbox', { name: 'Champs et fonctions' }).getByRole('option', { name: /Prix/ })).toBeVisible();
  await page.keyboard.press('Enter');
  await page.keyboard.type(';2)');
  await expect(cout.getByRole('status', { name: 'Contrôle de la formule de Coût' })).toHaveText('Formule cohérente.');
  await shot(page, 'd1090-formule');
  await texte.blur();
  await page.getByRole('button', { name: 'Enregistrer le brouillon' }).click();
  const formule = async () => (await api<Draft>(page, 'methods.get', { key: draft.key, version: draft.version })).definition.objectTypes.find((t) => t.key === 'action')!.fields.find((f) => f.key === 'cout')!.formula;
  await expect.poll(formule).toEqual({ op: 'round', arg: { op: 'mul', args: [{ field: 'charge' }, { field: 'prix' }] }, digits: 2 });
  await api(page, 'methods.publish', { key: draft.key, version: draft.version });

  const chantier = await api<{ id: string }>(page, 'projects.create', { name: 'Chantier', methodKey: 'org.chiffre' });
  const make = (title: string, fields: Record<string, unknown>) => api<Lite>(page, 'items.create', { projectId: chantier.id, typeKey: 'action', title, fields });
  const jour = addDays(isoToday(), 1);
  const plans = await make('Tracer les plans', { charge: 2.5, prix: 100.1, priorite: 'haute', echeance: jour, debut: isoToday() });
  const cloison = await make('Poser la cloison', { charge: 4, prix: 50, priorite: 'normale', echeance: jour, debut: isoToday() });
  await make('Ranger', { priorite: 'normale' });

  // Totaux.
  await rubrique(page, 'Projets');
  await ouvrirProjet(page, 'Chantier');
  await ongletProjet(page, 'Actions', { exact: true });
  const pied = page.getByTestId('list-totals');
  await pied.getByLabel('Total de Coût').selectOption('sum');
  await expect(pied).toContainText('450,25 €');
  await pied.getByLabel('Total de Charge').selectOption('avg');
  await expect(pied).toContainText('3,25');

  // Couleurs : la vue change pendant le réglage.
  await page.getByTestId('item-colors-open').click();
  const fenetre = page.getByRole('dialog');
  await fenetre.getByRole('button', { name: 'Ajouter une couleur' }).click();
  await cocher(fenetre.getByRole('radio', { name: 'Rouge' }));
  await fenetre.getByRole('button', { name: 'Ajouter une condition' }).click();
  await fenetre.getByLabel('Condition 1 : information').selectOption({ label: 'Priorité' });
  await fenetre.getByRole('checkbox', { name: 'Haute', exact: true }).check();
  await expect(fenetre).toContainText('1 élément prend une couleur, filtre non compris.');
  await shot(page, 'd1092-reglage');
  await fenetre.getByRole('button', { name: 'Fermer', exact: true }).last().click();
  const legende = page.getByTestId('item-colors-legend');
  await expect(legende).toContainText('Priorité est Haute');
  await expect(page.locator(`tr[data-item-id="${plans.id}"]`)).toHaveAttribute('data-item-color', 'rouge');
  await expect(page.locator(`tr[data-item-id="${cloison.id}"]`)).not.toHaveAttribute('data-item-color', /./);
  expect(await fond(page, `tr[data-item-id="${plans.id}"] > td`)).not.toBe(await fond(page, `tr[data-item-id="${cloison.id}"] > td`));
  await shot(page, 'd1093-liste');
  await lisibleClairEtSombre(page, 'main');

  await ongletProjet(page, 'Kanban', { exact: true });
  await expect(page.locator(`.kanban-card[data-item-id="${plans.id}"]`)).toHaveAttribute('data-item-color', 'rouge');
  await expect(page.locator('.kanban-card[data-item-color]')).toHaveCount(1);
  await expect(legende).toBeVisible();
  expect(await fond(page, `.kanban-card[data-item-id="${plans.id}"]`)).not.toBe(await fond(page, `.kanban-card[data-item-id="${cloison.id}"]`));
  await shot(page, 'd1092-kanban');
  await ongletProjet(page, 'Planning', { exact: true });
  await expect(page.locator('.timeline-bar[data-item-color="rouge"]')).toHaveCount(1);
  await shot(page, 'd1092-frise');
  await cocher(page.getByRole('radio', { name: 'Gantt', exact: true }));
  await expect(page.locator('.pos-gantt-tint')).toHaveCount(1);
  await shot(page, 'd1092-planning');
  await ongletProjet(page, 'Calendrier', { exact: true });
  await expect(page.locator('.calendar-items > li[data-item-color="rouge"]').first()).toBeVisible();
  expect(await fond(page, '.calendar-items > li[data-item-color] > .calendar-chip')).not.toBe(await fond(page, '.calendar-items > li[data-item-id]:not([data-item-color]) > .calendar-chip'));
  expect(await fond(page, '.calendar-tail-line[data-item-color] > .calendar-tail')).not.toBe(await fond(page, '.calendar-tail-line:not([data-item-color]) > .calendar-tail'));
  await shot(page, 'd1092-calendrier');

  // Tout revient après un redémarrage.
  await app.close();
  ({ app, page } = await launch(box));
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.setContentSize(1440, 900));
  await rubrique(page, 'Projets');
  await ouvrirProjet(page, 'Chantier');
  await ongletProjet(page, 'Actions', { exact: true });
  await expect(page.locator('tr[data-item-color="rouge"]')).toHaveCount(1);
  await expect(page.getByTestId('list-totals')).toContainText('450,25 €');

  // Version suivante sans la charge, travail, puis retour : la charge revient, le travail reste.
  const suite = await api<Draft>(page, 'methods.createDraft', { from: { key: 'org.chiffre', version: draft.version } });
  const def2 = structuredClone(suite.definition);
  const action = def2.objectTypes.find((t) => t.key === 'action')!;
  action.fields = action.fields.filter((f) => f.key !== 'charge' && f.key !== 'cout');
  for (const v of def2.views) if (v.columns) v.columns = v.columns.filter((c) => c !== 'charge' && c !== 'cout');
  await api(page, 'methods.updateDraft', { key: suite.key, version: suite.version, definition: def2 });
  await api(page, 'methods.publish', { key: suite.key, version: suite.version });
  const { project } = await api<{ project: { rev: number } }>(page, 'projects.get', { id: chantier.id });
  await api(page, 'projects.migrate', { id: chantier.id, rev: project.rev, toVersion: suite.version, stateMappings: {}, acceptDataLoss: true });
  await make('Ajoutée depuis', {});
  await ongletProjet(page, 'Fiche projet');
  await page.getByRole('button', { name: /^Revenir à la version .* en gardant le travail/ }).click();
  await expect(fenetreDe(page)).toContainText('Ce qui est rendu');
  await shot(page, 'd1091-retour');
  await fenetreDe(page).getByRole('button', { name: /^Revenir à la version/ }).click();
  await expect(fenetreDe(page)).toBeHidden();
  const rendu = await api<{ fields: Record<string, unknown> }>(page, 'items.get', { id: plans.id });
  expect(rendu.fields).toMatchObject({ charge: 2.5, cout: 250.25 });
  await ongletProjet(page, 'Actions', { exact: true });
  await expect(page.locator('.view-list tr[data-item-ref]')).toHaveCount(4);
  await app.close();
});
const fenetreDe = (page: Page) => page.getByRole('dialog');
