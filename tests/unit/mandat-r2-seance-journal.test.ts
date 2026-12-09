/**
 * Mandat D-288, tranche r2-seance (RD-2c) — règle pure du journal de séance (`src/core/meetings/session-log.ts`) :
 * heure → instant de l'enregistrement (pauses retirées, panne, interruption sans heure), repères de séance (première
 * entrée dans un point, point courant au début de la capture à 0:00, manuel prioritaire, repère retiré exclu, borne de
 * la fin du texte), pièce projetée à un instant. Données fictives.
 */
import { describe, expect, it } from 'vitest';
import type { SessionLogEntry } from '../../src/core/contracts/api/meetings';
import { entriesForCapture, projectedAt, recordingOffsetMs, SESSION_LOG_MAX_ENTRIES, SESSION_START_WINDOW_MS, sessionMarks, sessionMarkTimes, sameAsLast } from '../../src/core/meetings/session-log';

const S = '2026-12-08T09:00:00.000Z';
const at = (hhmmss: string) => `2026-12-08T${hhmmss}.000Z`;
const point = (time: string, agendaId: string): SessionLogEntry => ({ at: at(time), kind: 'point', agendaId, attachmentId: null, fileName: null, sha256: null, slide: null });
const slide = (time: string, attachmentId: string | null, n: number): SessionLogEntry => ({ at: at(time), kind: 'slide', agendaId: null, attachmentId, fileName: attachmentId ? 'COPIL-v2.pdf' : null, sha256: attachmentId ? 'a'.repeat(64) : null, slide: n });
const closed = (time: string): SessionLogEntry => ({ at: at(time), kind: 'slides_closed', agendaId: null, attachmentId: null, fileName: null, sha256: null, slide: null });

describe('heure → instant de l’enregistrement', () => {
  it('sans intervalle : écart depuis le début de la capture', () => {
    expect(recordingOffsetMs(at('09:10:14'), { startedAt: S, gaps: [] })).toBe(614_000);
    expect(recordingOffsetMs(S, { startedAt: S, gaps: [] })).toBe(0);
  });

  it('avant le début de la capture : aucun instant', () => {
    expect(recordingOffsetMs(at('08:59:59'), { startedAt: S, gaps: [] })).toBeNull();
  });

  it('pause fermée : la durée de la pause est retirée ; pendant la pause : l’instant de la reprise', () => {
    const capture = { startedAt: S, gaps: [{ kind: 'pause' as const, from: at('09:12:00'), to: at('09:19:00'), atMs: 720_000 }] };
    expect(recordingOffsetMs(at('09:11:00'), capture)).toBe(660_000);
    expect(recordingOffsetMs(at('09:15:00'), capture)).toBe(720_000);
    expect(recordingOffsetMs(at('09:19:00'), capture)).toBe(720_000);
    expect(recordingOffsetMs(at('09:25:30'), capture)).toBe(720_000 + 390_000);
  });

  it('l’instant se recale sur l’instant mesuré de chaque intervalle (écart de l’horloge du poste)', () => {
    // La capture a commencé à écrire 2 s après `started_at` : la pause mesurée dit 718 s, pas 720 s.
    const capture = { startedAt: S, gaps: [{ kind: 'pause' as const, from: at('09:12:00'), to: at('09:19:00'), atMs: 718_000 }] };
    expect(recordingOffsetMs(at('09:11:59'), capture)).toBe(718_000);
    expect(recordingOffsetMs(at('09:20:00'), capture)).toBe(778_000);
  });

  it('panne restée ouverte, interruption avec heure : rien après son début', () => {
    expect(recordingOffsetMs(at('09:31:00'), { startedAt: S, gaps: [{ kind: 'panne', from: at('09:30:00'), to: null, atMs: 1_380_000 }] })).toBeNull();
    const interrupted = { startedAt: S, gaps: [{ kind: 'interruption' as const, from: at('09:20:00'), to: null, atMs: 1_200_000 }] };
    expect(recordingOffsetMs(at('09:19:00'), interrupted)).toBe(1_140_000);
    expect(recordingOffsetMs(at('09:20:00'), interrupted)).toBeNull();
  });

  it('interruption sans heure : jamais d’heure inventée, rien au-delà de la durée enregistrée', () => {
    const capture = { startedAt: S, gaps: [{ kind: 'interruption' as const, from: null, to: null, atMs: 480_000 }] };
    expect(recordingOffsetMs(at('09:07:59'), capture)).toBe(479_000);
    expect(recordingOffsetMs(at('09:08:00'), capture)).toBeNull();
    expect(recordingOffsetMs(at('09:30:00'), capture)).toBeNull();
  });

  it('capture ancienne sans relevé des intervalles (`null`) ou heures illisibles : aucun instant', () => {
    expect(recordingOffsetMs(at('09:10:00'), { startedAt: S, gaps: null })).toBeNull();
    expect(recordingOffsetMs('pas une heure', { startedAt: S, gaps: [] })).toBeNull();
    expect(recordingOffsetMs(at('09:10:00'), { startedAt: 'illisible', gaps: [] })).toBeNull();
  });
});

