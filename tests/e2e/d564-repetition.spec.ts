/**
 * D-564 (UC-16) — une action qui se répète avance, s'annule et avance de nouveau, dans la vraie application : liste, Kanban (Ctrl + Z), fiche et
 * « Mon travail ». À chaque pas, une seule action suivante est ouverte. Puis le décalage de plusieurs échéances, avec la vraie raison d'un refus.
 */
import { expect, test, type Locator, type Page } from '@playwright/test';
import { addDays } from '../../src/core/domain/dates';
import { isoToday, sandbox } from './app';
import { deplierPlusOptions } from './helpers/blocs-replies';
import { partie } from './helpers/espaces';
import { ongletProjet } from './helpers/onglets-projet';
import { api, setupFree } from './helpers/t6-colonnes';

type Item = { id: string; ref: string; rev: number; title: string; state: string; deletedAt: string | null };

async function projet() {
  const { app, page, projectId } = await setupFree(sandbox(), 'Relevés', 0, false, /Méthode simple/, 'action');
  const make = (title: string, fields: Record<string, string>) => api<Item>(page, 'items.create', { projectId, typeKey: 'action', title, fields });
  const repeated = async (title: string, fields: Record<string, string>) => {
    const item = await make(title, fields);
    await api(page, 'automation.setDueRepeat', { projectId, itemId: item.id, rule: { unit: 'month', every: 1, anchorDay: 15 } });
    return item;
  };
  /** Les actions de ce nom hors de la corbeille : l'action et sa suite. */
  const open = async (title: string) => (await api<Item[]>(page, 'items.list', { projectId })).filter((i) => i.title === title && !i.deletedAt);
  const state = async (i: Item) => (await api<Item>(page, 'items.get', { id: i.id })).state;
  return { app, page, projectId, make, repeated, open, state };
}
const said = (page: Page, text: string | RegExp): Locator => page.locator('.toast', { hasText: text });
/** « Annuler » de l'annonce du geste fait sur cette action. */
const undo = (page: Page, item: Item) => said(page, `« ${item.title} » (${item.ref}) : Terminée.`).getByRole('button', { name: 'Annuler', exact: true });

