/**
 * BAO-11, étape 4 — revues de risques dans le centre « Rappels » sur le produit construit : méthode de test publiée par
 * l'API (bloc de revue), risque dont la revue est en retard ; le groupe « Risques, marchés et décisions à revoir » le montre après les
 * autres groupes, le nombre du bouton le compte, la ligne ouvre la fiche. Relance 1 : la notification de bureau (double de
 * développement, comme `a4-rappels.spec.ts`) part quand seule une revue est due, avec un nombre et jamais le titre du risque.
 */
import { expect, test, type Page } from '@playwright/test';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { addDays } from '../../src/core/domain/dates';
import { raidMethod } from '../fixtures/raid/projet';
import { isoToday, launch, reglerRappels, sandbox, shot } from './app';

const REVIEW = { typeKey: 'risque', nextReviewField: 'prochaine_revue', lastReviewField: 'derniere_revue' };

// L'application installée ignore PROJECT_OS_FAKE_NOTIFICATION (`app.isPackaged`) : la notification n'est lue que sur l'application construite depuis les sources.
const SANS_DOUBLE_NOTIFICATION = !!process.env.PROJECT_OS_E2E_EXECUTABLE;
const lines = (file: string) => (existsSync(file) ? readFileSync(file, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l) as { title: string; body: string }) : []);

async function api(page: Page, steps: [string, unknown][]): Promise<unknown[]> {
  return page.evaluate(async (steps) => {
    const b = (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs;
    const out: unknown[] = [];
    for (const [method, params] of steps) {
      const r = await b.invoke(method as never, params as never);
      if (!r.ok) throw new Error(r.error.message);
      out.push(r.data);
    }
    return out;
  }, steps);
}

test('rappels : la revue en retard d’un risque est dans « Risques, marchés et décisions à revoir »', async () => {
  const s = sandbox();
  let { app, page } = await launch(s);
  await reglerRappels(page, { frequency: 'launch' }); // ce parcours éprouve le mode « au lancement » (défaut : chaque jour à 9 h, EP-14)
  await page.getByLabel('Nom de l’Espace de travail').fill('Rappels RAID');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Rappels RAID'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Rappels RAID');

  const today = isoToday();
  const [draft] = (await api(page, [['methods.createDraft', { from: { key: 'builtin.simple', version: '1.3.0' }, key: 'test.rappels_raid', name: 'Méthode rappels RAID' }]])) as { key: string; version: string }[];
  const definition = { ...raidMethod({ riskReviews: [REVIEW] }), key: draft!.key, version: draft!.version, name: 'Méthode rappels RAID' };
  const [, , project] = (await api(page, [
    ['methods.updateDraft', { key: draft!.key, version: draft!.version, definition }],
    ['methods.publish', { key: draft!.key, version: draft!.version }],
    ['projects.create', { name: 'Projet rappels RAID', methodKey: draft!.key }],
  ])) as [unknown, unknown, { id: string }];
  await api(page, [
    ['items.create', { projectId: project.id, typeKey: 'risque', title: 'Retard de livraison', fields: { probabilite: 'probable', impact: 'fort', prochaine_revue: addDays(today, -10) } }],
    // Revue lointaine : aucun rappel.
    ['items.create', { projectId: project.id, typeKey: 'risque', title: 'Météo', fields: { prochaine_revue: addDays(today, 60) } }],
  ]);

  // Relance : le centre relit les projets à l'ouverture de l'espace.
  await app.close();
  const file = join(s.root, 'notifications.jsonl');
  process.env.PROJECT_OS_FAKE_NOTIFICATION = file;
  try {
    ({ app, page } = await launch(s));
  } finally {
    delete process.env.PROJECT_OS_FAKE_NOTIFICATION;
  }
  // Seule une revue est due sur ce poste : la notification part quand même, avec un nombre, jamais le titre du risque.
  if (!SANS_DOUBLE_NOTIFICATION) {
    await expect.poll(() => lines(file), { timeout: 20_000 }).toHaveLength(1);
    expect(lines(file)[0]).toEqual({ title: 'Project OS', body: '1 échéance de module' });
    expect(JSON.stringify(lines(file))).not.toContain('Retard');
  }
  const button = page.getByTestId('reminders-button');
  await expect(button).toBeVisible({ timeout: 20_000 });
  await expect(button).toHaveAccessibleName(/Rappels du jour : 1/);
  await button.click();
  const panel = page.getByTestId('reminders-panel');
  const group = panel.locator('[data-group="modules"]');
  await expect(group.getByRole('heading')).toHaveText('Risques, marchés et décisions à revoir (1)');
  await expect(group).toContainText('Revue du risque : Retard de livraison');
  await expect(group).toContainText('Projet rappels RAID');
  await expect(group).not.toContainText('Météo');
  await expect(panel.locator('[data-group]')).toHaveCount(1);
  await shot(page, 'bao11-05-rappels-modules');

  await group.getByRole('button', { name: /Revue du risque : Retard de livraison/ }).click();
  await expect(page.getByRole('dialog').getByRole('heading', { name: /Retard de livraison/ })).toBeVisible();
  await app.close();
});
