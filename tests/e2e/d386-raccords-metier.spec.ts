/**
 * D-386 (audit du 17/12/2026, chantier F3) — raccords métier sur l'application assemblée (Electron réel, Linux), données fictives.
 *
 * Méthode simple courante (1.18.0) : une date de fin avant la date de début est signalée dès la saisie dans la fiche et refusée à
 * l'enregistrement (FUN-N27) ; « Clôturer le projet… » rappelle l'action restée ouverte et en retard (FUN-N29) ; le projet clôturé
 * ouvre la fiche d'une action en « Consultation seule », sans « Supprimer » (FUN-N28). L'API ne sert qu'à préparer et à clôturer.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { launch, sandbox } from './app';
import { ongletProjet } from './helpers/onglets-projet';
import { rubrique } from './helpers/espaces';
import { enregistrerFicheProjet } from './helpers/fiche';

async function api<T>(page: Page, method: string, params?: unknown): Promise<T> {
  return page.evaluate(
    async ({ method, params }) => {
      const b = (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs;
      const r = await b.invoke(method as never, params as never);
      if (!r.ok) throw new Error(`${method} : ${r.error.message}`);
      return r.data as never;
    },
    { method, params },
  ) as Promise<T>;
}
const nav = (page: Page) => page.getByRole('navigation', { name: 'Navigation de l’Espace de travail' });

test('D-386 — dates de la fiche contrôlées, rappel de ce qui reste ouvert à la clôture, projet clôturé en consultation seule', async () => {
  test.setTimeout(180_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  try {
    await page.getByLabel('Nom de l’Espace de travail').fill('Raccords');
    await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Raccords'));
    await page.locator('#ws-password').fill('essai-chiffrement');
    await page.locator('#ws-password2').fill('essai-chiffrement');
    await page.locator('#ws-remember').check();
    await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
    await expect(nav(page)).toBeVisible();
    const projet = await api<{ id: string; methodVersion: string }>(page, 'projects.create', { name: 'Portail usagers', methodKey: 'builtin.simple' });
    expect(projet.methodVersion).toBe('1.18.0');
    await api(page, 'items.create', { projectId: projet.id, typeKey: 'action', title: 'Rédiger le cahier des charges', fields: { echeance: '2026-01-05' } });

    await rubrique(page, 'Projets');
    await page.getByText('Portail usagers', { exact: true }).first().click();
    await ongletProjet(page, 'Fiche projet');
    const fiche = page.locator('form.sheet');
    await fiche.evaluate((f) => f.querySelectorAll('details').forEach((d: { setAttribute(n: string, v: string): void }) => d.setAttribute('open', '')));
    await fiche.getByLabel('Date de début', { exact: true }).fill('2027-03-01');
    await fiche.getByLabel('Date de fin prévue', { exact: true }).fill('2027-01-31');
    await expect(fiche.getByTestId('sheet-rules')).toContainText('La date de fin prévue ne peut pas précéder la date de début.');
    // UXE-16 : rien ne part tant que la règle n'est pas respectée, et la fiche le dit.
    await fiche.getByLabel('Date de fin prévue', { exact: true }).blur();
    await expect(fiche.getByTestId('sheet-save-state')).toHaveText('Non enregistré : corrigez d’abord ce qui est signalé en haut de la fiche.');
    expect(((await api<{ project: { fields: Record<string, unknown> } }>(page, 'projects.get', { id: projet.id })).project.fields).date_fin ?? null).toBeNull();
    await fiche.getByLabel('Date de fin prévue', { exact: true }).fill('2027-06-30');
    await expect(fiche.getByTestId('sheet-rules')).toHaveCount(0);
    await enregistrerFicheProjet(page);

    const panneau = page.locator('.closure-panel');
    await panneau.getByRole('button', { name: 'Clôturer le projet…' }).click();
    const fenetre = page.getByRole('dialog');
    const rappel = fenetre.locator('[data-decision="remaining"]');
    await expect(rappel).toContainText('Éléments encore ouverts : Actions (1).');
    await expect(rappel).toContainText('Dont 1 élément en retard : A-1.');
    await fenetre.getByRole('button', { name: 'Annuler' }).click();
    await expect(fenetre).toBeHidden();

    const { project } = await api<{ project: { rev: number } }>(page, 'projects.get', { id: projet.id });
    await api(page, 'projects.close', { id: projet.id, rev: project.rev, kind: 'approved', comment: 'Bilan fait.' });
    await rubrique(page, 'Projets');
    // Un projet clôturé se retrouve par ce choix : « Récents » ne paraît qu'à partir de six projets actifs (D-644).
    await page.getByRole('button', { name: 'Clôturés', exact: true }).click();
    await page.getByText('Portail usagers', { exact: true }).first().click();
    await ongletProjet(page, 'Actions');
    await page.locator('.view-list tbody').getByRole('button', { name: 'Rédiger le cahier des charges' }).click();
    const editeur = page.getByRole('dialog');
    await expect(editeur.getByTestId('item-read-only')).toContainText('Consultation seule.');
    await expect(editeur.getByTestId('item-read-only')).toContainText('Rouvrir le projet');
    await expect(editeur.getByRole('button', { name: 'Supprimer' })).toHaveCount(0);
    await expect(editeur.getByRole('textbox', { name: 'Titre', exact: true })).toBeDisabled();
    await expect(editeur.getByRole('textbox', { name: 'Description', exact: true })).toHaveAttribute('contenteditable', 'false');
    await editeur.getByRole('button', { name: 'Fermer' }).last().click();
    await expect(editeur).toBeHidden();
  } finally {
    await app.close();
  }
});
