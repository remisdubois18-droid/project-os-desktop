/**
 * Mandat D-288, tranche jalons-suites (EXT-A-4, EXT-A-6, EXT-A-10 ; UC-12, UC-20), sur l'application assemblée, poste seul.
 * Claire prépare au Studio une méthode dont le point « Arbitrage budgétaire » est réservé au « Responsable du budget » sans
 * délégataire : l'essai l'avertit (« à vérifier »), la publication reste possible. La sortie du cadrage est réservée au même rôle,
 * avec le délégataire « Suppléant ». Dans « Rôles du projet », chaque rôle dit ce qu'il décide ; Claire déclare l'absence de Marie
 * Martin (panne : l'attribution du titulaire est retirée pendant que la fenêtre est ouverte, refus dit, rien d'écrit ; fenêtre
 * rouverte, enregistrée).
 * « Mon travail » dit alors « réservée à « Responsable du budget » » et « Luc Petit peut décider à sa place ».
 * Dates relatives au jour de l'essai (aucune horloge injectable dans Electron).
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { launch, sandbox } from './app';
import { ongletProjet } from './helpers/onglets-projet';

type Json = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

async function api<T = Json>(page: Page, method: string, params?: unknown): Promise<T> {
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

const day = (offset: number) => {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const fr = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;
const period = (from: string, to: string) => (from.slice(0, 4) === to.slice(0, 4) ? `du ${fr(from).slice(0, 5)} au ${fr(to).slice(0, 5)}` : `du ${fr(from)} au ${fr(to)}`);

const AVERTISSEMENT =
  'À vérifier : Le point « Arbitrage budgétaire » est réservé au rôle « Responsable du budget » sans aucun délégataire prévu : si le titulaire est absent, personne ne pourra décider.';

test('jalon réservé : averti à l’essai, dit dans « Rôles du projet » et dans « Mon travail » ; panne pendant la déclaration d’absence', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  const erreurs: string[] = [];
  page.on('pageerror', (e) => erreurs.push(e.message));
  await page.getByLabel('Nom de l’espace').fill('Quartiers');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Quartiers'));
  await page.getByLabel('Votre nom').fill('Claire');
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Quartiers');
  const nav = page.getByRole('navigation', { name: 'Navigation de l’espace' });

  // Brouillon de méthode (par l'API, comme j4a) : sortie du cadrage réservée avec délégataire ; point réservé sans délégataire.
  const key = 'user.amenagement_reserve';
  const source = (await api(page, 'methods.get', { key: 'builtin.phases', version: '1.3.0' })).definition as Json;
  Object.assign(source, { key, version: '1.0.0', name: 'Aménagement réservé', formatVersion: 2 });
  source.projectRoles = [{ key: 'resp_budget', label: 'Responsable du budget' }, { key: 'suppleant', label: 'Suppléant' }];
  source.phases[0].exit = { ...(source.phases[0].exit ?? { checks: [] }), checks: [], deciderRole: 'resp_budget', approval: 'reserved', delegateRoles: ['suppleant'] };
  source.phases[0].points = [{ id: 'pt_arbitrage', label: 'Arbitrage budgétaire', level: 'info', deciderRole: 'resp_budget', approval: 'reserved', checks: [] }];
  await api(page, 'methods.createDraft', { key, version: '1.0.0', name: source.name, definition: source });

  // 1. Studio : l'essai avertit, sans bloquer.
  await nav.getByRole('button', { name: 'Méthodes', exact: true }).click();
  await page.getByRole('button', { name: 'Modifier « Aménagement réservé » v1.0.0' }).click();
  const problemes = page.getByRole('region', { name: 'Problèmes de la méthode' });
  await expect(problemes).toContainText(AVERTISSEMENT);
  await expect(problemes).toContainText('0 bloquant');
  await page.getByRole('button', { name: 'Publier…' }).click();
  const publier = page.getByRole('dialog').getByRole('button', { name: /^Publier définitivement la version 1\.0\.0/ });
  await expect(publier).toBeEnabled();
  await publier.click();
  await expect(page.getByRole('heading', { name: /Aménagement réservé v1\.0\.0/ })).toBeVisible();

  const projet = await api<{ id: string }>(page, 'projects.create', { name: 'Square des Tilleuls', methodKey: key, methodVersion: '1.0.0' });
  await api(page, 'phases.assignRole', { projectId: projet.id, roleKey: 'resp_budget', person: 'Marie Martin' });
  await api(page, 'phases.assignRole', { projectId: projet.id, roleKey: 'suppleant', person: 'Luc Petit' });

  // 2. « Rôles du projet » : ce que chaque rôle décide, et la réserve.
  await nav.getByRole('button', { name: 'Projets', exact: true }).click();
  await page.locator('.project-card', { hasText: 'Square des Tilleuls' }).click();
  await ongletProjet(page, 'Étapes et jalons');
  const ligne = (cle: string) => page.locator(`[data-phases="roles"] tr[data-role="${cle}"]`);
  const cadrage = source.phases[0].label as string;
  await expect(ligne('resp_budget').locator('td').nth(1)).toHaveText(
    `décide le jalon de « ${cadrage} » (approbation réservée) ; décide le point « Arbitrage budgétaire » (approbation réservée)`,
  );
  await expect(ligne('suppleant').locator('td').nth(1)).toHaveText('—');

  // 3. Panne : l'attribution du titulaire est retirée (autre fenêtre) pendant que la fenêtre d'absence est ouverte. Le relevé est
  // calculé par le noyau : refus dit dans la fenêtre, rien d'écrit.
  const from = day(-1);
  const to = day(5);
  await ligne('resp_budget').getByRole('button', { name: 'Absence du titulaire…' }).click();
  const fenetre = page.getByRole('dialog', { name: 'Absence du titulaire' });
  await expect(fenetre.locator('[data-role-absence="delegates"]')).toHaveText('Délégataire prévu : Luc Petit (« Suppléant »).');
  await api(page, 'phases.assignRole', { projectId: projet.id, roleKey: 'resp_budget', person: null });
  await fenetre.getByLabel('Du').fill(from);
  await fenetre.getByLabel('Au').fill(to);
  await fenetre.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(fenetre.getByRole('alert')).toContainText('Le rôle « Responsable du budget » n’est attribué à personne');
  expect(((await api(page, 'phases.overview', { projectId: projet.id })).roles as Json[]).find((r) => r.key === 'resp_budget')!.absences).toBeUndefined();
  await fenetre.getByRole('button', { name: 'Annuler' }).click();
  // Marie de nouveau titulaire, fenêtre rouverte : enregistrée ; relevé calculé par le noyau, égal à celui montré.
  await api(page, 'phases.assignRole', { projectId: projet.id, roleKey: 'resp_budget', person: 'Marie Martin' });
  await expect(ligne('resp_budget').getByRole('button', { name: 'Absence du titulaire…' })).toBeVisible();
  await ligne('resp_budget').getByRole('button', { name: 'Absence du titulaire…' }).click();
  await fenetre.getByLabel('Du').fill(from);
  await fenetre.getByLabel('Au').fill(to);
  await fenetre.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(fenetre).toBeHidden();
  await expect(ligne('resp_budget').locator('[data-absence-state="current"]')).toContainText(`absence de Marie Martin ${period(from, to)} — délégataire prévu : Luc Petit (« Suppléant »)`);

  // 4. « Mon travail → Décisions à prendre » : la fin d'étape réservée, et qui peut décider pendant l'absence.
  await nav.getByRole('button', { name: 'Mon travail', exact: true }).click();
  const tous = page.getByRole('button', { name: 'Tous mes projets' });
  if ((await tous.getAttribute('aria-pressed')) !== 'true') await tous.click();
  const sortie = page.locator('[data-cockpit="my-work-decisions"] li[data-stage-exit]');
  await expect(sortie).toHaveCount(1);
  await expect(sortie).toContainText('décideur : Marie Martin (Responsable du budget) · réservée à « Responsable du budget »');
  await expect(sortie.locator('[data-stage-exit-absence]')).toHaveText(`Absence de Marie Martin ${period(from, to)} : Luc Petit peut décider à sa place.`);
  await page.locator('[data-cockpit="my-work-decisions"]').screenshot({ path: test.info().outputPath('mon-travail-reserve.png') });
  expect(erreurs).toEqual([]);
  await app.close();
});
