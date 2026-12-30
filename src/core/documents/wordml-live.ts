/**
 * Liste ou graphique du projet dans une page Word (D-717, D-718) : écriture et relecture. Le fichier porte un contrôle de contenu
 * verrouillé (Word le montre et l'imprime, sans laisser ses données se retoucher), fait d'un titre, d'un vrai tableau ou d'un vrai graphique,
 * et de la date des données. Il se lit donc entier sans Project OS. Ce qui sert à le tenir à jour est rangé à part (`NativeParts.live`),
 * sans jamais recopier les données : effacées de la page, elles ne restent nulle part. Logique pure.
 */
import { LIVE_LIMITS, liveSourceSchema, type LiveBody, type LiveChart, type LiveData, type LiveSource } from '../contracts/api/documents-live';
import { dimLabel } from '../contracts/report-widget';
import { unitText } from '../portfolio/chart-look';
import { liveChartSize, liveChartXml, readLiveChart } from './live-chart';
import { textRuns } from './wordml-build';
import type { NativeParts } from './wordml-parts';
import { attr, cloneNode, el, elements, escapeXml, firstElement, innerText, walk, xmlSafeText, type XmlElement, type XmlNode } from './xml';

const TAG = 'poslive:';
const EMU = 36_000;
const TITLE = '<w:b/>';
const NUMBER_SIZE = 48;
const NOTE = '<w:color w:val="595959"/><w:sz w:val="18"/>';
const CELL_SIZE = '<w:sz w:val="18"/>';
const TABLE_WIDTH = 9000;
/** Colonnes plus nombreuses : écrites plus petit pour tenir dans la page. */
const WIDE_FROM = 5;
/** Largeur d'une lettre en gras, marges d'une cellule (vingtièmes de point) ; un mot plus long se coupe. */
const LETTER = { small: 115, plain: 140 } as const;
const CELL_MARGINS = 230;
const LONGEST_WORD = 24;

export interface NativeLive {
  kind: 'live';
  id: string;
  source: LiveSource | null;
  /** Projet pour lequel ce bloc a été réglé ; `null` : réglages perdus. */
  projectId: string | null;
  data: LiveData;
}

/* ------------------------------------------------------------------ Données propres */

