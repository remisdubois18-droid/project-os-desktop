/**
 * CAL-h, F3 de CAL-f sur l'application assemblée (D-136 Q4 (a), D-164, D-175) — l'échéance qui se répète dit « tombe un jour non travaillé » quand la date suivante
 * tombe un jour non travaillé ; la date n'est jamais déplacée. Au **jour réel** de l'application, calendrier posé autour de ce jour : sept jours sur sept, fériés
 * retirés pour y−1, y et y+1, équipe fermée à J+7. Une carte due à J, répétée chaque semaine : la suivante tombe à J+7 (fermé). Une carte due à J+1 : la suivante
 * tombe à J+8 (travaillé), rien de plus.
 */
import { expect, test } from '@playwright/test';
import { addDays } from '../../src/core/domain/dates';
import { frenchHolidays } from '../../src/core/domain/public-holidays';
import { isoToday, sandbox } from './app';
import { api, setupFree } from './helpers/t6-colonnes';

const METROPOLE_KEYS = frenchHolidays(2000).map((h) => h.key);

test('échéance qui se répète : « tombe un jour non travaillé (jours de l’équipe) » seulement quand la date suivante est un jour fermé', async () => {
  test.setTimeout(420_000);
  const s = sandbox();
  const { app, page, projectId } = await setupFree(s, 'Répétition jours', 2);
  const today = isoToday();
  const year = Number(today.slice(0, 4));
  await api(page, 'workcal.setTeam', {
    rhythm: { weeks: [[1, 2, 3, 4, 5, 6, 7].map((day) => ({ day, part: 'day' }))], anchor: null },
    closed: [{ from: addDays(today, 7), to: addDays(today, 7), part: 'day' }],
    worked: [],
    alsaceMoselle: false,
    holidaysOff: [year - 1, year, year + 1].flatMap((y) => METROPOLE_KEYS.map((key) => ({ year: y, key }))),
  });
  const items = await api<{ id: string; title: string; rev: number }[]>(page, 'items.list', { projectId });
  const [one, two] = [items.find((i) => i.title === 'Carte 1')!, items.find((i) => i.title === 'Carte 2')!];
  await api(page, 'items.update', { id: one.id, rev: one.rev, fields: { echeance: today } });
  await api(page, 'items.update', { id: two.id, rev: two.rev, fields: { echeance: addDays(today, 1) } });
  for (const card of [one, two]) await api(page, 'automation.setDueRepeat', { projectId, itemId: card.id, rule: { unit: 'week', every: 1, anchorDay: 1 } });
  await page.reload();
  await page.getByRole('tab', { name: 'Kanban', exact: true }).click();

  const layer = page.getByTestId('due-repeat-layer');
  const message = layer.getByTestId('automation-message-text');
  // Carte due à J : la suivante tombe à J+7, fermé.
  await page.locator('.kanban-card', { hasText: 'Carte 1' }).getByTestId('kanban-done-box').click();
  await expect(message).toContainText('Échéance avancée au');
  await expect(message).toContainText('tombe un jour non travaillé (jours de l’équipe)');
  const next = (await api<{ title: string; fields: Record<string, unknown> }[]>(page, 'items.list', { projectId })).filter((i) => i.title === 'Carte 1' && i.fields.echeance === addDays(today, 7));
  expect(next).toHaveLength(1); // la date n'est jamais déplacée
  await page.getByTestId('automation-close').click().catch(() => undefined);
  // Carte due à J+1 : la suivante tombe à J+8, travaillé : rien de plus.
  await page.locator('.kanban-card', { hasText: 'Carte 2' }).getByTestId('kanban-done-box').click();
  await expect(message).toContainText('Échéance avancée au');
  await expect(message).not.toContainText('non travaillé');
  await app.close();
});
