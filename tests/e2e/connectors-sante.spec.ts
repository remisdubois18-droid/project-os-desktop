/**
 * D-1020 à D-1023 (UC-39) : état des connexions, courriel de test et avis de changement à l'écran, dans l'application assemblée, contre
 * une messagerie simulée. Aucun compte réel.
 */
import { expect, test } from '@playwright/test';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ConnectorAnalysis, ConnectorSummary, MailAccount } from '../../src/core/contracts/api/connectors';
import { startSimulatedMail } from '../helpers/simulated/mail-server';
import { ensureTestVault, launch, sandbox, shot } from './app';
import { rubrique } from './helpers/espaces';
import { appelPont } from './helpers/pont';

test('voir l’état des connexions, s’envoyer un courriel de test, être prévenu d’un changement', async () => {
  const mail = await startSimulatedMail();
  const box = sandbox();
  let { app, page } = await launch(box);
  try {
    await page.getByLabel('Nom de l’Espace de travail').fill('Espace connexions');
    await page.getByLabel('Dossier de l’Espace de travail').fill(join(box.root, 'espace-connexions'));
    await page.getByLabel('Votre nom').fill('Camille Essai');
    await page.locator('#ws-password').fill('essai-chiffrement');
    await page.locator('#ws-password2').fill('essai-chiffrement');
    await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
    await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace connexions');
    const { id: projectId } = await appelPont<{ id: string }>(page, 'projects.create', { name: 'Refonte', methodKey: 'builtin.simple' });

    // Un fichier déjà synchronisé, surveillé.
    const file = join(box.root, 'suivi.csv');
    await appelPont(page, 'items.create', { projectId, typeKey: 'action', title: 'Relire le dossier' });
    const c = await appelPont<ConnectorSummary>(page, 'connectors.create', { projectId, kind: 'spreadsheet', label: 'Suivi partagé', filePath: file, spreadsheet: { typeKey: 'action', idColumn: 'Référence', fields: [{ target: 'title', column: 'Titre', master: 'project' }] } });
    const a = await appelPont<ConnectorAnalysis>(page, 'connectors.analyse', { id: c.id });
    await appelPont(page, 'connectors.apply', { id: c.id, fingerprint: a.fingerprint });
    await appelPont(page, 'connectors.healthWatch', { family: 'connection', id: c.id, watch: true });

    await ensureTestVault(page);
    const server = { host: '127.0.0.1', security: 'none', username: mail.user };
    const m = await appelPont<MailAccount>(page, 'connectors.mailCreate', { projectId, label: 'Boîte du projet', imap: { ...server, port: mail.imapPort, mailbox: 'INBOX' }, smtp: { ...server, port: mail.smtpPort, from: 'alice@exemple.test' } });

    await rubrique(page, 'Connecteurs');
    const health = page.getByTestId('connections-health');
    // Ouvert de lui-même : un mot de passe manque.
    await expect(health).toHaveAttribute('open', '');
    const box1 = health.locator('[data-health="Boîte du projet"]');
    await expect(box1).toContainText('Saisissez le mot de passe de la messagerie.');
    await appelPont(page, 'connectors.mailSetSecret', { id: m.id, secret: 'faux' });
    await box1.getByRole('button', { name: 'Vérifier « Boîte du projet »' }).click();
    await expect(box1).toHaveAttribute('data-health-state', 'failed');
    await expect(box1).toContainText('Vérifiez le mot de passe ou le jeton');
    await shot(page, 'connexions-sante');

    await appelPont(page, 'connectors.mailSetSecret', { id: m.id, secret: mail.password });
    const card = page.locator('[data-mail-account="Boîte du projet"]');
    await expect(card).toContainText('Envoyez-vous un courriel de test');
    await card.getByRole('button', { name: 'M’envoyer un courriel de test' }).click();
    await expect(card).toContainText('Courriel de test envoyé à alice@exemple.test.');
    expect(mail.received).toHaveLength(1);
    await expect(box1).toHaveAttribute('data-health-state', 'ok');

    // Changé par quelqu'un d'autre, application fermée : relu une demi-minute après l'ouverture suivante.
    await app.close();
    writeFileSync(file, readFileSync(file, 'utf8').replace('Relire le dossier', 'Relire tout le dossier'));
    ({ app, page } = await launch(box));
    await page.locator('[data-workspace-key-prompt]').getByLabel('Mot de passe de l’Espace de travail').fill('essai-chiffrement');
    await page.getByRole('button', { name: 'Ouvrir l’Espace de travail' }).click();
    await rubrique(page, 'Connecteurs');
    const again = page.getByTestId('connections-health');
    // Le coffre de Windows s'ouvre avec la session ; ailleurs, son mot de passe est redemandé.
    await expect(again.locator('[data-health="Boîte du projet"]')).toHaveAttribute('data-health-state', process.platform === 'win32' ? 'ok' : 'locked');
    const line = again.locator('[data-health="Suivi partagé"]');
    await expect(line).toContainText('Le contenu a changé.', { timeout: 45_000 });
    await page.getByTestId('reminders-button').click();
    const changes = page.getByTestId('reminders-connections');
    await expect(changes).toContainText('Suivi partagé');
    await expect(page.getByTestId('reminders-breakdown')).toContainText('1 connexion qui a changé');
    await shot(page, 'connexions-avis');
    await changes.getByRole('button', { name: 'J’ai vu : Suivi partagé' }).click();
    await expect(changes).toHaveCount(0);
    await expect(line).not.toContainText('Le contenu a changé.');
  } finally {
    await app.close();
    await mail.close();
  }
});
