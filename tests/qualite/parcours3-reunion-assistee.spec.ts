/**
 * Chantier Q — parcours transversal 3 de `docs/USE_CASES.md` (« Réunion assistée ») joué dans l'application
 * assemblée : préparer une réunion → noter → (transcription facultative : non jouée, coffre indisponible sous Linux
 * sans trousseau) → assistant « Réunion — actions » sur un fournisseur local simulé → propositions → validation
 * humaine → même action dans les vues du projet. Serveur simulé local, aucun réseau extérieur, aucune clé.
 */
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { startSimulatedAssistantServer, type SimulatedAssistantServer } from '../helpers/simulated/assistant-server';
import { api, createWorkspace, launch, nav, sandbox, type Sandbox } from './aides';

const NOTES = 'Comité du lundi : Alice envoie le compte rendu avant le 5 octobre. Bob prépare le budget révisé.';

async function preparer(
  s: Sandbox,
  server: SimulatedAssistantServer,
  opts: { reunionSource?: boolean } = {},
): Promise<{ app: ElectronApplication; page: Page; projectId: string }> {
  const { app, page } = await launch(s);
  await createWorkspace(page, s, 'Espace parcours 3', 'Camille Test');
  const project = await api<{ id: string }>(page, 'projects.create', { name: 'Réunion assistée', methodKey: 'builtin.simple' });

  // 1. Préparer et tenir la réunion R-1 : notes générales enregistrées.
  await nav(page).getByRole('button', { name: 'Projets', exact: true }).click();
  await page.getByRole('button', { name: 'Réunion assistée' }).first().click();
  await page.getByRole('tab', { name: 'Réunions', exact: true }).click();
  await page.getByRole('button', { name: 'Planifier une réunion' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Objet').fill('Comité du lundi');
  await dialog.getByRole('button', { name: 'Planifier' }).click();
  await expect(dialog).toBeHidden();
  const r1 = page.locator('.meetings-meeting[data-meeting-ref="R-1"]');
  await r1.getByRole('tab', { name: 'Tenue' }).click();
  await r1.getByLabel('Notes générales', { exact: true }).fill(NOTES);
  await r1.getByRole('button', { name: 'Enregistrer les notes générales' }).click();

  // 2. Fournisseur local (protocole compatible OpenAI) vers le serveur simulé ; activation consentie.
  await nav(page).getByRole('button', { name: 'Fournisseurs', exact: true }).click();
  await page.locator('tr[data-provider="ollama"]').getByRole('button', { name: 'Configurer…' }).click();
  const cfg = page.getByRole('dialog');
  await cfg.getByLabel('Adresse du point d’accès').fill(server.base.openai);
  await cfg.getByLabel('Modèle', { exact: true }).fill('modele-simule-a');
  await cfg.getByRole('button', { name: 'Tester la connexion' }).click();
  await expect(cfg.locator('[data-test-ok="oui"]')).toBeVisible();
  await cfg.getByRole('button', { name: 'Fermer', exact: true }).last().click();
  const row = page.locator('tr[data-provider-config="Ollama (local)"]');
  await row.getByRole('button', { name: 'Activer…' }).click();
  const consent = page.getByRole('dialog');
  await consent.getByLabel('Réunion — actions', { exact: true }).check(); // accord par assistant (ap-T4) : aucune case cochée d'avance
  await consent.getByRole('button', { name: 'Activer', exact: true }).click();
  await expect(row).toContainText('Activée');

  // 3. Assistant : notes de la réunion envoyées, propositions à valider, validation humaine de l'une.
  await nav(page).getByRole('button', { name: 'Projets', exact: true }).click();
  await page.getByRole('button', { name: 'Réunion assistée' }).first().click();
  await page.getByRole('tab', { name: 'Assistants', exact: true }).click();
  if (opts.reunionSource) {
    // Réunion source choisie à l'écran (correction de QA-04 par M, `cae13ed`) : ses notes remplissent le texte envoyé.
    await page.getByLabel('Réunion source (facultatif)').selectOption({ label: 'R-1 — Comité du lundi' });
    await expect(page.getByLabel('Compte rendu (texte envoyé)')).toHaveValue(NOTES);
  } else {
    await page.getByLabel('Compte rendu (texte envoyé)').fill(NOTES);
  }
  await page.getByRole('button', { name: 'Voir les données envoyées' }).click();
  await page.getByLabel('Données envoyées').getByRole('button', { name: 'Envoyer à Ollama (local)' }).click();
  await expect(page.getByRole('status').filter({ hasText: '2 proposition(s) à valider.' })).toBeVisible();
  await page.locator('[data-proposal="Envoyer le compte rendu aux participants"]').getByRole('button', { name: 'Valider' }).click();
  await expect(page.locator('[data-proposal="Envoyer le compte rendu aux participants"]')).toHaveCount(0);
  return { app, page, projectId: project.id };
}

test('parcours 3 : réunion notée, assistant local, validation humaine, même action dans les vues', async () => {
  const server = await startSimulatedAssistantServer();
  const s = sandbox();
  try {
    const { app, page, projectId } = await preparer(s, server);
    const items = await api<{ ref: string; title: string; origin: { kind: string; validatedBy?: string } }[]>(page, 'items.list', { projectId });
    const action = items.find((i) => i.title === 'Envoyer le compte rendu aux participants')!;
    expect(action.origin).toMatchObject({ kind: 'proposal', validatedBy: 'Camille Test' });
    await page.getByRole('tab', { name: 'Actions' }).click();
    await expect(page.locator(`.view-list tr[data-item-ref="${action.ref}"]`)).toContainText('Alice');
    await page.getByRole('tab', { name: 'Kanban' }).click();
    await expect(page.locator(`.kanban-card[data-item-ref="${action.ref}"]`)).toContainText('Envoyer le compte rendu aux participants');
    await page.getByRole('tab', { name: 'Planning' }).click();
    await expect(page.locator(`.timeline-row[data-item-ref="${action.ref}"]`)).toBeVisible();
    await app.close();
  } finally {
    await server.close();
  }
});

// QA-04 (corrigée par M, `cae13ed` : « Réunion source (facultatif) » dans l'onglet « Assistants », qui transmet
// `sourceItemId` ; marque d'échec attendu retirée, garde de non-régression) : la réunion R-1 est choisie à l'écran ;
// l'action validée figure parmi les éléments produits par la réunion.
test('QA-04 garde parcours 3 : réunion source choisie à l’écran, l’action validée figure parmi les éléments produits par la réunion', async () => {
  const server = await startSimulatedAssistantServer();
  const s = sandbox();
  try {
    const { app, page } = await preparer(s, server, { reunionSource: true });
    await page.getByRole('tab', { name: 'Réunions', exact: true }).click();
    await page.locator('.meetings-row[data-item-ref="R-1"]').click();
    const r1 = page.locator('.meetings-meeting[data-meeting-ref="R-1"]');
    await r1.getByRole('tab', { name: /^Propositions/ }).click();
    await expect(r1.getByRole('region', { name: /Éléments produits par cette réunion/ })).toContainText('Envoyer le compte rendu aux participants', { timeout: 5_000 });
    await app.close();
  } finally {
    await server.close();
  }
});

// Témoin de QA-04 : le même envoi par l'API, avec `sourceItemId` = la réunion, relie bien l'action validée à la réunion.
// Le service le permet (vérifié avant la correction de l'écran par M ; gardé comme témoin de l'API).
test('témoin QA-04 : envoi par l’API avec la réunion comme source → élément produit par la réunion', async () => {
  const server = await startSimulatedAssistantServer();
  const s = sandbox();
  try {
    const { app, page, projectId } = await preparer(s, server);
    const meeting = (await api<{ id: string; ref: string; typeKey: string }[]>(page, 'items.list', { projectId })).find((i) => i.ref === 'R-1')!;
    const config = (await api<{ id: string; label: string }[]>(page, 'providers.list', {})).find((c) => c.label === 'Ollama (local)')!;
    const input = { configId: config.id, projectId, assistant: 'meeting-actions', targetTypeKey: 'action', text: NOTES, sourceItemId: meeting.id };
    const preview = await api<{ fingerprint: string }>(page, 'providers.preview', input);
    const run = await api<{ proposals: { id: string; title?: string; payload?: { title?: string } }[] }>(page, 'providers.run', { ...input, fingerprint: preview.fingerprint });
    await api(page, 'proposals.accept', { id: run.proposals[1]!.id });
    await page.getByRole('tab', { name: 'Réunions', exact: true }).click();
    await page.locator('.meetings-row[data-item-ref="R-1"]').click();
    const r1 = page.locator('.meetings-meeting[data-meeting-ref="R-1"]');
    await r1.getByRole('tab', { name: /^Propositions/ }).click();
    await expect(r1.getByRole('region', { name: /Éléments produits par cette réunion/ })).toContainText('Préparer le budget révisé');
    await app.close();
  } finally {
    await server.close();
  }
});
