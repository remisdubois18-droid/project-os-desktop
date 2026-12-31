/**
 * D-1395 à D-1399, dans l'application assemblée : réponse montrée pendant qu'elle arrive et mesure d'une IA de ce poste (simulée) ; courriel
 * Outlook joint à un autre, texte d'un courriel dans la tâche, nouveaux messages annoncés, aide du mot de passe d'application. Aucun compte réel.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { MailAccount } from '../../src/core/contracts/api/connectors';
import type { ProviderConfig } from '../../src/core/contracts/api/providers';
import { messageTransfere } from '../fixtures/message-outlook-joint';
import { startSimulatedAssistantServer } from '../helpers/simulated/assistant-server';
import { startSimulatedMail } from '../helpers/simulated/mail-server';
import { nouvelleConnexion } from './helpers/connecteurs';
import { ensureTestVault, launch, sandbox, shot, type Sandbox } from './app';
import { decrire, graves, mesurerAccessibilite } from './helpers/accessibilite';
import { ouvrirProjet, rubrique } from './helpers/espaces';
import { ongletProjet } from './helpers/onglets-projet';
import { appelPont } from './helpers/pont';

async function espace(page: Page, s: Sandbox, name: string): Promise<string> {
  await page.getByLabel('Nom de l’Espace de travail').fill(name);
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, name));
  await page.getByLabel('Votre nom').fill('Camille Essai');
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText(name);
  return (await appelPont<{ id: string }>(page, 'projects.create', { name: 'Refonte', methodKey: 'builtin.simple' })).id;
}
async function sansFauteGrave(page: Page) {
  const { violations } = await mesurerAccessibilite(page);
  expect(graves(violations), decrire(graves(violations))).toEqual([]);
}

test('IA de ce poste : la réponse se lit pendant qu’elle arrive, et « Mesurer cette IA » dit le temps attendu', async () => {
  const answer = 'Deux actions restent ouvertes. La plus urgente est la relance du prestataire, attendue cette semaine, puis la relecture du dossier avant la réunion.';
  const server = await startSimulatedAssistantServer({ models: ['ministral-3:8b'], loaded: { 'ministral-3:8b': 4096 }, reply: (t) => (t.includes('Résume cette liste') ? 'La liste compte des actions à faire et des actions terminées.' : JSON.stringify({ answer, sources: [] })) });
  const s = sandbox();
  const { app, page } = await launch(s);
  try {
    const projectId = await espace(page, s, 'Espace IA');
    for (const title of ['Relancer le prestataire', 'Relire le dossier']) await appelPont(page, 'items.create', { projectId, typeKey: 'action', title });
    const c = await appelPont<ProviderConfig>(page, 'providers.create', { providerId: 'ollama', baseUrl: server.base.openai, model: 'ministral-3:8b' });
    await appelPont(page, 'providers.test', { id: c.id });
    const { rev } = await appelPont<ProviderConfig>(page, 'providers.get', { id: c.id });
    await appelPont(page, 'providers.enable', { id: c.id, rev, consent: true, assistants: ['project'] });

    const nav = page.getByRole('navigation', { name: 'Navigation de l’Espace de travail' });
    await rubrique(nav, 'Assistant IA');
    const setup = page.locator('[data-local-ai-setup]');
    if (!(await setup.isVisible())) await page.locator('[data-assistant-ways]').getByLabel(/Une IA installée sur ce poste/).check();
    await setup.getByRole('button', { name: 'Quel modèle choisir ?' }).click();
    await expect(setup.getByTestId('local-model-advice')).toContainText('Go de mémoire : essayez d’abord');
    server.set({ halfway: () => new Promise((r) => setTimeout(r, 1500)) });
    await setup.getByRole('button', { name: 'Mesurer cette IA' }).click();
    await expect(setup.getByRole('button', { name: 'Arrêter' })).toBeVisible();
    await expect(setup.locator('[data-measure]')).toContainText('Une question sur « Refonte » : premier mot après', { timeout: 15_000 });
    await setup.scrollIntoViewIfNeeded();
    await shot(page, 'd1397-mesure');
    await sansFauteGrave(page);

    let go!: () => void;
    server.set({ halfway: () => new Promise<void>((r) => (go = r)) });
    await rubrique(nav, 'Projets');
    await ouvrirProjet(page, 'Refonte');
    await ongletProjet(page, 'Assistant IA', { exact: true });
    const conv = page.locator('[data-project-assistant]');
    await conv.getByLabel('Votre question').fill('Que reste-t-il à faire ?');
    await conv.getByRole('button', { name: 'Envoyer', exact: true }).click();
    const preview = conv.locator('[data-pending-preview]');
    await preview.getByRole('button', { name: /^Envoyer/ }).click();
    await expect(conv.locator('[data-arriving-answer]')).toContainText('Deux actions restent ouvertes.', { timeout: 15_000 });
    await expect(conv.locator('[data-arriving-answer]')).not.toContainText('avant la réunion');
    await shot(page, 'd1395-reponse-en-cours');
    await sansFauteGrave(page);
    go();
    await expect(conv.locator('[data-answer-current]')).toContainText('avant la réunion');
    await expect(conv.locator('[data-arriving-answer]')).toHaveCount(0);
  } finally {
    await app.close();
    await server.close();
  }
});

test('courriels : message Outlook joint à un autre, texte repris dans la tâche, nouveaux messages annoncés, mot de passe expliqué', async () => {
  test.setTimeout(180_000);
  const mail = await startSimulatedMail();
  mail.inbox.push({ uid: 11, headers: 'From: Alice Martin <alice@exemple.test>\r\nSubject: Relance du prestataire\r\nDate: Mon, 28 Sep 2026 09:00:00 +0200\r\nContent-Type: text/plain; charset=utf-8', body: `Bonjour,\r\n\r\nMerci de relancer le prestataire avant vendredi.\r\n\r\n${'Il doit confirmer la date de livraison et le nombre de postes. '.repeat(6)}\r\n` });
  const s = sandbox();
  let { app, page } = await launch(s);
  try {
    const projectId = await espace(page, s, 'Espace courriels');
    await ensureTestVault(page);
    await rubrique(page, 'Projets');
    await ouvrirProjet(page, 'Refonte');
    await ongletProjet(page, 'Documents', { exact: true });
    await page.locator('.documents[data-drop-zone]').evaluate((el, base64) => {
      const g = globalThis as unknown as { DataTransfer: new () => { items: { add(f: unknown): void } }; DragEvent: new (t: string, i: object) => Event; File: new (b: unknown[], n: string) => unknown; atob(s: string): string };
      const dataTransfer = new g.DataTransfer();
      dataTransfer.items.add(new g.File([Uint8Array.from(g.atob(base64), (c) => c.charCodeAt(0))], 'Transfert.msg'));
      for (const type of ['dragenter', 'dragover', 'drop']) (el as unknown as { dispatchEvent(e: Event): boolean }).dispatchEvent(new g.DragEvent(type, { bubbles: true, cancelable: true, dataTransfer }));
    }, Buffer.from(messageTransfere).toString('base64'));
    const dialog = page.getByRole('dialog').last();
    await expect(dialog.getByRole('heading', { name: 'Courriel déposé' })).toBeVisible();
    await dialog.getByRole('button', { name: /^Lire ce courriel : Devis révisé/ }).click();
    await expect(dialog.getByRole('heading', { name: 'Courriel joint' })).toBeVisible();
    await expect(dialog).toContainText('Camille Martin');
    await expect(dialog.getByRole('button', { name: 'Lire ce courriel : Tout premier message.eml' })).toBeVisible();
    await sansFauteGrave(page);
    await shot(page, 'd1398-courriel-joint');
    await dialog.getByRole('button', { name: 'Créer la tâche' }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    const items = await appelPont<{ title: string; fields: Record<string, unknown> }[]>(page, 'items.list', { projectId });
    expect(items.map((i) => i.title)).toEqual(['Devis révisé : lot n° 2']);
    expect(JSON.stringify(items[0]!.fields)).toContain('Voici le devis révisé.');

    // Boîte du projet : texte repris, à valider.
    const server = { host: '127.0.0.1', security: 'none', username: mail.user };
    const m = await appelPont<MailAccount>(page, 'connectors.mailCreate', { projectId, label: 'Boîte du projet', imap: { ...server, port: mail.imapPort, mailbox: 'INBOX' } });
    await appelPont(page, 'connectors.mailSetSecret', { id: m.id, secret: mail.password });
    await rubrique(page, 'Connecteurs');
    const card = page.locator('[data-mail-account="Boîte du projet"]');
    await card.getByRole('button', { name: /Lire les .*messages/ }).click();
    await expect(card.getByRole('checkbox', { name: /Reprendre le texte du courriel/ })).toBeChecked();
    await shot(page, 'd1398-boite');
    await card.getByRole('button', { name: 'Proposer une action' }).click();
    await expect(card).toContainText('Déjà proposé');

    // Surveillance, au choix.
    const health = page.getByTestId('connections-health');
    if ((await health.getAttribute('open')) === null) await health.locator('summary').click();
    const row = health.locator('[data-health="Boîte du projet"]');
    const watch = row.getByLabel('Me prévenir d’un nouveau message');
    await watch.click();
    await expect(watch).toBeChecked();
    await expect(row).toHaveAttribute('data-health-state', 'ok');

    // Mot de passe d'application : l'explication, repliée au départ.
    await nouvelleConnexion(page, 'agenda');
    const help = page.getByTestId('app-password-help').first();
    await expect(help.getByText('Appareils & sessions')).toBeHidden();
    await help.getByRole('button', { name: 'Où créer ce mot de passe ?' }).click();
    await expect(help.getByText('Appareils & sessions')).toBeVisible();
    await help.scrollIntoViewIfNeeded();
    await shot(page, 'd1399-mot-de-passe');
    await sansFauteGrave(page);

    await rubrique(page, 'Projets');
    await ouvrirProjet(page, 'Refonte');
    await ongletProjet(page, 'Propositions', { exact: true });
    const long = page.locator('.proposal-long');
    await expect(long.locator('summary')).toContainText('Courriel de Alice Martin');
    await long.locator('summary').click();
    await expect(long.locator('p')).toContainText('avant vendredi');
    await shot(page, 'd1398-proposition');

    // Message arrivé application fermée : annoncé une demi-minute après l'ouverture suivante, coffre ouvert.
    await app.close();
    mail.inbox.push({ uid: 12, headers: 'From: alice@exemple.test\r\nSubject: Suite', body: 'x' }, { uid: 13, headers: 'From: alice@exemple.test\r\nSubject: Fin', body: 'x' });
    ({ app, page } = await launch(s));
    await page.locator('[data-workspace-key-prompt]').getByLabel('Mot de passe de l’Espace de travail').fill('essai-chiffrement');
    await page.getByRole('button', { name: 'Ouvrir l’Espace de travail' }).click();
    await ensureTestVault(page);
    await rubrique(page, 'Connecteurs');
    await expect(page.getByTestId('connections-health')).toContainText('2 nouveaux messages.', { timeout: 45_000 });
    await page.getByTestId('reminders-button').click();
    const news = page.getByTestId('reminders-mail');
    await expect(news).toContainText('Nouveaux messages (1)');
    await expect(news).toContainText('2 nouveaux messages.');
    await shot(page, 'd1399-nouveaux-messages');
    await news.getByRole('button', { name: 'J’ai vu : Boîte du projet' }).click();
    await expect(news).toHaveCount(0);
  } finally {
    await app.close();
    await mail.close();
  }
});
