/**
 * Audit du 2026-12-11, INT-04, US-021, D-353 — invitation iCalendar par la messagerie du projet : écriture du texte
 * iCalendar (`core/connectors/invitation-ics.ts`) et rendu du panneau « Inviter par la messagerie du projet »
 * (`features/mailsend/InvitationMailPanel.tsx`). Le serveur est essayé à l'intégration (`tests/integration/us021-invitation-smtp.test.ts`).
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { unfoldIcs } from '../../src/core/connectors/ics';
import { invitationIcs, invitationSequence } from '../../src/core/connectors/invitation-ics';
import type { SendRoute } from '../../src/core/connectors/send-choice';
import { InvitationMailForm } from '../../src/renderer/features/mailsend/InvitationMailPanel';

const base = {
  uid: 'pos-abc@exemple.test',
  sequence: 3,
  stamp: '2026-11-10T09:00:00.000Z',
  organizer: 'projet@exemple.test',
  attendees: ['alice@exemple.test'],
  subject: 'Comité ; budget, planning',
  body: 'Ligne 1\nLigne 2',
  start: '2026-11-17T14:00',
  end: '2026-11-17T15:00',
  timeZone: 'UTC',
  location: '',
};

describe('invitationIcs', () => {
  it('UTC : heures en Z, sans VTIMEZONE ; texte échappé ; lieu absent omis ; CRLF et fin de fichier', () => {
    const text = invitationIcs(base);
    expect(text.endsWith('END:VCALENDAR\r\n')).toBe(true);
    expect(text.split('\r\n').every((l) => new TextEncoder().encode(l).length <= 75)).toBe(true);
    const lines = unfoldIcs(text);
    expect(lines.slice(0, 5)).toEqual(['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Project OS//Invitation//FR', 'CALSCALE:GREGORIAN', 'METHOD:REQUEST']);
    expect(lines).not.toContain('BEGIN:VTIMEZONE');
    expect(lines).toContain('DTSTART:20261117T140000Z');
    expect(lines).toContain('DTEND:20261117T150000Z');
    expect(lines).toContain('DTSTAMP:20261110T090000Z');
    expect(lines).toContain('SEQUENCE:3');
    expect(lines).toContain('SUMMARY:Comité \\; budget\\, planning');
    expect(lines).toContain('DESCRIPTION:Ligne 1\\nLigne 2');
    expect(lines.some((l) => l.startsWith('LOCATION'))).toBe(false);
  });

  it('long texte replié à 75 octets sans couper un caractère', () => {
    const lines = invitationIcs({ ...base, body: 'é'.repeat(200) }).split('\r\n');
    expect(lines.every((l) => new TextEncoder().encode(l).length <= 75)).toBe(true);
    expect(unfoldIcs(lines.join('\r\n'))).toContain(`DESCRIPTION:${'é'.repeat(200)}`);
  });

  it('révision : croissante d’une minute à l’autre, jamais négative', () => {
    expect(invitationSequence('2026-11-10T09:01:00.000Z')).toBe(invitationSequence('2026-11-10T09:00:00.000Z') + 1);
    expect(invitationSequence('2025-01-01T00:00:00.000Z')).toBe(0);
  });
});

const smtp: SendRoute = { kind: 'smtp', accountId: 'm1', label: 'Messagerie du projet — Boîte du projet (projet@exemple.test)' };
type FormProps = Parameters<typeof InvitationMailForm>[0];
const props: FormProps = { meetingId: 'r1', meetingTitle: 'Comité de pilotage', meetingDate: '2026-11-17T14:00', editable: true, routes: [smtp], timeZone: 'Europe/Paris' };
const form = (over: Partial<FormProps> = {}) => renderToStaticMarkup(createElement(InvitationMailForm, { ...props, ...over }));

describe('panneau « Inviter par la messagerie du projet »', () => {
  it('jour et heures repris de la réunion, fin une heure plus tard ; aperçu bloqué sans invité ; aucun envoi avant l’aperçu', () => {
    const html = form();
    expect(html).toContain('<h3>Inviter par la messagerie du projet</h3>');
    expect(html).toContain('Envoi par : Messagerie du projet — Boîte du projet (projet@exemple.test)');
    expect(html).toMatch(/<input id="[^"]+-subject"[^>]*value="Comité de pilotage"\/>/);
    expect(html).toMatch(/<input id="[^"]+-date" type="date"[^>]*value="2026-11-17"\/>/);
    expect(html).toMatch(/<input id="[^"]+-start" type="time"[^>]*value="14:00"\/>/);
    expect(html).toMatch(/<input id="[^"]+-end" type="time"[^>]*value="15:00"\/>/);
    expect(html).toContain('Heures de ce poste (Europe/Paris).');
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*>Voir l’invitation exacte<\/button>/);
    expect(html).not.toMatch(/>Envoyer<\/button>/);
  });

  it('réunion fixée dans un autre fuseau, en salle : heures, fuseau et lieu repris, jamais « n’a pas d’heure » (connecteurs-13)', () => {
    const html = form({ meetingDate: '2026-12-29', meetingHours: { start: '18:00', end: '19:30', timeZone: 'America/New_York' }, meetingPlace: 'Salle 3' });
    expect(html).toMatch(/-start" type="time"[^>]*value="18:00"/);
    expect(html).toMatch(/-end" type="time"[^>]*value="19:30"/);
    expect(html).toMatch(/-location"[^>]*value="Salle 3"/);
    expect(html).toContain('Heures dans le fuseau de la réunion (America/New_York), pas celui de ce poste (Europe/Paris).');
    expect(html).not.toContain('n’a pas d’heure');
    // Horaire pas encore lu, ou illisible : jamais dit absent.
    for (const meetingReading of ['reading', 'unreadable'] as const) expect(form({ meetingDate: '2026-12-29', meetingReading })).not.toContain('n’a pas d’heure');
  });

  it('réunion sans heure : heures vides, à saisir ; réunion annulée : rien n’est proposé', () => {
    expect(form({ meetingDate: '2026-11-17' })).toContain('La réunion n’a pas d’heure dans Project OS : saisissez-la.');
    const cancelled = form({ editable: false });
    expect(cancelled).toContain('Cette réunion est annulée : aucune nouvelle invitation.');
    expect(cancelled).not.toContain('Voir l’invitation exacte');
  });
});
