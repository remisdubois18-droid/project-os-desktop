/**
 * CAL-d sur l'application assemblée (D-136 Q8, D-158) — partie « Jours de travail de l'équipe » : l'Administrateur règle la semaine, une fermeture et un
 * férié retiré ; un compte qui n'est pas Administrateur les voit sans pouvoir les changer, et le serveur refuse son écriture. Au jour réel de l'application :
 * les dates sont posées autour du jour réel, sans dépendre du jour de la semaine ni d'un férié. Écran de 1280×813, clavier seul pour les cases, focus rendu.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import { isoToday, launch, passerEnEquipe, sandbox, shot } from './app';

const addDays = (iso: string, n: number): string => {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
const nav = (page: Page) => page.getByRole('navigation', { name: 'Navigation de l’espace' });
type Res = { ok: boolean; data?: unknown; error?: { code: string; message: string } };
const bridgeTry = (page: Page, method: string, params?: unknown): Promise<Res> =>
  page.evaluate(([m, p]) => (globalThis as unknown as { projectOs: { invoke(m: string, p: unknown): Promise<Res> } }).projectOs.invoke(m as string, p), [method, params] as const);
async function bridgeCall<T>(page: Page, method: string, params?: unknown): Promise<T> {
  const r = await bridgeTry(page, method, params);
  if (!r.ok) throw new Error(`${method} → ${r.error!.code} : ${r.error!.message}`);
  return r.data as T;
}
const open = async (page: Page) => {
  await nav(page).getByRole('button', { name: 'Projets', exact: true }).click();
  await nav(page).getByRole('button', { name: 'Mes jours de travail', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Jours de travail de l’équipe', exact: true })).toBeVisible();
};
type Team = { source: string; rhythm: { weeks: { day: number }[][] } | null; rhythms?: { from: string; rhythm: { weeks: { day: number }[][] } | null }[]; closed: { from: string; to: string }[]; holidaysOff: { year: number; key: string }[] };

test('équipe : l’Administrateur règle la semaine, une fermeture et un férié retiré (clavier) ; un compte ordinaire voit sans pouvoir changer, le serveur refuse', async () => {
  test.setTimeout(300_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.setViewportSize({ width: 1280, height: 813 });
  await page.getByLabel('Nom de l’espace').fill('Equipe');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Equipe'));
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await page.getByTestId('menu-model-choice').getByRole('button', { name: 'Décider plus tard' }).click();
  await nav(page).getByRole('button', { name: 'Membres et rôles', exact: true }).click();
  await passerEnEquipe(page);
  const lou = await bridgeCall<{ id: string }>(page, 'access.createAccount', { name: 'Lou' });
  const admin = (await bridgeCall<{ currentAccount: { id: string } }>(page, 'access.status')).currentAccount;
  const today = isoToday();
  const year = Number(today.slice(0, 4));

  await open(page);
  const team = page.getByTestId('workdays-team');
  await expect(team.getByTestId('workdays-team-phrase')).toHaveText(
    'Les règles d’échéance du tableau, les rappels, les messages, les boutons d’échéance, les répétitions « tous les N jours de travail », la charge, le planning, les écarts des références et l’échéance des prêts comptent ces jours ; les répétitions « tous les N jours », « toutes les N semaines » ou « tous les N mois », dont toutes celles réglées avant cette mise à jour tant qu’on ne change pas leur façon de compter, restent comptées en jours du calendrier.',
  );
  await expect(team.getByTestId('workdays-team-default')).toContainText('lundi au vendredi');
  // Au clavier : samedi travaillé (focus rendu, Espace), une fermeture, un férié retiré pour l'année choisie.
  const saturday = team.getByLabel('Jour travaillé de l’équipe : samedi');
  await team.getByLabel('Jour travaillé de l’équipe : vendredi').focus();
  await page.keyboard.press('Tab');
  await expect(saturday).toBeFocused();
  expect(
    await saturday.evaluate((el) => {
      const style = (globalThis as unknown as { getComputedStyle(e: unknown): { outlineStyle: string; boxShadow: string } }).getComputedStyle(el);
      return style.outlineStyle !== 'none' || style.boxShadow !== 'none';
    }),
  ).toBe(true);
  await page.keyboard.press('Space');
  await expect(saturday).toBeChecked();
  const [from, to] = [addDays(today, 20), addDays(today, 22)];
  await team.getByRole('button', { name: 'Ajouter une fermeture' }).click();
  await team.getByLabel('Fermeture de l’équipe : début 1').fill(from);
  await team.getByLabel('Fermeture de l’équipe : fin 1').fill(to);
  const noel = team.getByLabel(`Férié gardé : Noël ${year}`);
  await noel.focus();
  await page.keyboard.press('Space');
  await expect(noel).not.toBeChecked();
  await shot(page, 'cal-d-01-jours-equipe');
  await team.getByRole('button', { name: 'Enregistrer pour l’équipe' }).click();
  await expect(team.getByTestId('workdays-team-saved')).toHaveText('Jours de l’équipe enregistrés.');

  // Persistant, relu du serveur : sept sur sept moins le dimanche (six jours), la fermeture, Noël retiré cette année.
  const state = await bridgeCall<{ team: Team }>(page, 'workcal.get');
  expect(state.team.source).toBe('team');
  // CAL-k : le nouveau rythme est daté (aujourd'hui, proposé d'office) ; le rythme de base ne change pas (le passé garde l'ancien, Q3).
  expect(state.team.rhythm).toBeNull();
  expect(state.team.rhythms).toHaveLength(1);
  expect(state.team.rhythms![0]!.from).toBe(today);
  expect(state.team.rhythms![0]!.rhythm!.weeks[0]!.map((d) => d.day)).toEqual([1, 2, 3, 4, 5, 6]);
  expect(state.team.closed).toMatchObject([{ from, to }]);
  expect(state.team.holidaysOff).toEqual([{ year, key: 'noel' }]);
  await nav(page).getByRole('button', { name: 'Projets', exact: true }).click();
  await open(page);
  await expect(page.getByTestId('workdays-team').getByLabel('Jour travaillé de l’équipe : samedi')).toBeChecked();
  await expect(page.getByTestId('workdays-team').getByLabel('Fermeture de l’équipe : début 1')).toHaveValue(from);
  await expect(page.getByTestId('workdays-team').getByLabel(`Férié gardé : Noël ${year}`)).not.toBeChecked();

  // Un compte ordinaire voit les mêmes jours, sans pouvoir les changer ; le serveur refuse son écriture.
  await bridgeCall(page, 'access.selectAccount', { accountId: lou.id });
  await open(page);
  const lt = page.getByTestId('workdays-team');
  await expect(lt.getByTestId('workdays-team-readonly')).toContainText('Seul l’Administrateur change les jours de l’équipe');
  await expect(lt.getByLabel('Fermeture de l’équipe : début 1')).toHaveValue(from);
  await expect(lt.getByLabel('Jour travaillé de l’équipe : samedi')).toBeDisabled();
  await expect(lt.getByRole('button', { name: 'Enregistrer pour l’équipe' })).toHaveCount(0);
  const refused = await bridgeTry(page, 'workcal.setTeam', { rhythm: null, closed: [], worked: [], alsaceMoselle: false, holidaysOff: [] });
  expect(refused.ok).toBe(false);
  expect(refused.error?.code).toBe('FORBIDDEN');
  expect((await bridgeCall<{ team: Team }>(page, 'workcal.get')).team.closed).toMatchObject([{ from, to }]);
  await bridgeCall(page, 'access.selectAccount', { accountId: admin.id });
  await app.close();
});
