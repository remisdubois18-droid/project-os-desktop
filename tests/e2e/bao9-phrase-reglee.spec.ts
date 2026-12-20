/**
 * BAO-9, relance D-264/D-265, étape R-2 (UC-25, UC-32, UC-39) — phrase d'envoi du compte rendu réglée par l'espace (page
 * « Connecteurs ») et par le projet (onglet « Communications »), dans l'application assemblée, puis préremplie dans les
 * **deux panneaux** de la réunion : « Envoyer le compte rendu (messagerie du projet) » contre le serveur SMTP simulé et
 * « Outlook » contre le faux service Microsoft 365 (lu sans le modifier). Aucun compte réel.
 *
 * Parcours : variable hors liste refusée avec la phrase, avant tout appel ; phrase de l'espace enregistrée ; l'onglet du
 * projet la montre comme phrase employée ; phrase du projet enregistrée ; les deux panneaux en sont préremplis aux vraies
 * valeurs ; « Ne rien joindre » (Outlook) : variante du produit sans pièce jointe (m-c) ; envoi par la messagerie du projet
 * du texte prérempli, reçu tel quel ; « Revenir à la phrase de l'espace » : les panneaux reprennent celle de l'espace ;
 * relance 1 (m4) : une phrase réglée ailleurs pendant une modification garde le brouillon et propose de reprendre la reçue.
 * Envoi en page web (demande D8 : l'export Word n'est pas reproductible d'une seconde à l'autre).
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
import { autresGestes } from './helpers/autres-gestes';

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

async function awayFromMinuteEnd(): Promise<void> {
  const seconds = new Date().getSeconds();
  if (seconds >= 45) await new Promise((r) => setTimeout(r, (61 - seconds) * 1000));
}

async function connectM365(app: ElectronApplication, page: Page, sim: SimulatedM365) {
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

const ESPACE = 'Madame, Monsieur,\n\nLe compte rendu[ de « {{reunion}} »] est joint.\n\nL’équipe {{projet}}';
const PROJET = 'Bonjour à l’équipe {{projet}},\n\nVoici le compte rendu[ « {{reunion}} »][ ({{version_compte_rendu}})].';
const SANS_PIECE = 'Bonjour,\n\nLe compte rendu de la réunion « Comité 3 » est disponible dans le projet P-12 — Refonte.\n\nBonne lecture.';

/** Audit du 18/12/2026 (C3, REG-05) : déplie « Modifier la phrase » s'il est replié. */
async function ouvrirChamp(reglage: Locator): Promise<void> {
  const bloc = reglage.locator('details.send-mail-phrase-edit');
  if ((await bloc.getAttribute('open')) === null) await bloc.locator('summary').first().click();
}

