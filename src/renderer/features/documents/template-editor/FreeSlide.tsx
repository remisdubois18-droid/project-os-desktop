/**
 * Diapositive libre (D-693) : des blocs posés, déplacés et agrandis à la souris ou au clavier, sur une page aux proportions du fichier.
 * Un clic choisit un bloc, un second ouvre son texte ; un bloc se cale sur les marges, le milieu et ses voisins.
 */
import { useContext, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import type { ListSourceOption, SourceOption } from '../../../../core/contracts/api/documents';
import { CHART_FORMS, FREE_GRID, FREE_SIZES, TEMPLATE_DESIGN_LIMITS as LIMITS, type ChartForm, type FreeBlock } from '../../../../core/contracts/api/documents-template-editor';
import { blockChanged, blockRaised, blockRemoved, freeTableHeight, heldFrame, snapped, withBlock, type FreeSlideDesign, type Snapped } from '../../../../core/documents/template-compose';
import { linkedColumn, type ListChoice } from '../../../../core/documents/template-slots';
import { MenuButton } from '../../../components/Menu';
import { Button } from '../../../components/ui';
import { BlockContent, points } from './FreeBlocks';
import { DiagramPick } from './DiagramPick';
import { choiceOf, firstCategory, firstTimeline, FREE_LAYOUTS, freeLists, newChart, newText, newTimeline, type FreeData } from './free-layouts';
import { usePictureChoice } from './SlidePicture';
import { PlacedData, SlotInput } from './SlotInput';
import './free-slide.css';

const NAMES: Readonly<Record<FreeBlock['kind'], string>> = { text: 'Texte', image: 'Image', table: 'Tableau', chart: 'Graphique', timeline: 'Frise' };
const FORMS: Readonly<Record<ChartForm, string>> = { column: 'Colonnes', bar: 'Barres', line: 'Courbe', pie: 'Secteurs' };
const NO_METHOD = 'Choisissez d’abord, à droite, la méthode des projets.';
const STEP = 10;
const HELP = 'free-slide-help';

type Edit = (next: FreeSlideDesign, field?: string) => void;
type EditBlock = (next: FreeBlock, field?: string) => void;

function Pick({ label, value, options, onChange }: { label: string; value: string; options: readonly (readonly [string, string])[]; onChange: (value: string) => void }) {
  return (
    <label className="free-pick">
      <span className="small">{label}</span>
      <select value={value} onChange={(e) => onChange(e.target.value)}>
        {options.map(([v, text]) => <option key={v} value={v}>{text}</option>)}
      </select>
    </label>
  );
}
function Toggle({ on, onChange, children }: { on: boolean; onChange: (on: boolean) => void; children: ReactNode }) {
  return <Button size="sm" aria-pressed={on} onClick={() => onChange(!on)}>{children}</Button>;
}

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
      <Pick label="Liste" value={list?.typeKey ?? ''} options={[...(list ? [] : [['', 'À choisir'] as const]), ...lists.map((l) => [l.typeKey, l.label] as const)]} onChange={(key) => { const l = lists.find((x) => x.typeKey === key); if (l) fresh(l); }} />
      {list && (
        <>
          <Pick label="Éléments" value={filter} options={[['all', 'Tous'], ['open', 'Ouverts'], ['closed', 'Terminés']]} onChange={(v) => { const [a, b, c] = sources.map((s) => column(list, s)); set(list, v as ListChoice['filter'], a ?? list.columns[0]!, b, c); }} />
          {block.kind === 'chart' ? (
            <>
              <Pick label="Une part par" value={sources[0] ?? ''} options={options(list)} onChange={(v) => change(0, v)} />
              <Pick label="Mesure" value={sources[1] ?? ''} options={[['', 'Nombre d’éléments'], ...list.columns.filter((c) => c.measure).map((c) => [c.source, `Total : ${c.label}`] as const)]} onChange={(v) => change(1, v)} />
            </>
          ) : (
            <>
              <Pick label="Nom" value={sources[0] ?? ''} options={options(list)} onChange={(v) => change(0, v)} />
              <Pick label="Date" value={sources[1] ?? ''} options={options(list)} onChange={(v) => change(1, v)} />
              <Pick label="Sous le nom" value={sources[2] ?? ''} options={[['', 'Rien'], ...options(list)]} onChange={(v) => change(2, v)} />
            </>
          )}
        </>
      )}
    </>
  );
}

