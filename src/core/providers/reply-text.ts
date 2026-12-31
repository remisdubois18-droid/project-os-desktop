/**
 * Texte d'une réponse avant toute lecture (D-1489) : la réflexion du modèle est retirée, et un texte JSON coupé ou mal écrit se lit
 * jusqu'où il va. Fonctions pures, communes à la réponse en cours et à la réponse entière.
 */

/** Réponse entière au format JSON, bloc de code compris. */
function wholeJson(text: string): boolean {
  try {
    JSON.parse(text.replace(/^\s*```\w*\s*\n/, '').replace(/\n\s*```\s*$/, ''));
    return true;
  } catch {
    return false;
  }
}

/** Réponse sans la réflexion du modèle, qui ne se montre jamais ; vide si elle n'est pas finie. Certains modèles n'en écrivent que la balise de fin. */
export function withoutThinking(raw: string): string {
  for (let text = raw; ; ) {
    const end = /<\/think>/i.exec(text);
    const opened = /^\s*<think>/i.test(text);
    if (!end) return opened ? '' : text;
    // La balise peut être citée dans la réponse elle-même.
    if (!opened && wholeJson(text)) return text;
    text = text.slice(end.index + end[0].length);
  }
}

const ESCAPES: Readonly<Record<string, string>> = { n: '\n', t: '\t', r: '', b: '', f: '' };

/** Ce qui suit la fin d'un texte JSON : la fin de l'objet, une autre clé, ou la fin de ce qui est arrivé. Sinon, un guillemet mal écrit. */
const AFTER_STRING = /"\s*(?:$|\}|,\s*(?:$|"[^"]{0,60}(?:$|"\s*(?:$|:))))/y;

function closesAt(s: string, i: number): boolean {
  AFTER_STRING.lastIndex = i;
  return AFTER_STRING.test(s);
}

/** Texte JSON lu à partir de `start` (après son guillemet) ; `end` : place de son guillemet de fin, `null` s'il est resté ouvert. */
export function openString(s: string, start: number): { text: string; end: number | null } {
  let out = '';
  let end: number | null = null;
  for (let i = start; i < s.length; i++) {
    if (s[i] === '"' && closesAt(s, i)) {
      end = i;
      break;
    }
    if (s[i] !== '\\') {
      out += s[i];
      continue;
    }
    const e = s[++i];
    if (e === undefined) break;
    if (e !== 'u') {
      out += ESCAPES[e] ?? e;
      continue;
    }
    const code = s.slice(i + 1, i + 5);
    if (!/^[0-9a-fA-F]{4}$/.test(code)) break;
    out += String.fromCharCode(parseInt(code, 16));
    i += 4;
  }
  // Moitié d'un signe sur deux : l'autre moitié n'est pas arrivée.
  return { text: out.replace(/[\uD800-\uDBFF]$/, ''), end };
}

/** Début du champ `answer` du format demandé : tout ce qui le précède, guillemet compris. */
export const ANSWER_FIELD = /"answer"\s*:\s*"/;
