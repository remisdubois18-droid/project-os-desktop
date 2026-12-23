/**
 * BAO-9, étape 1 (UC-39, UC-25, UC-32) — « Envoyer par courriel » depuis l'onglet « Communications », dans l'application
 * assemblée, contre des serveurs simulés locaux : SMTP (`tests/helpers/simulated/mail-server.ts`) et Microsoft 365
 * (`tests/fixtures/conn-m365/simulated-m365.ts`, lu sans le modifier). Aucun compte réel : ces parcours ne prouvent pas
 * un serveur de messagerie ni le service de Microsoft, seulement l'écran et le circuit du produit.
 *
 * Premier parcours (messagerie du projet) : sans compte, la boîte dit pourquoi et « Copier » marche comme avant ; avec
 * un compte SMTP, l'aperçu montre le message que le serveur reçoit octet pour octet ; sans case cochée, rien ne part ;
 * après accord, un seul message reçu ; la trace a les destinataires et l'objet, jamais le texte ; la boîte rouverte a un
 * champ des destinataires vide.
 *
 * Second parcours (Outlook) : communication « Compte rendu de réunion » qui cite une réunion publiée ; envoi sans pièce,
 * puis avec le compte rendu publié joint (Word).
 */
import { expect, test, type ElectronApplication, type Locator, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { startSimulatedMail } from '../helpers/simulated/mail-server';
import { startSimulatedM365, type SimulatedM365 } from '../fixtures/conn-m365/simulated-m365';
import { ensureTestVault, isoToday, launch, sandbox, shot } from './app';
import { ongletProjet } from './helpers/onglets-projet';
import { stubBrowser } from './helpers/navigateur-m365';
import { ouvrirProjet } from './helpers/espaces';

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

async function openCommunications(page: Page, projectName: string) {
  await ouvrirProjet(page, projectName);
  await ongletProjet(page, 'Communications');
}

/** Texte exact du message affiché dans l'aperçu (sans pièce jointe, la vue est le message lui-même). */
const shownMessage = (box: Locator) => box.getByLabel('Message exact').locator('[data-send-mail-exact]').evaluate((e) => e.textContent ?? '');

test('envoi par la messagerie du projet : sans compte, la boîte le dit ; aperçu exact, accord, un seul message reçu, trace sans le texte', async () => {
  const mail = await startSimulatedMail();
  const s = sandbox();
  const { app, page } = await launch(s);
  try {
    await createSpace(page, join(s.workspaces, 'Envoi'), 'Espace envoi');
    const project = await api<{ id: string }>(page, 'projects.create', { name: 'Intranet', methodKey: 'builtin.simple' });
    await api(page, 'communications.create', {
      projectId: project.id,
      title: 'Point du projet',
      subject: '{{projet}} — point du {{date}}',
      body: 'Bonjour,\n\nLe projet {{projet}} avance.\n\nCordialement,\n{{auteur}}',
    });
    await openCommunications(page, 'Intranet');
    await page.getByRole('button', { name: 'Point du projet' }).click();

    // 1. Aucun compte relié : la boîte dit pourquoi ; « Copier » est inchangé.
    await page.getByRole('button', { name: 'Envoyer par courriel' }).click();
    const none = page.locator('[data-send-mail="aucune-voie"]');
    await expect(none).toContainText('Aucune messagerie reliée à ce projet ni compte Outlook connecté : voyez la page Connecteurs.');
    await page.getByRole('button', { name: 'Copier', exact: true }).click();
    await expect(page.getByText('Copié au format « Texte brut »')).toBeVisible();
    await none.getByRole('button', { name: 'Fermer' }).click();
    await expect(none).toHaveCount(0);

    // 2. Compte SMTP du projet (relié par l'API : ce n'est pas l'objet du parcours).
    const account = await api<{ id: string }>(page, 'connectors.mailCreate', {
      projectId: project.id,
      label: 'Boîte du projet',
      imap: { host: '127.0.0.1', port: mail.imapPort, security: 'none', username: mail.user, mailbox: 'INBOX' },
      smtp: { host: '127.0.0.1', port: mail.smtpPort, security: 'none', username: mail.user, from: 'projet@exemple.test' },
    });
    await api(page, 'connectors.mailSetSecret', { id: account.id, secret: mail.password });

    await page.getByRole('button', { name: 'Envoyer par courriel' }).click();
    const box = page.locator('[data-send-mail="boite"]');
    await expect(box).toContainText('Envoi par : Messagerie du projet — Boîte du projet (projet@exemple.test)');
    await expect(box.getByRole('button', { name: 'Voir le message exact' })).toBeDisabled();
    await box.getByLabel('Destinataires').fill('alice@exemple.test, bruno@exemple.test');
    await awayFromMinuteEnd();
    await box.getByRole('button', { name: 'Voir le message exact' }).click();
    const preview = box.getByLabel('Message exact');
    await expect(preview).toContainText('2 destinataires : alice@exemple.test, bruno@exemple.test');
    await expect(preview.locator('[data-send-mail-exact]')).toContainText('Subject: =?UTF-8?B?');
    // Texte lu dans le message exact du serveur (encodé en base64), pas dans l'écran.
    await expect(preview.locator('[data-send-mail-readable]')).toContainText('Objet : Intranet — point du');
    await expect(preview.locator('[data-send-mail-readable] pre')).toContainText('Le projet Intranet avance.');
    // Relance 1 : accord coché, saisie changée puis remise à l'identique → ni l'aperçu ni l'accord ne reviennent.
    await preview.getByLabel('J’accepte que ce message soit envoyé à ces destinataires.').check();
    await box.getByLabel('Destinataires', { exact: true }).fill('alice@exemple.test');
    await expect(box.getByLabel('Message exact')).toHaveCount(0);
    await box.getByLabel('Destinataires', { exact: true }).fill('alice@exemple.test, bruno@exemple.test');
    await expect(box.getByRole('button', { name: 'Voir le message exact' })).toBeEnabled();
    await expect(box.getByLabel('Message exact')).toHaveCount(0);
    expect(mail.smtpLog).toEqual([]);
    await awayFromMinuteEnd();
    await box.getByRole('button', { name: 'Voir le message exact' }).click();
    await expect(preview.getByLabel('J’accepte que ce message soit envoyé à ces destinataires.')).not.toBeChecked();
    const shown = await shownMessage(box);
    // Sans case cochée : bouton désactivé, rien n'atteint le serveur d'envoi.
    await expect(preview.getByRole('button', { name: 'Envoyer', exact: true })).toBeDisabled();
    expect(mail.received).toHaveLength(0);
    expect(mail.smtpLog).toEqual([]);
    await shot(page, 'bao9-01-apercu-messagerie-projet', { hideNotifications: true });
    await preview.getByLabel('J’accepte que ce message soit envoyé à ces destinataires.').check();
    await preview.getByRole('button', { name: 'Envoyer', exact: true }).click();
    await expect(box.locator('[data-send-mail-sent]')).toContainText('Message « Intranet — point du');
    // Un seul message reçu, égal octet pour octet à l'aperçu montré.
    expect(mail.received).toHaveLength(1);
    expect(mail.received[0]!.to.sort()).toEqual(['alice@exemple.test', 'bruno@exemple.test']);
    expect(mail.received[0]!.data.replace(/\r\n$/, '')).toBe(shown.replace(/\r\n$/, ''));
    // Après l'envoi : plus d'aperçu, champ des destinataires vidé.
    await expect(box.getByLabel('Message exact')).toHaveCount(0);
    await expect(box.getByLabel('Destinataires')).toHaveValue('');

    // 3. Trace : destinataires et objet, jamais le texte.
    const traces = await api<{ recipients: string[]; subject: string; outcome: string }[]>(page, 'connectors.mailSends', { id: account.id });
    expect(traces).toHaveLength(1);
    expect(traces[0]).toMatchObject({ recipients: ['alice@exemple.test', 'bruno@exemple.test'], outcome: 'sent' });
    expect(traces[0]!.subject.startsWith('Intranet — point du')).toBe(true);
    expect(JSON.stringify(traces)).not.toContain('avance');

    // 4. Adresses jamais gardées par l'écran : saisies, boîte fermée puis rouverte, champ vide.
    await box.getByLabel('Destinataires').fill('chloe@exemple.test');
    await box.getByRole('button', { name: 'Fermer' }).click();
    await page.getByRole('button', { name: 'Envoyer par courriel' }).click();
    await expect(page.locator('[data-send-mail="boite"]').getByLabel('Destinataires')).toHaveValue('');
    const stored = await page.evaluate(() => JSON.stringify({ ...globalThis.localStorage }) + JSON.stringify({ ...globalThis.sessionStorage }));
    expect(stored).not.toContain('exemple.test');
    expect(mail.received).toHaveLength(1);
  } finally {
    await app.close();
    await mail.close();
  }
});

async function connectOutlook(app: ElectronApplication, page: Page, sim: SimulatedM365) {
  const a = await api<{ id: string }>(page, 'connectors.m365Create', { label: 'Compte de Camille', clientId: sim.clientId, tenant: sim.tenant, uses: { invitation: false, mail: true }, authority: sim.authority, graph: sim.graph });
  // D-360 : depuis D-358, « Se connecter » pose « Ouvrir <hôte> ? » puis ouvre le navigateur du système ; sans remplaçant, la fenêtre
  // attend une réponse que personne ne donne et la connexion n'aboutit jamais.
  await stubBrowser(app);
  const pending = await api<{ pending: { authorizationUrl: string } }>(page, 'connectors.m365Connect', { id: a.id });
  expect((await sim.approve(pending.pending.authorizationUrl)).status).toBe(200);
  await expect.poll(async () => (await api<{ id: string; state: string }[]>(page, 'connectors.m365Accounts', {})).find((x) => x.id === a.id)?.state, { timeout: 15_000 }).toBe('connected');
}

test('envoi par Outlook : communication de compte rendu, sans pièce puis avec le compte rendu publié joint', async () => {
  const sim = await startSimulatedM365();
  const s = sandbox();
  const { app, page } = await launch(s);
  try {
    await createSpace(page, join(s.workspaces, 'Outlook'), 'Espace Outlook');
    const project = await api<{ id: string }>(page, 'projects.create', { name: 'Intranet', methodKey: 'builtin.simple' });
    const { meeting } = await api<{ meeting: { id: string } }>(page, 'meetings.schedule', { projectId: project.id, title: 'Comité de suivi', date: isoToday() });
    await api(page, 'meetings.generateMinutes', { meetingId: meeting.id });
    await api(page, 'meetings.publishMinutes', { meetingId: meeting.id });
    await connectOutlook(app, page, sim);

    await openCommunications(page, 'Intranet');
    await page.getByLabel('Modèle standard').selectOption({ label: 'Compte rendu de réunion' });
    await page.getByRole('button', { name: 'Ajouter ce standard' }).click();
    await expect(page.getByLabel('Réunion du compte rendu')).toContainText('Comité de suivi');
    await expect(page.locator('[data-comm="a-completer"]')).toHaveCount(0);

    await page.getByRole('button', { name: 'Envoyer par courriel' }).click();
    const box = page.locator('[data-send-mail="boite"]');
    await expect(box).toContainText('Envoi par : Mon compte Outlook — camille.essai@exemple.test');
    const attach = box.getByLabel('Joindre le compte rendu publié de « Comité de suivi » (version 1)');
    await expect(attach).not.toBeChecked();

    // Sans pièce jointe.
    await box.getByLabel('Destinataires').fill('alice@exemple.test');
    await awayFromMinuteEnd();
    await box.getByRole('button', { name: 'Voir le message exact' }).click();
    const plain = box.getByLabel('Message exact');
    await expect(plain).toContainText('sans pièce jointe');
    const shown = await shownMessage(box);
    expect(sim.mails).toHaveLength(0);
    await plain.getByLabel('J’accepte que ce message soit envoyé à ces destinataires.').check();
    await plain.getByRole('button', { name: 'Envoyer', exact: true }).click();
    await expect(box.locator('[data-send-mail-sent]')).toContainText('envoyé.');
    expect(sim.mails).toHaveLength(1);
    expect(sim.mails[0]).not.toContain('multipart/mixed');
    expect(sim.mails[0]!.replace(/\r\n$/, '')).toBe(shown.replace(/\r\n$/, ''));

    // Avec le compte rendu publié joint (Word proposé d'abord ; l'envoi se fait ici en page web : l'export Word d'une même
    // version change d'octets avec l'heure, demande D8 de la fiche BAO-9, et un envoi Word fait plus de deux secondes
    // après son aperçu est refusé — c'était l'échec intermittent noté à la relance 1).
    await attach.check();
    await expect(box.getByLabel('Format de la pièce jointe')).toHaveValue('docx');
    await box.getByLabel('Format de la pièce jointe').selectOption('html');
    await box.getByLabel('Destinataires').fill('alice@exemple.test, bruno@exemple.test');
    await awayFromMinuteEnd();
    await box.getByRole('button', { name: 'Voir le message exact' }).click();
    const withPiece = box.getByLabel('Message exact');
    await expect(withPiece.locator('[data-send-mail-piece]')).toContainText(/Pièce jointe : CR-R-1-v1\.html — page web, version 1 du compte rendu publié/);
    await expect(withPiece.locator('[data-send-mail-exact]')).toContainText('[contenu de la pièce jointe, encodé en base64 : non affiché ici]');
    await expect(withPiece.getByRole('button', { name: 'Envoyer', exact: true })).toBeDisabled();
    await shot(page, 'bao9-02-apercu-outlook-piece-jointe', { hideNotifications: true });
    await withPiece.getByLabel('J’accepte que ce message et sa pièce jointe soient envoyés à ces destinataires.').check();
    await withPiece.getByRole('button', { name: 'Envoyer', exact: true }).click();
    await expect(box.locator('[data-send-mail-sent]')).toContainText('envoyé avec la pièce jointe CR-R-1-v1.html');
    expect(sim.mails).toHaveLength(2);
    expect(sim.mails[1]).toContain('Content-Type: multipart/mixed');
    expect(sim.mails[1]).toContain('Content-Disposition: attachment; filename="CR-R-1-v1.html"');

    // Traces du projet : rattachées à la réunion, pièce nommée pour le second envoi ; jamais le texte.
    const traces = await api<{ meetingId: string | null; attachment: { fileName: string } | null; recipients: string[] }[]>(page, 'connectors.m365Sends', { projectId: project.id });
    expect(traces).toHaveLength(2);
    expect(traces.every((t) => t.meetingId === meeting.id)).toBe(true);
    expect(traces.map((t) => t.attachment?.fileName ?? null).sort()).toEqual(['CR-R-1-v1.html', null]);
    expect(JSON.stringify(traces)).not.toContain('Veuillez trouver');
  } finally {
    await app.close();
    await sim.close();
  }
});
