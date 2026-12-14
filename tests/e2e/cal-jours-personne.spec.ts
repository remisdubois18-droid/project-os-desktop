/**
 * CAL-c sur l'application assemblée (D-136 Q2 et Q6, D-150, D-64) — espace individuel : la seule personne écrit tous les jours. Rubrique « Mes jours
 * de travail » : rythme daté, demi-journée, jour non travaillé, jour retiré gardé « retiré » puis rétabli, une autre personne par son nom, refus
 * avant tout appel d'une date à l'envers. Au jour réel de l'application : les dates sont posées autour du jour réel et ne dépendent ni du jour de
 * la semaine ni d'un férié (aucun nombre du produit n'utilise encore ces jours). Écran de 1280×813, clavier seul pour le rythme.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import { isoToday, launch, sandbox, shot } from './app';

const addDays = (iso: string, n: number): string => {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
const nav = (page: Page) => page.getByRole('navigation', { name: 'Navigation de l’espace' });
const bridgeCall = <T,>(page: Page, method: string, params?: unknown): Promise<T> =>
  page.evaluate(
    async ([m, p]) => {
      const bridge = (globalThis as unknown as { projectOs: { invoke(m: string, p: unknown): Promise<{ ok: boolean; data?: unknown; error?: { code: string; message: string } }> } }).projectOs;
      const r = await bridge.invoke(m as string, p);
      if (!r.ok) throw new Error(`${m} → ${r.error!.code} : ${r.error!.message}`);
      return r.data;
    },
    [method, params] as const,
  ) as Promise<T>;

test('espace individuel : mes jours de travail — rythme, demi-journée, retrait gardé puis rétabli, autre personne, refus d’une date à l’envers', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.setViewportSize({ width: 1280, height: 813 });
  await page.getByLabel('Nom de l’espace').fill('Seule');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Seule'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await page.getByTestId('menu-model-choice').getByRole('button', { name: 'Décider plus tard' }).click();
  await nav(page).getByRole('button', { name: 'Mes jours de travail', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Mes jours de travail', exact: true })).toBeVisible();
  await expect(page.getByTestId('workdays-only-recorded')).toContainText('seules les règles d’échéance du tableau comptent ces jours');
  // Espace individuel : pas de phrase de copie à l'équipe, et aucun motif demandé.
  await expect(page.getByTestId('workdays-copy-note')).toHaveCount(0);
  await expect(page.getByText(/motif/i).filter({ hasNot: page.getByText('Aucun motif n’est demandé.') })).toHaveCount(0);

  const today = isoToday();
  const [from, to] = [addDays(today, 3), addDays(today, 5)];
  const off = page.getByTestId('workdays-off');
  await off.getByRole('button', { name: 'Ajouter une ligne' }).click();
  await off.getByLabel('Jours non travaillés : début 1').fill(from);
  await off.getByLabel('Jours non travaillés : fin 1').fill(to);
  await off.getByLabel('Jours non travaillés : partie 1').selectOption({ label: 'Matin' });
  // Rythme daté : à partir de J+10, le mercredi ne se travaille pas ; au clavier.
  await page.getByRole('button', { name: 'Ajouter un rythme' }).click();
  await page.getByLabel('Rythme 1 : à partir du').fill(addDays(today, 10));
  await page.getByLabel('Semaine : mercredi (rythme 1)').focus();
  await page.getByLabel('Semaine : mercredi (rythme 1)').selectOption({ label: 'Ne travaille pas' });
  await shot(page, 'cal-c-01-jours-personne');
  await page.getByRole('button', { name: 'Enregistrer les jours' }).click();
  await expect(page.getByTestId('workdays-saved')).toHaveText('Jours enregistrés.');

  // Persistant : relu du serveur, et au retour sur l'écran.
  const state = await bridgeCall<{ people: { name: string; account: string | null; off: unknown[]; rhythms: { from: string }[] }[]; self: { team: boolean; name: string } }>(page, 'workcal.get');
  expect(state.self.team).toBe(false);
  expect(state.people).toHaveLength(1);
  expect(state.people[0]).toMatchObject({ account: null, off: [{ from, to, part: 'am' }], rhythms: [{ from: addDays(today, 10) }] });
  await nav(page).getByRole('button', { name: 'Projets', exact: true }).click();
  await nav(page).getByRole('button', { name: 'Mes jours de travail', exact: true }).click();
  await expect(page.getByLabel('Jours non travaillés : début 1')).toHaveValue(from);
  await expect(page.getByLabel('Jours non travaillés : partie 1')).toHaveValue('am');

  // Retirer : gardé « retiré », rétabli d'un geste, jamais supprimé (D-64).
  await page.getByRole('button', { name: 'Jours non travaillés : retirer la ligne 1' }).click();
  await page.getByRole('button', { name: 'Enregistrer les jours' }).click();
  await expect(page.getByTestId('workdays-saved')).toBeVisible();
  const withdrawn = page.getByTestId('workdays-withdrawn');
  await expect(withdrawn).toContainText('— retiré');
  await withdrawn.getByRole('button', { name: /^Rétablir/ }).click();
  await expect(page.getByLabel('Jours non travaillés : début 1')).toHaveValue(from);
  await page.getByRole('button', { name: 'Enregistrer les jours' }).click();
  await expect(withdrawn).toContainText('Aucun jour retiré.');

  // Refus avant tout appel : une date de fin avant le début.
  await page.getByLabel('Jours non travaillés : fin 1').fill(addDays(today, 1));
  await page.getByRole('button', { name: 'Enregistrer les jours' }).click();
  await expect(page.getByTestId('workdays-problem')).toContainText('finit avant de commencer');
  await page.getByLabel('Jours non travaillés : fin 1').fill(to);

  // Une autre personne, par son nom : la seule personne d'un espace individuel écrit pour toute personne.
  await page.getByLabel('Personne', { exact: true }).selectOption({ label: 'Une autre personne sans compte…' });
  await page.getByLabel('Nom de la personne sans compte').fill('Claire');
  await off.getByRole('button', { name: 'Ajouter une ligne' }).click();
  await off.getByLabel('Jours non travaillés : début 1').fill(addDays(today, 20));
  await page.getByRole('button', { name: 'Enregistrer les jours' }).click();
  await expect(page.getByTestId('workdays-saved')).toBeVisible();
  const after = await bridgeCall<{ people: { name: string }[] }>(page, 'workcal.get');
  expect(after.people.map((p) => p.name).sort()).toHaveLength(2);
  expect(after.people.map((p) => p.name)).toContain('Claire');

  // Relance 1 (points 3 et 10) : corriger une lettre du nom n’efface pas la saisie ; changer de personne avec une saisie en cours demande
  // confirmation (refusée ici : rien ne change) ; la personne enregistrée devient la personne choisie.
  await page.getByLabel('Personne', { exact: true }).selectOption({ label: 'Une autre personne sans compte…' });
  await page.getByLabel('Nom de la personne sans compte').fill('Dan');
  await off.getByRole('button', { name: 'Ajouter une ligne' }).click();
  await off.getByLabel('Jours non travaillés : début 1').fill(addDays(today, 40));
  await page.getByLabel('Nom de la personne sans compte').fill('Daniel');
  await expect(off.getByLabel('Jours non travaillés : début 1')).toHaveValue(addDays(today, 40));
  // W5-1 : la confirmation est la fenêtre de l'application ; une boîte du système ferait échouer l'essai.
  const natives: string[] = [];
  page.on('dialog', (d) => {
    natives.push(d.message());
    void d.dismiss();
  });
  const garde = page.getByRole('dialog', { name: 'Quitter sans enregistrer ?' });
  await page.getByLabel('Personne', { exact: true }).selectOption({ index: 0 });
  await expect(garde.getByRole('paragraph')).toHaveText('Des modifications ne sont pas enregistrées. Quitter sans les enregistrer ?');
  await garde.getByRole('button', { name: 'Continuer la saisie' }).click();
  await expect(garde).toBeHidden();
  expect(natives, 'aucune boîte du système').toEqual([]);
  await expect(page.getByLabel('Nom de la personne sans compte')).toHaveValue('Daniel');
  await page.getByRole('button', { name: 'Enregistrer les jours' }).click();
  await expect(page.getByTestId('workdays-saved')).toBeVisible();
  await expect(page.getByLabel('Personne', { exact: true }).locator('option:checked')).toHaveText('Daniel');
  await app.close();
});
