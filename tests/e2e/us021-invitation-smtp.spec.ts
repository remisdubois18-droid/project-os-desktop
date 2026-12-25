/**
 * Audit du 2026-12-11, INT-04, US-021, D-353 — invitation envoyée par la **messagerie du projet** (SMTP), dans l'application
 * assemblée, contre le serveur SMTP simulé local (`tests/helpers/simulated/mail-server.ts`). Aucun compte réel : ce parcours
 * ne prouve pas qu'Outlook affiche l'invitation, seulement l'écran et le circuit du produit.
 *
 * Parcours : panneau « Inviter par la messagerie du projet » de la réunion ; date, puis heures et lien repris de la réunion dès
 * qu'elle en a (reunions-5), heures ensuite changées par la personne ;
 * aperçu exact (`multipart/alternative` avec `text/calendar; method=REQUEST`), rien ne part sans la case cochée ; envoi ;
 * un seul message reçu, égal à l'aperçu, dont l'invitation nomme organisateur, invités, heures et lieu ; trace « invitation ».
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { unfoldIcs } from '../../src/core/connectors/ics';
import { startSimulatedMail } from '../helpers/simulated/mail-server';
import { ensureTestVault, isoToday, launch, sandbox, shot } from './app';
import { ongletProjet } from './helpers/onglets-projet';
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

test('invitation par la messagerie du projet : aperçu exact, accord, invitation iCalendar reçue, trace « invitation »', async () => {
  const mail = await startSimulatedMail();
  const s = sandbox();
  const { app, page } = await launch(s);
  try {
    await page.getByLabel('Nom de l’Espace de travail').fill('Espace invitation');
    await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Invitation'));
    await page.getByLabel('Votre nom').fill('Camille Essai');
    await page.locator('#ws-password').fill('essai-chiffrement');
    await page.locator('#ws-password2').fill('essai-chiffrement');
    await page.locator('#ws-remember').check();
    await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
    await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace invitation');
    await ensureTestVault(page);

    const project = await api<{ id: string }>(page, 'projects.create', { name: 'Intranet', methodKey: 'builtin.simple' });
    const today = isoToday();
    const { meeting } = await api<{ meeting: { id: string } }>(page, 'meetings.schedule', { projectId: project.id, title: 'Comité de suivi', date: today });
    const account = await api<{ id: string }>(page, 'connectors.mailCreate', {
      projectId: project.id,
      label: 'Boîte du projet',
      smtp: { host: '127.0.0.1', port: mail.smtpPort, security: 'none', username: mail.user, from: 'projet@exemple.test' },
    });
    await api(page, 'connectors.mailSetSecret', { id: account.id, secret: mail.password });

    await page.locator('.sidebar-sub').getByRole('button', { name: 'Intranet' }).click();
    await ongletProjet(page, 'Réunions', { exact: true });
    await page.locator('.meetings-row[data-item-ref="R-1"]').click();
    await deplierOutilsReunion(page); // NOV-06 (audit du 21/12) : outils de la réunion repliés hors de la Tenue
    const panel = page.locator('[data-mailsend-invite]');
    await expect(panel.getByRole('heading', { name: 'Inviter par la messagerie du projet' })).toBeVisible();
    await expect(panel).toContainText('Envoi par : Messagerie du projet — Boîte du projet (projet@exemple.test)');
    await expect(panel.getByLabel('Objet')).toHaveValue('Comité de suivi');
    await expect(panel.getByLabel('Date')).toHaveValue(today);
    await expect(panel.getByRole('button', { name: 'Voir l’invitation exacte' })).toBeDisabled();
    await expect(panel).toContainText('La réunion n’a pas d’heure dans Project OS : saisissez-la.');

    // reunions-5 : la réunion reçoit un horaire et un lien ; le panneau ouvert les reprend.
    const timeZone = await page.evaluate(() => Intl.DateTimeFormat().resolvedOptions().timeZone);
    await api(page, 'meetings.setAccess', { meetingId: meeting.id, modality: 'remote', accessLink: 'https://visio.exemple.test/salle/42', hours: { start: '10:00', end: '11:15', timeZone } });
    await expect(panel.getByLabel('Début')).toHaveValue('10:00');
    await expect(panel.getByLabel('Fin')).toHaveValue('11:15');
    await expect(panel.getByLabel('Lieu')).toHaveValue('https://visio.exemple.test/salle/42');
    await expect(panel).not.toContainText('La réunion n’a pas d’heure');

    await panel.getByLabel('Invités').fill('alice@exemple.test, bruno@exemple.test');
    await panel.getByLabel('Début').fill('14:00');
    await panel.getByLabel('Fin').fill('15:30');
    await panel.getByLabel('Lieu').fill('Salle 2');
    await panel.getByLabel('Texte de l’invitation').fill('Ordre du jour : avancement.');
    await panel.getByRole('button', { name: 'Voir l’invitation exacte' }).click();
    const preview = panel.getByLabel('Message exact');
    await expect(preview).toContainText('2 destinataires : alice@exemple.test, bruno@exemple.test');
    await expect(preview.locator('[data-send-mail-exact]')).toContainText('Content-Type: multipart/alternative');
    await expect(preview.locator('[data-send-mail-exact]')).toContainText('Content-Type: text/calendar; charset=utf-8; method=REQUEST');
    await expect(preview.locator('[data-send-mail-readable]:not([data-send-mail-calendar]) pre')).toContainText('Ordre du jour : avancement.');
    // L'invitation est lue en clair avant l'accord (heures, lieu, organisateur, invités).
    const clear = preview.locator('[data-send-mail-calendar] pre');
    await expect(clear).toContainText('T140000');
    await expect(clear).toContainText('LOCATION:Salle 2');
    await expect(clear).toContainText('ORGANIZER:mailto:projet@exemple.test');
    await expect(clear).toContainText('RSVP=TRUE:mailto:bruno@exemple.test');
    await expect(clear).not.toContainText('VTIMEZONE');
    await expect(preview.getByRole('button', { name: 'Envoyer', exact: true })).toBeDisabled();
    expect(mail.received).toHaveLength(0);
    const shown = (await preview.locator('[data-send-mail-exact]').textContent()) ?? '';
    await shot(page, 'us021-01-invitation-messagerie-projet', { hideNotifications: true });

    await preview.getByLabel('J’accepte que ce message soit envoyé à ces destinataires.').check();
    await preview.getByRole('button', { name: 'Envoyer', exact: true }).click();
    await expect(panel.locator('[data-send-mail-sent]')).toContainText('Invitation « Comité de suivi » envoyée.');
    await expect(panel.getByLabel('Invités')).toHaveValue('');

    expect(mail.received).toHaveLength(1);
    const received = mail.received[0]!;
    expect(received.to.sort()).toEqual(['alice@exemple.test', 'bruno@exemple.test']);
    expect(received.data.replace(/\r\n$/, '')).toBe(shown.replace(/\r\n$/, ''));
    const boundary = /^Content-Type: multipart\/alternative; boundary="([^"]+)"\r$/m.exec(received.data)![1]!;
    const part = received.data.split(`--${boundary}`)[2]!;
    const ics = unfoldIcs(Buffer.from(part.slice(part.indexOf('\r\n\r\n') + 4).replace(/\s+/g, ''), 'base64').toString('utf8'));
    expect(ics).toContain('METHOD:REQUEST');
    expect(ics).toContain('ORGANIZER:mailto:projet@exemple.test');
    expect(ics.filter((l) => l.startsWith('ATTENDEE;')).map((l) => l.slice(l.lastIndexOf(':') + 1))).toEqual(['alice@exemple.test', 'bruno@exemple.test']);
    expect(ics.some((l) => l.startsWith('DTSTART') && l.endsWith(`${today.replace(/-/g, '')}T140000`) || l === `DTSTART:${today.replace(/-/g, '')}T140000Z`)).toBe(true);
    expect(ics).toContain('LOCATION:Salle 2');
    expect(ics).toContain('SUMMARY:Comité de suivi');

    const traces = await api<{ kind?: string; subject: string; outcome: string }[]>(page, 'connectors.mailSends', { id: account.id });
    expect(traces).toEqual([expect.objectContaining({ kind: 'invitation', subject: 'Comité de suivi', outcome: 'sent' })]);
  } finally {
    await app.close();
    await mail.close();
  }
});
