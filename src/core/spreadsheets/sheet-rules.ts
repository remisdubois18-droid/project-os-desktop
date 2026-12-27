/**
 * Couleurs selon la valeur (D-712) : les réglages d'une feuille composée deviennent la mise en forme conditionnelle du classeur, que le
 * tableur applique lui-même. Une couleur suit donc la case quand sa valeur change. Une case vide ou « À compléter » n'en prend jamais, sauf
 * à le demander avec « contient ». Logique pure.
 */
import { columnLetters, parseRange } from '../connectors/xlsx-sheet';
import type { RuleKind, RuleTone, SheetRuleDesign } from '../contracts/api/documents-template-editor';
import { EMPTY_LIST_TEXT } from '../documents/wordml-slots';
import { escapeXml } from '../documents/xml';
import { fileText, LAST_LINE, placedCalc, plainNumber, quoted, readCalc, type CalcNode, type CellRef } from './calc';
import { cellNumber, typedText } from './typed-cells';

/** Fond clair et encre sombre de chaque couleur, lisibles à l'écran comme imprimés. */
export const TONES: Readonly<Record<RuleTone, { label: string; fill: string; ink: string }>> = {
  red: { label: 'Rouge', fill: 'FBD9D7', ink: '8A1C14' },
  orange: { label: 'Orange', fill: 'FDE7C7', ink: '7A4A00' },
  green: { label: 'Vert', fill: 'D5EFDB', ink: '14532D' },
  blue: { label: 'Bleu', fill: 'D9E6F7', ink: '1D4480' },
  gray: { label: 'Gris', fill: 'E4E7EB', ink: '404B5A' },
};
const TONE_ORDER = Object.keys(TONES) as RuleTone[];
export const DEFAULT_TONE: RuleTone = 'red';

/** Couleurs de la mise en forme conditionnelle, dans l'ordre que citent les règles. */
export const rulesDxfs = (): string => `<dxfs count="${TONE_ORDER.length}">${TONE_ORDER.map((t) => `<dxf><font><color rgb="FF${TONES[t].ink}"/></font><fill><patternFill patternType="solid"><fgColor rgb="FF${TONES[t].fill}"/><bgColor rgb="FF${TONES[t].fill}"/></patternFill></fill></dxf>`).join('')}</dxfs>`;

export const isShaded = (when: RuleKind): boolean => when === 'scaleUp' || when === 'scaleDown' || when === 'bars';
export const needsValue = (when: RuleKind): boolean => !isShaded(when) && when !== 'past';

export type Zone = NonNullable<ReturnType<typeof parseRange>>;
/** Plage tapée par la personne ; `null` : illisible ou hors de la feuille. */
export function readZone(text: string): Zone | null {
  const z = parseRange(text.replace(/\s/g, ''));
  return z && z.r1 >= 1 && z.r2 <= LAST_LINE && z.c2 <= 16_383 ? z : null;
}

/** Valeur comparée : `text` tel qu'il s'écrit dans une formule. */
function comparedTo(rule: SheetRuleDesign, zone: Zone, listLine: number | null): { text: string; number: boolean; calc: boolean } | { why: string } {
  const value = (rule.value ?? '').trim();
  if (value === '') return { why: 'Écrivez la valeur à comparer.' };
  if (value.includes('{{')) return { why: 'Une donnée du projet ne se place pas ici : posez-la dans une case, puis citez cette case, par exemple =B2.' };
  if (!value.startsWith('=')) {
    const typed = typedText(value);
    return typed ? { text: plainNumber(cellNumber(typed)!), number: true, calc: false } : { text: quoted(value), number: false, calc: false };
  }
  const read = readCalc(value);
  if (!read) return { why: 'Ce calcul n’est pas reconnu. Citez une case, par exemple =B6.' };
  let node: CalcNode;
  try {
    node = placedCalc(read, listLine !== null && zone.r2 >= listLine && zone.r1 === listLine ? listLine : 0, listLine);
  } catch (e) {
    return { why: e instanceof Error ? e.message : String(e) };
  }
  // Une case citée sur la première ligne de la plage est prise sur chaque ligne ; les autres, et toutes les colonnes, sont fixes.
  const held = (r: CellRef): CellRef => ({ ...r, colFixed: true, ...(r.line === zone.r1 && !r.lineFixed ? {} : { lineFixed: true }) });
  const fix = (n: CalcNode): CalcNode => {
    switch (n.kind) {
      case 'ref': return { ...n, ref: held(n.ref) };
      case 'range': return { ...n, from: held(n.from), to: { ...held(n.to), ...(n.from.line !== n.to.line ? { lineFixed: true } : {}) } };
      case 'negative':
      case 'percent': return { ...n, of: fix(n.of) };
      case 'binary': return { ...n, left: fix(n.left), right: fix(n.right) };
      case 'call': return { ...n, args: n.args.map(fix) };
      default: return n;
    }
  };
  return { text: `(${fileText(fix(node))})`, number: true, calc: true };
}

