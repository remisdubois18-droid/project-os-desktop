/** D-850 à D-853 : fuseaux décrits par un agenda, textes reçus, en-têtes et adresses des messages, noms reconnus à l'import. */
import { describe, expect, it } from 'vitest';
import { buildMessage, buildMessageWithAttachment, buildMessageWithCalendar, decodeWords, parseHeaders, snippetOf, validAddress, type OutgoingMail } from '../../src/backend/modules/connectors/mail-wire';
import { fileZones } from '../../src/core/connectors/agenda/file-zones';
import { IcsUnreadable, editResource, occurrenceOf, readResource } from '../../src/core/connectors/agenda/ics-resource';
import { zoneOffsetMinutes } from '../../src/core/connectors/ics';
import type { AgendaUnread } from '../../src/core/connectors/agenda/port';
import { validInvitee } from '../../src/core/connectors/microsoft/invitation';
import { readableMessage } from '../../src/core/connectors/send-choice';
import { onceEach } from '../../src/core/domain/mail-address';
import { receivedTitle } from '../../src/core/domain/text';
import { importTargets, suggestMapping } from '../../src/core/imports';
import { phasesMethod, simpleMethod } from '../../src/core/methods/builtin';
import { METHOD_LIBRARY } from '../../src/core/methods/library';

const PARIS = 'Europe/Paris';
const zone = (name: string, parts: string[]) => ['BEGIN:VTIMEZONE', `TZID:${name}`, ...parts, 'END:VTIMEZONE'];
const change = (kind: 'STANDARD' | 'DAYLIGHT', from: string, to: string, rest: string[]) => [`BEGIN:${kind}`, `TZOFFSETFROM:${from}`, `TZOFFSETTO:${to}`, ...rest, `END:${kind}`];
const LIKE_PARIS = [
  ...change('STANDARD', '+0200', '+0100', ['DTSTART:16010101T030000', 'RRULE:FREQ=YEARLY;INTERVAL=1;BYDAY=-1SU;BYMONTH=10']),
  ...change('DAYLIGHT', '+0100', '+0200', ['DTSTART:16010101T020000', 'RRULE:FREQ=YEARLY;INTERVAL=1;BYDAY=-1SU;BYMONTH=3']),
];
const event = (uid: string, tz: string, day: string, extra: string[] = []) => ['BEGIN:VEVENT', `UID:${uid}`, `DTSTART;TZID=${tz}:${day}T090000`, `DTEND;TZID=${tz}:${day}T100000`, `SUMMARY:Titre ${uid}`, ...extra, 'END:VEVENT'];
const file = (...lines: string[][]) => ['BEGIN:VCALENDAR', ...lines.flat(), 'END:VCALENDAR'].join('\r\n');

