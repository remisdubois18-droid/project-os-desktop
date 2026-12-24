/**
 * D-588 — messagerie du projet reliée par un compte, dans l'application assemblée, contre des serveurs simulés de ce poste :
 * connexion, dossier lu, pièce jointe reprise comme document, réponses des invités, annulation d'une invitation après aperçu et
 * accord. Le détail des refus est prouvé par `tests/integration/connectors-messagerie-comptes.test.ts`.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import { unfoldIcs } from '../../src/core/connectors/ics';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { startSimulatedM365 } from '../fixtures/conn-m365/simulated-m365';
import { startSimulatedMail } from '../helpers/simulated/mail-server';
import { ensureTestVault, isoToday, launch, sandbox, shot } from './app';
import { deplierOutilsReunion } from './helpers/blocs-replies';
import { nouvelleConnexion } from './helpers/connecteurs';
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

const headers = (subject: string) => `From: Alice <alice@exemple.test>\r\nSubject: ${subject}\r\nMessage-ID: <${subject.length}@exemple.test>\r\nContent-Type: text/plain; charset=utf-8\r\n`;

test('messagerie par compte : connexion, dossier, pièce reprise, réponses des invités, annulation', async () => {
  const mail = await startSimulatedMail();
  const idp = await startSimulatedM365();
  mail.mode.xoauth2 = true;
  const pdf = Buffer.from('%PDF-1.4 essai').toString('base64');
  mail.folders['Projets'] = [
    { uid: 1, headers: headers('Plan des locaux'), body: 'Voici le plan.\r\n', structure: `(("TEXT" "PLAIN" NIL NIL NIL "7BIT" 7 1 NIL NIL NIL)("APPLICATION" "PDF" ("NAME" "plan.pdf") NIL NIL "BASE64" ${pdf.length} NIL ("ATTACHMENT" ("FILENAME" "plan.pdf")) NIL) "MIXED" ("BOUNDARY" "x") NIL NIL)`, parts: { '2': pdf } },
  ];
  const s = sandbox();
  const { app, page } = await launch(s);
  try {
    // L'ouverture du navigateur du système est neutralisée : l'essai joue la page de connexion.
    await app.evaluate(({ shell, dialog }) => {
      shell.openExternal = () => Promise.resolve();
      dialog.showMessageBox = () => Promise.resolve({ response: 0, checkboxChecked: false });
    });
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
    await api(page, 'meetings.schedule', { projectId: project.id, title: 'Comité de suivi', date: isoToday() });

    // Création à l'écran : serveurs connus, rien à saisir d'autre que l'adresse, l'application et l'annuaire.
    await rubrique(page, 'Connecteurs');
    await nouvelleConnexion(page, 'messagerie');
    const section = page.getByRole('region', { name: 'Messagerie' });
    await section.getByLabel('Se connecter avec').selectOption('microsoft');
    await expect(section.getByLabel('Serveur IMAP')).toHaveCount(0);
    await section.getByLabel('Nom du compte').fill('Compte réel');
    await section.getByLabel('Adresse de la boîte').fill('projet@exemple.test');
    await expect(section.getByRole('button', { name: 'Créer le compte' })).toBeDisabled();
    await section.getByLabel('Identifiant d’application').fill(idp.clientId);
    await section.getByLabel('Annuaire Microsoft').fill('exemple.test');
    await shot(page, 'd588-messagerie-creation');
    await section.getByRole('button', { name: 'Créer le compte' }).click();
    await expect(section.locator('[data-mail-account="Compte réel"]')).toContainText('IMAP outlook.office365.com:993');

    // Serveurs simulés de ce poste : seul un appel direct peut les donner.
    const box = await api<{ id: string }>(page, 'connectors.mailCreate', {
      projectId: project.id,
      label: 'Boîte du projet',
      imap: { host: '127.0.0.1', port: mail.imapPort, security: 'none', username: mail.user, mailbox: 'INBOX' },
      smtp: { host: '127.0.0.1', port: mail.smtpPort, security: 'none', username: mail.user, from: 'projet@exemple.test' },
      login: { provider: 'microsoft', clientId: idp.clientId, tenant: idp.tenant, authority: idp.authority },
    });
    const card = section.locator('[data-mail-account="Boîte du projet"]');
    await expect(card).toContainText('Non connecté');
    await card.getByRole('button', { name: 'Se connecter avec Microsoft' }).click();
    const address = card.getByLabel('Adresse de connexion à ouvrir dans le navigateur');
    await expect(address).toBeVisible();
    expect((await idp.approve(await address.inputValue())).status).toBe(200);
    for (const t of idp.issued) mail.tokens.add(t);
    await expect(card.locator('[data-mail-login="connected"]')).toBeVisible();
    for (const t of idp.issued) await expect(page.locator('body')).not.toContainText(t);

    // Gestes rares du compte : dans son menu « … », avec « Se déconnecter ».
    await card.getByRole('button', { name: 'Autres gestes pour « Boîte du projet »' }).click();
    await expect(card.getByRole('menuitem', { name: 'Se déconnecter' })).toBeVisible();
    await card.getByRole('menuitem', { name: 'Changer de dossier…' }).click();
    await card.getByLabel('Dossier lu').selectOption('Projets');
    await card.getByRole('button', { name: 'Lire ce dossier' }).click();
    await expect(card).toContainText('boîte « Projets » en lecture seule');
    await card.getByRole('button', { name: 'Lire les derniers messages' }).click();
    const row = card.locator('[data-mail-message="Plan des locaux"]');
    await row.getByRole('button', { name: 'Pièces jointes' }).click();
    await row.getByRole('button', { name: 'Ajouter aux documents…' }).click();
    await expect(row.getByLabel('Titre du document')).toHaveValue('plan');
    await row.getByLabel('Titre du document').fill('Plan des locaux');
    await shot(page, 'd588-messagerie-piece');
    await row.getByRole('button', { name: 'Ajouter le document' }).click();
    await expect(row).toContainText('ajouté au projet');
    await expect(row).toContainText('déjà dans les documents');

    // Invitation envoyée, puis réponse reçue dans la boîte.
    await ouvrirProjet(page, 'Intranet');
    await ongletProjet(page, 'Réunions', { exact: true });
    await page.locator('.meetings-row[data-item-ref="R-1"]').click();
    await deplierOutilsReunion(page);
    const panel = page.locator('[data-mailsend-invite]');
    await panel.getByLabel('Invités', { exact: true }).fill('alice@exemple.test, bruno@exemple.test');
    await panel.getByLabel('Début').fill('22:00');
    await panel.getByLabel('Fin').fill('01:00');
    await expect(panel).toContainText('La réunion finit le lendemain.');
    await panel.getByRole('button', { name: 'Voir l’invitation exacte' }).click();
    await panel.getByLabel('J’accepte que ce message soit envoyé à ces destinataires.').check();
    await panel.getByRole('button', { name: 'Envoyer', exact: true }).click();
    const guests = panel.locator('[data-mail-guests]');
    await expect(guests.getByRole('heading', { name: 'Invités (2)' })).toBeVisible();
    const calendar = (i: number) => {
      const raw = mail.received[i]!.data;
      const at = raw.indexOf('Content-Type: text/calendar');
      return unfoldIcs(Buffer.from(raw.slice(raw.indexOf('\r\n\r\n', at) + 4).split('\r\n--')[0]!.replace(/\s+/g, ''), 'base64').toString('utf8'));
    };
    const of = (name: string) => calendar(0).find((l) => l.startsWith(`${name}:`))!;
    const reply = Buffer.from(['BEGIN:VCALENDAR', 'METHOD:REPLY', 'BEGIN:VEVENT', of('UID'), of('SEQUENCE'), 'DTSTAMP:20260101T090000Z', 'ATTENDEE;PARTSTAT=DECLINED:mailto:bruno@exemple.test', 'END:VEVENT', 'END:VCALENDAR'].join('\r\n')).toString('base64');
    mail.folders['Projets'].push({ uid: 2, headers: headers('Refusé').replace('alice', 'bruno'), body: '', structure: `("TEXT" "CALENDAR" ("METHOD" "REPLY" "CHARSET" "utf-8") NIL NIL "BASE64" ${reply.length} 1 NIL NIL NIL)`, parts: { '1': reply } });
    await guests.getByRole('button', { name: 'Lire les réponses' }).click();
    await expect(guests.locator('[data-mail-guest="bruno@exemple.test"]')).toContainText('Refusé');
    await expect(guests.locator('[data-mail-guest="alice@exemple.test"]')).toContainText('Pas de réponse trouvée');
    await shot(page, 'd588-messagerie-reponses');

    await guests.getByRole('button', { name: 'Annuler l’invitation…' }).click();
    await guests.getByLabel('Personnes à prévenir').selectOption('bruno@exemple.test');
    await guests.getByRole('button', { name: 'Voir l’annulation exacte' }).click();
    await expect(guests).toContainText('Annulation lue dans le message exact');
    await expect(guests.getByRole('button', { name: 'Envoyer', exact: true })).toBeDisabled();
    expect(mail.received).toHaveLength(1);
    await guests.getByLabel('J’accepte que ce message soit envoyé à ces destinataires.').check();
    await shot(page, 'd588-messagerie-annulation');
    await guests.getByRole('button', { name: 'Envoyer', exact: true }).click();
    await expect(guests).toContainText('Annulation envoyée à bruno@exemple.test.');
    await expect(guests.getByRole('heading', { name: 'Invités (1)' })).toBeVisible();
    expect(mail.received[1]!.to).toEqual(['bruno@exemple.test']);
    expect(calendar(1)).toContain('METHOD:CANCEL');
    expect(calendar(1)).toContain(of('UID'));
    await expect(page.locator('[data-meeting-sends]')).toContainText('annulation d’invitation');
    expect((await api<unknown[]>(page, 'connectors.mailSends', { id: box.id })).length).toBe(2);
    expect(mail.imapLog.some((l) => /^\S+ (SELECT|UID STORE|STORE)\b/i.test(l))).toBe(false);
  } finally {
    await app.close();
    await mail.close();
    await idp.close();
  }
});
