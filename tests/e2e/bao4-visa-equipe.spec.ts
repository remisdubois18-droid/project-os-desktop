/**
 * BAO-4 relance 9 (UC-18) — validation des temps **en équipe**, dans le produit assemblé :
 * - un compte ne voit aucun geste sur ses propres temps et lit la phrase (relance 8, m3) ;
 * - C1 : la séquence « délier son compte, viser ses temps, relier son compte » ne vaut pas — la période reste « à viser », la case n'est
 *   pas verrouillée, et l'écran le dit ;
 * - un rôle sur mesure qui tient « Viser les temps » sans « Refuser » ne voit pas « Refuser » (relance 8, m4).
 * Les périodes sont prises sur l'horloge réelle du poste : le mois dernier, fini.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import { ACCESS_PRESETS } from '../../src/core/access/presets';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { dayLongName } from '../../src/core/domain/calendar-weeks';
import { addDays, formatDateFr, toIsoDate } from '../../src/core/domain/dates';
import { OWN_DECISION_VOID, OWN_TIMES_REVIEW, periodBounds } from '../../src/core/timesheets';
import { pilotageSimpleMethod } from '../fixtures/example-methods';
import { launch, sandbox, sansCodeSurCePoste } from './app';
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
const cell = (page: Page, day: string) => page.getByLabel(`A-1 Migration, ${dayLongName(day)}, temps en j`);
const last = periodBounds('month', addDays(periodBounds('month', toIsoDate(new Date())).start, -1));
const DAY = addDays(last.start, 9);
const of = (name: string) => `les temps de ${name} du ${formatDateFr(last.start)} au ${formatDateFr(last.end)}`;

/** Espace en équipe : un projet, une action, les personnes de la liste ; rend de quoi créer un compte lié à sa personne. */
async function openTeam(page: Page, s: { workspaces: string }, name: string, names: readonly string[]) {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.getByLabel('Nom de l’espace').fill(name);
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, name.replace(/\s/g, '')));
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await api(page, 'methods.importDefinition', { definition: pilotageSimpleMethod() });
  const project = await api<{ id: string }>(page, 'projects.create', { name: 'Chantier', methodKey: 'exemple.simple_pilotage', fields: {} });
  const item = await api<{ id: string }>(page, 'items.create', { projectId: project.id, typeKey: 'action', title: 'Migration', fields: { responsable: 'Claire', charge: 10 } });
  let people: { id: string; name: string }[] = [];
  for (const n of names) people = (await api<{ people: { id: string; name: string }[] }>(page, 'people.add', { name: n })).people;
  const person = (n: string) => people.find((p) => p.name === n)!.id;
  const owner = await api<{ currentAccount: { id: string } }>(page, 'access.enableTeam', { confirm: true });
  await sansCodeSurCePoste(page);
  const account = async (n: string, permissions: readonly AccessPermission[]) => {
    const acc = await api<{ id: string }>(page, 'access.createAccount', { name: n });
    const role = await api<{ id: string }>(page, 'access.createRole', { name: `Rôle de ${n}`, permissions: [...permissions] });
    await api(page, 'access.assign', { accountId: acc.id, roleId: role.id, scope: WS });
    await api(page, 'people.setAccount', { id: person(n), accountId: acc.id });
    return acc.id;
  };
  const as = async (accountId: string, shown: string) => {
    await api(page, 'access.selectAccount', { accountId });
    await expect(page.getByTestId('current-account')).toContainText(shown);
  };
  return { project, item, person, owner: owner.currentAccount.id, account, as };
}

const preset = (key: string) => ACCESS_PRESETS.find((p) => p.key === key)!.permissions;

async function openTab(page: Page) {
  await page.getByRole('button', { name: 'Projets', exact: true }).click();
  await page.getByRole('button', { name: 'Chantier' }).first().click();
  await ongletProjet(page, 'Temps', { exact: true });
  await page.getByLabel('Aller à la semaine du').fill(DAY);
  await expect(cell(page, DAY)).toBeVisible();
}

