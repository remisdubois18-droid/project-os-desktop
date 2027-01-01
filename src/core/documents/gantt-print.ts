/**
 * Impression du Gantt (D-943, UC-16, UC-21) : règle pure qui dessine les pages A4 en paysage, comme à l'écran : tableau à gauche, échelle de temps, barres,
 * jalons, flèches des dépendances, chemin critique et planning de référence. Un dessin SVG par page, écrit ici depuis des lignes déjà lues sous les
 * droits du compte ; tout texte est échappé, aucun script, rien n'est chargé (`PRINT_CSP`).
 *
 * Deux mises en page : `page` (toute la période sur la largeur d'une page) ou `pages` (échelle de l'écran, la période est coupée en pages successives ;
 * le tableau est répété sur chacune). Les lignes qui ne tiennent pas en hauteur passent à la page suivante. Une flèche qui traverse deux pages est
 * dessinée sur les deux : chaque page montre un morceau du même grand dessin.
 *
 * Le chemin critique est dit par la couleur ET par des hachures, la référence par une barre grise sous la barre, une interruption par un
 * trou pointillé : lisible imprimé en noir et blanc.
 */
import { PosError } from '../contracts/errors';
import { dayNumber, fromDayNumber } from '../domain/dates';
import type { DependencyType } from '../domain/link-timing';
import type { TaskPause } from '../domain/task-pauses';
import { MAX_DATE, MIN_DATE } from '../domain/workdays';
import { PRINT_CSP } from './print-html';
import { shortDate, unitHeader, unitOf, unitStart, type TimelinePrintLevel } from './timeline-print';
import { escapeXml } from './xml';

export type GanttPrintFit = 'page' | 'pages';
export const GANTT_PRINT_MAX_PAGES = 200;

export interface GanttPrintRow {
  id: string;
  ref: string;
  title: string;
  start: string;
  end: string;
  milestone: boolean;
  /** Retrait dans l'arbre, 0 à la racine. */
  depth: number;
  parent: boolean;
  critical: boolean;
  /** Pourcentage achevé d'une tâche sans sous-tâche. */
  percent: number;
  reference: { start: string; end: string } | null;
  /** Interruptions qui coupent cette période (`shownPauses`). */
  pauses?: readonly TaskPause[];
}
export interface GanttPrintLink {
  pred: string;
  succ: string;
  type: DependencyType;
  lag: number;
}
export interface GanttPrintInput {
  projectName: string;
  /** Sous le titre : vue, échelle, référence montrée. */
  subtitle: string;
  footer: string;
  level: TimelinePrintLevel;
  fit: GanttPrintFit;
  rows: readonly GanttPrintRow[];
  links: readonly GanttPrintLink[];
  /** Le chemin critique est demandé : sa légende est montrée. */
  showCritical: boolean;
  /** Hauteur utile d'une page, en millimètres (moins haute quand la charte écrit un en-tête). */
  height?: number;
}

/* Mesures en millimètres. */
export const GANTT_PRINT_MARGIN = 10;
const WIDTH = 297 - 2 * GANTT_PRINT_MARGIN;
export const GANTT_PRINT_HEIGHT = 210 - 2 * GANTT_PRINT_MARGIN - 1;
const NAME = 78;
const DATE = 17;
const TABLE = NAME + 2 * DATE;
const CHART = WIDTH - TABLE;
const TOP = 13;
const HEAD = 6;
const ROW = 6;
const FOOT = 11;
/** Largeur d'un jour, dans la mise en page `pages` et au plus dans l'autre. */
const DAY: Readonly<Record<TimelinePrintLevel, number>> = { day: 5.5, week: 1.4, month: 0.45 };
const LABEL: Readonly<Record<TimelinePrintLevel, number>> = { day: 7, week: 7.5, month: 11 };
const FONT = 2.7;
/** Demi-largeur du losange d'un jalon. */
const POINT = 1.7;
const INK = '#1f2937';
const LINE = '#cbd5e1';
const BAR = '#3b6fb6';
const DONE = '#1f4678';
const CRITICAL = '#b42318';
const REFERENCE = '#8b95a3';

