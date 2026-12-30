/**
 * Lignes habillées d'un classeur d'une feuille neuf (D-1168) : un fond de couleur, ou du gras. Le style que porte déjà une cellule (format de date,
 * police de la charte) est gardé et complété. S'applique en dernier, après la charte. Fonction pure ; sans ligne à habiller, rien ne change.
 */
import { TINTS } from '../documents/tints';
import type { LabelColorKey } from '../domain/labels';

export interface RowDress {
  tint?: LabelColorKey | undefined;
  bold?: boolean;
}

const letters = (col: number): string => (col < 26 ? '' : letters(Math.floor(col / 26) - 1)) + String.fromCharCode(65 + (col % 26));
/** Ajoute des éléments à une liste comptée de `styles.xml`. */
const grown = (styles: string, list: string, added: readonly string[]): string =>
  added.length === 0 ? styles : styles.replace(new RegExp(`<${list} count="(\\d+)">(.*?)</${list}>`, 's'), (_all, n: string, own: string) => `<${list} count="${Number(n) + added.length}">${own}${added.join('')}</${list}>`);
const listed = (styles: string, list: string, item: string): string[] => {
  const own = new RegExp(`<${list} count="\\d+">(.*?)</${list}>`, 's').exec(styles)?.[1] ?? '';
  return own.match(new RegExp(`<${item}(?:\\s[^>]*)?(?:/>|>.*?</${item}>)`, 'gs')) ?? [];
};

/** `rows` : habit de chaque ligne de la feuille, comptée depuis 1 ; `width` : nombre de colonnes, cases vides comprises. */
export function dressRows(parts: Record<string, string>, rows: ReadonlyMap<number, RowDress>, width: number): Record<string, string> {
  if (rows.size === 0) return parts;
  const styles = parts['xl/styles.xml']!;
  const fonts = listed(styles, 'fonts', 'font');
  const fills = listed(styles, 'fills', 'fill');
  const xfs = listed(styles, 'cellXfs', 'xf');
  const [newFonts, newFills, newXfs]: [string[], string[], string[]] = [[], [], []];
  const known = new Map<string, number>();
  const once = (key: string, list: string[], base: number, make: () => string): number => {
    let at = known.get(key);
    if (at === undefined) known.set(key, (at = base + list.push(make()) - 1));
    return at;
  };
  const styleOf = (from: number, { tint, bold }: RowDress): number =>
    once(`xf ${from} ${tint} ${bold}`, newXfs, xfs.length, () => {
      let xf = xfs[from]!;
      const set = (name: string, value: number, apply: string) => {
        xf = xf.replace(new RegExp(` ${name}="\\d+"`), ` ${name}="${value}"`).replace(new RegExp(` ${apply}="\\d"`), '').replace(/\s*(\/?>)/, ` ${apply}="1"$1`);
      };
      if (tint) set('fillId', once(`fill ${tint}`, newFills, fills.length, () => `<fill><patternFill patternType="solid"><fgColor rgb="FF${TINTS[tint].fill}"/><bgColor indexed="64"/></patternFill></fill>`), 'applyFill');
      if (bold) {
        const font = Number(/ fontId="(\d+)"/.exec(xf)![1]);
        set('fontId', once(`font ${font}`, newFonts, fonts.length, () => (fonts[font]!.includes('<b/>') ? fonts[font]! : fonts[font]!.replace('<font>', '<font><b/>'))), 'applyFont');
      }
      return xf;
    });
  const sheet = parts['xl/worksheets/sheet1.xml']!.replace(/<row r="(\d+)"([^>]*?)(?:\/>|>(.*?)<\/row>)/gs, (all, n: string, attrs: string, content: string | undefined) => {
    const dress = rows.get(Number(n));
    if (!dress) return all;
    const cells = new Map<string, string>();
    for (const m of (content ?? '').matchAll(/<c r="([A-Z]+)\d+"([^>]*?)(\/>|>.*?<\/c>)/gs)) {
      const from = Number(/ s="(\d+)"/.exec(m[2]!)?.[1] ?? 0);
      cells.set(m[1]!, `<c r="${m[1]}${n}" s="${styleOf(from, dress)}"${m[2]!.replace(/ s="\d+"/, '')}${m[3]}`);
    }
    // Les cases vides d'une ligne colorée le sont aussi.
    const line = Array.from({ length: dress.tint ? width : 0 }, (_, i) => letters(i));
    for (const c of line) if (!cells.has(c)) cells.set(c, `<c r="${c}${n}" s="${styleOf(0, dress)}"/>`);
    const ordered = [...cells].sort(([a], [b]) => a.length - b.length || (a < b ? -1 : 1));
    return `<row r="${n}"${attrs}>${ordered.map(([, cell]) => cell).join('')}</row>`;
  });
  return { ...parts, 'xl/styles.xml': grown(grown(grown(styles, 'fonts', newFonts), 'fills', newFills), 'cellXfs', newXfs), 'xl/worksheets/sheet1.xml': sheet };
}
