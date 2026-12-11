/**
 * Mandat D-288, tranche r2-seance — écrans : « Texte parlé » dit l'origine d'un repère (« posé par la séance (passage au
 * point à 10:14) »), garde **Retirer le repère**, compte les repères posés par la séance et dit qu'un enregistrement importé
 * n'en a pas ; la console écrit le journal sans attendre (entrées des diapositives). Rendu statique ; le parcours complet est
 * prouvé par l'e2e.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { MeetingDetail, MinutesSourceInfo, SessionLogEntry } from '../../src/core/contracts/api/meetings';
import type { Item } from '../../src/core/contracts/entities';
import { localClock } from '../../src/core/recordings/collection-gaps';
import { ToastProvider } from '../../src/renderer/components/toast';
import { nextSlideLog, sessionLogEnabled, SLIDE_LOG_START, slideLogEntry } from '../../src/renderer/features/meetings/SessionConsole';
import { IMPORTED_NO_SESSION_MARKS, marksList, marksSummary, markOrigin, SpokenText } from '../../src/renderer/features/meetings/SpokenText';

(globalThis as unknown as { window: object }).window = {};

const point = (id: string, position: number, title: string) => ({ id, meetingId: 'm1', position, title, itemId: null, notes: '', uncertain: false, updatedAt: '', updatedBy: '' });
const meeting = { id: 'm1', projectId: 'p1', typeKey: 'reunion', ref: 'R-1', title: 'COPIL', state: 'tenue', fields: {}, rev: 1, deletedAt: null } as unknown as Item;
const agenda = [point('a', 1, 'Accueil'), point('b', 2, 'Budget'), point('c', 3, 'Divers'), point('d', 4, 'Clôture')];
const detail = (): MeetingDetail =>
  ({
    meeting,
    meetingType: { key: 'copil', label: 'Copil', sections: [] },
    date: null,
    category: 'done',
    generalNotes: '',
    editable: { agenda: false, content: true },
    agenda,
    participants: [],
    attachments: [],
    proposals: [],
    produced: [],
    minutesDraft: null,
    minutesVersions: [],
  }) as unknown as MeetingDetail;
const entry = (at: string, agendaId: string): SessionLogEntry => ({ at, kind: 'point', agendaId, attachmentId: null, fileName: null, sha256: null, slide: null });
const START = '2026-12-08T09:58:00.000Z';
const source = (over: Partial<MinutesSourceInfo> = {}): MinutesSourceInfo => ({
  meetingId: 'm1',
  team: false,
  chosenMode: 'transcription',
  defaultMode: null,
  effectiveMode: 'transcription',
  fallbackReason: null,
  isDefault: false,
  recordings: [{ recordingId: 'r1', fileName: 'capture.webm', transcriptId: 't1', version: 1, correctedFrom: null, characters: 1234, segmentCount: 3, hasTimings: true }],
  selectedRecordingId: 'r1',
  marks: [
    { agendaId: 'a', startMs: 0, origin: 'session' },
    { agendaId: 'b', startMs: 750_000, origin: 'session' },
    { agendaId: 'c', startMs: 900_000 },
    { agendaId: 'd', startMs: 1_200_000, origin: 'session' },
  ],
  effect: { perPoint: [], unclassified: 0, tooLong: null },
  draftBase: null,
  session: {
    entries: [entry('2026-12-08T09:57:00.000Z', 'a'), entry('2026-12-08T10:10:30.000Z', 'b'), entry('2026-12-08T10:12:00.000Z', 'c'), entry('2026-12-08T10:18:00.000Z', 'd')],
    capture: { startedAt: START, gaps: [] },
    refused: [],
  },
  ...over,
});
const html = (el: ReturnType<typeof createElement>) => renderToStaticMarkup(createElement(ToastProvider, null, el));

describe('compteur et origine des repères', () => {
  it('« N points sur M ont un repère (K posés par la séance) » ; sans repère de séance : phrase d’avant', () => {
    expect(marksSummary(4, 4, 3)).toBe('4 points sur 4 ont un repère (3 posés par la séance).');
    expect(marksSummary(2, 4, 1)).toBe('2 points sur 4 ont un repère (1 posé par la séance).');
    expect(marksSummary(2, 4, 0)).toBe('2 points sur 4 ont un repère.');
    expect(marksSummary(2, 4)).toBe('2 points sur 4 ont un repère.');
  });

  it('origine : heure du passage au point, ou point en cours au début de l’enregistrement ; manuel : rien', () => {
    const src = source();
    const list = marksList(agenda, src.marks, src.session);
    expect(list.map((m) => m.origin)).toEqual(['session', 'session', 'manual', 'session']);
    expect(markOrigin(list[1]!)).toBe(`posé par la séance (passage au point à ${localClock('2026-12-08T10:10:30.000Z')})`);
    expect(markOrigin(list[0]!)).toBe(`posé par la séance (point en cours au début de l’enregistrement, ${localClock('2026-12-08T09:57:00.000Z')})`);
    expect(markOrigin(list[2]!)).toBe('');
  });
});

describe('Texte parlé', () => {
  it('dit « posé par la séance », garde « Retirer le repère » sur chaque repère, et le compteur', () => {
    const out = html(createElement(SpokenText, { detail: detail(), source: source(), onChanged: () => undefined }));
    expect(out).toContain('4 points sur 4 ont un repère (3 posés par la séance).');
    expect(out).toContain(`2. Budget — commence à 12:30 — posé par la séance (passage au point à ${localClock('2026-12-08T10:10:30.000Z')})`);
    expect(out).toContain('3. Divers — commence à 15:00');
    expect(out).not.toContain('3. Divers — commence à 15:00 — posé');
    expect(out.match(/Retirer le repère/g)).toHaveLength(4);
    expect(out).not.toContain(IMPORTED_NO_SESSION_MARKS);
  });

  it('enregistrement importé : la phrase le dit ; aucun « (s) »', () => {
    const out = html(createElement(SpokenText, { detail: detail(), source: source({ marks: [{ agendaId: 'a', startMs: 0 }], session: { entries: [], capture: null, refused: [] } }), onChanged: () => undefined }));
    expect(out).toContain(IMPORTED_NO_SESSION_MARKS);
    expect(IMPORTED_NO_SESSION_MARKS).toBe('Aucun repère de séance pour un enregistrement importé : posez les repères à la main.');
    expect(out).not.toContain('(s)');
  });

  it('espace d’équipe ou réponse ancienne sans partie « séance » : rien de plus', () => {
    const out = html(createElement(SpokenText, { detail: detail(), source: source({ session: undefined, marks: [{ agendaId: 'a', startMs: 0 }] }), onChanged: () => undefined }));
    expect(out).not.toContain('posé par la séance');
    expect(out).not.toContain(IMPORTED_NO_SESSION_MARKS);
  });
});

describe('console : entrées des diapositives', () => {
  it('pièce de la réunion : numéro et pièce ; document du projet : numéro seul ; fermeture', () => {
    expect(slideLogEntry({ source: 'a:piece-1', page: 4 })).toEqual({ kind: 'slide', attachmentId: 'piece-1', slide: 4 });
    expect(slideLogEntry({ source: 'd:doc-9', page: 2 })).toEqual({ kind: 'slide', slide: 2 });
    expect(slideLogEntry(null)).toEqual({ kind: 'slides_closed' });
  });
});

describe('relance 1 : console', () => {
  it('D3 : la diapositive d’une reprise de la projection est notée, puis sa fermeture ; une position déjà notée ne l’est pas deux fois', () => {
    const reprise = nextSlideLog(SLIDE_LOG_START, { source: 'a:piece-1', page: 3 });
    expect(reprise.entry).toEqual({ kind: 'slide', attachmentId: 'piece-1', slide: 3 });
    expect(nextSlideLog(reprise.state, { source: 'a:piece-1', page: 3 }).entry).toBeNull();
    const fermeture = nextSlideLog(reprise.state, null);
    expect(fermeture.entry).toEqual({ kind: 'slides_closed' });
    expect(fermeture.state).toEqual(SLIDE_LOG_START);
    // Fermeture sans diapositive notée : rien.
    expect(nextSlideLog(SLIDE_LOG_START, null).entry).toBeNull();
  });

  it('D2 : réunion non modifiable ici (projet clôturé, réunion annulée) ou sans réunion : la console n’écrit pas', () => {
    expect(sessionLogEnabled('m1', true)).toBe(true);
    expect(sessionLogEnabled('m1', false)).toBe(false);
    expect(sessionLogEnabled(undefined, true)).toBe(false);
  });
});
