/**
 * Mandat D-288, tranche ti-invitation (TI-0 partie `.ics`, TI-Autre, TI-5) — règles pures, données fictives :
 * - lecture des champs `URL`, `LOCATION`, `CONFERENCE`, `X-MICROSOFT-SKYPETEAMSMEETINGURL` par le lecteur iCalendar partagé ;
 * - plateforme reconnue d'après le lien (hôte exact ou sous-domaine, jamais un hôte qui ne fait que le contenir) ;
 * - capacités par plateforme : « à qualifier » tant qu'aucun fichier réel n'a été joué, « sans source » pour une autre plateforme ;
 * - invitation lue : titre, date, heure, fuseau, lien jugé par la règle unique, plateforme ; fichier hostile ou mal formé refusé
 *   avec un motif nommé ; taille bornée ;
 * - message à copier pour demander le compte rendu à l'hôte (sans le lien, qui peut porter un code) ;
 * - mention « séance sans source orale » du compte rendu.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parseIcs } from '../../src/core/connectors/ics';
import { resolveMeetingsConfig } from '../../src/core/meetings/config';
import {
  INVITATION_MAX_BYTES,
  INVITATION_REFUSALS,
  MEETING_PLATFORM_LABELS,
  hostRequestMessage,
  invitationTimeSentence,
  meetingPlatform,
  platformCapabilities,
  readInvitation,
} from '../../src/core/meetings/invitation';
import { INVITATION_SERIES_TEXTS } from '../../src/core/meetings/invitation-series';
import { buildMinutes, NO_SPOKEN_SOURCE_KEY, NO_SPOKEN_SOURCE_MENTION, type MinutesInput } from '../../src/core/meetings/minutes';
import { BUILTIN_METHODS } from '../../src/core/methods/builtin';

const fixture = (name: string) => readFileSync(join(__dirname, '..', 'fixtures', 'mandat-ti-invitation', name), 'utf8');
const TEAMS = 'https://teams.microsoft.com/l/meetup-join/19%3ameeting_COPILFICTIF%40thread.v2/0?context=fictif';
const PARIS = { timeZone: 'Europe/Paris' };

describe('lecteur iCalendar : champs de lien (ajout seul)', () => {
  it('lit X-MICROSOFT-SKYPETEAMSMEETINGURL, LOCATION, URL et CONFERENCE ; les autres champs inchangés', () => {
    const teams = parseIcs(fixture('teams.ics')).events[0]!;
    expect(teams.teamsMeetingUrl).toBe(TEAMS);
    expect(teams.location).toBe('Réunion Microsoft Teams');
    expect(teams.summary).toBe('COPIL du partenaire, lot 2');
    expect([teams.date, teams.time, teams.timeZone]).toEqual(['2027-01-12', '14:00', 'Romance Standard Time']);
    const meet = parseIcs(fixture('meet.ics')).events[0]!;
    expect(meet.conference).toEqual(['https://meet.google.com/abc-defg-hij']);
    expect(meet.url).toBe('https://agenda.partenaire.example.invalid/evenement/42');
    expect(parseIcs(fixture('zoom.ics')).events[0]!.location).toBe('https://partenaire.zoom.us/j/0000000000?pwd=Fictif');
  });

  it('un événement sans ces champs ne les porte pas (lecture existante inchangée)', () => {
    const e = parseIcs('BEGIN:VCALENDAR\r\nBEGIN:VEVENT\r\nUID:x\r\nDTSTART;VALUE=DATE:20270101\r\nEND:VEVENT\r\nEND:VCALENDAR\r\n').events[0]!;
    expect('url' in e || 'location' in e || 'conference' in e || 'teamsMeetingUrl' in e).toBe(false);
  });
});

describe('plateforme d’après le lien', () => {
  it.each([
    [TEAMS, 'teams'],
    ['https://teams.live.com/meet/9000000000000', 'teams'],
    ['https://teams.cloud.microsoft/meet/9000000000000?p=Fictif', 'teams'],
    ['https://partenaire.zoom.us/j/0000000000?pwd=Fictif', 'zoom'],
    ['https://zoom.us/j/0000000000', 'zoom'],
    ['https://meet.google.com/abc-defg-hij', 'meet'],
    ['https://partenaire.webex.com/meet/claire', 'webex'],
    ['https://visio.partenaire.example.invalid/salle', 'other'],
    ['https://teams.microsoft.com.piege.example.invalid/x', 'other'],
    ['https://fauxzoom.us/j/1', 'other'],
  ])('%s → %s', (link, platform) => {
    expect(meetingPlatform(link)).toBe(platform);
  });

  it('sans lien, ou lien refusé par la règle unique : aucune plateforme', () => {
    expect(meetingPlatform(null)).toBeNull();
    expect(meetingPlatform('')).toBeNull();
    expect(meetingPlatform('javascript:alert(1)')).toBeNull();
    expect(meetingPlatform('mailto:marie@example.invalid')).toBeNull();
  });
});

describe('capacités par plateforme (TI-Autre)', () => {
  it('plateforme reconnue : tout « à qualifier », rien de « prouvé » tant qu’aucun fichier réel n’a été joué', () => {
    for (const p of ['teams', 'zoom', 'meet', 'webex'] as const) {
      const caps = platformCapabilities(p);
      expect(caps.map((c) => c.key)).toEqual(['recording', 'transcript', 'minutes']);
      expect(caps.every((c) => c.state === 'to_qualify')).toBe(true);
    }
  });
  it('autre plateforme ou aucun lien : « sans source »', () => {
    expect(platformCapabilities('other').every((c) => c.state === 'no_source')).toBe(true);
    expect(platformCapabilities(null).every((c) => c.state === 'no_source')).toBe(true);
  });
});

describe('invitation lue (TI-0, partie .ics)', () => {
  it('Teams : titre, date, heure, fuseau, lien, plateforme', () => {
    const r = readInvitation(fixture('teams.ics'));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.invitation).toMatchObject({ title: 'COPIL du partenaire, lot 2', date: '2027-01-12', time: '14:00', timeZone: 'Romance Standard Time', accessLink: TEAMS, platform: 'teams' });
    expect(r.invitation.problems).toEqual([]);
    expect(invitationTimeSentence(r.invitation)).toBe('Heure de l’invitation : 14:00 (fuseau Romance Standard Time).');
  });

  it('Zoom par LOCATION, Meet par CONFERENCE (préféré à URL), autre plateforme par URL, journée entière', () => {
    const zoom = readInvitation(fixture('zoom.ics'), undefined, PARIS);
    expect(zoom.ok && [zoom.invitation.platform, zoom.invitation.date, zoom.invitation.time, zoom.invitation.timeZone, zoom.invitation.fromUtc]).toEqual(['zoom', '2027-01-15', '10:00', null, true]);
    const meet = readInvitation(fixture('meet.ics'));
    expect(meet.ok && [meet.invitation.accessLink, meet.invitation.platform]).toEqual(['https://meet.google.com/abc-defg-hij', 'meet']);
    const other = readInvitation(fixture('autre.ics'));
    expect(other.ok && [other.invitation.platform, other.invitation.time, other.invitation.date]).toEqual(['other', null, '2027-01-25']);
    expect(other.ok && invitationTimeSentence(other.invitation)).toBeNull();
  });

  it('liens hostiles écartés (javascript:, file:) sans les recopier : réunion lue sans lien, motif nommé', () => {
    const r = readInvitation(fixture('lien-hostile.ics'));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.invitation.accessLink).toBeNull();
    expect(r.invitation.platform).toBeNull();
    expect(r.invitation.problems).toEqual([INVITATION_REFUSALS.linkDropped]);
    expect(JSON.stringify(r)).not.toContain('javascript');
    expect(JSON.stringify(r)).not.toContain('calc.exe');
  });

  it('fichier illisible, vide, binaire, trop gros, deux réunions, annulation : refus nommé', () => {
    expect(readInvitation(fixture('illisible.ics'))).toEqual({ ok: false, refusal: INVITATION_REFUSALS.notCalendar });
    expect(readInvitation('')).toEqual({ ok: false, refusal: INVITATION_REFUSALS.notCalendar });
    expect(readInvitation('BEGIN:VCALENDAR\u0000\r\nEND:VCALENDAR')).toEqual({ ok: false, refusal: INVITATION_REFUSALS.notCalendar });
    expect(readInvitation('BEGIN:VCALENDAR\r\nEND:VCALENDAR\r\n')).toEqual({ ok: false, refusal: INVITATION_REFUSALS.noMeeting });
    expect(readInvitation(fixture('deux-reunions.ics'))).toEqual({ ok: false, refusal: INVITATION_REFUSALS.several(2) });
    expect(readInvitation(fixture('annulation.ics'))).toEqual({ ok: false, refusal: INVITATION_REFUSALS.cancelled });
    const big = fixture('teams.ics') + 'X'.repeat(INVITATION_MAX_BYTES);
    expect(readInvitation(big)).toEqual({ ok: false, refusal: INVITATION_REFUSALS.tooLarge });
    expect(readInvitation('x', INVITATION_MAX_BYTES + 1)).toEqual({ ok: false, refusal: INVITATION_REFUSALS.tooLarge });
  });

  it('lien écrit dans LOCATION suivi de ponctuation : ponctuation retirée avant le jugement', () => {
    const r = readInvitation('BEGIN:VCALENDAR\r\nBEGIN:VEVENT\r\nUID:p\r\nSUMMARY:Atelier\r\nDTSTART:20270112T140000Z\r\nLOCATION:https://x.zoom.us/j/123\\, Salle B\r\nEND:VEVENT\r\nEND:VCALENDAR\r\n');
    expect(r.ok && [r.invitation.accessLink, r.invitation.platform]).toEqual(['https://x.zoom.us/j/123', 'zoom']);
    const p = readInvitation('BEGIN:VCALENDAR\r\nBEGIN:VEVENT\r\nUID:p\r\nSUMMARY:Atelier\r\nDTSTART:20270112T140000Z\r\nLOCATION:Visio (https://meet.google.com/abc-defg-hij).\r\nEND:VEVENT\r\nEND:VCALENDAR\r\n');
    expect(p.ok && p.invitation.accessLink).toBe('https://meet.google.com/abc-defg-hij');
  });

  it('annulation écrite seulement au niveau de l’agenda (METHOD:CANCEL) : refus', () => {
    expect(readInvitation('BEGIN:VCALENDAR\r\nMETHOD:CANCEL\r\nBEGIN:VEVENT\r\nUID:a\r\nSUMMARY:COPIL\r\nDTSTART:20270112T140000Z\r\nEND:VEVENT\r\nEND:VCALENDAR\r\n')).toEqual({ ok: false, refusal: INVITATION_REFUSALS.cancelled });
  });

  it('titre borné à 500 caractères, caractères de contrôle retirés ; répétition reprise comme une série (R2, D-480)', () => {
    const long = 'A'.repeat(600);
    const r = readInvitation(`BEGIN:VCALENDAR\r\nBEGIN:VEVENT\r\nUID:r\r\nSUMMARY:${long}\r\nDTSTART:20270112T140000Z\r\nRRULE:FREQ=WEEKLY\r\nEND:VEVENT\r\nEND:VCALENDAR\r\n`, undefined, PARIS);
    expect(r.ok && r.invitation.title.length).toBe(500);
    // R3 (D-481) : les heures sont aussi lues (ici en heure universelle, sans fin écrite : dit).
    expect(r.ok && r.invitation.problems[0]).toBe(INVITATION_REFUSALS.titleCut);
    expect(r.ok && r.invitation.repeat).toMatchObject({ rhythm: 'weekly', end: { kind: 'endless' }, skip: [], moves: [] });
    const c = readInvitation('BEGIN:VCALENDAR\r\nBEGIN:VEVENT\r\nUID:c\r\nSUMMARY:CO\u0007PIL\\n suite\r\nDTSTART:20270112T140000Z\r\nEND:VEVENT\r\nEND:VCALENDAR\r\n');
    expect(c.ok && c.invitation.title).toBe('COPIL suite');
  });
});

describe('relance 1 : heure UTC, exceptions de récurrence, liens dans DESCRIPTION et X-GOOGLE-CONFERENCE', () => {
  it('heure UTC convertie vers l’heure du poste, y compris près de minuit (jour suivant)', () => {
    const r = readInvitation(fixture('teams-description.ics'), undefined, PARIS);
    expect(r.ok && [r.invitation.date, r.invitation.time, r.invitation.timeZone, r.invitation.fromUtc]).toEqual(['2027-01-15', '00:30', null, true]);
    expect(r.ok && invitationTimeSentence(r.invitation)).toBe('Heure de l’invitation : 00:30 (heure du poste, convertie depuis UTC).');
    const ny = readInvitation(fixture('teams-description.ics'), undefined, { timeZone: 'America/New_York' });
    expect(ny.ok && [ny.invitation.date, ny.invitation.time]).toEqual(['2027-01-14', '18:30']);
    // Heure avec fuseau nommé : gardée telle qu'écrite (aucune conversion).
    const t = readInvitation(fixture('teams.ics'), undefined, { timeZone: 'America/New_York' });
    expect(t.ok && [t.invitation.date, t.invitation.time, t.invitation.fromUtc]).toEqual(['2027-01-12', '14:00', false]);
  });

  it('série avec une exception (même UID, RECURRENCE-ID écrit avant) : l’événement principal est repris, l’exception devient une séance déplacée (R2)', () => {
    const r = readInvitation(fixture('serie-exception.ics'), undefined, PARIS);
    expect(r.ok && [r.invitation.title, r.invitation.date, r.invitation.time, r.invitation.platform]).toEqual(['Point hebdomadaire', '2027-02-02', '10:00', 'teams']);
    // R3 (D-481) : l'heure de la séance déplacée est reprise sur elle (plus de « reportez cette heure »).
    expect(r.ok && r.invitation.repeat).toEqual({
      rhythm: 'weekly',
      end: { kind: 'count', count: 10 },
      skip: [],
      moves: [{ date: '2027-02-09', to: '2027-02-10' }],
      hours: { start: '10:00', end: '11:00', timeZone: 'Europe/Paris', sessions: [{ date: '2027-02-09', hours: { start: '15:00', end: '16:00', timeZone: 'Europe/Paris' } }] },
    });
    expect(r.ok && r.invitation.problems).toEqual([INVITATION_SERIES_TEXTS.otherTitle('2027-02-09', 'Point hebdomadaire (déplacé)')]);
    const parsed = parseIcs(fixture('serie-exception.ics')).events;
    expect(parsed.map((e) => [e.summary, e.recurrenceId ?? null])).toEqual([['Point hebdomadaire', null]]);
  });

  it('lien Teams écrit seulement dans DESCRIPTION : repris, de préférence à URL et à un lien d’aide', () => {
    const r = readInvitation(fixture('teams-description.ics'), undefined, PARIS);
    expect(r.ok && [r.invitation.accessLink, r.invitation.platform]).toEqual(['https://teams.microsoft.com/l/meetup-join/19%3ameeting_COTECHFICTIF%40thread.v2/0?context=fictif', 'teams']);
  });

  it('Google Agenda : X-GOOGLE-CONFERENCE lu ; le lien d’aide de la description n’est pas pris', () => {
    expect(parseIcs(fixture('google-agenda.ics')).events[0]!.googleConference).toBe('https://meet.google.com/xyz-abcd-efg');
    const r = readInvitation(fixture('google-agenda.ics'), undefined, PARIS);
    expect(r.ok && [r.invitation.title, r.invitation.accessLink, r.invitation.platform, r.invitation.time]).toEqual(['Point d’étape du lot 3', 'https://meet.google.com/xyz-abcd-efg', 'meet', '10:00']);
    // Lien écrit seulement en X-GOOGLE-CONFERENCE (description sans lien) : repris.
    const only = readInvitation(fixture('google-agenda.ics').replace(/^DESCRIPTION:.*\r\n/m, ''), undefined, PARIS);
    expect(only.ok && only.invitation.accessLink).toBe('https://meet.google.com/xyz-abcd-efg');
  });

  it('DESCRIPTION : seuls les liens d’une plateforme reconnue (domaine exact) sont pris', () => {
    const ev = (desc: string) => `BEGIN:VCALENDAR\r\nBEGIN:VEVENT\r\nUID:d\r\nSUMMARY:Revue\r\nDTSTART;VALUE=DATE:20270125\r\nDESCRIPTION:${desc}\r\nEND:VEVENT\r\nEND:VCALENDAR\r\n`;
    const other = readInvitation(ev('Lien : https://visio.partenaire.example.invalid/salle'));
    expect(other.ok && [other.invitation.accessLink, other.invitation.problems]).toEqual([null, []]);
    const trap = readInvitation(ev('Lien : https://teams.microsoft.com.piege.example.invalid/x'));
    expect(trap.ok && trap.invitation.accessLink).toBeNull();
    const zoom = readInvitation(ev('Rejoindre Zoom : https://partenaire.zoom.us/j/0000000000.'));
    expect(zoom.ok && [zoom.invitation.accessLink, zoom.invitation.platform]).toEqual(['https://partenaire.zoom.us/j/0000000000', 'zoom']);
  });
});

describe('message à copier pour l’hôte (TI-5)', () => {
  it('reprend titre, date et plateforme, jamais le lien', () => {
    const m = hostRequestMessage({ title: 'COPIL du partenaire', date: '2027-01-12', platform: 'teams' });
    expect(m).toContain('« COPIL du partenaire »');
    expect(m).toContain('12/01/2027');
    expect(m).toContain(MEETING_PLATFORM_LABELS.teams);
    expect(m).toMatch(/compte rendu/);
    expect(m).toMatch(/transcription/);
    expect(m).not.toMatch(/https?:/);
    expect(m).not.toContain('(s)');
    const bare = hostRequestMessage({ title: 'Revue', date: null, platform: null });
    expect(bare).not.toContain('undefined');
    expect(bare).not.toContain('null');
  });
});

describe('compte rendu : mention « séance sans source orale » (TI-5)', () => {
  const def = BUILTIN_METHODS.find((m) => m.key === 'builtin.simple')!;
  const config = resolveMeetingsConfig(def).config;
  const base = (over: Partial<MinutesInput>): MinutesInput => ({
    method: def,
    meetingType: config.meetingTypes[0]!,
    meeting: { id: 'm', projectId: 'p', ref: 'R-1', title: 'COPIL', typeKey: 'reunion', fields: {} } as never,
    agenda: [],
    participants: [],
    generalNotes: 'Notes de Claire.',
    proposals: [],
    resultItems: new Map(),
    ...over,
  });

  it('séance à distance sans texte parlé : la mention est dite, après la section des faits', () => {
    const sections = buildMinutes(base({ withoutSpokenSource: true }));
    const at = sections.findIndex((s) => s.key === NO_SPOKEN_SOURCE_KEY);
    expect(at).toBeGreaterThan(-1);
    expect(sections[at]!.body).toBe(NO_SPOKEN_SOURCE_MENTION);
    const facts = sections.findIndex((s) => s.kind === 'facts');
    if (facts >= 0) expect(at).toBe(facts + 1);
  });

  it('séance à distance avec un texte parlé repris : aucune mention', () => {
    const spoken = { recordingId: 'r', transcriptId: 't', version: 1, textSha256: 'x', segments: [{ startMs: 0, endMs: 1000, text: 'Bonjour à tous.' }], marks: [] };
    const sections = buildMinutes(base({ withoutSpokenSource: true, mode: 'transcription', spoken }));
    expect(sections.some((s) => s.key === NO_SPOKEN_SOURCE_KEY)).toBe(false);
  });

  it('sans le drapeau : compte rendu inchangé (le service ne le pose pas encore : passage demandé)', () => {
    const before = buildMinutes(base({}));
    expect(before.some((s) => s.key === NO_SPOKEN_SOURCE_KEY)).toBe(false);
    expect(buildMinutes(base({ withoutSpokenSource: false }))).toEqual(before);
  });
});