test('en équipe : aucun geste sur ses propres temps, la phrase ; délier, viser, relier ne vaut pas (C1) : « à viser », case non verrouillée, phrase dite', async () => {
  test.setTimeout(300_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  const w = await openTeam(page, s, 'Visa equipe', ['Claire', 'Paul']);
  const paul = await w.account('Paul', preset('responsable-projet'));
  const claire = await w.account('Claire', preset('contributeur'));
  const fromSeq = (await api<{ seq: number }[]>(page, 'history.list', { limit: 1 }))[0]?.seq ?? 0;

  // Claire saisit ses temps du mois dernier ; Paul saisit les siens et passe le projet en visa mensuel.
  await w.as(claire, 'Claire');
  await api(page, 'timesheets.set', { projectId: w.project.id, entries: [{ itemId: w.item.id, day: DAY, quantity: 2 }] });
  await w.as(paul, 'Paul');
  await api(page, 'timesheets.set', { projectId: w.project.id, entries: [{ itemId: w.item.id, day: DAY, quantity: 1 }] });
  await api(page, 'timesheets.setReviewSettings', { projectId: w.project.id, mode: 'visa', period: 'month' });
  await openTab(page);
  const section = page.locator('[data-timesheets="validation"]');
  const states = section.locator('[data-timesheets="validation-etats"]');
  const mine = states.locator('tbody tr', { hasText: 'Paul' });
  await expect(states.locator('tbody tr[data-state="to_review"]')).toHaveCount(2);
  // Ses propres temps : la phrase, aucun geste ; ceux de Claire : « Viser » et « Refuser ».
  await expect(mine.locator('[data-timesheets="validation-propres-temps"]')).toHaveText(OWN_TIMES_REVIEW);
  await expect(mine.getByRole('button')).toHaveCount(0);
  await expect(section.getByRole('button', { name: `Viser ${of('Paul')}` })).toHaveCount(0);
  await expect(section.getByRole('button', { name: `Refuser ${of('Paul')}` })).toHaveCount(0);
  await expect(section.getByRole('button', { name: `Viser ${of('Claire')}` })).toBeVisible();
  await expect(section.getByRole('button', { name: `Refuser ${of('Claire')}` })).toBeVisible();

  // C1 — la sonde du relecteur, par l'API : délier son compte, viser ses propres temps, relier son compte.
  await api(page, 'people.setAccount', { id: w.person('Paul'), accountId: null });
  await api(page, 'timesheets.approve', { projectId: w.project.id, personId: w.person('Paul'), ...last });
  // EQUIPE-DROITS 5a (D-274, réponse 10) : Paul ne se relie pas lui-même ; l'administrateur relie son compte, puis la main revient à Paul.
  await w.as(w.owner, '');
  await api(page, 'people.setAccount', { id: w.person('Paul'), accountId: paul });
  await w.as(paul, 'Paul');
  await openTab(page);
  await expect(states.locator('tbody tr[data-state="approved"]')).toHaveCount(0);
  await expect(mine).toHaveAttribute('data-state', 'to_review');
  await expect(mine.locator('[data-timesheets="validation-visa-sans-effet"]')).toContainText(OWN_DECISION_VOID);
  await expect(mine).not.toContainText('visée le');
  await expect(mine.locator('[data-timesheets="validation-propres-temps"]')).toHaveText(OWN_TIMES_REVIEW);
  // Sa saisie n'est pas verrouillée : la case se corrige et s'enregistre.
  await expect(page.locator('[data-timesheets="verrou"]')).toHaveCount(0);
  await expect(cell(page, DAY)).toBeEnabled();
  await cell(page, DAY).fill('3');
  await page.getByRole('button', { name: 'Enregistrer la semaine' }).click();
  await expect(page.getByText('Temps de la semaine enregistrés (1 case modifiée)').first()).toBeVisible();
  await expect(page.locator('[data-timesheets="non-vises"]')).toContainText('dont 5 j non visés');

  // Aucun refus inscrit au Journal par ces écrans (lu par l'administrateur).
  await w.as(w.owner, '');
  const events = await api<{ seq: number; entityKind: string }[]>(page, 'history.list', { limit: 1000 });
  expect(events.filter((e) => e.seq > fromSeq && e.entityKind === 'access_denial')).toEqual([]);
  await app.close();
});

test('gestes par droit : un rôle sur mesure qui vise sans « Refuser » ne voit pas « Refuser » ; il vise et retire', async () => {
  test.setTimeout(300_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  const w = await openTeam(page, s, 'Visa gestes', ['Claire', 'Ugo']);
  const cap = (method: string): AccessPermission => ({ grant: { kind: 'capability', method }, scope: WS });
  const ugo = await w.account('Ugo', [{ grant: { kind: 'nature', nature: 'read' }, scope: WS }, cap('timesheets.setFor'), cap('timesheets.approve'), cap('timesheets.unapprove')]);
  const claire = await w.account('Claire', preset('contributeur'));
  await api(page, 'timesheets.setReviewSettings', { projectId: w.project.id, mode: 'visa', period: 'month' });
  const fromSeq = (await api<{ seq: number }[]>(page, 'history.list', { limit: 1 }))[0]?.seq ?? 0;
  await w.as(claire, 'Claire');
  await api(page, 'timesheets.set', { projectId: w.project.id, entries: [{ itemId: w.item.id, day: DAY, quantity: 2 }] });

  await w.as(ugo, 'Ugo');
  await openTab(page);
  const section = page.locator('[data-timesheets="validation"]');
  const states = section.locator('[data-timesheets="validation-etats"]');
  await expect(states.locator('tbody tr[data-state="to_review"]')).toHaveCount(1);
  await expect(section.getByRole('button', { name: `Viser ${of('Claire')}` })).toBeVisible();
  await expect(section.getByRole('button', { name: /Refuser/ })).toHaveCount(0);
  // Sans le droit de régler (`timesheets.setReviewSettings`) : aucun formulaire du réglage.
  await expect(section.locator('[data-timesheets="validation-reglage"]')).toHaveCount(0);
  await section.getByRole('button', { name: `Viser ${of('Claire')}` }).click();
  await expect(states.locator('tbody tr[data-state="approved"]')).toHaveCount(1);
  await expect(section.getByRole('button', { name: /Refuser/ })).toHaveCount(0);
  await section.getByRole('button', { name: `Retirer le visa des temps de Claire du ${formatDateFr(last.start)} au ${formatDateFr(last.end)}` }).click();
  await expect(states.locator('tbody tr[data-state="to_review"]')).toHaveCount(1);
  await expect(section.getByRole('button', { name: /Refuser/ })).toHaveCount(0);

  await w.as(w.owner, '');
  const events = await api<{ seq: number; entityKind: string }[]>(page, 'history.list', { limit: 1000 });
  expect(events.filter((e) => e.seq > fromSeq && e.entityKind === 'access_denial')).toEqual([]);
  await app.close();
});
