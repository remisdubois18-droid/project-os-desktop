/**
 * SCR-E3 — parcours réel « séance et compte rendu » dans l'application assemblée (Electron, sans audio, sans IA), qui
 * remplace l'essai à la main des écrans jamais essayés : méthode d'essai (type « Réserve », section de compte rendu
 * `items`) → réunion avec participants → saisie rapide d'une réserve en séance (SCR-S1) → console (point suivant,
 * minuteur) → clôture refusée tant que des présences ne sont pas qualifiées puis acceptée → brouillon présent après
 * la clôture sans rien ouvrir → publication → export HTML et Word (copie rangée + chemin choisi hors espace).
 * UC couverts : UC-30, UC-32. « Réserve », « Acteur » sont du contenu de méthode d'essai, pas du noyau.
 *
 * Chaque défaut constaté est consigné dans docs/revue/E2E_SEANCE_2026-10-25.md (le produit n'est pas corrigé ici) :
 * les constats d'interface qui n'arrêtent pas le parcours sont des `expect.soft`, pour que la suite du parcours s'exécute.
 */
import { expect, test, type Page } from '@playwright/test';
import { existsSync, mkdirSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { readPart } from '../fixtures/documents/docx-builder';
import { launch, sandbox, shot } from './app';
import { ongletProjet } from './helpers/onglets-projet';
import { nouveauProjet } from './helpers/espaces';
import { fermerFiche } from './helpers/fiche';

/** Méthode d'essai : « Simple » + type « Réserve » (3 états) + type de réunion dont une section liste les réserves. */
async function publishSeanceMethod(page: Page): Promise<void> {
  const draft = await page.evaluate(async () => {
    const b = (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs;
    const r = await b.invoke('methods.createDraft', { from: { key: 'builtin.simple', version: '1.3.0' }, key: 'test.seance', name: 'Méthode d’essai séance' });
    if (!r.ok) throw new Error(r.error.message);
    return r.data as { key: string; version: string; definition: MethodDefinition };
  });
  const definition = structuredClone(draft.definition) as MethodDefinition & { modules?: Record<string, unknown> };
  definition.objectTypes.push({
    key: 'reserve',
    label: 'Réserve',
    pluralLabel: 'Réserves',
    refPrefix: 'RS',
    traits: [],
    workflow: 'reserve',
    fields: [{ key: 'acteur', label: 'Acteur', type: 'text' }],
  });
  definition.workflows.push({
    key: 'reserve',
    label: 'Cycle des réserves',
    initial: 'ouverte',
    states: [
      { key: 'ouverte', label: 'Ouverte', category: 'active' },
      { key: 'bloquante', label: 'Bloquante', category: 'active', blocked: true },
      { key: 'levee', label: 'Levée', category: 'done' },
    ],
  });
  definition.modules = {
    ...(definition.modules ?? {}),
    meetings: {
      meetingTypes: [
        {
          key: 'seance',
          label: 'Séance',
          sections: [
            { key: 'participants', kind: 'participants', title: 'Participants' },
            { key: 'faits', kind: 'facts', title: 'Faits et échanges' },
            { key: 'reserves', kind: 'items', title: 'Réserves ouvertes', items: { typeKey: 'reserve', states: ['ouverte', 'bloquante'], fields: ['acteur'] } },
          ],
        },
      ],
    },
  };
  await page.evaluate(
    async ({ key, version, definition }) => {
      const b = (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs;
      for (const [method, params] of [
        ['methods.updateDraft', { key, version, definition }],
        ['methods.publish', { key, version }],
      ] as const) {
        const r = await b.invoke(method, params);
        if (!r.ok) throw new Error(r.error.message);
      }
    },
    { key: draft.key, version: draft.version, definition },
  );
}

test('séance : réserve saisie en séance, console, clôture, brouillon, publication, exports', async () => {
  test.setTimeout(240_000);
  const s = sandbox();
  const outside = join(s.root, 'hors-espace');
  mkdirSync(outside, { recursive: true });

  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’Espace de travail').fill('Espace séance');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Espace séance'));
  await page.getByLabel('Votre nom').fill('Camille Test');
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
  await publishSeanceMethod(page);

  await nouveauProjet(page);
  await page.getByRole('radio', { name: /Méthode d’essai séance/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill('Projet séance');
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  await expect(page.getByRole('heading', { name: /Projet séance/ })).toBeVisible();
  const dialog = page.getByRole('dialog');

  // 1. Réunion avec participants (le type « Séance » est le seul proposé).
  await ongletProjet(page, 'Réunions', { exact: true });
  await page.getByRole('button', { name: 'Planifier une réunion' }).click();
  await dialog.getByLabel('Objet').fill('Séance de réception');
  await dialog.getByRole('button', { name: 'Planifier' }).click();
  await expect(dialog).toBeHidden();
  const r1 = page.locator('.meetings-meeting[data-meeting-ref="R-1"]');
  await expect(r1).toBeVisible();
  await expect(r1.getByText('Séance', { exact: true })).toBeVisible();

  for (const point of ['Hébergement', 'Planning']) {
    await r1.getByLabel('Nouveau point').fill(point);
    await r1.getByRole('button', { name: 'Ajouter le point' }).click();
    await expect(r1.locator(`li[data-agenda-title="${point}"]`)).toBeVisible();
  }
  await r1.getByRole('tab', { name: 'Tenue' }).click();
  await r1.getByLabel('Nom du participant').fill('Alex');
  await r1.getByRole('button', { name: 'Ajouter le participant' }).click();
  await r1.getByLabel('Nom du participant').fill('Sam');
  await r1.locator('.meetings-part-more').evaluate((d) => ((d as unknown as { open: boolean }).open = true));
  await r1.getByLabel('Présence', { exact: true }).selectOption('unknown');
  await r1.getByRole('button', { name: 'Ajouter le participant' }).click();
  await expect(r1.locator('tr[data-participant="Sam"]')).toBeVisible();
  await expect(r1.getByLabel('Présence de Sam')).toHaveValue('unknown');

  // 2. Console : point courant / suivant, minuteur, Précédent / Suivant.
  const consolePanel = r1.locator('[data-console]');
  await expect(consolePanel.locator('[data-console-current]')).toHaveText('Hébergement');
  await expect(consolePanel.locator('[data-console-next]')).toHaveText('Suivant : Planning');
  await consolePanel.getByRole('button', { name: 'Démarrer' }).click();
  await expect(consolePanel.locator('output')).not.toHaveText('0:00', { timeout: 5_000 });
  await consolePanel.getByRole('button', { name: 'Pause' }).click();
  const frozen = await consolePanel.locator('output').textContent();
  await page.waitForTimeout(1_500); // attente voulue : vérification négative : le minuteur en pause ne bouge pas
  await expect(consolePanel.locator('output')).toHaveText(frozen ?? '');
  await consolePanel.getByRole('button', { name: 'Suivant' }).click();
  await expect(consolePanel.locator('[data-console-current]')).toHaveText('Planning');
  await expect(consolePanel.locator('output')).toHaveText('0:00'); // le minuteur repart à zéro à chaque point
  await expect(consolePanel.locator('[data-console-next]')).toHaveText('Dernier point de l’ordre du jour');
  await expect(consolePanel.getByRole('button', { name: 'Suivant' })).toBeDisabled();
  await consolePanel.getByRole('button', { name: 'Précédent' }).click();
  await expect(consolePanel.locator('[data-console-current]')).toHaveText('Hébergement');
  await shot(page, 'e3-01-console');

  // 3. Saisie rapide d'une réserve depuis le point courant (SCR-S1).
  await r1.getByRole('button', { name: 'Saisir un élément depuis « Hébergement »' }).click();
  await dialog.getByLabel('Nature de l’élément').selectOption({ label: 'Réserve' });
  await dialog.getByLabel('Titre', { exact: false }).first().fill('Hébergement non validé');
  await dialog.getByLabel('Acteur').fill('sponsor');
  await shot(page, 'e3-02-saisie-reserve');
  await dialog.getByRole('button', { name: 'Enregistrer l’élément' }).click();
  await expect(dialog).toBeHidden();
  await r1.getByRole('tab', { name: /^Préparation/ }).click();
  await expect(r1.locator('.meetings-agenda li', { hasText: 'RS-1' })).toBeVisible();
  await r1.getByRole('tab', { name: 'Tenue' }).click();
  // La console est un état local (non enregistré) : on constate seulement qu'elle reste affichée après le changement d'étape.
  await expect(consolePanel.locator('[data-console-current]')).toBeVisible();
  const note = r1.locator('li.meetings-point', { hasText: 'Hébergement' }).first().getByRole('textbox');
  await note.fill('Hébergement interne à confirmer.');
  await r1.locator('li.meetings-point', { hasText: 'Hébergement' }).first().getByRole('button', { name: 'Enregistrer les notes' }).click();

  // 4. Clôture refusée tant qu'une présence n'est pas qualifiée.
  await r1.getByRole('button', { name: 'Fiche et statut' }).click();
  await dialog.getByRole('button', { name: 'Tenue', exact: true }).click();
  await expect.soft(dialog, 'refus lisible de la clôture').toContainText('Sam');
  await shot(page, 'e3-03-cloture-refusee');
  await expect(dialog.locator('[data-state="tenue"]')).toHaveCount(0);
  await fermerFiche(dialog);
  await expect(r1.locator('[data-meeting-state="held"]')).toHaveCount(0);

  // 5. Présence qualifiée, clôture acceptée.
  await r1.getByLabel('Présence de Sam').selectOption('absent');
  await expect(r1.getByLabel('Présence de Sam')).toHaveValue('absent');
  await r1.getByRole('button', { name: 'Fiche et statut' }).click();
  await dialog.getByRole('button', { name: 'Tenue', exact: true }).click();
  await expect(dialog.locator('[data-state="tenue"]')).toBeVisible();
  await fermerFiche(dialog);
  await expect(r1.locator('[data-meeting-state="held"]')).toBeVisible();

  // 6. Le brouillon est déjà là après la clôture, sans « Générer » ni autre ouverture.
  await r1.getByRole('tab', { name: 'Compte rendu' }).click();
  await expect(r1.getByRole('button', { name: 'Commencer le compte rendu' })).toHaveCount(0);
  await expect(r1.getByLabel('Participants', { exact: true })).toHaveValue('Présents : Alex\nAbsents : Sam');
  await expect(r1.getByLabel('Faits et échanges')).toHaveValue(/Hébergement interne à confirmer\./);
  await expect.soft(r1.getByLabel('Réserves ouvertes')).toHaveValue(/RS-1 Hébergement non validé.*sponsor.*Ouverte/);
  await shot(page, 'e3-04-brouillon-apres-cloture');

  // 7. Publication.
  await r1.getByRole('button', { name: 'Valider le compte rendu' }).click();
  await expect(r1.locator('details[data-version="1"]')).toContainText('Figée');
  await expect(r1.locator('details[data-version="1"]')).toContainText('RS-1 Hébergement non validé');

  // 8. Exports : copie rangée dans la réunion (HTML, Word) puis chemin choisi hors espace (HTML, Word).
  const version = r1.locator('details[data-version="1"]');
  const format = version.getByLabel('Format');
  await version.getByRole('button', { name: 'Ranger dans la réunion' }).click();
  await expect(page.getByText(/Copie rangée dans la réunion\s: .*\.html/)).toBeVisible();
  await format.selectOption('docx');
  await version.getByRole('button', { name: 'Ranger dans la réunion' }).click();
  await expect(page.getByText(/Copie rangée dans la réunion\s: .*\.docx/)).toBeVisible();

  const chooseTarget = async (name: string) => {
    const filePath = join(outside, name);
    await app.evaluate(({ dialog }, p) => {
      dialog.showSaveDialog = (async () => ({ canceled: false, filePath: p })) as typeof dialog.showSaveDialog;
    }, filePath);
    return filePath;
  };
  const htmlOut = await chooseTarget('CR-R-1-v1.html');
  await format.selectOption('html');
  await version.getByRole('button', { name: 'Enregistrer sous…' }).click();
  await expect(page.getByText(/Compte rendu enregistré\s: /)).toBeVisible();
  const docxOut = await chooseTarget('CR-R-1-v1.docx');
  await format.selectOption('docx');
  await version.getByRole('button', { name: 'Enregistrer sous…' }).click();
  await expect.poll(() => existsSync(docxOut), { timeout: 15_000 }).toBe(true);

  expect(existsSync(htmlOut)).toBe(true);
  expect(readFileSync(htmlOut, 'utf8')).toContain('RS-1');
  expect(readFileSync(docxOut).subarray(0, 2).toString()).toBe('PK'); // un .docx est une archive zip
  expect(readPart(docxOut)).toContain('RS-1');
  const stored = readdirSync(join(s.workspaces, 'Espace séance'), { recursive: true }).map(String).filter((f) => /\.(html|docx)$/.test(f));
  expect(stored.filter((f) => f.endsWith('.html')).length).toBeGreaterThan(0);
  expect(stored.filter((f) => f.endsWith('.docx')).length).toBeGreaterThan(0);
  expect(readdirSync(outside).sort()).toEqual(['CR-R-1-v1.docx', 'CR-R-1-v1.html']);
  await shot(page, 'e3-05-exports');

  await app.close();
});