const n = (v: number): string => String(Math.round(v * 100) / 100);
/** Texte coupé à la largeur donnée (largeur moyenne d'un caractère : 0,52 fois sa taille). */
function cut(text: string, width: number): string {
  const chars = Array.from(text.replace(/\s+/g, ' ').trim());
  const max = Math.max(1, Math.floor(width / (FONT * 0.52)));
  return chars.length <= max ? chars.join('') : `${chars.slice(0, max - 1).join('')}…`;
}
const text = (x: number, y: number, s: string, more = ''): string => `<text x="${n(x)}" y="${n(y)}"${more}>${escapeXml(s)}</text>`;

interface Placed {
  row: GanttPrintRow;
  /** Bords de la barre et milieu de la ligne, dans le grand dessin. */
  left: number;
  right: number;
  mid: number;
}

/** Tracé d'une flèche, du bout du prédécesseur au bout du successeur ; il ne traverse pas les barres qu'il relie. */
export function arrowPath(type: DependencyType, p: { left: number; right: number; mid: number }, s: { left: number; right: number; mid: number }): { points: [number, number][]; toRight: boolean } {
  const GAP = 1.6;
  const fromRight = type === 'fs' || type === 'ff';
  const toLeft = type === 'fs' || type === 'ss';
  const x0 = fromRight ? p.right : p.left;
  const x1 = toLeft ? s.left : s.right;
  const out = fromRight ? x0 + GAP : x0 - GAP;
  const into = toLeft ? x1 - GAP : x1 + GAP;
  const at = (turn: number): [number, number][] => [[x0, p.mid], [turn, p.mid], [turn, s.mid], [x1, s.mid]];
  if (type === 'ss') return { points: at(Math.min(out, into)), toRight: true };
  if (type === 'ff') return { points: at(Math.max(out, into)), toRight: false };
  if (toLeft ? out <= into : out >= into) return { points: at(out), toRight: toLeft };
  // Bouts qui se croisent : la flèche passe entre deux lignes.
  const between = s.mid + (s.mid >= p.mid ? -ROW / 2 : ROW / 2);
  return { points: [[x0, p.mid], [out, p.mid], [out, between], [into, between], [into, s.mid], [x1, s.mid]], toRight: toLeft };
}

const diamond = (x: number, y: number, r: number, look: string): string => `<path d="M${n(x)} ${n(y - r)}L${n(x + r)} ${n(y)}L${n(x)} ${n(y + r)}L${n(x - r)} ${n(y)}Z" ${look}/>`;

/** Trou d'une tâche interrompue, comme à l'écran : la barre est vidée, un pointillé la relie. */
const hole = (from: number, to: number, mid: number): string =>
  `<rect x="${n(from)}" y="${n(mid - 1.95)}" width="${n(to - from)}" height="3.4" fill="#fff"/><path d="M${n(from)} ${n(mid - 0.25)}H${n(to)}" stroke="${INK}" stroke-width=".35" stroke-dasharray="1 .7" data-pause=""/>`;

function barOf({ row, left, right, mid }: Placed, x: (day: number) => number): string {
  const look = row.critical ? `fill="url(#critique)" stroke="${CRITICAL}" stroke-width=".35"` : `fill="${BAR}"`;
  let out = '';
  if (row.reference) {
    const from = x(dayNumber(row.reference.start));
    const to = x(dayNumber(row.reference.end) + 1);
    out += row.milestone
      ? diamond(to, mid + 1.5, 1, `fill="none" stroke="${REFERENCE}" stroke-width=".35" data-reference=""`)
      : `<rect x="${n(from)}" y="${n(mid + 1.5)}" width="${n(Math.max(0.4, to - from))}" height="1" fill="${REFERENCE}" data-reference=""/>`;
  }
  if (row.milestone) return out + diamond((left + right) / 2, mid - 0.3, POINT, row.critical ? look : `fill="${INK}"`);
  const w = Math.max(0.4, right - left);
  if (row.parent) {
    const tip = Math.min(1.2, w / 2);
    return `${out}<path d="M${n(left)} ${n(mid - 1.6)}H${n(left + w)}V${n(mid + 1)}L${n(left + w - tip)} ${n(mid - 0.4)}H${n(left + tip)}L${n(left)} ${n(mid + 1)}Z" fill="${row.critical ? CRITICAL : INK}"/>`;
  }
  out += `<rect x="${n(left)}" y="${n(mid - 1.7)}" width="${n(w)}" height="2.9" rx=".4" ${look}/>`;
  for (const p of row.pauses ?? []) out += hole(x(dayNumber(p.from)), x(dayNumber(p.to) + 1), mid);
  if (row.percent > 0) out += `<rect x="${n(left)}" y="${n(mid - 0.65)}" width="${n((w * Math.min(100, row.percent)) / 100)}" height=".8" fill="${row.critical ? '#5f130c' : DONE}"/>`;
  return out;
}

