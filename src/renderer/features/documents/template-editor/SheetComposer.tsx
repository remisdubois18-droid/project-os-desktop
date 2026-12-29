/**
 * Composer un classeur (D-623, D-756) : une grille par feuille, qui ressemble au fichier produit, avec ses graphiques et son logo à leur place. L'aspect se choisit case par case ou ligne par
 * ligne. La ligne d'une liste reste la dernière de sa feuille : c'est elle qui se répète pour chaque élément.
 */
import { useContext, useEffect, useRef, useState, type CSSProperties, type DragEvent, type PointerEvent, type ReactNode } from 'react';
import { CALC_FORMATS, TEMPLATE_DESIGN_LIMITS as LIMITS, type CalcFormat, type SheetCellDesign, type SheetDesign, type SheetLook, type WorkbookDesign } from '../../../../core/contracts/api/documents-template-editor';
import { addSheet, calcIssues, columnAdded, columnRemoved, columnZone, isListRow, listLineOf, pasted, rowAdded, rowMoved, rowRemoved, sheetName, tableAdded, withCell } from '../../../../core/documents/template-compose';
import { ACCENTS } from '../../../../core/documents/template-design';
import { inkOn } from '../../../../core/documents/ink';
import { columnLetters } from '../../../../core/connectors/xlsx-sheet';
import { CALC_NAMES } from '../../../../core/spreadsheets/calc';
import { CHART_SIZES, chartLines } from '../../../../core/spreadsheets/sheet-charts';
import { readZone, type Zone } from '../../../../core/spreadsheets/sheet-rules';
import type { DataChoice } from '../../../../core/documents/template-slots';
import { MenuButton } from '../../../components/Menu';
import { MoreHelp } from '../../../components/MoreHelp';
import { BLOCK_DRAG, DATA_DRAG } from '../../../components/rich-editor/page/drag-types';
import { Button, FormField } from '../../../components/ui';
import { designFonts } from './design-fonts';
import { droppedData } from './dropped-data';
import { Choose, Colors, FontChoices, Measure, Palette, Segments, Settings } from './EditorZones';
import { ChartSketch } from './FreeBlocks';
import { addChart, addRule, fullCharts, fullRules, SheetVisuals } from './SheetVisuals';
import { KnownPictures, PictureShown, usePictureChoice } from './SlidePicture';
import { SlotInput } from './SlotInput';

const LOOKS: readonly [SheetLook | '', string][] = [['', 'Texte ordinaire'], ['title', 'Titre'], ['header', 'En-tête de tableau'], ['cell', 'Case de tableau'], ['strong', 'Texte en gras'], ['note', 'Note']];
const FORMATS: Readonly<Record<CalcFormat, string>> = { integer: 'Nombre entier', decimal: 'Deux décimales', euro: 'Montant en euros', percent: 'Pourcentage', date: 'Date' };
/** Calculs d'une colonne, posés dans la case choisie. */
const COLUMN_CALCS = [['SOMME', 'Total de la colonne'], ['MOYENNE', 'Moyenne'], ['NB', 'Nombre de valeurs'], ['MIN', 'Plus petite valeur'], ['MAX', 'Plus grande valeur']] as const;
const ALIGNS = [['', 'Gauche'], ['center', 'Centre'], ['right', 'Droite']] as const;

/** Fonds proposés pour une case : pâles, puis francs. */
const FILLS = [{ value: 'EAF1FB', label: 'Bleu pâle' }, { value: 'E3F3E6', label: 'Vert pâle' }, { value: 'FFF3CD', label: 'Jaune pâle' }, { value: 'FCE4DF', label: 'Rouge pâle' }, { value: 'E9ECF0', label: 'Gris pâle' }, ...ACCENTS];
/** Mesures de la grille à l'écran, en pixels : une ligne, l'en-tête des colonnes, celui des lignes, une colonne vide. */
const ROW = 30;
const HEAD_H = 28;
const HEAD_W = 44;
const EMPTY = 64;
const wide = (chars: number) => Math.round(chars * 7 + 5);

