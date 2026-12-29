/** D-1073 « Qui a parlé » : passages rapprochés des tours de parole, voix numérotées dans l'ordre où on les entend. */
import { describe, expect, it } from 'vitest';
import { hasTimings, speakersOf, withVoices } from '../../src/core/recordings/voices';
import { speakerLabel } from '../../src/backend/modules/backup/anonymize-columns';
// @ts-expect-error Script de construction en JavaScript.
import { VOICE_PRINT, VOICE_TURNS } from '../../scripts/fetch-local-stt.mjs';
import { LOCAL_VOICE_FILES } from '../../src/core/providers/localStt';

const seg = (startMs: number, endMs: number, text = 'x', speaker: string | null = null) => ({ startMs, endMs, text, speaker });

describe('D-1073 : voix données aux passages', () => {
  it('la voix qui parle le plus longtemps pendant le passage l’emporte ; « Voix 1 » est la première entendue', () => {
    const out = withVoices([seg(0, 4000), seg(4000, 9000), seg(9000, 12000)], [
      { startMs: 0, endMs: 4500, voice: 7 },
      { startMs: 4500, endMs: 9000, voice: 2 },
      { startMs: 9000, endMs: 12000, voice: 7 },
    ]);
    expect(out.map((s) => s.speaker)).toEqual(['Voix 1', 'Voix 2', 'Voix 1']);
  });
  it('plusieurs tours courts de la même voix s’additionnent ; un long tour commencé bien avant compte aussi', () => {
    expect(withVoices([seg(10_000, 14_000)], [{ startMs: 10_000, endMs: 11_000, voice: 1 }, { startMs: 11_000, endMs: 12_500, voice: 2 }, { startMs: 12_500, endMs: 13_500, voice: 1 }])[0]!.speaker).toBe('Voix 1');
    const turns = [{ startMs: 0, endMs: 60_000, voice: 3 }, ...Array.from({ length: 20 }, (_, i) => ({ startMs: 100 + i * 1000, endMs: 200 + i * 1000, voice: 4 }))];
    expect(withVoices([seg(50_000, 52_000)], turns)[0]!.speaker).toBe('Voix 1');
  });
  it('sans voix trouvée, l’intervenant d’avant est gardé ; les mots et les instants ne changent pas', () => {
    expect(withVoices([seg(0, 1000, 'oui', 'Alice Martin')], [{ startMs: 5000, endMs: 6000, voice: 0 }])).toEqual([seg(0, 1000, 'oui', 'Alice Martin')]);
  });
  it('liste des voix avec un extrait reconnaissable', () => {
    const s = [seg(0, 1, 'Oui.', 'Voix 1'), seg(1, 2, 'Je propose de commencer par le budget du lot deux.', 'Voix 1'), seg(2, 3, 'D’accord', 'Voix 2'), seg(3, 4, 'rien')];
    expect(speakersOf(s)).toEqual([
      { speaker: 'Voix 1', passages: 2, sample: 'Je propose de commencer par le budget du lot deux.' },
      { speaker: 'Voix 2', passages: 1, sample: 'D’accord' },
    ]);
    expect(hasTimings([seg(0, 0)])).toBe(false);
    expect(hasTimings(s)).toBe(true);
  });
  it('« Voix 3 » n’est pas un nom de personne pour l’anonymisation', () => {
    expect(speakerLabel('Voix 3')).toBe(true);
    expect(speakerLabel('Alice Voix')).toBe(false);
  });
  it('mêmes noms de fichiers à la construction et à l’usage', () => {
    expect(VOICE_TURNS.file.to).toBe(`voices/${LOCAL_VOICE_FILES.turns}`);
    expect(VOICE_PRINT.to).toBe(`voices/${LOCAL_VOICE_FILES.voiceprint}`);
  });
});