const lagText = (lag: number): string => `${lag > 0 ? '+' : '−'} ${Math.abs(lag)} j`;

/** Tranches de temps des pages, en numéros de jour (`to` exclu), coupées entre deux unités de l'échelle. */
function windowsOf(level: TimelinePrintLevel, first: number, last: number, perDay: number): { from: number; to: number }[] {
  const out: { from: number; to: number }[] = [];
  let from = first;
  let to = first;
  for (let u = first; u <= last; u += 1) {
    if (u > from && (unitStart(level, u + 1) - unitStart(level, from)) * perDay > CHART + 0.01) {
      out.push({ from: unitStart(level, from), to: unitStart(level, to) });
      from = u;
    }
    to = u + 1;
  }
  out.push({ from: unitStart(level, from), to: unitStart(level, to) });
  return out;
}

function legendOf(a: GanttPrintInput): string {
  const y = 0;
  const bar = (look: string) => `<rect x="0" y="${n(y - 2.4)}" width="7" height="2.6" ${look}/>`;
  const entries: [boolean, string, string][] = [
    [a.rows.some((r) => !r.milestone && !r.parent), bar(`fill="${BAR}"`), 'Tâche'],
    [a.rows.some((r) => r.percent > 0 && !r.parent && !r.milestone), `${bar(`fill="${BAR}"`)}<rect x="0" y="${n(y - 1.5)}" width="4" height=".8" fill="${DONE}"/>`, 'Avancement'],
    [a.rows.some((r) => r.pauses?.length), `${bar(`fill="${BAR}"`)}${hole(2, 5, y - 0.95)}`, 'Interruption'],
    [a.showCritical, bar(`fill="url(#critique)" stroke="${CRITICAL}" stroke-width=".35"`), 'Chemin critique'],
    [a.rows.some((r) => r.parent), `<path d="M0 ${n(y - 2.4)}H7V${n(y)}L5.8 ${n(y - 1.3)}H1.2L0 ${n(y)}Z" fill="${INK}"/>`, 'Tâche récapitulative'],
    [a.rows.some((r) => r.milestone), diamond(3.5, y - 1.1, 1.5, `fill="${INK}"`), 'Jalon'],
    [a.rows.some((r) => r.reference), `<rect x="0" y="${n(y - 1.6)}" width="7" height="1" fill="${REFERENCE}"/>`, 'Référence'],
    [a.links.length > 0, `<path d="M0 ${n(y - 1.1)}H6" stroke="${INK}" stroke-width=".3" fill="none"/><path d="M7 ${n(y - 1.1)}l-1.5 -.8v1.6z" fill="${INK}"/>`, 'Dépendance'],
  ];
  let x = 0;
  let out = '';
  for (const [shown, mark, label] of entries) {
    if (!shown) continue;
    out += `<g transform="translate(${n(x)} 0)">${mark}${text(8.2, y, label)}</g>`;
    x += 13 + label.length * FONT * 0.52;
  }
  return out;
}

