/**
 * Planning, corrections du 30/12/2026 sur l'application assemblée :
 * - D-1240 : une fermeture ajoutée après coup dit quelles tâches perdent des jours, montre les dates qui gardent leur durée, les écrit et les remet ;
 * - D-1241 : sous le Gantt, la liste d'un long planning s'écrit par tranches, et les listes « Ajouter une dépendance » à l'usage.
 * - D-1242 : une période vide dit où sont les tâches ; un déplacement essayé dit les dates limites et imposées qui ne tiendraient plus.
 * Dates fixes, comptées à la main : octobre 2031, du lundi 13 au vendredi 24, sans jour férié.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import { launch, sandbox, shot } from './app';
import { ongletProjet } from './helpers/onglets-projet';
import { ouvrirProjet, partie, rubrique } from './helpers/espaces';
import { vuePortefeuille } from './helpers/vues-portefeuille';

type ItemLite = { id: string; ref: string; rev: number; fields: Record<string, unknown> };
const api = <T,>(page: Page, method: string, params?: unknown): Promise<T> =>
  page.evaluate(
    async ([m, p]) => {
      const bridge = (globalThis as unknown as { projectOs: { invoke(m: string, p: unknown): Promise<{ ok: boolean; data?: unknown; error?: { message: string } }> } }).projectOs;
      const r = await bridge.invoke(m as string, p);
      if (!r.ok) throw new Error(`${m} : ${r.error!.message}`);
      return r.data;
    },
    [method, params] as const,
  ) as Promise<T>;

const ouvrir = async (nom: string) => {
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’Espace de travail').fill(nom);
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, nom));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
  const { id: projectId } = await api<{ id: string }>(page, 'projects.create', { name: 'Déménagement', code: 'DEM', methodKey: 'builtin.simple' });
  return { app, page, projectId };
};

test('une fermeture ajoutée après coup : les tâches raccourcies sont dites, leur durée gardée, puis remises', async () => {
  const { app, page, projectId } = await ouvrir('Fermeture');
  const mk = (title: string, debut: string, echeance: string) => api<ItemLite>(page, 'items.create', { projectId, typeKey: 'action', title, fields: { debut, echeance } });
  const trier = await mk('Trier', '2031-10-13', '2031-10-17');
  const charger = await mk('Charger', '2031-10-20', '2031-10-21');
  await api(page, 'links.create', { projectId, fromId: charger.id, toId: trier.id, kind: 'depends_on' });
  const dates = async (i: ItemLite) => {
    const { fields } = await api<ItemLite>(page, 'items.get', { id: i.id });
    return `${String(fields.debut)} ${String(fields.echeance)}`;
  };

  await rubrique(page, 'Mes jours de travail');
  const team = page.getByTestId('workdays-team');
  await team.getByRole('button', { name: 'Ajouter une fermeture' }).click();
  await team.getByLabel('Fermeture de l’équipe : début 1').fill('2031-10-15');
  await team.getByLabel('Fermeture de l’équipe : fin 1').fill('2031-10-16');
  await team.getByRole('button', { name: 'Enregistrer pour l’équipe' }).click();
  const lost = team.getByTestId('workdays-lost');
  await expect(lost).toContainText('1 tâche perd des jours de travail dans « Déménagement ».');
  expect(await dates(trier)).toBe('2031-10-13 2031-10-17');

  await lost.getByRole('button', { name: 'Garder leur durée…' }).click();
  const dialog = page.getByRole('dialog', { name: 'Garder la durée des tâches' });
  await expect(dialog.getByRole('row', { name: /Trier/ })).toContainText('3 au lieu de 5');
  await expect(dialog.getByRole('row', { name: /Trier/ })).toContainText('13/10/2031 au 21/10/2031');
  await expect(dialog).toContainText('Charger : 22/10/2031 au 23/10/2031, au lieu de 20/10/2031 au 21/10/2031');
  await shot(page, 'd1240-garder-la-duree');
  // Décochée : plus rien à garder.
  await dialog.getByLabel(`Garder la durée de ${trier.ref}`).uncheck();
  await expect(dialog.getByTestId('workdays-keep')).toBeDisabled();
  await dialog.getByLabel(`Garder la durée de ${trier.ref}`).check();
  await dialog.getByTestId('workdays-keep').click();
  await expect(lost).toContainText('1 tâche garde sa durée, 1 suivante repoussée.');
  expect([await dates(trier), await dates(charger)]).toEqual(['2031-10-13 2031-10-21', '2031-10-22 2031-10-23']);
  await lost.getByRole('button', { name: 'Annuler' }).click();
  await expect(lost).toContainText('Annulé : les dates sont celles d’avant.');
  expect([await dates(trier), await dates(charger)]).toEqual(['2031-10-13 2031-10-17', '2031-10-20 2031-10-21']);
  await app.close();
});

test('un long planning : la liste s’écrit par tranches, et une dépendance s’ajoute vers sa dernière ligne', async () => {
  test.setTimeout(180_000);
  const { app, page, projectId } = await ouvrir('Long');
  const items = await page.evaluate(async (id) => {
    const bridge = (globalThis as unknown as { projectOs: { invoke(m: string, p: unknown): Promise<{ data: { id: string; ref: string } }> } }).projectOs;
    const out: { id: string; ref: string }[] = [];
    for (let i = 0; i < 230; i += 1) out.push((await bridge.invoke('items.create', { projectId: id, typeKey: 'action', title: `Tâche ${i}`, fields: { debut: '2031-10-13', echeance: '2031-10-14' } })).data);
    return out;
  }, projectId);
  await ouvrirProjet(page, 'Déménagement');
  await ongletProjet(page, 'Planning', { exact: true });
  await page.getByRole('radiogroup', { name: 'Affichage du planning' }).getByRole('radio', { name: 'Gantt' }).check();
  const view = page.getByTestId('gantt-view');
  const rows = view.getByTestId('gantt-table').locator('tbody tr[data-row-id]');
  await expect(rows).toHaveCount(200);
  const succ = view.getByTestId('gantt-link-succ');
  await expect(succ.locator('option')).toHaveCount(1);

  // Au clavier : le bouton de fin de tranche mène à la première ligne ajoutée.
  await view.getByRole('button', { name: 'Afficher plus de lignes (30 restantes)' }).press('Enter');
  await expect(rows).toHaveCount(230);
  await expect(rows.nth(200).getByTestId('gantt-row')).toBeFocused();
  await succ.focus();
  await expect(succ.locator('option')).toHaveCount(231);
  await succ.selectOption(items[229]!.id);
  const pred = view.getByTestId('gantt-link-pred');
  await pred.focus();
  await pred.selectOption(items[0]!.id);
  await view.getByRole('button', { name: 'Ajouter le lien' }).click();
  await expect(view.getByTestId('gantt-announce')).toContainText(`Lien ajouté : ${items[229]!.ref} dépend de ${items[0]!.ref}`);
  await expect(view.locator(`tr[data-row-id="${items[229]!.id}"]`).getByTestId('gantt-pred-text')).toHaveText(items[0]!.ref);
  await app.close();
});

test('des tâches lointaines : la Frise s’ouvre dessus, l’Équipe y mène ; un déplacement essayé nomme les dates limites', async () => {
  const { app, page, projectId } = await ouvrir('Loin');
  const mk = (title: string, debut: string, echeance: string) => api<ItemLite>(page, 'items.create', { projectId, typeKey: 'action', title, fields: { debut, echeance } });
  const trier = await mk('Trier', '2031-10-13', '2031-10-17');
  const visite = await mk('Visite', '2031-10-20', '2031-10-20');
  await api(page, 'items.setScheduling', { id: trier.id, constraint: null, deadline: '2031-10-20' });
  await api(page, 'items.setScheduling', { id: visite.id, constraint: { type: 'mso', date: '2031-10-20' }, deadline: null });
  await ouvrirProjet(page, 'Déménagement');
  await ongletProjet(page, 'Planning', { exact: true });
  const affichage = page.getByRole('radiogroup', { name: 'Affichage du planning' });
  await affichage.getByRole('radio', { name: 'Frise' }).check();
  const frise = page.locator('.timeline-scroll');
  await expect(frise).toBeVisible();
  await expect
    .poll(() =>
      frise.evaluate((el) => {
        const box = el.getBoundingClientRect();
        return [...el.querySelectorAll('.timeline-bar')].filter((b) => b.getBoundingClientRect().left >= box.left + 320 && b.getBoundingClientRect().left < box.right).length;
      }),
    )
    .toBeGreaterThan(0);
  await shot(page, 'd1242-frise-ouverte-sur-les-taches');

  await affichage.getByRole('radio', { name: 'Équipe' }).check();
  const equipe = page.getByTestId('team-view');
  await expect(equipe.getByTestId('team-nothing-here')).toContainText('Rien sur cette période. Prochaine tâche le 13/10/2031.');
  await expect(equipe).not.toContainText('n’a de date');
  await shot(page, 'd1242-equipe-periode-vide');
  await equipe.getByRole('button', { name: 'Aller au 13/10/2031' }).click();
  await expect(equipe.getByRole('button', { name: /Trier/ })).toBeVisible();
  await expect(equipe.getByTestId('team-nothing-here')).toHaveCount(0);

  await partie(page, 'Portefeuille');
  await vuePortefeuille(page, 'Feuille de route');
  await page.getByTestId('roadmap-try-open').click();
  await page.getByRole('button', { name: 'Une semaine plus tard' }).click();
  const effet = page.getByTestId('roadmap-try-effect');
  await expect(effet).toContainText('1 date limite serait dépassée et 1 date imposée ne serait plus tenue.');
  await expect(effet).toContainText(`${trier.ref} Trier : fin le 24/10/2031, date limite le 20/10/2031`);
  await expect(effet).toContainText(`${visite.ref} Visite : Commencer exactement le 20/10/2031`);
  await shot(page, 'd1242-deplacement-dates-limites');
  await app.close();
});
