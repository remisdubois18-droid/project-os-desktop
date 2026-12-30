/**
 * Dates d'un classeur d'une feuille neuf (D-1402) : la case garde son numéro de série, elle se montre « 31/12/2026 ». S'applique après la charte et
 * avant les couleurs (`dress-rows.ts`), qui complètent le style que porte déjà une case. Fonction pure.
 */
const DATE_FORMAT = 165;

/** `refs` : cases qui portent une date (« C5 »), écrites en nombre ; sans date, rien ne change. */
export function dateCells(parts: Record<string, string>, refs: ReadonlySet<string>): Record<string, string> {
  if (refs.size === 0) return parts;
  const styles = parts['xl/styles.xml']!;
  const own = /<cellXfs count="(\d+)">\s*(<xf[^>]*?)\s*(?:\/>|>)/.exec(styles)!;
  const dated = `${own[2]!.replace(/numFmtId="\d+"/, `numFmtId="${DATE_FORMAT}"`)} applyNumberFormat="1"/>`;
  return {
    ...parts,
    'xl/styles.xml': styles
      .replace(/<styleSheet[^>]*>/, (tag) => `${tag}<numFmts count="1"><numFmt numFmtId="${DATE_FORMAT}" formatCode="dd/mm/yyyy"/></numFmts>`)
      .replace(/<cellXfs count="\d+">(.*?)<\/cellXfs>/s, (_all, list: string) => `<cellXfs count="${Number(own[1]) + 1}">${list}${dated}</cellXfs>`),
    'xl/worksheets/sheet1.xml': parts['xl/worksheets/sheet1.xml']!.replace(/<c r="([A-Z]+\d+)"/g, (tag, ref: string) => (refs.has(ref) ? `${tag} s="${own[1]}"` : tag)),
  };
}
