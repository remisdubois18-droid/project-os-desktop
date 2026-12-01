/**
 * EQUIPE-DROITS, étape 5, sur l'application assemblée (UC-18, UC-36 ; D-274, réponse 27 et Q-5-2) :
 * - Marc, viseur dont le compte n'est lié à aucune personne, lit l'avertissement au-dessus du tableau du visa ; la ligne « Marc » (personne
 *   sans compte du même nom) le dit aussi ; « Viser » reste offert, il vise ; l'administrateur relie ensuite son compte à « Marc » : plus
 *   d'avertissement, « Vos propres temps sont visés par un autre responsable du projet. », et son visa ne compte plus ;
 * - la liste des personnes dit qui a posé le lien (« liée par … ») et déroule l'historique du lien, pour qui tient la liste.
 * Les périodes sont prises sur l'horloge réelle du poste : le mois dernier, fini.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import { ACCESS_PRESETS } from '../../src/core/access/presets';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { addDays, formatDateFr, toIsoDate } from '../../src/core/domain/dates';
import { NAMED_LIKE_CALLER, OWN_DECISION_VOID, OWN_PERSON_MISSING, OWN_TIMES_REVIEW, periodBounds } from '../../src/core/timesheets';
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

const WS = { kind: 'workspace' } as const;
const last = periodBounds('month', addDays(periodBounds('month', toIsoDate(new Date())).start, -1));
const DAY = addDays(last.start, 9);
const of = (name: string) => `les temps de ${name} du ${formatDateFr(last.start)} au ${formatDateFr(last.end)}`;
type People = { people: { id: string; name: string; accountId: string | null }[]; accountLinks?: { personId: string; linked: boolean }[] };

test('viseur sans personne liée : averti, jamais refusé ; relié par l’administrateur, son visa ne compte plus ; la liste dit qui a posé le lien et son historique', async () => {
  test.setTimeout(300_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.getByLabel('Nom de l’espace').fill('Visa sans personne');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'VisaSansPersonne'));
  await page.getByLabel('Votre nom').fill('Alice Admin');
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.getByRole('heading', { name: 'Mon travail', exact: true })).toBeVisible();
  await api(page, 'methods.importDefinition', { definition: pilotageSimpleMethod() });
  const project = await api<{ id: string }>(page, 'projects.create', { name: 'Chantier', methodKey: 'exemple.simple_pilotage', fields: {} });
  const item = await api<{ id: string }>(page, 'items.create', { projectId: project.id, typeKey: 'action', title: 'Migration', fields: { responsable: 'Hugo', charge: 10 } });
  const owner = (await api<{ currentAccount: { id: string } }>(page, 'access.enableTeam', { confirm: true })).currentAccount.id;
  await sansCodeSurCePoste(page);
  const account = async (name: string) => {
    const acc = await api<{ id: string }>(page, 'access.createAccount', { name });
    const role = await api<{ id: string }>(page, 'access.createRole', { name: `Rôle de ${name}`, permissions: [...ACCESS_PRESETS.find((p) => p.key === 'responsable-projet')!.permissions] });
    await api(page, 'access.assign', { accountId: acc.id, roleId: role.id, scope: WS });
    return acc.id;
  };
  const marc = await account('Marc');
  const paul = await account('Paul');
  // « Paul » et « Marc », inscrites sous le nom d'un compte : liées d'office (ligne d'historique de l'administratrice) ; « Marc » est déliée.
  let people: People['people'] = [];
  for (const name of ['Paul', 'Marc', 'Hugo']) people = (await api<People>(page, 'people.add', { name })).people;
  const person = (name: string) => people.find((p) => p.name === name)!.id;
  await api(page, 'people.setAccount', { id: person('Marc'), accountId: null });
  const nav = page.getByRole('navigation', { name: 'Navigation de l’espace' });
  const as = async (accountId: string, shown: string) => {
    await nav.getByRole('button', { name: 'Aide', exact: true }).click();
    await api(page, 'access.selectAccount', { accountId });
    await expect(page.getByTestId('current-account')).toContainText(shown);
  };
  const openTab = async (tab: string) => {
    await nav.getByRole('button', { name: 'Projets', exact: true }).click();
    await page.locator('.project-card', { hasText: 'Chantier' }).click();
    await ongletProjet(page, tab, { exact: true });
  };
  const openTimes = async () => {
    await openTab('Temps');
    // Marc, sans personne liée, n'a pas de grille de saisie : on attend la section de validation, lue par tout viseur.
    await expect(page.locator('[data-timesheets="validation-etats"]')).toBeVisible();
  };
  const fromSeq = (await api<{ seq: number }[]>(page, 'history.list', { limit: 1 }))[0]?.seq ?? 0;

  // Paul saisit les temps du mois dernier de « Marc » et de « Hugo », et passe le projet en visa mensuel.
  await as(paul, 'Paul');
  for (const name of ['Marc', 'Hugo']) await api(page, 'timesheets.setFor', { projectId: project.id, personId: person(name), entries: [{ itemId: item.id, day: DAY, quantity: 2 }] });
  await api(page, 'timesheets.setReviewSettings', { projectId: project.id, mode: 'visa', period: 'month' });

  // 1. Marc, lié à aucune personne : l'avertissement, la phrase de ligne, « Viser » offert.
  await as(marc, 'Marc');
  await openTimes();
  const section = page.locator('[data-timesheets="validation"]');
  const states = section.locator('[data-timesheets="validation-etats"]');
  const warning = section.locator('[data-timesheets="validation-sans-personne"]');
  const rowOf = (name: string) => states.locator('tbody tr', { has: page.locator('th', { hasText: new RegExp(`^${name}$`) }) });
  await expect(warning).toHaveCount(1);
  await expect(warning).toHaveText(OWN_PERSON_MISSING);
  await expect(rowOf('Marc').locator('[data-timesheets="validation-nom-du-compte"]')).toContainText(NAMED_LIKE_CALLER);
  await expect(rowOf('Hugo').locator('[data-timesheets="validation-nom-du-compte"]')).toHaveCount(0);
  await expect(section.getByRole('button', { name: `Viser ${of('Hugo')}` })).toBeVisible();
  await expect(section.getByRole('button', { name: `Viser ${of('Marc')}` })).toBeVisible();
  await warning.scrollIntoViewIfNeeded();
  await shot(page, 'equipe-droits-5-01-viseur-sans-personne');
  // Aucun refus : Marc vise la période « Marc ».
  await section.getByRole('button', { name: `Viser ${of('Marc')}` }).click();
  await expect(rowOf('Marc')).toHaveAttribute('data-state', 'approved');
  await expect(rowOf('Marc')).toContainText('par Marc');

  // 2. L'administratrice relie le compte de Marc à « Marc » : plus d'avertissement ; ses propres temps ; son visa ne compte plus (C1).
  await as(owner, 'Alice Admin');
  await api(page, 'people.setAccount', { id: person('Marc'), accountId: marc });
  await as(marc, 'Marc');
  await openTimes();
  await expect(states).toBeVisible();
  await expect(warning).toHaveCount(0);
  await expect(section.locator('[data-timesheets="validation-nom-du-compte"]')).toHaveCount(0);
  await expect(rowOf('Marc')).toHaveAttribute('data-state', 'to_review');
  await expect(rowOf('Marc').locator('[data-timesheets="validation-propres-temps"]')).toHaveText(OWN_TIMES_REVIEW);
  await expect(rowOf('Marc').locator('[data-timesheets="validation-visa-sans-effet"]')).toContainText(OWN_DECISION_VOID);
  await expect(rowOf('Marc').getByRole('button')).toHaveCount(0);
  await expect(section.getByRole('button', { name: `Viser ${of('Hugo')}` })).toBeVisible();

  // 3. Paul, qui tient la liste : « liée par Alice Admin, le … » sous le compte de Marc, et l'historique du lien (posé, retiré, posé).
  await as(paul, 'Paul');
  await openTab('Charge');
  await page.locator('[data-people="barre"]').getByRole('button', { name: 'Liste des personnes…' }).click();
  const list = page.getByRole('dialog', { name: 'Liste des personnes' });
  await expect(list).toBeVisible();
  const marcRow = list.locator('tr[data-person="Marc"]');
  await expect(marcRow.locator('[data-people="lien-par"]')).toContainText(/^liée par Alice Admin, le \d/);
  const history = marcRow.locator('[data-people="lien-historique"]');
  await expect(history.locator('summary')).toHaveText('Historique du lien (3)');
  await expect(history.locator('li').first()).toBeHidden();
  await history.locator('summary').click();
  await expect(history.locator('li')).toHaveCount(3);
  await expect(history.locator('li').nth(0)).toContainText('reliée au compte de Marc par Alice Admin, le ');
  await expect(history.locator('li').nth(1)).toContainText('déliée du compte de Marc par Alice Admin, le ');
  await expect(history.locator('li').nth(2)).toContainText('reliée au compte de Marc par Alice Admin, le ');
  await expect(list.locator('tr[data-person="Hugo"] [data-people="lien-historique"]')).toHaveCount(0);
  await history.scrollIntoViewIfNeeded();
  await shot(page, 'equipe-droits-5-02-historique-du-lien');
  const state = await api<People>(page, 'people.list');
  expect(state.accountLinks!.map((l) => [l.personId === person('Marc') ? 'Marc' : 'Paul', l.linked])).toEqual([
    ['Marc', true],
    ['Marc', false],
    ['Marc', true],
    ['Paul', true],
  ]);
  await list.getByRole('button', { name: 'Fermer' }).click();

  // Aucun refus inscrit au Journal par ces écrans (lu par l'administratrice).
  await as(owner, 'Alice Admin');
  const events = await api<{ seq: number; entityKind: string }[]>(page, 'history.list', { limit: 1000 });
  expect(events.filter((e) => e.seq > fromSeq && e.entityKind === 'access_denial')).toEqual([]);
  await app.close();
});