describe('repères de séance', () => {
  const capture = { startedAt: S, gaps: [{ kind: 'pause' as const, from: at('09:12:00'), to: at('09:19:00'), atMs: 720_000 }] };
  const entries = [point('08:58:00', 'a'), slide('08:58:30', 'att', 1), point('09:10:14', 'b'), point('09:11:00', 'a'), point('09:21:00', 'c'), point('09:22:00', 'b'), point('09:25:00', 'd')];
  const base = { agendaIds: ['a', 'b', 'c', 'd'], endMs: 3_600_000, manual: new Set<string>(), refused: new Set<string>() };

  it('point courant au début de la capture : 0:00 ; puis la première entrée dans chaque point ; un retour au point ne compte pas', () => {
    expect(sessionMarks(entries, capture, base)).toEqual([
      { agendaId: 'a', startMs: 0, at: at('08:58:00'), atStart: true },
      { agendaId: 'b', startMs: 614_000, at: at('09:10:14'), atStart: false },
      { agendaId: 'c', startMs: 720_000 + 120_000, at: at('09:21:00'), atStart: false },
      { agendaId: 'd', startMs: 720_000 + 360_000, at: at('09:25:00'), atStart: false },
    ]);
  });

  it('sans entrée avant la capture : aucun repère à 0:00', () => {
    expect(sessionMarks(entries.slice(2), capture, base).map((m) => m.agendaId)).toEqual(['b', 'a', 'c', 'd']);
    expect(sessionMarks(entries.slice(2), capture, base)[1]).toMatchObject({ agendaId: 'a', startMs: 660_000 });
  });

  it('repère manuel prioritaire : jamais remplacé', () => {
    expect(sessionMarks(entries, capture, { ...base, manual: new Set(['b']) }).map((m) => m.agendaId)).toEqual(['a', 'c', 'd']);
  });

  it('repère de séance au même instant qu’un repère manuel : non proposé (le manuel garderait sinon moins de texte)', () => {
    expect(sessionMarks(entries, capture, { ...base, manual: new Set(['c']), manualMs: new Set([0]) }).map((m) => m.agendaId)).toEqual(['b', 'd']);
  });

  it('repère retiré : jamais reproposé', () => {
    expect(sessionMarks(entries, capture, { ...base, refused: new Set(['a', 'c']) }).map((m) => m.agendaId)).toEqual(['b', 'd']);
  });

  it('borne de la fin du texte ; point retiré de l’ordre du jour ; interruption sans heure', () => {
    expect(sessionMarks(entries, capture, { ...base, endMs: 900_000 }).map((m) => m.agendaId)).toEqual(['a', 'b', 'c']);
    expect(sessionMarks(entries, capture, { ...base, agendaIds: ['a', 'c', 'd'] }).map((m) => m.agendaId)).toEqual(['a', 'c', 'd']);
    const cut = { startedAt: S, gaps: [{ kind: 'interruption' as const, from: null, to: null, atMs: 650_000 }] };
    expect(sessionMarks(entries, cut, base).map((m) => [m.agendaId, m.startMs])).toEqual([
      ['a', 0],
      ['b', 614_000],
    ]);
  });

  it('entrée trop ancienne (Tenue laissée ouverte la veille) : aucun repère à 0:00', () => {
    const old = [{ ...entries[0]!, at: '2026-12-07T16:00:00.000Z' }, ...entries.slice(1)];
    expect(sessionMarks(old, capture, base).map((m) => m.agendaId)).toEqual(['b', 'a', 'c', 'd']);
  });

  it('capture sans relevé des intervalles : aucun repère (les pauses ne pourraient pas être retirées)', () => {
    expect(sessionMarks(entries, { startedAt: S, gaps: null }, base)).toEqual([]);
  });

  it('heure de chaque repère de séance, pour l’écran (« passage au point à 10:14 »)', () => {
    const times = sessionMarkTimes(entries, capture);
    expect(times.get('a')).toEqual({ at: at('08:58:00'), atStart: true });
    expect(times.get('b')).toEqual({ at: at('09:10:14'), atStart: false });
  });
});

