/**
 * BAO-9, relance D-264/D-265, étape R-1 (UC-25, UC-32, UC-39) — texte du message prérempli d'une phrase type, modifiable,
 * dans l'application assemblée : panneau « Envoyer le compte rendu (messagerie du projet) » contre le serveur SMTP simulé
 * local (`tests/helpers/simulated/mail-server.ts`), puis panneau « Outlook » contre le faux service Microsoft 365
 * (`tests/fixtures/conn-m365/simulated-m365.ts`, lu sans le modifier). Aucun compte réel.
 *
 * Parcours : phrase visible aux vraies valeurs (projet et code, titre de la réunion, dernière version publiée) ; une
 * autre version choisie re-rend la phrase ; texte modifié, puis autre version : le texte est gardé ; « Reprendre la
 * phrase type » le rétablit ; texte modifié, aperçu exact, accord, envoi : le serveur reçoit le texte modifié. Rien ne
 * part au remplissage. Outlook : même phrase ; « Ne rien joindre » donne la variante sans pièce jointe, envoyée telle
 * quelle. Envois en page web (demande D8 de la fiche : l'export Word n'est pas reproductible d'une seconde à l'autre).
 */
import { expect, test, type ElectronApplication, type Locator, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { readableMessage } from '../../src/core/connectors/send-choice';
import { startSimulatedM365, type SimulatedM365 } from '../fixtures/conn-m365/simulated-m365';
import { startSimulatedMail } from '../helpers/simulated/mail-server';
import { ensureTestVault, isoToday, launch, sandbox, shot } from './app';
import { ongletProjet } from './helpers/onglets-projet';
import { stubBrowser } from './helpers/navigateur-m365';
import { ouvrirProjet, rubrique } from './helpers/espaces';
import { nouvelleConnexion } from './helpers/connecteurs';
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

/** Projet « P-12 — Refonte », réunion R-1 « Comité 3 », deux versions publiées du compte rendu (par l'API). */
async function projectWithTwoVersions(page: Page) {
  const project = await api<{ id: string }>(page, 'projects.create', { name: 'Refonte', code: 'P-12', methodKey: 'builtin.simple' });
  const { meeting } = await api<{ meeting: { id: string } }>(page, 'meetings.schedule', { projectId: project.id, title: 'Comité 3', date: isoToday() });
  await api(page, 'meetings.generateMinutes', { meetingId: meeting.id });
  await api(page, 'meetings.publishMinutes', { meetingId: meeting.id });
  await api(page, 'meetings.updateNotes', { meetingId: meeting.id, generalNotes: 'Note ajoutée après le comité.' });
  await api(page, 'meetings.generateMinutes', { meetingId: meeting.id });
  await api(page, 'meetings.publishMinutes', { meetingId: meeting.id, reason: 'Note ajoutée.' });
  const detail = await api<{ minutesVersions: { version: number; publishedAt: string }[] }>(page, 'meetings.get', { meetingId: meeting.id });
  expect(detail.minutesVersions.map((v) => v.version).sort()).toEqual([1, 2]);
  const dayOf = (n: number) => {
    // Jour local de publication, celui de la liste des versions (relecture de R-1, m1), pas celui du temps universel.
    const d = new Date(detail.minutesVersions.find((v) => v.version === n)!.publishedAt);
    return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
  };
  return { project, meeting, dayOf };
}

async function openMeeting(page: Page) {
  await ouvrirProjet(page, 'Refonte');
  await ongletProjet(page, 'Réunions', { exact: true });
  await page.locator('.meetings-row[data-item-ref="R-1"]').click();
  await deplierOutilsReunion(page); // NOV-06 (audit du 21/12) : outils de la réunion repliés hors de la Tenue
  await expect(page.locator('.meetings-meeting[data-meeting-ref="R-1"]')).toBeVisible();
}

const phraseWith = (version: number, day: string) =>
  `Bonjour,\n\nVous trouverez ci-joint le compte rendu de la réunion « Comité 3 » (version ${version} publiée le ${day}), projet P-12 — Refonte.\n\nBonne lecture.`;
const PHRASE_SANS_PIECE = 'Bonjour,\n\nLe compte rendu de la réunion « Comité 3 » est disponible dans le projet P-12 — Refonte.\n\nBonne lecture.';

/** Les gestes de la phrase, communs aux deux panneaux : suit la version tant que non touchée, gardée une fois modifiée, rétablie. */
async function phraseFollowsThenStays(box: Locator, dayOf: (n: number) => string) {
  const text = box.getByLabel('Texte', { exact: true });
  await expect(text).toHaveValue(phraseWith(2, dayOf(2)));
  await expect(box.locator('[data-send-mail-phrase="type"]')).toContainText('Texte prérempli d’une phrase type, modifiable avant l’aperçu.');
  await expect(box.getByRole('button', { name: 'Reprendre la phrase type' })).toHaveCount(0);
  // Une autre version jointe : la phrase cite celle-là.
  await box.getByLabel('Compte rendu à joindre').selectOption('1');
  await expect(text).toHaveValue(phraseWith(1, dayOf(1)));
  // Texte modifié : il n'est plus remplacé, même quand la version change.
  await text.fill('Bonjour,\nvoici mon texte à moi.');
  await expect(box.locator('[data-send-mail-phrase="modifiee"]')).toBeVisible();
  await box.getByLabel('Compte rendu à joindre').selectOption('2');
  await expect(text).toHaveValue('Bonjour,\nvoici mon texte à moi.');
  // « Reprendre la phrase type » : la phrase de la version jointe revient, et elle suit de nouveau.
  await box.getByRole('button', { name: 'Reprendre la phrase type' }).click();
  await expect(text).toHaveValue(phraseWith(2, dayOf(2)));
  await expect(box.getByRole('button', { name: 'Reprendre la phrase type' })).toHaveCount(0);
}

test('phrase type préremplie et modifiable : messagerie du projet, du remplissage à l’envoi du texte modifié', async () => {
  const mail = await startSimulatedMail();
  const s = sandbox();
  const { app, page } = await launch(s);
  try {
    await createSpace(page, join(s.workspaces, 'Phrase type'), 'Espace phrase type');
    const { project, dayOf } = await projectWithTwoVersions(page);
    const account = await api<{ id: string }>(page, 'connectors.mailCreate', {
      projectId: project.id,
      label: 'Boîte du projet',
      imap: { host: '127.0.0.1', port: mail.imapPort, security: 'none', username: mail.user, mailbox: 'INBOX' },
      smtp: { host: '127.0.0.1', port: mail.smtpPort, security: 'none', username: mail.user, from: 'projet@exemple.test' },
    });
    await api(page, 'connectors.mailSetSecret', { id: account.id, secret: mail.password });
    await openMeeting(page);
    const panel = page.locator('[data-mailsend-meeting]');
    await expect(panel.getByRole('heading', { name: 'Envoyer le compte rendu (messagerie du projet)' })).toBeVisible();

    await phraseFollowsThenStays(panel, dayOf);
    // Rien n'est parti au remplissage ni aux changements.
    expect(mail.smtpLog).toEqual([]);
    await shot(page, 'bao9-04-phrase-type-messagerie', { hideNotifications: true });

    // Texte modifié, aperçu exact, accord, envoi : le serveur reçoit le texte modifié, tel que l'aperçu le montrait.
    const text = panel.getByLabel('Texte', { exact: true });
    const mine = `${phraseWith(2, dayOf(2)).replace('Bonne lecture.', 'Bonne lecture, et à jeudi.')}`;
    await text.fill(mine);
    await panel.getByLabel('Destinataires').fill('alice@exemple.test');
    await panel.getByLabel('Format de la pièce jointe').selectOption('html');
    await awayFromMinuteEnd();
    await panel.getByRole('button', { name: 'Voir le message exact' }).click();
    const preview = panel.getByLabel('Message exact');
    await expect(preview.locator('[data-send-mail-readable] pre')).toContainText('Bonne lecture, et à jeudi.');
    expect(mail.smtpLog).toEqual([]);
    await preview.getByLabel('J’accepte que ce message et sa pièce jointe soient envoyés à ces destinataires.').check();
    await preview.getByRole('button', { name: 'Envoyer', exact: true }).click();
    await expect(panel.locator('[data-send-mail-sent]')).toContainText('envoyé avec la pièce jointe CR-R-1-v2.html');
    expect(mail.received).toHaveLength(1);
    expect(readableMessage(mail.received[0]!.data).body).toBe(mine);
    // Rien n'est gardé par l'écran : ni les adresses, ni le texte.
    const stored = await page.evaluate(() => JSON.stringify({ ...globalThis.localStorage }) + JSON.stringify({ ...globalThis.sessionStorage }));
    expect(stored).not.toContain('à jeudi');
    expect(stored).not.toContain('exemple.test');
  } finally {
    await app.close();
    await mail.close();
  }
});

/** Compte Microsoft 365 créé à l'écran (page « Connecteurs ») et connecté par l'adresse d'autorisation du faux service. */
async function addAndConnect(app: ElectronApplication, page: Page, sim: SimulatedM365) {
  await rubrique(page, 'Connecteurs');
  const panel = page.locator('[data-m365-panel]');
  await nouvelleConnexion(page, 'microsoft');
  await panel.getByLabel('Nom du compte').fill('Compte de Camille');
  await panel.getByLabel('Identifiant d’application (client)').fill(sim.clientId);
  await panel.getByLabel('Annuaire (locataire)').fill(sim.tenant);
  const addresses = panel.locator('details').filter({ hasText: 'Adresses (nuage national ou souverain)' });
  if ((await addresses.getAttribute('open')) === null) await addresses.locator('summary').click();
  await panel.getByLabel('Adresse de connexion', { exact: true }).fill(sim.authority);
  await panel.getByLabel('Adresse de Microsoft Graph').fill(sim.graph);
  await panel.getByRole('button', { name: 'Créer le compte' }).click();
  const card = panel.locator('[data-m365-account="Compte de Camille"]');
  // D-360 : depuis D-358, « Se connecter » pose « Ouvrir <hôte> ? » puis ouvre le navigateur du système ; sans remplaçant, la fenêtre
  // attend une réponse que personne ne donne et la connexion n'aboutit jamais.
  await stubBrowser(app);
  await card.getByRole('button', { name: 'Se connecter' }).click();
  const url = await card.getByLabel('Adresse de connexion à ouvrir dans le navigateur').inputValue();
  expect((await sim.approve(url)).status).toBe(200);
  await expect(card).toContainText('Connecté', { timeout: 15_000 });
}

test('phrase type préremplie et modifiable : Outlook, même phrase ; « Ne rien joindre » donne la variante sans pièce jointe', async () => {
  const sim = await startSimulatedM365();
  const s = sandbox();
  const { app, page } = await launch(s);
  try {
    await createSpace(page, join(s.workspaces, 'Phrase Outlook'), 'Espace phrase Outlook');
    const { dayOf } = await projectWithTwoVersions(page);
    await addAndConnect(app, page, sim);
    await openMeeting(page);
    const outlook = page.locator('[data-m365-meeting]');
    await expect(outlook.getByRole('heading', { name: 'Outlook' })).toBeVisible();
    const mail = outlook.locator('[data-m365-mail]');

    await phraseFollowsThenStays(mail, dayOf);
    // « Ne rien joindre » : la variante qui ne parle pas de pièce jointe.
    await mail.getByLabel('Compte rendu à joindre').selectOption({ label: 'Ne rien joindre' });
    await expect(mail.getByLabel('Texte', { exact: true })).toHaveValue(PHRASE_SANS_PIECE);
    expect(sim.mails).toHaveLength(0);

    await mail.getByLabel('Destinataires').fill('alice@exemple.test');
    await awayFromMinuteEnd();
    await mail.getByRole('button', { name: 'Voir le message exact' }).click();
    const plain = mail.getByLabel('Message exact');
    await expect(plain).toContainText('sans pièce jointe');
    await plain.getByLabel('J’accepte que ce message soit envoyé à ces destinataires depuis mon compte.').check();
    await plain.getByRole('button', { name: 'Envoyer', exact: true }).click();
    await expect(mail.getByRole('status').filter({ hasText: 'envoyé.' })).toBeVisible();
    expect(sim.mails).toHaveLength(1);
    expect(sim.mails[0]).not.toContain('multipart/mixed');
    expect(readableMessage(sim.mails[0]!).body).toBe(PHRASE_SANS_PIECE);
  } finally {
    await app.close();
    await sim.close();
  }
});