describe('fuseau décrit par le fichier', () => {
  const read = (text: string, stationZone = PARIS, unread?: (e: AgendaUnread) => void) => readResource({ text, id: '/r.ics', etag: '"1"', stationZone, unread });

  it('mêmes décalages que le fuseau connu, heure par heure autour des changements', () => {
    const offset = fileZones(file(zone('Sur mesure', LIKE_PARIS))).get('Sur mesure')!;
    for (const day of ['2026-01-15', '2026-03-28', '2026-03-29', '2026-07-01', '2026-10-25', '2026-10-26', '2027-03-28'])
      for (let h = 0; h < 24; h++) {
        const at = Date.parse(`${day}T00:00:00Z`) + h * 3_600_000;
        expect(offset(at), `${day} ${h} h`).toBe(zoneOffsetMinutes(PARIS, at) * 60_000);
      }
  });

  it('règle arrêtée, dates citées, premier dimanche à partir du 8, et avant tout changement', () => {
    const offset = fileZones(
      file(zone('A', [
        ...change('DAYLIGHT', '-0500', '-0400', ['DTSTART:20070311T020000', 'RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=SU;BYMONTHDAY=8,9,10,11,12,13,14;UNTIL=20200308T070000Z']),
        ...change('STANDARD', '-0400', '-0500', ['DTSTART:20071104T020000', 'RDATE:20081102T020000,20201101T020000']),
      ])),
    ).get('A')!;
    const hours = (iso: string) => offset(Date.parse(iso)) / 3_600_000;
    expect([hours('2007-01-01T00:00:00Z'), hours('2009-03-08T06:59:00Z'), hours('2009-03-08T07:00:00Z'), hours('2020-12-01T00:00:00Z'), hours('2026-07-01T00:00:00Z')]).toEqual([-5, -5, -4, -5, -5]);
  });

  it('définition incomplète ou non comprise : fuseau inconnu, jamais approché', () => {
    for (const parts of [[], change('STANDARD', '', '+0100', ['DTSTART:20200101T000000']), change('STANDARD', '+0100', '+0100', ['DTSTART:20200101T000000', 'RRULE:FREQ=MONTHLY']), change('STANDARD', '+0100', '+0100', ['DTSTART:20201025T030000', 'RRULE:FREQ=YEARLY;BYDAY=-1SU']), change('STANDARD', '+0100', '+0100', ['DTSTART:20200101T000000', 'RRULE:FREQ=YEARLY;INTERVAL=2'])])
      expect(fileZones(file(zone('X', parts))).size).toBe(0);
  });

  it('l’événement prend l’heure du poste ; modifier son titre garde l’heure écrite', () => {
    const text = file(zone('Sur mesure\\, bureau', LIKE_PARIS), event('a', '"Sur mesure, bureau"', '20260710'));
    expect(read(text)[0]).toMatchObject({ start: { dateTime: '2026-07-10T09:00', timeZone: PARIS }, end: { dateTime: '2026-07-10T10:00', timeZone: PARIS } });
    expect(read(text, 'America/New_York')[0]!.start).toEqual({ dateTime: '2026-07-10T03:00', timeZone: 'America/New_York' });
    const [e] = read(text);
    expect(editResource(text, e!, { ownKey: 'a', title: 'Autre', description: '', location: '', start: e!.start, end: e!.end }, '2026-07-01T00:00:00.000Z')).toContain(':20260710T090000');
  });

  it('occurrence d’une série : retrouvée par la date écrite dans l’agenda', () => {
    const text = file(zone('Sur mesure', LIKE_PARIS), event('a', 'Sur mesure', '20260710', ['RECURRENCE-ID;TZID=Sur mesure:20260710T090000']));
    const events = read(text, 'America/New_York');
    expect(events[0]!.id).toBe('/r.ics#20260710T090000');
    expect(occurrenceOf(text, events[0]!.id, events)).toEqual(events[0]);
  });

  it('événement illisible : nommé, et les autres sont lus ; sans liste où le nommer, refus', () => {
    const text = file(event('a@project-os', 'Inconnu/Ailleurs', '20260710'), event('b', PARIS, '20260711'), event('c', 'Inconnu/Ailleurs', '20260712', ['CLASS:PRIVATE']));
    const unread: AgendaUnread[] = [];
    expect(read(text, PARIS, (e) => unread.push(e)).map((e) => e.uid)).toEqual(['b']);
    expect(unread).toMatchObject([{ ownKey: 'a@project-os', title: 'Titre a@project-os', date: '2026-07-10', reason: expect.stringContaining('fuseau horaire inconnu') }, { ownKey: null, title: '', private: true }]);
    expect(() => read(text)).toThrow(IcsUnreadable);
  });
});

