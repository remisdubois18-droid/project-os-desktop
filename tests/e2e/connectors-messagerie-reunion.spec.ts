/**
 * Relecture de la version 2 (connecteurs-11 à 14) — messagerie du projet dans l'application assemblée, contre des serveurs
 * simulés de ce poste : invitation reprise des heures, du fuseau et du lieu de la réunion ; annulation d'issue inconnue dite et
 * renvoyable ; proposition datée au jour du poste ; compte retiré après confirmation. Les règles sont prouvées par
 * `tests/unit/connectors-messagerie-reunion.test.ts` et `tests/integration/connectors-messagerie-reunion.test.ts`.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import { unfoldIcs } from '../../src/core/connectors/ics';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { startSimulatedMail, type SimulatedMail } from '../helpers/simulated/mail-server';
import { ensureTestVault, launch, sandbox, shot } from './app';
import { deplierOutilsReunion } from './helpers/blocs-replies';
import { ouvrirProjet, rubrique } from './helpers/espaces';
import { ongletProjet } from './helpers/onglets-projet';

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

const AUTRE_FUSEAU = { start: '18:00', end: '19:30', timeZone: 'America/New_York' };
const ACCORD = 'J’accepte que ce message soit envoyé à ces destinataires.';

/** Espace, projet « Intranet », réunion R-1 fixée dans un autre fuseau que celui du poste et messagerie du projet reliée. */
async function withMeeting(run: (p: { page: Page; mail: SimulatedMail; projectId: string; meetingId: string; accountId: string }) => Promise<void>): Promise<void> {
  const mail = await startSimulatedMail();
  const s = sandbox();
  const { app, page } = await launch(s);
  try {
    await page.getByLabel('Nom de l’Espace de travail').fill('Espace messagerie');
    await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Messagerie'));
    await page.getByLabel('Votre nom').fill('Camille Essai');
    await page.locator('#ws-password').fill('essai-chiffrement');
    await page.locator('#ws-password2').fill('essai-chiffrement');
    await page.locator('#ws-remember').check();
    await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
    await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace messagerie');
    await ensureTestVault(page);
    const project = await api<{ id: string }>(page, 'projects.create', { name: 'Intranet', methodKey: 'builtin.simple' });
    const { meeting } = await api<{ meeting: { id: string } }>(page, 'meetings.schedule', { projectId: project.id, title: 'Appel à distance', date: '2030-12-30', hours: AUTRE_FUSEAU, fields: { lieu: 'Salle 3' }, modality: 'hybrid', accessLink: 'https://visio.exemple.test/abc' });
    const box = await api<{ id: string }>(page, 'connectors.mailCreate', {
      projectId: project.id,
      label: 'Boîte du projet',
      imap: { host: '127.0.0.1', port: mail.imapPort, security: 'none', username: mail.user, mailbox: 'INBOX' },
      smtp: { host: '127.0.0.1', port: mail.smtpPort, security: 'none', username: mail.user, from: 'projet@exemple.test' },
    });
    await api(page, 'connectors.mailSetSecret', { id: box.id, secret: mail.password });
    await run({ page, mail, projectId: project.id, meetingId: meeting.id, accountId: box.id });
  } finally {
    await app.close();
    await mail.close();
  }
}

async function openMeeting(page: Page) {
  await ouvrirProjet(page, 'Intranet');
  await ongletProjet(page, 'Réunions', { exact: true });
  await page.locator('.meetings-row[data-item-ref="R-1"]').click();
  await deplierOutilsReunion(page);
  return page.locator('[data-mailsend-invite]');
}

const calendar = (mail: SimulatedMail, i: number) => {
  const raw = mail.received[i]!.data;
  const at = raw.indexOf('Content-Type: text/calendar');
  return unfoldIcs(Buffer.from(raw.slice(raw.indexOf('\r\n\r\n', at) + 4).split('\r\n--')[0]!.replace(/\s+/g, ''), 'base64').toString('utf8'));
};

