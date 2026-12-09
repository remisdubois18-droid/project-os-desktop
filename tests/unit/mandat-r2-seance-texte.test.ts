/**
 * Mandat D-288, tranche r2-seance (RD-4f, partie compte rendu ; intervenant au compte rendu) — noyau pur :
 * - intervenant repris seulement quand le passage le porte (« Nom : » au changement d'intervenant, jamais « inconnu ») ;
 * - phrases « Propos non recueillis » de la règle unique (`collection-gaps.ts`), placées par `atMs` au bon point ;
 *   interruption à la fin du point courant ;
 * - empreinte : clé des intervalles écrite seulement s'il y en a ;
 * - lecture des passages par le service : l'intervenant est gardé.
 * Données fictives.
 */
import { describe, expect, it } from 'vitest';
import { parseSegments } from '../../src/backend/modules/meetings/spoken';
import type { CollectionGap } from '../../src/core/contracts/api/recordings';
import type { MeetingTypeConfig } from '../../src/core/contracts/api/meetings';
import type { Item } from '../../src/core/contracts/entities';
import { fingerprintMinutesSource, minutesSourceSnapshot } from '../../src/core/meetings/fingerprint';
import { buildMinutes, type MinutesInput } from '../../src/core/meetings/minutes';
import { classifySpoken, type SpokenSegment } from '../../src/core/meetings/spoken';
import { gapSentence, localClock } from '../../src/core/recordings/collection-gaps';
import { BUILTIN_METHODS } from '../../src/core/methods/builtin';

const agenda = [{ id: 'a' }, { id: 'b' }];
const marks = [
  { agendaId: 'a', startMs: 0 },
  { agendaId: 'b', startMs: 5000 },
];
const vtt: SpokenSegment[] = [
  { startMs: 0, endMs: 4500, text: 'Bonjour à tous, nous ouvrons le COPIL du partenaire.', speaker: 'Marie Martin' },
  { startMs: 5000, endMs: 9000, text: 'Le budget révisé est prêt.', speaker: 'Paul Durand' },
  { startMs: 9500, endMs: 13000, text: 'Je l’enverrai avant vendredi.', speaker: 'Paul Durand' },
];
const clock = (iso: string) => iso.slice(11, 16);

describe('intervenant', () => {
  it('« Nom : » au début du texte de chaque intervenant, puis à chaque changement ; un même intervenant continue', () => {
    const cl = classifySpoken(vtt, agenda, marks);
    expect(cl.byPoint.get('a')).toBe('Marie Martin : Bonjour à tous, nous ouvrons le COPIL du partenaire.');
    expect(cl.byPoint.get('b')).toBe('Paul Durand : Le budget révisé est prêt. Je l’enverrai avant vendredi.');
    const one = classifySpoken(vtt, agenda, []);
    expect(one.unclassified).toBe('Marie Martin : Bonjour à tous, nous ouvrons le COPIL du partenaire.\n\nPaul Durand : Le budget révisé est prêt. Je l’enverrai avant vendredi.');
  });

  it('passage sans intervenant : aucun nom, jamais « inconnu » ; il ouvre un paragraphe après un intervenant nommé', () => {
    const mixed: SpokenSegment[] = [vtt[0]!, { startMs: 4600, endMs: 4900, text: 'Merci.' }, { startMs: 5000, endMs: 6000, text: 'Bien.', speaker: 'Marie Martin' }];
    const text = classifySpoken(mixed, agenda, []).unclassified;
    expect(text).toBe('Marie Martin : Bonjour à tous, nous ouvrons le COPIL du partenaire.\n\nMerci.\n\nMarie Martin : Bien.');
    expect(text).not.toMatch(/inconnu/i);
  });

  it('aucun intervenant : texte identique à celui d’avant la tranche', () => {
    const plain = vtt.map(({ startMs, endMs, text }) => ({ startMs, endMs, text }));
    expect(classifySpoken(plain, agenda, marks).byPoint.get('b')).toBe('Le budget révisé est prêt. Je l’enverrai avant vendredi.');
  });

  it('la lecture des passages par le service garde l’intervenant (et seulement un nom non vide)', () => {
    const raw = JSON.stringify([
      { startMs: 0, endMs: 1000, text: 'Un', speaker: 'Paul Durand' },
      { startMs: 1000, endMs: 2000, text: 'Deux', speaker: null },
      { startMs: 2000, endMs: 3000, text: 'Trois', speaker: '  ' },
      { startMs: 3000, endMs: 4000, text: 'Quatre', speaker: 12 },
    ]);
    expect(parseSegments(raw)).toEqual([
      { startMs: 0, endMs: 1000, text: 'Un', speaker: 'Paul Durand' },
      { startMs: 1000, endMs: 2000, text: 'Deux' },
      { startMs: 2000, endMs: 3000, text: 'Trois' },
      { startMs: 3000, endMs: 4000, text: 'Quatre' },
    ]);
  });
});

