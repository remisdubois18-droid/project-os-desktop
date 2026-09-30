/**
 * Chantier M, mission 4 (b) — section « Messagerie » de la page « Connecteurs » dans l'application assemblée, contre
 * des serveurs IMAP/SMTP simulés locaux : compte créé depuis l'écran (lecture seule annoncée) ; sans coffre du poste
 * (Linux sans trousseau), le mot de passe est refusé, jamais écrit en clair, et le test le dit ; aucune commande n'atteint
 * les serveurs. La lecture, les propositions et l'envoi sont prouvés par `tests/integration/connectors-mail.test.ts`.
 */
import { expect, test } from '@playwright/test';
import { join } from 'node:path';
import { startSimulatedMail } from '../helpers/simulated/mail-server';
import { launch, sandbox, shot } from './app';

test('messagerie : compte créé depuis l’écran ; sans coffre, mot de passe refusé et rien n’est lu ni envoyé', async () => {
  const mail = await startSimulatedMail();
  const s = sandbox();
  const { app, page } = await launch(s);
  try {
    await page.getByLabel('Nom de l’espace').fill('Espace messagerie');
    await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Espace messagerie'));
    await page.getByLabel('Votre nom').fill('Camille Test');
    await page.getByRole('button', { name: 'Créer l’espace' }).click();
    await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace messagerie');
    await page.evaluate(async () => {
      const bridge = (globalThis as unknown as { projectOs: { invoke: (m: string, p: unknown) => Promise<{ ok: boolean }> } }).projectOs;
      await bridge.invoke('projects.create', { name: 'Refonte intranet', methodKey: 'builtin.simple' });
    });
    await page.getByRole('navigation', { name: 'Navigation de l’espace' }).getByRole('button', { name: 'Connecteurs', exact: true }).click();
    const section = page.getByRole('region', { name: 'Messagerie' });
    await expect(section).toContainText('Aucun compte de messagerie');
    await section.getByRole('button', { name: 'Nouveau compte de messagerie' }).click();
    await section.getByLabel('Nom du compte').fill('Boîte du projet');
    await section.getByLabel('Serveur IMAP').fill('127.0.0.1');
    await section.getByLabel('Port IMAP').fill(String(mail.imapPort));
    await section.getByLabel('Sécurité IMAP').selectOption('none');
    await section.getByLabel('Identifiant').fill(mail.user);
    await section.getByRole('button', { name: 'Créer le compte' }).click();
    const card = section.locator('[data-mail-account="Boîte du projet"]');
    await expect(card).toContainText('boîte « INBOX » en lecture seule');
    await expect(card).toContainText('Mot de passe à saisir');
    await card.getByLabel('Mot de passe (d’application)').fill(mail.password);
    await card.getByRole('button', { name: 'Enregistrer dans le coffre' }).click();
    await expect(card.getByRole('alert')).toContainText('chiffrement des secrets n’est pas disponible');
    await card.getByRole('button', { name: 'Tester' }).click();
    await expect(card.locator('[data-mail-test="non"]')).toContainText('Aucun mot de passe enregistré');
    await shot(page, 'm09-messagerie');
    expect(mail.imapLog).toEqual([]);
    expect(mail.smtpLog).toEqual([]);
  } finally {
    await app.close();
    await mail.close();
  }
});