describe('textes reçus', () => {
  it('titre : une ligne, sans signe invisible ; espaces et émojis gardés', () => {
    expect(receivedTitle(' Point\r\n\tprojet\u0000 \u202eA\u200bB\u2028fin ')).toBe('Point projet AB fin');
    expect(receivedTitle('Équipe\u00a0: 👩‍💻 ok')).toBe('Équipe\u00a0: 👩‍💻 ok');
  });

  const html = (s: string) => snippetOf(new Map([['content-type', 'text/html; charset=utf-8']]), Buffer.from(s));
  it('message en HTML : ni style, ni script, ni commentaire, même coupés par la fin de la lecture', () => {
    expect(html('<head><title>T</title><STYLE type="text/css">p > a{color:red}</style ></head><p>Bonjour</p><!-- a > b --><script>x("</p>")</script>à <b>tous</b>')).toBe('Bonjour à tous');
    expect(html('Bonjour<style>p{color:red}')).toBe('Bonjour');
    expect(html('Bonjour<!-- note')).toBe('Bonjour');
    expect(html('un<!-- note --!>deux<!-->trois<!--->quatre<!--!> note -->cinq')).toBe('un deux trois quatre cinq');
    expect(html('Bonjour <a href="htt')).toBe('Bonjour');
    expect(html('<p>2 < 3')).toBe('2 < 3');
  });
  it('texte caché : montré et annoncé', () => {
    for (const tag of ['<div style="display: none">', '<span style="font-size:0px">', '<p hidden>']) expect(html(`Bonjour ${tag}Secret`)).toBe('[Ce message contient du texte caché, montré ici.] Bonjour Secret');
    expect(html('<p style="font-size:0.9em">Bonjour</p>')).toBe('Bonjour');
    expect(html('<a title="un hidden x" style="overflow: hidden ">Bonjour</a>')).toBe('Bonjour');
  });
});

describe('messages envoyés', () => {
  const mail = (over: Partial<OutgoingMail> = {}): OutgoingMail => ({ from: 'camille@exemple.test', to: ['alice@exemple.test'], subject: 'Point', body: 'Bonjour', date: '2026-11-18T10:15:00.000Z', messageId: '<a@exemple.test>', ...over });
  const people = Array.from({ length: 100 }, (_, i) => `personne.numero${i}@service.exemple.test`);
  const BOUNDARY = '=_ProjectOS_0123456789abcdef';
  const builds: [string, (m: OutgoingMail) => string][] = [
    ['texte', buildMessage],
    ['pièce', (m) => buildMessageWithAttachment(m, { fileName: `${'é'.repeat(200)}.docx`, contentType: 'application/pdf', content: new Uint8Array(9) }, BOUNDARY)],
    ['invitation', (m) => buildMessageWithCalendar(m, 'BEGIN:VCALENDAR\r\nMETHOD:REQUEST\r\nEND:VCALENDAR\r\n', BOUNDARY)],
  ];

  it.each(builds)('%s : lignes courtes, destinataires et objet relus à l’identique', (_name, build) => {
    for (const subject of ['Réunion de suivi 👩‍💻 '.repeat(20).trim(), 'Point sur le  projet et ses suites '.repeat(12).trim(), 'x'.repeat(1500), 'Été']) {
      const text = build(mail({ to: people, subject }));
      const lines = text.split('\r\n');
      expect(Math.max(...lines.map((l) => l.length))).toBeLessThanOrEqual(998);
      const head = lines.slice(0, lines.indexOf(''));
      for (const l of head.slice(0, head.findIndex((x) => x.startsWith('Date:')))) expect(l.length).toBeLessThanOrEqual(76);
      for (const w of text.match(/=\?UTF-8\?B\?[^?]*\?=/g) ?? []) expect(w.length).toBeLessThanOrEqual(75);
      const raw = head.join('\r\n').replace(/\r\n(?=[ \t])/g, '');
      const field = (n: string) => new RegExp(`^${n}: (.*)$`, 'm').exec(raw)![1]!.trimEnd();
      expect(field('To').split(', ')).toEqual(people);
      expect(decodeWords(field('Subject'))).toBe(subject);
      // L'aperçu montré avant l'accord lit l'objet entier dans ce même message.
      expect(readableMessage(text)).toMatchObject({ subject, body: 'Bonjour' });
      expect(decodeWords(parseHeaders(head.join('\r\n')).get('subject')!)).toBe(subject);
    }
  });

  it('message court : forme inchangée ; nom de pièce très long : découpé et relu', () => {
    expect(buildMessage(mail({ to: ['a@b.fr', 'c@d.fr'], subject: 'Été' })).split('\r\n').slice(1, 3)).toEqual(['To: a@b.fr, c@d.fr', 'Subject: =?UTF-8?B?w4l0w6k=?=']);
    const text = builds[1]![1](mail());
    const parts = [...text.matchAll(/ filename\*\d+\*=(?:UTF-8'')?([^;\r]+)/g)].map((m) => m[1]!);
    expect(parts.length).toBeGreaterThan(1);
    expect(decodeURIComponent(parts.join(''))).toBe(`${'é'.repeat(200)}.docx`);
  });

  it('adresses impossibles refusées, adresses ordinaires admises, une seule fois chacune', () => {
    for (const a of ['a\u0000b@exemple.fr', 'a\u200bb@exemple.fr', 'a..b@exemple.fr', '.a@exemple.fr', 'a.@exemple.fr', 'a@exemple..fr', 'a@.exemple.fr', 'a@-exemple.fr', 'a@exemple-.fr', `${'a'.repeat(65)}@exemple.fr`]) {
      expect(validAddress(a), a).toBe(false);
      expect(validInvitee(a), a).toBe(false);
    }
    for (const a of ['prenom.nom+suivi@sous-domaine.exemple.fr', "o'neil@exemple.fr"]) expect(validAddress(a), a).toBe(true);
    expect(validAddress('essai@localhost') && validAddress('essai@127.0.0.1')).toBe(true);
    expect(onceEach(['A@exemple.fr', 'b@exemple.fr', 'a@Exemple.fr'])).toEqual(['A@exemple.fr', 'b@exemple.fr']);
  });
});

