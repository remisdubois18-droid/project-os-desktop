/**
 * Qui a parlé (D-1073) : rapproche les passages du texte et les tours de parole trouvés dans le son. Fonctions pures.
 * Le moteur ne connaît que des voix numérotées ; les noms sont donnés par une personne.
 */
import { foldText } from '../domain/text';
import type { TranscriptionSegment } from '../providers/catalog';

/** Le texte dit-il quand chaque passage a été prononcé ? Sans cela, aucune voix ne peut lui être donnée. */
export const hasTimings = (segments: readonly Pick<TranscriptionSegment, 'startMs' | 'endMs'>[]): boolean => segments.some((s) => s.endMs > s.startMs);

/**
 * Donne à chaque passage la voix qui parle le plus longtemps pendant lui : « Voix 1 » est la première entendue. Un passage
 * sans voix trouvée garde l'intervenant qu'il avait.
 */
export function withVoices(segments: readonly TranscriptionSegment[], turns: readonly { startMs: number; endMs: number; voice: number }[]): TranscriptionSegment[] {
  const sorted = [...turns].sort((a, b) => a.startMs - b.startMs);
  const longest = sorted.reduce((m, t) => Math.max(m, t.endMs - t.startMs), 0);
  const names = new Map<number, string>();
  return segments.map((s) => {
    const time = new Map<number, number>();
    // Premier tour qui peut encore toucher ce passage (recherche par moitiés : une longue réunion a des milliers de tours).
    let lo = 0;
    let hi = sorted.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (sorted[mid]!.startMs + longest <= s.startMs) lo = mid + 1;
      else hi = mid;
    }
    for (let i = lo; i < sorted.length && sorted[i]!.startMs < s.endMs; i++) {
      const t = sorted[i]!;
      const both = Math.min(t.endMs, s.endMs) - Math.max(t.startMs, s.startMs);
      if (both > 0) time.set(t.voice, (time.get(t.voice) ?? 0) + both);
    }
    let best: number | null = null;
    for (const [voice, ms] of time) if (best === null || ms > time.get(best)!) best = voice;
    if (best === null) return { ...s };
    if (!names.has(best)) names.set(best, `Voix ${names.size + 1}`);
    return { ...s, speaker: names.get(best)! };
  });
}

/** Personnes ou voix du texte, dans l'ordre où on les entend : nombre de passages et premier passage assez long pour les reconnaître. */
export function speakersOf(segments: readonly TranscriptionSegment[]): { speaker: string; passages: number; sample: string }[] {
  const out = new Map<string, { speaker: string; passages: number; sample: string }>();
  for (const s of segments) {
    if (!s.speaker) continue;
    const x = out.get(s.speaker) ?? { speaker: s.speaker, passages: 0, sample: '' };
    x.passages++;
    if (x.sample.length < 40 && s.text.trim().length > x.sample.length) x.sample = s.text.trim();
    out.set(s.speaker, x);
  }
  return [...out.values()];
}

/** Participants dont le nom est celui d'une personne qui parle, et qui ne sont pas encore notés présents (D-1407). Rien n'est noté d'office. */
export function heardNotPresent<P extends { name: string; attendance: string }>(speakers: readonly { speaker: string }[], participants: readonly P[]): P[] {
  const heard = new Set(speakers.map((s) => foldText(s.speaker)));
  return participants.filter((p) => p.attendance !== 'present' && heard.has(foldText(p.name)));
}
