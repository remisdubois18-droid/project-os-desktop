/**
 * D-560, D-602, D-422 sur l'application construite (UC-15, UC-16) : 60 lignes collées dans « Découpage », annulées, collées deux fois, une
 * limite dépassée ; des cases collées ; une tâche déjà reliée cherchée dans « Dépendances » ; les mots de la fiche ; le rappel d'une tâche
 * annulée ; le nombre du bouton « Rappels » égal à la somme de sa phrase, rappel demandé compris.
 */
import { expect, test } from '@playwright/test';
import { isoToday, sandbox, shot } from './app';
import { partie } from './helpers/espaces';
import { fermerFiche } from './helpers/fiche';
import { ongletProjet } from './helpers/onglets-projet';
import { api, setupFree } from './helpers/t6-colonnes';
import { addDays } from '../../src/core/domain/dates';

type ItemLite = { id: string; ref: string; title: string; rev: number; parentId?: string | null };
const lignes = (n: number) => Array.from({ length: n }, (_, i) => `- Carton ${i + 1}`).join('\n');

test('coller 60 lignes, une tâche déjà reliée, le nombre des rappels', async () => {
  test.setTimeout(300_000);
  const { app, page, projectId } = await setupFree(sandbox(), 'Déménagement', 0, false, /Méthode simple/, 'action');
  const today = isoToday();
  const make = (title: string, fields: Record<string, string> = {}) => api<ItemLite>(page, 'items.create', { projectId, typeKey: 'action', title, fields });
  const a = await make('Préparer la salle', { echeance: addDays(today, 10) });
  const b = await make('Mettre en ligne', { echeance: addDays(today, -3) });
  await api(page, 'links.create', { projectId, fromId: a.id, toId: b.id, kind: 'depends_on' });
  const enfants = async () => (await api<ItemLite[]>(page, 'items.list', { projectId })).filter((i) => i.parentId === a.id).map((i) => i.title);
  const coller = async (text: string) => {
    await app.evaluate(({ clipboard }, t) => clipboard.writeText(t), text);
    await page.keyboard.press('Control+v');
  };
  await ongletProjet(page, 'Actions', { exact: true });
  const ouvrir = (ref: string, title: string) => page.locator(`.view-list tr[data-item-ref="${ref}"]`).getByRole('button', { name: title }).click();
  await ouvrir(a.ref, a.title);
  const fiche = page.getByRole('dialog');

  // 60 lignes : 60 sous-éléments, dans l'ordre ; « Annuler » les retire ; le curseur est revenu dans le champ.
  const champ = fiche.getByTestId('wbs-add-title');
  const dit = fiche.getByTestId('wbs-section-live');
  await champ.click();
  await coller(lignes(60));
  await expect(dit).toContainText(`60 sous-éléments créés sous ${a.ref}.`);
  expect(await enfants()).toEqual(lignes(60).split('\n').map((l) => l.slice(2)));
  await expect(champ).toBeFocused();
  await dit.scrollIntoViewIfNeeded();
  await shot(page, 'd560-collage');
  await dit.getByRole('button', { name: 'Annuler' }).click();
  await expect(dit).toContainText('60 sous-éléments mis à la corbeille.');
  expect(await enfants()).toEqual([]);
  await expect(champ).toBeFocused();
  // Un second collage pendant le premier n'en crée pas 120.
  await coller(lignes(60));
  await page.keyboard.press('Control+v');
  await expect(dit).toContainText(`60 sous-éléments créés sous ${a.ref}.`);
  await expect(champ).toBeEnabled();
  expect(await enfants()).toHaveLength(60);
  // Au-delà de la limite : rien, et la raison.
  await champ.click();
  await coller(lignes(201));
  await expect(dit).toHaveText('Rien n’a été ajouté. Le texte collé compte 201 lignes : 200 au plus à la fois.');
  expect(await enfants()).toHaveLength(60);

  // Une liste à cocher : une case par ligne.
  const cases = fiche.locator('section, div').filter({ has: page.getByRole('heading', { name: 'Liste à cocher' }) }).last();
  await cases.getByRole('textbox', { name: /^Nouvelle case/ }).click();
  await coller('- [ ] Mesurer\n- [ ] Commander\n- [ ] Livrer');
  await expect(fiche.getByRole('button', { name: 'Créer un élément depuis la case « Livrer »' })).toBeVisible();
  await expect(fiche.locator('[data-checklist-entry]')).toHaveCount(3);

  // Déjà reliée : dite, avec la sorte de lien.
  const liens = fiche.getByTestId('item-links');
  await liens.getByRole('combobox', { name: 'Tâche à relier' }).fill('Mettre en ligne');
  await expect(liens.getByRole('status')).toHaveText(`Déjà reliée : ${b.ref} Mettre en ligne (Attend).`);
  await liens.scrollIntoViewIfNeeded();
  await shot(page, 'd560-deja-reliee');
  await liens.getByRole('combobox', { name: 'Tâche à relier' }).fill('Carton 60');
  await expect(liens.getByRole('option', { name: /Carton 60$/ })).toBeVisible();
  await liens.getByRole('combobox', { name: 'Tâche à relier' }).fill('');

  // Les mots : « élément » partout ; seul le modèle de carte, qui sert au Kanban, garde son nom.
  const mots = (await fiche.innerText()).replace(/modèle de carte/gi, '');
  expect(mots.match(/.*\b(?:cartes?|cockpit)\b.*/gi) ?? []).toEqual([]);
  await fermerFiche(fiche);

  // Rappel lié à l'échéance d'une tâche annulée : il attend, et dit pourquoi.
  const c = await make('Louer un monte-charge', { echeance: addDays(today, -1) });
  await api(page, 'reminder.create', { itemId: c.id, when: { kind: 'due', daysBefore: 0, time: '00:00' } });
  await api(page, 'items.transition', { id: c.id, rev: c.rev, to: 'annulee' });
  // Rappel demandé, arrivé à l'heure : dans le nombre du bouton et dans la phrase.
  await api(page, 'reminder.create', { itemId: null, note: 'Rappeler le transporteur', when: { kind: 'at', at: new Date(Date.now() - 1000).toISOString() } });
  await page.reload();
  await partie(page, 'Ma journée');
  await page.getByTestId('reminders-button').click();
  const phrase = page.getByTestId('reminders-breakdown');
  await expect(phrase).toContainText('1 en retard');
  await expect(phrase).toContainText('1 rappel demandé.');
  await expect(phrase).toContainText('Il compte tous vos projets actifs');
  const nombre = Number(await page.getByTestId('reminders-button').locator('.reminders-count').innerText());
  const [ecrit, ...parts] = [...(await phrase.innerText()).matchAll(/\d+/g)].map(Number);
  expect([ecrit, parts.reduce((x, y) => x + y, 0)]).toEqual([nombre, nombre]);
  const vos = page.getByTestId('personal-reminders');
  await expect(vos.locator('[data-reminder-due="true"]')).toHaveCount(1);
  await expect(vos).toContainText('En attente : l’élément est annulé');
  await shot(page, 'd560-rappels');
  await app.close();
});
