/**
 * Lecture d'un texte venu d'ailleurs (message, fichier reçu, réponse d'un serveur) en un seul passage : la durée suit la
 * taille du texte, quel que soit son contenu (D-650). Une expression régulière du genre `<x>([\s\S]*?)</x>` ou `[. ]+$`
 * relit la fin du texte depuis chaque début possible ; ces fonctions la remplacent.
 */

/** Texte sans les signes de `chars` qui le terminent (`trimEndOf('a. .', '. ')` → `a`). */
export function trimEndOf(text: string, chars: string): string {
  let end = text.length;
  while (end > 0 && chars.includes(text[end - 1]!)) end -= 1;
  return text.slice(0, end);
}

/** Passages qui vont de `open` au premier `close` qui suit, bornes comprises ; un passage jamais fermé est ignoré. */
export function passagesBetween(text: string, open: string, close: string): string[] {
  const out: string[] = [];
  for (let at = text.indexOf(open); at >= 0; ) {
    const end = text.indexOf(close, at + open.length);
    if (end < 0) break;
    out.push(text.slice(at, end + close.length));
    at = text.indexOf(open, end + close.length);
  }
  return out;
}

const CDATA_OPEN = '<![CDATA[';
const CDATA_CLOSE = ']]>';

/** Texte dont chaque section `<![CDATA[…]]>` est remplacée par son contenu ; une section jamais fermée reste telle quelle. */
export function withoutCdata(text: string): string {
  let out = '';
  let from = 0;
  for (let at = text.indexOf(CDATA_OPEN); at >= 0; at = text.indexOf(CDATA_OPEN, from)) {
    const end = text.indexOf(CDATA_CLOSE, at + CDATA_OPEN.length);
    if (end < 0) break;
    out += text.slice(from, at) + text.slice(at + CDATA_OPEN.length, end);
    from = end + CDATA_CLOSE.length;
  }
  return out + text.slice(from);
}

/** Balise sans « < » à l'intérieur : la recherche s'arrête au « < » suivant, jamais à la fin du texte. */
const TAG = /<([^<>]*)>/g;
const TAG_NAME = /^(\/?)(?:[\w.-]+:)?([\w.-]+)(?=\s|$)/;

/**
 * Contenu de chaque élément `name` d'une réponse XML (préfixe d'espace de noms et casse sans importance), dans l'ordre du
 * texte : de sa balise ouvrante à la première balise fermante du même nom. Un élément vide (`<x/>`) ou jamais fermé ne
 * rend rien. `first` : le premier seulement.
 */
export function elementContents(xml: string, name: string, first = false): string[] {
  const wanted = name.toLowerCase();
  const out: string[] = [];
  let from = -1;
  for (const m of xml.matchAll(TAG)) {
    const inside = m[1]!;
    const tag = TAG_NAME.exec(inside);
    if (tag?.[2]?.toLowerCase() !== wanted) continue;
    if (tag[1] === '/') {
      if (from < 0) continue;
      out.push(xml.slice(from, m.index));
      if (first) return out;
      from = -1;
    } else if (from < 0 && !inside.endsWith('/')) from = m.index + m[0].length;
  }
  return out;
}

/** Contenu du premier élément `name`, `null` s'il est absent, vide sans fermeture ou jamais fermé. */
export const elementContent = (xml: string, name: string): string | null => elementContents(xml, name, true)[0] ?? null;