/** Réglages du bloc choisi. */
function BlockTools({ block, edit, data, onPicture }: { block: FreeBlock; edit: EditBlock; data: FreeData; onPicture: () => void }) {
  if (block.kind === 'text') {
    const { align, color, fill, bold, bullets, ...rest } = block;
    const now = { align, color, fill, bold, bullets };
    /** Un réglage ordinaire ne s'écrit pas : la composition reste la même qu'avant de l'avoir touché. */
    const set = (more: { [K in keyof typeof now]?: (typeof now)[K] }) => edit({ ...rest, ...Object.fromEntries(Object.entries({ ...now, ...more }).filter(([, v]) => v)) } as FreeBlock);
    return (
      <>
        <Pick label="Taille" value={String(block.size)} options={FREE_SIZES.map((s) => [String(s), String(s)])} onChange={(v) => edit({ ...block, size: Number(v) as (typeof FREE_SIZES)[number] })} />
        <Pick label="Alignement" value={align ?? ''} options={[['', 'À gauche'], ['center', 'Au centre'], ['right', 'À droite']]} onChange={(v) => set({ align: v as typeof align })} />
        <Pick label="Texte" value={color ?? ''} options={[['', 'Noir'], ['accent', 'Couleur principale']]} onChange={(v) => set({ color: v as typeof color })} />
        <Pick label="Fond" value={fill ?? ''} options={[['', 'Aucun'], ['light', 'Clair'], ['accent', 'Couleur principale']]} onChange={(v) => set({ fill: v as typeof fill })} />
        <Toggle on={!!bold} onChange={(v) => set({ bold: v })}>Gras</Toggle>
        <Toggle on={!!bullets} onChange={(v) => set({ bullets: v })}>Puces</Toggle>
      </>
    );
  }
  if (block.kind === 'image') {
    return (
      <>
        <Button size="sm" onClick={onPicture}>{block.picture ? 'Changer l’image' : 'Choisir une image'}</Button>
        {block.picture && (
          <label className="free-pick free-pick-wide">
            <span className="small">Description</span>
            <input data-no-insert type="text" value={block.picture.alt} maxLength={LIMITS.text} placeholder="Ce qu’elle montre, pour qui ne la voit pas" onChange={(e) => edit({ ...block, picture: { ...block.picture!, alt: e.target.value } }, 'alt')} />
          </label>
        )}
      </>
    );
  }
  if (block.kind === 'table') {
    const n = block.columns.length;
    return (
      <>
        <Button size="sm" disabled={block.rows.length >= LIMITS.tableRows} onClick={() => edit({ ...block, rows: [...block.rows, Array.from({ length: n }, () => '')] })}>Ajouter une ligne</Button>
        <Button size="sm" variant="ghost" disabled={block.rows.length <= 1} onClick={() => edit({ ...block, rows: block.rows.slice(0, -1) })}>Retirer la dernière ligne</Button>
        <Button size="sm" disabled={n >= LIMITS.tableColumns} onClick={() => edit({ ...block, columns: [...block.columns, ''], rows: block.rows.map((r) => [...r, '']) })}>Ajouter une colonne</Button>
        <Button size="sm" variant="ghost" disabled={n <= 1} onClick={() => edit({ ...block, columns: block.columns.slice(0, -1), rows: block.rows.map((r) => r.slice(0, -1)) })}>Retirer la dernière colonne</Button>
      </>
    );
  }
  return (
    <>
      {block.kind === 'chart' && (
        <>
          <Pick label="Forme" value={block.form} options={CHART_FORMS.map((f) => [f, FORMS[f]])} onChange={(v) => edit({ ...block, form: v as ChartForm })} />
          <label className="free-pick free-pick-wide">
            <span className="small">Titre du graphique</span>
            <SlotInput value={block.title} maxLength={LIMITS.text} onChange={(e) => edit({ ...block, title: e.target.value }, 'title')} />
          </label>
        </>
      )}
      <DataPicks block={block} edit={edit} data={data} />
    </>
  );
}

const percent = (value: number, whole: number) => `${(value / whole) * 100}%`;
const place = (f: Pick<FreeBlock, 'x' | 'y' | 'w' | 'h'>) => ({ left: percent(f.x, FREE_GRID.width), top: percent(f.y, FREE_GRID.height), width: percent(f.w, FREE_GRID.width), height: percent(f.h, FREE_GRID.height) });

