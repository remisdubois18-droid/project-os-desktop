/**
 * BAO-9, étape 1 (UC-39, UC-25) — voies d'envoi et blocages avant l'aperçu (`core/connectors/send-choice.ts`).
 * Le texte envoyé est celui du format « Mail (objet + corps) » de l'onglet (`renderCommunication(…, 'mail')`).
 */
import { describe, expect, it } from 'vitest';
import { renderCommunication, type CommunicationContext } from '../../src/core/communications';
import type { M365Account, MailAccount } from '../../src/core/contracts/api/connectors';
import { citedMinutes, MAIL_BODY_MAX, NO_ROUTE_MESSAGE, readableMessage, recipientsOf, sendBlock, sendRoutes, usableMailAccounts, usableOutlookAccounts } from '../../src/core/connectors/send-choice';

const server = { host: 'smtp.exemple.test', port: 587, security: 'starttls' as const, username: 'u', allowInsecure: false };
const mailAccount = (over: Partial<MailAccount> = {}): MailAccount => ({
  id: 'm1',
  projectId: 'p1',
  label: 'Boîte du projet',
  imap: { ...server, mailbox: 'INBOX' },
  smtp: { ...server, from: 'projet@exemple.test' },
  hasSecret: true,
  rev: 1,
  createdAt: '2026-11-19T00:00:00Z',
  createdBy: 'Camille',
  archivedAt: null,
  ...over,
});
const outlook = (over: Partial<M365Account> = {}): M365Account =>
  ({
    id: 'o1',
    label: 'Compte de Camille',
    clientId: 'c',
    tenant: 't',
    authority: 'a',
    graph: 'g',
    uses: { invitation: false, mail: true, files: false, planner: false },
    scopes: [],
    state: 'connected',
    mine: true,
    username: 'camille@exemple.test',
    ...over,
  }) as M365Account;

describe('voies d’envoi proposées', () => {
  it('SMTP : seulement un compte du projet, non retiré, avec serveur d’envoi et mot de passe', () => {
    const ok = mailAccount();
    const list = [
      ok,
      mailAccount({ id: 'autre-projet', projectId: 'p2' }),
      mailAccount({ id: 'retire', archivedAt: '2026-11-19T01:00:00Z' }),
      mailAccount({ id: 'sans-smtp', smtp: null }),
      mailAccount({ id: 'sans-secret', hasSecret: false }),
    ];
    expect(usableMailAccounts(list, 'p1').map((a) => a.id)).toEqual(['m1']);
  });
  it('Outlook : seulement un compte à soi, connecté, ouvert au courriel', () => {
    const list = [outlook(), outlook({ id: 'autrui', mine: false }), outlook({ id: 'deconnecte', state: 'reconnect' }), outlook({ id: 'invitations', uses: { invitation: true, mail: false, files: false, planner: false, agenda: false } })];
    expect(usableOutlookAccounts(list).map((a) => a.id)).toEqual(['o1']);
  });
  it('ordre et libellés : messagerie du projet, puis Outlook ; aucune voie sans compte', () => {
    expect(sendRoutes([mailAccount()], [outlook()])).toEqual([
      { kind: 'smtp', accountId: 'm1', label: 'Messagerie du projet — Boîte du projet (projet@exemple.test)' },
      { kind: 'outlook', accountId: 'o1', label: 'Mon compte Outlook — camille@exemple.test' },
    ]);
    expect(sendRoutes([], [])).toEqual([]);
    expect(NO_ROUTE_MESSAGE).toBe('Aucune messagerie reliée à ce projet ni compte Outlook connecté : voyez la page Connecteurs.');
  });
});

describe('destinataires', () => {
  it('séparés par virgule, point-virgule ou retour à la ligne ; vides retirés', () => {
    expect(recipientsOf(' alice@exemple.test, bruno@exemple.test;\nchloe@exemple.test ,, ')).toEqual(['alice@exemple.test', 'bruno@exemple.test', 'chloe@exemple.test']);
    expect(recipientsOf('   ')).toEqual([]);
  });
});

