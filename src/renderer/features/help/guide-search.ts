/**
 * D-813 — chercher dans le guide : ses chapitres sont découpés par titre, et chaque partie qui contient les mots est proposée, celles
 * dont le titre les porte d'abord. Calcul fait ici, sans réseau ni IA ; mêmes mots vides et même pliage que « Rechercher ou demander ».
 */
import { searchFold } from '../../../core/domain/search-text';
import { queryWords } from '../../../core/ui/request-words';
import { anchorOf } from './markdown';

export interface GuidePart {
  file: string;
  /** Titre du chapitre. */
  chapter: string;
  /** Titre de la partie ; celui du chapitre pour ce qui précède le premier titre. */
  heading: string;
  /** Repère du titre dans le chapitre (`data-anchor`) ; `null` : début du chapitre. */
  anchor: string | null;
  text: string;
}

export interface GuideHit extends GuidePart {
  /** Quelques mots autour du premier mot trouvé. */
  extract: string;
}

/** Texte lisible d'une ligne du guide : sans gras, code, lien ni image. */
const plain = (line: string): string =>
  line
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\*\*|`/g, '')
    .replace(/^\s*(?:>\s?|[-*]\s+|\d+\.\s+)/, '')
    .replace(/^\s*\|?[\s:|-]+\|?\s*$/, '')
    .replace(/\s*\|\s*/g, ' ')
    .trim();

/** Parties d'un chapitre, un repère par titre : même numérotation des titres pareils que la page (`Markdown`). */
export function guideParts(chapter: { file: string; title: string; text: string }): GuidePart[] {
  const parts: GuidePart[] = [];
  const seen = new Map<string, number>();
  let heading = chapter.title;
  let anchor: string | null = null;
  let lines: string[] = [];
  let code = false;
  const close = () => {
    const text = lines.filter((l) => l !== '').join(' ');
    if (text !== '' || anchor !== null) parts.push({ file: chapter.file, chapter: chapter.title, heading, anchor, text });
    lines = [];
  };
  for (const raw of chapter.text.replace(/\r\n/g, '\n').split('\n')) {
    const line = raw.replace(/^>\s?/, '');
    if (/^\s*```/.test(line)) code = !code;
    const h = code ? null : /^#{1,4}\s+(.*)$/.exec(line);
    if (!h) {
      lines.push(plain(line));
      continue;
    }
    close();
    const base = anchorOf(h[1]!);
    const n = seen.get(base) ?? 0;
    seen.set(base, n + 1);
    anchor = n === 0 ? base : `${base}-${n}`;
    heading = plain(h[1]!);
  }
  close();
  return parts;
}

const WORD = /[a-z0-9]+/g;
/** Mots d'un texte, pliés, et leur place dans ce texte plié. */
const wordsAt = (folded: string) => [...folded.matchAll(WORD)].map((m) => ({ word: m[0], at: m.index }));

const EXTRACT_BEFORE = 50;
const EXTRACT_LENGTH = 170;

function extractOf(text: string, folded: string, at: number): string {
  // Le pliage garde presque toujours la longueur ; sinon l'extrait part du début, jamais au milieu d'un autre passage.
  const from = folded.length === text.length && at > EXTRACT_BEFORE ? text.indexOf(' ', at - EXTRACT_BEFORE) + 1 : 0;
  const cut = text.slice(from, from + EXTRACT_LENGTH);
  const end = from + EXTRACT_LENGTH < text.length ? `${cut.slice(0, cut.lastIndexOf(' '))}…` : cut;
  return from > 0 ? `…${end}` : end;
}

/** Parties qui répondent, les plus utiles d'abord ; `exact` faux : aucune ne contient tous les mots, les plus proches sont données. */
export function searchGuide(parts: readonly GuidePart[], query: string, max = 12): { hits: GuideHit[]; total: number; exact: boolean } {
  const words = queryWords(query).filter((w) => w.length > 1);
  if (words.length === 0) return { hits: [], total: 0, exact: true };
  const seen = parts.map((part) => {
    const folded = searchFold(part.text);
    const inText = wordsAt(folded);
    const inHeading = wordsAt(searchFold(part.heading));
    const inChapter = wordsAt(searchFold(part.chapter));
    const places = words.map((w) => inText.filter((x) => x.word.startsWith(w)));
    return {
      part,
      folded,
      titled: words.map((w) => inHeading.some((x) => x.word.startsWith(w))),
      chaptered: words.map((w) => inChapter.some((x) => x.word.startsWith(w))),
      times: places.map((at) => Math.min(at.length, 5)),
      first: Math.min(...places.map((at) => at[0]?.at ?? Infinity)),
    };
  });
  // Un mot rare dit mieux ce qui est cherché qu'un mot présent partout (« tâche ») : il pèse davantage.
  const weight = words.map((_, i) => Math.log(1 + parts.length / (1 + seen.filter((x) => x.titled[i] || x.times[i]! > 0).length)));
  const sum = (value: (i: number) => number) => words.reduce((total, _, i) => total + value(i) * weight[i]!, 0);
  const found = seen
    // Le nom du chapitre seul ne suffit pas : toutes ses parties répondraient.
    .filter((x) => x.titled.includes(true) || x.times.some((n) => n > 0))
    .map((x, rank) => {
      const known = words.map((_, i) => x.titled[i]! || x.times[i]! > 0 || x.chaptered[i]!);
      return { x, rank, all: known.every(Boolean), covered: sum((i) => (known[i] ? 1 : 0)), worth: sum((i) => (x.titled[i] ? 10 : 0) + x.times[i]!) };
    });
  const exact = found.some((f) => f.all);
  const kept = found.filter((f) => f.all || !exact);
  return {
    exact,
    total: kept.length,
    hits: kept
      .sort((a, b) => b.covered - a.covered || b.worth - a.worth || a.rank - b.rank)
      .slice(0, max)
      .map(({ x }) => ({ ...x.part, extract: extractOf(x.part.text, x.folded, Number.isFinite(x.first) ? x.first : -1) })),
  };
}