export function FreeSlide({ slide, edit, data, children }: { slide: FreeSlideDesign; edit: Edit; data: FreeData; /** Logo et pied de page. */ children?: ReactNode }) {
  const [at, setAt] = useState<number | null>(null);
  const [writing, setWriting] = useState(false);
  const [picking, setPicking] = useState(false);
  const canvas = useRef<HTMLDivElement>(null);
  const [drag, setDrag] = useState<(Snapped & { at: number }) | null>(null);
  const grip = useRef<{ at: number; resize: boolean; x: number; y: number; unit: number; again: boolean; moved: boolean } | null>(null);
  const block = at === null ? undefined : slide.blocks[at];
  const { blocks } = slide;
  const full = blocks.length >= LIMITS.blocks ? `Une diapositive libre compte au plus ${LIMITS.blocks} blocs.` : undefined;

  const blockAt = (i: number) => canvas.current?.querySelectorAll<HTMLElement>('[data-free-block]')[i];
  const focus = (i: number) => window.setTimeout(() => blockAt(i)?.focus({ preventScroll: true }), 0);
  const choose = (i: number | null, write = false) => {
    setAt(i);
    setWriting(write);
  };
  /** Ouvre le texte tout de suite : la première lettre tapée ne se perd pas. */
  const write = (i: number) => {
    flushSync(() => choose(i, true));
    blockAt(i)?.querySelector<HTMLElement>('textarea, input')?.focus({ preventScroll: true });
  };
  const editAt = (i: number): EditBlock => (next, field) => edit(blockChanged(slide, i, next), field && `${i}:${field}`);
  const add = (made: FreeBlock | null) => {
    if (!made) return;
    edit(withBlock(slide, made));
    choose(blocks.length);
    focus(blocks.length);
  };
  const remove = (i: number) => {
    edit(blockRemoved(slide, i));
    choose(null);
    window.setTimeout(() => canvas.current?.focus({ preventScroll: true }), 0);
  };
  /** Bloc qui attend l'image choisie ; `null` : un bloc neuf la prendra. */
  const waiting = useRef<{ at: number | null; alt: string }>({ at: null, alt: '' });
  const picture = usePictureChoice('Image du bloc', (id) => {
    const { at: target, alt } = waiting.current;
    const known = target === null ? undefined : blocks[target];
    if (target !== null && known?.kind === 'image') editAt(target)({ ...known, picture: { id, alt: known.picture?.alt ?? alt } });
    else if (!full) add({ kind: 'image', x: 120, y: 200, w: 560, h: 420, picture: { id, alt } });
  });
  const pickFor = (target: number | null) => {
    waiting.current = { at: target, alt: '' };
    picture.pick();
  };

  const down = (i: number, resize: boolean) => (e: PointerEvent<HTMLElement>) => {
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
    const frame = heldFrame(g.resize ? { ...b, w: Math.min(b.w + dx, FREE_GRID.width - b.x), h: b.kind === 'table' ? b.h : Math.min(b.h + dy, FREE_GRID.height - b.y) } : { x: b.x + dx, y: b.y + dy, w: b.w, h: b.h });
    const next = e.altKey ? { frame, guides: { x: [], y: [] } } : snapped(frame, blocks.filter((_, i) => i !== g.at), g.resize);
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
      setWriting(false);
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
  const off = (why: string | undefined) => (why ? { disabled: why } : {});
  const entries = [
    { key: 'text', label: 'Texte', onSelect: () => add(newText({ x: 120, y: 200, w: 640, h: 160 })), ...off(full) },
    { key: 'image', label: 'Image…', onSelect: () => pickFor(null), ...off(full) },
    { key: 'table', label: 'Tableau', onSelect: () => add({ kind: 'table', x: 120, y: 200, w: 900, h: freeTableHeight(2), columns: ['', '', ''], rows: [['', '', ''], ['', '', '']] }), ...off(full) },
    { key: 'chart', label: 'Graphique du projet', onSelect: () => add(newChart({ x: 120, y: 200, w: 760, h: 480 }, data)), separatorBefore: true, ...off(full ?? noData) },
    { key: 'timeline', label: 'Frise des étapes', onSelect: () => add(newTimeline({ x: 60, y: 300, w: 1480, h: 280 }, data)), ...off(full ?? noData) },
    { key: 'diagram', label: 'Schéma…', onSelect: () => setPicking(true), ...off(full) },
  ];
  return (
    <div className="free-slide" data-testid="free-slide">
      <div className="template-tools">
        <MenuButton size="sm" label="Ajouter un bloc" testId="free-add" entries={entries} />
      </div>
      {picture.field}
      {picture.busy && <p className="small" role="status">Préparation de l’image…</p>}
      {picture.problem && <p className="banner banner-warning small" role="alert">{picture.problem}</p>}
      <div ref={canvas} className="template-slide free-canvas" data-kind="free" role="group" aria-label="Diapositive libre" tabIndex={-1} onPointerDown={(e) => {
        if (!(e.target as HTMLElement).closest('[data-free-block], input, button')) choose(null);
      }} onDragOver={(e) => e.dataTransfer.types.includes('Files') && e.preventDefault()} onDrop={(e) => {
        const file = [...e.dataTransfer.files].find((f) => f.type.startsWith('image/'));
        e.preventDefault();
        if (!file) return;
        waiting.current = { at: null, alt: '' };
        picture.take(file);
      }}>
        <div className="free-title" style={{ fontSize: points(28) }}>
          <SlotInput className="template-slide-title" aria-label="Titre de la diapositive" placeholder="Titre" value={slide.title} maxLength={LIMITS.text} onChange={(e) => edit({ ...slide, title: e.target.value }, 't')} />
        </div>
        {blocks.length === 0 && (
          <div className="free-start">
            <p>Partez d’une disposition, ou ajoutez vos blocs un à un.</p>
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
            <div key={i} data-free-block={b.kind} data-fill={b.kind === 'text' ? b.fill : undefined} data-color={b.kind === 'text' ? b.color : undefined} data-selected={own || undefined} data-writing={(own && writing) || undefined} role="group" aria-roledescription="bloc" aria-label={`${NAMES[b.kind]}, bloc ${i + 1} sur ${blocks.length}`} aria-describedby={HELP} tabIndex={0} style={place(shown)} onFocus={(e) => e.target === e.currentTarget && !own && choose(i)} onKeyDown={onKey(i)} onPointerDown={down(i, false)} onPointerMove={moveTo} onPointerUp={up} onPointerCancel={cancel}>
              <div className="free-content" inert={!(own && writing)}>
                <BlockContent block={b} edit={editAt(i)} />
              </div>
              {own && <span className="free-corner" data-testid="free-corner" onPointerDown={down(i, true)} onPointerMove={moveTo} onPointerUp={up} onPointerCancel={cancel} />}
            </div>
          );
        })}
        {drag?.guides.x.map((x) => <span key={`x${x}`} className="free-guide" style={{ left: percent(x, FREE_GRID.width), top: 0, bottom: 0 }} />)}
        {drag?.guides.y.map((y) => <span key={`y${y}`} className="free-guide" style={{ top: percent(y, FREE_GRID.height), left: 0, right: 0 }} />)}
        {children}
      </div>
      {/* Sous la diapositive : elle ne bouge pas quand un bloc est choisi. */}
      <div className="free-tools" role="group" aria-label={block ? `Réglages du bloc ${NAMES[block.kind]}` : 'Réglages du bloc'}>
        {block && at !== null && (
          <>
            <BlockTools block={block} edit={editAt(at)} data={data} onPicture={() => pickFor(at)} />
            <MenuButton size="sm" label="Bloc" ariaLabel="Actions du bloc" testId="free-block-actions" entries={[
              { key: 'copy', label: 'Dupliquer', onSelect: () => add(structuredClone(block)), ...off(full) },
              { key: 'front', label: 'Passer devant', onSelect: () => { edit(blockRaised(slide, at, 1)); choose(Math.min(at + 1, blocks.length - 1)); }, ...off(at === blocks.length - 1 ? 'Ce bloc est déjà devant les autres.' : undefined) },
              { key: 'back', label: 'Passer derrière', onSelect: () => { edit(blockRaised(slide, at, -1)); choose(Math.max(at - 1, 0)); }, ...off(at === 0 ? 'Ce bloc est déjà derrière les autres.' : undefined) },
              { key: 'remove', label: 'Supprimer', onSelect: () => remove(at), separatorBefore: true },
            ]} />
          </>
        )}
        {!block && blocks.length > 0 && <span className="small muted">Cliquez sur un bloc pour le régler. Un second clic ouvre son texte.</span>}
      </div>
      <p id={HELP} className="small muted free-help">Glissez un bloc pour le déplacer, son coin pour l’agrandir. Au clavier : flèches, Maj et flèches, Entrée pour écrire, Suppr pour le retirer.</p>
      {picking && <DiagramPick onClose={() => setPicking(false)} onPicked={(file, title) => {
        waiting.current = { at: null, alt: title };
        picture.take(file);
      }} />}
    </div>
  );
}
