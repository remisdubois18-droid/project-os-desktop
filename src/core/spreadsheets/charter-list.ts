/** Liste exportée en Excel à la charte (D-756) : la ligne d'en-tête porte la couleur et la police des titres, le reste la police du texte. */
import type { Charter } from '../contracts/api/documents';
import { inkOn } from '../documents/ink';
import { escapeXml } from '../documents/xml';

/** Parties d'un classeur d'une feuille neuf (`minimalWorkbook`), sa première ligne étant l'en-tête. */
export function charteredList(parts: Record<string, string>, c: Pick<Charter, 'accent' | 'titleFont' | 'textFont'>): Record<string, string> {
  const styles = parts['xl/styles.xml']!
    .replace(/<fonts count="1">.*?<\/fonts>/, () => `<fonts count="2"><font><sz val="11"/><name val="${escapeXml(c.textFont)}"/></font><font><b/><sz val="11"/><color rgb="FF${inkOn(c.accent)}"/><name val="${escapeXml(c.titleFont)}"/></font></fonts>`)
    .replace(/<fills count="2">(.*?)<\/fills>/, (_all, own: string) => `<fills count="3">${own}<fill><patternFill patternType="solid"><fgColor rgb="FF${c.accent}"/><bgColor indexed="64"/></patternFill></fill></fills>`)
    .replace(/<cellXfs count="1">(.*?)<\/cellXfs>/, (_all, own: string) => `<cellXfs count="2">${own}<xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/></cellXfs>`);
  const sheet = parts['xl/worksheets/sheet1.xml']!.replace(/<row r="1"[^>]*>.*?<\/row>/s, (row) => row.replace(/<c r="[A-Z]+1"/g, '$& s="1"'));
  return { ...parts, 'xl/styles.xml': styles, 'xl/worksheets/sheet1.xml': sheet };
}
