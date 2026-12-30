/**
 * D-1000 à D-1002 — la liste comme un tableur, sur le produit construit (UC-16) : choisir un bloc à la souris et au clavier, coller des dates
 * d'un tableur sur des lignes existantes, voir ce qui ne se lit pas avant d'écrire, recopier vers le bas, copier, tout annuler d'un geste.
 */
import { expect, test } from '@playwright/test';
import { isoToday, sandbox, shot } from './app';
import { ongletProjet } from './helpers/onglets-projet';
import { api, setupFree } from './helpers/t6-colonnes';
import { addDays } from '../../src/core/domain/dates';

type ItemLite = { id: string; ref: string; title: string; state: string; fields: Record<string, unknown> };
const french = (iso: string) => iso.split('-').reverse().join('/');

test('liste : bloc de cases, coller depuis un tableur, recopier vers le bas, copier, annuler', async () => {
  test.setTimeout(240_000);
  const { app, page, projectId } = await setupFree(sandbox(), 'Déménagement', 0, false, /Méthode simple/, 'action');
  const today = isoToday();
  const make = (title: string, fields: Record<string, string> = {}) => api<ItemLite>(page, 'items.create', { projectId, typeKey: 'action', title, fields });
  const items = [await make('Réserver le camion', { priorite: 'haute' }), await make('Emballer les archives'), await make('Prévenir les services'), await make('Rendre les clés')];
  const fields = async (key: string) => Promise.all(items.map(async (i) => (await api<ItemLite>(page, 'items.get', { id: i.id })).fields[key] ?? null));
  const states = async () => Promise.all(items.map(async (i) => (await api<ItemLite>(page, 'items.get', { id: i.id })).state));
  const clip = (text: string) => app.evaluate(({ clipboard }, t) => clipboard.writeText(t), text);
  await ongletProjet(page, 'Actions', { exact: true });
  const cell = (n: number, column: string) => page.locator(`.view-list tr[data-item-ref="${items[n]!.ref}"] [data-cell$=" ${column}"]`);
  const inBlock = page.locator('.view-list td.in-block');
  const bar = page.getByTestId('list-block');
  const drag = async (from: [number, string], to: [number, string]) => {
    await cell(...from).hover();
    await page.mouse.down();
    await cell(...to).hover();
    await page.mouse.up();
  };
  await expect(cell(3, 'echeance')).toBeVisible();

  // Trois dates copiées d'un tableur, collées depuis une case ouverte d'un clic.
  const dates = [1, 2, 3].map((n) => addDays(today, n));
  await clip(`${dates.map(french).join('\r\n')}\r\n`);
  await cell(0, 'echeance').click();
  await expect(page.locator('.view-list input[type="date"]')).toBeFocused();
  await page.keyboard.press('ControlOrMeta+v');
  await expect.poll(() => fields('echeance')).toEqual([...dates, null]);
  await expect(page.getByText('3 éléments : 3 cases changées.')).toBeVisible();
  await expect(page.locator('.view-list input[type="date"]')).toHaveCount(0);
  await expect(bar).toContainText('3 cases choisies');
  await page.getByRole('button', { name: 'Annuler', exact: true }).click();
  await expect.poll(() => fields('echeance')).toEqual([null, null, null, null]);

  // À la souris : le bloc se marque, aucune case ne s'ouvre ; la première ligne remplit les autres.
  await drag([0, 'priorite'], [3, 'priorite']);
  await expect(inBlock).toHaveCount(4);
  await expect(page.locator('.view-list .list-cell-editor')).toHaveCount(0);
  await shot(page, 'd1000-bloc-choisi');
  await bar.getByRole('button', { name: 'Recopier vers le bas' }).click();
  await expect.poll(() => fields('priorite')).toEqual(['haute', 'haute', 'haute', 'haute']);

  // Au clavier : Maj + flèches étend, Échap abandonne.
  await cell(1, 'echeance').focus();
  await page.keyboard.press('Shift+ArrowDown');
  await page.keyboard.press('Shift+ArrowDown');
  await expect(inBlock).toHaveCount(3);
  await page.keyboard.press('Escape');
  await expect(inBlock).toHaveCount(0);

  // Une date qui ne se lit pas : la personne le voit avant, et le reste s'écrit si elle le veut.
  await clip(`${french(dates[0]!)}\n31/02/2026`);
  await cell(2, 'echeance').focus();
  await page.keyboard.press('ControlOrMeta+v');
  const dialog = page.getByRole('dialog');
  await expect(dialog).toContainText(`${items[3]!.ref}, Échéance : « 31/02/2026 » : cette date n’existe pas.`);
  await shot(page, 'd1000-avant-de-coller');
  expect(await fields('echeance')).toEqual([null, null, null, null]);
  // Échap ferme la fenêtre du premier coup, sans rien écrire.
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  expect(await fields('echeance')).toEqual([null, null, null, null]);
  await cell(2, 'echeance').focus();
  await page.keyboard.press('ControlOrMeta+v');
  await dialog.getByRole('button', { name: 'Changer 1 case' }).click();
  await expect.poll(() => fields('echeance')).toEqual([null, null, dates[0], null]);

  // Une valeur sur un bloc de deux colonnes : statut et date d'un coup, un seul « Annuler ».
  await cell(0, 'state').focus();
  await cell(1, 'state').click({ modifiers: ['Shift'] });
  await expect(inBlock).toHaveCount(2);
  await clip('En cours');
  await page.keyboard.press('ControlOrMeta+v');
  await expect.poll(states).toEqual(['en_cours', 'en_cours', 'a_faire', 'a_faire']);
  // L'annonce de ce geste, pas celle d'avant.
  await page.locator('.toast', { hasText: '2 éléments : 2 cases changées.' }).getByRole('button', { name: 'Annuler', exact: true }).click();
  await expect.poll(states).toEqual(['a_faire', 'a_faire', 'a_faire', 'a_faire']);

  // Copier rend un tableau qu'un tableur relit.
  await drag([2, 'echeance'], [3, 'echeance']);
  await page.keyboard.press('ControlOrMeta+c');
  await expect.poll(() => app.evaluate(({ clipboard }) => clipboard.readText())).toBe(`${french(dates[0]!)}\r\n\r\n`);

  // Une case vide copiée vide la case où elle va (D-1324), au lieu de lui laisser son ancienne valeur.
  await clip(`${french(dates[1]!)}\r\n${french(dates[2]!)}\r\n`);
  await cell(0, 'echeance').focus();
  await page.keyboard.press('ControlOrMeta+v');
  await expect.poll(() => fields('echeance')).toEqual([dates[1], dates[2], dates[0], null]);
  await drag([2, 'echeance'], [3, 'echeance']);
  await page.keyboard.press('ControlOrMeta+c');
  await expect.poll(() => app.evaluate(({ clipboard }) => clipboard.readText())).toBe(`${french(dates[0]!)}\r\n\r\n`);
  await cell(0, 'echeance').focus();
  await page.keyboard.press('ControlOrMeta+v');
  await expect.poll(() => fields('echeance')).toEqual([dates[0], null, dates[0], null]);
  await app.close();
});
