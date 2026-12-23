/**
 * D-358 (US-039) — Microsoft 365 à l'écran, dans l'application assemblée, contre le faux fournisseur d'identité et le faux
 * serveur Graph locaux (aucun compte réel : ce parcours prouve les écrans et le circuit du produit, pas le service de
 * Microsoft).
 *
 * Parcours : compte avec les usages « documents » et « Planner » → connexion en trois gestes sans copier d'adresse
 * (« Se connecter », « Ouvrir » dans la confirmation, acceptation sur la page de Microsoft) → OneDrive et site SharePoint,
 * dossiers → dépôt d'un document du projet (aperçu, accord) → reprise d'un fichier sur le poste → tâches Planner cochées
 * puis reprises comme actions.
 */
import { expect, test, type Page } from '@playwright/test';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { startSimulatedM365 } from '../fixtures/conn-m365/simulated-m365';
import { ensureTestVault, launch, sandbox, shot } from './app';
import { rubrique } from './helpers/espaces';
import { nouvelleConnexion } from './helpers/connecteurs';
import { browserSeen, stubBrowser } from './helpers/navigateur-m365';

async function api<T>(page: Page, method: string, params: unknown): Promise<T> {
  return page.evaluate(
    async ([m, p]) => {
      const r = await (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs.invoke(m as never, p as never);
      if (!r.ok) throw new Error(`${m} → ${r.error.code} : ${r.error.message}`);
      return r.data as T;
    },
    [method, params] as const,
  );
}

test('Microsoft 365 : connexion sans copier d’adresse, OneDrive et SharePoint, Planner (serveur simulé)', async () => {
  const sim = await startSimulatedM365();
  const s = sandbox();
  const { app, page } = await launch(s);
  try {
    await page.getByLabel('Nom de l’Espace de travail').fill('Espace M365');
    await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'M365'));
    await page.getByLabel('Votre nom').fill('Camille Essai');
    await page.locator('#ws-password').fill('essai-chiffrement');
    await page.locator('#ws-password2').fill('essai-chiffrement');
    await page.locator('#ws-remember').check();
    await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
    await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace M365');
    await ensureTestVault(page);

    // Projet et document (une version), par l'API : ce n'est pas l'objet du parcours.
    const project = await api<{ id: string }>(page, 'projects.create', { name: 'Intranet', methodKey: 'builtin.simple' });
    const sources = join(s.root, 'sources');
    mkdirSync(sources, { recursive: true });
    writeFileSync(join(sources, 'cadrage.txt'), 'Note de cadrage du projet intranet');
    await api(page, 'documents.importFile', { projectId: project.id, typeKey: 'document', sourcePath: join(sources, 'cadrage.txt'), title: 'Note de cadrage' });

    sim.drives.push({ id: 'onedrive-camille', name: 'OneDrive', items: [{ id: 'perso', name: 'Personnel', parent: null, folder: true }] });
    sim.sites.push({ id: 'site-dsi', displayName: 'DSI Structure' });
    sim.drives.push({
      id: 'bib-dsi',
      name: 'Documents partagés',
      siteId: 'site-dsi',
      items: [
        { id: 'dossier-projets', name: 'Projets', parent: null, folder: true },
        { id: 'cr-1', name: 'Compte rendu.docx', parent: 'dossier-projets', folder: false, content: Buffer.from('contenu du compte rendu') },
      ],
    });
    sim.plans.push({ id: 'plan-intranet', title: 'Refonte intranet' });
    sim.buckets.push({ id: 'b-1', planId: 'plan-intranet', name: 'Conception' });
    sim.tasks.push({ id: 't-1', planId: 'plan-intranet', title: 'Maquettes', bucketId: 'b-1', percentComplete: 50, dueDateTime: '2026-12-22T12:00:00Z' }, { id: 't-2', planId: 'plan-intranet', title: 'Recette', percentComplete: 0 }, { id: 't-3', planId: 'plan-intranet', title: 'Cadrage', percentComplete: 100 });

    // 1. Compte : usages « documents » et « Planner » cochés ; leurs permissions sont dites avant la création.
    await rubrique(page, 'Connecteurs');
    const panel = page.locator('[data-m365-panel]');
    await nouvelleConnexion(page, 'microsoft');
    await panel.getByLabel('Nom du compte').fill('Compte de Camille');
    await panel.getByLabel('Identifiant d’application (client)').fill(sim.clientId);
    await panel.getByLabel('Annuaire (locataire)').fill(sim.tenant);
    await panel.getByLabel('Documents OneDrive et SharePoint (déposer un document du projet, reprendre un fichier)').check();
    await panel.getByLabel('Tâches Planner (les proposer comme actions d’un projet)').check();
    const addresses = panel.locator('details').filter({ hasText: 'Adresses (nuage national ou souverain)' });
    if ((await addresses.getAttribute('open')) === null) await addresses.locator('summary').click();
    await panel.getByLabel('Adresse de connexion', { exact: true }).fill(sim.authority);
    await panel.getByLabel('Adresse de Microsoft Graph').fill(sim.graph);
    const requirements = panel.locator('[data-m365-requirements]');
    for (const scope of ['Files.ReadWrite.All', 'Sites.Read.All', 'Tasks.Read']) await expect(requirements).toContainText(scope);
    await panel.getByRole('button', { name: 'Créer le compte' }).click();

    // 2. Connexion en trois gestes : « Se connecter », « Ouvrir » (confirmation du processus principal), accord chez Microsoft.
    const card = panel.locator('[data-m365-account="Compte de Camille"]');
    await stubBrowser(app);
    await card.getByRole('button', { name: 'Se connecter' }).click();
    await expect(card.locator('[data-m365-pending]')).toContainText('Votre navigateur a été ouvert');
    const seen = await browserSeen(app);
    expect(seen.opened).toHaveLength(1);
    expect((await sim.approve(seen.opened[0]!)).status).toBe(200);
    await expect(card).toContainText('Connecté', { timeout: 15_000 });

    // 3. OneDrive, puis un site SharePoint trouvé par son nom ; dossiers.
    const files = card.locator('[data-m365-files]');
    await files.getByRole('button', { name: 'Mon OneDrive' }).click();
    await expect(files.locator('[data-m365-places]')).toContainText('Ouvrir OneDrive');
    await files.getByLabel('Chercher un site SharePoint').fill('DSI');
    await files.getByRole('button', { name: 'Chercher' }).click();
    await files.getByRole('button', { name: 'Ouvrir DSI Structure — Documents partagés' }).click();
    await expect(files.locator('[data-m365-folder="racine"]')).toContainText('Projets (dossier)');
    await files.getByRole('row', { name: /Projets \(dossier\)/ }).getByRole('button', { name: 'Ouvrir' }).click();
    const folder = files.locator('[data-m365-folder="Projets"]');
    await expect(folder).toContainText('Compte rendu.docx');

    // 4. Dépôt du document du projet : aperçu exact, puis accord.
    const deposit = folder.locator('[data-m365-deposit]');
    await deposit.getByLabel('Projet').selectOption({ label: 'Intranet' });
    await expect(deposit.getByLabel('Document')).toContainText('Note de cadrage (version 1)');
    await deposit.getByRole('button', { name: 'Voir ce qui sera déposé' }).click();
    const exact = deposit.getByLabel('Dépôt exact');
    await expect(exact).toContainText('« Note de cadrage.txt » — version 1, 34 octets');
    expect(sim.graphLog.filter((l) => l.method === 'PUT')).toHaveLength(0);
    await exact.getByLabel('J’accepte que ce fichier soit déposé dans ce dossier depuis mon compte.').check();
    await exact.getByRole('button', { name: 'Déposer' }).click();
    await expect(deposit.getByRole('status').filter({ hasText: '« Note de cadrage.txt » déposé dans « Projets ».' })).toBeVisible();
    expect(sim.drives.find((d) => d.id === 'bib-dsi')!.items.find((i) => i.name === 'Note de cadrage.txt')!.content!.toString()).toBe('Note de cadrage du projet intranet');
    await shot(page, 'd358-01-depot-sharepoint', { hideNotifications: true });

    // 5. Reprise d'un fichier sur ce poste (fenêtre d'enregistrement simulée).
    const target = join(s.root, 'compte-rendu.docx');
    await app.evaluate(({ dialog }, p) => {
      (dialog as unknown as Record<string, unknown>).showSaveDialog = async () => ({ canceled: false, filePath: p });
    }, target);
    await files.getByRole('row', { name: /Compte rendu\.docx/ }).getByRole('button', { name: 'Reprendre sur ce poste…' }).click();
    await expect(files.getByRole('status').filter({ hasText: '« Compte rendu.docx » enregistré sur ce poste' })).toBeVisible();
    expect(readFileSync(target, 'utf8')).toBe('contenu du compte rendu');
    expect(sim.downloads.every((d) => d.authorization === undefined)).toBe(true);

    // 6. Planner : plan, tâches (terminée écartée), une tâche cochée, accord, action créée.
    const planner = card.locator('[data-m365-planner]');
    await planner.getByRole('button', { name: 'Voir mes plans' }).click();
    await planner.getByLabel('Projet').selectOption({ label: 'Intranet' });
    await planner.getByRole('button', { name: 'Lire les tâches' }).click();
    const tasks = planner.locator('[data-m365-planner-preview]');
    await expect(tasks).toContainText('2 tâches');
    await expect(tasks).toContainText('1 tâche terminée écartée');
    await tasks.getByLabel('Reprendre « Maquettes »').check();
    await tasks.getByLabel('J’accepte que 1 action soit créée dans ce projet.').check();
    await tasks.getByRole('button', { name: 'Ajouter au projet' }).click();
    await expect(planner.getByRole('status').filter({ hasText: '1 action créée' })).toBeVisible();
    await expect(tasks).toContainText('Déjà reprise');
    const items = await api<{ title: string; fields: Record<string, unknown> }[]>(page, 'items.list', { projectId: project.id });
    expect(items.find((i) => i.title === 'Maquettes')?.fields.echeance).toBe('2026-12-22');
    await shot(page, 'd358-02-planner', { hideNotifications: true });
    // Aucun jeton à l'écran.
    const screen = await page.locator('body').innerText();
    for (const token of sim.issued) expect(screen).not.toContain(token);
  } finally {
    await app.close();
    await sim.close();
  }
});
