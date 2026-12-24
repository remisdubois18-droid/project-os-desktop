/**
 * Relecture des réunions (reunions-5, connev-10) : texte proposé pour une invitation, le même pour Outlook et la messagerie du projet. Les
 * heures, le fuseau et le lieu repris de la réunion sont essayés avec `invitation-when`. Données fictives.
 */
import { expect, it } from 'vitest';
import { invitationText, meetingPlace } from '../../src/core/connectors/invitation-when';
import { invitationSpan } from '../../src/core/connectors/microsoft/invitation';

const LINK = 'https://visio.exemple.test/salle/42';
const text = (over: Partial<Parameters<typeof invitationText>[0]> = {}) =>
  invitationText({ subject: 'Comité', span: invitationSpan('2027-01-12', '10:00', '11:15'), timeZone: 'America/New_York', location: 'Salle 2', accessLink: null, ...over });

it('date, heures, fuseau et lieu sont écrits, pour une messagerie qui ne lit pas l’invitation jointe', () => {
  expect(text()).toBe('Invitation à la réunion « Comité ».\nQuand : le 12/01/2027, 10 h 00 – 11 h 15 (fuseau America/New_York)\nLieu : Salle 2');
  expect(text({ location: '' })).not.toContain('Lieu');
});

it('réunion qui passe minuit : les deux jours sont dits ; horaire incomplet : rien n’est proposé', () => {
  expect(text({ span: invitationSpan('2027-01-12', '23:00', '01:00') })).toContain('du 12/01/2027, 23 h 00 au 13/01/2027, 01 h 00');
  expect(text({ span: invitationSpan('2027-01-12', '', '') })).toBe('');
  expect(text({ span: invitationSpan('', '10:00', '11:00') })).toBe('');
});

it('le lien arrive toujours : dans le lieu, sinon dans le texte (lieu remplacé, lien trop long pour le champ)', () => {
  const type = { fields: [{ key: 'lieu', label: 'Lieu', type: 'text' }] } as never;
  const place = meetingPlace({ type, fields: { lieu: 'Salle 2' }, accessLink: LINK });
  expect(text({ location: place, accessLink: LINK }).split(LINK)).toHaveLength(2);
  expect(text({ location: 'Salle 3', accessLink: LINK })).toContain(`Lien pour rejoindre la réunion : ${LINK}`);
  const long = `${LINK}?c=${'x'.repeat(500)}`;
  expect(text({ location: meetingPlace({ type, fields: {}, accessLink: long }), accessLink: long })).toContain(long);
});
