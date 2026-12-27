/** D-731 à D-734, dans l'application assemblée : les deux champs posés dans le Studio, remplis dans la fiche ; Kanban rangé par lot ; galerie. */
import { expect, test, type Page } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { deflateSync } from 'node:zlib';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { methodeTotaux } from '../fixtures/totaux';
import { launch, sandbox, shot } from './app';
import { decrire, graves, mesurerAccessibilite } from './helpers/accessibilite';
import { ouvrirProjet, rubrique } from './helpers/espaces';
import { ongletProjet } from './helpers/onglets-projet';
import { appelPont } from './helpers/pont';
import { ouvrirReglagesDetailles } from './helpers/studio-reglages';

/** Image PNG d'essai : deux bandes de couleur. */
function png(sky: readonly number[], ground: readonly number[], w = 320, h = 200): Buffer {
  const table = Array.from({ length: 256 }, (_, n) => [...Array(8)].reduce<number>((c) => (c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1), n));
  const crc = (b: Buffer) => (b.reduce((c, x) => table[(c ^ x) & 255]! ^ (c >>> 8), 0xffffffff) ^ 0xffffffff) >>> 0;
  const chunk = (type: string, data: Buffer) => {
    const body = Buffer.concat([Buffer.from(type), data]);
    const out = Buffer.alloc(body.length + 8);
    out.writeUInt32BE(data.length, 0);
    body.copy(out, 4);
    out.writeUInt32BE(crc(body), body.length + 4);
    return out;
  };
  const head = Buffer.alloc(13);
  head.writeUInt32BE(w, 0);
  head.writeUInt32BE(h, 4);
  head.set([8, 2, 0, 0, 0], 8);
  const rows = Buffer.concat(Array.from({ length: h }, (_, y) => Buffer.from([0, ...Array.from({ length: w }, (_x, x) => (y > h * 0.6 - 30 * Math.sin((x / w) * 6) ? ground : sky)).flat()])));
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', deflateSync(rows)), chunk('IEND', Buffer.alloc(0))]);
}

async function sansFauteGrave(page: Page) {
  const { violations } = await mesurerAccessibilite(page);
  expect(graves(violations), decrire(graves(violations))).toEqual([]);
}
const chargees = (page: Page) => page.locator('.gallery-card img').evaluateAll((all) => all.filter((i) => (i as unknown as { naturalWidth: number }).naturalWidth > 1).length);

