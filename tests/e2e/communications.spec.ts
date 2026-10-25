/**
 * COM-1a — espace « Communications » dans l'application assemblée : projet en retard, aperçu aux valeurs réelles,
 * relance d'un responsable choisi, copie par le processus principal (presse-papiers lu côté principal), droits de l'onglet.
 */
import { expect, test, type ElectronApplication } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { addDays } from '../../src/core/domain/dates';
import { isoToday, launch, sandbox, shot } from './app';

/** Contenu du presse-papiers du poste, lu par le processus principal (jamais par la page). */
async function readClipboard(app: ElectronApplication): Promise<{ text: string; html: string | null }> {
  return app.evaluate(async ({ clipboard }) => {
    const text = await clipboard.readText();
    let html: string | null = null;
    for (const item of await clipboard.read()) {
      if (item.types.includes('text/html')) html = await (await item.getType('text/html')).text();
    }
    return { text, html };
  });
}

test('communications : retards réels, relance d’un responsable, copie texte / mail / Word par le processus principal', async () => {
  const s = sandbox();
  const today = isoToday();
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’espace').fill('Communications');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Communications'));
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await page.getByRole('button', { name: 'Nouveau projet' }).click();
  await page.getByRole('radio', { name: /Méthode simple/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill('Projet en retard');
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  await page.locator('[data-cockpit="retards"]').waitFor();

  // Trois actions : deux en retard (responsables différents), une à venir.
  await page.evaluate(
    async ({ today, past3, past1, future }) => {
      const b = (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs;
      const list = await b.invoke('projects.list', undefined);
      if (!list.ok) throw new Error(list.error.message);
      const projectId = (list.data as { id: string }[])[0]!.id;
      for (const [title, echeance, responsable] of [
        ['Relancer le fournisseur', past3, 'Alice'],
        ['Valider le budget', past1, 'Bob'],
        ['Préparer la recette', future, 'Alice'],
      ] as const) {
        const r = await b.invoke('items.create', { projectId, typeKey: 'action', title, fields: { echeance, responsable } });
        if (!r.ok) throw new Error(`${title} : ${r.error.message} (${today})`);
      }
    },
    { today, past3: addDays(today, -3), past1: addDays(today, -1), future: addDays(today, 5) },
  );
  await expect(page.locator('[data-cockpit="retards"]')).toContainText('A-2');

  await page.getByRole('tab', { name: 'Communications' }).click();
  await expect(page.getByText('Aucune communication pour ce projet')).toBeVisible();

  // Alerte de retard (standard) : les retards réels, jamais l'action à venir.
  await page.getByLabel('Modèle standard').selectOption({ label: 'Alerte de retard' });
  await page.getByRole('button', { name: 'Ajouter ce standard' }).click();
  const preview = page.locator('[data-comm="apercu"]');
  await expect(preview).toContainText('A-1 — Relancer le fournisseur');
  await expect(preview).toContainText('3 jours de retard');
  await expect(preview).toContainText('A-2 — Valider le budget');
  await expect(preview).toContainText('1 jour de retard');
  await expect(preview).not.toContainText('A-3');
  await expect(preview).toContainText('Éléments en retard');
  await shot(page, '15-communications');

  // Texte brut : le presse-papiers (lu côté principal) contient les retards réels, sans mise en forme riche.
  await page.getByRole('button', { name: 'Copier', exact: true }).click();
  await expect(page.getByText('Copié (texte brut)')).toBeVisible();
  let clip = await readClipboard(app);
  expect(clip.text).toContain('A-1 — Relancer le fournisseur (échéance');
  expect(clip.text).toContain('3 jours de retard ; responsable : Alice');
  expect(clip.text).toContain('A-2 — Valider le budget');
  expect(clip.text).not.toContain('A-3');
  expect(clip.text).not.toContain('{{');
  expect(clip.html).toBeNull();

  // Word : texte et HTML ensemble ; liste à puces, aucun script.
  await page.getByRole('radio', { name: /Word/ }).check();
  await page.getByRole('button', { name: 'Copier', exact: true }).click();
  await expect(page.getByText('Copié avec mise en forme')).toBeVisible();
  clip = await readClipboard(app);
  expect(clip.text).toContain('A-2 — Valider le budget');
  expect(clip.html).toContain('<li>A-1 — Relancer le fournisseur');
  expect(clip.html).toContain('<li>A-2 — Valider le budget');
  expect(clip.html).not.toContain('A-3');
  expect(clip.html).not.toMatch(/<script/i);

  // Relance : un responsable choisi et ses seuls éléments en retard ; format mail (objet + corps).
  await page.getByLabel('Modèle standard').selectOption({ label: 'Relance d’éléments en retard' });
  await page.getByRole('button', { name: 'Ajouter ce standard' }).click();
  await expect(page.locator('[data-comm="a-completer"]')).toContainText('Responsable');
  await page.getByLabel('Responsable à relancer').selectOption('Alice');
  await expect(preview).toContainText('Bonjour Alice,');
  await expect(preview).toContainText('A-1 — Relancer le fournisseur');
  await expect(preview).not.toContainText('A-2');
  await page.getByRole('radio', { name: /Mail/ }).check();
  await page.getByRole('button', { name: 'Copier', exact: true }).click();
  await expect(page.getByText('Copié (mail (objet + corps))')).toBeVisible();
  clip = await readClipboard(app);
  expect(clip.text).toMatch(/^Objet : Projet en retard — Relance : éléments en retard\n\nBonjour Alice,/);
  expect(clip.text).toContain('A-1 — Relancer le fournisseur');
  expect(clip.text).not.toContain('A-2');
  expect(clip.html).toBeNull();

  // Compte rendu : la dernière version publiée de la réunion, section par section (aucun second générateur).
  await page.evaluate(async (date) => {
    const b = (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs;
    const list = await b.invoke('projects.list', undefined);
    if (!list.ok) throw new Error(list.error.message);
    const projectId = (list.data as { id: string }[])[0]!.id;
    const created = await b.invoke('items.create', { projectId, typeKey: 'reunion', title: 'Comité de suivi', fields: { date_reunion: date } });
    if (!created.ok) throw new Error(created.error.message);
    const meetingId = (created.data as { id: string }).id;
    for (const [method, params] of [
      ['meetings.generateMinutes', { meetingId }],
      ['meetings.publishMinutes', { meetingId }],
    ] as const) {
      const r = await b.invoke(method, params);
      if (!r.ok) throw new Error(`${method} : ${r.error.message}`);
    }
  }, addDays(today, -2));
  await page.getByLabel('Modèle standard').selectOption({ label: 'Compte rendu de réunion' });
  await page.getByRole('button', { name: 'Ajouter ce standard' }).click();
  await expect(preview).toContainText('Comité de suivi');
  await expect(preview).toContainText('version 1 publiée le');
  await expect(page.getByLabel('Réunion du compte rendu')).toContainText('Comité de suivi');
  await page.getByRole('radio', { name: /Word/ }).check();
  await page.getByRole('button', { name: 'Copier', exact: true }).click();
  await expect(page.getByText('Copié avec mise en forme')).toBeVisible();
  clip = await readClipboard(app);
  expect(clip.text).toContain('Compte rendu : Comité de suivi');
  expect(clip.html).toContain('<h2>Projet en retard — Compte rendu : Comité de suivi</h2>');
  expect(clip.html).toMatch(/<h3>[^<]+<\/h3>/);

  // Les communications sont conservées dans l'espace : liste après modification du modèle.
  await page.getByLabel('Titre', { exact: true }).fill('Compte rendu du comité');
  await page.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(page.getByRole('button', { name: 'Compte rendu du comité' })).toBeVisible();

  await app.close();
});