describe('colonnes reconnues à l’import', () => {
  it('chaque type de chaque méthode fournie : nom exact du titre et des champs reconnu', () => {
    const missed: string[] = [];
    for (const def of [simpleMethod, phasesMethod, ...METHOD_LIBRARY.map((m) => m.definition)]) {
      for (const type of def.objectTypes) {
        const targets = importTargets(def, type, { externalKey: true });
        const title = type.titleLabel ?? 'Titre';
        const labels = targets.filter((t) => t.kind === 'field').map((t) => t.label);
        const headers = ['Référence', title, ...targets.filter((t) => t.kind === 'field' && t.label !== title && labels.indexOf(t.label) === labels.lastIndexOf(t.label)).map((t) => t.label)];
        const found = suggestMapping(headers, targets, type.titleLabel);
        headers.forEach((h, i) => {
          const want = i === 0 ? 'ref' : i === 1 ? 'title' : targets.find((t) => t.kind === 'field' && t.label === h)!.key;
          if (found[i] !== want) missed.push(`${def.key} ${def.version} ${type.key} « ${h} » : ${found[i] || 'rien'}`);
        });
      }
    }
    expect([...new Set(missed)]).toEqual([]);
  });

  it('nom propre du titre reconnu où qu’il soit ; nom exact d’un champ jamais pris pour un synonyme', () => {
    const def = simpleMethod;
    const type = { ...def.objectTypes[0]!, titleLabel: 'Objet du marché', fields: [{ key: 'num', label: 'Numéro', type: 'text' as const }, { key: 'obj', label: 'Objet', type: 'text' as const }] };
    const suggest = (headers: string[], titleLabel?: string) => suggestMapping(headers, importTargets(def, type), titleLabel);
    expect(suggest(['Objet', 'Numéro', 'Objet du marché', 'Code'], type.titleLabel)).toEqual(['field:obj', 'field:num', 'title', 'ref']);
    expect(suggest(['Nom', 'Titre'])).toEqual(['title', '']);
    expect(suggest(['Intitulé'], type.titleLabel)).toEqual(['title']);
  });
});
