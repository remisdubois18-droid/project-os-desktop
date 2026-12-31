/** D-1409, noyau : textes de plusieurs enregistrements mis bout à bout, et ce qu'un fichier de sous-titres abîmé laisse lire. */
import { describe, expect, it } from 'vitest';
import { classifySpoken, joinSpoken, type SpokenSource } from '../../src/core/meetings/spoken';
import { importRemark, parseTranscriptFile } from '../../src/core/recordings/transcript-import';

const source = (id: string, over: Partial<SpokenSource> = {}): SpokenSource => ({ recordingId: id, transcriptId: `t-${id}`, version: 1, textSha256: `sha-${id}`, segments: [{ startMs: 1000, endMs: 4000, text: `Texte ${id}.` }], marks: [], ...over });
const read = (name: string, text: string) => parseTranscriptFile(name, new TextEncoder().encode(text));

describe('textes réunis', () => {
  it('un seul enregistrement : rendu tel quel', () => {
    const one = source('a');
    expect(joinSpoken([one])).toBe(one);
    expect(joinSpoken([])).toBeNull();
  });

  it('chaque texte suit le précédent, avec ses repères et ses intervalles ; un point qui revient garde tout son texte', () => {
    const joined = joinSpoken([
      source('a', { marks: [{ agendaId: 'p1', startMs: 0 }] }),
      source('b', { segments: [{ startMs: 0, endMs: 1000, text: 'Suite.' }, { startMs: 2000, endMs: 3000, text: 'Autre point.' }, { startMs: 5000, endMs: 6000, text: 'Retour.' }], marks: [{ agendaId: 'p2', startMs: 2000 }, { agendaId: 'p1', startMs: 5000 }], gaps: [{ kind: 'pause', from: '2026-12-10T10:00:00Z', to: '2026-12-10T10:05:00Z', atMs: 1500 }] }),
    ])!;
    expect(joined.segments.map((s) => s.startMs)).toEqual([1000, 6000, 8000, 11_000]);
    expect(joined.marks).toEqual([{ agendaId: 'p1', startMs: 0 }, { agendaId: 'p2', startMs: 8000 }, { agendaId: 'p1', startMs: 11_000 }]);
    // Rangé à sa place, il garde l'instant de son propre enregistrement.
    expect(joined.gaps).toMatchObject([{ atMs: 1500, placeMs: 7500 }]);
    expect(joined).toMatchObject({ recordingId: 'a+b', transcriptId: 't-a+t-b', textSha256: 'sha-a+sha-b' });
    const { byPoint, unclassified } = classifySpoken(joined.segments, [{ id: 'p1' }, { id: 'p2' }], joined.marks, joined.gaps);
    expect(byPoint.get('p1')).toMatch(/^Texte a\.\n\nSuite\.[\s\S]*Retour\.$/);
    expect(byPoint.get('p2')).toBe('Autre point.');
    expect(unclassified).toBe('');
  });

  it('« Voix 1 » de deux enregistrements reste deux voix ; un nom ne change pas', () => {
    const said = (...who: string[]) => ({ segments: who.map((speaker, i) => ({ startMs: i * 1000, endMs: i * 1000 + 500, text: 'Oui.', speaker })) });
    const joined = joinSpoken([source('a', said('Voix 1', 'Voix 2')), source('b', said('Voix 1', 'Alix Martin')), source('c', said('Speaker 1'))])!;
    expect(joined.segments.map((s) => s.speaker)).toEqual(['Voix 1', 'Voix 2', 'Voix 3', 'Alix Martin', 'Speaker 4']);
  });

  it('un repère placé après la fin d’un texte ne range pas le début du suivant', () => {
    const joined = joinSpoken([source('a', { marks: [{ agendaId: 'p1', startMs: 0 }, { agendaId: 'p2', startMs: 60_000 }] }), source('b')])!;
    expect(joined.marks).toEqual([{ agendaId: 'p1', startMs: 0 }]);
  });

  it('un texte sans aucune heure ne recouvre pas le suivant', () => {
    const flat = { segments: [{ startMs: 0, endMs: 0, text: 'Notes.' }] };
    expect(classifySpoken(joinSpoken([source('a', flat), source('b', flat)])!.segments, [], []).unclassified).toBe('Notes.\n\nNotes.');
  });
});

describe('sous-titres abîmés', () => {
  it('SRT : le passage abîmé est écarté et sa ligne rendue', () => {
    const r = read('a.srt', '1\n00:00:01,000 --> 00:00:02,000\nUn.\n\n2\n00:00:0x,000 --> 00:00:04,000\nDeux.\n\n3\n00:00:09,000 --> 00:00:05,000\nTrois.\n\n4\n00:00:10,000 --> 00:00:11,000\nQuatre.\n');
    expect(r).toMatchObject({ ok: true, skipped: [6, 10], untimed: [] });
    expect(r.ok && r.segments.map((s) => s.text)).toEqual(['Un.', 'Quatre.']);
    expect(r.ok && importRemark(r)).toBe('2 passages abîmés, écartés (lignes 6, 10 du fichier).');
  });

  it('TXT : une heure illisible laisse son texte avec le passage voisin', () => {
    const r = read('a.txt', '00:00:00 Bonjour.\n00:75:00 Suite.\n00:00:09 Fin.\n');
    expect(r).toMatchObject({ ok: true, untimed: [2], text: 'Bonjour.\n00:75:00 Suite. Fin.' });
    expect(r.ok && importRemark(r)).toBe('1 heure illisible : le texte est gardé avec le passage voisin (ligne 2 du fichier).');
  });

  it('plus de passages abîmés que de passages lus : refus, la première ligne fautive est nommée', () => {
    expect(read('a.txt', '00:75:00 Un.\n00:76:00 Deux.\n')).toMatchObject({ ok: false, line: 1 });
    expect(read('a.vtt', 'WEBVTT\n\nbla\nbla\n\nbli\nbli\n\n00:00:01.000 --> 00:00:02.000\nUn.\n')).toMatchObject({ ok: false, line: 3 });
  });

  it('fichier sain : rien à dire', () => {
    const r = read('a.vtt', 'WEBVTT\n\n00:00:01.000 --> 00:00:02.000\nUn.\n');
    expect(r.ok && importRemark(r)).toBeNull();
  });
});
