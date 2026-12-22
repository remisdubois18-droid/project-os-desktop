/**
 * V-05 (vérification de l'audit du 21/12/2026) : une note écrite pendant la réunion figure toujours dans le compte rendu, une seule
 * fois, avec la mention que le point est incertain. Vérifié sur tous les types de réunion des méthodes fournies, pour les trois sources
 * (notes, texte parlé, changement d'état), puis sur des types sans rubrique « Faits et échanges ».
 */
import { describe, expect, it } from 'vitest';
import type { AgendaPoint, MeetingTypeConfig, MinutesSection } from '../../src/core/contracts/api/meetings';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { resolveMeetingsConfig } from '../../src/core/meetings/config';
import { fingerprintMinutesSource } from '../../src/core/meetings/fingerprint';
import { onlyAgendaTitles } from '../../src/core/meetings/merge';
import { buildMinutes, type MinutesInput } from '../../src/core/meetings/minutes';
import { BUILTIN_METHODS } from '../../src/core/methods/builtin';
import { METHOD_LIBRARY } from '../../src/core/methods/library';

const NOTE_SURE = 'Note du point sûr.';
const NOTE_INCERTAINE = 'Note du point à confirmer.';
const NOTE_GENERALE = 'Note générale de la séance.';
const PARLE_SUR = 'Parole sur le point sûr.';
const PARLE_INCERTAIN = 'Parole sur le point à confirmer.';
const PARLE_AVANT = 'Parole avant le premier point.';

const point = (position: number, title: string, notes: string, uncertain: boolean): AgendaPoint => ({ id: `p${position}`, meetingId: 'm1', position, title, itemId: null, notes, uncertain, updatedAt: '', updatedBy: '' });
const input = (method: MethodDefinition, meetingType: MeetingTypeConfig, over: Partial<MinutesInput> = {}): MinutesInput => ({
  method,
  meetingType,
  meeting: { id: 'm1', ref: 'R-1', title: 'Réunion', typeKey: 'reunion', fields: {}, state: null } as never,
  agenda: [point(1, 'Budget', NOTE_SURE, false), point(2, 'Livraison', NOTE_INCERTAINE, true)],
  participants: [],
  generalNotes: NOTE_GENERALE,
  proposals: [],
  resultItems: new Map(),
  mode: 'transcription',
  spoken: {
    recordingId: 'r',
    transcriptId: 't',
    version: 1,
    textSha256: 'x',
    segments: [
      { startMs: 0, endMs: 500, text: PARLE_AVANT },
      { startMs: 1000, endMs: 1500, text: PARLE_SUR },
      { startMs: 5000, endMs: 5500, text: PARLE_INCERTAIN },
    ],
    marks: [
      { agendaId: 'p1', startMs: 1000 },
      { agendaId: 'p2', startMs: 5000 },
    ],
  },
  lifts: [
    { agendaId: 'p1', itemId: 'i1', ref: 'A-1', typeLabel: 'Action', title: 'Sûre', state: 'faite', stateLabel: 'Terminée', on: '2026-12-21' },
    { agendaId: 'p2', itemId: 'i2', ref: 'A-2', typeLabel: 'Action', title: 'Incertaine', state: 'faite', stateLabel: 'Terminée', on: '2026-12-21' },
  ],
  ...over,
});
const SOURCES = [NOTE_SURE, NOTE_INCERTAINE, NOTE_GENERALE, PARLE_SUR, PARLE_INCERTAIN, PARLE_AVANT, 'Action A-1 « Sûre »', 'Action A-2 « Incertaine »'];
const text = (s: MinutesSection[]) => s.map((x) => x.body).join('\n');
const times = (body: string, needle: string) => body.split(needle).length - 1;

/** Tous les types de réunion des méthodes fournies, toutes versions (la dernière de chacune est celle d'un nouveau projet). */
const TYPES = [...BUILTIN_METHODS, ...METHOD_LIBRARY.map((e) => e.definition)].flatMap((m) => resolveMeetingsConfig(m).config.meetingTypes.map((t) => ({ name: `${m.name} ${m.version} — ${t.label}`, method: m, type: t })));

describe('V-05 — chaque type de réunion fourni garde toutes les notes, une seule fois', () => {
  it('les 34 types des méthodes prêtes à l’emploi sont parcourus', () => {
    const keys = new Set(METHOD_LIBRARY.flatMap((e) => resolveMeetingsConfig(e.definition).config.meetingTypes.map((t) => `${e.definition.key}/${t.key}`)));
    expect(keys.size).toBe(34);
  });

  it.each(TYPES)('$name', ({ method, type }) => {
    const sections = buildMinutes(input(method, type));
    const all = text(sections);
    for (const s of SOURCES) expect(times(all, s), s).toBe(1);
    // Le caractère incertain est dit : par la rubrique « incertains » quand elle existe, sinon à côté du titre du point.
    const holder = sections.find((s) => s.body.includes(NOTE_INCERTAINE))!;
    if (type.sections.some((s) => s.kind === 'uncertain')) expect(holder.kind).toBe('uncertain');
    else expect(holder.body).toContain('2. Livraison — point incertain\n');
    expect(all).not.toContain('Budget — point incertain');
  });
});

describe('V-05 — types de réunion personnalisés', () => {
  const method = BUILTIN_METHODS[0]!;
  const type = (...kinds: ('validated' | 'uncertain' | 'facts')[]): MeetingTypeConfig => ({ key: 't', label: 'T', sections: kinds.map((kind) => ({ key: kind, kind, title: kind })) }) as MeetingTypeConfig;

  it.each([[['validated']], [['validated', 'uncertain']], [['facts', 'uncertain']], [['facts']]] as const)('rubriques %j : rien ne manque, rien en double', (kinds) => {
    const all = text(buildMinutes(input(method, type(...kinds))));
    for (const s of SOURCES) expect(times(all, s), s).toBe(1);
  });

  it('sans rubrique de faits et sans rien d’écrit : aucune rubrique ajoutée', () => {
    const empty = input(method, type('validated'), { agenda: [point(1, 'Budget', '', false)], generalNotes: '', lifts: [], mode: 'notes', spoken: undefined });
    expect(buildMinutes(empty).map((s) => s.key)).toEqual(['validated']);
  });

  it('un point incertain sans note reste un simple sous-titre pour la régénération', () => {
    const bare = input(method, type('facts'), { agenda: [point(1, 'Livraison', '', true)], generalNotes: '', lifts: [], mode: 'notes', spoken: undefined });
    expect(onlyAgendaTitles(buildMinutes(bare)[0]!.body)).toBe(true);
  });

  it('un brouillon d’avant, où la note manquait, est dit à régénérer ; les autres gardent leur empreinte', () => {
    const snapshot = (i: MinutesInput) => fingerprintMinutesSource(i, (t) => t);
    const notes = { mode: 'notes' as const, spoken: undefined, lifts: [] };
    expect(snapshot(input(method, type('facts'), notes))).toContain('"notesPlaced":true');
    expect(snapshot(input(method, type('validated'), notes))).toContain('"notesPlaced":true');
    // Seul un changement d'état manquait : même règle.
    expect(snapshot(input(method, type('validated'), { mode: 'notes', spoken: undefined, generalNotes: '', agenda: [point(1, 'Budget', '', false)] }))).toContain('"notesPlaced":true');
    expect(snapshot(input(method, type('facts', 'uncertain'), notes))).not.toContain('notesPlaced');
    expect(snapshot(input(method, type('facts'), { ...notes, agenda: [point(1, 'Budget', NOTE_SURE, false)] }))).not.toContain('notesPlaced');
  });
});
