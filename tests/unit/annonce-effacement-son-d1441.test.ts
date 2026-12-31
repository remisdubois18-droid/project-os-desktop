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
    expect(noticeServed('a', {}, '2027-01-20')).toBe(false);
    expect(noticeServed('a', { a: '2027-01-13' }, '2027-01-19')).toBe(false);
    expect(noticeServed('a', { a: '2027-01-13' }, '2027-01-20')).toBe(true);
    expect(eraseDay(item('a', '2027-02-05'), { a: '2027-01-13' }, '2027-01-14')).toBe('2027-02-05');
    expect(eraseDay(item('a', '2026-06-01'), {}, '2027-01-14')).toBe('2027-01-21');
  });

  it('annonce datée du futur (date de l’ordinateur avancée, puis corrigée) : ne compte pas, et s’oublie', () => {
    const shown = { a: '2030-01-13', b: '2027-01-13', parti: '2027-01-13' };
    expect(noticeServed('a', shown, '2027-01-20')).toBe(false);
    expect(keptNotices([item('a', '2027-01-20'), item('b', '2027-01-20')], shown, '2027-01-20')).toEqual({ b: '2027-01-13' });
    expect(toAnnounce([item('a', '2027-01-20')], shown, '2027-01-20')).toHaveLength(1);
  });

  it('la phrase dit combien, quand, et quoi faire', () => {
    const said = recordingNoticeSentence({ sounds: 2, transcripts: 1, meetings: 2, eraseOn: '2027-01-21' });
    expect(said).toContain('À partir du 21/01/2027, Project OS effacera 2 sons et 1 transcription (2 réunions), selon');
    expect(said).toContain('vérifiez celle de cet ordinateur');
    expect(recordingNoticeSentence({ sounds: 0, transcripts: 1, meetings: 1, eraseOn: '2027-01-21' })).toContain('effacera 1 transcription (1 réunion),');
  });
});
