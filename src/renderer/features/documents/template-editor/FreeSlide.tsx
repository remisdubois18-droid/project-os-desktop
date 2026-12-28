/**
 * Diapositive libre (D-693, D-756) : des blocs posés, déplacés et agrandis à la souris ou au clavier, sur une page aux proportions du
 * fichier. Un clic choisit un bloc, un second ouvre son texte ; un bloc se cale sur les marges, le milieu et ses voisins. Ses réglages
 * sont dans la zone de droite.
 */
import { useContext, useId, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import type { ListSourceOption, SourceOption } from '../../../../core/contracts/api/documents';
import { CHART_FORMS, FREE_GRID, FREE_MIN, FREE_SIZES, LINE_WIDTHS, TABLE_SIZES, TEMPLATE_DESIGN_LIMITS as LIMITS, type ChartForm, type FreeBlock } from '../../../../core/contracts/api/documents-template-editor';
import { blockChanged, blockRaised, blockRemoved, heldFrame, snapped, type FreeSlideDesign, type Snapped } from '../../../../core/documents/template-compose';
import { ACCENTS } from '../../../../core/documents/template-design';
import { linkedColumn, type ListChoice } from '../../../../core/documents/template-slots';
import { Button, FormField } from '../../../components/ui';
import { Choose, Colors, Measure, Segments, Settings } from './EditorZones';
import { BlockContent, blockLook, CHART_LABELS, LIGHT, points } from './FreeBlocks';
import { choiceOf, firstCategory, firstTimeline, FREE_LAYOUTS, freeLists, type FreeData } from './free-layouts';
import { PlacedData, SlotInput } from './SlotInput';
import './free-slide.css';

const NAMES: Readonly<Record<FreeBlock['kind'], string>> = { line: 'Trait', text: 'Texte', image: 'Image', table: 'Tableau', chart: 'Graphique', timeline: 'Frise' };
export const NO_METHOD = 'Choisissez d’abord, à gauche, la méthode des projets.';
const STEP = 10;
const HELP = 'free-slide-help';

type Edit = (next: FreeSlideDesign, field?: string) => void;
type EditBlock = (next: FreeBlock, field?: string) => void;

/** Réglages des données d'un graphique ou d'une frise : la liste, puis ses colonnes. */
function DataPicks({ block, edit, data }: { block: Extract<FreeBlock, { kind: 'chart' | 'timeline' }>; edit: EditBlock; data: FreeData }) {
  const placed = useContext(PlacedData);
  const now = linkedColumn(block.kind === 'chart' ? block.category : block.label, placed);
  const lists = freeLists(data.catalog);
  const list = lists.find((l) => l.typeKey === now?.list.typeKey);
  if (lists.length === 0) return <span className="small muted">{NO_METHOD}</span>;
  const filter = now?.list.filter ?? 'all';
  const sourceOf = (text: string | undefined) => (text ? linkedColumn(text, placed)?.source : undefined);
  const column = (l: ListSourceOption, source: string | undefined) => l.columns.find((c) => c.source === source);
  /** Relie de nouveau tout le bloc : sa liste, son choix de lignes et ses colonnes. */
  const set = (l: ListSourceOption, rows: ListChoice['filter'], first: SourceOption, wantedSecond: SourceOption | undefined, third?: SourceOption) => {
    // Une frise a toujours une date, même si la sienne a quitté la méthode.
    const second = wantedSecond ?? (block.kind === 'timeline' ? firstTimeline(l).date : undefined);
    const wanted = [first, second, third].filter((x) => x !== undefined);
    const row = data.link(choiceOf(l, rows, wanted));
    const of = (c: SourceOption | undefined) => (c ? row[wanted.indexOf(c)]! : undefined);
    if (block.kind === 'chart') {
      const { sum: _was, ...rest } = block;
      edit({ ...rest, category: of(first)!, ...(second ? { sum: of(second)! } : {}) });
    } else {
      const { detail: _was, ...rest } = block;
      edit({ ...rest, label: of(first)!, date: of(second)!, ...(third ? { detail: of(third)! } : {}) });
    }
  };
  const fresh = (l: ListSourceOption) => {
    if (block.kind === 'chart') return set(l, 'all', firstCategory(l), undefined);
    const t = firstTimeline(l);
    set(l, 'all', t.label, t.date, t.detail);
  };
  const options = (l: ListSourceOption) => l.columns.map((c) => [c.source, c.label] as const);
  const sources = block.kind === 'chart' ? [sourceOf(block.category), sourceOf(block.sum), undefined] : [sourceOf(block.label), sourceOf(block.date), sourceOf(block.detail)];
  const change = (at: 0 | 1 | 2, source: string) => {
    if (!list) return;
    const [a, b, c] = sources.map((s, i) => column(list, i === at ? source : s));
    set(list, filter, a ?? list.columns[0]!, b, c);
  };
  return (
    <>
      <Choose label="Liste" value={list?.typeKey ?? ''} options={[...(list ? [] : [['', 'À choisir'] as const]), ...lists.map((l) => [l.typeKey, l.label] as const)]} onChange={(key) => { const l = lists.find((x) => x.typeKey === key); if (l) fresh(l); }} />
      {list && (
        <>
          <Choose label="Éléments" value={filter} options={[['all', 'Tous'], ['open', 'Ouverts'], ['closed', 'Terminés']]} onChange={(v) => { const [a, b, c] = sources.map((s) => column(list, s)); set(list, v as ListChoice['filter'], a ?? list.columns[0]!, b, c); }} />
          {block.kind === 'chart' ? (
            <>
              <Choose label="Une part par" value={sources[0] ?? ''} options={options(list)} onChange={(v) => change(0, v)} />
              <Choose label="Mesure" value={sources[1] ?? ''} options={[['', 'Nombre d’éléments'], ...list.columns.filter((c) => c.measure).map((c) => [c.source, `Total : ${c.label}`] as const)]} onChange={(v) => change(1, v)} />
            </>
          ) : (
            <>
              <Choose label="Nom" value={sources[0] ?? ''} options={options(list)} onChange={(v) => change(0, v)} />
              <Choose label="Date" value={sources[1] ?? ''} options={options(list)} onChange={(v) => change(1, v)} />
              <Choose label="Sous le nom" value={sources[2] ?? ''} options={[['', 'Rien'], ...options(list)]} onChange={(v) => change(2, v)} />
            </>
          )}
        </>
      )}
    </>
  );
}

/** Couleurs proposées pour un texte, un fond ou un trait ; la principale suit la charte. */
const TINTS = (accent: string): { value: string; label: string }[] => [{ value: accent, label: 'Couleur principale' }, ...ACCENTS.filter((a) => a.value !== accent), { value: 'C2620A', label: 'Orange' }, { value: 'B42318', label: 'Rouge' }];
/** La couleur principale se garde par son nom : elle change alors avec elle. */
const shownTint = (t: string | undefined, accent: string): string | null => (t === undefined ? null : t === 'accent' ? accent : t === 'light' ? LIGHT : t);
const keptTint = (value: string | null, accent: string): string | undefined => (value === null ? undefined : value === accent ? 'accent' : value === LIGHT ? 'light' : value);

function TextTools({ block, edit, accent }: { block: Extract<FreeBlock, { kind: 'text' }>; edit: EditBlock; accent: string }) {
  const { align, valign, color, fill, bold, italic, bullets, shape, ...rest } = block;
  const now = { align, valign, color, fill, bold, italic, bullets, shape };
  /** Un réglage ordinaire ne s'écrit pas : la composition reste la même qu'avant de l'avoir touché. */
  const set = (more: { [K in keyof typeof now]?: (typeof now)[K] | undefined }) => edit({ ...rest, ...Object.fromEntries(Object.entries({ ...now, ...more }).filter(([, v]) => v)) } as FreeBlock);
  return (
    <>
      <Choose label="Taille" value={String(block.size)} options={FREE_SIZES.map((x) => [String(x), String(x)] as const)} onChange={(v) => edit({ ...block, size: Number(v) as (typeof FREE_SIZES)[number] })} />
      <div className="template-row-actions">
        <Button size="sm" aria-pressed={!!bold} onClick={() => set({ bold: !bold })}>Gras</Button>
        <Button size="sm" aria-pressed={!!italic} onClick={() => set({ italic: !italic })}>Italique</Button>
        <Button size="sm" aria-pressed={!!bullets} onClick={() => set({ bullets: !bullets })}>Puces</Button>
      </div>
      <Segments label="Place" value={align ?? ''} options={[['', 'Gauche'], ['center', 'Centre'], ['right', 'Droite']]} onChange={(v) => set({ align: (v || undefined) as typeof align })} />
      <Segments label="Hauteur du texte" value={valign ?? ''} options={[['', 'Haut'], ['middle', 'Milieu'], ['bottom', 'Bas']]} onChange={(v) => set({ valign: (v || undefined) as typeof valign })} />
      <Colors label="Couleur du texte" none="Noir ou blanc, selon le fond" other="Une autre couleur" value={shownTint(color, accent)} options={TINTS(accent)} onChange={(v) => set({ color: keptTint(v, accent) })} />
      <Colors label="Fond" none="Aucun fond" other="Un autre fond" value={shownTint(fill, accent)} options={[{ value: LIGHT, label: 'Clair' }, ...TINTS(accent)]} onChange={(v) => set({ fill: keptTint(v, accent) })} />
      <Choose label="Contour" value={shape ?? ''} options={[['', 'Rectangle'], ['round', 'Coins arrondis'], ['ellipse', 'Ovale'], ['arrow', 'Flèche']]} onChange={(v) => set({ shape: (v || undefined) as typeof shape })} />
    </>
  );
}

function TableTools({ block, edit }: { block: Extract<FreeBlock, { kind: 'table' }>; edit: EditBlock }) {
  const n = block.columns.length;
  const { widths: _w, ...even } = block;
  const widths = block.widths ?? block.columns.map(() => 100 / n);
  const setWidth = (k: number, value: number) => {
    const others = 100 - widths[k]!;
    const next = widths.map((w, i) => (i === k ? value : others > 0 ? (w * (100 - value)) / others : (100 - value) / (n - 1)));
    if (next.every((w) => w >= 5)) edit({ ...block, widths: next.map((w) => Math.round(w * 100) / 100) });
  };
  return (
    <>
      <Choose label="Taille" value={String(block.size ?? 14)} options={TABLE_SIZES.map((x) => [String(x), String(x)] as const)} onChange={(v) => { const { size: _was, ...rest } = block; const size = Number(v) as (typeof TABLE_SIZES)[number]; edit(size === 14 ? rest : { ...rest, size }); }} />
      <div className="template-row-actions">
        <Button size="sm" disabled={block.rows.length >= LIMITS.tableRows} onClick={() => edit({ ...block, rows: [...block.rows, Array.from({ length: n }, () => '')] })}>Ajouter une ligne</Button>
        <Button size="sm" disabled={block.rows.length <= 1} onClick={() => edit({ ...block, rows: block.rows.slice(0, -1) })}>Retirer la dernière ligne</Button>
        <Button size="sm" disabled={n >= LIMITS.tableColumns} onClick={() => edit({ ...even, columns: [...block.columns, ''], rows: block.rows.map((r) => [...r, '']) })}>Ajouter une colonne</Button>
        <Button size="sm" disabled={n <= 1} onClick={() => edit({ ...even, columns: block.columns.slice(0, -1), rows: block.rows.map((r) => r.slice(0, -1)) })}>Retirer la dernière colonne</Button>
      </div>
      {n > 1 && widths.map((w, k) => <Measure key={k} label={`Largeur de la colonne ${k + 1}`} unit="%" value={Math.round(w)} min={5} max={100 - 5 * (n - 1)} onChange={(v) => setWidth(k, v)} />)}
      {block.widths && <Button size="sm" variant="ghost" onClick={() => edit(even)}>Colonnes égales</Button>}
    </>
  );
}

/** Réglages du bloc choisi. */
function BlockTools({ block, edit, data, accent, onPicture }: { block: FreeBlock; edit: EditBlock; data: FreeData; accent: string; onPicture: () => void }) {
  const alt = useId();
  const title = useId();
  if (block.kind === 'text') return <TextTools block={block} edit={edit} accent={accent} />;
  if (block.kind === 'table') return <TableTools block={block} edit={edit} />;
  if (block.kind === 'line') {
    const { arrow, color: _color, ...rest } = block;
    const color = (v: string | null) => { const kept = keptTint(v, accent); return edit({ ...rest, ...(arrow ? { arrow } : {}), ...(kept ? { color: kept } : {}) }); };
    return (
      <>
        <Choose label="Épaisseur" value={String(block.width)} options={LINE_WIDTHS.map((x) => [String(x), x === 1 ? 'Fine' : x === 2 ? 'Moyenne' : x === 4 ? 'Épaisse' : 'Très épaisse'] as const)} onChange={(v) => edit({ ...block, width: Number(v) as (typeof LINE_WIDTHS)[number] })} />
        <Segments label="Bout" value={arrow ? 'arrow' : ''} options={[['', 'Droit'], ['arrow', 'Flèche']]} onChange={(v) => { const { arrow: _was, ...line } = block; edit(v ? { ...line, arrow: true } : line); }} />
        <Colors label="Couleur du trait" none="Couleur ordinaire" other="Une autre couleur" value={shownTint(block.color, accent)} options={TINTS(accent)} onChange={color} />
      </>
    );
  }
  if (block.kind === 'image') {
    return (
      <>
        <Button size="sm" onClick={onPicture}>{block.picture ? 'Changer l’image' : 'Choisir une image'}</Button>
        {block.picture && (
          <FormField label="Description" htmlFor={alt}>
            <input id={alt} data-no-insert type="text" value={block.picture.alt} maxLength={LIMITS.text} placeholder="Ce qu’elle montre, pour qui ne la voit pas" onChange={(e) => edit({ ...block, picture: { ...block.picture!, alt: e.target.value } }, 'alt')} />
          </FormField>
        )}
      </>
    );
  }
  return (
    <>
      {block.kind === 'chart' && (
        <>
          <FormField label="Titre du graphique" htmlFor={title}>
            <SlotInput id={title} value={block.title} maxLength={LIMITS.text} onChange={(e) => edit({ ...block, title: e.target.value }, 'title')} />
          </FormField>
          <Choose label="Forme" value={block.form} options={CHART_FORMS.map((f) => [f, CHART_LABELS[f]] as const)} onChange={(v) => edit({ ...block, form: v as ChartForm })} />
        </>
      )}
      <DataPicks block={block} edit={edit} data={data} />
    </>
  );
}

/** Une unité de la grille, en centimètres dans PowerPoint. */
const CM = 33.867 / FREE_GRID.width;
const cm = (units: number) => Math.round(units * CM * 10) / 10;

function PlaceTools({ block, edit, children }: { block: FreeBlock; edit: EditBlock; children: ReactNode }) {
  const set = (key: 'x' | 'y' | 'w' | 'h') => (v: number) => edit({ ...block, [key]: Math.round(v / CM) });
  return (
    <Settings title="Place sur la diapositive" first testId="free-place">
      <Measure label="Largeur" unit="cm" step={0.1} value={cm(block.w)} min={cm(FREE_MIN.w)} max={cm(FREE_GRID.width - block.x)} onChange={set('w')} />
      {block.kind !== 'table' && <Measure label="Hauteur" unit="cm" step={0.1} value={cm(block.h)} min={cm(FREE_MIN.h)} max={cm(FREE_GRID.height - block.y)} onChange={set('h')} />}
      <Measure label="Depuis la gauche" unit="cm" step={0.1} value={cm(block.x)} min={0} max={cm(FREE_GRID.width - block.w)} onChange={set('x')} />
      <Measure label="Depuis le haut" unit="cm" step={0.1} value={cm(block.y)} min={0} max={cm(FREE_GRID.height - block.h)} onChange={set('y')} />
      {children}
    </Settings>
  );
}

export const percent = (value: number, whole: number) => `${(value / whole) * 100}%`;
export const place = (f: Pick<FreeBlock, 'x' | 'y' | 'w' | 'h'>) => ({ left: percent(f.x, FREE_GRID.width), top: percent(f.y, FREE_GRID.height), width: percent(f.w, FREE_GRID.width), height: percent(f.h, FREE_GRID.height) });

/** Bloc choisi dans une diapositive ; `writing` : son texte est ouvert. */
export interface ChosenBlock {
  at: number | null;
  writing: boolean;
}
const CORNERS = [['nw', -1, -1], ['ne', 1, -1], ['sw', -1, 1], ['se', 1, 1]] as const;

export function FreeSlide({ slide, edit, data, accent, chosen, onChoose, onAdd, onPicture, children }: {
  slide: FreeSlideDesign;
  edit: Edit;
  data: FreeData;
  accent: string;
  chosen: ChosenBlock;
  onChoose: (next: ChosenBlock) => void;
  onAdd: (block: FreeBlock) => void;
  /** Choix de l'image d'un bloc. */
  onPicture: (at: number) => void;
  /** Logo et pied de page. */
  children?: ReactNode;
}) {
  const { at, writing } = chosen;
  const canvas = useRef<HTMLDivElement>(null);
  const [drag, setDrag] = useState<(Snapped & { at: number }) | null>(null);
  const grip = useRef<{ at: number; resize: (typeof CORNERS)[number] | null; x: number; y: number; unit: number; again: boolean; moved: boolean } | null>(null);
  const block = at === null ? undefined : slide.blocks[at];
  const { blocks } = slide;

  const blockAt = (i: number) => canvas.current?.querySelectorAll<HTMLElement>('[data-free-block]')[i];
  const focus = (i: number) => window.setTimeout(() => blockAt(i)?.focus({ preventScroll: true }), 0);
  const choose = (i: number | null, write = false) => onChoose({ at: i, writing: write });
  /** Ouvre le texte tout de suite : la première lettre tapée ne se perd pas. */
  const write = (i: number) => {
    flushSync(() => choose(i, true));
    blockAt(i)?.querySelector<HTMLElement>('textarea, input')?.focus({ preventScroll: true });
  };
  const editAt = (i: number): EditBlock => (next, field) => edit(blockChanged(slide, i, next), field && `${i}:${field}`);
  const remove = (i: number) => {
    edit(blockRemoved(slide, i));
    choose(null);
    window.setTimeout(() => canvas.current?.focus({ preventScroll: true }), 0);
  };
  const down = (i: number, resize: (typeof CORNERS)[number] | null) => (e: PointerEvent<HTMLElement>) => {
    if (e.button !== 0 || (writing && at === i && !resize)) return;
    e.stopPropagation();
    const width = canvas.current?.getBoundingClientRect().width || 1;
    grip.current = { at: i, resize, x: e.clientX, y: e.clientY, unit: FREE_GRID.width / width, again: at === i, moved: false };
    e.currentTarget.setPointerCapture(e.pointerId);
    if (at !== i) choose(i);
  };
  const moveTo = (e: PointerEvent<HTMLElement>) => {
    const g = grip.current;
    const b = g && blocks[g.at];
    if (!g || !b) return;
    const [dx, dy] = [(e.clientX - g.x) * g.unit, (e.clientY - g.y) * g.unit];
    if (!g.moved && Math.hypot(e.clientX - g.x, e.clientY - g.y) < 4) return;
    g.moved = true;
    if (g.resize && (g.resize[1] < 0 || g.resize[2] < 0)) {
      // Un bord gauche ou haut bouge : le bord d'en face reste en place.
      const [, h, v] = g.resize;
      const w = Math.max(FREE_MIN.w, Math.min(b.w + h * dx, h < 0 ? b.x + b.w : FREE_GRID.width - b.x));
      const tall = b.kind === 'table' ? b.h : Math.max(FREE_MIN.h, Math.min(b.h + v * dy, v < 0 ? b.y + b.h : FREE_GRID.height - b.y));
      setDrag({ frame: heldFrame({ x: h < 0 ? b.x + b.w - w : b.x, y: v < 0 ? b.y + b.h - tall : b.y, w, h: tall }), guides: { x: [], y: [] }, at: g.at });
      return;
    }
    const frame = heldFrame(g.resize ? { ...b, w: Math.min(b.w + dx, FREE_GRID.width - b.x), h: b.kind === 'table' ? b.h : Math.min(b.h + dy, FREE_GRID.height - b.y) } : { x: b.x + dx, y: b.y + dy, w: b.w, h: b.h });
    const next = e.altKey ? { frame, guides: { x: [], y: [] } } : snapped(frame, blocks.filter((_, i) => i !== g.at), !!g.resize);
    setDrag({ ...next, at: g.at });
  };
  const up = () => {
    const g = grip.current;
    grip.current = null;
    const b = g && blocks[g.at];
    if (g && b && drag) editAt(g.at)({ ...b, ...drag.frame });
    else if (g && b && !g.resize && !g.moved && g.again && (b.kind === 'text' || b.kind === 'table')) write(g.at);
    setDrag(null);
  };
  const cancel = () => {
    grip.current = null;
    setDrag(null);
  };

  const onKey = (i: number) => (e: KeyboardEvent<HTMLElement>) => {
    const b = blocks[i]!;
    if (e.nativeEvent.isComposing) return;
    if (writing && at === i) {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      choose(i);
      focus(i);
      return;
    }
    if (e.ctrlKey || e.metaKey) return;
    const by = ({ ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] } as Record<string, [number, number]>)[e.key];
    if (by) {
      const [dx, dy] = [by[0] * (e.altKey ? 1 : STEP), by[1] * (e.altKey ? 1 : STEP)];
      editAt(i)({ ...b, ...(e.shiftKey ? { w: Math.min(b.w + dx, FREE_GRID.width - b.x), h: Math.min(b.h + dy, FREE_GRID.height - b.y) } : { x: b.x + dx, y: b.y + dy }) }, 'place');
    } else if (e.key === 'Delete' || e.key === 'Backspace') remove(i);
    else if (e.key === 'Enter' && (b.kind === 'text' || b.kind === 'table')) write(i);
    else if (e.key === 'Escape') choose(null);
    else return;
    e.preventDefault();
  };

  const noData = freeLists(data.catalog).length === 0 ? NO_METHOD : undefined;
  return (
    <div className="free-slide" data-testid="free-slide">
      <div ref={canvas} className="template-slide free-canvas" data-kind="free" data-back={slide.back} role="group" aria-label="Diapositive libre" tabIndex={-1} onPointerDown={(e) => {
        if (!(e.target as HTMLElement).closest('[data-free-block], input, button')) choose(null);
      }}>
        <div className="free-title" style={{ fontSize: points(28) }}>
          <SlotInput className="template-slide-title" aria-label="Titre de la diapositive" placeholder="Titre" value={slide.title} maxLength={LIMITS.text} onChange={(e) => edit({ ...slide, title: e.target.value }, 't')} />
        </div>
        {blocks.length === 0 && (
          <div className="free-start">
            <p>Partez d’une disposition, ou glissez vos blocs depuis la gauche.</p>
            <div className="free-layouts">
              {FREE_LAYOUTS.map((l) => (
                <button key={l.key} type="button" disabled={l.data && !!noData} title={l.data ? noData : undefined} onClick={() => edit({ ...slide, blocks: l.blocks(data).filter((b) => b !== null) })}>
                  <strong>{l.label}</strong>
                  <span className="small">{l.hint}</span>
                </button>
              ))}
            </div>
            {noData && <p className="small">{NO_METHOD}</p>}
          </div>
        )}
        {blocks.map((b, i) => {
          const shown = drag?.at === i ? { ...b, ...drag.frame } : b;
          const own = at === i;
          return (
            <div key={i} data-free-block={b.kind} data-selected={own || undefined} data-writing={(own && writing) || undefined} role="group" aria-roledescription="bloc" aria-label={`${NAMES[b.kind]}, bloc ${i + 1} sur ${blocks.length}`} aria-describedby={HELP} tabIndex={0} style={{ ...place(shown), ...blockLook(b, slide.back) }} onFocus={(e) => e.target === e.currentTarget && !own && choose(i)} onKeyDown={onKey(i)} onPointerDown={down(i, null)} onPointerMove={moveTo} onPointerUp={up} onPointerCancel={cancel}>
              <div className="free-content" inert={!(own && writing)}>
                <BlockContent block={b} edit={own && writing ? editAt(i) : undefined} />
              </div>
              {own && CORNERS.map((c) => <span key={c[0]} className={`free-corner is-${c[0]}`} data-testid={c[0] === 'se' ? 'free-corner' : undefined} onPointerDown={down(i, c)} onPointerMove={moveTo} onPointerUp={up} onPointerCancel={cancel} />)}
            </div>
          );
        })}
        {drag?.guides.x.map((x) => <span key={`x${x}`} className="free-guide" style={{ left: percent(x, FREE_GRID.width), top: 0, bottom: 0 }} />)}
        {drag?.guides.y.map((y) => <span key={`y${y}`} className="free-guide" style={{ top: percent(y, FREE_GRID.height), left: 0, right: 0 }} />)}
        {children}
      </div>
      <p id={HELP} className="small muted free-help">Glissez un bloc pour le déplacer, un coin pour l’agrandir ; un second clic ouvre son texte. Au clavier : flèches, Maj et flèches, Entrée pour écrire, Suppr pour le retirer.</p>
      {block && at !== null && (
        <>
          <Settings key={at} title={`${NAMES[block.kind]} : réglages`} first chosen={`bloc-${at}`} testId="free-block-settings">
            <BlockTools block={block} edit={editAt(at)} data={data} accent={accent} onPicture={() => onPicture(at)} />
          </Settings>
          <PlaceTools key={`place${at}`} block={block} edit={editAt(at)}>
            <div className="template-row-actions">
              <Button size="sm" disabled={at === blocks.length - 1} onClick={() => { edit(blockRaised(slide, at, 1)); choose(Math.min(at + 1, blocks.length - 1)); }}>Passer devant</Button>
              <Button size="sm" disabled={at === 0} onClick={() => { edit(blockRaised(slide, at, -1)); choose(Math.max(at - 1, 0)); }}>Passer derrière</Button>
              <Button size="sm" disabled={blocks.length >= LIMITS.blocks} onClick={() => onAdd(structuredClone(block))}>Dupliquer le bloc</Button>
              <Button size="sm" onClick={() => remove(at)}>Supprimer le bloc</Button>
            </div>
          </PlaceTools>
        </>
      )}
    </div>
  );
}
