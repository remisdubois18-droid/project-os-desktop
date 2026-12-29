/**
 * Composer une présentation (D-623, D-756) : la diapositive choisie au centre, écrite là où son texte paraîtra, les autres en vignettes
 * dessous. Un bloc posé sur une diapositive toute faite la rend libre, sans rien changer à ce qu'elle montre.
 */
import { useContext, useRef, useState, type DragEvent, type MutableRefObject, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { FREE_GRID, TEMPLATE_DESIGN_LIMITS as LIMITS, type DeckDesign, type FreeBlock, type PictureDesign, type SlideDesign } from '../../../../core/contracts/api/documents-template-editor';
import { blockChanged, freed, freeTableHeight, heldFrame, newSlide, withBlock, type FreeSlideDesign } from '../../../../core/documents/template-compose';
import { ACCENTS } from '../../../../core/documents/template-design';
import { inkOn } from '../../../../core/documents/ink';
import { readableText, type DataChoice } from '../../../../core/documents/template-slots';
import { MenuButton } from '../../../components/Menu';
import { BLOCK_DRAG, DATA_DRAG, SLIDE_DRAG } from '../../../components/rich-editor/page/drag-types';
import { Button, FormField } from '../../../components/ui';
import { designFonts } from './design-fonts';
import { DiagramPick } from './DiagramPick';
import { Colors, FontChoices, Palette, Segments, Settings, type PaletteBlock } from './EditorZones';
import { freeLists, newChart, newText, newTimeline, type FreeData } from './free-layouts';
import { FreeSlide, NO_METHOD, type ChosenBlock } from './FreeSlide';
import { KnownPictures, PictureShown, SlidePicture, usePictureChoice } from './SlidePicture';
import { SlideMini } from './SlideMini';
import { PlacedData, SlotInput } from './SlotInput';
import { droppedData } from './dropped-data';

const KINDS: readonly [SlideDesign['kind'], string][] = [['bullets', 'Titre et texte'], ['image', 'Image'], ['table', 'Tableau'], ['figure', 'Chiffre à retenir'], ['free', 'Diapositive libre'], ['title', 'Page de titre']];

type Edit = (next: SlideDesign, field?: string) => void;

function Bullets({ slide, edit }: { slide: Extract<SlideDesign, { kind: 'bullets' }>; edit: Edit }) {
  const list = useRef<HTMLUListElement>(null);
  const focus = (i: number) => window.setTimeout(() => list.current?.querySelectorAll('input')[i]?.focus(), 0);
  const items = slide.items.length ? slide.items : [''];
  const beside = usePictureChoice('Image à côté du texte', (id) => edit({ ...slide, picture: { id, alt: '' } }));
  return (
    <>
      <ul ref={list} className="template-bullets">
        {items.map((t, i) => (
          <li key={i}>
            <SlotInput aria-label={`Ligne ${i + 1}`} placeholder="Une idée par ligne" value={t} maxLength={LIMITS.text} onChange={(e) => edit({ ...slide, items: items.map((x, k) => (k === i ? e.target.value : x)) }, `i${i}`)} onKeyDown={(e) => {
              if (e.nativeEvent.isComposing) return;
              if (e.key === 'Enter' && items.length < LIMITS.bullets) {
                e.preventDefault();
                edit({ ...slide, items: [...items.slice(0, i + 1), '', ...items.slice(i + 1)] });
                focus(i + 1);
              } else if (e.key === 'Backspace' && t === '' && items.length > 1) {
                e.preventDefault();
                edit({ ...slide, items: items.filter((_, k) => k !== i) });
                focus(Math.max(0, i - 1));
              }
            }} />
          </li>
        ))}
      </ul>
      <div className="documents-actions">
        <Button size="sm" variant="ghost" disabled={items.length >= LIMITS.bullets} onClick={() => { edit({ ...slide, items: [...items, ''] }); focus(items.length); }}>
          Ajouter une ligne
        </Button>
        {!slide.picture && <Button size="sm" variant="ghost" disabled={beside.busy} onClick={beside.pick}>Ajouter une image à côté</Button>}
      </div>
      {beside.field}
      {beside.problem && <p className="banner banner-warning small" role="alert">{beside.problem}</p>}
    </>
  );
}

function Table({ slide, edit }: { slide: Extract<SlideDesign, { kind: 'table' }>; edit: Edit }) {
  const n = slide.columns.length;
  return (
    <>
      <div className="table-wrap">
        <table className="template-slide-table" aria-label="Tableau de la diapositive">
          <thead>
            <tr>{slide.columns.map((t, k) => <th key={k} scope="col"><SlotInput aria-label={`En-tête ${k + 1}`} value={t} maxLength={LIMITS.text} onChange={(e) => edit({ ...slide, columns: slide.columns.map((x, i) => (i === k ? e.target.value : x)) }, `h${k}`)} /></th>)}</tr>
          </thead>
          <tbody>
            {slide.rows.map((row, i) => (
              <tr key={i}>{row.map((t, k) => <td key={k}><SlotInput aria-label={`Ligne ${i + 1}, colonne ${k + 1}`} value={t} maxLength={LIMITS.text} onChange={(e) => edit({ ...slide, rows: slide.rows.map((x, a) => (a === i ? x.map((y, b) => (b === k ? e.target.value : y)) : x)) }, `${i}.${k}`)} /></td>)}</tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="documents-actions">
        <Button size="sm" variant="ghost" disabled={slide.rows.length >= LIMITS.tableRows} onClick={() => edit({ ...slide, rows: [...slide.rows, Array.from({ length: n }, () => '')] })}>Ajouter une ligne</Button>
        <Button size="sm" variant="ghost" disabled={slide.rows.length <= 1} onClick={() => edit({ ...slide, rows: slide.rows.slice(0, -1) })}>Retirer la dernière ligne</Button>
        <Button size="sm" variant="ghost" disabled={n >= LIMITS.tableColumns} onClick={() => edit({ ...slide, columns: [...slide.columns, ''], rows: slide.rows.map((r) => [...r, '']) })}>Ajouter une colonne</Button>
        <Button size="sm" variant="ghost" disabled={n <= 1} onClick={() => edit({ ...slide, columns: slide.columns.slice(0, -1), rows: slide.rows.map((r) => r.slice(0, -1)) })}>Retirer la dernière colonne</Button>
      </div>
    </>
  );
}

const withFooter = ({ footer: _was, ...rest }: DeckDesign, footer: string): DeckDesign => (footer ? { ...rest, footer } : rest);

type Placed = Pick<FreeBlock, 'x' | 'y'>;
const NOBODY: ChosenBlock = { at: null, writing: false };
const named = (s: SlideDesign): string => s.title.trim() || (s.kind === 'free' ? (s.blocks.find((b) => b.kind === 'text' && b.text.trim()) as { text: string } | undefined)?.text.split('\n')[0] : undefined) || '';

export interface DeckComposerProps {
  design: DeckDesign;
  onChange: (next: DeckDesign, field?: string) => void;
  /** Diapositive montrée. */
  current: number;
  onCurrent: (slide: number) => void;
  /** Données de la méthode, pour les graphiques et les frises ; `value` relie une donnée et rend ce qui s'écrit. */
  data: FreeData & { value: (choice: DataChoice) => string };
  /** Écrit une donnée dans le bloc choisi (`fresh` : dans un bloc neuf) ; faux : aucun bloc ne la prend. */
  placer: MutableRefObject<((text: string, fresh: boolean) => boolean) | null>;
  /** Écrit une donnée dans le dernier champ. */
  typed: (text: string) => boolean;
  /** Change quand « Annuler » ou « Rétablir » a déplacé des blocs : aucun ne reste choisi. */
  moved: number;
  /** Bouton de la charte. */
  charter?: ReactNode;
}

/** Sur un fond de la couleur principale, une forme de cette même couleur ne se verrait plus : elle devient claire. */
const seenOnColor = (blocks: FreeBlock[]): FreeBlock[] => blocks.map((b) => (b.kind === 'text' && b.fill === 'accent' ? { ...b, fill: 'light' } : b));

export function DeckComposer({ design, onChange, current, onCurrent, data, placer, typed, moved, charter }: DeckComposerProps) {
  const at = Math.min(current, design.slides.length - 1);
  const slide = design.slides[at]!;
  const { slides } = design;
  const placed = useContext(PlacedData);
  // Une image se prépare : la composition ne change pas sous elle.
  const preparing = useContext(KnownPictures).busy;
  const [picked, setPicked] = useState<ChosenBlock & { slide: number; moved?: number }>({ ...NOBODY, slide: at });
  const chosen: ChosenBlock = picked.slide === at && picked.moved === moved ? picked : NOBODY;
  const choose = (next: ChosenBlock) => setPicked({ ...next, slide: at, moved });
  const [picking, setPicking] = useState<Placed | true | null>(null);
  const stage = useRef<HTMLDivElement>(null);
  const logo = usePictureChoice('Logo de la présentation', (id) => onChange({ ...design, logo: { id, alt: 'Logo' } }));
  const { logo: shownLogo, ...withoutLogo } = design;
  /** Même diapositive, avec cette image ou sans aucune. */
  const withPicture = <T extends Extract<SlideDesign, { kind: 'image' | 'bullets' }>>(s: T, picture: PictureDesign | undefined): T => {
    const { picture: _was, ...rest } = s;
    return { ...rest, ...(picture ? { picture } : {}) } as T;
  };
  const edit: Edit = (next, field) => onChange({ ...design, slides: slides.map((s, i) => (i === at ? next : s)) }, field && `${at}:${field}`);
  /** Pose la diapositive `from` à la place `to`. */
  const move = (from: number, to: number) => {
    if (from === to) return;
    const next = slides.filter((_, i) => i !== from);
    next.splice(to, 0, slides[from]!);
    onChange({ ...design, slides: next });
    onCurrent(to);
    setPicked({ ...NOBODY, slide: to });
  };
  const add = (made: SlideDesign) => {
    onChange({ ...design, slides: [...slides.slice(0, at + 1), made, ...slides.slice(at + 1)] });
    onCurrent(at + 1);
    setPicked({ ...NOBODY, slide: at + 1 });
  };
  const full = slides.length >= LIMITS.slides ? `Une présentation compte au plus ${LIMITS.slides} diapositives.` : undefined;

  /* ---------------------------------------------------------------- Blocs */
  const free = freed(slide);
  const fullBlocks = free.blocks.length >= LIMITS.blocks ? `Une diapositive compte au plus ${LIMITS.blocks} blocs.` : undefined;
  const noData = freeLists(data.catalog).length === 0 ? NO_METHOD : undefined;
  const focusBlock = (i: number) => window.setTimeout(() => stage.current?.querySelectorAll<HTMLElement>('.free-canvas [data-free-block]')[i]?.focus({ preventScroll: true }), 0);
  /** Pose des blocs : autour du pointeur s'ils y sont lâchés, sinon à une place libre. Le premier est choisi. */
  const put = (made: readonly (FreeBlock | null)[], where?: Placed) => {
    const blocks = made.filter((b) => b !== null);
    const [first] = blocks;
    if (!first || free.blocks.length + blocks.length > LIMITS.blocks) return;
    const by = where ? { x: where.x - first.x - first.w / 2, y: where.y - first.y - first.h / 2 } : null;
    const next = by ? { ...free, blocks: [...free.blocks, ...blocks.map((b) => ({ ...b, ...heldFrame({ ...b, x: b.x + by.x, y: b.y + by.y }) }))] } : blocks.length > 1 ? together(free, blocks) : withBlock(free, first);
    edit(next);
    choose({ at: free.blocks.length, writing: false });
    focusBlock(free.blocks.length);
  };
  /** Image choisie : pour un bloc connu, ou pour un bloc neuf. */
  const waiting = useRef<{ at: number | null; alt: string; where?: Placed | undefined }>({ at: null, alt: '' });
  const picture = usePictureChoice('Image du bloc', (id) => {
    const { at: target, alt, where } = waiting.current;
    const known = target === null ? undefined : free.blocks[target];
    if (target !== null && known?.kind === 'image') edit(blockChanged(free, target, { ...known, picture: { id, alt: known.picture?.alt ?? alt } }));
    else put([{ kind: 'image', x: 120, y: 200, w: 560, h: 420, picture: { id, alt } }], where);
  });
  const make: Readonly<Record<string, (where?: Placed) => void>> = {
    title: (where) => {
      if (!where && slide.kind === 'free' && !slide.title.trim()) return stage.current?.querySelector<HTMLElement>('.free-title input')?.focus();
      put([newText({ x: 60, y: 200, w: 1000, h: 90 }, { size: 32, bold: true, color: 'accent' })], where);
    },
    text: (where) => put([newText({ x: 120, y: 200, w: 640, h: 160 })], where),
    table: (where) => put([{ kind: 'table', x: 120, y: 200, w: 900, h: freeTableHeight(2), columns: ['', '', ''], rows: [['', '', ''], ['', '', '']] }], where),
    image: (where) => { waiting.current = { at: null, alt: '', where }; picture.pick(); },
    chart: (where) => put([newChart({ x: 120, y: 200, w: 760, h: 480 }, data)], where),
    timeline: (where) => put([newTimeline({ x: 60, y: 300, w: 1480, h: 280 }, data)], where),
    shape: (where) => put([newText({ x: 200, y: 260, w: 320, h: 180 }, { fill: free.back === 'accent' ? 'light' : 'accent', shape: 'round', align: 'center', valign: 'middle' })], where),
    line: (where) => put([{ kind: 'line', x: 120, y: 300, w: 640, h: 40, width: 2 }], where),
    figure: (where) => put([newText({ x: 120, y: 200, w: 400, h: 130 }, { size: 48, bold: true, color: 'accent', align: 'center', valign: 'middle', fill: 'light' }), newText({ x: 120, y: 330, w: 400, h: 60 }, { size: 14, align: 'center', fill: 'light' })], where),
    diagram: (where) => setPicking(where ?? true),
  };
  const palette: PaletteBlock[] = ([
    ['title', 'Titre', 'block-title'], ['text', 'Texte', 'block-text'], ['table', 'Tableau', 'block-table'], ['image', 'Image', 'image'], ['chart', 'Graphique', 'block-chart'],
    ['timeline', 'Frise', 'block-timeline'], ['shape', 'Forme', 'block-shape'], ['line', 'Trait', 'block-break'], ['figure', 'Chiffre', 'block-figure'], ['diagram', 'Schéma', 'block-columns'],
  ] as const).map(([key, label, icon]) => ({ key, label, icon, onAdd: () => make[key]!(), off: fullBlocks ?? (key === 'chart' || key === 'timeline' ? noData : undefined) }));

  /* ---------------------------------------------------------------- Données et glisser */
  const intoText = (i: number, text: string): boolean => {
    const b = free.blocks[i];
    if (b?.kind !== 'text') return false;
    const next = `${b.text}${b.text && !/\s$/.test(b.text) ? ' ' : ''}${text}`;
    if (next.length > LIMITS.text) return false;
    edit(blockChanged(free, i, { ...b, text: next }));
    return true;
  };
  const freshText = (text: string, where?: Placed) => put([{ ...newText({ x: 120, y: 200, w: 640, h: 70 }), text } as FreeBlock], where);
  placer.current = (text, fresh) => {
    if (fresh) {
      if (slide.kind !== 'free' || fullBlocks) return false;
      freshText(text);
      return true;
    }
    return chosen.at !== null && !chosen.writing && slide.kind === 'free' && intoText(chosen.at, text);
  };
  const taken = (e: DragEvent) => [BLOCK_DRAG, DATA_DRAG, 'Files'].some((t) => e.dataTransfer.types.includes(t));
  const onDrop = (e: DragEvent) => {
    if (!taken(e)) return;
    // Une image déposée sur la place d'une image y va d'elle-même.
    if (e.dataTransfer.types.includes('Files') && (e.target as HTMLElement).closest('.template-slide-picture')) return;
    e.preventDefault();
    e.stopPropagation();
    const page = stage.current?.querySelector('.template-slide')?.getBoundingClientRect();
    if (!page) return;
    const where = { x: ((e.clientX - page.left) / page.width) * FREE_GRID.width, y: ((e.clientY - page.top) / page.height) * FREE_GRID.height };
    if (e.dataTransfer.types.includes(BLOCK_DRAG)) return make[e.dataTransfer.getData(BLOCK_DRAG)]?.(where);
    const file = [...e.dataTransfer.files].find((f) => f.type.startsWith('image/'));
    if (file) {
      waiting.current = { at: null, alt: '', where };
      return picture.take(file);
    }
    const choice = droppedData(e.dataTransfer.getData(DATA_DRAG));
    if (!choice) return;
    const host = (e.target as HTMLElement).closest<HTMLElement>('[data-free-block]');
    const i = host ? [...stage.current!.querySelectorAll('[data-free-block]')].indexOf(host) : -1;
    if (free.blocks[i]?.kind === 'text' && slide.kind === 'free') {
      if (intoText(i, data.value(choice))) choose({ at: i, writing: false });
      return;
    }
    // Un tableau s'ouvre, puis la case sous le pointeur reçoit la donnée.
    if (free.blocks[i]?.kind === 'table') flushSync(() => choose({ at: i, writing: true }));
    const field = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>('input, textarea');
    if (field) {
      field.focus({ preventScroll: true });
      typed(data.value(choice));
    } else if (!fullBlocks) freshText(data.value(choice), where);
  };

  const line = (label: string, value: string, field: string, change: (v: string) => SlideDesign, className: string, placeholder: string) => <SlotInput className={className} aria-label={label} placeholder={placeholder} value={value} maxLength={LIMITS.text} onChange={(e) => edit(change(e.target.value), field)} />;
  /** Ce que le masque montre sur la diapositive. */
  const edges = !(slide.kind === 'free' && slide.back === 'accent') && (
    <>
      {shownLogo && <PictureShown picture={shownLogo} className="template-slide-logo" />}
      {design.footer && slide.kind !== 'title' && <p className="template-slide-footer">{readableText(design.footer, placed)}</p>}
    </>
  );
  const dress = { ['--template-accent' as string]: `#${design.accent}`, ['--template-on-accent' as string]: `#${inkOn(design.accent)}`, ['--template-second' as string]: `#${design.second ?? design.accent}`, ...designFonts(design.fonts) };
  return (
    <div className="template-deck" data-testid="template-deck" inert={preparing} style={dress}>
      <Palette blocks={palette} />
      {logo.field}
      {picture.field}
      {(picture.busy || logo.busy) && <p className="small" role="status">Préparation de l’image…</p>}
      {(logo.problem ?? picture.problem) && <p className="banner banner-warning small" role="alert">{logo.problem ?? picture.problem}</p>}
      <div ref={stage} className="template-stage" key={at} onDragOver={(e) => { if (taken(e)) { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; } }} onDropCapture={onDrop}>
        {slide.kind === 'free' ? (
          <FreeSlide slide={slide} edit={edit} data={data} accent={design.accent} chosen={chosen} onChoose={choose} onAdd={(b) => put([b])} onPicture={(i) => { waiting.current = { at: i, alt: '' }; picture.pick(); }}>{edges}</FreeSlide>
        ) : (
          <div className="template-slide" data-kind={slide.kind} role="group" aria-label={`Diapositive ${at + 1}`}>
            {line('Titre de la diapositive', slide.title, 't', (title) => ({ ...slide, title }), 'template-slide-title', 'Titre')}
            {slide.kind === 'title' && line('Sous-titre', slide.subtitle ?? '', 's', (subtitle) => ({ ...slide, subtitle }), 'template-slide-sub', 'Sous-titre')}
            {slide.kind === 'bullets' && !slide.picture && <Bullets slide={slide} edit={edit} />}
            {slide.kind === 'bullets' && slide.picture && (
              <div className="template-slide-beside">
                <div><Bullets slide={slide} edit={edit} /></div>
                <SlidePicture picture={slide.picture} onChange={(p, field) => edit(withPicture(slide, p), field)} />
              </div>
            )}
            {slide.kind === 'image' && (
              <>
                <SlidePicture picture={slide.picture} onChange={(p, field) => edit(withPicture(slide, p), field)} />
                {line('Légende', slide.caption ?? '', 'c', (caption) => ({ ...slide, caption }), 'template-slide-sub', 'Légende (facultative)')}
              </>
            )}
            {slide.kind === 'table' && <Table slide={slide} edit={edit} />}
            {slide.kind === 'figure' && (
              <>
                {line('Chiffre', slide.value, 'v', (value) => ({ ...slide, value }), 'template-slide-figure', '0')}
                {line('Ce que dit ce chiffre', slide.detail ?? '', 'd', (detail) => ({ ...slide, detail }), 'template-slide-sub', 'Ce que dit ce chiffre')}
              </>
            )}
            {edges}
          </div>
        )}
      </div>
      <ol className="template-slides" aria-label="Diapositives">
        {slides.map((s, i) => (
          <li key={i} onDragOver={(e) => { if (e.dataTransfer.types.includes(SLIDE_DRAG)) e.preventDefault(); }} onDrop={(e) => {
            const from = Number(e.dataTransfer.getData(SLIDE_DRAG) || -1);
            if (!slides[from]) return;
            e.preventDefault();
            move(from, i);
          }}>
            <button type="button" aria-current={i === at ? 'true' : undefined} title="Glissez une vignette pour changer l’ordre" draggable onDragStart={(e) => { e.dataTransfer.setData(SLIDE_DRAG, String(i)); e.dataTransfer.effectAllowed = 'move'; }} onClick={() => onCurrent(i)}>
              <SlideMini slide={s} />
              <span className="template-slide-rank" aria-hidden="true">{i + 1}</span>
              <span className="sr-only">{`Diapositive ${i + 1} : ${readableText(named(s), placed) || 'sans titre'}`}</span>
            </button>
          </li>
        ))}
        <li className="template-slide-new"><MenuButton label="+ Diapositive" ariaLabel="Ajouter une diapositive" testId="template-add-slide" entries={KINDS.map(([kind, label]) => ({ key: kind, label, onSelect: () => add(newSlide(kind)), ...(full ? { disabled: full } : {}) }))} /></li>
      </ol>
      <Settings title={`Diapositive ${at + 1}`} testId="template-slide-settings">
        <Segments label="Fond" value={(slide.kind === 'free' && slide.back) || ''} options={[['', 'Blanc'], ['light', 'Clair'], ['accent', 'Couleur']]} onChange={(v) => { const { back: _was, ...rest } = free; edit(v ? { ...rest, blocks: v === 'accent' ? seenOnColor(rest.blocks) : rest.blocks, back: v as 'light' | 'accent' } : slide.kind === 'free' ? rest : slide); }} />
        <div className="template-row-actions">
          <Button size="sm" disabled={at === 0} onClick={() => move(at, at - 1)}>Avancer</Button>
          <Button size="sm" disabled={at === slides.length - 1} onClick={() => move(at, at + 1)}>Reculer</Button>
          <Button size="sm" disabled={!!full} onClick={() => add(structuredClone(slide))}>Dupliquer</Button>
          <Button size="sm" disabled={slides.length <= 1} onClick={() => { onChange({ ...design, slides: slides.filter((_, i) => i !== at) }); onCurrent(Math.max(0, at - 1)); setPicked({ ...NOBODY, slide: Math.max(0, at - 1) }); }}>Supprimer</Button>
        </div>
        <FormField label="Notes de l’orateur" htmlFor="template-notes" hint="Lues par la personne qui présente, jamais montrées à l’écran.">
          <textarea id="template-notes" rows={3} value={slide.notes ?? ''} maxLength={LIMITS.notes} onChange={(e) => edit({ ...slide, notes: e.target.value }, 'n')} />
        </FormField>
      </Settings>
      <Settings title="Toute la présentation" testId="template-deck-settings">
        <Colors label="Couleur principale" value={design.accent} options={ACCENTS} other="Une autre couleur" onChange={(accent) => accent && onChange({ ...design, accent }, 'accent')} />
        <FontChoices fonts={design.fonts} usual="Arial" onChange={(fonts) => onChange({ ...design, fonts })} />
        <div className="template-row-actions">
          {shownLogo ? (
            <MenuButton size="sm" label="Logo" testId="template-logo" entries={[{ key: 'change', label: 'Changer le logo', onSelect: logo.pick }, { key: 'remove', label: 'Retirer le logo', onSelect: () => onChange(withoutLogo) }]} />
          ) : <Button size="sm" disabled={logo.busy} onClick={logo.pick} data-testid="template-logo-add">Ajouter un logo</Button>}
        </div>
        <FormField label="Pied de page" htmlFor="template-deck-footer">
          <SlotInput id="template-deck-footer" placeholder="Au bas de chaque diapositive" value={design.footer ?? ''} maxLength={LIMITS.text} onChange={(e) => onChange(withFooter(design, e.target.value), 'footer')} />
        </FormField>
        {charter}
      </Settings>
      {picking && <DiagramPick onClose={() => setPicking(null)} onPicked={(file, title) => {
        waiting.current = { at: null, alt: title, where: picking === true ? undefined : picking };
        picture.take(file);
      }} />}
    </div>
  );
}

/** Blocs qui vont ensemble : le premier trouve sa place, les autres le suivent. */
function together(s: FreeSlideDesign, blocks: readonly FreeBlock[]): FreeSlideDesign {
  const [first] = blocks;
  const [w, h] = [Math.max(...blocks.map((b) => b.x + b.w)) - first!.x, Math.max(...blocks.map((b) => b.y + b.h)) - first!.y];
  const spot = withBlock(s, { ...first!, w, h }).blocks.at(-1)!;
  return { ...s, blocks: [...s.blocks, ...blocks.map((b) => ({ ...b, ...heldFrame({ ...b, x: spot.x + b.x - first!.x, y: spot.y + b.y - first!.y }) }))] };
}