/** Règle du fichier, ou la raison pour laquelle elle ne colorera rien. */
function written(rule: SheetRuleDesign, listLine: number | null, columns: number, accent: string): { range: string; xml: string } | { why: string } {
  const zone = readZone(rule.on);
  if (!zone) return { why: 'Écrivez les cases à colorer, par exemple C6:C20.' };
  if (listLine !== null && zone.r1 > listLine) return { why: 'Ces cases sont sous la ligne d’une liste : citez la ligne de la liste.' };
  const last = listLine !== null && zone.r2 >= listLine ? LAST_LINE : zone.r2;
  const range = (c1: number, c2: number) => `${columnLetters(c1)}${zone.r1}${c1 === c2 && zone.r1 === last ? '' : `:${columnLetters(c2)}${last}`}`;
  if (rule.when === 'bars') return { range: range(zone.c1, zone.c2), xml: `type="dataBar"><dataBar><cfvo type="num" val="0"/><cfvo type="max"/><color rgb="FF${accent}"/></dataBar>` };
  if (isShaded(rule.when)) {
    const colors = ['63BE7B', 'FFEB84', 'F8696B'];
    if (rule.when === 'scaleDown') colors.reverse();
    return { range: range(zone.c1, zone.c2), xml: `type="colorScale"><colorScale><cfvo type="min"/><cfvo type="percentile" val="50"/><cfvo type="max"/>${colors.map((c) => `<color rgb="FF${c}"/>`).join('')}</colorScale>` };
  }
  if (rule.row && zone.c1 !== zone.c2) return { why: 'Pour colorer toute la ligne, choisissez une seule colonne à regarder.' };
  const cell = `${zone.c1 === zone.c2 ? '$' : ''}${columnLetters(zone.c1)}${zone.r1}`;
  let formula: string;
  if (rule.when === 'past') formula = `AND(ISNUMBER(${cell}),${cell}<TODAY())`;
  else if (rule.when === 'contains') {
    const value = (rule.value ?? '').trim();
    if (value === '' || value.includes('{{')) return { why: 'Écrivez le texte à chercher.' };
    formula = `ISNUMBER(SEARCH(${quoted(value.replace(/[~*?]/g, '~$&'))},${cell}))`;
  } else {
    const other = comparedTo(rule, zone, listLine);
    if ('why' in other) return other;
    if (rule.when === 'above' || rule.when === 'below') {
      if (!other.number) return { why: 'Écrivez un nombre, une date, ou une case comme =B6.' };
      // Une différence avec un texte échoue : « À compléter » ne dépasse rien.
      formula = `AND(ISNUMBER(${cell}),${cell}-${other.text}${rule.when === 'above' ? '>' : '<'}0)`;
    } else if (rule.when === 'equal') formula = `AND(${cell}<>"",${cell}=${other.text})`;
    else formula = `AND(${cell}<>"",${cell}<>"${EMPTY_LIST_TEXT}",ISERROR(SEARCH("À compléter",${cell})),${cell}<>${other.text})`;
  }
  return { range: rule.row ? range(0, columns - 1) : range(zone.c1, zone.c2), xml: `type="expression" dxfId="${TONE_ORDER.indexOf(rule.tone ?? DEFAULT_TONE)}"><formula>${escapeXml(formula)}</formula>` };
}

/** Pourquoi une règle ne colorera rien ; `null` : tout va bien. */
export function ruleIssue(rule: SheetRuleDesign, listLine: number | null): string | null {
  const made = written(rule, listLine, 1, '000000');
  return 'why' in made ? made.why : null;
}

/** Mise en forme conditionnelle d'une feuille, dans l'ordre des réglages : le premier l'emporte. */
export function rulesXml(rules: readonly SheetRuleDesign[], listLine: number | null, columns: number, accent: string): string {
  let priority = 0;
  return rules
    .map((rule) => {
      const made = written(rule, listLine, columns, accent);
      if ('why' in made) return '';
      priority++;
      return `<conditionalFormatting sqref="${made.range}"><cfRule priority="${priority}" ${made.xml}</cfRule></conditionalFormatting>`;
    })
    .join('');
}

