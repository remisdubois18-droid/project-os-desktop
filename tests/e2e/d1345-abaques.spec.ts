/** D-1345 à D-1347, dans l'application assemblée : composer un abaque, estimer une tâche existante puis une tâche neuve, retrouver le détail. */
import { expect, test } from '@playwright/test';
import { join } from 'node:path';
import { launch, sandbox, shot } from './app';
import { decrire, graves, mesurerAccessibilite } from './helpers/accessibilite';
import { ouvrirProjet, rubrique } from './helpers/espaces';
import { ongletProjet } from './helpers/onglets-projet';
import { appelPont } from './helpers/pont';

interface Item {
  id: string;
  title: string;
  fields: Record<string, unknown>;
}

test('D-1345 à D-1347 : estimer une charge avec un abaque', async () => {
  test.setTimeout(180_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.getByLabel('Nom de l’Espace de travail').fill('Estimer');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Estimer'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Estimer');
  const dialog = page.getByRole('dialog');
  const sain = async (ecran: string) => {
    const v = graves((await mesurerAccessibilite(page)).violations);
    expect(v, `${ecran}\n${decrire(v)}`).toEqual([]);
  };
  const api = <T,>(method: string, params: unknown) => appelPont<T>(page, method, params);

  const { id: projectId } = await api<{ id: string }>('projects.create', { name: 'Portail', methodKey: 'builtin.simple' });
  const { id: itemId } = await api<Item>('items.create', { projectId, typeKey: 'action', title: 'Préparer les écrans', fields: { charge: 2 } });
  const charge = async (id: string) => (await api<Item>('items.get', { id })).fields.charge;
  const commentaires = async (id: string) => (await api<{ comments: { text: string }[] }>('comment.list', { itemId: id })).comments.map((c) => c.text);

  // Sans abaque, la fiche ne change pas.
  await ouvrirProjet(page, 'Portail');
  await ongletProjet(page, 'Actions');
  await page.getByText('Préparer les écrans').first().click();
  await expect(dialog.locator('#item-f-charge')).toHaveValue('2');
  await expect(dialog.getByRole('button', { name: 'Estimer avec un abaque…' })).toHaveCount(0);
  await dialog.getByRole('button', { name: 'Fermer', exact: true }).last().click();

  // Composer.
  await rubrique(page, 'Modèles');
  await page.getByTestId('templates-hub').locator('[data-create="abacus"]').click();
  await dialog.getByLabel('Nom du modèle').fill('Écrans et rapports');
  await expect(dialog.getByRole('heading', { name: 'Nouvel abaque' })).toBeVisible();
  await dialog.getByRole('button', { name: /^Créer et / }).click();
  const editeur = page.getByTestId('abacus-editor');
  const valeurs = [['0,5', '1', '2'], ['2', '3', '5'], ['5', '8', '']];
  for (const [i, taille] of ['Petite', 'Moyenne', 'Grande'].entries()) {
    for (const [j, niveau] of ['Simple', 'Normale', 'Complexe'].entries()) await editeur.getByLabel(`Charge, ${taille}, ${niveau}`, { exact: true }).fill(valeurs[i]![j]!);
  }
  await editeur.getByRole('button', { name: 'Ajouter une taille' }).click();
  await expect(editeur.getByLabel('Taille 4', { exact: true })).toBeFocused();
  await page.keyboard.type('Très grande');
  // Une case illisible se dit, et rien n'est enregistré.
  await editeur.getByLabel('Charge, Très grande, Simple', { exact: true }).fill('dix');
  await page.keyboard.press('Control+s');
  await expect(editeur).toContainText('« dix » (Très grande, Simple) ne se lit pas');
  await editeur.getByRole('button', { name: 'Actions pour taille « Très grande »' }).click();
  await page.getByRole('menuitem', { name: 'Retirer cette taille' }).click();
  await expect(editeur.getByLabel('Taille 3', { exact: true })).toBeFocused();
  await editeur.getByLabel('Ce que ces charges comprennent').fill('Contrôle compris, déplacements à part.');
  await sain('éditeur');
  await page.keyboard.press('Control+s');
  await expect(page.locator('.template-frame-head')).toContainText('Tout est enregistré');
  await shot(page, 'd1345-01-grille');

  // Estimer une tâche existante.
  await ouvrirProjet(page, 'Portail');
  await ongletProjet(page, 'Actions');
  await page.getByText('Préparer les écrans').first().click();
  await dialog.getByRole('button', { name: 'Estimer avec un abaque…' }).click();
  const estimer = page.getByRole('dialog', { name: 'Estimer la charge' });
  await expect(estimer.getByRole('button', { name: 'Reprendre cette charge' })).toBeDisabled();
  await estimer.getByRole('button', { name: 'Petite, Simple : 0,5 j' }).click();
  await estimer.getByRole('button', { name: 'Moyenne, Normale : 3 j' }).click();
  await estimer.getByLabel('Combien de fois : Petite, Simple').fill('3');
  await expect(estimer.getByTestId('estimate-total')).toHaveText('Charge : 4,5 j à la place de 2 j');
  await sain('estimation');
  await shot(page, 'd1346-01-estimer');
  // Entrée dans la quantité envoie la fenêtre, pas la fiche.
  await estimer.getByLabel('Combien de fois : Petite, Simple').press('Enter');
  await expect(estimer).toBeHidden();
  await expect(dialog.locator('#item-f-charge')).toHaveValue('4.5');
  await expect.poll(() => charge(itemId)).toBe(4.5);
  await expect.poll(() => commentaires(itemId)).toEqual(['Charge estimée à 4,5 j avec l’abaque « Écrans et rapports ».\n- 3 × Petite, Simple : 1,5 j\n- 1 × Moyenne, Normale : 3 j']);
  await expect(dialog).toContainText('3 × Petite, Simple');
  await shot(page, 'd1347-01-detail');
  // Un texte à moitié tapé dans la charge ne bloque pas l'estimation qui le remplace.
  await dialog.locator('#item-f-charge').focus();
  await page.keyboard.press('Control+a');
  await page.keyboard.type('12e');
  await dialog.getByRole('button', { name: 'Estimer avec un abaque…' }).click();
  await estimer.getByRole('button', { name: 'Grande, Normale : 8 j' }).click();
  await estimer.getByLabel('Garder le détail en commentaire').uncheck();
  await estimer.getByRole('button', { name: 'Reprendre cette charge' }).click();
  await expect(dialog.locator('#item-f-charge')).toHaveValue('8');
  await expect.poll(() => charge(itemId)).toBe(8);
  expect(await commentaires(itemId)).toHaveLength(1);
  await dialog.getByRole('button', { name: /Annuler la dernière modification/ }).click();
  await expect.poll(() => charge(itemId)).toBe(4.5);
  // « Annuler la dernière modification » rend la charge d'avant.
  await dialog.getByRole('button', { name: /Annuler la dernière modification/ }).click();
  await expect.poll(() => charge(itemId)).toBe(2);
  await dialog.getByRole('button', { name: 'Fermer', exact: true }).last().click();
  await expect(dialog).toBeHidden();

  // À la création : le détail suit la tâche une fois créée.
  await page.getByRole('button', { name: '+ Action' }).click();
  await dialog.getByLabel('Titre').first().fill('Écrire le rapport');
  await dialog.getByRole('button', { name: 'Estimer avec un abaque…' }).click();
  await estimer.getByRole('button', { name: 'Grande, Simple : 5 j' }).click();
  await estimer.getByRole('button', { name: 'Reprendre cette charge' }).click();
  await expect(dialog.locator('#item-f-charge')).toHaveValue('5');
  await dialog.getByRole('button', { name: 'Créer', exact: true }).click();
  await expect(dialog).toBeHidden();
  const neuve = (await api<Item[]>('items.list', { projectId })).find((i) => i.title === 'Écrire le rapport')!;
  expect(neuve.fields.charge).toBe(5);
  expect(await commentaires(neuve.id)).toEqual(['Charge estimée à 5 j avec l’abaque « Écrans et rapports ».\n- 1 × Grande, Simple : 5 j']);
  await app.close();
});