test('D-731 à D-734 : fichier, plusieurs éléments, Kanban par lot et galerie', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.setContentSize(1440, 900));
  await page.getByLabel('Nom de l’Espace de travail').fill('Galerie');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Galerie'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Galerie');

  const draft = await appelPont<{ key: string; version: string; definition: MethodDefinition }>(page, 'methods.createDraft', { name: 'Suivi des travaux', key: 'local.travaux', version: '1.0.0' });
  const { workflows, objectTypes } = methodeTotaux();
  const definition: MethodDefinition = {
    ...draft.definition,
    workflows,
    objectTypes: objectTypes.map(({ rollups: _r, ...t }) => (t.key === 'action' ? { ...t, fields: [{ key: 'lots', label: 'Lots', type: 'text' }, { key: 'photo', label: 'Photo', type: 'text' }] } : t)),
    views: [{ key: 'toutes', label: 'Toutes', kind: 'list', typeKeys: ['action'], columns: ['ref', 'title', 'state', 'lots', 'photo'] }, { key: 'tableau', label: 'Tableau', kind: 'kanban', typeKeys: ['action'] }],
  };
  await appelPont(page, 'methods.updateDraft', { key: draft.key, version: draft.version, definition });

  // Studio : le genre des deux champs, puis une vue Galerie.
  await rubrique(page, 'Projets');
  await rubrique(page, 'Méthodes');
  await page.getByRole('button', { name: /Suivi des travaux/ }).first().click();
  await ouvrirReglagesDetailles(page);
  await page.getByRole('tab', { name: /^Types/ }).click();
  await page.getByRole('button', { name: /^Action/ }).first().click();
  const champ = (label: string) => page.locator('.studio-fields fieldset.studio-field').filter({ hasText: label });
  await champ('Photo').getByRole('button', { name: /Photo/ }).first().click();
  await champ('Photo').getByLabel('Type de champ').selectOption({ label: 'Fichier ou image' });
  await champ('Lots').getByRole('button', { name: /Lots/ }).first().click();
  await champ('Lots').getByLabel('Type de champ').selectOption({ label: 'Plusieurs éléments' });
  await champ('Lots').getByLabel('Type d’élément référencé').selectOption({ label: 'Lot' });
  await shot(page, 'd731-01-studio-champs');
  await page.getByRole('tab', { name: /^Vues/ }).click();
  await page.getByLabel('Libellé de la nouvelle vue').fill('Album');
  await page.getByLabel('Genre de la nouvelle vue').selectOption({ label: 'Galerie' });
  await page.getByRole('button', { name: 'Ajouter la vue' }).click();
  await shot(page, 'd734-01-studio-vue');
  await page.getByRole('button', { name: 'Enregistrer le brouillon' }).click();
  await expect(page.getByRole('button', { name: 'Publier…' })).toBeVisible();
  const saved = await appelPont<{ definition: MethodDefinition }>(page, 'methods.get', { key: draft.key, version: draft.version });
  expect(saved.definition.views.map((v) => v.kind)).toEqual(['list', 'kanban', 'gallery']);
  // La vue « Album » montre les actions ; sa portée se règle ici par l'API, l'écran des types affichés a ses propres parcours.
  await appelPont(page, 'methods.updateDraft', { key: draft.key, version: draft.version, definition: { ...saved.definition, views: saved.definition.views.map((v) => (v.kind === 'gallery' ? { ...v, typeKeys: ['action'], imageField: 'photo', columns: ['ref', 'title', 'state', 'lots'] } : v)) } });
  await appelPont(page, 'methods.publish', { key: draft.key, version: draft.version });

  const { id: projectId } = await appelPont<{ id: string }>(page, 'projects.create', { name: 'Chantier', methodKey: draft.key });
  const create = (typeKey: string, title: string, fields = {}) => appelPont<{ id: string }>(page, 'items.create', { projectId, typeKey, title, fields });
  const [gros, elec] = [await create('lot', 'Gros œuvre'), await create('lot', 'Électricité')];
  const mur = await create('action', 'Monter le mur');
  const prise = await create('action', 'Poser les prises', { lots: [elec.id] });
  await create('action', 'Nettoyer le chantier');
  const fields = async (i: { id: string }) => (await appelPont<{ fields: Record<string, unknown> }>(page, 'items.get', { id: i.id })).fields;
  const dir = join(s.root, 'images');
  mkdirSync(dir);
  const fichier = (name: string, bytes: Buffer) => {
    writeFileSync(join(dir, name), bytes);
    return join(dir, name);
  };
  await appelPont(page, 'cardfile.add', { itemId: prise.id, sourcePath: fichier('prises.png', png([200, 220, 245], [90, 120, 160])) });

  // Fiche : deux lots, une photo jointe depuis le champ, puis une pièce déjà jointe.
  await ouvrirProjet(page, 'Chantier');
  await ongletProjet(page, 'Toutes');
  await page.locator('.view-list').getByRole('button', { name: 'Monter le mur' }).click();
  const lots = page.locator('[data-references-input]');
  const choix = lots.getByLabel('Ajouter un élément à « Lots »');
  await choix.selectOption(gros.id);
  await expect.poll(async () => (await fields(mur)).lots).toEqual([gros.id]);
  await choix.selectOption(elec.id);
  await expect.poll(async () => (await fields(mur)).lots).toEqual([gros.id, elec.id]);
  await expect(choix.locator('option')).toHaveCount(1);
  const photo = page.locator('[data-files-input]');
  const facade = fichier('façade.png', png([235, 225, 205], [150, 110, 80]));
  await app.evaluate(({ dialog }, p) => {
    (dialog as unknown as Record<string, unknown>).showOpenDialog = async () => ({ canceled: false, filePaths: [p] });
  }, facade);
  await photo.getByRole('button', { name: 'Ajouter un fichier à « Photo »' }).click();
  await expect(photo.locator('[data-file-name="façade.png"]')).toBeVisible();
  await expect.poll(async () => (await fields(mur)).photo).toEqual([expect.stringMatching(/\/façade\.png$/)]);
  await expect.poll(() => photo.locator('img').evaluateAll((all) => all.filter((i) => (i as unknown as { naturalWidth: number }).naturalWidth > 1).length)).toBe(1);
  await photo.scrollIntoViewIfNeeded();
  await shot(page, 'd731-02-fiche');
  await sansFauteGrave(page);
  // Retirée du champ, la pièce reste jointe et se reprend.
  await photo.getByRole('button', { name: 'Retirer du champ : façade.png' }).click();
  await expect.poll(async () => (await fields(mur)).photo ?? null).toBeNull();
  await photo.getByLabel('Prendre une pièce déjà jointe pour « Photo »').selectOption({ label: 'façade.png' });
  await expect.poll(async () => (await fields(mur)).photo).toEqual([expect.stringMatching(/\/façade\.png$/)]);
  await page.getByRole('dialog').getByRole('button', { name: 'Fermer', exact: true }).last().click();

  // Liste : les noms, jamais des identifiants.
  await expect(page.locator('.view-list')).toContainText('façade.png');
  await expect(page.locator('.view-list')).toContainText(/Gros œuvre.*Électricité/);
  await shot(page, 'd732-01-liste');

  // Galerie depuis la liste : la photo du champ, puis la première image jointe, puis rien.
  await page.locator('.wbs-switch-option', { hasText: 'Galerie' }).click();
  await expect(page.locator('.gallery-card')).toHaveCount(3);
  await expect(page.locator('.gallery-card[data-has-image="true"]')).toHaveCount(2);
  await expect.poll(() => chargees(page)).toBe(2);
  await shot(page, 'd734-02-galerie');
  await sansFauteGrave(page);
  await page.evaluate(`document.documentElement.setAttribute('data-theme', 'dark')`);
  await sansFauteGrave(page);
  await shot(page, 'd734-03-galerie-sombre');
  await page.evaluate(`document.documentElement.setAttribute('data-theme', 'light')`);
  await page.getByRole('searchbox', { name: 'Rechercher', exact: true }).fill('prises');
  await expect(page.locator('.gallery-card')).toHaveCount(1);
  await page.locator('.gallery-card').click({ position: { x: 20, y: 20 } });
  await expect(page.getByRole('dialog')).toContainText('Poser les prises');
  await page.getByRole('dialog').getByRole('button', { name: 'Fermer', exact: true }).last().click();

  // La vue de la méthode ne montre que l'image de son champ.
  await ongletProjet(page, 'Album');
  await expect(page.locator('.gallery-card')).toHaveCount(3);
  await expect(page.locator('.gallery-card[data-has-image="true"]')).toHaveCount(1);

  // Kanban rangé par lot : l'action aux deux lots paraît deux fois ; glissée au clavier, elle échange un lot.
  await ongletProjet(page, 'Tableau');
  await page.getByRole('button', { name: /^Affichage/ }).first().click();
  await page.getByLabel('Lignes', { exact: true }).selectOption({ label: 'Lots' });
  await page.getByRole('dialog').getByRole('button', { name: 'Fermer', exact: true }).last().click();
  await expect(page.locator('.kanban-card', { hasText: 'Monter le mur' })).toHaveCount(2);
  await expect(page.locator('.kanban-card', { hasText: 'Nettoyer le chantier' })).toHaveCount(1);
  await shot(page, 'd733-01-kanban-par-lot');
  const carte = page.locator('.kanban-card', { hasText: 'Poser les prises' });
  await carte.locator('.kanban-card-open').focus();
  await page.keyboard.press('Alt+Shift+ArrowUp');
  await expect.poll(async () => (await fields(prise)).lots).toEqual([gros.id]);
  await app.close();
});
