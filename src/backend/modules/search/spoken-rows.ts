/**
 * Ce qui s'est dit en réunion (D-1074) : dernière version du texte de chaque enregistrement, lue passage par passage. Le nom de la
 * personne qui parle (D-1073) compte avec ses mots. Rien n'est envoyé à une IA : l'assistant dresse sa propre liste de familles.
 */
import type { SearchRawField } from '../../../core/contracts/api/search';
import { matchText } from '../../../core/domain/search-text';

export interface SpokenRow {
  id: string;
  recording_id: string;
  meeting_id: string;
  text: string;
  segments: string;
  created_at: string;
  type_key: string;
  ref: string;
  title: string;
  item_deleted_at: string | null;
}

interface Passage {
  startMs: number;
  endMs: number;
  line: string;
  speaker: string;
}

/** Passages dans l'ordre et au rang où l'écran les montre ; un passage mal formé garde son rang, vide. */
function passagesOf(segments: string): Passage[] {
  let list: unknown;
  try {
    list = JSON.parse(segments);
  } catch {
    return [];
  }
  if (!Array.isArray(list)) return [];
  return list.map((e: unknown) => {
    const { startMs, endMs, text, speaker } = (typeof e === 'object' && e !== null ? e : {}) as Record<string, unknown>;
    const who = typeof speaker === 'string' ? speaker.trim() : '';
    const said = typeof text === 'string' ? text : '';
    const at = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : 0);
    return { startMs: at(startMs), endMs: at(endMs), speaker: who, line: who ? `${who} : ${said}` : said };
  });
}

/** Texte cherché d'un enregistrement : le même pour l'index et pour la lecture directe. */
export function spokenText(row: Pick<SpokenRow, 'text' | 'segments'>): string {
  const lines = passagesOf(row.segments).map((p) => p.line);
  return lines.some((l) => l !== '') ? lines.join('\n') : row.text;
}

const clock = (ms: number): string => {
  const s = Math.floor(ms / 1000);
  const two = (n: number) => String(n).padStart(2, '0');
  return s >= 3600 ? `${Math.floor(s / 3600)}:${two(Math.floor(s / 60) % 60)}:${two(s % 60)}` : `${Math.floor(s / 60)}:${two(s % 60)}`;
};

/** Passage à montrer : le premier qui porte tous les mots, sinon celui qui en porte le plus ; `null` si le texte ne les a pas tous. */
export function spokenHit(row: SpokenRow, words: readonly string[], chunks: (text: string) => string[]): { fields: SearchRawField[]; typeLabel: string; spoken: { recordingId: string; first: number; startMs: number; endMs: number } } | null {
  const found = chunks(spokenText(row)).map((c) => matchText(c, words)).filter((m) => m.hits.length > 0);
  if (new Set(found.flatMap((m) => m.hits.map((h) => h.word))).size < words.length || found.length === 0) return null;
  const passages = passagesOf(row.segments);
  let best = -1;
  let count = 0;
  let snippet = found[0]!.snippet;
  for (let i = 0; i < passages.length && count < words.length; i++) {
    const m = matchText(passages[i]!.line, words);
    const n = new Set(m.hits.map((h) => h.word)).size;
    if (n <= count) continue;
    best = i;
    count = n;
    snippet = m.snippet;
  }
  const p = passages[best];
  const time = p && (passages.length > 1 || p.endMs > p.startMs) ? ` à ${clock(p.startMs)}` : '';
  return {
    fields: found.map((m) => ({ field: 'content', hits: m.hits, snippet })),
    typeLabel: `Dit${p?.speaker ? ` par ${p.speaker}` : ' en réunion'}${time}`,
    spoken: { recordingId: row.recording_id, first: Math.max(0, best), startMs: p?.startMs ?? 0, endMs: p?.endMs ?? 0 },
  };
}
