/**
 * Saisies à la suite et retours à leur place (UC-15, UC-16) : trois cases, trois tâches du plan tapées sans attendre ; une tâche personnelle
 * supprimée puis rendue à sa place ; une carte de tableau libre qui se répète, cochée depuis le plan ; une case de liste changée ailleurs ;
 * supprimer une action qui se répète.
 */
import { expect, test } from '@playwright/test';
import { isoToday, sandbox, shot } from './app';
import { partie } from './helpers/espaces';
import { fermerFiche } from './helpers/fiche';
import { ongletProjet } from './helpers/onglets-projet';
import { api, setupFree } from './helpers/t6-colonnes';
import { addDays, formatDateFr } from '../../src/core/domain/dates';

type ItemLite = { id: string; ref: string; rev: number; fields: Record<string, unknown>; deletedAt?: string | null };
type Day = { tasks: { title: string }[]; entries: { id: string }[] };

test('fiche et liste : cases à la suite, valeur changée ailleurs, supprimer une action qui se répète', async () => {
  test.setTimeout(240_000);
  const { app, page, projectId } = await setupFree(sandbox(), 'Déménagement', 0, false, /Méthode simple/, 'action');
  const today = isoToday();
  const a = await api<ItemLite>(page, 'items.create', { projectId, typeKey: 'action', title: 'Vérifier les extincteurs', fields: { echeance: addDays(today, 3) } });
  await api(page, 'automation.setDueRepeat', { projectId, itemId: a.id, rule: { unit: 'week', every: 1, anchorDay: 1 } });
  await ongletProjet(page, 'Actions', { exact: true });
  const line = page.locator(`.view-list tr[data-item-ref="${a.ref}"]`);

  // La même échéance change ailleurs pendant la saisie : la nouvelle valeur est dite, un second Entrée la remplace.
  await line.locator('[data-cell$=" echeance"]').click();
  const cell = line.locator('input[type="date"]');
  await cell.fill(addDays(today, 20));
  const now = await api<ItemLite>(page, 'items.get', { id: a.id });
  await api(page, 'items.update', { id: a.id, rev: now.rev, fields: { echeance: addDays(today, 5) } });
  await expect(cell).toHaveValue(addDays(today, 20));
  await cell.press('Enter');
  await expect(line.getByTestId('cell-changed')).toContainText(`Vaut maintenant « ${formatDateFr(addDays(today, 5))} ». Entrée la remplace, Échap la garde.`);
  await shot(page, 'taches-case-changee');
  await cell.press('Enter');
  await expect(cell).toHaveCount(0);
  await expect.poll(async () => (await api<ItemLite>(page, 'items.get', { id: a.id })).fields.echeance).toBe(addDays(today, 20));

  // Trois cases tapées sans attendre, dont la toute première, qui crée la liste.
  await line.getByRole('button', { name: 'Vérifier les extincteurs' }).click();
  const fiche = page.getByRole('dialog');
  const entries = async () => (await api<{ lists: { entries: { text: string }[] }[] }>(page, 'checklist.list', { itemId: a.id })).lists.flatMap((l) => l.entries.map((e) => e.text));
  const first = fiche.getByRole('textbox', { name: /^Nouvelle case/ });
  await first.fill('Golf');
  await first.press('Enter');
  await expect(fiche.locator('[data-checklist-entry]')).toHaveCount(1);
  await fiche.getByRole('textbox', { name: /^Nouvelle case/ }).click();
  for (const text of ['Hotel', 'India', 'Juliette']) {
    await page.keyboard.type(text);
    await page.keyboard.press('Enter');
  }
  await expect.poll(entries).toEqual(['Golf', 'Hotel', 'India', 'Juliette']);

  // La question de suppression dit que la répétition s'arrête.
  await fiche.getByRole('button', { name: 'Supprimer', exact: true }).click();
  await expect(page.getByTestId('repeat-notice')).toHaveText('Un élément se répète (chaque semaine) : une fois supprimé, aucun suivant ne sera créé.');
  await page.getByRole('button', { name: 'Garder l’élément' }).click();
  await fermerFiche(fiche);
  await app.close();
});

test('plan du jour : ajouts à la suite, tâche rendue à sa place, carte qui se répète', async () => {
  test.setTimeout(240_000);
  const { app, page, projectId } = await setupFree(sandbox(), 'Idées en vrac', 0, false, /Tableau libre/, 'carte');
  const today = isoToday();
  await api(page, 'people.add', { name: 'Paul Durand' });
  // La carte s'écrit après la personne : l'écran relit alors aussi la liste des personnes.
  const card = await api<ItemLite>(page, 'items.create', { projectId, typeKey: 'carte', title: 'Arroser', fields: { echeance: today } });
  await partie(page, 'Ma journée');
  const plan = page.getByTestId('day-plan');
  const field = plan.getByRole('textbox', { name: 'Ajouter une tâche' });
  await field.click();
  for (const text of ['Kilo', 'Lima', 'Mike']) {
    await page.keyboard.type(text);
    await page.keyboard.press('Enter');
  }
  const titles = async () => (await plan.locator('.day-line-name').allInnerTexts()).map((t) => t.trim());
  await expect.poll(titles).toEqual(['Kilo', 'Lima', 'Mike']);

  // Un responsable sans projet : dit pendant la frappe, et la phrase reste.
  await field.fill('Appeler @Paul');
  await expect(plan.getByText('Une tâche personnelle n’a pas de responsable')).toBeVisible();
  await field.press('Enter');
  await expect(field).toHaveValue('Appeler @Paul');
  await field.fill('');

  // Supprimée puis « Annuler » : elle reprend la première place.
  await plan.getByRole('button', { name: 'Actions pour « Kilo »' }).click();
  await page.getByRole('menuitem', { name: 'Supprimer' }).click();
  await expect.poll(titles).toEqual(['Lima', 'Mike']);
  await page.getByRole('button', { name: 'Annuler', exact: true }).click();
  await expect.poll(titles).toEqual(['Kilo', 'Lima', 'Mike']);

  // Une carte sans statuts qui se répète : cochée depuis le plan, son échéance avance ; « Annuler » défait la case et l'avance.
  await api(page, 'automation.setDueRepeat', { projectId, itemId: card.id, rule: { unit: 'month', every: 1, anchorDay: 1 } });
  await api(page, 'myday.plan', { day: today, targets: [{ kind: 'item', id: card.id }] });
  // Cartes encore sur le tableau : l'avance range la carte cochée et en laisse une propre ; « Annuler » fait l'inverse.
  const onBoard = async () => {
    const archived = new Set((await api<{ cards: { itemId: string }[] }>(page, 'board.getArchive', { projectId })).cards.map((c) => c.itemId));
    return (await api<ItemLite[]>(page, 'items.list', { projectId })).filter((i) => !i.deletedAt && !archived.has(i.id));
  };
  const box = plan.getByRole('checkbox', { name: new RegExp(`^Terminer .*${card.ref}$`) });
  for (let turn = 0; turn < 2; turn += 1) {
    await box.click();
    await expect.poll(async () => (await onBoard()).map((i) => [i.id === card.id, i.fields.echeance === today])).toEqual([[false, false]]);
    await page.getByRole('button', { name: 'Annuler', exact: true }).last().click();
    await expect.poll(async () => (await onBoard()).map((i) => i.id)).toEqual([card.id]);
    await expect(box).not.toBeChecked();
  }
  await shot(page, 'taches-plan-repetition');
  expect((await api<Day>(page, 'myday.get', undefined)).tasks).toHaveLength(3);
  await app.close();
});
