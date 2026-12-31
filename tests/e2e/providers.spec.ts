/**
 * Chantier M — parcours réel des fournisseurs et d'un assistant dans l'application assemblée (UC-40, UC-41), contre
 * un serveur simulé local (aucun identifiant réel, aucun réseau extérieur) : section « Services d’IA » → fournisseur
 * « conçu » non configurable → réglage d'un point d'accès local (Ollama, protocole compatible OpenAI) → test de
 * connexion (liste des modèles lue, puis modèle choisi) → activation après accord explicite sur les données envoyées →
 * onglet de projet « Assistants » → aperçu exact des données envoyées → envoi → propositions à valider (aucun objet
 * créé) → validation humaine de l'une, rejet de l'autre → relance : connexion activée et envois conservés.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { startSimulatedAssistantServer } from '../helpers/simulated/assistant-server';
import { launch, sandbox, shot } from './app';
import { ongletProjet, ongletsProjet } from './helpers/onglets-projet';
import { ouvrirProjet, rubrique } from './helpers/espaces';
import { autresGestes } from './helpers/autres-gestes';

async function api<T>(page: Page, method: string, params: unknown): Promise<T> {
  return page.evaluate(
    async ([m, p]) => {
      const r = await (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs.invoke(m as never, p as never);
      if (!r.ok) throw new Error(r.error.message);
      return r.data as T;
    },
    [method, params] as const,
  );
}

test('fournisseur local simulé : test, activation consentie, assistant, propositions validées par un humain, relance', async () => {
  const server = await startSimulatedAssistantServer();
  /** Ce qui part vers le modèle ; le lieu du modèle est redemandé avant chaque envoi, sans texte de la personne (D-1485). */
  const envois = () => server.requests.filter((r) => r.method === 'POST' && !r.path.endsWith('/api/show')).length;
  const s = sandbox();
  try {
    let { app, page } = await launch(s);
    await page.getByLabel('Nom de l’Espace de travail').fill('Espace assistants');
    await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Espace assistants'));
    await page.getByLabel('Votre nom').fill('Camille Test');
    await page.locator('#ws-password').fill('essai-chiffrement');
    await page.locator('#ws-password2').fill('essai-chiffrement');
    await page.locator('#ws-remember').check();
    await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
    await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace assistants');
    const project = await api<{ id: string }>(page, 'projects.create', { name: 'Refonte intranet', methodKey: 'builtin.simple' });

    // Sans assistant activé : pas d'onglet « Assistants » (le produit est complet sans IA).
    await rubrique(page, 'Projets');
    await ouvrirProjet(page, 'Refonte intranet');
    await expect(page.getByRole('heading', { level: 1, name: 'Refonte intranet' })).toBeVisible();
    await expect.poll(async () => (await ongletsProjet(page)).flatMap((f) => f.onglets)).not.toContain('Assistant IA');

    // 1. Section « Services d’IA » : états affichés ; un fournisseur conçu n'est pas configurable.
    const nav = page.getByRole('navigation', { name: 'Navigation de l’Espace de travail' });
    await rubrique(nav, 'Services d’IA');
    await expect(page.getByRole('heading', { name: 'Services d’IA', exact: true })).toBeVisible();
    // Badges courts (guide du ton, règle 6 ; demande U-4). Moteur local (R-34) : implémenté, « À essayer
    // sur ce poste », configurable — son parcours complet est dans `local-stt.spec.ts` (moteur factice).
    await expect(page.locator('[data-provider="transcription-local"] .badge')).toHaveText('À essayer sur ce poste');
    await expect(page.locator('[data-provider="transcription-local"]').getByRole('button', { name: 'Configurer…' })).toBeVisible();
    await expect(page.locator('tr[data-provider="openai"] .badge')).toHaveText('À essayer avec votre compte');
    await expect(page.locator('tr[data-connector-catalog="webdav"] .badge')).toHaveText('À essayer avec votre compte');
    await expect(page.locator('tr[data-connector-catalog="caldav"] .badge')).toHaveText('À essayer avec votre compte');
    // Témoin sans entrée nommée (tranche CF0) : toute entrée non activable du catalogue a le badge « Conçu » ; il reste
    // vrai quand une tranche rend une entrée activable. Connecteurs regroupés par famille principale (un groupe chacune).
    const catalog = await api<{ id: string; family: string; activatable: boolean }[]>(page, 'connectors.catalog', {});
    const designed = catalog.filter((c) => !c.activatable);
    expect(designed.length).toBeGreaterThan(0);
    for (const c of designed) await expect(page.locator(`tr[data-connector-catalog="${c.id}"] .badge`), c.id).toHaveText('Conçu');
    for (const c of catalog) await expect(page.locator(`tbody[data-connector-family="${c.family}"] tr[data-connector-catalog="${c.id}"]`), c.id).toHaveCount(1);
    await expect(page.locator('section[aria-labelledby="providers-connectors"] tbody[data-connector-family]')).toHaveCount(new Set(catalog.map((c) => c.family)).size);
    // Protocole seulement dans « Détails techniques », replié ; les références de décision (« R-31 ») ne sont nulle part à l'écran.
    await expect(page.locator('[data-technical-details] th', { hasText: 'Protocole' })).toHaveCount(1); // assistants seulement : ni la transcription ni les connecteurs n'ont de protocole déclaré
    await expect(page.locator('[data-technical-details] th', { hasText: 'Protocole' }).first()).toBeHidden();
    await expect(page.getByRole('columnheader', { name: 'Protocole' })).toHaveCount(0);
    await expect(page.locator('[data-provider="transcription-local"]')).not.toContainText('R-31');
    await expect(page.locator('tr[data-connector-catalog="carddav"]')).not.toContainText('R-21');
    const details = page.locator('section[aria-labelledby="providers-transcription"] [data-technical-details]');
    await details.locator('summary').click();
    await expect(details).toContainText('Moteur de transcription inclus dans l’application');
    await expect(page.locator('[data-technical-details] th', { hasText: 'Références' })).toHaveCount(0);
    await expect(details).not.toContainText('R-31');
    await autresGestes(page, 'Connecteurs d’outils disponibles');
    await expect(page.locator('section[aria-labelledby="providers-connectors"]')).not.toContainText('R-21');
    await shot(page, 'm01-fournisseurs');

    // 2. Réglage d'Ollama (local) vers le serveur simulé ; test sans modèle : liste lue, modèle à choisir.
    await page.locator('tr[data-provider="ollama"]').getByRole('button', { name: 'Configurer…' }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('Adresse du point d’accès').fill(server.base.openai);
    await dialog.getByRole('button', { name: 'Tester la connexion' }).click();
    await expect(dialog.locator('[data-test-ok="non"]')).toContainText('2 modèles lus');
    await expect(dialog.locator('[data-test-ok="non"]')).toContainText('Choisissez un modèle');
    await dialog.getByLabel('Modèle', { exact: true }).fill('modele-simule-a');
    await dialog.getByRole('button', { name: 'Tester la connexion' }).click();
    await expect(dialog.locator('[data-test-ok="oui"]')).toContainText('Réponse reçue du modèle');
    // Matrice des capacités : texte mesuré par le test, le reste inconnu (jamais supposé).
    await expect(dialog.getByRole('table', { name: 'Capacités du modèle modele-simule-a' })).toContainText('oui (mesuré par un test)');
    await expect(dialog.getByRole('table', { name: 'Capacités du modèle modele-simule-a' })).toContainText('inconnu');
    await dialog.getByRole('button', { name: 'Fermer', exact: true }).last().click();

    // 3. Activation : données envoyées et destination affichées ; accord explicite obligatoire.
    const row = page.locator('tr[data-provider-config="Ollama (local)"]');
    await expect(row).toContainText('Désactivée');
    await expect(row).toContainText('ce poste');
    await row.getByRole('button', { name: 'Activer…' }).click();
    const consent = page.getByRole('dialog');
    await expect(consent).toContainText('le texte que vous saisissez, collez ou reprenez d’un fichier (compte rendu, courriel, document)');
    // Accord par assistant (ap-T4) : aucune case cochée d'avance ; activer sans case est refusé, sans appel.
    await expect(consent.getByLabel('Réunion — actions', { exact: true })).not.toBeChecked();
    await consent.getByRole('button', { name: 'Activer', exact: true }).click();
    await expect(consent.getByRole('alert')).toContainText('Cochez au moins un assistant');
    await expect(row).toContainText('Désactivée');
    await consent.getByLabel('Réunion — actions', { exact: true }).check();
    await consent.getByRole('button', { name: 'Activer', exact: true }).click();
    await expect(row).toContainText('Activée');

    // 4. Onglet de projet « Assistants » : aperçu exact, envoi, propositions à valider.
    await rubrique(page, 'Projets');
    await ouvrirProjet(page, 'Refonte intranet');
    await ongletProjet(page, 'Assistant IA', { exact: true });
    await page.getByLabel('Texte à lire par l’IA').fill('Comité du lundi : Alice envoie le compte rendu avant le 5 octobre.');
    await page.getByRole('button', { name: 'Voir les données envoyées' }).click();
    const preview = page.getByLabel('Données envoyées');
    await expect(preview).toContainText('ce poste (127.0.0.1');
    await preview.getByText('Contenu exact de la requête').click();
    await expect(preview.locator('pre')).toContainText('Alice envoie le compte rendu avant le 5 octobre.');
    const sent = envois();
    await shot(page, 'm02-apercu');
    await preview.getByRole('button', { name: 'Envoyer à Ollama (local)' }).click();
    await expect(page.getByRole('status').filter({ hasText: '2 propositions à valider.' })).toContainText('Aucun élément n’a été créé.');
    expect(envois()).toBe(sent + 1);
    const items = await api<{ title: string }[]>(page, 'items.list', { projectId: project.id });
    expect(items.map((i) => i.title)).not.toContain('Envoyer le compte rendu aux participants');

    // 5. Validation humaine : l'une devient un objet (provenance « proposition », source assistant), l'autre est rejetée.
    const first = page.locator('[data-proposal="Envoyer le compte rendu aux participants"]');
    await expect(first).toContainText('Responsable : Alice');
    await shot(page, 'm03-propositions');
    await first.getByRole('button', { name: 'Accepter' }).click();
    await page.locator('[data-proposal="Préparer le budget révisé"]').getByRole('button', { name: 'Rejeter' }).click();
    await expect(page.getByText('Aucune proposition en attente.')).toBeVisible();
    const after = await api<{ title: string; origin: { kind: string; sourceKind?: string; validatedBy?: string } }[]>(page, 'items.list', { projectId: project.id });
    const created = after.find((i) => i.title === 'Envoyer le compte rendu aux participants')!;
    expect(created.origin).toMatchObject({ kind: 'proposal', sourceKind: 'ai', validatedBy: 'Camille Test' });
    expect(after.map((i) => i.title)).not.toContain('Préparer le budget révisé');

    // 6. Relance : connexion toujours activée, envoi conservé.
    await app.close();
    ({ app, page } = await launch(s));
    await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace assistants');
    await rubrique(page, 'Projets');
    await ouvrirProjet(page, 'Refonte intranet');
    await ongletProjet(page, 'Assistant IA', { exact: true });
    await expect(page.getByRole('table')).toContainText('2 propositions');
    await app.close();
  } finally {
    await server.close();
  }
});
