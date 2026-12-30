/** Ce qu'une personne a dit (D-1245) : dans une transcription, par l'intervenant de chaque passage ; dans un compte rendu, par « Nom : ». Noyau pur. */
import type { NameMatcher } from './everything';

/** « 1:02:05 », ou « 2:05 » avant la première heure. */
function clock(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const pair = (n: number) => String(n).padStart(2, '0');
  const [h, m, s] = [Math.floor(total / 3600), Math.floor(total / 60) % 60, total % 60];
  return h > 0 ? `${h}:${pair(m)}:${pair(s)}` : `${m}:${pair(s)}`;
}

/** Passages dits par la personne, avec leur instant ; chaîne vide : elle ne parle pas dans ce texte. `segments` vient de la base. */
export function saidInTranscript(segments: unknown, names: NameMatcher): string {
  if (!Array.isArray(segments)) return '';
  return (segments as ({ speaker?: unknown; text?: unknown; startMs?: unknown } | null)[])
    .flatMap((x) => (typeof x?.speaker === 'string' && typeof x.text === 'string' && names.designates(x.speaker) ? [`[${clock(Number(x.startMs) || 0)}] ${x.text.trim()}`] : []))
    .join(' ');
}

/**
 * Paragraphes d'un compte rendu dits par la personne : de « Nom : » jusqu'au paragraphe qu'ouvre un autre intervenant. `speakers` : tous les
 * intervenants gardés avec ce compte rendu.
 */
export function saidInMinutes(text: string, speakers: readonly string[], names: NameMatcher): string {
  const out: string[] = [];
  let hers = false;
  for (const paragraph of text.split(/\n{2,}/)) {
    const speaker = speakers.find((s) => paragraph.startsWith(`${s} : `));
    if (speaker !== undefined) hers = names.designates(speaker);
    if (hers) out.push(paragraph);
  }
  return out.join('\n\n');
}
