/**
 * EQUIPE-DROITS, étape 5b, sur l'application assemblée (UC-36, UC-18 ; D-274, Q-5a-1) — on ne fusionne pas un nom dans sa propre personne :
 * en équipe, dans la fenêtre de fusion (ouverte depuis les propositions au-dessus de la charge, ou depuis la fusion libre de la liste), quand
 * l'une des deux écritures est la personne du compte courant, ou le deviendrait, « Fusionner » est désactivé et la fenêtre dit pourquoi ;
 * « Ce sont deux personnes différentes » reste. Le serveur refuse avec le même texte. Un autre responsable fait la fusion.
 * Dates calculées à partir du jour (semaine du prochain lundi, comme `res-pers2-suite.spec.ts`) : l'attendu est écrit à la main.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { pilotageSimpleMethod } from '../fixtures/example-methods';
import { launch, sandbox, sansCodeSurCePoste, shot } from './app';
import { ongletProjet } from './helpers/onglets-projet';
import { holidayDates } from '../../src/core/domain/public-holidays';

const SELF_MERGE = 'Vous ne pouvez pas fusionner un nom dans votre propre personne : demandez-le à un autre chef de projet ou à l’administrateur.';

function testWeek() {
  const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const monday = new Date();
  monday.setHours(12, 0, 0, 0);
  monday.setDate(monday.getDate() + ((8 - monday.getDay()) % 7 || 7));
  const week = () => [0, 1, 2, 3, 4].map((n) => iso(new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + n, 12)));
  while (week().some((d) => holidayDates(Number(d.slice(0, 4))).includes(d))) monday.setDate(monday.getDate() + 7);
  const [mon, tue, wed] = week() as [string, string, string];
  return { mon, tue, wed };
}
const W = testWeek();

/** Appel par le pont ; un refus rend `{ refused: message }` au lieu de lever. */
async function api<T>(page: Page, method: string, params?: unknown): Promise<T> {
  return page.evaluate(
    async ({ method, params }) => {
      const b = (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs;
      const r = await b.invoke(method as never, params as never);
      if (!r.ok) return { refused: r.error.message, code: r.error.code } as unknown;
      return r.data as unknown;
    },
    { method, params },
  ) as Promise<T>;
}
type People = { people: { id: string; name: string; accountId: string | null; aliases: { name: string; confirmedBy: string }[] }[] };

test('en équipe : Marc Petit ne fusionne pas « M. Petit » dans sa propre personne (bouton désactivé, phrase dite, serveur du même avis) ; Rita, autre responsable, la fait', async () => {
  test.setTimeout(300_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.setViewportSize({ width: 1280, height: 813 });
  await page.getByLabel('Nom de l’espace').fill('Équipe fusion');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Equipe'));
  await page.getByLabel('Votre nom').fill('Marc Petit');
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.getByRole('heading', { name: 'Mon travail', exact: true })).toBeVisible();
  await api(page, 'methods.importDefinition', { definition: pilotageSimpleMethod() });
  const chantier = await api<{ id: string }>(page, 'projects.create', { name: 'Chantier', methodKey: 'exemple.simple_pilotage', fields: {} });
  const action = (title: string, fields: Record<string, string | number>) => api(page, 'items.create', { projectId: chantier.id, typeKey: 'action', title, fields });
  await action('Serveurs', { responsable: 'Marc Petit', charge: 3, echeance: W.wed });
  await action('Bascule', { responsable: 'M. Petit', charge: 2, echeance: W.tue });
  const owner = await api<{ currentAccount: { id: string; name: string } }>(page, 'access.enableTeam', { confirm: true });
  expect(owner.currentAccount.name).toBe('Marc Petit');
  await sansCodeSurCePoste(page);
  const responsable = await api<{ id: string }>(page, 'access.createRole', { name: 'Responsable (essai)', fromPreset: 'responsable-projet' });
  const rita = await api<{ id: string }>(page, 'access.createAccount', { name: 'Rita Chef' });
  await api(page, 'access.assign', { accountId: rita.id, roleId: responsable.id, scope: { kind: 'project', projectId: chantier.id } });

  const nav = page.getByRole('navigation', { name: 'Navigation de l’espace' });
  const as = async (id: string, name: string) => {
    await nav.getByRole('button', { name: 'Aide', exact: true }).click();
    await api(page, 'access.selectAccount', { accountId: id });
    await expect(page.getByTestId('current-account')).toContainText(name);
  };
  const openCharge = async () => {
    await nav.getByRole('button', { name: 'Projets', exact: true }).click();
    await page.locator('.project-card', { hasText: 'Chantier' }).click();
    await ongletProjet(page, 'Charge', { exact: true });
  };
  const proposals = page.locator('[data-people="propositions"]');
  const confirm = page.getByRole('dialog', { name: 'Fusionner ces deux écritures ?' });
  const people = page.getByRole('dialog', { name: 'Liste des personnes' });
  const pair = 'Fusionner « M. Petit » et « Marc Petit »…';

  // 1. Marc Petit (Administrateur), aucune personne « Marc Petit » encore inscrite : la garder la créerait liée à son compte.
  await openCharge();
  await proposals.getByRole('button', { name: pair }).click();
  await expect(confirm.getByText(SELF_MERGE)).toBeVisible();
  await expect(confirm.getByRole('button', { name: 'Fusionner', exact: true })).toBeDisabled();
  // L'autre sens n'ouvre rien de plus : le bouton reste désactivé quel que soit le nom gardé.
  await confirm.getByRole('radio', { name: 'M. Petit' }).check();
  await expect(confirm.getByRole('button', { name: 'Fusionner', exact: true })).toBeDisabled();
  await expect(confirm.getByRole('button', { name: 'Ce sont deux personnes différentes' })).toBeEnabled();
  await expect(confirm.getByRole('button', { name: 'Ne rien fusionner' })).toBeEnabled();
  await shot(page, 'equipe-droits-5b-01-fusion-pas-soi');
  await confirm.getByRole('button', { name: 'Ne rien fusionner' }).click();
  await expect(confirm).toBeHidden();
  // Le serveur dit la même chose, et rien n'est écrit.
  expect(await api(page, 'people.merge', { keep: 'Marc Petit', absorb: 'M. Petit', confirmed: true })).toEqual({ refused: SELF_MERGE, code: 'FORBIDDEN' });
  expect((await api<People>(page, 'people.list')).people).toEqual([]);

  // 2. Personne « Marc Petit » inscrite (liée à son compte) : la fusion libre de la liste est désactivée de même.
  await api(page, 'people.add', { name: 'Marc Petit' });
  await page.locator('[data-people="barre"]').getByRole('button', { name: 'Liste des personnes…' }).click();
  await expect(people).toBeVisible();
  await people.getByLabel('Première écriture').fill('Marc Petit');
  await people.getByLabel('Seconde écriture').fill('Claire Dubois');
  await people.locator('[data-people="fusion-libre"]').getByRole('button', { name: 'Fusionner…' }).click();
  await expect(confirm.getByText(SELF_MERGE)).toBeVisible();
  await expect(confirm.getByRole('button', { name: 'Fusionner', exact: true })).toBeDisabled();
  await confirm.getByRole('button', { name: 'Ne rien fusionner' }).click();
  await people.getByRole('button', { name: 'Fermer' }).click();

  // 3. Rita, Responsable du projet : la même proposition se confirme ; l'écriture « M. Petit » devient celle de Marc Petit, signée par Rita.
  await as(rita.id, 'Rita Chef');
  await openCharge();
  await proposals.getByRole('button', { name: pair }).click();
  await expect(confirm.getByText(SELF_MERGE)).toHaveCount(0);
  await confirm.getByRole('radio', { name: 'Marc Petit' }).check();
  await confirm.getByRole('button', { name: 'Fusionner', exact: true }).click();
  await expect(confirm).toBeHidden();
  const merged = (await api<People>(page, 'people.list')).people.find((p) => p.name === 'Marc Petit')!;
  expect(merged).toMatchObject({ accountId: owner.currentAccount.id, aliases: [{ name: 'M. Petit', confirmedBy: 'Rita Chef' }] });
  await app.close();
});
