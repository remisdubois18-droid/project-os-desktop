/** D-1502 à D-1504 : lieu d'une invitation reçue, jour de publication, numéro d'une série, compte des points d'une visite. */
import { afterEach, describe, expect, it } from 'vitest';
import { formatDateTime } from '../../src/core/domain/dates';
import { readInvitation } from '../../src/core/meetings/invitation';
import { minutesPrintDocument } from '../../src/core/meetings/minutes-print';
import { isMeetingNumber } from '../../src/core/meetings/series-title';
import { gridWords, type PointState } from '../../src/core/visits';

const zone = process.env.TZ;
afterEach(() => {
  if (zone === undefined) delete process.env.TZ;
  else process.env.TZ = zone;
});

describe('lieu d’une invitation reçue', () => {
  const placeOf = (location: string) => {
    const r = readInvitation(`BEGIN:VCALENDAR\r\nBEGIN:VEVENT\r\nUID:p\r\nSUMMARY:Atelier\r\nDTSTART:20270112T140000Z\r\nLOCATION:${location}\r\nEND:VEVENT\r\nEND:VCALENDAR\r\n`);
    return r.ok ? r.invitation.place : 'refusée';
  };
  it.each([
    ['Salle B\\, 2e étage', 'Salle B, 2e étage'],
    ['https://x.zoom.us/j/123?pwd=secret\\, Salle B', 'Salle B'],
    ['Salle B\\; Réunion Microsoft Teams', 'Salle B'],
    ['Salle B (https://meet.google.com/abc-defg-hij).', 'Salle B'],
    ['Salle B (Teams https://x.zoom.us/(a)?pwd=secret) au 2e', 'Salle B Teams au 2e'],
    ['Salle B (https://x.zoom.us/j/1) au 2e étage (sud)', 'Salle B au 2e étage (sud)'],
    ['Salle B\\, x.zoom.us/j/123?pwd=secret', 'Salle B'],
    ['Bât.Nord/Salle 12\\, 2e étage', 'Bât.Nord/Salle 12, 2e étage'],
    ['12 av. J.Jaures/Hall', '12 av. J.Jaures/Hall'],
    ['Salle B x.zoom.us?pwd=secret', 'Salle B'],
    ['Salle B zoom.us:443/j/1?pwd=secret', 'Salle B'],
    ['Salle B 10.0.0.1/j?pwd=secret', 'Salle B'],
    ['Salle B msteams:/l/x?ctx=secret', 'Salle B'],
    ['Salle B https://x.zoom.us/j/1 ?pwd=secret', 'Salle B'],
    ['Salle B\\, ID de réunion : 234 567 Code secret : aBcD12', 'Salle B'],
    ['Salle B Mot de passe : zZ9', 'Salle B'],
    ['会议室', '会议室'],
    ['Réunion Microsoft Teams\\; Code secret : aB12\\; Salle B', 'Salle B'],
    ['Code secret : 4521\\, Salle B', 'Salle B'],
    ['Salle B\\, code : 4521\\, 2e étage', 'Salle B, 2e étage'],
    ['Salle B\\, PIN 4521', 'Salle B'],
    ['Salle B meet.exemple.si/SalleSecrete', 'Salle B'],
    ['Salle B x.zoom.com.cn/j/123', 'Salle B'],
    ['Salle B +33 1 70 37 22 46\\,\\,12345678901#\\,\\,*4521#', 'Salle B'],
    ['https://x.zoom.us/j/1?password=secret Salle B', 'Salle B'],
    ['Bâtiment 3\\, bureau 12\\, 75000 Exemple', 'Bâtiment 3, bureau 12, 75000 Exemple'],
    ['12 rue des Lilas\\n75000 Exemple', '12 rue des Lilas 75000 Exemple'],
    ['Salle:Atlas', 'Salle:Atlas'],
  ])('%s', (written, place) => expect(placeOf(written)).toBe(place));
  it.each(['', 'Visio Teams', 'En visio', 'À distance', 'Teams (Code : 4521)', 'Distanciel', 'Cisco Webex', 'Réunion Microsoft Teams', 'Microsoft Teams Meeting', 'Zoom', 'https://x.zoom.us/j/123?pwd=secret', 'javascript:alert(1)'])('rien à reprendre : « %s »', (written) => expect(placeOf(written)).toBeNull());
  it('un lien de plateforme écrit sans « https:// » dans le lieu devient le lien d’accès ; un code retiré est dit', () => {
    const r = readInvitation('BEGIN:VCALENDAR\r\nBEGIN:VEVENT\r\nUID:p\r\nSUMMARY:Atelier\r\nDTSTART:20270112T140000Z\r\nLOCATION:Salle B\\, meet.google.com/abc-defg-hij Code secret : zZ9\r\nEND:VEVENT\r\nEND:VCALENDAR\r\n');
    expect(r).toMatchObject({ ok: true, invitation: { place: 'Salle B', accessLink: 'https://meet.google.com/abc-defg-hij', platform: 'meet', problems: ['Un code écrit dans le lieu n’est pas repris : un lieu s’imprime.'] } });
  });
  it('un lieu trop long est coupé à la taille du champ', () => expect(placeOf('a'.repeat(900))).toHaveLength(500));
});

it('la publication porte le jour de cet ordinateur, comme à l’écran', () => {
  const head = { title: 'R-1 — Point', project: null, date: null, hours: null };
  const said = (publishedAt: string) => minutesPrintDocument(head, { version: 1, publishedAt, publishedBy: 'Alex', reason: null }, []).subtitle;
  process.env.TZ = 'Pacific/Noumea';
  expect(said('2026-12-31T13:36:00.000Z')).toBe('version 1, publiée le 01/01/2027 par Alex');
  expect(formatDateTime('2026-12-31T13:36:00.000Z')).toBe('01/01/2027 00:36');
  process.env.TZ = 'Europe/Paris';
  expect(said('2026-12-31T13:36:00.000Z')).toBe('version 1, publiée le 31/12/2026 par Alex');
  expect(said('illisible')).toBe('version 1, publiée le illisible par Alex');
});

it('numéro d’une série : proposé d’avance seulement s’il est sûrement celui de la réunion', () => {
  for (const title of ['Réunion de chantier n°1', 'Point n° 3 : toiture', 'Réunion n°2 – lot gros œuvre', 'Réunion n° 3 du comité', 'Séance n°4 de l’atelier', 'Point d’étape n°3', 'Comité de site n°3', 'Réunion n°3 en visio', 'Point n° 5 d’équipe']) expect([title, isMeetingNumber(title)]).toEqual([title, true]);
  for (const title of ['Réunion de chantier n°1 – lot n°2', 'Chantier n° 12 rue des Lilas', 'Lot n°2 – réunion de chantier', 'Réunion du lot n°2', 'Bilan 2027', '']) expect([title, isMeetingNumber(title)]).toEqual([title, false]);
});

it('points d’une visite : un point encore à voir ne compte pas comme contrôlé', () => {
  const say = (...states: PointState[]) => gridWords(states.map((state, i) => ({ text: `Point ${i}`, state })));
  expect(say('ko', 'ok', 'todo', 'todo')).toBe('2 points contrôlés sur 4, dont 1 non conforme');
  expect(say('ok', 'todo')).toBe('1 point contrôlé sur 2, aucun non conforme');
  expect(say('ko', 'ko', 'na')).toBe('3 points contrôlés, dont 2 non conformes');
  expect(say('todo', 'todo')).toBe('Aucun point contrôlé sur 2');
});
