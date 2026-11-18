/**
 * Chantier CONN-M365 — cœur pur : permissions demandées au plus juste et liste à déclarer par le service informatique,
 * contrôle de la configuration saisie, traduction des événements Graph en agenda iCalendar relu par le lecteur ICS
 * existant (aucun second lecteur), corps exact d'une invitation.
 */
import { describe, expect, it } from 'vitest';
import { parseIcs } from '../../src/core/connectors/ics';
import { CONNECTOR_CATALOG, connectorStatusLabel } from '../../src/core/connectors/catalog';
import { M365_REDIRECT_URI, m365ConfigProblems, m365Endpoints, m365Requirements, m365Scopes } from '../../src/core/connectors/microsoft/config';
import { M365_ICS_PRODID, graphEventsToIcs, readGraphEvent } from '../../src/core/connectors/microsoft/events';
import { invitationProblems, invitationRequest, invitationTransactionId } from '../../src/core/connectors/microsoft/invitation';

const OK = { clientId: 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee', tenant: 'exemple.onmicrosoft.com', authority: 'https://login.microsoftonline.com', graph: 'https://graph.microsoft.com' };

describe('Microsoft 365 : configuration et permissions', () => {
  it('permissions au plus juste selon les usages ; jamais plus', () => {
    expect(m365Scopes({ invitation: false, mail: false })).toEqual(['offline_access', 'User.Read', 'Calendars.Read']);
    expect(m365Scopes({ invitation: true, mail: false })).toEqual(['offline_access', 'User.Read', 'Calendars.ReadWrite']);
    expect(m365Scopes({ invitation: false, mail: true })).toEqual(['offline_access', 'User.Read', 'Calendars.Read', 'Mail.Send']);
    expect(m365Scopes({ invitation: true, mail: true })).toEqual(['offline_access', 'User.Read', 'Calendars.ReadWrite', 'Mail.Send']);
    for (const uses of [{ invitation: true, mail: true }, { invitation: false, mail: false }]) {
      expect(m365Scopes(uses).join(' ')).not.toMatch(/\.All\b|Mail\.Read|Files|Sites|Directory|\.default/);
    }
  });

  it('liste à déclarer : client public, adresse de retour locale sans port, permissions déléguées, aucun secret', () => {
    const r = m365Requirements({ invitation: true, mail: true });
    expect(r.redirectUri).toBe('http://localhost');
    expect(M365_REDIRECT_URI).toBe('http://localhost');
    expect(r.platform).toMatch(/mobiles et de bureau/);
    expect(r.permissions.map((p) => p.scope)).toEqual(m365Scopes({ invitation: true, mail: true }));
    expect(r.toProvide).toEqual(['Identifiant d’application (client)', 'Identifiant de l’annuaire (locataire)']);
    expect(r.notes.join(' ')).toMatch(/Aucun secret d’application/);
  });

  it('configuration : identifiant et annuaire contrôlés ; https exigé hors du poste ; origine seule', () => {
    expect(m365ConfigProblems(OK)).toEqual([]);
    expect(m365ConfigProblems({ ...OK, tenant: '11111111-2222-4333-8444-555555555555' })).toEqual([]);
    expect(m365ConfigProblems({ ...OK, clientId: 'mon-appli' })[0]).toMatch(/Identifiant d’application invalide/);
    expect(m365ConfigProblems({ ...OK, tenant: 'a/b' })[0]).toMatch(/Annuaire invalide/);
    expect(m365ConfigProblems({ ...OK, authority: 'http://login.exemple.test' }).join(' ')).toMatch(/Adresse de connexion : Liaison non chiffrée/);
    expect(m365ConfigProblems({ ...OK, graph: 'http://graph.exemple.test' }).join(' ')).toMatch(/Adresse de Microsoft Graph : Liaison non chiffrée/);
    expect(m365ConfigProblems({ ...OK, graph: 'https://graph.microsoft.com/v1.0' }).join(' ')).toMatch(/origine seule/);
    expect(m365ConfigProblems({ ...OK, authority: 'https://moi:secret@login.exemple.test' }).join(' ')).toMatch(/identifiant ni de mot de passe/);
    // Boucle locale (essais) : http accepté, rien ne quitte le poste.
    expect(m365ConfigProblems({ ...OK, authority: 'http://127.0.0.1:4000', graph: 'http://127.0.0.1:4001' })).toEqual([]);
    expect(m365Endpoints(OK)).toEqual({
      authorization: 'https://login.microsoftonline.com/exemple.onmicrosoft.com/oauth2/v2.0/authorize',
      token: 'https://login.microsoftonline.com/exemple.onmicrosoft.com/oauth2/v2.0/token',
      api: 'https://graph.microsoft.com/v1.0/',
    });
  });

  it('catalogue : capacités du chantier seulement ; état laissé « conçu » jusqu’à l’intégration (demande M365-D4), jamais « vérifié »', () => {
    const d = CONNECTOR_CATALOG.find((c) => c.id === 'microsoft-graph')!;
    expect(d.verification).toBeUndefined();
    expect(d.status).not.toBe('verified');
    expect(d.capabilities.join(' ')).toMatch(/agenda Outlook.*invitation Outlook et courriel.*PKCE/);
    expect(d.capabilities.join(' ')).not.toMatch(/Planner|OneDrive|SharePoint/);
    expect(d.alsoFamilies).toEqual(['Messagerie']);
    // À l'intégration (M365-D4) : `simulated`, preuve `tests/integration/conn-m365-outlook.test.ts`, libellé « testé sur serveur simulé ».
    expect([d.status, d.evidence, connectorStatusLabel(d)]).toEqual(['designed', null, 'conçu']);
  });
});

const RAW = {
  id: 'AAMk-1',
  iCalUId: '040000008200E00074C5B7101A82E008-1',
  subject: 'Comité de pilotage ; point, virgule',
  bodyPreview: 'Ordre du jour\nen deux lignes',
  start: { dateTime: '2026-11-20T09:30:00.0000000', timeZone: 'Europe/Paris' },
  end: { dateTime: '2026-11-20T10:30:00.0000000', timeZone: 'Europe/Paris' },
  location: { displayName: 'Salle B' },
  categories: ['Projet'],
  lastModifiedDateTime: '2026-11-18T08:00:00Z',
};

describe('Microsoft 365 : événements Graph → agenda iCalendar', () => {
  it('événement daté, fuseau gardé, lieu dans la description ; relu par le lecteur ICS existant', () => {
    const { event, problem } = readGraphEvent(RAW);
    expect(problem).toBeNull();
    const { ics, written } = graphEventsToIcs({ calendarName: 'Agenda Outlook', events: [event!], stamp: '2026-11-18T10:00:00.000Z' });
    expect(written).toBe(1);
    expect(ics).toContain(`PRODID:${M365_ICS_PRODID}`);
    const parsed = parseIcs(ics);
    expect(parsed.problems).toEqual([]);
    expect(parsed.events).toHaveLength(1);
    expect(parsed.events[0]).toMatchObject({
      uid: RAW.iCalUId,
      summary: 'Comité de pilotage ; point, virgule',
      description: 'Ordre du jour\nen deux lignes\nLieu : Salle B',
      date: '2026-11-20',
      time: '09:30',
      timeZone: 'Europe/Paris',
      endTime: '10:30',
      recurring: false,
      categories: ['Projet'],
    });
  });

  it('journée entière, UTC, annulé ; doublon écarté ; forme inattendue refusée, jamais devinée', () => {
    const allDay = readGraphEvent({ id: 'j', subject: 'Séminaire', isAllDay: true, start: { dateTime: '2026-11-23T00:00:00.0000000', timeZone: 'UTC' }, end: { dateTime: '2026-11-24T00:00:00.0000000', timeZone: 'UTC' } }).event!;
    const utc = readGraphEvent({ id: 'u', subject: 'Point', isCancelled: true, start: { dateTime: '2026-11-24T14:00:00' }, end: { dateTime: '2026-11-24T14:30:00' } }).event!;
    const out = graphEventsToIcs({ calendarName: 'A', events: [allDay, utc, { ...utc }], stamp: '2026-11-18T10:00:00.000Z' });
    expect(out).toMatchObject({ written: 2, duplicates: 1 });
    const parsed = parseIcs(out.ics);
    expect(parsed.problems).toEqual([]);
    expect(parsed.events.map((e) => [e.uid, e.date, e.time, e.timeZone, e.endDate, e.status])).toEqual([
      ['j', '2026-11-23', null, null, '2026-11-24', null],
      ['u', '2026-11-24', '14:00', 'UTC', '2026-11-24', 'CANCELLED'],
    ]);
    expect(readGraphEvent({ subject: 'x', start: { dateTime: '2026-11-24T14:00:00' }, end: { dateTime: '2026-11-24T15:00:00' } })).toMatchObject({ event: null, problem: 'événement sans identifiant' });
    expect(readGraphEvent({ id: 'a', subject: 'x', start: { dateTime: 'demain' }, end: {} }).problem).toMatch(/date illisible/);
    expect(readGraphEvent({ id: 'a', subject: 'x', start: { dateTime: '2026-11-24T14:00:00', timeZone: 'Europe/Paris:20260101\r\nATTENDEE' }, end: { dateTime: '2026-11-24T15:00:00' } }).problem).toMatch(/fuseau illisible/);
  });

  it('un identifiant ou un texte ne peut pas injecter une ligne dans l’agenda', () => {
    const e = readGraphEvent({ ...RAW, iCalUId: 'x\r\nSUMMARY:injecté', subject: 'Titre\r\nSTATUS:CANCELLED' }).event!;
    const parsed = parseIcs(graphEventsToIcs({ calendarName: 'A', events: [e], stamp: '2026-11-18T10:00:00.000Z' }).ics);
    expect(parsed.events).toHaveLength(1);
    expect(parsed.events[0]).toMatchObject({ uid: 'xSUMMARY:injecté', summary: 'Titre\nSTATUS:CANCELLED', status: null });
  });
});

describe('Microsoft 365 : invitation', () => {
  const input = { subject: ' Comité ', body: 'Bonjour,\nordre du jour joint.', start: '2026-11-20T09:30', end: '2026-11-20T10:30', timeZone: 'Europe/Paris', location: 'Salle B', attendees: ['alice@exemple.test', 'bob@exemple.test'] };

  it('corps exact : objet, texte brut, heures civiles et fuseau, invités, identifiant d’idempotence', () => {
    expect(invitationProblems(input)).toEqual([]);
    const tx = invitationTransactionId('ab12/+=cd');
    expect(tx).toBe('pos-ab12cd');
    expect(JSON.parse(invitationRequest(input, tx))).toEqual({
      subject: 'Comité',
      body: { contentType: 'text', content: 'Bonjour,\nordre du jour joint.' },
      start: { dateTime: '2026-11-20T09:30:00', timeZone: 'Europe/Paris' },
      end: { dateTime: '2026-11-20T10:30:00', timeZone: 'Europe/Paris' },
      location: { displayName: 'Salle B' },
      attendees: [
        { emailAddress: { address: 'alice@exemple.test' }, type: 'required' },
        { emailAddress: { address: 'bob@exemple.test' }, type: 'required' },
      ],
      transactionId: 'pos-ab12cd',
    });
    expect(JSON.parse(invitationRequest({ ...input, location: ' ' }, tx))).not.toHaveProperty('location');
  });

  it('refus : fin avant le début, date impossible, invité invalide ou en double, aucun invité', () => {
    expect(invitationProblems({ ...input, end: '2026-11-20T09:30' })).toEqual(['La fin doit être après le début.']);
    expect(invitationProblems({ ...input, start: '2026-02-30T09:30' })).toEqual(['Date ou heure invalide : AAAA-MM-JJTHH:MM attendu.']);
    expect(invitationProblems({ ...input, attendees: ['alice@exemple.test', 'pas une adresse', 'a@b.c\r\nBcc: x@y.z'] })[0]).toMatch(/^Adresses invalides : pas une adresse/);
    expect(invitationProblems({ ...input, attendees: ['Alice@exemple.test', 'alice@exemple.test'] })).toEqual(['Un invité figure deux fois.']);
    expect(invitationProblems({ ...input, attendees: [] })).toEqual(['Aucun invité.']);
    expect(invitationProblems({ ...input, timeZone: 'Europe/Paris"' })).toEqual(['Fuseau horaire invalide.']);
  });
});
