/**
 * BAO-9, étape 2 (UC-32, UC-39) — compte rendu publié envoyé en pièce jointe par la **messagerie du projet** (SMTP), dans
 * l'application assemblée, contre le serveur SMTP simulé local (`tests/helpers/simulated/mail-server.ts`). Aucun compte
 * réel : ce parcours ne prouve pas un serveur de messagerie réel, seulement l'écran et le circuit du produit.
 *
 * Parcours : sans messagerie reliée, l'écran de la réunion n'a pas le panneau ; avec une messagerie et sans compte rendu
 * publié, le panneau le dit et ne propose aucun envoi ; compte rendu publié : aperçu exact en Word (pièce nommée, contenu
 * de la pièce masqué à l'affichage seulement), rien ne part sans la case cochée, puis, en page web (l'export Word n'est
 * pas reproductible d'une seconde à l'autre : demande D8 de la fiche), un seul message `multipart/mixed` reçu,
 * dont la vue affichée était celle de l'aperçu ; champ des destinataires vidé, rien gardé par l'écran. Puis, depuis
 * l'onglet « Communications », la communication qui cite la réunion joint le même compte rendu par la messagerie du projet.
 */
import { expect, test, type Locator, type Page } from '@playwright/test';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { mimeForDisplay } from '../../src/core/connectors/microsoft/mime';
import { startSimulatedMail } from '../helpers/simulated/mail-server';
import { ensureTestVault, isoToday, launch, sandbox, shot } from './app';
import { ongletProjet } from './helpers/onglets-projet';
import { ouvrirProjet } from './helpers/espaces';
import { deplierOutilsReunion } from './helpers/blocs-replies';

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

async function createSpace(page: Page, folder: string, name: string) {
  await page.getByLabel('Nom de l’Espace de travail').fill(name);
  await page.getByLabel('Dossier de l’Espace de travail').fill(folder);
  await page.getByLabel('Votre nom').fill('Camille Essai');
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText(name);
  await ensureTestVault(page);
}

/** Un accord ne vaut que dans la minute de son aperçu (règle du produit) : pas d'aperçu dans les 15 dernières secondes. */
async function awayFromMinuteEnd(): Promise<void> {
  const seconds = new Date().getSeconds();
  if (seconds >= 45) await new Promise((r) => setTimeout(r, (61 - seconds) * 1000));
}

async function openMeeting(page: Page, projectName: string) {
  await ouvrirProjet(page, projectName);
  await ongletProjet(page, 'Réunions', { exact: true });
  await page.locator('.meetings-row[data-item-ref="R-1"]').click();
  await deplierOutilsReunion(page); // NOV-06 (audit du 21/12) : outils de la réunion repliés hors de la Tenue
  await expect(page.locator('.meetings-meeting[data-meeting-ref="R-1"]')).toBeVisible();
}

const shownMessage = (box: Locator) => box.getByLabel('Message exact').locator('[data-send-mail-exact]').evaluate((e) => e.textContent ?? '');

/** Pièce d'un message `multipart/mixed` reçu : ses octets. */
function pieceOf(message: string): Buffer {
  const boundary = /^Content-Type: multipart\/mixed; boundary="([^"]+)"\r$/m.exec(message)![1]!;
  const part = message.split(`--${boundary}`)[2]!;
  return Buffer.from(part.slice(part.indexOf('\r\n\r\n') + 4).replace(/\s+/g, ''), 'base64');
}

