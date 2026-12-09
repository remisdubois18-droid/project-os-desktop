/**
 * Mandat D-288, tranche r2-source (RD-3c) : source exacte d'une proposition — règle pure `src/core/meetings/proposal-source.ts`.
 * Instant dans l'enregistrement (jamais une heure inventée : avant la capture, dans une pause, après une interruption, après la
 * fin, capture sans relevé), passage autour d'un instant, citation retrouvée ou non, pièce projetée à un instant. Données fictives.
 */
import { describe, expect, it } from 'vitest';
import type { SessionLogEntry } from '../../src/core/contracts/api/meetings';
import type { CollectionGap } from '../../src/core/contracts/api/recordings';
import { findQuote, textHasTimings, PASSAGE_WINDOW_MS, passageAround, pieceAt, pieceAtMs, proposalInstant, type CaptureWindow } from '../../src/core/meetings/proposal-source';

const T = (hms: string) => `2026-12-08T${hms}.000Z`;
const cap = (over: Partial<CaptureWindow> = {}): CaptureWindow => ({ recordingId: 'rec-1', startedAt: T('09:00:00'), endedAt: T('10:00:00'), gaps: [], ...over });
const seg = (startS: number, endS: number, text: string) => ({ startMs: startS * 1000, endMs: endS * 1000, text, speaker: null });
const entry = (at: string, kind: SessionLogEntry['kind'], over: Partial<SessionLogEntry> = {}): SessionLogEntry => ({
  at,
  kind,
  agendaId: null,
  attachmentId: null,
  fileName: null,
  sha256: null,
  slide: null,
  ...over,
});
const slide = (at: string, n: number, file = 'COPIL-v2.pdf', sha = 'aaa111') => entry(at, 'slide', { attachmentId: `att-${file}`, fileName: file, sha256: sha, slide: n });

describe('instant d’une proposition dans l’enregistrement', () => {
  it('heure pendant la capture : instant depuis le début, pauses retirées (règle de session-log)', () => {
    expect(proposalInstant(T('09:07:12'), [cap()])).toEqual({ kind: 'at', recordingId: 'rec-1', ms: 432_000 });
    const pause: CollectionGap = { kind: 'pause', from: T('09:05:00'), to: T('09:10:00'), atMs: 300_000 };
    expect(proposalInstant(T('09:12:00'), [cap({ gaps: [pause] })])).toEqual({ kind: 'at', recordingId: 'rec-1', ms: 420_000 });
  });

  it('avant le début de la capture : instant inconnu, jamais 0:00', () => {
    expect(proposalInstant(T('08:59:59'), [cap()])).toEqual({ kind: 'before_capture' });
  });

  it('dans une pause : dit tel quel, avec l’intervalle et l’instant de la reprise', () => {
    const pause: CollectionGap = { kind: 'pause', from: T('09:05:00'), to: T('09:10:00'), atMs: 300_000 };
    expect(proposalInstant(T('09:07:00'), [cap({ gaps: [pause] })])).toEqual({ kind: 'in_gap', recordingId: 'rec-1', gap: pause });
  });

  it('après une interruption sans heure, ou un intervalle resté ouvert : instant inconnu', () => {
    const blind: CollectionGap = { kind: 'interruption', from: null, to: null, atMs: 60_000 };
    expect(proposalInstant(T('09:00:30'), [cap({ gaps: [blind] })])).toEqual({ kind: 'at', recordingId: 'rec-1', ms: 30_000 });
    expect(proposalInstant(T('09:02:00'), [cap({ gaps: [blind] })])).toEqual({ kind: 'after_interruption', recordingId: 'rec-1' });
    const open: CollectionGap = { kind: 'panne', from: T('09:20:00'), to: null, atMs: 1_200_000 };
    expect(proposalInstant(T('09:25:00'), [cap({ gaps: [open] })])).toEqual({ kind: 'after_interruption', recordingId: 'rec-1' });
  });

  it('après la fin de la capture : instant inconnu', () => {
    expect(proposalInstant(T('10:00:01'), [cap()])).toEqual({ kind: 'after_end', recordingId: 'rec-1' });
  });

  it('capture sans relevé des intervalles : instant inconnu', () => {
    expect(proposalInstant(T('09:10:00'), [cap({ gaps: null })])).toEqual({ kind: 'no_record', recordingId: 'rec-1' });
    expect(proposalInstant(T('09:10:00'), [cap({ gaps: undefined })])).toEqual({ kind: 'no_record', recordingId: 'rec-1' });
  });

  it('aucune capture conservée (en cours, supprimée, ou heure illisible) : rien', () => {
    expect(proposalInstant(T('09:10:00'), [])).toEqual({ kind: 'none' });
    expect(proposalInstant(T('09:10:00'), [cap({ recordingId: null })])).toEqual({ kind: 'none' });
    expect(proposalInstant('pas une heure', [cap()])).toEqual({ kind: 'none' });
  });

  it('plusieurs captures : celle qui a commencé en dernier avant l’heure', () => {
    const second = cap({ recordingId: 'rec-2', startedAt: T('11:00:00'), endedAt: T('11:30:00') });
    expect(proposalInstant(T('11:01:00'), [second, cap()])).toEqual({ kind: 'at', recordingId: 'rec-2', ms: 60_000 });
    expect(proposalInstant(T('10:30:00'), [second, cap()])).toEqual({ kind: 'after_end', recordingId: 'rec-1' });
  });
});

