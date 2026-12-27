/** Composer une présentation (D-623) : la liste des diapositives, et la diapositive choisie, écrite là où son texte paraîtra. */
import { useContext, useRef, type ReactNode } from 'react';
import { TEMPLATE_DESIGN_LIMITS as LIMITS, type DeckDesign, type PictureDesign, type SlideDesign } from '../../../../core/contracts/api/documents-template-editor';
import { newSlide } from '../../../../core/documents/template-compose';
import { MenuButton } from '../../../components/Menu';
import { Button, FormField } from '../../../components/ui';
import { readableText } from '../../../../core/documents/template-slots';
import { inkOn } from '../../../../core/documents/ink';
import { AccentPicker } from './AccentPicker';
import { designFonts } from './design-fonts';
import type { FreeData } from './free-layouts';
import { FreeSlide } from './FreeSlide';
import { KnownPictures, PictureShown, SlidePicture, usePictureChoice } from './SlidePicture';
import { PlacedData, SlotInput } from './SlotInput';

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

export function DeckComposer({ design, onChange, current, onCurrent, data, charter: _charter }: { /** Bouton de la charte, avec les réglages. */ charter?: ReactNode; /** Données de la méthode, pour les graphiques et les frises. */ data: FreeData; design: DeckDesign; onChange: (next: DeckDesign, field?: string) => void; /** Diapositive montrée. */ current: number; onCurrent: (slide: number) => void }) {
  const at = Math.min(current, design.slides.length - 1);
  const slide = design.slides[at]!;
  const { slides } = design;
  const placed = useContext(PlacedData);
  // Une image se prépare : la composition ne change pas sous elle.
  const preparing = useContext(KnownPictures).busy;
  const logo = usePictureChoice('Logo de la présentation', (id) => onChange({ ...design, logo: { id, alt: 'Logo' } }));
  const { logo: shownLogo, ...withoutLogo } = design;
  /** Même diapositive, avec cette image ou sans aucune. */
  const withPicture = <T extends Extract<SlideDesign, { kind: 'image' | 'bullets' }>>(s: T, picture: PictureDesign | undefined): T => {
    const { picture: _was, ...rest } = s;
    return { ...rest, ...(picture ? { picture } : {}) } as T;
  };
  const edit: Edit = (next, field) => onChange({ ...design, slides: slides.map((s, i) => (i === at ? next : s)) }, field && `${at}:${field}`);
  const move = (by: -1 | 1) => {
    const next = [...slides];
    [next[at], next[at + by]] = [next[at + by]!, next[at]!];
    onChange({ ...design, slides: next });
    onCurrent(at + by);
  };
  const add = (made: SlideDesign) => {
    onChange({ ...design, slides: [...slides.slice(0, at + 1), made, ...slides.slice(at + 1)] });
    onCurrent(at + 1);
  };
  const full = slides.length >= LIMITS.slides ? `Une présentation compte au plus ${LIMITS.slides} diapositives.` : undefined;
  const line = (label: string, value: string, field: string, change: (v: string) => SlideDesign, className: string, placeholder: string) => <SlotInput className={className} aria-label={label} placeholder={placeholder} value={value} maxLength={LIMITS.text} onChange={(e) => edit(change(e.target.value), field)} />;
  /** Ce que le masque montre sur la diapositive. */
  const edges = (
    <>
      {shownLogo && <PictureShown picture={shownLogo} className="template-slide-logo" />}
      {design.footer && slide.kind !== 'title' && <p className="template-slide-footer">{readableText(design.footer, placed)}</p>}
    </>
  );
  return (
    <div className="template-deck" data-testid="template-deck" inert={preparing} style={{ ['--template-accent' as string]: `#${design.accent}`, ['--template-on-accent' as string]: `#${inkOn(design.accent)}`, ['--template-second' as string]: `#${design.second ?? design.accent}`, ...designFonts(design.fonts) }}>
      <div className="template-tools">
        <MenuButton size="sm" label="Ajouter une diapositive" testId="template-add-slide" entries={KINDS.map(([kind, label]) => ({ key: kind, label, onSelect: () => add(newSlide(kind)), ...(full ? { disabled: full } : {}) }))} />
        <Button size="sm" disabled={at === 0} onClick={() => move(-1)}>Monter</Button>
        <Button size="sm" disabled={at === slides.length - 1} onClick={() => move(1)}>Descendre</Button>
        <Button size="sm" disabled={!!full} onClick={() => add(structuredClone(slide))}>Dupliquer</Button>
        <Button size="sm" variant="ghost" disabled={slides.length <= 1} onClick={() => { onChange({ ...design, slides: slides.filter((_, i) => i !== at) }); onCurrent(Math.max(0, at - 1)); }}>Supprimer</Button>
        <AccentPicker value={design.accent} onChange={(accent) => onChange({ ...design, accent })} />
        {shownLogo ? (
          <MenuButton size="sm" label="Logo" testId="template-logo" entries={[{ key: 'change', label: 'Changer le logo', onSelect: logo.pick }, { key: 'remove', label: 'Retirer le logo', onSelect: () => onChange(withoutLogo) }]} />
        ) : <Button size="sm" disabled={logo.busy} onClick={logo.pick} data-testid="template-logo-add">Ajouter un logo</Button>}
        {logo.field}
        <span className="template-deck-footer">
          <SlotInput aria-label="Pied de page des diapositives" placeholder="Pied de page" value={design.footer ?? ''} maxLength={LIMITS.text} onChange={(e) => onChange(withFooter(design, e.target.value), 'footer')} />
        </span>
      </div>
      {logo.problem && <p className="banner banner-warning small" role="alert">{logo.problem}</p>}
      <div className="template-deck-body">
        <ol className="template-slides" aria-label="Diapositives">
          {slides.map((s, i) => (
            <li key={i}>
              <button type="button" aria-current={i === at ? 'true' : undefined} onClick={() => onCurrent(i)}>
                <span className="template-slide-rank">{i + 1}</span>
                <span>
                  {readableText(s.title, placed) || 'Sans titre'}
                  <span className="small muted">{KINDS.find(([k]) => k === s.kind)![1]}</span>
                </span>
              </button>
            </li>
          ))}
        </ol>
        <div key={at}>
          {slide.kind === 'free' ? <FreeSlide slide={slide} edit={edit} data={data}>{edges}</FreeSlide> : <div className="template-slide" data-kind={slide.kind} role="group" aria-label={`Diapositive ${at + 1}`}>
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
          </div>}
          <FormField label="Notes de l’orateur" htmlFor="template-notes" hint="Lues par la personne qui présente, jamais montrées à l’écran.">
            <textarea id="template-notes" rows={3} value={slide.notes ?? ''} maxLength={LIMITS.notes} onChange={(e) => edit({ ...slide, notes: e.target.value }, 'n')} />
          </FormField>
        </div>
      </div>
    </div>
  );
}
