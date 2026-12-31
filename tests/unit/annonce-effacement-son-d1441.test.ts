/** D-1441 : annonce avant l'effacement automatique d'un son ou d'une transcription (calcul pur). */
import { describe, expect, it } from 'vitest';
import { eraseDay, keptNotices, noticeServed, recordingNoticeSentence, toAnnounce } from '../../src/core/recordings/retention-notice';

const item = (id: string, day: string) => ({ id, dueAt: `${day}T12:00:00.000Z` });

describe('annonce avant l’effacement d’un son', () => {
  it('rien à dire tant que rien ne part dans la semaine ; sinon, tout ce qui part dans le mois est dit ensemble', () => {
    const items = [item('a', '2027-01-20'), item('b', '2027-02-05'), item('c', '2027-04-01')];
    expect(toAnnounce(items, {}, '2027-01-10')).toEqual([]);
    expect(toAnnounce(items, {}, '2027-01-13').map((i) => i.id)).toEqual(['a', 'b']);
    // Déjà dit : pas répété ; un nouveau venu, seul.
    expect(toAnnounce(items, { a: '2027-01-13', b: '2027-01-13' }, '2027-01-20')).toEqual([]);
    expect(toAnnounce([...items, item('d', '2027-01-22')], { a: '2027-01-13', b: '2027-01-13' }, '2027-01-20').map((i) => i.id)).toEqual(['d']);
  });

  it('une semaine entière après l’annonce, jamais avant l’échéance', () => {
    const a = item('a', '2027-01-15');
    expect(noticeServed(a, {}, '2027-01-20', '2027-01-19')).toBe(false);
    expect(noticeServed(a, { a: '2027-01-13' }, '2027-01-19', '2027-01-18')).toBe(false);
    expect(noticeServed(a, { a: '2027-01-13' }, '2027-01-20', '2027-01-19')).toBe(true);
    expect(eraseDay(item('a', '2027-02-05'), { a: '2027-01-13' }, '2027-01-14')).toBe('2027-02-05');
    expect(eraseDay(item('a', '2026-06-01'), {}, '2027-01-14')).toBe('2027-01-21');
  });

  it('l’application doit avoir été ouverte un autre jour, vers la fin du délai : une date en retard corrigée d’un coup ne le fait pas disparaître', () => {
    const a = item('a', '2027-01-15');
    const shown = { a: '2027-01-13' };
    expect(noticeServed(a, shown, '2027-02-20', null)).toBe(false);
    expect(noticeServed(a, shown, '2027-02-20', '2027-01-13')).toBe(false);
    expect(noticeServed(a, shown, '2027-02-20', '2027-02-20')).toBe(false);
    expect(noticeServed(a, shown, '2027-02-21', '2027-02-20')).toBe(true);
  });

  it('une échéance qui recule de plus d’un mois après l’annonce périme celle-ci', () => {
    const shown = { a: '2027-01-13' };
    expect(toAnnounce([item('a', '2027-02-12')], shown, '2027-02-10')).toEqual([]);
    const moved = item('a', '2027-02-13');
    expect(noticeServed(moved, shown, '2027-02-20', '2027-02-19')).toBe(false);
    expect(keptNotices([moved], shown, '2027-02-10')).toEqual({});
    expect(toAnnounce([moved], shown, '2027-02-10')).toEqual([moved]);
  });

  it('annonce datée du futur (date de l’ordinateur avancée, puis corrigée) : ne compte pas, et s’oublie', () => {
    const shown = { a: '2030-01-13', b: '2027-01-13', parti: '2027-01-13' };
    expect(noticeServed(item('a', '2027-01-20'), shown, '2027-01-20', '2027-01-19')).toBe(false);
    expect(keptNotices([item('a', '2027-01-20'), item('b', '2027-01-20')], shown, '2027-01-20')).toEqual({ b: '2027-01-13' });
    expect(toAnnounce([item('a', '2027-01-20')], shown, '2027-01-20')).toHaveLength(1);
  });

  it('la phrase dit combien, quand, et quoi faire', () => {
    const said = recordingNoticeSentence({ sounds: 2, transcripts: 1, meetings: 2, eraseOn: '2027-01-21', lastOn: '2027-02-05', noted: false });
    expect(said).toContain('Project OS effacera 2 sons et 1 transcription (2 réunions), le premier à partir du 21/01/2027, le dernier à partir du 05/02/2027, selon');
    expect(said).toContain('vérifiez celle de cet ordinateur');
    expect(recordingNoticeSentence({ sounds: 0, transcripts: 1, meetings: 1, eraseOn: '2027-01-21', lastOn: '2027-01-21', noted: false })).toContain('effacera 1 transcription (1 réunion), à partir du 21/01/2027, selon');
  });
});
