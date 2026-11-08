/**
 * CAL-k sur l'application assemblée (D-172, D-136 Q3 et Q8) — rythme de travail de l'équipe daté. Au **jour réel** de l'application : l'essai pose
 * lui-même un calendrier autour de ce jour (sept jours sur sept, aucun férié retenu), puis l'Administrateur, depuis l'écran, change la semaine « à
 * partir du » J+3 : les jours d'avant gardent l'ancien rythme (Q3), la liste dit « avant le … » et « à partir du … », le rythme se retire (gardé
 * « retiré ») et se rétablit ; un compte ordinaire voit sans pouvoir changer et le serveur refuse son écriture. L'attendu est écrit d'après le calendrier
 * posé (boucle sur les dates), jamais recalculé par la fonction essayée. Écran de 1280×813.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import { frenchHolidays } from '../../src/core/domain/public-holidays';
import { calendarFor, calendarsOf } from '../../src/core/domain/workcal-resolve';
import { countWorkdays } from '../../src/core/domain/workdays';
import { frDate } from '../../src/renderer/features/workdays/people-workdays-messages';
import { isoToday, launch, passerEnEquipe, sandbox, shot } from './app';

const METROPOLE_KEYS = frenchHolidays(2000).map((h) => h.key);
const addDays = (iso: string, n: number): string => {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
const isWeekday = (iso: string): boolean => {
  const n = new Date(`${iso}T00:00:00Z`).getUTCDay();
  return n >= 1 && n <= 5;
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
type Rh = { weeks: { day: number }[][] } | null;
type State = { team: { rhythm: Rh; rhythms: { from: string; rhythm: Rh }[]; closed: unknown[] }; withdrawn: { kind: string; scope: string; from: string }[] };
const sevenDays = { weeks: [[1, 2, 3, 4, 5, 6, 7].map((day) => ({ day, part: 'day' as const }))], anchor: null };

test('équipe : le rythme change à partir de J+3 (écran), le passé garde l’ancien, la liste le dit, retrait et rétablissement ; un compte ordinaire voit sans changer', async () => {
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
  const j3 = addDays(today, 3);
  // Calendrier posé par l'essai : sept jours sur sept, aucun férié retenu (trois années), aucune fermeture : rien ne dépend du jour de la semaine.
  await bridgeCall(page, 'workcal.setTeam', {
    rhythm: sevenDays, closed: [], worked: [], alsaceMoselle: false,
    holidaysOff: [year - 1, year, year + 1].flatMap((y) => METROPOLE_KEYS.map((key) => ({ year: y, key }))),
  });

  await open(page);
  const team = page.getByTestId('workdays-team');
  const from = team.getByLabel('Le rythme choisi vaut à partir du', { exact: true });
  await expect(from).toHaveValue(today); // jour local du poste, proposé d'office
  // Lundi à vendredi à partir de J+3 : décocher samedi et dimanche, choisir la date.
  await team.getByLabel('Jour travaillé de l’équipe : samedi').uncheck();
  await team.getByLabel('Jour travaillé de l’équipe : dimanche').uncheck();
  await from.fill(j3);
  await shot(page, 'cal-k-01-rythme-daté');
  await team.getByRole('button', { name: 'Enregistrer pour l’équipe' }).click();
  await expect(team.getByTestId('workdays-team-saved')).toHaveText('Jours de l’équipe enregistrés.');

  // Relu du serveur : la base (sept jours) ne change pas, le nouveau rythme est daté.
  const after = await bridgeCall<State>(page, 'workcal.get');
  expect(after.team.rhythm!.weeks[0]!.map((d) => d.day)).toEqual([1, 2, 3, 4, 5, 6, 7]);
  expect(after.team.rhythms).toHaveLength(1);
  expect(after.team.rhythms[0]!.from).toBe(j3);
  expect(after.team.rhythms[0]!.rhythm!.weeks[0]!.map((d) => d.day)).toEqual([1, 2, 3, 4, 5]);
  // Compte attendu d'après le calendrier posé : J..J+2 tous travaillés (sept sur sept), puis J+3..J+13 les seuls lundi-vendredi.
  let expected = 3;
  for (let k = 3; k <= 13; k++) if (isWeekday(addDays(today, k))) expected += 1;
  const calendars = calendarsOf(after as never);
  expect(countWorkdays(calendarFor(null, calendars).calendar, today, addDays(today, 13))).toBe(expected);
  expect(countWorkdays(calendarFor(null, calendars).calendar, today, addDays(today, 2))).toBe(3);

  // La liste le dit : « avant le … » (rythme de base) puis « à partir du … ».
  await expect(team.getByTestId('workdays-team-rhythms')).toContainText(`Avant le ${frDate(j3)} : lundi, mardi, mercredi, jeudi, vendredi, samedi, dimanche`);
  await expect(team.getByTestId('workdays-team-rhythms')).toContainText(`À partir du ${frDate(j3)} : lundi, mardi, mercredi, jeudi, vendredi`);

  // Date passée : la phrase de prévenance (Q3) s'affiche, sans rien enregistrer.
  await team.getByLabel('Jour travaillé de l’équipe : mercredi').uncheck();
  await from.fill(addDays(today, -2));
  await expect(team.getByTestId('workdays-team-past')).toBeVisible();
  await from.fill(today);
  await expect(team.getByTestId('workdays-team-past')).toHaveCount(0);
  await team.getByLabel('Jour travaillé de l’équipe : mercredi').check();

  // Retirer le rythme daté : gardé « retiré », rétabli d'un geste.
  await team.getByRole('button', { name: `Retirer le rythme à partir du ${frDate(j3)}`, exact: true }).click();
  await team.getByRole('button', { name: 'Enregistrer pour l’équipe' }).click();
  await expect(team.getByTestId('workdays-team-saved')).toBeVisible();
  const gone = await bridgeCall<State>(page, 'workcal.get');
  expect(gone.team.rhythms).toEqual([]);
  expect(gone.withdrawn.filter((w) => w.scope === 'team' && w.kind === 'rhythm').map((w) => w.from)).toEqual([j3]);
  await expect(team.getByTestId('workdays-team-rhythms')).toContainText(`À partir du ${frDate(j3)} : lundi, mardi, mercredi, jeudi, vendredi — retiré`);
  await team.getByRole('button', { name: `Rétablir le rythme à partir du ${frDate(j3)}`, exact: true }).click();
  await team.getByRole('button', { name: 'Enregistrer pour l’équipe' }).click();
  await expect(team.getByTestId('workdays-team-saved')).toBeVisible();
  const back = await bridgeCall<State>(page, 'workcal.get');
  expect(back.team.rhythms.map((r) => r.from)).toEqual([j3]);
  expect(back.withdrawn.filter((w) => w.kind === 'rhythm')).toEqual([]);

  // Un compte ordinaire voit la liste sans pouvoir la changer ; le serveur refuse son écriture.
  await bridgeCall(page, 'access.selectAccount', { accountId: lou.id });
  await open(page);
  const lt = page.getByTestId('workdays-team');
  await expect(lt.getByTestId('workdays-team-rhythms')).toContainText(`À partir du ${frDate(j3)}`);
  await expect(lt.getByRole('button', { name: /^Retirer le rythme/ })).toHaveCount(0);
  await expect(lt.getByRole('button', { name: 'Enregistrer pour l’équipe' })).toHaveCount(0);
  await expect(lt.getByLabel('Le rythme choisi vaut à partir du', { exact: true })).toBeDisabled();
  const refused = await bridgeTry(page, 'workcal.setTeam', { rhythm: null, rhythms: [], closed: [], worked: [], alsaceMoselle: false, holidaysOff: [] });
  expect(refused.ok).toBe(false);
  expect(refused.error?.code).toBe('FORBIDDEN');
  expect((await bridgeCall<State>(page, 'workcal.get')).team.rhythms.map((r) => r.from)).toEqual([j3]);
  await bridgeCall(page, 'access.selectAccount', { accountId: admin.id });
  await app.close();
});