test('invitation : heures, fuseau et lieu de la réunion repris ; une saisie est gardée quand la réunion change', async () => {
  await withMeeting(async ({ page, mail, meetingId }) => {
    const panel = await openMeeting(page);
    await expect(panel.getByLabel('Date')).toHaveValue('2030-12-30');
    await expect(panel.getByLabel('Début')).toHaveValue('18:00');
    await expect(panel.getByLabel('Fin')).toHaveValue('19:30');
    await expect(panel).not.toContainText('n’a pas d’heure');
    await expect(panel).toContainText('Heures dans le fuseau de la réunion (America/New_York)');
    await expect(panel.getByLabel('Lieu')).toHaveValue('Salle 3 — https://visio.exemple.test/abc');

    // Sans saisie, l'horaire suit la réunion ; l'aperçu fait avant ne vaut plus.
    await panel.getByLabel('Invités').fill('alice@exemple.test');
    await panel.getByRole('button', { name: 'Voir l’invitation exacte' }).click();
    await expect(panel.locator('[data-send-mail-when]')).toHaveText('Le 30/12/2030, 18 h 00 – 19 h 30 (fuseau America/New_York)');
    await expect(panel.locator('[data-send-mail-place]')).toHaveText('Lieu : Salle 3 — https://visio.exemple.test/abc');
    await panel.getByLabel(ACCORD).check();
    await api(page, 'meetings.setAccess', { meetingId, hours: { ...AUTRE_FUSEAU, start: '17:00' } });
    await expect(panel.getByLabel('Début')).toHaveValue('17:00');
    await expect(panel.getByLabel('Message exact')).toHaveCount(0);

    // Saisie gardée, dans son fuseau, avec un avis et un retour possible.
    await panel.getByLabel('Début').fill('16:30');
    await api(page, 'meetings.setAccess', { meetingId, hours: { start: '09:00', end: '10:00', timeZone: 'Europe/Paris' } });
    const gap = panel.locator('[data-invitation-gap]');
    await expect(gap).toContainText('La réunion est prévue le 30/12/2030, 09 h 00 – 10 h 00 (fuseau Europe/Paris).');
    await expect(panel.getByLabel('Début')).toHaveValue('16:30');
    await expect(panel.getByLabel('Fin')).toHaveValue('19:30');
    await expect(panel).toContainText('America/New_York');
    await shot(page, 'messagerie-reunion-01-saisie-gardee', { hideNotifications: true });
    await gap.getByRole('button', { name: 'Reprendre l’horaire de la réunion' }).click();
    await expect(gap).toHaveCount(0);
    await expect(panel.getByLabel('Début')).toHaveValue('09:00');

    await panel.getByRole('button', { name: 'Voir l’invitation exacte' }).click();
    await panel.getByLabel(ACCORD).check();
    await panel.getByRole('button', { name: 'Envoyer', exact: true }).click();
    await expect(panel.locator('[data-send-mail-sent]')).toBeVisible();
    expect(calendar(mail, 0)).toContain('DTSTART;TZID=Europe/Paris:20301230T090000');
    expect(calendar(mail, 0)).toContain('DTEND;TZID=Europe/Paris:20301230T100000');
  });
});

