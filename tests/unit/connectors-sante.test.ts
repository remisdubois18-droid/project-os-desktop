/** D-1020 et D-1023 : état d'une connexion, ce qu'il y a à faire, marques d'un changement. Calculs purs. */
import { describe, expect, it } from 'vitest';
import type { AgendaRow } from '../../src/core/connectors/agenda/plan';
import { agendaMarks, healthOf, healthRank, newMarks, type HealthInput } from '../../src/core/connectors/health';

const NOW = '2026-11-02T08:00:00.000Z';
const input = (over: Partial<HealthInput> = {}): HealthInput => ({ blocked: null, locked: false, lastOkAt: null, lastError: null, endsAt: null, endsOn: null, now: NOW, ...over });
const error = (at: string, message = 'Serveur « x » : accès refusé par le serveur (401)') => ({ at, message });

describe('état d’une connexion', () => {
  it('jamais lue, en ordre, en échec, puis rétablie', () => {
    expect(healthOf(input())).toEqual({ state: 'never', todo: null });
    expect(healthOf(input({ lastOkAt: NOW }))).toEqual({ state: 'ok', todo: null });
    expect(healthOf(input({ lastOkAt: '2026-11-01T08:00:00.000Z', lastError: error(NOW) }))).toEqual({ state: 'failed', todo: 'Vérifiez le mot de passe ou le jeton, puis les droits du compte.' });
    expect(healthOf(input({ lastOkAt: NOW, lastError: error('2026-11-01T08:00:00.000Z') })).state).toBe('ok');
    expect(healthOf(input({ lastError: error(NOW, 'Identification : refusé par le serveur IMAP.') })).todo).toMatch(/^Vérifiez le mot de passe/);
    expect(healthOf(input({ lastError: error(NOW, 'Ligne 3 illisible') })).todo).toMatch(/^Lisez l’erreur/);
  });

  it('un geste manquant passe avant une erreur, le coffre verrouillé avant tout', () => {
    const p = { blocked: 'Reconnectez le compte.', lastError: error(NOW) };
    expect(healthOf(input(p))).toEqual({ state: 'blocked', todo: 'Reconnectez le compte.' });
    expect(healthOf(input({ ...p, locked: true })).state).toBe('locked');
  });

  it('fin annoncée par le fournisseur ou saisie : dite à l’avance, puis une fois passée', () => {
    expect(healthOf(input({ lastOkAt: NOW, endsAt: '2026-11-09T08:00:00.000Z' })).state).toBe('ok');
    expect(healthOf(input({ lastOkAt: NOW, endsAt: '2026-11-04T08:00:00.000Z' }))).toMatchObject({ state: 'soon', todo: expect.stringContaining('Reconnectez le compte avant le') });
    expect(healthOf(input({ lastOkAt: NOW, endsOn: '2026-12-15' })).state).toBe('ok');
    expect(healthOf(input({ lastOkAt: NOW, endsOn: '2026-11-10' })).todo).toMatch(/^Remplacez le jeton/);
    expect(healthOf(input({ lastOkAt: NOW, endsOn: '2026-11-01' })).todo).toMatch(/devait finir/);
  });

  it('ce qui demande un geste vient d’abord', () => {
    expect((['ok', 'never', 'failed', 'blocked'] as const).toSorted((a, b) => healthRank(a) - healthRank(b))).toEqual(['blocked', 'failed', 'never', 'ok']);
  });
});

describe('marques', () => {
  it('le premier relevé sert de départ ; ensuite, seul le nouveau est annoncé ; une marque disparue puis revenue l’est encore', () => {
    expect(newMarks(['a', 'b'], null)).toEqual({ seen: ['a', 'b'], fresh: [] });
    expect(newMarks(['b', 'c'], ['a', 'b'])).toEqual({ seen: ['b'], fresh: ['c'] });
    expect(newMarks(['a', 'b'], ['b']).fresh).toEqual(['a']);
  });

  it('agenda : seul ce que l’agenda a changé compte', () => {
    const row = (over: Partial<AgendaRow>): AgendaRow => ({ id: 'x', kind: 'linked', objectKind: 'meeting', itemId: null, ref: null, title: 'T', when: 'w', place: '', changes: [], decision: 'skip', allowed: [], notes: [], private: false, recurring: false, etag: '1', ...over });
    const change = (direction: 'to_project' | 'to_agenda' | 'conflict' | 'none', agenda = 'B') => ({ field: 'title' as const, label: 'Titre', base: 'A', project: 'A', agenda, direction, options: [] });
    const marks = (...rows: AgendaRow[]) => agendaMarks(rows, (v) => JSON.stringify(v));
    expect(marks(row({ changes: [change('to_agenda')] }), row({ changes: [change('none')] }), row({ kind: 'new_in_project' }), row({ kind: 'gone_in_project' }))).toEqual([]);
    expect(marks(row({ changes: [change('to_project')] }), row({ id: 'y', kind: 'missing_in_agenda' }), row({ id: 'z', kind: 'new_in_agenda' }))).toHaveLength(3);
    // La révision de l'agenda seule n'est pas un changement ; une autre valeur, si.
    expect(marks(row({ etag: '1', changes: [change('to_project')] }))).toEqual(marks(row({ etag: '2', changes: [change('to_project')] })));
    expect(marks(row({ changes: [change('to_project')] }))).not.toEqual(marks(row({ changes: [change('to_project', 'C')] })));
  });
});