test('phrase réglée par l’espace puis par le projet : refus de la liste fermée, deux panneaux préremplis, envoi, retour à l’espace', async () => {
  const mail = await startSimulatedMail();
  const sim = await startSimulatedM365();
  const s = sandbox();
  const { app, page } = await launch(s);
  try {
    await page.getByLabel('Nom de l’espace').fill('Espace phrase réglée');
    await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Phrase reglee'));
    await page.getByLabel('Votre nom').fill('Camille Essai');
    await page.locator('#ws-password').fill('essai-chiffrement');
    await page.locator('#ws-password2').fill('essai-chiffrement');
    await page.locator('#ws-remember').check();
    await page.getByRole('button', { name: 'Créer l’espace' }).click();
    await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace phrase réglée');
    await ensureTestVault(page);
    const project = await api<{ id: string }>(page, 'projects.create', { name: 'Refonte', code: 'P-12', methodKey: 'builtin.simple' });
    const { meeting } = await api<{ meeting: { id: string } }>(page, 'meetings.schedule', { projectId: project.id, title: 'Comité 3', date: isoToday() });
    await api(page, 'meetings.generateMinutes', { meetingId: meeting.id });
    await api(page, 'meetings.publishMinutes', { meetingId: meeting.id });
    const published = (await api<{ minutesVersions: { publishedAt: string }[] }>(page, 'meetings.get', { meetingId: meeting.id })).minutesVersions[0]!.publishedAt;
    const d = new Date(published);
    const day = `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
    const account = await api<{ id: string }>(page, 'connectors.mailCreate', {
      projectId: project.id,
      label: 'Boîte du projet',
      imap: { host: '127.0.0.1', port: mail.imapPort, security: 'none', username: mail.user, mailbox: 'INBOX' },
      smtp: { host: '127.0.0.1', port: mail.smtpPort, security: 'none', username: mail.user, from: 'projet@exemple.test' },
    });
    await api(page, 'connectors.mailSetSecret', { id: account.id, secret: mail.password });

    // 1. Page « Connecteurs » : phrase de l'espace. Variable hors liste refusée avant tout appel ; puis phrase enregistrée.
    await rubrique(page, 'Connecteurs');
    await connectM365(app, page, sim);
    await autresGestes(page, 'Texte d’envoi des comptes rendus');
    const ws = page.locator('[data-mailsend-phrase="workspace"]');
    await expect(ws.getByRole('heading', { name: 'Phrase d’envoi du compte rendu (espace)' })).toBeVisible();
    await expect(ws).toContainText('les crochets qui entourent une variable ne sont jamais envoyés');
    await expect(ws.locator('[data-mailsend-phrase-source="product"]')).toBeVisible();
    // Audit du 18/12/2026 (C3, REG-05) : le champ est replié sous « Modifier la phrase ».
    await ouvrirChamp(ws);
    const wsField = ws.getByLabel('Phrase', { exact: true });
    await wsField.fill('Retards : {{retards}}');
    await expect(ws.locator('[data-mailsend-phrase-block]')).toHaveText(
      'Variable non permise dans la phrase d’envoi : {{retards}}. Variables permises : projet, réunion, version du compte rendu, date.',
    );
    await expect(ws.getByRole('button', { name: 'Régler pour l’espace' })).toBeDisabled();
    await wsField.fill(ESPACE);
    await ws.getByRole('button', { name: 'Régler pour l’espace' }).click();
    await expect(ws.locator('[data-mailsend-phrase-saved]')).toHaveText('Phrase enregistrée.');
    await expect(ws.locator('[data-mailsend-phrase-source="workspace"]')).toBeVisible();
    await expect(ws.getByRole('button', { name: 'Revenir à la phrase du produit' })).toBeVisible();
    await shot(page, 'bao9-05-phrase-espace', { hideNotifications: true });

    // 2. Onglet « Communications » du projet : la phrase de l'espace est celle employée ; phrase du projet enregistrée.
    await ouvrirProjet(page, 'Refonte');
    await ongletProjet(page, 'Communications', { exact: true });
    const pj = page.locator('[data-mailsend-phrase="project"]');
    await expect(pj.locator('[data-mailsend-phrase-source="workspace"]')).toBeVisible();
    await ouvrirChamp(pj);
    await expect(pj.getByLabel('Phrase', { exact: true })).toHaveValue(ESPACE);
    await pj.getByLabel('Phrase', { exact: true }).fill(PROJET);
    await pj.getByRole('button', { name: 'Régler pour ce projet' }).click();
    await expect(pj.locator('[data-mailsend-phrase-saved]')).toHaveText('Phrase enregistrée.');
    await expect(pj.locator('[data-mailsend-phrase-source="project"]')).toBeVisible();
    await shot(page, 'bao9-06-phrase-projet', { hideNotifications: true });

    // 3. Écran de la réunion : les deux panneaux sont préremplis de la phrase du projet, aux vraies valeurs.
    const fromProject = `Bonjour à l’équipe P-12 — Refonte,\n\nVoici le compte rendu « Comité 3 » (version 1 publiée le ${day}).`;
    const openMeeting = async () => {
      await ongletProjet(page, 'Réunions', { exact: true });
      await page.locator('.meetings-row[data-item-ref="R-1"]').click();
      await expect(page.locator('.meetings-meeting[data-meeting-ref="R-1"]')).toBeVisible();
    };
    await openMeeting();
    const smtpPanel = page.locator('[data-mailsend-meeting]');
    const outlook = page.locator('[data-m365-meeting] [data-m365-mail]');
    await expect(smtpPanel.getByLabel('Texte', { exact: true })).toHaveValue(fromProject);
    await expect(outlook.getByLabel('Texte', { exact: true })).toHaveValue(fromProject);
    // Rien de joint (Outlook) : la variante du produit sans pièce jointe, même avec une phrase réglée (m-c).
    await outlook.getByLabel('Compte rendu à joindre').selectOption({ label: 'Ne rien joindre' });
    await expect(outlook.getByLabel('Texte', { exact: true })).toHaveValue(SANS_PIECE);
    expect(mail.smtpLog).toEqual([]);
    expect(sim.mails).toHaveLength(0);

    // 4. Envoi par la messagerie du projet du texte prérempli, non modifié : reçu tel quel.
    await smtpPanel.getByLabel('Destinataires').fill('alice@exemple.test');
    await smtpPanel.getByLabel('Format de la pièce jointe').selectOption('html');
    await awayFromMinuteEnd();
    await smtpPanel.getByRole('button', { name: 'Voir le message exact' }).click();
    const preview = smtpPanel.getByLabel('Message exact');
    await expect(preview.locator('[data-send-mail-readable] pre')).toContainText('Bonjour à l’équipe P-12 — Refonte');
    expect(mail.smtpLog).toEqual([]);
    await preview.getByLabel('J’accepte que ce message et sa pièce jointe soient envoyés à ces destinataires.').check();
    await preview.getByRole('button', { name: 'Envoyer', exact: true }).click();
    await expect(smtpPanel.locator('[data-send-mail-sent]')).toContainText('envoyé avec la pièce jointe CR-R-1-v1.html');
    expect(mail.received).toHaveLength(1);
    expect(readableMessage(mail.received[0]!.data).body).toBe(fromProject);

    // 5. « Revenir à la phrase de l'espace » : les deux panneaux reprennent la phrase de l'espace.
    await ongletProjet(page, 'Communications', { exact: true });
    await ouvrirChamp(pj);
    await pj.getByRole('button', { name: 'Revenir à la phrase de l’espace' }).click();
    await expect(pj.locator('[data-mailsend-phrase-saved]')).toHaveText('Réglage retiré.');
    await expect(pj.locator('[data-mailsend-phrase-source="workspace"]')).toBeVisible();
    await openMeeting();
    const fromSpace = 'Madame, Monsieur,\n\nLe compte rendu de « Comité 3 » est joint.\n\nL’équipe P-12 — Refonte';
    await expect(smtpPanel.getByLabel('Texte', { exact: true })).toHaveValue(fromSpace);
    await expect(outlook.getByLabel('Texte', { exact: true })).toHaveValue(fromSpace);
    expect(sim.mails).toHaveLength(0);

    // 6. Relance 1 (m4) : une phrase réglée ailleurs pendant une modification n'efface pas le brouillon ; l'écran le dit et
    //    propose de reprendre la version reçue. (Réglée ici par l'API, hors de ce formulaire, comme une phrase reçue.)
    await ongletProjet(page, 'Communications', { exact: true });
    await ouvrirChamp(pj);
    const pjField = pj.getByLabel('Phrase', { exact: true });
    await pjField.fill('Mon brouillon : {{reunion}}');
    const current = await api<{ project: { rev: number } }>(page, 'mailsend.phrase', { projectId: project.id });
    await api(page, 'mailsend.setProjectPhrase', { projectId: project.id, body: 'Reçue d’ailleurs : {{reunion}}', rev: current.project.rev });
    await expect(pj.locator('[data-mailsend-phrase-newer]')).toContainText('Une version plus récente de cette phrase est arrivée');
    await expect(pj.locator('[data-mailsend-phrase-source="project"]')).toBeVisible();
    await expect(pjField).toHaveValue('Mon brouillon : {{reunion}}');
    await pj.getByRole('button', { name: 'Reprendre la version reçue' }).click();
    await expect(pjField).toHaveValue('Reçue d’ailleurs : {{reunion}}');
    await expect(pj.locator('[data-mailsend-phrase-newer]')).toHaveCount(0);
  } finally {
    await app.close();
    await mail.close();
    await sim.close();
  }
});