describe('passage autour d’un instant', () => {
  const segments = [seg(0, 10, 'Bonjour.'), seg(10, 30, 'Le budget.'), seg(30, 50, 'Divers.'), seg(50, 70, 'Clôture.'), seg(120, 130, 'Fin.')];

  it('passages qui couvrent l’instant, fenêtre de ± 15 s', () => {
    expect(PASSAGE_WINDOW_MS).toBe(15_000);
    expect(passageAround(segments, 32_000)).toEqual({ first: 1, last: 2, startMs: 10_000, endMs: 50_000 });
    expect(passageAround(segments, 5_000)).toEqual({ first: 0, last: 1, startMs: 0, endMs: 30_000 });
  });

  it('aucun passage dans la fenêtre : rien (aucun passage inventé)', () => {
    expect(passageAround(segments, 95_000)).toBeNull();
  });

  it('texte sans repère de temps : rien', () => {
    expect(passageAround([{ startMs: 0, endMs: 0, text: 'Tout le texte.', speaker: null }], 1_000)).toBeNull();
  });
});

describe('citation retrouvée dans la version citée', () => {
  const segments = [seg(0, 10, 'Bonjour à tous.'), seg(750, 755, 'Marie enverra le budget'), seg(755, 761, 'avant vendredi, promis.'), seg(800, 810, 'Merci.')];

  it('citation sur deux passages, casse, ponctuation et espaces ignorés', () => {
    expect(findQuote(segments, '« marie enverra le BUDGET avant vendredi »')).toEqual({ first: 1, last: 2, startMs: 750_000, endMs: 761_000 });
  });

  it('mots entiers seulement ; citation présente deux fois : aucun passage choisi', () => {
    const s = [seg(0, 5, 'Paulette validera le planning.'), seg(5, 10, 'Merci.'), seg(10, 15, 'Merci.')];
    expect(findQuote(s, 'Paul validera')).toBeNull();
    expect(findQuote(s, 'lette validera')).toBeNull();
    expect(findQuote(s, 'Paulette validera')).toEqual({ first: 0, last: 0, startMs: 0, endMs: 5_000 });
    expect(findQuote(s, 'Merci')).toBeNull();
  });

  it('texte sans repère de temps : citation retrouvée, mais sans durée (aucun instant à dire)', () => {
    const flat = [{ startMs: 0, endMs: 0, text: 'Marie enverra le budget avant vendredi.' }];
    const r = findQuote(flat, 'enverra le budget')!;
    expect(r).toEqual({ first: 0, last: 0, startMs: 0, endMs: 0 });
    expect(textHasTimings(flat)).toBe(false);
    expect(textHasTimings(segments)).toBe(true);
  });

  it('passage de durée nulle d’un texte horodaté : son instant est gardé (même règle que hasTimings, relance 2, R3)', () => {
    const mixed = [seg(0, 4, 'Bonjour.'), { startMs: 5_000, endMs: 5_000, text: 'Marie enverra le budget.' }];
    expect(textHasTimings(mixed)).toBe(true);
    expect(findQuote(mixed, 'Marie enverra le budget')).toEqual({ first: 1, last: 1, startMs: 5_000, endMs: 5_000 });
  });

  it('citation absente du texte, ou vide : non retrouvée', () => {
    expect(findQuote(segments, 'Paul validera le planning')).toBeNull();
    expect(findQuote(segments, ' … ')).toBeNull();
  });
});

describe('pièce projetée à un instant', () => {
  const capture = { startedAt: T('09:00:00'), gaps: [{ kind: 'pause', from: T('09:05:00'), to: T('09:10:00'), atMs: 300_000 }] as CollectionGap[] };
  const entries = [
    slide(T('08:58:00'), 1),
    slide(T('09:02:00'), 2),
    slide(T('09:12:00'), 4, 'COPIL-v3.pdf', 'bbb222'),
    entry(T('09:20:00'), 'slides_closed'),
  ];

  it('à une heure : la dernière diapositive affichée avant (reprend projectedAt)', () => {
    expect(pieceAt(null, entries, T('09:03:00'))).toEqual({ attachmentId: 'att-COPIL-v2.pdf', fileName: 'COPIL-v2.pdf', sha256: 'aaa111', slide: 2 });
  });

  it('la version gardée avec la proposition (B-4) prévaut sur le journal', () => {
    const presented = { attachmentId: 'att-x', fileName: 'Planning.pdf', sha256: 'ccc333', slide: 7 };
    expect(pieceAt(presented, entries, T('09:03:00'))).toEqual(presented);
  });

  it('à un instant de l’enregistrement : pauses retirées, la diapositive affichée à cet instant', () => {
    // 0:01:00 → 09:01 : diapositive 1 (affichée avant le début) ; 0:03:00 → 09:03 : diapositive 2 ; 0:07:00 → 09:12 : diapositive 4.
    expect(pieceAtMs(entries, capture, 60_000)?.slide).toBe(1);
    expect(pieceAtMs(entries, capture, 180_000)?.slide).toBe(2);
    expect(pieceAtMs(entries, capture, 420_000)).toEqual({ attachmentId: 'att-COPIL-v3.pdf', fileName: 'COPIL-v3.pdf', sha256: 'bbb222', slide: 4 });
  });

  it('capture sans relevé des intervalles : aucune pièce (pas même celle affichée avant le départ)', () => {
    expect(pieceAtMs(entries, { startedAt: T('09:00:00'), gaps: null }, 1_200_000)).toBeNull();
  });

  it('après la fermeture des diapositives, ou sans journal : rien', () => {
    expect(pieceAtMs(entries, capture, 1_000_000)).toBeNull();
    expect(pieceAtMs([], capture, 60_000)).toBeNull();
    expect(pieceAt(null, [], T('09:03:00'))).toBeNull();
  });
});
