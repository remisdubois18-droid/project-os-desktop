/**
 * Chantier M, mission 4 (b) — section « Messagerie » de la page « Connecteurs » dans l'application assemblée, contre
 * des serveurs IMAP/SMTP simulés locaux : compte créé depuis l'écran (lecture seule annoncée). Le mot de passe n'est
 * jamais écrit en clair : sans coffre sur le poste (Linux sans trousseau), l'enregistrement ouvre « Créer le coffre à
 * mots de passe » (création paresseuse, US-045, D-340) et la demande reprend d'elle-même une fois le coffre créé ; avec
 * coffre (Windows), il est enregistré directement. Dans les deux cas, le test joint le seul serveur IMAP simulé local
 * (boîte ouverte en lecture seule, aucun message lu, rien vers SMTP). La lecture, les propositions et l'envoi sont
 * prouvés par `tests/integration/connectors-mail.test.ts`.
 */
import { expect, test } from '@playwright/test';
import { join } from 'node:path';
import { startSimulatedMail } from '../helpers/simulated/mail-server';
import { launch, sandbox, shot } from './app';
import { rubrique } from './helpers/espaces';
import { nouvelleConnexion } from './helpers/connecteurs';

test('messagerie : compte créé depuis l’écran ; mot de passe gardé dans le coffre (créé au besoin) ; rien n’est lu ni envoyé', async () => {
  const mail = await startSimulatedMail();
  const s = sandbox();
  const { app, page } = await launch(s);
  try {
    await page.getByLabel('Nom de l’Espace de travail').fill('Espace messagerie');
    await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Espace messagerie'));
    await page.getByLabel('Votre nom').fill('Camille Test');
    await page.locator('#ws-password').fill('essai-chiffrement');
    await page.locator('#ws-password2').fill('essai-chiffrement');
    await page.locator('#ws-remember').check();
    await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
    await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace messagerie');
    // Disponibilité du coffre lue par l'application (même coffre du poste que la messagerie) : connexion d'essai créée
    // désactivée, adresse locale, jamais contactée.
    const vaultAvailable = await page.evaluate(async () => {
      const bridge = (globalThis as unknown as { projectOs: { invoke: (m: string, p: unknown) => Promise<{ ok: boolean; data?: { vaultAvailable?: boolean } }> } }).projectOs;
      await bridge.invoke('projects.create', { name: 'Refonte intranet', methodKey: 'builtin.simple' });
      const r = await bridge.invoke('providers.create', { providerId: 'openai', baseUrl: 'http://127.0.0.1:9/v1', model: 'modele-simule-a' });
      return r.ok ? r.data?.vaultAvailable : undefined;
    });
    expect(typeof vaultAvailable).toBe('boolean');
    await rubrique(page, 'Connecteurs');
    const section = page.getByRole('region', { name: 'Messagerie' });
    await expect(section).toHaveCount(0);
    await nouvelleConnexion(page, 'messagerie');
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
    if (!vaultAvailable) {
      // Aucun coffre : rien n'est enregistré tant que la personne n'a pas créé le coffre (D-340) ; la demande est rejouée ensuite.
      const coffre = page.getByRole('dialog', { name: 'Créer le coffre à mots de passe' });
      await expect(coffre.getByTestId('vault-setup-intro')).toContainText('Pour garder ce mot de passe ou cette clé');
      await expect(card).toContainText('Mot de passe à saisir');
      expect(mail.imapLog).toEqual([]);
      await coffre.getByLabel(/^Mot de passe du coffre/).fill('coffre-messagerie-essai');
      await coffre.getByLabel('Confirmer le mot de passe du coffre').fill('coffre-messagerie-essai');
      await coffre.getByRole('button', { name: 'Créer le coffre' }).click();
      await expect(coffre).toBeHidden();
    }
    const saved = section.locator('[data-mail-account="Boîte du projet"]');
    await expect(saved).toContainText('Mot de passe enregistré');
    await expect(saved.getByRole('alert')).toHaveCount(0);
    await saved.getByRole('button', { name: 'Tester' }).click();
    await expect(saved.locator('[data-mail-test="oui"]')).toContainText('Boîte « INBOX » ouverte en lecture seule');
    await expect(saved.locator('[data-mail-test="non"]')).toHaveCount(0);
    await shot(page, 'm09-messagerie');
    // Seul le serveur IMAP simulé local est joint : boîte examinée, aucun message lu ; rien vers SMTP (pas d'envoi).
    // Comme dans le test d'intégration, imapflow peut envoyer INBOX en atome ou entre guillemets.
    expect(mail.imapLog).toContainEqual(expect.stringMatching(/^\S+ EXAMINE (?:"INBOX"|INBOX)$/));
    expect(mail.imapLog.some((l) => /^\S+ SELECT\b/i.test(l))).toBe(false);
    expect(mail.imapLog.some((l) => /FETCH/i.test(l))).toBe(false);
    // Le serveur simulé remplace le mot de passe reçu par « *** » dans son journal : la présence de « *** » prouve que
    // le mot de passe enregistré dans le coffre a bien été envoyé, et lui seul (MC33-M-6).
    expect(mail.imapLog.some((l) => /^\S+ LOGIN "[^"]+" "\*\*\*"$/.test(l))).toBe(true);
    expect(mail.smtpLog).toEqual([]);
  } finally {
    await app.close();
    await mail.close();
  }
});
