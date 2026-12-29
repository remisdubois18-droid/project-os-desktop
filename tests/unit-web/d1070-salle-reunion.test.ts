/** D-1070 : salle réservée avec la réunion : moments demandés, date prise laissée et dite, refus dit sans lever. */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const S = vi.hoisted(() => ({ calls: [] as { method: string; params: never }[], answer: (_m: string): unknown => null }));
vi.mock('../../src/renderer/api/client', async (orig) => ({
  ...(await orig<object>()),
  call: async (method: string, params: never) => {
    S.calls.push({ method, params });
    return S.answer(method);
  },
}));
const { meetingRoom, meetingSpans } = await import('../../src/renderer/features/bookings/MeetingRoom');
const { PosError } = await import('../../src/core/contracts/errors');

const room = { id: 's1', name: 'Salle A', place: '' };
const hours = { start: '10:00', end: '11:00' };
const two = [{ id: 'm1', date: '2027-01-05' }, { id: 'm2', date: '2027-01-12' }];
beforeEach(() => void (S.calls.length = 0));

describe('salle d’une réunion', () => {
  it('à ses heures, sinon la journée entière ; une date vide ne demande rien', () => {
    expect(meetingSpans(['2027-01-05', ''], hours)).toEqual([{ startAt: '2027-01-05T10:00', endAt: '2027-01-05T11:00' }]);
    expect(meetingSpans(['2027-01-31'], null)).toEqual([{ startAt: '2027-01-31T00:00', endAt: '2027-02-01T00:00' }]);
  });
  it('une seule réunion : réservée pour elle, jamais en double', async () => {
    S.answer = () => ({ saved: { id: 'b' }, clashes: [] });
    expect(await meetingRoom.book({ projectId: 'p', room, meetings: two.slice(0, 1), hours })).toEqual({ booked: ['m1'], problem: null });
    expect(S.calls[0]).toEqual({ method: 'bookings.save', params: { thingId: 's1', quantity: 1, label: '', projectId: 'p', itemId: 'm1', startAt: '2027-01-05T10:00', endAt: '2027-01-05T11:00' } });
    S.answer = () => ({ saved: null, clashes: [{}], free: 0 });
    expect(await meetingRoom.book({ projectId: 'p', room, meetings: two.slice(0, 1), hours })).toEqual({ booked: [], problem: '« Salle A » vient d’être prise à ce moment.' });
  });
  it('série : les dates prises sont laissées et comptées', async () => {
    S.answer = () => ({ saved: [{ id: 'b' }], taken: [{ startAt: '2027-01-12T10:00' }] });
    expect(await meetingRoom.book({ projectId: 'p', room, meetings: two, hours })).toEqual({ booked: ['m1'], problem: '« Salle A » n’est pas libre à 1 date sur 2.' });
    expect(S.calls[0]).toMatchObject({ method: 'bookings.saveSeries', params: { ifTaken: 'skip', slots: [{ itemId: 'm1' }, { itemId: 'm2' }] } });
  });
  it('un refus est rendu, jamais levé', async () => {
    S.answer = () => {
      throw new PosError('FORBIDDEN', 'Projet en lecture.');
    };
    expect((await meetingRoom.book({ projectId: 'p', room, meetings: two, hours })).problem).toContain('Projet en lecture');
  });
});