describe('pièce projetée à un instant ; entrées répétées ; borne', () => {
  const entries = [slide('09:01:00', 'att', 1), slide('09:05:00', 'att', 4), closed('09:08:00'), slide('09:09:00', null, 2)];

  it('la dernière diapositive affichée à l’instant, avec le nom et l’empreinte relus ; rien après la fermeture ni pour un document du projet', () => {
    expect(projectedAt(entries, at('09:00:30'))).toBeNull();
    expect(projectedAt(entries, at('09:06:00'))).toEqual({ attachmentId: 'att', fileName: 'COPIL-v2.pdf', sha256: 'a'.repeat(64), slide: 4 });
    expect(projectedAt(entries, at('09:08:30'))).toBeNull();
    expect(projectedAt(entries, at('09:10:00'))).toBeNull();
  });

  it('une entrée identique à la précédente n’est pas récrite', () => {
    expect(sameAsLast([point('09:00:00', 'a')], { kind: 'point', agendaId: 'a', attachmentId: null, slide: null })).toBe(true);
    expect(sameAsLast([point('09:00:00', 'a')], { kind: 'point', agendaId: 'b', attachmentId: null, slide: null })).toBe(false);
    expect(sameAsLast([slide('09:00:00', 'att', 1)], { kind: 'slide', agendaId: null, attachmentId: 'att', slide: 2 })).toBe(false);
    expect(sameAsLast([], { kind: 'slides_closed', agendaId: null, attachmentId: null, slide: null })).toBe(false);
  });

  it('relance 1 (D1) : une entrée identique est réécrite si la précédente a plus de 4 heures', () => {
    const next = { kind: 'point' as const, agendaId: 'a', attachmentId: null, slide: null };
    expect(SESSION_START_WINDOW_MS).toBe(4 * 3600 * 1000);
    expect(sameAsLast([point('08:00:00', 'a')], next, at('11:59:59'))).toBe(true);
    expect(sameAsLast([point('08:00:00', 'a')], next, at('12:00:01'))).toBe(false);
    // Chemin de la relance : Tenue ouverte à 8:00 sur « a », retour à 14:00 sur le même point, enregistrement à 14:00:05.
    const log = [point('08:00:00', 'a'), point('14:00:00', 'a')];
    const capture = { startedAt: at('14:00:05'), gaps: [] };
    expect(sessionMarks(log, capture, { agendaIds: ['a', 'b'], endMs: 60_000, manual: new Set(), refused: new Set() })).toEqual([{ agendaId: 'a', startMs: 0, at: at('14:00:00'), atStart: true }]);
    expect(sessionMarks(log.slice(0, 1), capture, { agendaIds: ['a', 'b'], endMs: 60_000, manual: new Set(), refused: new Set() })).toEqual([]);
  });

  it('relance 1 (D5) : entrées utiles à une capture — fenêtre de 4 heures avant le début, plus la dernière diapositive d’avant', () => {
    const log = [slide('03:00:00', 'att', 3), point('04:00:00', 'a'), slide('08:00:00', 'att', 4), point('09:30:00', 'b'), point('10:10:00', 'c')];
    const kept = entriesForCapture(log, { startedAt: at('10:00:00') });
    expect(kept.map((e) => e.at)).toEqual([at('08:00:00'), at('09:30:00'), at('10:10:00')]);
    expect(entriesForCapture([slide('03:00:00', 'att', 3), point('09:30:00', 'b')], { startedAt: at('10:00:00') }).map((e) => e.at)).toEqual([at('03:00:00'), at('09:30:00')]);
    const capture = { startedAt: at('10:00:00'), gaps: [] };
    const opts = { agendaIds: ['a', 'b', 'c'], endMs: 3_600_000, manual: new Set<string>(), refused: new Set<string>() };
    expect(sessionMarks(kept, capture, opts)).toEqual(sessionMarks(log, capture, opts));
  });

  it('borne par réunion', () => {
    expect(SESSION_LOG_MAX_ENTRIES).toBe(5000);
  });
});