test('annulation d’issue inconnue : dite, l’invité reste, l’annulation se renvoie', async () => {
  await withMeeting(async ({ page, mail, meetingId, accountId }) => {
    const invite = { id: accountId, to: ['ines@exemple.test'], subject: 'Appel à distance', body: 'Bonjour', meetingId, invitation: { start: '2030-12-30T18:00', end: '2030-12-30T19:30', timeZone: 'America/New_York' } };
    const shown = await api<{ fingerprint: string }>(page, 'connectors.mailPreviewSend', invite);
    await api(page, 'connectors.mailSend', { ...invite, fingerprint: shown.fingerprint, consent: true });
    const panel = await openMeeting(page);
    const guests = panel.locator('[data-mail-guests]');
    const cancel = async (button: string) => {
      await guests.getByRole('button', { name: button }).click();
      await guests.getByRole('button', { name: 'Voir l’annulation exacte' }).click();
      await guests.getByLabel(ACCORD).check();
      await guests.getByRole('button', { name: 'Envoyer', exact: true }).click();
    };
    mail.mode.cutAfterData = true;
    await cancel('Annuler l’invitation…');
    await expect(guests.getByRole('alert')).toContainText('Issue inconnue');
    await expect(guests.locator('[data-mail-guest="ines@exemple.test"]')).toContainText('Annulation : issue inconnue');
    await expect(guests.locator('[data-mail-uncertain]')).toContainText('ou renvoyez l’annulation');
    await expect(guests).not.toContainText('Annulation envoyée');
    await shot(page, 'messagerie-reunion-02-annulation-inconnue', { hideNotifications: true });
    await guests.getByRole('button', { name: 'Fermer' }).click();
    // Le renvoi s'ouvre sur les seules personnes au sort inconnu ; il attend la minute suivante (consent.ts), prouvé en intégration.
    await guests.getByRole('button', { name: 'Renvoyer l’annulation…' }).click();
    await expect(guests.getByRole('combobox')).toHaveValue(/.+/);
    await expect(guests.getByRole('combobox').locator('option:checked')).toHaveText('Annulation d’issue inconnue (1)');
  });
});

test('proposition née d’un message : jour du poste ; compte retiré après confirmation, usage dit', async () => {
  await withMeeting(async ({ page, mail, meetingId, accountId, projectId }) => {
    mail.inbox.push({ uid: 1, headers: 'From: Paul <paul@exemple.test>\r\nDate: Thu, 24 Dec 2026 12:30:00 +0000\r\nMessage-ID: <1@exemple.test>\r\nContent-Type: text/plain; charset=utf-8\r\n', body: 'Bonjour\r\n' });
    const invite = { id: accountId, to: ['ines@exemple.test'], subject: 'Appel à distance', body: 'Bonjour', meetingId, invitation: { start: '2030-12-30T18:00', end: '2030-12-30T19:30', timeZone: 'America/New_York' } };
    const shown = await api<{ fingerprint: string }>(page, 'connectors.mailPreviewSend', invite);
    await api(page, 'connectors.mailSend', { ...invite, fingerprint: shown.fingerprint, consent: true });

    await rubrique(page, 'Connecteurs');
    const section = page.getByRole('region', { name: 'Messagerie' });
    const card = section.locator('[data-mail-account="Boîte du projet"]');
    await card.getByRole('button', { name: 'Lire les derniers messages' }).click();
    await card.getByRole('button', { name: 'Proposer une action' }).click();
    await expect(card.getByRole('status')).toContainText('« (sans objet) » proposé comme action');
    const [proposal] = await api<{ sourceExcerpt: string }[]>(page, 'proposals.list', { projectId });
    expect(proposal!.sourceExcerpt).toContain('du 24/12/2026, objet « (sans objet) »');

    await card.getByRole('button', { name: 'Retirer…' }).click();
    const confirm = card.getByRole('group', { name: 'Retirer « Boîte du projet »' });
    await expect(confirm).toContainText('« Appel à distance »');
    await expect(confirm).toContainText('mot de passe');
    await shot(page, 'messagerie-reunion-03-retirer', { hideNotifications: true });
    await confirm.getByRole('button', { name: 'Garder' }).click();
    await expect(confirm).toHaveCount(0);
    await card.getByRole('button', { name: 'Retirer…' }).click();
    await confirm.getByRole('button', { name: 'Retirer le compte' }).click();
    await expect(section.getByRole('button', { name: 'Tester' })).toHaveCount(0);
    const [account] = await api<{ archivedAt: string | null; hasSecret: boolean }[]>(page, 'connectors.mailAccounts', {});
    expect(account).toMatchObject({ archivedAt: expect.any(String), hasSecret: false });
    // La trace de ses envois se lit encore.
    await section.getByText('Comptes retirés (1)').click();
    await expect(section.locator('[data-mail-account="Boîte du projet"]')).toContainText('Envois (1)');
  });
});
