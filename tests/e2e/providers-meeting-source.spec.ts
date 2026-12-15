/**
 * Chantier M — correction de QA-04 (chantier Q, parcours 3 « Réunion assistée ») : dans l'onglet « Assistants », la
 * **réunion source** se choisit ; ses notes générales remplissent le texte envoyé ; l'action validée est reliée à la
 * réunion (« Éléments produits par cette réunion »). Fournisseur local simulé (aucun réseau extérieur, aucune clé).
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { startSimulatedAssistantServer } from '../helpers/simulated/assistant-server';
import { launch, sandbox, shot } from './app';
import { ongletProjet } from './helpers/onglets-projet';

const NOTES = 'Comité du lundi : Alice envoie le compte rendu avant le 5 octobre. Bob prépare le budget révisé.';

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

test('QA-04 : réunion source choisie dans « Assistants » → notes reprises, action validée reliée à la réunion', async () => {
  const server = await startSimulatedAssistantServer();
  const s = sandbox();
  const { app, page } = await launch(s);
  try {
    await page.getByLabel('Nom de l’espace').fill('Espace QA-04');
    await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Espace QA-04'));
    await page.getByLabel('Votre nom').fill('Camille Test');
    await page.locator('#ws-password').fill('essai-chiffrement');
    await page.locator('#ws-password2').fill('essai-chiffrement');
    await page.locator('#ws-remember').check();
    await page.getByRole('button', { name: 'Créer l’espace' }).click();
    await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace QA-04');
    const project = await api<{ id: string }>(page, 'projects.create', { name: 'Réunion assistée', methodKey: 'builtin.simple' });
    const { meeting } = await api<{ meeting: { id: string } }>(page, 'meetings.schedule', { projectId: project.id, title: 'Comité du lundi', date: '2026-10-05' });
    await api(page, 'meetings.updateNotes', { meetingId: meeting.id, generalNotes: NOTES });

    // Fournisseur local vers le serveur simulé ; activation consentie.
    const nav = page.getByRole('navigation', { name: 'Navigation de l’espace' });
    await nav.getByRole('button', { name: 'Services d’IA', exact: true }).click();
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

    // Assistant : réunion source choisie ; ses notes remplissent le texte ; envoi ; validation humaine.
    await nav.getByRole('button', { name: 'Projets', exact: true }).click();
    await page.getByRole('button', { name: 'Réunion assistée' }).first().click();
    await ongletProjet(page, 'Assistant IA', { exact: true });
    await page.getByLabel('Réunion source (facultatif)').selectOption({ label: 'R-1 — Comité du lundi' });
    await expect(page.getByLabel('Compte rendu (texte envoyé)')).toHaveValue(NOTES);
    await page.getByRole('button', { name: 'Voir les données envoyées' }).click();
    await page.getByLabel('Données envoyées').getByRole('button', { name: 'Envoyer à Ollama (local)' }).click();
    await expect(page.getByRole('status').filter({ hasText: '2 propositions à valider.' })).toBeVisible();
    await page.locator('[data-proposal="Envoyer le compte rendu aux participants"]').getByRole('button', { name: 'Valider' }).click();
    await expect(page.locator('[data-proposal="Envoyer le compte rendu aux participants"]')).toHaveCount(0);
    await shot(page, 'm08-assistant-reunion-source');

    // La réunion montre l'action parmi les éléments qu'elle a produits.
    await ongletProjet(page, 'Réunions', { exact: true });
    await page.locator('.meetings-row[data-item-ref="R-1"]').click();
    const r1 = page.locator('.meetings-meeting[data-meeting-ref="R-1"]');
    await r1.getByRole('tab', { name: /^Propositions/ }).click();
    await expect(r1.getByRole('region', { name: /Éléments produits par cette réunion/ })).toContainText('Envoyer le compte rendu aux participants');
    // Seul le texte affiché a été envoyé (aucune autre donnée du projet).
    const sent = server.requests.filter((r) => r.path.endsWith('/chat/completions') && !r.body.includes('Test de connexion'));
    expect(sent).toHaveLength(1);
    expect(sent[0]!.body).toContain('Bob prépare le budget révisé');
  } finally {
    await app.close();
    await server.close();
  }
});
