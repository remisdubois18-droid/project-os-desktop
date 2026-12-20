/**
 * Audit EP-10 (D-335), parcours sur le produit construit, méthode simple fournie (1.8.0, gardée en 1.9.0 de D-352 et en 1.10.0 de D-362) :
 *  (a) US-035 : une hypothèse invalidée est transformée en risque relié depuis l'onglet « RAID » ; une dépendance bloquante
 *      apparaît dans la section « Dépendances » du RAID, puis n'est plus bloquante quand l'élément attendu est terminé ;
 *  (b) US-037 : la fiche d'une mise en production (jalon) propose la liste de bascule de la méthode, l'ajoute, et en montre l'état.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import { launch, sandbox, shot } from './app';
import { ouvrirProjet } from './helpers/espaces';
import { ongletProjet } from './helpers/onglets-projet';
import { api } from './helpers/tl2-menus';
import { fermerFiche, plusDOptions } from './helpers/fiche';

type ItemLite = { id: string; ref: string; rev: number; state: string | null; typeKey: string; title: string; fields: Record<string, unknown> };

async function espace(page: Page, s: ReturnType<typeof sandbox>, nom: string): Promise<void> {
  await page.getByLabel('Nom de l’espace').fill(nom);
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, nom));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText(nom);
}

test('(a) RAID : hypothèse invalidée transformée en risque ; dépendance bloquante visible', async () => {
  test.setTimeout(180_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  await espace(page, s, 'RAID complet');
  const project = await api<{ id: string; methodVersion: string }>(page, 'projects.create', { name: 'Bascule messagerie', methodKey: 'builtin.simple' });
  expect(project.methodVersion).toBe('1.13.0');
  const projectId = project.id;
  const hyp = await api<ItemLite>(page, 'items.create', { projectId, typeKey: 'hypothese', title: 'Le débit réseau suffit', fields: { description: 'Mesuré en 2025 sur le site principal.' } });
  const attendue = await api<ItemLite>(page, 'items.create', { projectId, typeKey: 'action', title: 'Livrer les serveurs', fields: {} });
  const attend = await api<ItemLite>(page, 'items.create', { projectId, typeKey: 'action', title: 'Installer la messagerie', fields: {} });
  await api(page, 'links.create', { projectId, fromId: attend.id, toId: attendue.id, kind: 'depends_on' });

  await ouvrirProjet(page, 'Bascule messagerie');
  await ongletProjet(page, 'Risques et points ouverts', { exact: true });
  const assumptions = page.locator('[data-raid-section="assumptions"]');
  const row = assumptions.locator(`tr[data-item-ref="${hyp.ref}"]`);
  await expect(row).toContainText('Le débit réseau suffit');
  // Pas encore invalidée : le geste n'est pas proposé.
  await expect(row.getByRole('button', { name: `Transformer ${hyp.ref} en risque` })).toHaveCount(0);

  // Dépendance bloquante : l'action attendue n'est pas terminée.
  const deps = page.locator('[data-raid-section="dependencies"]');
  const dep = deps.locator(`tr[data-dependency="${attend.ref}>${attendue.ref}"]`);
  await expect(dep).toContainText('Oui');
  await expect(deps).toContainText('1 dépendance bloquante');

  // L'hypothèse est invalidée dans sa fiche (statut « Invalidée »), puis transformée en risque depuis le RAID.
  await row.getByRole('button', { name: new RegExp(hyp.ref) }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Invalider', exact: true }).click();
  await dialog.locator('#transition-comment').fill('Mesure du 12 janvier : débit insuffisant.');
  await dialog.locator('.comment-box').getByRole('button').first().click();
  await expect.poll(async () => (await api<ItemLite>(page, 'items.get', { id: hyp.id })).state).toBe('invalidee');
  await fermerFiche(dialog);
  await expect(dialog).toBeHidden();

  const transform = row.getByRole('button', { name: `Transformer ${hyp.ref} en risque` });
  await expect(transform).toBeVisible();
  await transform.click();
  await expect.poll(async () => (await api<ItemLite[]>(page, 'items.list', { projectId })).filter((i) => i.typeKey === 'risque').length).toBe(1);
  const risk = (await api<ItemLite[]>(page, 'items.list', { projectId })).find((i) => i.typeKey === 'risque')!;
  expect(risk.title).toBe('Le débit réseau suffit');
  expect(String(risk.fields.description)).toContain(`Hypothèse invalidée : ${hyp.ref} « Le débit réseau suffit ».`);
  await expect(row).toContainText(`${risk.ref}`);
  await expect(page.locator(`[data-raid-section="risks"] tr[data-risk-detail="${risk.ref}"]`)).toContainText(`Hypothèse d’origine : ${hyp.ref}`);
  await expect(row.getByRole('button', { name: `Transformer ${hyp.ref} en risque` })).toHaveCount(0);
  await shot(page, 'd335-01-raid');

  // L'élément attendu terminé : la dépendance n'est plus bloquante (sélection « ouverts » : elle disparaît).
  await api(page, 'items.transition', { id: attendue.id, rev: attendue.rev, to: 'terminee' });
  await ongletProjet(page, 'Fiche projet');
  await ongletProjet(page, 'Risques et points ouverts', { exact: true });
  await expect(deps).toContainText('0 dépendance bloquante');
  await expect(deps.locator(`tr[data-dependency="${attend.ref}>${attendue.ref}"]`)).toHaveCount(0);
  await app.close();
});

test('(b) mise en production : la liste de bascule de la méthode est ajoutée et son état montré', async () => {
  test.setTimeout(180_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  await espace(page, s, 'MEP');
  const projectId = (await api<{ id: string }>(page, 'projects.create', { name: 'Bascule messagerie', methodKey: 'builtin.simple' })).id;
  await api<ItemLite>(page, 'items.create', { projectId, typeKey: 'mise_en_production', title: 'Go MEP messagerie', fields: { debut: '2027-03-06' } });

  await ouvrirProjet(page, 'Bascule messagerie');
  await ongletProjet(page, 'Mises en production');
  await page.getByRole('button', { name: 'Go MEP messagerie' }).click();
  const dialog = page.getByRole('dialog');
  await plusDOptions(dialog); // D5 : sections secondaires sous « Plus d’options »
  const template = dialog.getByTestId('checklist-template');
  await expect(template).toContainText('« Avant la bascule », « Bascule », « Après la bascule » (14 cases)');
  await template.getByRole('button', { name: 'Ajouter les listes de la méthode' }).click();
  await expect(dialog.getByTestId('checklist-counter')).toHaveText('0/14');
  await expect(dialog.getByTestId('checklist-template')).toHaveCount(0);
  const block = dialog.getByTestId('checklist-block');
  const first = block.getByRole('checkbox').first();
  await first.click();
  await expect(first).toBeChecked();
  await expect(dialog.getByTestId('checklist-counter')).toHaveText('1/14');
  await shot(page, 'd335-02-mep');
  await app.close();
});
