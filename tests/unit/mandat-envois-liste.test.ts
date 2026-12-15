/**
 * Mandat D-288, tranche envois (L2bis-E7, E5 sans donnée nouvelle) — liste unique des envois d'une réunion
 * (`core/connectors/send-choice.ts`) : messagerie du projet et Outlook réunies, version du compte rendu envoyée lue dans
 * le nom de la pièce, issue lisible, destinataires repris tels quels. Fonctions pures.
 */
import { describe, expect, it } from 'vitest';
import type { M365SendTrace, MailAccount, MailSendTrace } from '../../src/core/contracts/api/connectors';
import { meetingSends, minutesVersionOf, sendOutcomeLabel, usableMailAccounts } from '../../src/core/connectors/send-choice';

const smtp = (over: Partial<MailSendTrace> = {}): MailSendTrace => ({
  id: 's1',
  accountId: 'm1',
  at: '2026-12-10T09:00:00.000Z',
  by: 'Claire',
  recipients: ['claire@exemple.test'],
  subject: 'Compte rendu',
  bodySha256: 'x',
  size: 10,
  outcome: 'sent',
  error: null,
  attachment: null,
  meetingId: 'r1',
  ...over,
});
const outlook = (over: Partial<M365SendTrace> = {}): M365SendTrace => ({
  ...smtp(),
  id: 'o1',
  accountId: 'o',
  kind: 'mail',
  projectId: 'p1',
  meetingId: 'r1',
  eventId: null,
  eventICalUId: null,
  joinUrl: null,
  attachment: null,
  ...over,
});

describe('version du compte rendu lue dans le nom de la pièce', () => {
  it('lit `-v<n>` en fin de nom (Word, page web) ; rien sinon', () => {
    expect(minutesVersionOf('CR-R-1-v3.docx')).toBe(3);
    expect(minutesVersionOf('CR-R-v2-12-v10.html')).toBe(10);
    // Nom avec un modèle (`CR-<réf>-v<n>-<modèle>-m<k>-<empreinte>.<ext>`).
    expect(minutesVersionOf('CR-R-1-v4-Charte-v2-m3-ab12cd.pdf')).toBe(4);
    expect(minutesVersionOf('rapport.docx')).toBeNull();
    expect(minutesVersionOf('rapport-v2.docx')).toBeNull();
    expect(minutesVersionOf(null)).toBeNull();
    expect(minutesVersionOf(undefined)).toBeNull();
  });
});

describe('liste unique des envois d’une réunion', () => {
  it('réunit messagerie du projet et Outlook, filtre la réunion, du plus récent au plus ancien', () => {
    const rows = meetingSends(
      'r1',
      [
        {
          account: { id: 'm1', label: 'Boîte du projet' },
          sends: [
            smtp({ id: 'a', at: '2026-12-10T09:00:00.000Z', attachment: { fileName: 'CR-R-1-v2.docx', size: 1, sha256: 'h' } }),
            smtp({ id: 'b', meetingId: 'r2' }),
            smtp({ id: 'c', meetingId: null }),
            smtp({ id: 'd', meetingId: undefined }),
          ],
        },
      ],
      [outlook({ id: 'e', at: '2026-12-10T11:00:00.000Z', kind: 'invitation', recipients: ['marie.martin@exemple.test'] }), outlook({ id: 'f', meetingId: 'r9' })],
    );
    expect(rows.map((r) => r.id)).toEqual(['e', 'a']);
    expect(rows[0]).toMatchObject({ route: 'outlook', kind: 'invitation', via: 'Outlook', recipients: ['marie.martin@exemple.test'], minutesVersion: null });
    expect(rows[1]).toMatchObject({ route: 'smtp', kind: 'mail', via: 'Messagerie du projet — Boîte du projet', minutesVersion: 2, attachment: 'CR-R-1-v2.docx' });
  });

  it('à heure égale, ordre stable par identifiant décroissant', () => {
    const rows = meetingSends('r1', [{ account: { id: 'm1', label: 'B' }, sends: [smtp({ id: 'a' }), smtp({ id: 'b' })] }], []);
    expect(rows.map((r) => r.id)).toEqual(['b', 'a']);
  });
});

describe('issue lisible', () => {
  it('envoyé, échec (cause), issue inconnue', () => {
    expect(sendOutcomeLabel({ outcome: 'sent', error: null })).toBe('envoyé');
    expect(sendOutcomeLabel({ outcome: 'failed', error: 'Destinataire « x » : relais refusé.' })).toBe('échec : Destinataire « x » : relais refusé.');
    expect(sendOutcomeLabel({ outcome: 'failed', error: 'Issue inconnue : le texte a été confié…' })).toBe('issue inconnue (le message a pu être remis) : Issue inconnue : le texte a été confié…');
  });
});

describe('messagerie d’envoi seul utilisable', () => {
  const server = { host: 'relais.exemple.test', port: 25, security: 'starttls' as const, username: '', allowInsecure: false };
  const account = (over: Partial<MailAccount>): MailAccount => ({
    id: 'm1',
    projectId: 'p1',
    label: 'Relais',
    imap: null,
    smtp: { ...server, from: 'projet@exemple.test' },
    hasSecret: false,
    rev: 1,
    createdAt: '',
    createdBy: '',
    archivedAt: null,
    ...over,
  });
  it('relais sans identifiant : utilisable sans mot de passe ; avec identifiant : seulement avec le mot de passe', () => {
    expect(usableMailAccounts([account({})], 'p1')).toHaveLength(1);
    expect(usableMailAccounts([account({ smtp: { ...server, username: 'u', from: 'projet@exemple.test' } })], 'p1')).toHaveLength(0);
    expect(usableMailAccounts([account({ smtp: { ...server, username: 'u', from: 'projet@exemple.test' }, hasSecret: true })], 'p1')).toHaveLength(1);
  });
});