export interface SheetComposerProps {
  design: WorkbookDesign;
  onChange: (next: WorkbookDesign, field?: string) => void;
  /** Feuille montrée. */
  current: number;
  onCurrent: (sheet: number) => void;
  /** Relie une donnée et rend ce qui s'écrit. */
  value: (choice: DataChoice) => string;
  /** Écrit une donnée dans le dernier champ. */
  typed: (text: string) => boolean;
  /** Bouton de la charte. */
  charter?: ReactNode;
}

export function SheetComposer({ design, onChange, current, onCurrent, value, typed, charter }: SheetComposerProps) {
  const at = Math.min(current, design.sheets.length - 1);
  const sheet = design.sheets[at]!;
  const [cell, setCell] = useState<{ r: number; c: number }>({ r: 0, c: 0 });
  /** Ce que le dernier collage n'a pas pu poser. */
  const [cut, setCut] = useState(false);
  /** Une couleur ou un graphique est choisi : ses réglages passent devant ceux de la case. */
  const [visual, setVisual] = useState(false);
  /** Pourquoi le dernier bloc n'a pas pu être posé. */
  const [said, setSaid] = useState<string | null>(null);
  /** Cases du réglage en cours, montrées dans la grille. */
  const [spot, setSpot] = useState<Zone[]>([]);
  useEffect(() => {
    setSpot([]);
    setCell({ r: 0, c: 0 });
    setCut(false);
    setSaid(null);
  }, [at]);
  const r = Math.min(cell.r, sheet.rows.length - 1);
  const c = Math.min(cell.c, sheet.widths.length - 1);
  const chosen: SheetCellDesign = sheet.rows[r]?.[c] ?? { text: '' };
  const set = (next: SheetDesign, field?: string) => onChange({ ...design, sheets: design.sheets.map((s, i) => (i === at ? next : s)) }, field);
  const paint = (row: boolean, change: (x: SheetCellDesign) => SheetCellDesign) => {
    let next = sheet;
    for (let k = row ? 0 : c; k <= (row ? sheet.widths.length - 1 : c); k++) next = withCell(next, r, k, change(next.rows[r]?.[k] ?? { text: '' }));
    set(next);
  };
  const looked = (look: SheetLook | '') => ({ look: _was, ...x }: SheetCellDesign): SheetCellDesign => (look ? { ...x, look } : x);
  const name = `Feuille ${at + 1}`;
  const onList = isListRow(sheet.rows[r]);
  const listLine = listLineOf(sheet);
  const wrong = calcIssues(sheet);
  /** Ce que compte un calcul de colonne : la colonne de la liste, sinon les cases remplies au-dessus de cette case. */
  const countedZone = (row: number, col: number): string | { why: string } => {
    if (isListRow(sheet.rows[row])) return { why: 'La ligne d’une liste se répète : choisissez une case au-dessus.' };
    if (listLine !== null) return `${columnLetters(col)}${listLine}:${columnLetters(col)}${listLine}`;
    const above = sheet.rows[row - 1]?.[col];
    return !above?.text || above.look === 'header' || above.look === 'title' ? { why: 'Choisissez la case sous les nombres à compter.' } : columnZone({ ...sheet, rows: sheet.rows.slice(0, row) }, row - 1, col);
  };
  const counted = countedZone(r, c);
  const fullRows = sheet.rows.length >= LIMITS.rows ? `Une feuille compte au plus ${LIMITS.rows} lignes.` : undefined;
  const fullColumns = sheet.widths.length >= LIMITS.columns ? `Une feuille compte au plus ${LIMITS.columns} colonnes.` : undefined;
  const off = (reason: string | undefined) => (reason ? { disabled: reason } : {});
  const lastSheet = design.sheets.length <= 1;
  const grid = useRef<HTMLDivElement>(null);
  const preparing = useContext(KnownPictures).busy;
  const focusCell = (row: number, col: number) => window.setTimeout(() => grid.current?.querySelectorAll('tbody tr')[row]?.querySelectorAll('input')[col]?.focus(), 0);

  /* ---------------------------------------------------------------- Blocs */
  const waiting = useRef('A1');
  const logo = usePictureChoice('Logo de la feuille', (id) => set({ ...sheet, logo: { id, alt: sheet.logo?.alt ?? 'Logo', at: sheet.logo?.at ?? waiting.current, height: sheet.logo?.height ?? 60 } }));
  const make: Readonly<Record<string, (row: number, col: number, dropped: boolean) => void>> = {
    title: (row, col) => { set(withCell(sheet, row, col, { ...(sheet.rows[row]?.[col] ?? { text: '' }), look: 'title' })); focusCell(row, col); },
    table: (row, col) => { const made = tableAdded(sheet, row, col); if (!made) return setSaid('Plus de place pour un tableau sur cette feuille : retirez des lignes, ou ajoutez une feuille.'); set(made.sheet); focusCell(made.r, made.c); },
    sum: (row, col) => { const zone = countedZone(row, col); if (typeof zone === 'string') { set(withCell(sheet, row, col, { ...(sheet.rows[row]?.[col] ?? {}), text: `=SOMME(${zone})` })); focusCell(row, col); } else setSaid(zone.why); },
    chart: (row, col, dropped) => {
      set(addChart(sheet, row, col, dropped ? `${columnLetters(col)}${row + 1}` : undefined));
      const rank = sheet.charts?.length ?? 0;
      window.setTimeout(() => { const el = grid.current?.querySelector<HTMLElement>(`[data-chart="${rank}"]`); el?.focus(); el?.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }, 0);
    },
    color: (row, col) => { set(addRule(sheet, row, col)); setVisual(true); },
    logo: (row, col) => { waiting.current = `${columnLetters(col)}${row + 1}`; logo.pick(); },
  };
  const place = (key: string, row: number, col: number, dropped = false) => { setSaid(null); setCell({ r: row, c: col }); make[key]?.(row, col, dropped); };
  const palette = ([
    ['title', 'Titre', 'block-title', undefined],
    ['table', 'Tableau', 'block-table', fullRows],
    ['sum', 'Total', 'block-sum', undefined],
    ['chart', 'Graphique', 'block-chart', fullCharts(sheet) ? `Une feuille compte au plus ${LIMITS.charts} graphiques.` : undefined],
    ['color', 'Couleurs', 'block-color', fullRules(sheet) ? `Une feuille compte au plus ${LIMITS.rules} couleurs selon la valeur.` : undefined],
    ['logo', 'Logo', 'image', sheet.logo ? 'Cette feuille a déjà son logo : réglez-le à droite.' : undefined],
  ] as const).map(([key, label, icon, why]) => ({ key, label, icon, off: why, onAdd: () => place(key, r, c) }));

  /** Case sous le pointeur ; hors de la grille, la case choisie. */
  const cellUnder = (e: DragEvent) => {
    const td = (e.target as HTMLElement).closest<HTMLElement>('td[data-r]');
    return td ? { r: Number(td.dataset.r), c: Number(td.dataset.c) } : null;
  };
  const taken = (e: DragEvent) => e.dataTransfer.types.includes(BLOCK_DRAG) || e.dataTransfer.types.includes(DATA_DRAG);
  const onDrop = (e: DragEvent) => {
    if (!taken(e)) return;
    e.preventDefault();
    e.stopPropagation();
    const spotted = cellUnder(e);
    const to = spotted ?? { r, c };
    if (e.dataTransfer.types.includes(BLOCK_DRAG)) return place(e.dataTransfer.getData(BLOCK_DRAG), to.r, to.c, !!spotted);
    const choice = droppedData(e.dataTransfer.getData(DATA_DRAG));
    if (!choice || !spotted) return;
    grid.current?.querySelectorAll('tbody tr')[to.r]?.querySelectorAll('input')[to.c]?.focus();
    typed(value(choice));
  };

  /* ---------------------------------------------------------------- Graphiques et logo, posés sur la grille */
  const lefts = sheet.widths.reduce<number[]>((x, w) => [...x, x.at(-1)! + wide(w)], [HEAD_W]);
  const leftOf = (col: number) => lefts[col] ?? lefts.at(-1)! + (col - sheet.widths.length) * EMPTY;
  const spotOf = (text: string) => { const z = readZone(text) ?? { c1: 0, r1: 1 }; return { left: leftOf(z.c1), top: HEAD_H + (z.r1 - 1) * ROW }; };
  const [held, setHeld] = useState<{ key: string; dx: number; dy: number } | null>(null);
  /** Glisse un graphique ou le logo ; lâché, il se cale sur la case la plus proche. */
  const drag = (key: string, from: string, drop: (at: string) => void) => (e: PointerEvent<HTMLElement>) => {
    if (e.button !== 0) return;
    e.preventDefault();
    const el = e.currentTarget;
    el.focus({ preventScroll: true });
    el.setPointerCapture(e.pointerId);
    const { clientX: x, clientY: y } = e;
    const start = spotOf(from);
    const move = (m: globalThis.PointerEvent) => setHeld({ key, dx: m.clientX - x, dy: m.clientY - y });
    const end = (m: globalThis.PointerEvent) => {
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerup', end);
      el.removeEventListener('pointercancel', end);
      setHeld(null);
      if (m.type !== 'pointerup' || Math.hypot(m.clientX - x, m.clientY - y) < 4) return;
      const [left, top] = [start.left + m.clientX - x, start.top + m.clientY - y];
      let col = 0;
      while (col < 60 && Math.abs(leftOf(col + 1) - left) < Math.abs(leftOf(col) - left)) col++;
      drop(`${columnLetters(col)}${Math.max(1, Math.round((top - HEAD_H) / ROW) + 1)}`);
    };
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', end);
  };
  /** Au clavier : une case à la fois. */
  const nudge = (from: string, drop: (at: string) => void) => (e: React.KeyboardEvent) => {
    const by = ({ ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] } as Record<string, [number, number]>)[e.key];
    const z = readZone(from);
    if (!by || !z) return;
    e.preventDefault();
    drop(`${columnLetters(Math.max(0, z.c1 + by[0]))}${Math.max(1, z.r1 + by[1])}`);
  };
  const shift = (key: string): CSSProperties => (held?.key === key ? { translate: `${held.dx}px ${held.dy}px` } : {});
  const floats = (sheet.charts ?? []).map((x, i) => {
    const drop = (to: string) => set({ ...sheet, charts: sheet.charts!.map((y, k) => (k === i ? { ...y, at: to } : y)) });
    const show = () => window.setTimeout(() => document.getElementById(`template-chart-${i}-form`)?.scrollIntoView({ block: 'nearest' }), 0);
    return (
      <div key={`c${i}`} data-chart={i} role="group" aria-roledescription="graphique" aria-label={`${x.title.trim() || `Graphique ${i + 1}`}, posé en ${x.at}`} tabIndex={0} className="template-float" style={{ ...spotOf(x.at), width: CHART_SIZES[x.size].width, height: chartLines(x.size) * ROW, ...shift(`c${i}`) }} onFocus={() => { setVisual(true); show(); setSpot([x.names, x.values].map(readZone).filter((z) => z !== null)); }} onBlur={() => setSpot([])} onKeyDown={nudge(x.at, drop)} onPointerDown={drag(`c${i}`, x.at, drop)}>
        {x.title.trim() && <strong>{x.title}</strong>}
        <ChartSketch form={x.form} />
        <span className="small">Exemple</span>
      </div>
    );
  });
  const setLogo = (next: SheetDesign['logo'], field?: string) => { const { logo: _was, ...rest } = sheet; set(next ? { ...rest, logo: next } : rest, field); };
  const shownLogo = sheet.logo;
  const reach = Math.max(lefts.at(-1)!, ...(sheet.charts ?? []).map((x) => spotOf(x.at).left + CHART_SIZES[x.size].width + 24));
  const depth = Math.max(HEAD_H + sheet.rows.length * ROW, ...(sheet.charts ?? []).map((x) => spotOf(x.at).top + chartLines(x.size) * ROW + 24));
  return (
    <div className="template-sheets" data-testid="template-sheets" inert={preparing} onDragOver={(e) => { if (taken(e)) { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; } }} onDropCapture={onDrop}>
      <Palette blocks={palette} />
      {logo.field}
      {logo.busy && <p className="small" role="status">Préparation de l’image…</p>}
      {logo.problem && <p className="banner banner-warning small" role="alert">{logo.problem}</p>}
      {said && <p className="banner banner-info small" role="status">{said}</p>}
      <div ref={grid} className="template-grid" style={{ ['--template-accent' as string]: `#${design.accent}`, ['--template-on-accent' as string]: `#${inkOn(design.accent)}`, ...designFonts(design.fonts) }}>
       <div className="template-sheet" style={{ width: reach, minHeight: depth }}>
        <table aria-label={sheet.name || name} style={{ width: lefts.at(-1) }}>
          <colgroup><col style={{ width: HEAD_W }} />{sheet.widths.map((w, k) => <col key={k} style={{ width: wide(w) }} />)}</colgroup>
          <thead>
            <tr>
              <th scope="col"><span className="sr-only">Ligne</span></th>
              {sheet.widths.map((_, k) => <th key={k} scope="col">{columnLetters(k)}</th>)}
            </tr>
          </thead>
          <tbody>
            {sheet.rows.map((row, i) => (
              <tr key={i} data-list-row={isListRow(row) || undefined}>
                <th scope="row">{i + 1}</th>
                {sheet.widths.map((_, k) => {
                  const x = row[k] ?? { text: '' };
                  return (
                    <td key={k} data-r={i} data-c={k} data-look={x.look} style={x.fill ? ({ '--cell': `#${x.fill}`, '--cell-ink': `#${inkOn(x.fill)}` } as CSSProperties) : undefined} data-filled={x.fill ? '' : undefined} data-spot={spot.some((z) => i + 1 >= z.r1 && i + 1 <= z.r2 && k >= z.c1 && k <= z.c2) || undefined} data-current={(i === r && k === c) || undefined}>
                      <SlotInput aria-label={`Case ${columnLetters(k)}${i + 1}`} value={x.text} maxLength={LIMITS.text} style={{ textAlign: x.align ?? 'left' }} onFocus={() => { setCell({ r: i, c: k }); setVisual(false); }} onPaste={(e) => {
                        const put = pasted(sheet, i, k, e.clipboardData.getData('text/plain'));
                        if (!put) return;
                        e.preventDefault();
                        set(put.sheet);
                        setCut(put.cut);
                      }} onChange={(e) => set(withCell(sheet, i, k, { ...x, text: e.target.value }), `${at}.${i}.${k}`)} onKeyDown={(e) => {
                        if ((e.key !== 'ArrowDown' && e.key !== 'ArrowUp' && e.key !== 'Enter') || e.nativeEvent.isComposing || e.altKey || e.ctrlKey || e.metaKey) return;
                        const next = e.currentTarget.closest('tbody')?.querySelectorAll('tr')[i + (e.key === 'ArrowUp' || (e.key === 'Enter' && e.shiftKey) ? -1 : 1)]?.querySelectorAll('input')[k];
                        e.preventDefault();
                        next?.focus();
                      }} />
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
        {floats}
        {shownLogo && (
          <div role="group" aria-roledescription="image" aria-label={`Logo, posé en ${shownLogo.at}`} tabIndex={0} className="template-float is-picture" style={{ ...spotOf(shownLogo.at), height: shownLogo.height, ...shift('logo') }} onKeyDown={nudge(shownLogo.at, (to) => setLogo({ ...shownLogo, at: to }))} onPointerDown={drag('logo', shownLogo.at, (to) => setLogo({ ...shownLogo, at: to }))}>
            <PictureShown picture={shownLogo} />
          </div>
        )}
       </div>
      </div>
      <div className="template-sheet-notes">
      {wrong.map((x) => <p key={x.cell} className="small template-warning" role="note">Case {x.cell} : {x.why}</p>)}
      {cut && <p className="small template-warning" role="status">Le tableau collé est trop grand pour cette feuille : la fin n’a pas été collée. Une feuille compte au plus {LIMITS.rows} lignes et {LIMITS.columns} colonnes.</p>}
      {isListRow(sheet.rows.at(-1)) && <p className="small muted" role="note">La dernière ligne se répète pour chaque élément de la liste.</p>}
      <MoreHelp lead="Une case qui commence par « = » calcule, par exemple =B6-C6." label="Voir les calculs possibles">
        <p>Opérations : <code>+</code> <code>-</code> <code>*</code> <code>/</code> <code>%</code> et les comparaisons. Fonctions : {Object.keys(CALC_NAMES).join(', ')}.</p>
        <p><code>=SI(C6&gt;B6;"Dépassé";"")</code> écrit un mot selon la valeur. <code>=NB.SI(D6:D6;"Terminé")</code> compte les lignes terminées.</p>
        <p>Dans la ligne d’une liste, le calcul se refait sur chaque ligne.</p>
      </MoreHelp>
      </div>
      <div className="template-tabs" role="group" aria-label="Feuilles du classeur">
        {design.sheets.map((s, i) => (
          <button key={i} type="button" className="btn btn-secondary btn-sm" aria-pressed={i === at} onClick={() => onCurrent(i)}>{s.name || `Feuille ${i + 1}`}</button>
        ))}
        <Button size="sm" variant="ghost" disabled={design.sheets.length >= LIMITS.sheets} onClick={() => { onChange(addSheet(design)); onCurrent(design.sheets.length); }}>Ajouter une feuille</Button>
      </div>
      <Settings title={`Case choisie : ${columnLetters(c)}${r + 1}`} testId="template-cell-settings">
        <Choose label="Aspect" value={chosen.look ?? ''} options={LOOKS} onChange={(v) => paint(false, looked(v as SheetLook | ''))} />
        <Choose label="Écriture" value={chosen.format ?? ''} options={[['', 'Ordinaire'], ...CALC_FORMATS.map((f) => [f, FORMATS[f]] as const)]} onChange={(v) => paint(false, ({ format: _was, ...x }) => (v ? { ...x, format: v as CalcFormat } : x))} />
        <Segments label="Place" value={chosen.align ?? ''} options={ALIGNS} onChange={(align) => paint(false, ({ align: _was, ...x }) => (align ? { ...x, align: align as 'center' | 'right' } : x))} />
        <Colors label="Fond" none="Aucun fond" other="Un autre fond" value={chosen.fill ?? null} options={FILLS} onChange={(fill) => paint(false, ({ fill: _was, ...x }) => (fill ? { ...x, fill } : x))} />
        <div className="template-row-actions">
          <MenuButton size="sm" label="Ligne" testId="template-row" entries={[
            { key: 'look', label: 'Donner cet aspect à toute la ligne', onSelect: () => paint(true, (x) => { const { look: _l, align: _a, fill: _f, ...own } = x; return { ...own, ...(chosen.look ? { look: chosen.look } : {}), ...(chosen.align ? { align: chosen.align } : {}), ...(chosen.fill ? { fill: chosen.fill } : {}) }; }) },
            { key: 'above', label: 'Ajouter une ligne au-dessus', separatorBefore: true, onSelect: () => set(rowAdded(sheet, r)), ...off(fullRows) },
            { key: 'below', label: 'Ajouter une ligne en dessous', onSelect: () => { set(rowAdded(sheet, r + 1)); setCell({ r: r + 1, c }); }, ...off(fullRows ?? (onList ? 'Rien ne suit la ligne d’une liste : elle se répète jusqu’en bas de la feuille.' : undefined)) },
            { key: 'up', label: 'Monter la ligne', onSelect: () => { set(rowMoved(sheet, r, -1)); setCell({ r: Math.max(0, r - 1), c }); }, ...off(r === 0 ? 'C’est la première ligne.' : onList ? 'La ligne d’une liste reste la dernière.' : undefined) },
            { key: 'down', label: 'Descendre la ligne', onSelect: () => { set(rowMoved(sheet, r, 1)); setCell({ r: r + 1, c }); }, ...off(r >= sheet.rows.length - 1 ? 'C’est la dernière ligne.' : isListRow(sheet.rows[r + 1]) ? 'La ligne d’une liste reste la dernière.' : undefined) },
            { key: 'remove', label: 'Supprimer la ligne', separatorBefore: true, onSelect: () => set(rowRemoved(sheet, r)), ...off(sheet.rows.length <= 1 ? 'Une feuille garde au moins une ligne.' : undefined) },
          ]} />
          <MenuButton size="sm" label="Colonne" testId="template-column" entries={[
            { key: 'left', label: 'Ajouter une colonne à gauche', onSelect: () => set(columnAdded(sheet, c)), ...off(fullColumns) },
            { key: 'right', label: 'Ajouter une colonne à droite', onSelect: () => { set(columnAdded(sheet, c + 1)); setCell({ r, c: c + 1 }); }, ...off(fullColumns) },
            { key: 'remove', label: 'Supprimer la colonne', separatorBefore: true, onSelect: () => set(columnRemoved(sheet, c)), ...off(sheet.widths.length <= 1 ? 'Une feuille garde au moins une colonne.' : undefined) },
          ]} />
          <MenuButton size="sm" label="Calcul" testId="template-calc" entries={COLUMN_CALCS.map(([name, label]) => ({ key: name, label, onSelect: () => typeof counted === 'string' && set(withCell(sheet, r, c, { ...chosen, text: `=${name}(${counted})` })), ...off(typeof counted === 'string' ? undefined : counted.why) }))} />
        </div>
        <Measure label={`Largeur de la colonne ${columnLetters(c)}`} unit="car." value={sheet.widths[c]!} min={4} max={120} onChange={(w) => set({ ...sheet, widths: sheet.widths.map((x, i) => (i === c ? Math.round(w) : x)) })} />
      </Settings>
      <SheetVisuals first={visual} sheet={sheet} at={at} onChange={set} onSpot={setSpot} />
      <Settings title="Feuille" testId="template-sheet-settings">
        <FormField label="Nom de la feuille" htmlFor="template-sheet-name">
          <input id="template-sheet-name" data-no-insert value={sheet.name} maxLength={31} onChange={(e) => set({ ...sheet, name: e.target.value }, `name${at}`)} onBlur={() => { const clean = sheetName(sheet.name, design.sheets.filter((_, i) => i !== at).map((s) => s.name), name); if (clean !== sheet.name) set({ ...sheet, name: clean }, `name${at}`); }} />
        </FormField>
        <Segments label="Impression" value={sheet.portrait ? 'up' : 'across'} options={[['up', 'Portrait'], ['across', 'Paysage']]} onChange={(v) => { const { portrait: _was, ...rest } = sheet; set(v === 'up' ? { ...rest, portrait: true } : rest); }} />
        {shownLogo && (
          <>
            <Measure label="Hauteur du logo" unit="px" value={shownLogo.height} min={16} max={400} onChange={(height) => setLogo({ ...shownLogo, height: Math.round(height) })} />
            <div className="template-row-actions">
              <Button size="sm" onClick={logo.pick}>Changer le logo</Button>
              <Button size="sm" onClick={() => setLogo(undefined)}>Retirer le logo</Button>
            </div>
          </>
        )}
        <Button size="sm" variant="ghost" disabled={lastSheet} onClick={() => { onChange({ ...design, sheets: design.sheets.filter((_, i) => i !== at) }); onCurrent(Math.max(0, at - 1)); }}>Supprimer la feuille</Button>
      </Settings>
      <Settings title="Tout le classeur" testId="template-book-settings">
        <Colors label="Couleur principale" value={design.accent} options={ACCENTS} other="Une autre couleur" onChange={(accent) => accent && onChange({ ...design, accent }, 'accent')} />
        <FontChoices fonts={design.fonts} usual="Calibri" onChange={(fonts) => onChange({ ...design, fonts })} />
        {charter}
      </Settings>
    </div>
  );
}
