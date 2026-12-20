/**
 * Audit du 16/12/2026, chantier B6 (FUN-N14, FUN-N15, D-366) — parcours du chef de projet sur l'application construite, Méthode par
 * phases (dernière version fournie) :
 * 1. Deux actions saisies pendant le cadrage ; Documents, « Créer un livrable… », Note de cadrage, « Générer » : le livrable
 *    « Note de cadrage » est créé dans « Livrables » et relié au document ; le document passé à « Terminé » valide le livrable, et le
 *    jalon du cadrage est validé sans autre saisie.
 * 2. En réalisation : l'écran cite les deux actions restées ouvertes dans le cadrage, le prérequis des actions est « Condition non remplie » et
 *    « Validé » n'est pas proposé ; « Reporter les 2 éléments ouverts à l'étape « Clôture »… » les reporte, et le jalon peut être validé.
 * Données fictives ; aucune requête hors du poste.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { launch, sandbox, shot } from './app';
import { ongletProjet } from './helpers/onglets-projet';
import { nouveauProjet } from './helpers/espaces';
import { creerDepuisModele } from './helpers/documents-gestes';

async function api<T>(page: Page, method: string, params?: unknown): Promise<T> {
  return page.evaluate(
    async ([m, p]) => {
      const r = await (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs.invoke(m as never, p as never);
      if (!r.ok) throw new Error(`${m} : ${r.error.message}`);
      return r.data as T;
    },
    [method, params] as const,
  );
}

type Item = { id: string; rev: number; ref: string; title: string; state: string; phase: string | null; typeKey: string };

test('Note de cadrage = livrable validé avec son document ; actions du cadrage restées ouvertes citées et reportées', async () => {
  test.setTimeout(240_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  try {
    await page.getByLabel('Nom de l’espace').fill('Jalons');
    await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Jalons'));
    await page.locator('#ws-password').fill('essai-chiffrement');
    await page.locator('#ws-password2').fill('essai-chiffrement');
    await page.locator('#ws-remember').check();
    await page.getByRole('button', { name: 'Créer l’espace' }).click();
    await expect(page.locator('.sidebar-ws-name')).toHaveText('Jalons');
    await nouveauProjet(page);
    await page.getByRole('radio', { name: /Méthode par phases/ }).check();
    await page.getByRole('button', { name: 'Continuer' }).click();
    await page.getByLabel('Nom du projet').fill('Messagerie');
    await page.getByRole('button', { name: 'Créer le projet' }).click();
    await expect(page.getByRole('heading', { level: 1, name: /Messagerie/ })).toBeVisible();
    const p = (await api<{ id: string; name: string }[]>(page, 'projects.list', {})).find((x) => x.name === 'Messagerie')!;
    const a1 = await api<Item>(page, 'items.create', { projectId: p.id, typeKey: 'action', title: 'Recenser les boîtes' });
    const a2 = await api<Item>(page, 'items.create', { projectId: p.id, typeKey: 'action', title: 'Former les agents' });
    expect([a1.phase, a2.phase]).toEqual(['cadrage', 'cadrage']);
    const dialog = page.getByRole('dialog');
    const stepper = page.getByRole('list', { name: 'Étapes du projet' });

    // 1. « Créer un livrable… » → Note de cadrage : un livrable du même nom porte le document.
    await ongletProjet(page, 'Documents', { exact: true, cle: 'tab:documents' });
    await creerDepuisModele(page, 'Créer un livrable…');
    const choix = page.getByRole('dialog', { name: 'Créer un livrable' });
    await choix.getByRole('button', { name: 'Créer ce livrable : Note de cadrage' }).click();
    await expect(choix).toBeHidden();
    const gen = page.getByRole('dialog', { name: 'Générer un document' });
    await gen.getByRole('button', { name: 'Générer', exact: true }).click();
    await expect(gen).toBeHidden();
    const lien = page.locator('[data-deliverable-item="create"]');
    await expect(lien).toContainText('Le livrable L-1 « Note de cadrage » est créé dans la rubrique « Livrables » et relié à ce document.');
    await expect(lien).toContainText('Passer ce document à « Terminé » valide le livrable pour le jalon');
    await shot(page, 'b6-livrable-relie');
    const livrables = await api<Item[]>(page, 'items.list', { projectId: p.id, typeKeys: ['livrable'] });
    expect(livrables.map((l) => [l.ref, l.title, l.state, l.phase])).toEqual([['L-1', 'Note de cadrage', 'a_produire', 'cadrage']]);
    await ongletProjet(page, 'Livrables');
    await page.locator('tr[data-item-ref="L-1"]').getByRole('button', { name: /Note de cadrage/ }).click();
    await expect(dialog.getByTestId('related-items')).toContainText('Note de cadrage');
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();

    // Document terminé (sa validation) : le livrable est validé, le jalon du cadrage passe sans ressaisie.
    const doc = (await api<Item[]>(page, 'items.list', { projectId: p.id, typeKeys: ['document'] }))[0]!;
    await api(page, 'items.transition', { id: doc.id, rev: doc.rev, to: 'termine' });
    expect((await api<Item>(page, 'items.get', { id: livrables[0]!.id })).state).toBe('valide');
    await ongletProjet(page, 'Étapes et jalons');
    await expect(page.locator('.check-list li', { hasText: 'Au moins un livrable du cadrage est validé.' })).toHaveClass(/check-ok/);
    // Les actions du cadrage ne sont pas regardées par ce jalon (il ne compte que les livrables) : pas de liste « restés ouverts ».
    await expect(page.locator('[data-phases="carried-over"]')).toHaveCount(0);
    await page.getByRole('button', { name: 'Décider le jalon…' }).click();
    await dialog.getByRole('radio', { name: 'Validé', exact: true }).check();
    await dialog.getByRole('button', { name: 'Enregistrer la décision' }).click();
    await expect(stepper.locator('[aria-current="step"]')).toContainText('Réalisation');

    // 2. En réalisation : les actions du cadrage restées ouvertes sont citées et comptées.
    const reste = page.locator('[data-phases="carried-over"]');
    await expect(reste.getByRole('heading', { name: 'Éléments ouverts restés dans une étape passée' })).toBeVisible();
    await expect(reste.locator('[data-carried]')).toHaveCount(2);
    await expect(reste).toContainText(`${a1.ref} Recenser les boîtes`);
    await expect(reste).toContainText('étape « Cadrage »');
    const actions = page.locator('.check-list li', { hasText: 'Toutes les actions de la réalisation sont terminées ou annulées.' });
    await expect(actions).toHaveClass(/check-ko/);
    await expect(actions).toContainText('Condition non remplie — Aucun élément sur 2 ne remplit la condition.');
    await shot(page, 'b6-actions-restees-ouvertes');
    await page.getByRole('button', { name: 'Décider le jalon…' }).click();
    await expect(dialog.getByRole('radio', { name: 'Validé', exact: true })).toHaveCount(0);
    await dialog.getByRole('button', { name: 'Annuler' }).click();
    await expect(dialog).toBeHidden();

    // Report explicite à l'étape suivante, en un geste : le jalon de réalisation peut être validé.
    await page.getByRole('button', { name: 'Reporter les 2 éléments ouverts à l’étape « Clôture »…' }).click();
    await dialog.getByRole('button', { name: 'Reporter à l’étape « Clôture »' }).click();
    await expect(page.getByText('2 éléments reportés à l’étape « Clôture ».')).toBeVisible();
    await expect(reste).toHaveCount(0);
    await expect(actions).toHaveClass(/check-ok/);
    expect((await api<Item[]>(page, 'items.list', { projectId: p.id, typeKeys: ['action'] })).map((i) => [i.phase, i.state])).toEqual([
      ['cloture', 'a_faire'],
      ['cloture', 'a_faire'],
    ]);
    await page.getByRole('button', { name: 'Décider le jalon…' }).click();
    await dialog.getByRole('radio', { name: 'Validé', exact: true }).check();
    await dialog.getByRole('button', { name: 'Enregistrer la décision' }).click();
    await expect(stepper.locator('[aria-current="step"]')).toContainText('Clôture');
  } finally {
    await app.close();
  }
});
