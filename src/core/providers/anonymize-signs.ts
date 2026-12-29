/**
 * Lecture d'un texte avant le masquage (D-847) : une seule écriture par signe, avec le chemin du retour. Espaces, tirets et chiffres particuliers
 * (Word, PDF, page web) sont ramenés à l'ordinaire, les signes invisibles sont sautés. Le texte qui part garde ses propres signes : seule la
 * recherche se fait sur la forme nettoyée. Durée proportionnelle à la taille (SEC-N19).
 */

/** Signes sans largeur : mise en forme, liants, sélecteurs de variante, remplisseurs. */
const INVISIBLE = /[\p{Cf}\p{Variation_Selector}\u115F\u1160\u3164]|\u034F/u;
/** Signes sans largeur qui coupent un mot, ou qui séparent deux mots : seule la lecture des deux façons le dit. */
export const GAP = /[\u200B\u2060\uFEFF]/;
/** Lettres et chiffres d'une autre présentation : pleine largeur, mathématiques, ligatures latines. */
const PRESENTATION = /[\uFB00-\uFB06\uFF01-\uFF5E\u{1D400}-\u{1D7FF}]/u;
const PARTICULAR = /[\p{Cf}\p{Zl}\p{Zp}\p{Zs}\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F\u115F\u1160\u2010-\u2015\u2212\u3164\uFB00-\uFB06\uFF01-\uFF5E\u{1D400}-\u{1D7FF}\p{Variation_Selector}]|\u034F/u;
/** Téléphone français écrit avec des barres : lu comme avec des espaces, jamais comme une date. */
export const SLASHED_PHONE = /(?<!\d)0[1-9](?:\/\d{2}){4}(?!\d)/g;

export interface ReadSigns {
  /** Texte où chercher. */
  text: string;
  /** Début, dans le texte d'origine, du signe lu à cette position (la fin du texte comprise). */
  start(at: number): number;
  /** Fin, dans le texte d'origine, d'un passage lu qui finit à cette position. */
  end(at: number): number;
  /** Position lue d'une position du texte d'origine. */
  read(at: number): number;
}

function readAs(ch: string, apart: boolean): string {
  if (apart && GAP.test(ch)) return ' ';
  if (ch === '\n' || ch === '\r' || ch === '\t') return ch;
  if (ch === '\u2028' || ch === '\u2029' || ch === '\u0085') return '\n';
  if (INVISIBLE.test(ch)) return '';
  if (/[\p{Zs}\p{Cc}]/u.test(ch)) return ' ';
  if (/[\u2010-\u2015\u2212]/.test(ch)) return '-';
  return PRESENTATION.test(ch) ? ch.normalize('NFKC') : ch;
}

const unslashed = (text: string) => text.replace(SLASHED_PHONE, (n) => n.replaceAll('/', ' '));

/** `text` est en forme composée (NFC). `apart` : un signe sans largeur qui peut séparer deux mots est lu comme une espace. */
export function readSigns(text: string, apart = false): ReadSigns {
  const same = (at: number) => at;
  if (!PARTICULAR.test(text)) return { text: unslashed(text), start: same, end: same, read: same };
  const out: string[] = [];
  const starts: number[] = [];
  const ends: number[] = [];
  let at = 0;
  for (const ch of text) {
    const next = at + ch.length;
    for (const unit of readAs(ch, apart).split('')) {
      const last = out.length - 1;
      // Un signe sauté peut avoir séparé une lettre de son accent : recomposés, ils se lisent comme partout ailleurs.
      const joined = last >= 0 && /\p{M}/u.test(unit) ? (out[last]! + unit).normalize('NFC') : '';
      if (joined.length === 1) {
        out[last] = joined;
        ends[last] = next;
      } else {
        out.push(unit);
        starts.push(at);
        ends.push(next);
      }
    }
    at = next;
  }
  return {
    text: unslashed(out.join('')),
    start: (i) => (i < starts.length ? starts[i]! : text.length),
    end: (i) => (i > 0 ? ends[i - 1]! : 0),
    read: (raw) => {
      let lo = 0;
      let hi = starts.length;
      while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if (starts[mid]! < raw) lo = mid + 1;
        else hi = mid;
      }
      return lo;
    },
  };
}
