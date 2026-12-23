/**
 * UC-08 — mise en page du formulaire d'un type : sections déclarées dans la méthode, section repliée qui s'ouvre
 * d'elle-même quand l'un de ses champs est en erreur, champs non cités conservés dans « Autres informations ».
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { launch, sandbox, shot } from './app';
import { ongletProjet } from './helpers/onglets-projet';
import { pickPerson } from './helpers/personne';
import { nouveauProjet } from './helpers/espaces';

async function publishFormMethod(page: Page): Promise<void> {
  await page.evaluate(async () => {
    const b = (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs;
    const call = async <T,>(method: string, params: unknown): Promise<T> => {
      const r = await b.invoke(method as never, params as never);
      if (!r.ok) throw new Error(r.error.message);
      return r.data as T;
    };
    const draft = await call<{ key: string; version: string; definition: MethodDefinition }>('methods.createDraft', {
      from: { key: 'builtin.simple', version: '1.3.0' },
      key: 'test.formulaires',
      name: 'Méthode de test formulaires',
    });
    const action = draft.definition.objectTypes.find((t) => t.key === 'action')!;
    action.fields.find((f) => f.key === 'description')!.required = true;
    action.form = {
      sections: [
        { key: 'pilotage', label: 'Pilotage', fields: ['responsable', 'priorite', 'echeance'] },
        { key: 'details', label: 'Détails', description: 'Contexte et précisions.', fields: ['description'], collapsed: true },
      ],
    };
    await call('methods.updateDraft', { key: draft.key, version: draft.version, definition: draft.definition });
    await call('methods.publish', { key: draft.key, version: draft.version });
  });
}

test('formulaire en sections : ordre, section repliée ouverte sur erreur, autres champs conservés', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’Espace de travail').fill('Formulaires');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Formulaires'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
  await publishFormMethod(page);
  await nouveauProjet(page);
  await page.getByRole('radio', { name: /Méthode de test formulaires/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill('Projet formulaires');
  await page.getByRole('button', { name: 'Créer le projet' }).click();

  await page.getByRole('button', { name: '+ Action' }).click();
  const dialog = page.getByRole('dialog');
  // NOV-10 point 3 (audit du 21/12) : responsable et échéance (rôles de la méthode) sous le titre, hors de leur section « Pilotage ».
  const lead = dialog.getByTestId('item-lead-fields');
  await expect(lead.getByLabel('Responsable', { exact: true })).toBeVisible();
  await expect(lead.getByLabel('Échéance')).toBeVisible();
  const details = dialog.locator('details[data-section="details"]');
  await expect(details).not.toHaveAttribute('open', '');
  // Depuis l'éditeur riche (EDITEUR, D-258), la description se saisit dans l'éditeur, pas dans une zone de texte (EDITEUR-D2).
  await expect(dialog.getByTestId('rich-editor-input')).toBeHidden();
  const others = dialog.getByRole('group', { name: 'Autres informations' });
  await expect(others.getByLabel('Début')).toBeVisible();

  // Champ obligatoire d'une section repliée : l'erreur ouvre la section.
  await dialog.getByLabel('Titre').fill('Préparer le comité');
  await pickPerson(lead.getByLabel('Responsable', { exact: true }), 'Alex');
  await dialog.getByRole('button', { name: 'Créer' }).click();
  await expect(details).toHaveAttribute('open', '');
  await expect(dialog.getByTestId('rich-editor-input')).toBeVisible();
  await shot(page, '16-formulaire-sections');
  await dialog.getByTestId('rich-editor-input').fill('Ordre du jour et participants.');
  await dialog.getByRole('button', { name: 'Créer' }).click();
  await expect(dialog).toBeHidden();
  await ongletProjet(page, 'Actions');
  await expect(page.locator('tr[data-item-ref="A-1"]')).toContainText('Préparer le comité');
  await app.close();
});