describe('blocages avant tout appel', () => {
  const draft = { subject: 'Point', body: 'Bonjour', pending: [] as string[] };
  const to = ['alice@exemple.test'];
  it('rien ne bloque un texte complet avec un destinataire', () => {
    expect(sendBlock(draft, to)).toBeNull();
  });
  it('objet vide refusé', () => {
    expect(sendBlock({ ...draft, subject: '  ' }, to)).toBe('L’objet du message est vide : écrivez un objet dans la communication avant de l’envoyer.');
  });
  it('valeur « à compléter » : envoi bloqué, valeurs nommées, « Copier » rappelé', () => {
    expect(sendBlock({ ...draft, pending: ['Responsable', '« xyz » (valeur inconnue)'] }, to)).toBe(
      'Envoi impossible tant qu’il reste des valeurs à compléter : Responsable, « xyz » (valeur inconnue). « Copier » reste possible.',
    );
  });
  it('texte vide ou trop long refusé ; destinataire exigé', () => {
    expect(sendBlock({ ...draft, body: ' \n ' }, to)).toBe('Le texte du message est vide.');
    expect(sendBlock({ ...draft, body: 'x'.repeat(MAIL_BODY_MAX) }, to)).toBeNull();
    expect(sendBlock({ ...draft, body: 'x'.repeat(MAIL_BODY_MAX + 1) }, to)).toMatch(/dépasse 200 000 caractères/);
    expect(sendBlock(draft, [])).toBe('Saisissez au moins un destinataire (adresse complète).');
    // Borne du contrat (`mailSendInput.to`, 50 au plus) : dite avant tout appel.
    const many = (n: number) => Array.from({ length: n }, (_, i) => `p${i}@exemple.test`);
    expect(sendBlock(draft, many(50))).toBeNull();
    expect(sendBlock(draft, many(51))).toBe('Trop de destinataires : 50 au plus par envoi (51 saisis).');
  });
});

describe('texte envoyé : format « Mail (objet + corps) » de l’onglet', () => {
  // Contexte réduit à la seule valeur utilisée : les autres variables sont inconnues du modèle essayé.
  const context = { projet: { kind: 'text', value: 'Intranet' } } as unknown as CommunicationContext;
  it('objet et corps rendus aux valeurs du projet ; une variable inconnue reste « à compléter »', () => {
    const r = renderCommunication({ title: 'Point', subject: '{{projet}} — point', body: 'Bonjour,\n{{projet}}' }, context, 'mail');
    expect(r.subject).toBe('Intranet — point');
    expect(r.body).toBe('Bonjour,\nIntranet');
    const unknown = renderCommunication({ title: 'Point', subject: 'Point', body: '{{inconnue}}' }, context, 'mail');
    expect(unknown.unknown).toEqual(['inconnue']);
    expect(sendBlock({ subject: unknown.subject, body: unknown.body, pending: unknown.unknown }, ['a@exemple.test'])).toMatch(/^Envoi impossible/);
  });
});

describe('compte rendu joignable par Outlook', () => {
  const published = [{ id: 'r1', title: 'Comité', version: 2 }];
  it('seulement si la communication cite une réunion publiée', () => {
    expect(citedMinutes('r1', published)).toEqual({ meetingId: 'r1', title: 'Comité', version: 2 });
    expect(citedMinutes(null, published)).toBeNull();
    expect(citedMinutes('r9', published)).toBeNull();
  });
});

describe('lecture de l’aperçu exact (objet et texte décodés du message du serveur)', () => {
  const b64 = (s: string) => Buffer.from(s, 'utf8').toString('base64');
  const body = 'Bonjour,\r\n\r\nLe projet Intranet avance — été.\r\n';
  const lines = b64(body).replace(/.{1,76}/g, (x) => `${x}\r\n`);
  const simple = ['From: projet@exemple.test', 'To: alice@exemple.test', `Subject: =?UTF-8?B?${b64('Intranet — point')}?=`, 'MIME-Version: 1.0', 'Content-Type: text/plain; charset=utf-8', 'Content-Transfer-Encoding: base64', 'X-Mailer: Project OS', '', lines].join('\r\n');
  it('message simple : objet et texte lus', () => {
    expect(readableMessage(simple)).toEqual({ subject: 'Intranet — point', body: 'Bonjour,\n\nLe projet Intranet avance — été.\n' });
  });
  it('objet ASCII rendu tel quel', () => {
    expect(readableMessage(simple.replace(/^Subject: .*$/m, 'Subject: Point simple')).subject).toBe('Point simple');
  });
  it('message avec pièce jointe : seul le texte est lu, jamais la pièce', () => {
    const multi = [
      'From: a@exemple.test',
      'Subject: CR',
      'MIME-Version: 1.0',
      'Content-Type: multipart/mixed; boundary="frontiere-essai"',
      'X-Mailer: Project OS',
      '',
      '--frontiere-essai',
      'Content-Type: text/plain; charset=utf-8',
      'Content-Transfer-Encoding: base64',
      '',
      `${lines}--frontiere-essai`,
      'Content-Type: text/html; charset=utf-8',
      'Content-Disposition: attachment; filename="CR.html"',
      'Content-Transfer-Encoding: base64',
      '',
      `${b64('<p>pièce</p>')}\r\n--frontiere-essai--`,
      '',
    ].join('\r\n');
    const r = readableMessage(multi);
    expect(r.body).toBe('Bonjour,\n\nLe projet Intranet avance — été.\n');
    expect(r.body).not.toContain('pièce');
  });
  it('forme inattendue : rien de lu (le message exact reste seul montré)', () => {
    expect(readableMessage('n’importe quoi')).toEqual({ subject: null, body: null });
    expect(readableMessage(simple.replace(lines, '%%%\r\n')).body).toBeNull();
  });
});
