/**
 * Avancement réel dans le planning (D-333 ; UC-16, UC-19, UC-21) sur le produit construit : saisie du pourcentage achevé, du début réel et de la fin
 * réelle depuis la liste du Gantt (valeurs proposées comme Microsoft Project), colonnes « % achevé », « Début réel », « Fin réelle », part achevée
 * dessinée dans la barre, pourcentage calculé d'une tâche parente, écart de fin à la référence compté sur la fin réelle, recalcul qui aligne les dates
 * sur le réel et avance le successeur, « Annuler » d'une saisie ; limites de D-329 levées : marge et repère de référence d'un jalon, barre grise d'un
 * parent non rognée. Dates passées fixes (octobre 2025, lundi à vendredi ; lundi 13, 20, 27) ; valeurs comptées à la main.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { methodeJalons, XT_JALONS_KEY } from '../fixtures/mandat-x-t/methode-jalons';
import { launch, sandbox, shot } from './app';
import { ongletProjet } from './helpers/onglets-projet';
import { ouvrirProjet, rubrique } from './helpers/espaces';

async function api<T>(page: Page, method: string, params: unknown): Promise<T> {
  return page.evaluate(
    async ({ method, params }) => {
      const b = (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs;
      const r = await b.invoke(method as never, params as never);
      if (!r.ok) throw new Error(r.error.message);
      return r.data as never;
    },
    { method, params },
  ) as Promise<T>;
}
type ItemLite = { id: string; ref: string; title: string; fields: Record<string, unknown>; percentComplete?: number; actualStart?: string; actualEnd?: string };

test('Planning : avancement réel saisi, écart au réel, recalcul aligné sur le réel ; jalon et parent dessinés', async () => {
  test.setTimeout(300_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’espace').fill('Suivi');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Suivi'));
  await page.getByLabel('Votre nom').fill('Camille');
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Suivi');
  await api(page, 'methods.importDefinition', { definition: methodeJalons() });
  const projectId = (await api<{ id: string }>(page, 'projects.create', { name: 'Déménagement', methodKey: XT_JALONS_KEY })).id;
  const mk = (title: string, fields: Record<string, string>, parentId?: string, typeKey = 'action') =>
    api<ItemLite>(page, 'items.create', { projectId, typeKey, title, fields, ...(parentId ? { parentId } : {}) });
  const dep = (succ: ItemLite, pred: ItemLite) => api(page, 'links.create', { projectId, fromId: succ.id, toId: pred.id, kind: 'depends_on' });
  // A 13-17 ; B 20-21 après A ; jalon J le 24 après B ; parent P avec sa sous-tâche E 27-28 (fin du planning).
  const A = await mk('Trier', { debut: '2025-10-13', echeance: '2025-10-17' });
  const B = await mk('Emballer', { debut: '2025-10-20', echeance: '2025-10-21' });
  const J = await mk('Camion réservé', { date_jalon: '2025-10-24' }, undefined, 'jalon');
  const P = await mk('Installer', {});
  const E = await mk('Monter les meubles', { debut: '2025-10-27', echeance: '2025-10-28' }, P.id);
  await dep(B, A);
  await dep(J, B);
  await api(page, 'baselines.capture', { projectId, label: 'Planning validé' });

  const nav = page.getByRole('navigation', { name: 'Navigation de l’espace' });
  await rubrique(nav, 'Projets');
  await ouvrirProjet(page, 'Déménagement');
  await ongletProjet(page, 'Planning');
  await page.getByRole('radiogroup', { name: 'Affichage du planning' }).getByRole('radio', { name: 'Gantt' }).check();
  const view = page.getByTestId('gantt-view');
  const row = (it: ItemLite) => view.locator(`tr[data-row-id="${it.id}"]`);
  const bar = (it: ItemLite) => view.locator(`.wx-bar[data-id=":${it.id}"]`);
  await expect(row(A).getByTestId('gantt-percent')).toContainText('0 %');
  await view.getByTestId('gantt-all-columns').check(); // C1 (PIL-08) : début et fin réels parmi les colonnes détaillées
  await expect(row(A).getByTestId('gantt-actual-start')).toHaveText('—');

  // Limites de D-329 levées : jalon J (le 24, au plus tard le 28 → 4 jours civils, 128 px) et son repère de référence ; parent P non rogné.
  await expect(bar(J).getByTestId('gantt-float')).toHaveAttribute('style', /width: 128px/);
  await expect(bar(J).getByTestId('gantt-ref-bar')).toHaveAttribute('style', /left: 0px/);
  await expect(bar(P).getByTestId('gantt-ref-bar')).toHaveCount(1);
  expect(await bar(P).evaluate((el) => (globalThis as unknown as { getComputedStyle: (e: unknown) => { clipPath: string } }).getComputedStyle(el).clipPath)).toBe('none');

  // Saisie sur A : 100 % puis on quitte le champ → début et fin réels proposés aux dates prévues ; la fin réelle est corrigée au mercredi 15.
  await row(A).getByTestId('gantt-progress-open').click();
  const form = row(A).getByTestId('gantt-progress-form');
  await form.getByTestId('gantt-progress-percent').fill('100');
  await form.getByTestId('gantt-progress-start').focus();
  await expect(form.getByTestId('gantt-progress-start')).toHaveValue('2025-10-13');
  await expect(form.getByTestId('gantt-progress-end')).toHaveValue('2025-10-17');
  await form.getByTestId('gantt-progress-end').fill('2025-10-15');
  await form.getByTestId('gantt-progress-submit').click();
  await expect(view.getByTestId('gantt-announce')).toHaveText(`Avancement de ${A.ref} : 100 %, commencé le 13/10/2025, fini le 15/10/2025.`);
  await expect(row(A).getByTestId('gantt-percent')).toContainText('100 %');
  await expect(row(A).getByTestId('gantt-actual-start')).toHaveText('13/10/2025');
  await expect(row(A).getByTestId('gantt-actual-end')).toHaveText('15/10/2025');
  await expect(bar(A).getByTestId('gantt-done')).toHaveAttribute('style', /width: 100%/);
  // Écart de fin à la référence compté sur la fin réelle : finie 2 jours de travail plus tôt que la référence (17).
  await expect(row(A).getByTestId('gantt-ref-gap')).toHaveText('2 jours d’avance');
  expect(await api<ItemLite>(page, 'items.get', { id: A.id })).toMatchObject({ percentComplete: 100, actualStart: '2025-10-13', actualEnd: '2025-10-15' });

  // Refus d'une règle : 30 % sans début réel n'est pas possible (la proposition le remplit) ; une fin avant le début est refusée au bon champ.
  await row(B).getByTestId('gantt-progress-open').click();
  const formB = row(B).getByTestId('gantt-progress-form');
  await formB.getByTestId('gantt-progress-percent').fill('100');
  await formB.getByTestId('gantt-progress-start').fill('2025-10-21');
  await formB.getByTestId('gantt-progress-end').fill('2025-10-20');
  await formB.getByTestId('gantt-progress-submit').click();
  await expect(formB.getByTestId('gantt-progress-error')).toHaveText('La fin réelle ne peut pas précéder le début réel.');
  // Puis 30 % commencé le 20 : écrit, et « Annuler » le retire.
  await formB.getByTestId('gantt-progress-percent').fill('30');
  await formB.getByTestId('gantt-progress-start').fill('2025-10-20');
  await formB.getByTestId('gantt-progress-end').fill('');
  await formB.getByTestId('gantt-progress-submit').click();
  await expect(row(B).getByTestId('gantt-percent')).toContainText('30 %');
  await view.getByTestId('gantt-undo').click();
  await expect(row(B).getByTestId('gantt-percent')).toContainText('0 %');
  await expect.poll(async () => (await api<ItemLite>(page, 'items.get', { id: B.id })).percentComplete).toBeUndefined();

  // Parent : pourcentage calculé depuis sa sous-tâche, jamais saisi.
  await row(E).getByTestId('gantt-progress-open').click();
  const formE = row(E).getByTestId('gantt-progress-form');
  await formE.getByTestId('gantt-progress-percent').fill('50');
  await formE.getByTestId('gantt-progress-start').fill('2025-10-27');
  await formE.getByTestId('gantt-progress-submit').click();
  await expect(row(E).getByTestId('gantt-percent')).toContainText('50 %');
  await expect(row(P).getByTestId('gantt-percent')).toHaveText('50 % (calculé)');
  await expect(row(P).getByTestId('gantt-progress-open')).toHaveCount(0);
  await expect(bar(P).getByTestId('gantt-done')).toHaveAttribute('style', /width: 50%/);
  await view.getByTestId('gantt-table').scrollIntoViewIfNeeded();
  await shot(page, 'planning-avancement-reel-liste');
  await view.getByTestId('gantt-chart').scrollIntoViewIfNeeded();
  await shot(page, 'planning-avancement-reel-gantt');

  // Recalcul « dès que possible » : A est alignée sur son réel (fin le 15), B avance au jeudi 16 → vendredi 17, le jalon suit au 17.
  await view.getByTestId('gantt-more').click(); // D1 : rangé dans « Autres commandes »
  await view.getByRole('menuitem', { name: 'Recalculer le planning…' }).click();
  const panel = view.getByTestId('gantt-recalc-panel');
  await panel.getByTestId('gantt-recalc-asap').check();
  const lines = panel.getByTestId('gantt-recalc-table').locator('tbody tr');
  await expect(lines.filter({ hasText: A.ref })).toContainText('13/10/2025 → 15/10/2025');
  await expect(lines.filter({ hasText: A.ref })).toContainText('aligné sur le réel');
  await expect(lines.filter({ hasText: B.ref })).toContainText('16/10/2025 → 17/10/2025');
  await shot(page, 'planning-avancement-reel-recalcul');
  await panel.getByRole('button', { name: 'Appliquer' }).click();
  await expect.poll(async () => (await api<ItemLite>(page, 'items.get', { id: A.id })).fields).toMatchObject({ debut: '2025-10-13', echeance: '2025-10-15' });
  await expect.poll(async () => (await api<ItemLite>(page, 'items.get', { id: B.id })).fields).toMatchObject({ debut: '2025-10-16', echeance: '2025-10-17' });
  // L'avancement saisi n'est pas touché par le recalcul.
  expect(await api<ItemLite>(page, 'items.get', { id: A.id })).toMatchObject({ percentComplete: 100, actualEnd: '2025-10-15' });
  await app.close();
});