test('liste, Kanban, fiche, « Mon travail » : terminer, annuler, terminer de nouveau', async () => {
  test.setTimeout(300_000);
  const { app, page, repeated, open, state } = await projet();

  // Liste : cocher, annuler, recocher. Une action suivante à chaque fois, et une seule.
  const a = await repeated('Relevé des compteurs', { echeance: '2020-01-15' });
  await ongletProjet(page, 'Actions', { exact: true });
  const box = page.locator(`.view-list tr[data-item-ref="${a.ref}"]`).getByRole('checkbox', { name: `Terminer ${a.ref}` });
  for (let turn = 1; turn <= 2; turn += 1) {
    await box.click();
    await expect.poll(async () => (await open(a.title)).length, `tour ${turn}`).toBe(2);
    const next = (await open(a.title)).find((i) => i.id !== a.id)!;
    await expect(said(page, `Action suivante créée : ${next.ref}`)).toBeVisible();
    await undo(page, a).click();
    await expect(page.getByText(`C’est annulé. L’action suivante ${next.ref} est dans la corbeille.`, { exact: true })).toBeVisible();
    expect((await open(a.title)).map((i) => [i.id, i.state])).toEqual([[a.id, 'a_faire']]);
  }
  await box.click();
  await expect.poll(async () => (await open(a.title)).map((i) => i.state).sort()).toEqual(['a_faire', 'terminee']);

  // Kanban : glisser vers « Terminée », Ctrl + Z ne laisse pas l'action suivante ouverte ; terminer de nouveau en crée une.
  const k = await repeated('Point de sécurité', { echeance: '2020-01-15' });
  await ongletProjet(page, 'Kanban', { exact: true });
  const column = (name: string) => page.locator('.kanban-col', { has: page.getByTestId('kanban-col-title').getByText(name, { exact: true }) });
  const card = (where: Locator | Page = page) => where.locator(`.kanban-card[data-item-ref="${k.ref}"]`);
  await card().dragTo(column('Terminée'));
  await expect.poll(async () => (await open(k.title)).length).toBe(2);
  const first = (await open(k.title)).find((i) => i.id !== k.id)!;
  await page.keyboard.press('Control+z');
  await expect(said(page, `L’action suivante ${first.ref} est dans la corbeille.`)).toContainText(`${k.ref} est revenue dans « À faire ».`);
  await expect(card(column('À faire'))).toBeVisible();
  expect((await open(k.title)).map((i) => [i.id, i.state])).toEqual([[k.id, 'a_faire']]);
  await card().dragTo(column('Terminée'));
  await expect.poll(async () => (await open(k.title)).map((i) => i.state).sort()).toEqual(['a_faire', 'terminee']);

  // Fiche : « Annuler » ne retire que l'action suivante ; la fiche propose alors de la recréer.
  const f = await repeated('Bilan mensuel', { echeance: '2020-01-15' });
  await page.locator(`.kanban-card[data-item-ref="${f.ref}"] .kanban-card-open`).click();
  const dialog = page.getByRole('dialog');
  await deplierPlusOptions(dialog);
  const section = dialog.getByTestId('status-repeat');
  await expect(section).toBeVisible();
  await dialog.locator('section[aria-label="Statut"]').getByRole('button', { name: 'Terminée', exact: true }).click();
  await expect(section.getByTestId('automation-message-text')).toContainText('Action suivante créée');
  await expect(section.getByTestId('status-repeat-create')).toHaveCount(0);
  await section.getByTestId('automation-undo').click();
  await expect(section.getByTestId('automation-message-text')).toContainText('C’est annulé : l’action suivante est dans la corbeille');
  expect((await open(f.title)).map((i) => [i.id, i.state])).toEqual([[f.id, 'terminee']]);
  await expect(section.getByTestId('status-repeat-offer')).toContainText('Cette action est terminée, sans action suivante.');
  await section.getByTestId('status-repeat-create').click();
  await expect(section.getByTestId('automation-message-text')).toContainText('Action suivante créée');
  await expect(section.getByTestId('status-repeat-create')).toHaveCount(0);
  expect(await open(f.title)).toHaveLength(2);
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();

  // « Mon travail » : même règle, depuis la case d'une action à rendre aujourd'hui.
  const m = await repeated('Sauvegarde à vérifier', { echeance: isoToday(), responsable: 'Camille' });
  await partie(page, 'Ma journée');
  const line = page.locator('[data-cockpit="my-work-today"] .cockpit-entry', { hasText: m.title });
  for (let turn = 1; turn <= 2; turn += 1) {
    await line.getByRole('checkbox').click();
    await expect.poll(async () => (await open(m.title)).length, `tour ${turn}`).toBe(2);
    await expect.poll(() => state(m)).toBe('terminee');
    if (turn === 2) break;
    await undo(page, m).click();
    await expect(said(page, /C’est annulé\. L’action suivante [\w-]+ est dans la corbeille\./)).toBeVisible();
    expect((await open(m.title)).map((i) => [i.id, i.state])).toEqual([[m.id, 'a_faire']]);
    await expect(line).toBeVisible();
  }
  await expect(page.getByText('déjà avancé')).toHaveCount(0);
  await app.close();
});

test('plusieurs échéances avancées d’un coup : le nombre se lit, et la raison d’un refus est la vraie', async () => {
  test.setTimeout(180_000);
  const { app, page, make } = await projet();
  const today = isoToday();
  const late = await make('Commander le matériel', { debut: addDays(today, 3), echeance: addDays(today, 5) });
  const fine = await make('Prévenir les services', { echeance: addDays(today, 9) });
  await ongletProjet(page, 'Actions', { exact: true });
  await page.getByRole('checkbox', { name: 'Choisir toutes les lignes' }).check({ force: true });
  await page.getByTestId('list-bulk').getByRole('button', { name: 'Changer l’échéance…' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('radio', { name: 'Décaler' }).check();
  await dialog.getByLabel('Nombre de jours').fill('-6');
  await dialog.getByRole('button', { name: 'Appliquer' }).click();
  const toast = said(page, 'échéance avancée de 6 jours.');
  await expect(toast).toContainText(fine.ref);
  await expect(toast).toContainText(new RegExp(`1 élément laissé de côté\\s: ${late.ref} \\(.*début.*\\)`, 'i'));
  await expect(toast).not.toContainText('Certaines valeurs');
  await app.close();
});
