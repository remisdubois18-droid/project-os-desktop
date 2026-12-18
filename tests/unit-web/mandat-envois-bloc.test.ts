/**
 * Mandat D-288, tranche envois (L2bis-E7, E5 sans donnée nouvelle) — bloc « Envois » de l'écran d'une réunion
 * (`components/send-by-mail/MeetingSends.tsx`) et reprise des destinataires (`recipients-reuse.ts`) : rendu statique,
 * reprise contre des formulaires inscrits, gardes de source (lectures sans trace, rien de gardé, une seule liste).
 * Les clics sur le produit construit sont à l'e2e (`tests/e2e/mandat-envois.spec.ts`).
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it } from 'vitest';
import type { MeetingSend } from '../../src/core/connectors/send-choice';
import { MeetingSendsList, sendsNotice } from '../../src/renderer/components/send-by-mail/MeetingSends';
import { offerRecipients, recipientTargets, registerRecipientsTarget } from '../../src/renderer/components/send-by-mail/recipients-reuse';

const SOURCES = import.meta.glob(['../../src/renderer/components/send-by-mail/*.{ts,tsx}', '../../src/renderer/features/connectors/microsoft/MicrosoftMeetingPanel.tsx', '../../src/renderer/features/meetings/MeetingView.tsx'], {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>;
const src = (f: string) => SOURCES[`../../src/renderer/${f}`]!;

const row = (over: Partial<MeetingSend> = {}): MeetingSend => ({
  id: 's1',
  route: 'smtp',
  kind: 'mail',
  at: '2026-12-10T09:00:00.000Z',
  by: 'Claire',
  via: 'Messagerie du projet — Boîte du projet',
  recipients: ['claire@exemple.test', 'marie.martin@exemple.test'],
  subject: 'Compte rendu — Comité',
  outcome: 'sent',
  error: null,
  attachment: 'CR-R-1-v2.docx',
  minutesVersion: 2,
  ...over,
});
const render = (rows: MeetingSend[]) => renderToStaticMarkup(createElement(MeetingSendsList, { meetingId: 'r1', rows }));

let cleanups: (() => void)[] = [];
afterEach(() => {
  cleanups.forEach((c) => c());
  cleanups = [];
});

describe('bloc « Envois » — rendu', () => {
  it('une ligne par envoi : voie, genre, objet, destinataires, version envoyée, issue ; échec avec sa cause', () => {
    const html = render([
      row(),
      row({ id: 'o1', route: 'outlook', via: 'Outlook', kind: 'invitation', recipients: ['marie.martin@exemple.test'], attachment: null, minutesVersion: null }),
      row({ id: 's0', outcome: 'failed', error: 'Destinataire « x@autre.test » : relais refusé par le serveur SMTP (550).', attachment: null, minutesVersion: null }),
    ]);
    expect(html).toContain('<h3 id="envois-r1">Envois (3)</h3>');
    expect(html).toContain('Messagerie du projet — Boîte du projet, courriel « Compte rendu — Comité » par Claire');
    expect(html).toContain('Destinataires : claire@exemple.test, marie.martin@exemple.test');
    expect(html).toContain('Compte rendu envoyé : version 2 (CR-R-1-v2.docx)');
    expect(html).toContain('Outlook, invitation « Compte rendu — Comité »');
    expect(html).toContain('Destinataire : marie.martin@exemple.test');
    expect(html).toContain('Sans compte rendu joint');
    expect(html).toContain('échec : Destinataire « x@autre.test » : relais refusé par le serveur SMTP (550).');
    expect(html).not.toContain('(s)');
  });

  it('sans formulaire d’envoi ouvert pour la réunion : aucun bouton de reprise ; avec un formulaire : un bouton par envoi', () => {
    expect(render([row()])).not.toContain('Reprendre ces destinataires');
    cleanups.push(registerRecipientsTarget('r1', 'Envoyer le compte rendu (messagerie du projet)', () => undefined));
    expect(render([row(), row({ id: 's2' })]).match(/Reprendre ces destinataires/g)).toHaveLength(2);
    // Un formulaire d'une autre réunion ne compte pas.
    expect(renderToStaticMarkup(createElement(MeetingSendsList, { meetingId: 'r2', rows: [row()] }))).not.toContain('Reprendre ces destinataires');
  });
});

describe('reprise des destinataires', () => {
  it('passe les destinataires à chaque formulaire de la réunion, et à eux seuls ; retrait au démontage', () => {
    const got: Record<string, readonly string[]> = {};
    cleanups.push(registerRecipientsTarget('r1', 'Messagerie', (r) => (got.smtp = r)));
    const off = registerRecipientsTarget('r1', 'Outlook (courriel)', (r) => (got.outlook = r));
    cleanups.push(registerRecipientsTarget('r2', 'Ailleurs', (r) => (got.other = r)));
    expect(offerRecipients('r1', ['claire@exemple.test'])).toEqual(['Messagerie', 'Outlook (courriel)']);
    expect(got).toEqual({ smtp: ['claire@exemple.test'], outlook: ['claire@exemple.test'] });
    off();
    expect(recipientTargets('r1')).toEqual(['Messagerie']);
    expect(offerRecipients('r9', ['x@exemple.test'])).toEqual([]);
  });

  it('relue après un avis de messagerie, d’envoi Outlook ou de droit ; pas après un autre avis', () => {
    for (const entityKind of ['mail_account', 'm365_account', 'm365_send']) expect(sendsNotice([{ action: 'sent', entityKind }])).toBe(true);
    expect(sendsNotice([{ action: 'access.grant', entityKind: 'role' }])).toBe(true);
    expect(sendsNotice([{ action: 'updated', entityKind: 'item' }])).toBe(false);
  });
});

describe('sources', () => {
  it('lectures seules (V1 locale sans droits, D-428), aucune adresse gardée, une seule liste (le panneau Outlook n’a plus la sienne)', () => {
    const block = src('components/send-by-mail/MeetingSends.tsx');
    const reads = ['connectors.mailAccounts', 'connectors.mailSends', 'connectors.m365Sends'];
    for (const m of reads) expect(block).toContain(`call('${m}'`);
    expect([...block.matchAll(/\bcall\('([a-zA-Z0-9.]+)'/g)].map((m) => m[1]).filter((m) => !reads.includes(m!))).toEqual([]);
    const reuse = src('components/send-by-mail/recipients-reuse.ts');
    for (const forbidden of [/localStorage/, /sessionStorage/, /indexedDB/, /preferences\./, /people\./]) {
      expect(block).not.toMatch(forbidden);
      expect(reuse).not.toMatch(forbidden);
    }
    expect(src('features/connectors/microsoft/MicrosoftMeetingPanel.tsx')).not.toContain('connectors.m365Sends');
    expect(src('features/meetings/MeetingView.tsx')).toContain('<MeetingSends projectId={ctx.project.id} meetingId={meetingId} />');
  });
});