describe('propos non recueillis', () => {
  const plain: SpokenSegment[] = [
    { startMs: 0, endMs: 3000, text: 'Ouverture.' },
    { startMs: 3000, endMs: 6000, text: 'Budget.' },
    { startMs: 6000, endMs: 9000, text: 'Suite du budget.' },
  ];
  const twoMarks = [
    { agendaId: 'a', startMs: 0 },
    { agendaId: 'b', startMs: 3000 },
  ];

  it('phrase de la règle unique, placée par `atMs` au point concerné, à son paragraphe', () => {
    const pause: CollectionGap = { kind: 'pause', from: '2026-12-08T10:12:00.000Z', to: '2026-12-08T10:19:00.000Z', atMs: 6000 };
    const cl = classifySpoken(plain, agenda, twoMarks, [pause], clock);
    expect(cl.byPoint.get('a')).toBe('Ouverture.');
    expect(cl.byPoint.get('b')).toBe('Budget.\n\nPropos non recueillis de 10:12 à 10:19 (pause)\n\nSuite du budget.');
    expect(cl.byPoint.get('b')).toContain(gapSentence(pause, clock));
  });

  it('panne, interruption sans heure : phrases de la règle unique ; interruption à la fin du point courant', () => {
    const panne: CollectionGap = { kind: 'panne', from: '2026-12-08T10:01:00.000Z', to: '2026-12-08T10:02:00.000Z', atMs: 1000 };
    const cut: CollectionGap = { kind: 'interruption', from: null, to: null, atMs: 9000 };
    const cl = classifySpoken(plain, agenda, twoMarks, [panne, cut], clock);
    expect(cl.byPoint.get('a')).toBe('Ouverture.\n\nPropos non recueillis de 10:01 à 10:02 (panne du micro)');
    expect(cl.byPoint.get('b')).toBe('Budget. Suite du budget.\n\nPropos non recueillis après 00:00:09 d’enregistrement (capture interrompue)');
  });

  it('pause restée ouverte puis interruption : dite une seule fois (règle `gapSentences`)', () => {
    const gaps: CollectionGap[] = [
      { kind: 'pause', from: '2026-12-08T10:12:00.000Z', to: null, atMs: 6000 },
      { kind: 'interruption', from: '2026-12-08T10:12:00.000Z', to: null, atMs: 6000 },
    ];
    const text = classifySpoken(plain, agenda, twoMarks, gaps, clock).byPoint.get('b')!;
    expect(text.match(/Propos non recueillis/g)).toHaveLength(1);
    expect(text).toContain('Propos non recueillis à partir de 10:12 (capture interrompue)');
  });

  it('au brouillon : sous le point, dans le bloc « Texte parlé » ; « Mes notes » inchangé', () => {
    const def = BUILTIN_METHODS.find((m) => m.key === 'builtin.simple')!;
    const meetingType: MeetingTypeConfig = { key: 'copil', label: 'Copil', sections: [{ key: 'faits', kind: 'facts', title: 'Faits' }] };
    const pause: CollectionGap = { kind: 'pause', from: '2026-12-08T10:12:00.000Z', to: '2026-12-08T10:19:00.000Z', atMs: 6000 };
    const input: MinutesInput = {
      method: def,
      meetingType,
      meeting: { id: 'm', title: 'COPIL' } as Item,
      agenda: [
        { id: 'a', meetingId: 'm', position: 1, title: 'Ouverture', itemId: null, notes: '', uncertain: false, updatedAt: '', updatedBy: '' },
        { id: 'b', meetingId: 'm', position: 2, title: 'Budget', itemId: null, notes: '', uncertain: false, updatedAt: '', updatedBy: '' },
      ],
      participants: [],
      generalNotes: '',
      proposals: [],
      resultItems: new Map(),
      mode: 'transcription',
      spoken: { recordingId: 'r', transcriptId: 't', version: 1, textSha256: 'x', segments: plain, marks: twoMarks, gaps: [pause] },
    };
    const body = buildMinutes(input)[0]!.body;
    expect(body).toContain(`2. Budget\n   Texte parlé :\n      Budget.\n      \n      ${gapSentence(pause, localClock)}`);
    expect(buildMinutes({ ...input, mode: 'notes' })[0]!.body).not.toMatch(/Propos non recueillis/);
  });
});

describe('empreinte de la source', () => {
  const def = BUILTIN_METHODS.find((m) => m.key === 'builtin.simple')!;
  const input = (gaps?: CollectionGap[]): MinutesInput => ({
    method: def,
    meetingType: { key: 'copil', label: 'Copil', sections: [] },
    meeting: { id: 'm', title: 'COPIL' } as Item,
    agenda: [],
    participants: [],
    generalNotes: '',
    proposals: [],
    resultItems: new Map(),
    mode: 'transcription',
    spoken: { recordingId: 'r', transcriptId: 't', version: 1, textSha256: 'x', segments: [], marks: [], ...(gaps ? { gaps } : {}) },
  });
  const hash = (s: string) => s;

  it('sans intervalle : aucune clé `gaps` (aucun brouillon existant déclaré périmé)', () => {
    expect(JSON.stringify(minutesSourceSnapshot(input([])))).not.toContain('gaps');
    expect(fingerprintMinutesSource(input([]), hash)).toBe(fingerprintMinutesSource(input(), hash));
  });

  it('avec un intervalle : la clé entre dans l’empreinte', () => {
    const g: CollectionGap = { kind: 'pause', from: '2026-12-08T10:12:00.000Z', to: '2026-12-08T10:19:00.000Z', atMs: 6000 };
    expect(fingerprintMinutesSource(input([g]), hash)).not.toBe(fingerprintMinutesSource(input(), hash));
    expect(JSON.stringify(minutesSourceSnapshot(input([g])))).toContain('"gaps"');
  });
});
