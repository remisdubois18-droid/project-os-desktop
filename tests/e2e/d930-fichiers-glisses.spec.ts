/** D-930 à D-932, dans l'application assemblée : courriel et fichiers déposés sur Documents, une fiche et une réunion ; rangés, ou repris en tâche avec date, responsable et pièces. */
import { expect, test, type Locator, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { CardFileList } from '../../src/core/contracts/api/cardfiles';
import type { Item, Link } from '../../src/core/contracts/entities';
import { courrielGlisse, PDF_JOINT } from '../fixtures/courriel-glisse';
import { launch, sandbox, shot } from './app';
import { decrire, graves, mesurerAccessibilite } from './helpers/accessibilite';
import { ouvrirProjet, rubrique } from './helpers/espaces';
import { ongletProjet } from './helpers/onglets-projet';
import { pickPerson } from './helpers/personne';
import { appelPont } from './helpers/pont';

interface Fichier {
  name: string;
  base64: string;
}
const fichier = (name: string, content: Buffer | string): Fichier => ({ name, base64: Buffer.from(content).toString('base64') });

/** Glissement d'un système vers la fenêtre : survol, puis dépôt si `depot`. */
async function glisser(cible: Locator, fichiers: Fichier[], depot = true): Promise<void> {
  await cible.evaluate(
    (el, { fichiers: list, depot: drop }) => {
      const g = globalThis as unknown as { DataTransfer: new () => { items: { add(f: unknown): void } }; DragEvent: new (t: string, i: object) => Event; File: new (b: unknown[], n: string) => unknown; atob(s: string): string };
      const dataTransfer = new g.DataTransfer();
      for (const f of list) dataTransfer.items.add(new g.File([Uint8Array.from(g.atob(f.base64), (c) => c.charCodeAt(0))], f.name));
      const e = el as unknown as { dispatchEvent(e: Event): boolean };
      for (const type of ['dragenter', 'dragover', ...(drop ? ['drop'] : [])]) e.dispatchEvent(new g.DragEvent(type, { bubbles: true, cancelable: true, dataTransfer }));
    },
    { fichiers, depot },
  );
}
async function sansFauteGrave(page: Page) {
  const { violations } = await mesurerAccessibilite(page);
  expect(graves(violations), decrire(graves(violations))).toEqual([]);
}

test('déposer un courriel ou des fichiers sur Documents, une fiche et une réunion', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.setContentSize(1440, 900));
  await page.getByLabel('Nom de l’Espace de travail').fill('Mes projets');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Depots'));
  await page.getByLabel('Votre nom').fill('Nadia Leroy');
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Mes projets');
  const project = await appelPont<{ id: string }>(page, 'projects.create', { name: 'Refonte', methodKey: 'builtin.simple' });
  await appelPont(page, 'meetings.schedule', { projectId: project.id, title: 'Point hebdomadaire', date: '2026-12-02' });
  await rubrique(page, 'Projets');
  await ouvrirProjet(page, 'Refonte');
  const items = () => appelPont<Item[]>(page, 'items.list', { projectId: project.id });
  const pieces = async (itemId: string) => (await appelPont<CardFileList>(page, 'cardfile.list', { itemId })).files.map((f) => f.fileName).sort();
  const dialog = page.getByRole('dialog').last();

  // Documents : un courriel devient une tâche avec date, responsable et pièces.
  await ongletProjet(page, 'Documents', { exact: true });
  const documents = page.locator('.documents[data-drop-zone]');
  const courriel = fichier('Devis.eml', courrielGlisse());
  await glisser(documents, [courriel], false);
  await expect(page.locator('.drop-cue')).toContainText('Déposez ici');
  await shot(page, 'd930-01-survol');
  await glisser(documents, [courriel]);
  await expect(page.locator('.drop-cue')).toHaveCount(0);
  await expect(dialog.getByRole('heading', { name: 'Courriel déposé' })).toBeVisible();
  await expect(dialog.getByRole('radio', { name: 'Créer une tâche' })).toBeChecked();
  await expect(dialog.getByLabel(/^Titre|^Intitulé|^Action/).first()).toHaveValue('Devis à valider');
  await expect(dialog.getByRole('checkbox', { name: /facture\.pdf\.exe/ })).toBeDisabled();
  await expect(dialog.getByRole('checkbox', { name: /logo\.png/ })).not.toBeChecked();
  await dialog.getByRole('checkbox', { name: /message-5\.eml/ }).uncheck();
  await pickPerson(dialog.getByLabel('Responsable'), 'Nadia Leroy');
  await dialog.getByLabel('Échéance').fill('2026-12-15');
  await sansFauteGrave(page);
  await shot(page, 'd930-02-courriel-en-tache');
  await dialog.getByRole('button', { name: 'Créer la tâche' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  const task = (await items()).find((i) => i.title === 'Devis à valider')!;
  expect(Object.values(task.fields)).toEqual(expect.arrayContaining(['Nadia Leroy', '2026-12-15', expect.stringContaining('Voici le devis à valider.')]));
  expect(await pieces(task.id)).toEqual(['Devis.eml', 'devis.pdf', 'lots.csv']);

  // Documents : plusieurs fichiers rangés d'un coup, le programme refusé et nommé.
  await glisser(documents, [fichier('Note.txt', 'Une note'), fichier('Plan.pdf', PDF_JOINT), fichier('outil.exe', 'MZ')]);
  await expect(dialog.getByRole('radio', { name: 'Ranger dans les documents' })).toBeChecked();
  await expect(dialog).toContainText('Ce fichier est un programme');
  await shot(page, 'd930-03-plusieurs-fichiers');
  await dialog.getByRole('button', { name: 'Ranger', exact: true }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.locator('.documents-row')).toHaveCount(2);

  // Fiche : joint à l'élément, et la fenêtre ouverte par-dessus ne laisse pas passer le dépôt à la page.
  await page.locator('.toast', { hasText: `${task.ref} créée` }).getByRole('button', { name: 'Ouvrir' }).click();
  await expect(page.locator('.editor[data-drop-zone]')).toBeVisible();
  await glisser(page.locator('.editor[data-drop-zone]'), [fichier('Annexe.txt', 'Annexe')]);
  await expect(dialog.getByRole('radio', { name: `Joindre à ${task.ref}` })).toBeChecked();
  await glisser(dialog, [fichier('autre.txt', 'x')]);
  await expect(page.getByRole('dialog')).toHaveCount(2);
  await dialog.getByRole('button', { name: 'Joindre', exact: true }).click();
  await expect(page.getByRole('dialog')).toHaveCount(1);
  await expect(page.locator('[data-file-name="Annexe.txt"]')).toBeVisible();
  // La description est un éditeur de texte : le fichier va à la fiche, pas au texte ; et sans glisser, le bouton ouvre la même fenêtre.
  await glisser(page.locator('.editor[data-drop-zone] [contenteditable="true"]').first(), [fichier('Sur le texte.txt', 'x')]);
  await dialog.getByRole('button', { name: 'Joindre', exact: true }).click();
  await expect(page.locator('[data-file-name="Sur le texte.txt"]')).toBeVisible();
  const choix = page.waitForEvent('filechooser');
  await page.locator('.editor[data-drop-zone]').getByRole('button', { name: 'choisissez-le sur l’ordinateur…' }).click();
  await (await choix).setFiles({ name: 'Choisi.txt', mimeType: 'text/plain', buffer: Buffer.from('x') });
  await dialog.getByRole('button', { name: 'Joindre', exact: true }).click();
  await expect(page.locator('[data-file-name="Choisi.txt"]')).toBeVisible();
  await sansFauteGrave(page);
  await shot(page, 'd930-05-fiche');
  await page.getByRole('dialog').getByRole('button', { name: 'Fermer' }).last().click();

  // Réunion : tâche reliée ; au-delà de 20 pièces par élément, le reste est nommé et la tâche n'est pas créée deux fois.
  await ongletProjet(page, 'Réunions');
  await page.getByRole('button', { name: /Point hebdomadaire/ }).first().click();
  const meeting = page.locator('[data-drop-zone]', { has: page.locator('.meetings-meeting') });
  await appelPont(page, 'meetings.addAgendaPoint', { meetingId: (await items()).find((i) => i.title === 'Point hebdomadaire')!.id, title: 'Budget' });
  const point = page.locator('.meetings-agenda li').first();
  await expect(point).toBeVisible();
  await glisser(point, [fichier('Sur un point.txt', 'x')]);
  await expect(dialog.getByRole('radio', { name: 'Joindre à la réunion' })).toBeChecked();
  await dialog.getByRole('button', { name: 'Annuler' }).click();
  await glisser(meeting, [fichier('Relevé.txt', 'Relevé'), fichier('disque.iso', 'x'), ...Array.from({ length: 17 }, (_, n) => fichier(`Note ${n + 1}.txt`, `${n}`)), courriel]);
  await dialog.getByRole('radio', { name: 'Créer une tâche' }).check();
  await expect(dialog.getByRole('checkbox', { name: /disque\.iso/ })).toBeDisabled();
  await dialog.getByLabel('Titre').fill('Classer les relevés');
  await dialog.getByRole('button', { name: 'Créer la tâche' }).click();
  await expect(dialog.getByRole('alert')).toContainText('2 fichiers n’ont pas été ajoutés');
  await expect(dialog.getByRole('alert')).toContainText('Un élément porte au plus 20 pièces jointes.');
  await shot(page, 'd930-04-piece-refusee');
  await dialog.getByRole('checkbox', { name: /lots\.csv/ }).uncheck();
  await dialog.getByRole('checkbox', { name: /message-5\.eml/ }).uncheck();
  await dialog.getByRole('button', { name: 'Réessayer' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  const made = (await items()).filter((i) => i.title === 'Classer les relevés');
  expect(made).toHaveLength(1);
  expect(await pieces(made[0]!.id)).toHaveLength(20);
  const links = await appelPont<Link[]>(page, 'links.list', { projectId: project.id });
  expect(links.filter((l) => l.fromId === made[0]!.id && l.kind === 'produced_by')).toHaveLength(1);

  await app.close();
});