const line = (text: string, max: number): string => {
  const flat = xmlSafeText(text).replace(/[\t\n\r\v\f\u2028\u2029]+/g, ' ').trim();
  // Jamais au milieu d'un caractère écrit en deux moitiés (un emoji).
  return flat.length > max ? `${flat.slice(0, max - 1).replace(/[\uD800-\uDBFF]$/, '').trimEnd()}…` : flat;
};
/** Données telles que le fichier les rendra : sur une ligne, à une longueur qui se lit. */
export function cleanLive(d: LiveData): LiveData {
  const text = (t: string) => line(t, LIVE_LIMITS.cell);
  const name = (t: string) => line(t, 120);
  const chart = (c: LiveChart): LiveChart => ({
    ...c,
    names: c.names.map(name),
    series: c.series.map((s) => ({ ...s, label: name(s.label), values: s.values.map((v) => (v === null ? null : Number(v.toFixed(6)))) })),
    currency: c.unit === 'amount' || c.unit === 'other' ? line(c.currency.replace(/["\\]/g, ''), 16) : '',
  });
  const body: LiveBody = d.body.kind === 'table' ? { kind: 'table', columns: d.body.columns.map(text), rows: d.body.rows.map((r) => r.map(text)) } : d.body.kind === 'chart' ? { kind: 'chart', chart: chart(d.body.chart) } : { kind: d.body.kind, text: text(d.body.text) };
  return { title: name(d.title), body, notes: d.notes.map(text).filter(Boolean), asOf: d.asOf };
}

/** Mêmes données, quelle que soit l'heure où elles ont été lues. */
export const sameLive = (a: LiveData, b: LiveData): boolean => JSON.stringify(ordered(a)) === JSON.stringify(ordered(b));
const ordered = ({ title, body, notes }: LiveData): unknown[] => {
  if (body.kind === 'table') return [title, notes, 'table', body.columns, body.rows];
  if (body.kind !== 'chart') return [title, notes, body.kind, body.text];
  const c = body.chart;
  return [title, notes, c.form, c.across, c.stacked, c.header, c.names, c.series.map((s) => [s.label, s.tone, s.values]), c.tones ?? null, c.unit, c.currency];
};

export const liveStamp = (asOf: string | null): string => {
  const m = asOf && /^(\d{4})-(\d\d)-(\d\d)T(\d\d):(\d\d)$/.exec(asOf);
  return m ? `Données du projet au ${m[3]}/${m[2]}/${m[1]} à ${m[4]} h ${m[5]}.` : '';
};
const STAMP = /^Données du projet au (\d\d)\/(\d\d)\/(\d{4}) à (\d\d) h (\d\d)\.$/;

/** Valeurs d'un graphique, en tableau : ce qu'on lit là où il ne se dessine pas. */
export function liveChartTable(c: LiveChart): { columns: string[]; rows: string[][] } {
  return { columns: [c.header, ...c.series.map((s) => s.label)], rows: c.names.map((n, i) => [n, ...c.series.map((s) => unitText(s.values[i], c.unit, c.currency))]) };
}
export const liveChartHeader = (source: LiveSource | null): string => (source?.kind === 'chart' && source.chart.group ? dimLabel(source.chart.group, source.chart.fields) : 'Valeur');

/* ------------------------------------------------------------------ Écriture */

const paragraph = (text: string, rPr: string, pPr = '') => `<w:p>${pPr ? `<w:pPr>${pPr}</w:pPr>` : ''}${text ? textRuns(text, rPr) : ''}</w:p>`;

/**
 * Largeur de chaque colonne : d'abord de quoi écrire son mot le plus long sans le couper, puis le reste de la page partagé d'après les textes,
 * qu'un titre long profite de la place que laisse une date.
 */
function widths(columns: readonly string[], rows: readonly (readonly string[])[], wide: boolean): number[] {
  const letter = wide ? LETTER.small : LETTER.plain;
  const texts = columns.map((c, i) => [c, ...rows.map((r) => r[i] ?? '')]);
  const longest = (all: readonly string[]) => all.reduce((n, t) => Math.max(n, t.length), 0);
  const least = texts.map((t) => Math.min(LONGEST_WORD, Math.max(3, longest(t.flatMap((x) => x.split(/[\s-]+/))))) * letter + CELL_MARGINS);
  const total = least.reduce((a, b) => a + b, 0);
  const left = TABLE_WIDTH - total;
  if (left <= 0) return least.map((w) => Math.floor((w * TABLE_WIDTH) / total));
  const wanted = texts.map((t, i) => Math.max(1, Math.min(60, longest(t)) * letter + CELL_MARGINS - least[i]!));
  const all = wanted.reduce((a, b) => a + b, 0);
  return least.map((w, i) => Math.floor(w + (left * wanted[i]!) / all));
}
function tableXml({ columns, rows }: Extract<LiveBody, { kind: 'table' }>): string {
  const small = columns.length > WIDE_FROM;
  const wide = widths(columns, rows, small);
  const size = small ? CELL_SIZE : '';
  const cell = (text: string, i: number, head: boolean) => `<w:tc><w:tcPr><w:tcW w:w="${wide[i]}" w:type="dxa"/>${head ? '<w:shd w:val="clear" w:color="auto" w:fill="EDEFF3"/>' : ''}</w:tcPr>${paragraph(text, `${head ? '<w:b/>' : ''}${size}`)}</w:tc>`;
  const row = (cells: readonly string[], head: boolean) => `<w:tr><w:trPr><w:cantSplit/>${head ? '<w:tblHeader/>' : ''}</w:trPr>${columns.map((_, i) => cell(cells[i] ?? '', i, head)).join('')}</w:tr>`;
  const borders = ['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map((b) => `<w:${b} w:val="single" w:sz="4" w:space="0" w:color="BFBFBF"/>`).join('');
  return `<w:tbl><w:tblPr><w:tblW w:w="5000" w:type="pct"/><w:tblBorders>${borders}</w:tblBorders><w:tblLayout w:type="fixed"/></w:tblPr><w:tblGrid>${wide.map((w) => `<w:gridCol w:w="${w}"/>`).join('')}</w:tblGrid>${row(columns, true)}${rows.map((r) => row(r, false)).join('')}</w:tbl>`;
}

/** Ce que montre le graphique, pour qui ne le voit pas. */
function described(title: string, c: LiveChart): string {
  const { columns, rows } = liveChartTable(c);
  const values = rows.map((r) => (c.series.length === 1 ? `${r[0]} ${r[1]}` : `${r[0]} : ${columns.slice(1).map((s, i) => `${s} ${r[i + 1]}`).join(', ')}`));
  return line(`Graphique « ${title} ». ${values.join(' ; ')}`, 1000);
}
function chartXml(title: string, c: LiveChart, parts: NativeParts, drawing: number): string {
  const relation = parts.addChart(liveChartXml(c));
  const { width, height } = liveChartSize(c);
  const main = 'http://schemas.openxmlformats.org/drawingml/2006';
  return (
    `<w:p><w:pPr><w:keepNext/></w:pPr><w:r><w:drawing><wp:inline xmlns:wp="${main}/wordprocessingDrawing" distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${width * EMU}" cy="${height * EMU}"/>` +
    `<wp:docPr id="${drawing}" name="Graphique ${drawing}" descr="${escapeXml(described(title, c))}"/><wp:cNvGraphicFramePr/>` +
    `<a:graphic xmlns:a="${main}/main"><a:graphicData uri="${main}/chart"><c:chart xmlns:c="${main}/chart" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" r:id="${relation}"/></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>`
  );
}

/** Bloc à écrire dans le corps. `drawing` : numéro de dessin libre, demandé seulement pour un graphique. */
export function liveBlockXml(id: string, data: LiveData, parts: NativeParts, drawing: () => number): string {
  const { title, body, notes, asOf } = data;
  const main = body.kind === 'table' ? tableXml(body) : body.kind === 'chart' ? chartXml(title, body.chart, parts, drawing()) : body.kind === 'number' ? paragraph(body.text, `<w:b/><w:sz w:val="${NUMBER_SIZE}"/>`, '<w:keepNext/>') : paragraph(body.text, '');
  const said = [...notes, liveStamp(asOf)].filter(Boolean);
  // Word veut un paragraphe après un tableau, même si rien n'est à dire.
  const after = (said.length ? said : ['']).map((n, i) => paragraph(n, NOTE, i === 0 ? '<w:spacing w:before="60"/>' : '')).join('');
  return `<w:sdt><w:sdtPr><w:alias w:val="${escapeXml(line(`Project OS : ${title}`, 60))}"/><w:tag w:val="${TAG}${id}"/><w:lock w:val="contentLocked"/></w:sdtPr><w:sdtContent>${paragraph(title, TITLE, '<w:keepNext/><w:spacing w:before="120" w:after="60"/>')}${main}${after}</w:sdtContent></w:sdt>`;
}

/* ------------------------------------------------------------------ Relecture */

function textOf(p: XmlElement): string {
  let out = '';
  walk(p, (e) => {
    if (e.name === 'w:t') out += innerText(e);
    else if (e.name === 'w:tab' || e.name === 'w:br') out += ' ';
    return e.name !== 'w:pPr' && e.name !== 'w:rPr';
  });
  return out;
}
function commented(e: XmlElement): boolean {
  let found = false;
  walk(e, (x) => void (x.name === 'w:commentReference' && (found = true)));
  return found;
}
function readTable(tbl: XmlElement): LiveBody | null {
  const rows: string[][] = [];
  for (const tr of elements(tbl, 'w:tr')) {
    const cells = elements(tr, 'w:tc');
    if (cells.some((c) => elements(c, 'w:p').length !== 1 || elements(firstElement(c, 'w:tcPr') ?? c).some((x) => ['w:gridSpan', 'w:vMerge', 'w:hMerge'].includes(x.name)))) return null;
    rows.push(cells.map((c) => textOf(firstElement(c, 'w:p')!)));
  }
  const [columns, ...rest] = rows;
  return columns && columns.length > 0 && columns.length <= LIVE_LIMITS.columns && rest.length <= LIVE_LIMITS.lines + 1 && rest.every((r) => r.length === columns.length) ? { kind: 'table', columns, rows: rest } : null;
}
function bodyOf(e: XmlElement, parts: NativeParts, source: LiveSource | null): LiveBody | null {
  if (e.name === 'w:tbl') return readTable(e);
  let relation: string | undefined;
  let drawings = 0;
  let size = 0;
  walk(e, (x) => {
    if (x.name === 'w:drawing' || x.name === 'w:pict' || x.name === 'w:object') drawings++;
    if (x.name === 'c:chart') relation = attr(x, 'r:id');
    if (x.name === 'w:sz') size = Math.max(size, Number(attr(x, 'w:val')) || 0);
  });
  if (drawings > 0) {
    const doc = drawings === 1 && relation !== undefined ? parts.chart(relation) : null;
    const chart = doc && readLiveChart(doc, liveChartHeader(source));
    return chart ? { kind: 'chart', chart } : null;
  }
  return { kind: size >= NUMBER_SIZE - 8 ? 'number' : 'empty', text: textOf(e) };
}

/** Remarques au plus sous un bloc, pour retrouver où il finit. */
const MOST_NOTES = 40;
const tagOf = (sdt: XmlElement): string => {
  const pr = firstElement(sdt, 'w:sdtPr');
  const tag = pr && firstElement(pr, 'w:tag');
  return (tag && attr(tag, 'w:val')) ?? '';
};
/** Même bloc, sous un autre repère : une copie faite dans Word garde celui de l'original. */
export function retagged(sdt: XmlElement, id: string): XmlElement {
  const copy = cloneNode(sdt);
  const tag = firstElement(firstElement(copy, 'w:sdtPr')!, 'w:tag')!;
  tag.attrs = [{ name: 'w:val', raw: escapeXml(TAG + id) }];
  return copy;
}
/**
 * LibreOffice réduit le contrôle à son seul titre et laisse le reste à la suite, dans la page. Le bloc est refait autour du titre, du
 * tableau ou du dessin, puis des remarques jusqu'à la date des données ; sans date, il s'arrête au tableau ou au dessin.
 */
export function regroupLive(nodes: readonly XmlNode[]): XmlNode[] {
  const out: XmlNode[] = [];
  for (let i = 0; i < nodes.length; i++) {
    const n = nodes[i]!;
    const sdt = titleControl(n);
    const main = nodes[i + 1];
    if (!sdt || main?.type !== 'element' || titleControl(main) || (main.name !== 'w:tbl' && main.name !== 'w:p')) {
      out.push(n);
      continue;
    }
    let end = i + 1;
    for (let k = i + 2; k < nodes.length && k <= i + 2 + MOST_NOTES; k++) {
      const next = nodes[k]!;
      if (next.type !== 'element' || next.name !== 'w:p' || titleControl(next)) break;
      if (STAMP.test(textOf(next).trim())) {
        end = k;
        break;
      }
    }
    const title = n as XmlElement;
    const bare = { ...title, children: title.children.flatMap((c) => (c === sdt ? (firstElement(sdt, 'w:sdtContent')?.children ?? []) : [c])) };
    const pr = firstElement(sdt, 'w:sdtPr')!;
    const after = nodes.slice(i + 2, end + 1);
    out.push(el('w:sdt', {}, [{ ...pr, children: pr.children.filter((c) => c.type !== 'element' || c.name !== 'w:text') }, el('w:sdtContent', {}, [bare, main, ...(after.length > 0 ? after : [el('w:p')])])]));
    i = end;
  }
  return out;
}
/** Contrôle qui n'entoure que le titre d'un bloc du projet. */
function titleControl(n: XmlNode): XmlElement | null {
  if (n.type !== 'element' || n.name !== 'w:p') return null;
  const inside = elements(n).filter((e) => e.name !== 'w:pPr');
  return inside.length === 1 && inside[0]!.name === 'w:sdt' && tagOf(inside[0]!).startsWith(TAG) ? inside[0]! : null;
}

/** Bloc relu dans le fichier ; `null` : autre contrôle de contenu, ou un contenu changé au point de ne plus se lire sans perte. */
export function readLiveBlock(sdt: XmlElement, parts: NativeParts): NativeLive | null {
  const id = tagOf(sdt);
  const content = firstElement(sdt, 'w:sdtContent');
  if (!id.startsWith(TAG) || !content) return null;
  const inside = elements(content);
  const [title, main, ...after] = inside;
  if (!title || !main || title.name !== 'w:p' || (main.name !== 'w:p' && main.name !== 'w:tbl') || after.some((e) => e.name !== 'w:p')) return null;
  const kept = parts.liveSettings(id.slice(TAG.length));
  const source = kept && readSource(kept.source);
  const body = bodyOf(main, parts, source);
  // Un commentaire de relecture disparaîtrait à la mise à jour.
  if (!body || inside.some(commented)) return null;
  const notes = after.map(textOf).filter((t) => t.trim() !== '');
  const stamp = STAMP.exec(notes.at(-1) ?? '');
  if (stamp) notes.pop();
  return { kind: 'live', id: id.slice(TAG.length), source, projectId: source && kept ? kept.projectId : null, data: { title: textOf(title), body, notes, asOf: stamp ? `${stamp[3]}-${stamp[2]}-${stamp[1]}T${stamp[4]}:${stamp[5]}` : null } };
}
function readSource(json: string): LiveSource | null {
  try {
    return liveSourceSchema.parse(JSON.parse(json));
  } catch {
    return null;
  }
}

/** Rend à un bloc les réglages perdus par un autre logiciel, tels que les gardait une version plus ancienne du document. */
export function restoreLive(block: NativeLive, kept: { projectId: string; source: string }): void {
  const source = readSource(kept.source);
  if (!source) return;
  block.source = source;
  block.projectId = kept.projectId;
  if (block.data.body.kind === 'chart') block.data.body.chart.header = liveChartHeader(source);
}
