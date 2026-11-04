/**
 * CAL-c sur l'application assemblée (D-136 Q2, D-150) — espace d'équipe : l'Administrateur écrit les jours de tout le monde (un compte, puis une
 * personne sans compte) ; une personne écrit les siens, rattachés à son compte ; un compte sans droit de lecture de l'espace ne voit ni le nom ni les
 * dates des autres, et son écriture pour un autre est refusée par le serveur. Au jour réel de l'application, dates posées autour du jour réel.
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
  await expect(page.getByRole('heading', { name: 'Mes jours de travail', exact: true })).toBeVisible();
};

test('équipe : l’Administrateur écrit pour un compte et pour une personne sans compte ; chacun écrit les siens ; un compte sans lecture ne voit rien des autres', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.setViewportSize({ width: 1280, height: 813 });
  await page.getByLabel('Nom de l’espace').fill('Equipe');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Equipe'));
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await page.getByTestId('menu-model-choice').getByRole('button', { name: 'Décider plus tard' }).click();
  await nav(page).getByRole('button', { name: 'Membres et rôles', exact: true }).click();
  await passerEnEquipe(page);
  const paul = await bridgeCall<{ id: string }>(page, 'access.createAccount', { name: 'Paul' });
  const sophie = await bridgeCall<{ id: string }>(page, 'access.createAccount', { name: 'Sophie' });
  const admin = (await bridgeCall<{ currentAccount: { id: string; name: string } }>(page, 'access.status')).currentAccount;
  const today = isoToday();

  // L'Administrateur : Paul (compte), puis une personne sans compte.
  await open(page);
  await expect(page.getByTestId('workdays-copy-note')).toContainText('copiées sur les ordinateurs de toute l’équipe');
  await page.getByLabel('Personne', { exact: true }).selectOption({ label: 'Paul' });
  await page.getByTestId('workdays-off').getByRole('button', { name: 'Ajouter une ligne' }).click();
  await page.getByLabel('Jours non travaillés : début 1').fill(addDays(today, 12));
  await page.getByLabel('Jours non travaillés : fin 1').fill(addDays(today, 14));
  await page.getByRole('button', { name: 'Enregistrer les jours' }).click();
  await expect(page.getByTestId('workdays-saved')).toBeVisible();
  await page.getByLabel('Personne', { exact: true }).selectOption({ label: 'Une autre personne sans compte…' });
  await page.getByLabel('Nom de la personne sans compte').fill('Prestataire Durand');
  await expect(page.getByTestId('workdays-no-account')).toContainText('seul l’Administrateur écrit ses jours');
  await page.getByTestId('workdays-off').getByRole('button', { name: 'Ajouter une ligne' }).click();
  await page.getByLabel('Jours non travaillés : début 1').fill(addDays(today, 30));
  await page.getByRole('button', { name: 'Enregistrer les jours' }).click();
  await expect(page.getByTestId('workdays-saved')).toBeVisible();
  await shot(page, 'cal-c-02-vue-administrateur');
  const all = await bridgeCall<{ people: { name: string; account: string | null }[] }>(page, 'workcal.get');
  expect(all.people.map((p) => [p.name, p.account === null ? 'nom' : 'compte']).sort()).toEqual([['Paul', 'compte'], ['Prestataire Durand', 'nom']]);

  // Paul : voit les siens (écrits par l'Administrateur), pas de sélecteur, écrit les siens.
  await bridgeCall(page, 'access.selectAccount', { accountId: paul.id });
  await open(page);
  await expect(page.getByTestId('workdays-pick')).toHaveCount(0);
  await expect(page.getByLabel('Jours non travaillés : début 1')).toHaveValue(addDays(today, 12));
  await page.getByTestId('workdays-worked').getByRole('button', { name: 'Ajouter une ligne' }).click();
  await page.getByLabel('Jours travaillés quand même : début 1').fill(addDays(today, 13));
  await page.getByLabel('Jours travaillés quand même : partie 1').selectOption({ label: 'Après-midi' });
  await page.getByRole('button', { name: 'Enregistrer les jours' }).click();
  await expect(page.getByTestId('workdays-saved')).toBeVisible();
  // Un tiers est refusé par le serveur, rien n'est écrit.
  const forbidden = await bridgeTry(page, 'workcal.setPerson', { account: null, name: 'Prestataire Durand', rhythms: [], off: [], worked: [] });
  expect(forbidden.ok).toBe(false);
  expect(forbidden.error?.code).toBe('FORBIDDEN');
  const forbiddenAccount = await bridgeTry(page, 'workcal.setPerson', { account: sophie.id, name: null, rhythms: [], off: [], worked: [] });
  expect(forbiddenAccount.error?.code).toBe('FORBIDDEN');

  // Sophie (aucun droit de lecture de l'espace) : ni le nom ni les dates des autres à l'écran ; ses propres jours seulement.
  await bridgeCall(page, 'access.selectAccount', { accountId: sophie.id });
  await open(page);
  await expect(page.getByTestId('workdays-pick')).toHaveCount(0);
  const body = page.getByTestId('workdays-page');
  await expect(body).not.toContainText('Paul');
  await expect(body).not.toContainText('Durand');
  await expect(body).not.toContainText(addDays(today, 12));
  await expect(page.getByLabel('Jours non travaillés : début 1')).toHaveCount(0);
  const hers = await bridgeCall<{ people: unknown[]; self: { accountId: string } }>(page, 'workcal.get');
  expect(hers.people).toEqual([]);
  expect(hers.self.accountId).toBe(sophie.id);
  expect((await bridgeTry(page, 'workcal.people')).error?.code).toBe('FORBIDDEN');
  await page.getByTestId('workdays-off').getByRole('button', { name: 'Ajouter une ligne' }).click();
  await page.getByLabel('Jours non travaillés : début 1').fill(addDays(today, 40));
  await page.getByRole('button', { name: 'Enregistrer les jours' }).click();
  await expect(page.getByTestId('workdays-saved')).toBeVisible();
  // Retour à l'Administrateur : tout est là, rattaché aux comptes.
  await bridgeCall(page, 'access.selectAccount', { accountId: admin.id });
  const final = await bridgeCall<{ people: { name: string }[] }>(page, 'workcal.get');
  expect(final.people.map((p) => p.name).sort()).toEqual(['Paul', 'Prestataire Durand', 'Sophie']);
  await app.close();
});
