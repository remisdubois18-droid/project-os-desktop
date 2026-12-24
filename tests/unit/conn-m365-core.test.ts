/**
 * Chantier CONN-M365 — cœur pur : permissions demandées au plus juste et liste à déclarer par le service informatique,
 * contrôle de la configuration saisie, traduction des événements Graph en agenda iCalendar relu par le lecteur ICS
 * existant (aucun second lecteur), corps exact d'une invitation.
 */
import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parseIcs } from '../../src/core/connectors/ics';
import { CONNECTOR_CATALOG, connectorStatusLabel } from '../../src/core/connectors/catalog';
import { M365_REDIRECT_URI, m365ConfigProblems, m365Endpoints, m365Requirements, m365Scopes } from '../../src/core/connectors/microsoft/config';
import { M365_ICS_PRODID, agendaWhen, graphEventsToIcs, readGraphEvent, selectAgendaEvents } from '../../src/core/connectors/microsoft/events';
import { invitationDefaults, invitationProblems, invitationRequest, invitationTransactionId } from '../../src/core/connectors/microsoft/invitation';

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

  it('catalogue : capacités du chantier seulement ; état « testé sur serveur simulé », preuve citée, jamais « vérifié » (CONN-M365-2, M365-D4)', () => {
    const d = CONNECTOR_CATALOG.find((c) => c.id === 'microsoft-graph')!;
    expect(d.verification).toBeUndefined();
    expect(d.status).not.toBe('verified');
    expect(d.capabilities.join(' ')).toMatch(/agenda Outlook.*invitation Outlook.*Teams.*courriel.*PKCE/);
    // D-358 (US-039) : Teams, OneDrive/SharePoint et Planner rejoignent le connecteur.
    expect(d.capabilities.join(' ')).toMatch(/Teams.*OneDrive.*SharePoint.*Planner/s);
    expect(d.alsoFamilies).toEqual(['Messagerie']);
    expect([d.status, d.evidence, connectorStatusLabel(d)]).toEqual(['simulated', 'tests/integration/conn-m365-outlook.test.ts', 'à essayer avec votre compte']);
    expect(existsSync(d.evidence!)).toBe(true);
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

describe('Microsoft 365, relance 1 : confidentialité, doublons, date et heure', () => {
  const ev = (id: string, over: Record<string, unknown> = {}) =>
    readGraphEvent({ id: `g-${id}`, iCalUId: `uid-${id}`, subject: `Sujet ${id}`, start: { dateTime: '2026-11-20T09:30:00.0000000', timeZone: 'Europe/Paris' }, end: { dateTime: '2026-11-20T10:30:00.0000000', timeZone: 'Europe/Paris' }, ...over }).event!;

  it('confidentialité lue : absente = normale ; valeur inconnue tenue pour privée ; casse indifférente', () => {
    expect(ev('a').sensitivity).toBe('normal');
    expect(ev('a', { sensitivity: 'Private' }).sensitivity).toBe('private');
    expect(ev('a', { sensitivity: 'personal' }).sensitivity).toBe('personal');
    expect(ev('a', { sensitivity: 'confidential' }).sensitivity).toBe('confidential');
    expect(ev('a', { sensitivity: 'secretDefense' }).sensitivity).toBe('private');
    expect(ev('a', { sensitivity: 42 }).sensitivity).toBe('normal');
    expect(ev('a').graphId).toBe('g-a');
  });

  it('tri du relevé : non « normal » écarté par défaut, gardé sur demande ; événement déjà lié jamais gardé (par iCalUId ou par identifiant)', () => {
    const events = [ev('1'), ev('2', { sensitivity: 'private' }), ev('3', { sensitivity: 'personal' }), ev('4', { sensitivity: 'confidential' }), ev('5'), ev('6'), ev('7', { sensitivity: 'private' })];
    const none = { linkedUids: new Set<string>(), linkedIds: new Set<string>() };
    const byDefault = selectAgendaEvents(events, { includeSensitive: false, ...none });
    expect(byDefault.kept.map((e) => e.uid)).toEqual(['uid-1', 'uid-5', 'uid-6']);
    expect([byDefault.withheld, byDefault.linked]).toEqual([4, 0]);
    const asked = selectAgendaEvents(events, { includeSensitive: true, ...none });
    expect([asked.kept.length, asked.withheld]).toEqual([7, 0]);
    const linked = selectAgendaEvents(events, { includeSensitive: true, linkedUids: new Set(['uid-5']), linkedIds: new Set(['g-6', 'g-7', '']) });
    expect(linked.kept.map((e) => e.uid)).toEqual(['uid-1', 'uid-2', 'uid-3', 'uid-4']);
    expect([linked.withheld, linked.linked]).toEqual([0, 3]);
    // Un événement sans identifiant Graph n'est jamais « lié » par une chaîne vide.
    const noId = readGraphEvent({ iCalUId: 'uid-x', subject: 'x', start: { dateTime: '2026-11-20T09:30:00' }, end: { dateTime: '2026-11-20T10:30:00' } }).event!;
    expect(selectAgendaEvents([noId], { includeSensitive: false, linkedUids: new Set(), linkedIds: new Set(['']) }).kept).toHaveLength(1);
  });

  it('date et heure montrées : même jour, plusieurs jours, journée entière (fin exclusive ramenée au dernier jour)', () => {
    expect(agendaWhen({ start: '2026-11-20T09:30:00', end: '2026-11-20T10:30:00', allDay: false })).toBe('20/11/2026, 09:30 – 10:30');
    expect(agendaWhen({ start: '2026-11-20T22:00:00', end: '2026-11-21T01:00:00', allDay: false })).toBe('du 20/11/2026 22:00 au 21/11/2026 01:00');
    expect(agendaWhen({ start: '2026-11-23T00:00:00', end: '2026-11-24T00:00:00', allDay: true })).toBe('23/11/2026, journée entière');
    expect(agendaWhen({ start: '2026-11-23T00:00:00', end: '2026-11-26T00:00:00', allDay: true })).toBe('du 23/11/2026 au 25/11/2026, journées entières');
  });

  it('heures proposées pour l’invitation : celles de la réunion si elle en porte ; sinon vides, jamais inventées', () => {
    expect(invitationDefaults('2026-11-20')).toEqual({ date: '2026-11-20', start: '', end: '' });
    expect(invitationDefaults('2026-11-20T14:15')).toEqual({ date: '2026-11-20', start: '14:15', end: '15:15' });
    expect(invitationDefaults('2026-11-20T14:15:00.000Z')).toEqual({ date: '2026-11-20', start: '14:15', end: '15:15' });
    expect(invitationDefaults('2026-11-20T23:30')).toEqual({ date: '2026-11-20', start: '23:30', end: '23:59' });
    expect(invitationDefaults('2026-11-20T29:99')).toEqual({ date: '2026-11-20', start: '', end: '' });
    expect(invitationDefaults(undefined)).toEqual({ date: '', start: '', end: '' });
    expect(invitationDefaults('demain')).toEqual({ date: '', start: '', end: '' });
  });
});
