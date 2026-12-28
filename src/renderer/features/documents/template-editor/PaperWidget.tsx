/**
 * Tableau et image d'une page Word montrés comme sur le papier (D-755) : leur aspect est celui du fichier, leurs réglages sont à droite.
 * Un bord de colonne et un coin d'image se tirent à la souris.
 */
import { createContext, useContext, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from 'react';
import type { NativeBlock } from '../../../../core/contracts/api/documents';
import type { TemplatePage } from '../../../../core/contracts/api/documents-template-editor';
import { inkOn } from '../../../../core/documents/ink';
import { linkedColumn } from '../../../../core/documents/template-slots';
import { PagePicture } from '../../../components/page-picture';
import { sizedTo } from '../../../components/rich-editor/page/picture';
import type { PageWidgetView } from '../../../components/rich-editor/page/PageEditorCore';
import { PageWidget } from '../PageWidget';
import { PlacedData, SlotArea } from './SlotInput';
import { addRow, minWidth, setCell, widthsOf, withWidths, type TableData } from './table-steps';

/** Case où l'on écrit ; ligne −1 : la première, celle des noms de colonnes. */
export interface PaperCell {
  row: number;
  col: number;
}
/** La page montrée, et la case choisie, dite aux réglages. */
export const Paper = createContext<{ page: TemplatePage; onCell: (cell: PaperCell) => void }>({ page: { width: 210, height: 297, margins: { top: 25, right: 25, bottom: 25, left: 25 } }, onCell: () => undefined });
/** Page d'un fichier fait de plusieurs parties : montrée comme une feuille ordinaire, elle ne se règle pas ici. */
export const USUAL_PAGE: TemplatePage = { width: 210, height: 297, margins: { top: 25, right: 25, bottom: 25, left: 25 } };
export const textWidth = (p: TemplatePage): number => p.width - p.margins.left - p.margins.right;

export function PaperWidget(view: PageWidgetView) {
  const { block: b } = view;
  if (b.kind === 'table') return <PaperTable view={view} data={{ ...view, block: b }} />;
  if (b.kind === 'image') return <PaperImage view={view} block={b} />;
  return <PageWidget {...view} />;
}

/** Suit un glisser commencé sur un élément ; `done` reçoit la dernière valeur, ou `null` s'il est abandonné. */
function follow(e: PointerEvent<HTMLElement>, move: (dx: number) => void, done: (kept: boolean) => void): void {
  if (e.button !== 0) return;
  e.preventDefault();
  e.stopPropagation();
  const { clientX: from } = e;
  const el = e.currentTarget;
  el.setPointerCapture(e.pointerId);
  const onMove = (x: globalThis.PointerEvent) => move(x.clientX - from);
  const end = (x: globalThis.PointerEvent) => {
    el.removeEventListener('pointermove', onMove);
    el.removeEventListener('pointerup', end);
    el.removeEventListener('pointercancel', end);
    done(x.type === 'pointerup');
  };
  el.addEventListener('pointermove', onMove);
  el.addEventListener('pointerup', end);
  el.addEventListener('pointercancel', end);
}

function PaperTable({ view, data }: { view: PageWidgetView; data: TableData }) {
  const { block: b } = data;
  const { id, index, onChange } = view;
  const { onCell } = useContext(Paper);
  const placed = useContext(PlacedData);
  const table = useRef<HTMLTableElement>(null);
  /** Largeurs pendant qu'un bord se tire. */
  const [held, setHeld] = useState<number[] | null>(null);
  const latest = useRef<number[] | null>(null);
  const widths = held ?? widthsOf(b);
  const look = b.look ?? {};
  const cellId = (row: number, col: number) => `${id}-${row}-${col}`;
  const onEnter = (e: KeyboardEvent<HTMLTextAreaElement>, row: number, col: number) => {
    if (e.key !== 'Enter' || e.shiftKey || e.ctrlKey || e.metaKey || e.nativeEvent.isComposing) return;
    e.preventDefault();
    if (row === b.rows.length - 1) onChange(addRow(data, b.rows.length));
    window.setTimeout(() => document.getElementById(cellId(row + 1, col))?.focus(), 0);
  };
  const pull = (col: number) => (e: PointerEvent<HTMLElement>) => {
    const whole = table.current?.getBoundingClientRect().width || 1;
    const start = widthsOf(b);
    const pair = start[col]! + start[col + 1]!;
    follow(e, (dx) => {
      const least = minWidth(start.length);
      const left = Math.min(Math.max(start[col]! + (dx / whole) * 100, least), pair - least);
      latest.current = start.map((w, i) => (i === col ? left : i === col + 1 ? pair - left : w));
      setHeld(latest.current);
    }, (kept) => {
      if (kept && latest.current) onChange({ ...data, block: withWidths(b, latest.current) });
      latest.current = null;
      setHeld(null);
    });
  };
  const cell = (text: string, row: number, col: number, label: string) => (
    <SlotArea id={cellId(row, col)} rows={1} aria-label={label} value={text} onFocus={() => onCell({ row, col })} onChange={(e) => onChange(setCell(data, row, col, e.target.value))} onKeyDown={(e) => onEnter(e, row, col)} />
  );
  const repeats = b.rows.map((r) => r.cells.map((c) => linkedColumn(c.trim(), placed)).find((x) => x)?.list.label);
  const repeated = repeats.find((x) => x);
  const Head = look.plain ? 'td' : 'th';
  const head = look.fill ? ({ '--head-fill': `#${look.fill}`, '--head-ink': `#${inkOn(look.fill)}` } as CSSProperties) : undefined;
  return (
    <div className="paper-table" data-native-table={index}>
      <table ref={table} aria-label={`Tableau du document, bloc ${index + 1}`} data-lines={look.lines ?? 'all'}>
        <colgroup>{widths.map((w, i) => <col key={i} style={{ width: `${w}%` }} />)}</colgroup>
        <thead>
          <tr style={head} data-filled={look.fill ? '' : undefined}>
            {b.columns.map((c, m) => (
              <Head key={m} {...(look.plain ? {} : { scope: 'col' as const })}>
                {cell(c, -1, m, look.plain ? `Colonne ${m + 1} — ligne 1 du tableau ${index + 1}` : `Nom de la colonne ${m + 1} du tableau ${index + 1}`)}
                {m < b.columns.length - 1 && <span className="paper-edge" aria-hidden="true" onPointerDown={pull(m)} />}
              </Head>
            ))}
          </tr>
        </thead>
        <tbody>
          {b.rows.map((r, n) => (
            <tr key={n}>{r.cells.map((c, m) => <td key={m}>{cell(c, n, m, `${b.columns[m] || `Colonne ${m + 1}`} — ligne ${n + (look.plain ? 2 : 1)} du tableau ${index + 1}`)}</td>)}</tr>
          ))}
        </tbody>
      </table>
      {repeated && <p className="paper-note">Cette ligne se répète pour chaque élément de la liste « {repeated} ».</p>}
    </div>
  );
}

type ImageBlock = Extract<NativeBlock, { kind: 'image' }>;

function PaperImage({ view, block: b }: { view: PageWidgetView; block: ImageBlock }) {
  const { page } = useContext(Paper);
  const [held, setHeld] = useState<ImageBlock | null>(null);
  const latest = useRef<ImageBlock | null>(null);
  const box = useRef<HTMLSpanElement>(null);
  const shown = held ?? b;
  const right = b.wrap === 'right' || (!b.wrap && b.align === 'right');
  const pull = (e: PointerEvent<HTMLElement>) => {
    const px = (box.current?.getBoundingClientRect().width || 1) / b.width;
    follow(e, (dx) => {
      const grown = b.width + ((right ? -dx : dx) * (b.align === 'center' && !b.wrap ? 2 : 1)) / px;
      latest.current = { ...b, ...sizedTo(b, Math.min(Math.max(grown, 5), textWidth(page))) };
      setHeld(latest.current);
    }, (kept) => {
      if (kept && latest.current) view.onChange({ block: latest.current });
      latest.current = null;
      setHeld(null);
    });
  };
  return (
    <div className="paper-image" data-wrap={b.wrap} style={{ textAlign: b.align === 'center' || b.align === 'right' ? b.align : 'left' }}>
      <span ref={box} className="paper-image-box" style={{ '--w': shown.width } as CSSProperties}>
        <PagePicture block={shown} />
        <span className={`paper-corner${right ? ' is-left' : ''}`} aria-hidden="true" onPointerDown={pull} />
      </span>
    </div>
  );
}
