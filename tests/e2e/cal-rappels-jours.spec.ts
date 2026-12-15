/**
 * CAL-e sur l'application assemblée (D-132 (1), D-136 Q1/Q4 (a), D-162) — les rappels du projet, les cartes du tableau et le centre comptent en jours de travail,
 * selon le calendrier de la personne nommée responsable, sinon celui de l'équipe. L'essai part du **jour réel** et pose lui-même son calendrier autour de ce jour :
 * sept jours sur sept, aucun férié retenu, l'équipe fermée à J−2 et à J+1, J+2 ; Paul absent à J+3 et J+4. Ni le jour de la semaine ni un férié n'y changent rien, et
 * l'attendu est écrit d'après ce calendrier (jamais recalculé par la fonction essayée). Écran de 1280×813, clavier seul pour le centre et « Me prévenir ».
 * Compté en jours du calendrier, J+3 serait « dans 3 jours », J+4 « dans 4 jours » (hors du délai) et le retard de J−3 « de 3 jours ».
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { addDays } from '../../src/core/domain/dates';
import { frenchHolidays } from '../../src/core/domain/public-holidays';
import { isoToday, launch, sandbox } from './app';
import { tabUntilFocused } from './helpers/keyboard';

const METROPOLE_KEYS = frenchHolidays(2000).map((h) => h.key);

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

test('rappels et cartes du tableau en jours de travail : fermeture de l’équipe et absence de la personne responsable comptées, au clavier seul', async () => {
  test.setTimeout(300_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.setViewportSize({ width: 1280, height: 813 });
  await page.getByLabel('Nom de l’espace').fill('Rappels jours');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'RappelsJours'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
  const today = isoToday();
  const year = Number(today.slice(0, 4));
  const [m2, p1, p2, p3, p4, m3] = [-2, 1, 2, 3, 4, -3].map((n) => addDays(today, n));
  // Le calendrier posé par l'essai.
  await api(page, 'workcal.setTeam', {
    rhythm: { weeks: [[1, 2, 3, 4, 5, 6, 7].map((day) => ({ day, part: 'day' }))], anchor: null },
    closed: [{ from: m2!, to: m2!, part: 'day' }, { from: p1!, to: p2!, part: 'day' }],
    worked: [],
    alsaceMoselle: false,
    holidaysOff: [year - 1, year, year + 1].flatMap((y) => METROPOLE_KEYS.map((key) => ({ year: y, key }))),
  });
  await api(page, 'workcal.setPerson', { account: null, name: 'Paul', rhythms: [], off: [{ from: p3!, to: p4!, part: 'day' }], worked: [] });

  // Projet à étapes : une action en retard de J−3 (J−2 fermé), puis des échéances à J+3 (équipe), J+4 (équipe) et J+4 (Paul).
  const simple = await api<{ id: string }>(page, 'projects.create', { name: 'Projet jours', methodKey: 'builtin.simple', fields: {} });
  const action = (title: string, echeance: string, responsable?: string) =>
    api(page, 'items.create', { projectId: simple.id, typeKey: 'action', title, fields: { echeance, ...(responsable ? { responsable } : {}) } });
  await action('Retard fermé', m3!);
  await action('Équipe J3', p3!);
  await action('Équipe J4', p4!);
  await action('Paul J4', p4!, 'Paul');
  // Tableau libre : une carte à J+3 (équipe) et une à J+4.
  const board = await api<{ id: string }>(page, 'projects.create', { name: 'Tableau jours', methodKey: 'builtin.board', fields: {} });
  await api(page, 'items.create', { projectId: board.id, typeKey: 'carte', title: 'Carte J3', fields: { echeance: p3! } });
  await api(page, 'items.create', { projectId: board.id, typeKey: 'carte', title: 'Carte J4', fields: { echeance: p4! } });

  const button = page.getByTestId('reminders-button');
  await expect(button).toHaveAccessibleName('Rappels du jour : 4 ; cartes du tableau : 2', { timeout: 30_000 });
  await tabUntilFocused(page, button);
  await page.keyboard.press('Enter');
  const panel = page.getByTestId('reminders-panel');
  // Phrase de transition (D-162, Demande 28 faite à l'intégration, D-163).
  await expect(page.getByTestId('reminders-workdays-note')).toHaveText('Les échéances et les retards sont comptés en jours de travail : ceux de la personne responsable si votre compte les lit, sinon ceux de l’équipe.');
  const line = (group: string, title: string) => panel.locator(`[data-group="${group}"]`).getByRole('button', { name: new RegExp(title) });
  // En retard : état de dates inchangé ; le nombre ne compte pas le jour fermé J−2 (J−1 et aujourd'hui : 2 jours de travail).
  await expect(line('overdue', 'Retard fermé')).toContainText('en retard de 2 jours de travail');
  // J+1 et J+2 fermés : J+3 est le prochain jour de travail ; J+4 est à 3 jours de travail (aujourd'hui, J+3, J+4), proche alors que 4 jours du calendrier ne le seraient pas.
  await expect(line('soon', 'Équipe J3')).toContainText('au prochain jour de travail');
  await expect(line('soon', 'Équipe J4')).toContainText('dans 3 jours de travail');
  // Paul est absent J+3 et J+4 : son échéance J+4 tombe un jour non travaillé pour lui ; la date n'est jamais déplacée.
  await expect(line('soon', 'Paul J4')).toContainText('tombe un jour non travaillé');
  await expect(line('soon', 'Paul J4')).toContainText(new Date(`${p4}T12:00:00`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }));

  // Cartes du tableau : « Me prévenir » au clavier seul. Délai de 3 jours de travail : les deux cartes. 1 jour avant : seule celle de J+3 (1 jour de travail après aujourd'hui).
  const section = page.getByTestId('board-cards-section');
  await expect(section.getByRole('heading', { name: 'Cartes du tableau (2)' })).toBeVisible();
  const lead = page.getByLabel('Me prévenir');
  await tabUntilFocused(page, lead);
  await page.keyboard.press('ArrowUp'); // 1 jour avant
  await expect(lead).toHaveValue('1');
  await expect(section.getByRole('heading', { name: 'Cartes du tableau (1)' })).toBeVisible();
  await expect(section).toContainText('Carte J3');
  await expect(section).toContainText('au prochain jour de travail');
  await expect(section).not.toContainText('Carte J4');
  await app.close();
});