test('compte rendu publié envoyé par la messagerie du projet : panneau de la réunion, aperçu exact, accord, pièce reçue ; puis depuis une communication', async () => {
  const mail = await startSimulatedMail();
  const s = sandbox();
  const { app, page } = await launch(s);
  try {
    await createSpace(page, join(s.workspaces, 'Compte rendu'), 'Espace compte rendu');
    const project = await api<{ id: string }>(page, 'projects.create', { name: 'Intranet', methodKey: 'builtin.simple' });
    const { meeting } = await api<{ meeting: { id: string } }>(page, 'meetings.schedule', { projectId: project.id, title: 'Comité de suivi', date: isoToday() });

    // 1. Aucune messagerie reliée au projet : l'écran de la réunion n'a pas le panneau (aucun bruit).
    await openMeeting(page, 'Intranet');
    await expect(page.locator('[data-mailsend-meeting]')).toHaveCount(0);

    // 2. Messagerie du projet reliée (par l'API : ce n'est pas l'objet du parcours) ; pas encore de compte rendu publié.
    const account = await api<{ id: string }>(page, 'connectors.mailCreate', {
      projectId: project.id,
      label: 'Boîte du projet',
      imap: { host: '127.0.0.1', port: mail.imapPort, security: 'none', username: mail.user, mailbox: 'INBOX' },
      smtp: { host: '127.0.0.1', port: mail.smtpPort, security: 'none', username: mail.user, from: 'projet@exemple.test' },
    });
    await api(page, 'connectors.mailSetSecret', { id: account.id, secret: mail.password });
    const panel = page.locator('[data-mailsend-meeting]');
    await expect(panel.getByRole('heading', { name: 'Envoyer le compte rendu (messagerie du projet)' })).toBeVisible();
    await expect(panel).toContainText('Envoi par : Messagerie du projet — Boîte du projet (projet@exemple.test)');
    await expect(panel.locator('[data-mailsend-minutes="none"]')).toContainText('Aucune version publiée du compte rendu. Publiez le compte rendu avant de l’envoyer : un brouillon ne se joint pas.');
    await expect(panel.getByRole('button', { name: 'Voir le message exact' })).toHaveCount(0);
    // Un brouillon ne suffit pas.
    await api(page, 'meetings.generateMinutes', { meetingId: meeting.id });
    await panel.getByRole('button', { name: 'Relire les versions publiées' }).click();
    await expect(panel.locator('[data-mailsend-minutes="none"]')).toBeVisible();
    await expect(panel.getByLabel('Destinataires')).toHaveCount(0);

    // 3. Compte rendu publié : le formulaire paraît, dernière version et Word choisis.
    await api(page, 'meetings.publishMinutes', { meetingId: meeting.id });
    await panel.getByRole('button', { name: 'Relire les versions publiées' }).click().catch(() => undefined);
    await expect(panel.getByLabel('Compte rendu à joindre')).toContainText('Version 1');
    await expect(panel.getByLabel('Format de la pièce jointe')).toHaveValue('docx');
    await expect(panel.getByLabel('Objet')).toHaveValue('Compte rendu — Comité de suivi');
    await expect(panel.getByRole('button', { name: 'Voir le message exact' })).toBeDisabled();
    await panel.getByLabel('Destinataires').fill('alice@exemple.test, bruno@exemple.test');
    await panel.getByLabel('Texte', { exact: true }).fill('Bonjour,\nveuillez trouver le compte rendu en pièce jointe.');
    await awayFromMinuteEnd();
    await panel.getByRole('button', { name: 'Voir le message exact' }).click();
    const preview = panel.getByLabel('Message exact');
    await expect(preview).toContainText('2 destinataires : alice@exemple.test, bruno@exemple.test');
    await expect(preview).toContainText('pièce jointe comprise');
    await expect(preview.locator('[data-send-mail-piece]')).toContainText(/Pièce jointe : CR-R-1-v1\.docx — document Word, version 1 du compte rendu publié, .* octets, empreinte SHA-256 [0-9a-f]{64}/);
    await expect(preview.locator('[data-send-mail-exact]')).toContainText('Content-Type: multipart/mixed');
    await expect(preview.locator('[data-send-mail-exact]')).toContainText('[contenu de la pièce jointe, encodé en base64 : non affiché ici]');
    await expect(preview.locator('[data-send-mail-readable] pre')).toContainText('veuillez trouver le compte rendu en pièce jointe.');
    // Sans case cochée : bouton désactivé, rien n'atteint le serveur d'envoi.
    await expect(preview.getByRole('button', { name: 'Envoyer', exact: true })).toBeDisabled();
    expect(mail.received).toHaveLength(0);
    expect(mail.smtpLog).toEqual([]);
    // Saisie changée après l'accord : ni l'aperçu ni l'accord ne restent.
    await preview.getByLabel('J’accepte que ce message et sa pièce jointe soient envoyés à ces destinataires.').check();
    await shot(page, 'bao9-03-compte-rendu-messagerie-projet', { hideNotifications: true });
    await panel.getByLabel('Format de la pièce jointe').selectOption('html');
    await expect(panel.getByLabel('Message exact')).toHaveCount(0);
    expect(mail.smtpLog).toEqual([]);
    // L'envoi se fait en page web : l'export Word d'une même version change d'octets avec l'heure (demande D8 de la
    // fiche), si bien qu'un envoi Word fait plus de deux secondes après son aperçu est refusé (« revoyez l’aperçu »).
    await awayFromMinuteEnd();
    await panel.getByRole('button', { name: 'Voir le message exact' }).click();
    await expect(preview.locator('[data-send-mail-piece]')).toContainText(/Pièce jointe : CR-R-1-v1\.html — page web, version 1 du compte rendu publié/);
    await expect(preview.getByLabel('J’accepte que ce message et sa pièce jointe soient envoyés à ces destinataires.')).not.toBeChecked();
    const shown = await shownMessage(panel);
    const pieceSha = /empreinte SHA-256 ([0-9a-f]{64})/.exec((await preview.locator('[data-send-mail-piece]').textContent()) ?? '')![1]!;
    await preview.getByLabel('J’accepte que ce message et sa pièce jointe soient envoyés à ces destinataires.').check();
    await preview.getByRole('button', { name: 'Envoyer', exact: true }).click();
    await expect(panel.locator('[data-send-mail-sent]')).toContainText('Message « Compte rendu — Comité de suivi » envoyé avec la pièce jointe CR-R-1-v1.html.');

    // 4. Un seul message reçu, `multipart/mixed` ; sa vue (pièce masquée) est celle que l'aperçu montrait ; la pièce
    //    reçue a l'empreinte annoncée par l'aperçu.
    expect(mail.received).toHaveLength(1);
    const received = mail.received[0]!;
    expect(received.to.sort()).toEqual(['alice@exemple.test', 'bruno@exemple.test']);
    expect(received.data).toContain('Content-Type: multipart/mixed');
    expect(received.data).toContain('Content-Disposition: attachment; filename="CR-R-1-v1.html"');
    expect(mimeForDisplay(received.data).replace(/\r\n$/, '')).toBe(shown.replace(/\r\n$/, ''));
    const piece = pieceOf(received.data);
    expect(piece.toString('utf8')).toContain('Comité de suivi');
    expect(createHash('sha256').update(piece).digest('hex')).toBe(pieceSha);
    // Après l'envoi : plus d'aperçu, destinataires vidés, rien gardé par l'écran.
    await expect(panel.getByLabel('Message exact')).toHaveCount(0);
    await expect(panel.getByLabel('Destinataires')).toHaveValue('');
    const stored = await page.evaluate(() => JSON.stringify({ ...globalThis.localStorage }) + JSON.stringify({ ...globalThis.sessionStorage }));
    expect(stored).not.toContain('exemple.test');
    // Trace : destinataires et objet, jamais le texte.
    const traces = await api<{ recipients: string[]; subject: string; outcome: string }[]>(page, 'connectors.mailSends', { id: account.id });
    expect(traces).toHaveLength(1);
    expect(traces[0]).toMatchObject({ recipients: ['alice@exemple.test', 'bruno@exemple.test'], subject: 'Compte rendu — Comité de suivi', outcome: 'sent' });
    expect(JSON.stringify(traces)).not.toContain('veuillez trouver');

    // 5. Depuis l'onglet « Communications » : la communication qui cite la réunion joint le compte rendu par la messagerie du projet.
    await ongletProjet(page, 'Communications');
    await page.getByLabel('Modèle standard').selectOption({ label: 'Compte rendu de réunion' });
    await page.getByRole('button', { name: 'Ajouter ce standard' }).click();
    await expect(page.getByLabel('Réunion du compte rendu')).toContainText('Comité de suivi');
    await page.getByRole('button', { name: 'Envoyer par courriel' }).click();
    const box = page.locator('[data-send-mail="boite"]');
    await expect(box).toContainText('Envoi par : Messagerie du projet — Boîte du projet (projet@exemple.test)');
    const attach = box.getByLabel('Joindre le compte rendu publié de « Comité de suivi » (version 1)');
    await expect(attach).not.toBeChecked();
    await attach.check();
    await box.getByLabel('Format de la pièce jointe').selectOption('html');
    await box.getByLabel('Destinataires').fill('chloe@exemple.test');
    await awayFromMinuteEnd();
    await box.getByRole('button', { name: 'Voir le message exact' }).click();
    const withPiece = box.getByLabel('Message exact');
    await expect(withPiece.locator('[data-send-mail-piece]')).toContainText(/Pièce jointe : CR-R-1-v1\.html — page web, version 1 du compte rendu publié/);
    await expect(withPiece.getByRole('button', { name: 'Envoyer', exact: true })).toBeDisabled();
    expect(mail.received).toHaveLength(1);
    await withPiece.getByLabel('J’accepte que ce message et sa pièce jointe soient envoyés à ces destinataires.').check();
    await withPiece.getByRole('button', { name: 'Envoyer', exact: true }).click();
    await expect(box.locator('[data-send-mail-sent]')).toContainText('envoyé avec la pièce jointe CR-R-1-v1.html');
    expect(mail.received).toHaveLength(2);
    expect(mail.received[1]!.to).toEqual(['chloe@exemple.test']);
    expect(mail.received[1]!.data).toContain('Content-Disposition: attachment; filename="CR-R-1-v1.html"');
    expect(pieceOf(mail.received[1]!.data).toString('utf8')).toContain('Comité de suivi');
  } finally {
    await app.close();
    await mail.close();
  }
});