/** Les pages du Gantt : HTML autonome à donner au port d'impression (A4 paysage), et leur nombre. */
export function ganttPrintHtml(a: GanttPrintInput): { html: string; pages: number } {
  if (a.rows.length === 0) throw new PosError('VALIDATION', 'Aucun élément daté à imprimer.');
  // Bornes du calcul du planning : au-delà, une seule date (« 31/12/9999 ») écraserait tout le dessin.
  const outside = a.rows.find((r) => r.start < MIN_DATE || r.end > MAX_DATE);
  if (outside) throw new PosError('VALIDATION', `${outside.ref} a une date hors de 2000 à 2999. Corrigez-la, ou filtrez le planning pour ne pas l’imprimer.`);
  const height = a.height ?? GANTT_PRINT_HEIGHT;
  const all = a.rows.flatMap((r) => [r, ...(r.reference ? [r.reference] : [])]);
  const firstDay = Math.min(...all.map((r) => dayNumber(r.start)));
  const lastDay = Math.max(...all.map((r) => dayNumber(r.end)));
  const lengthAt = (l: TimelinePrintLevel) => unitStart(l, unitOf(l, lastDay) + 1) - unitStart(l, unitOf(l, firstDay));
  const fits = (l: TimelinePrintLevel) => CHART / lengthAt(l);
  const DAYS_IN = { day: 1, week: 7, month: 30.4 } as const;
  let level = a.level;
  const whole = a.fit === 'page' || fits(level) >= DAY[level];
  // Toute la période sur une page : l'échelle s'élargit tant que ses dates ne se lisent pas.
  if (a.fit === 'page') while (level !== 'month' && fits(level) * DAYS_IN[level] < LABEL[level]) level = level === 'day' ? 'week' : 'month';
  const perDay = whole ? Math.min(8, fits(level)) : DAY[level];
  const step = Math.max(1, Math.ceil(LABEL[level] / (perDay * DAYS_IN[level]) - 0.01));
  const origin = unitStart(level, unitOf(level, firstDay));
  const x = (day: number) => (day - origin) * perDay;
  const windows = windowsOf(level, unitOf(level, firstDay), unitOf(level, lastDay), whole ? 0 : perDay);
  const perPage = Math.max(1, Math.floor((height - TOP - HEAD - FOOT) / ROW));
  const pages = windows.length * Math.ceil(a.rows.length / perPage);
  if (pages > GANTT_PRINT_MAX_PAGES) throw new PosError('VALIDATION', `Ce Gantt demande ${pages} pages : on en imprime ${GANTT_PRINT_MAX_PAGES} au plus. Choisissez une échelle plus large, « Toute la période sur la largeur d’une page », ou filtrez le planning.`, { pages, max: GANTT_PRINT_MAX_PAGES });

  const placed = a.rows.map((row, i): Placed => {
    const right = x(dayNumber(row.end) + 1);
    const mid = i * ROW + ROW / 2;
    return row.milestone ? { row, left: right - POINT, right: right + POINT, mid } : { row, left: x(dayNumber(row.start)), right, mid };
  });
  const byId = new Map(placed.map((p) => [p.row.id, p]));
  const bars = placed.map((p) => ({ svg: barOf(p, x), min: Math.min(p.left, p.row.reference ? x(dayNumber(p.row.reference.start)) : p.left) - 2, max: Math.max(p.right, p.row.reference ? x(dayNumber(p.row.reference.end) + 1) : p.right) + 2 }));
  const arrows = a.links.flatMap((l) => {
    const p = byId.get(l.pred);
    const s = byId.get(l.succ);
    if (!p || !s || p === s) return [];
    const { points, toRight } = arrowPath(l.type, p, s);
    const ink = p.row.critical && s.row.critical ? CRITICAL : INK;
    const [tx, ty] = points[points.length - 1]!;
    const back = toRight ? -1.5 : 1.5;
    const svg =
      `<path d="${points.map(([px, py], i) => `${i === 0 ? 'M' : 'L'}${n(px)} ${n(py)}`).join('')}" fill="none" stroke="${ink}" stroke-width=".28" data-link="${l.type}"/>` +
      `<path d="M${n(tx)} ${n(ty)}L${n(tx + back)} ${n(ty - 0.8)}V${n(ty + 0.8)}Z" fill="${ink}"/>` +
      (l.lag !== 0 ? text(tx + (toRight ? -2 : 2), ty - 1.1, lagText(l.lag), ` font-size="2" fill="${ink}" text-anchor="${toRight ? 'end' : 'start'}"`) : '');
    const xs = points.map((q) => q[0]);
    const ys = points.map((q) => q[1]);
    return [{ svg, min: Math.min(...xs) - 9, max: Math.max(...xs) + 9, top: Math.min(...ys) - 2, bottom: Math.max(...ys) + 2 }];
  });
  const legend = legendOf(a);

  const sheets: string[] = [];
  for (let from = 0; from < placed.length; from += perPage) {
    const rows = placed.slice(from, from + perPage);
    const y0 = from * ROW;
    const h = rows.length * ROW;
    const table = rows
      .map(({ row }, i) => {
        const y = TOP + HEAD + i * ROW;
        const inset = 1 + Math.min(row.depth, 8) * 2.5;
        const bold = row.parent ? ' font-weight="600"' : '';
        return (
          `<path d="M0 ${n(y + ROW)}H${n(WIDTH)}" stroke="${LINE}" stroke-width=".15"/>` +
          text(inset, y + 3.9, cut(row.title ? `${row.ref} · ${row.title}` : row.ref, (NAME - inset - 1) * (row.parent ? 0.94 : 1)), bold) +
          text(NAME + 1, y + 3.9, shortDate(row.start)) +
          text(NAME + DATE + 1, y + 3.9, shortDate(row.end))
        );
      })
      .join('');
    for (const w of windows) {
      const left = x(w.from);
      const width = x(w.to) - left;
      const inWindow = (e: { min: number; max: number }) => e.max >= left && e.min <= left + width;
      let grid = '';
      let heads = '';
      for (let u = unitOf(level, w.from); unitStart(level, u) < w.to; u += 1) {
        // Repères comptés depuis le début du planning : les mêmes d'une page à l'autre.
        if ((u - unitOf(level, firstDay)) % step !== 0) continue;
        const gx = TABLE + x(unitStart(level, u)) - left;
        grid += `<path d="M${n(gx)} ${TOP}V${n(TOP + HEAD + h)}" stroke="${LINE}" stroke-width=".15"/>`;
        // Une date coupée par le bord de la page est omise ; son trait reste.
        if (gx + LABEL[level] * 0.8 <= WIDTH) heads += text(gx + 0.6, TOP + 4, unitHeader(level, u), ' font-size="2.3"');
      }
      const drawing =
        arrows.filter((e) => inWindow(e) && e.bottom >= y0 && e.top <= y0 + h).map((e) => e.svg).join('') +
        bars.slice(from, from + perPage).filter(inWindow).map((e) => e.svg).join('');
      const page = sheets.length + 1;
      sheets.push(
        `<svg class="feuille" width="${WIDTH}mm" height="${n(height)}mm" viewBox="0 0 ${WIDTH} ${n(height)}" role="img" aria-label="${escapeXml(`Gantt, page ${page} sur ${pages}`)}">` +
          text(0, 4.4, cut(a.projectName, WIDTH * 0.55), ' font-size="4.4" font-weight="600"') +
          text(0, 9.4, cut(a.subtitle, WIDTH - 62), ' fill="#4b5563"') +
          text(WIDTH, 9.4, `Du ${shortDate(fromDayNumber(w.from))} au ${shortDate(fromDayNumber(w.to - 1))}`, ' text-anchor="end" fill="#4b5563"') +
          `<rect x="0" y="${TOP}" width="${WIDTH}" height="${HEAD}" fill="#e6e9ef"/>` +
          text(1, TOP + 4, 'Élément', ' font-weight="600"') +
          text(NAME + 1, TOP + 4, 'Début', ' font-weight="600"') +
          text(NAME + DATE + 1, TOP + 4, 'Fin', ' font-weight="600"') +
          grid +
          heads +
          table +
          `<path d="M${TABLE} ${TOP}V${n(TOP + HEAD + h)}" stroke="#64748b" stroke-width=".25"/>` +
          `<svg x="${TABLE}" y="${TOP + HEAD}" width="${n(width)}" height="${n(h)}" viewBox="${n(left)} ${n(y0)} ${n(width)} ${n(h)}">${drawing}</svg>` +
          `<g transform="translate(0 ${n(height - 6)})">${legend}</g>` +
          text(0, height - 1.2, a.footer, ' font-size="2.4" fill="#555"') +
          text(WIDTH, height - 1.2, `Page ${page} / ${pages}`, ' text-anchor="end" font-size="2.4" fill="#555"') +
          '</svg>',
      );
    }
  }
  const html =
    `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${escapeXml(PRINT_CSP)}"><title>${escapeXml(a.projectName)}</title>` +
    `<style>@page { size: A4 landscape; margin: ${GANTT_PRINT_MARGIN}mm; }\nbody { margin: 0; font-family: "Segoe UI", "Liberation Sans", Arial, sans-serif; }\n` +
    `svg.feuille { display: block; break-after: page; break-inside: avoid; font-size: ${FONT}px; fill: ${INK}; }\nsvg.feuille:last-of-type { break-after: auto; }</style></head><body>` +
    `<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs><pattern id="critique" width="1.6" height="1.6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="1.6" height="1.6" fill="#f3a39b"/><rect width=".7" height="1.6" fill="${CRITICAL}"/></pattern></defs></svg>` +
    `${sheets.join('')}</body></html>`;
  return { html, pages };
}
