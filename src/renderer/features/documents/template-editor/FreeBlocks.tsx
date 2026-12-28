/** Contenu d'un bloc de diapositive libre (D-693), montré à la taille du fichier produit ; graphique et frise en exemple, sans donnée réelle. */
import { useContext, type CSSProperties } from 'react';
import { TEMPLATE_DESIGN_LIMITS as LIMITS, type ChartForm, type FreeBlock } from '../../../../core/contracts/api/documents-template-editor';
import { inkOn } from '../../../../core/documents/ink';
import { linkedColumn, readableText } from '../../../../core/documents/template-slots';
import { KnownPictures, PictureShown } from './SlidePicture';
import { PlacedData, SlotArea, SlotInput } from './SlotInput';

type Of<K extends FreeBlock['kind']> = Extract<FreeBlock, { kind: K }>;

/** Taille d'un texte du fichier, en points, dans une diapositive large de 960 points. */
export const points = (size: number): string => `${(size / 960) * 100}cqw`;

/** Fond clair du thème du fichier. */
export const LIGHT = 'F0F2F5';
/** Couleurs d'un bloc : celles que le fichier lui donne (`free-slide.ts`). `back` : fond de la diapositive. */
export function blockLook(b: FreeBlock, back: 'light' | 'accent' | undefined): CSSProperties {
  if (b.kind !== 'text') return b.kind !== 'image' && b.kind !== 'line' && back ? { background: 'var(--paper)' } : {};
  const ground = b.fill ?? back;
  const tint = (t: string) => (t === 'accent' ? 'var(--template-accent)' : t === 'light' ? 'var(--sheet-head)' : `#${t}`);
  const usual = !ground || ground === 'light' ? undefined : ground === 'accent' ? 'var(--template-on-accent)' : `#${inkOn(ground)}`;
  const ink = b.color && !(b.color === 'accent' && ground === 'accent') ? tint(b.color) : usual;
  return {
    ...(b.fill ? { background: tint(b.fill) } : {}),
    ...(ink ? { color: ink } : {}),
    ...(b.shape === 'round' ? { borderRadius: '1.6cqw' } : b.shape === 'ellipse' ? { borderRadius: '50%' } : {}),
    ...(b.shape === 'arrow' ? { background: 'none' } : {}),
  };
}

export const CHART_LABELS: Readonly<Record<ChartForm, string>> = { column: 'Colonnes', bar: 'Barres', line: 'Courbe', pie: 'Secteurs' };
const SAMPLE = [5, 3, 2];
export function ChartSketch({ form }: { form: ChartForm }) {
  if (form === 'pie') {
    return (
      <svg viewBox="0 0 100 60" aria-hidden="true">
        <circle cx="50" cy="30" r="26" className="free-tint-1" />
        <path d="M50 30 L50 4 A26 26 0 0 0 25.3 38 Z" className="free-tint-2" />
        <path d="M50 30 L25.3 38 A26 26 0 0 0 50 56 Z" className="free-tint-3" />
      </svg>
    );
  }
  if (form === 'line') {
    return (
      <svg viewBox="0 0 100 60" aria-hidden="true">
        <path d="M8 54 H92" className="free-axis" />
        <path d="M18 40 L50 24 L82 12" className="free-line" />
        {[[18, 40], [50, 24], [82, 12]].map(([x, y]) => <circle key={x} cx={x} cy={y} r="2.4" className="free-tint-1" />)}
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 100 60" aria-hidden="true">
      <path d={form === 'bar' ? 'M12 4 V56' : 'M8 54 H92'} className="free-axis" />
      {SAMPLE.map((v, i) => (form === 'bar' ? <rect key={i} x="12" y={7 + i * 17} width={v * 15} height="11" className="free-tint-1" /> : <rect key={i} x={14 + i * 27} y={54 - v * 9} width="18" height={v * 9} className="free-tint-1" />))}
    </svg>
  );
}

function Chart({ block }: { block: Of<'chart'> }) {
  const placed = useContext(PlacedData);
  const by = linkedColumn(block.category, placed);
  const sum = block.sum ? linkedColumn(block.sum, placed) : null;
  return (
    <div className="free-chart">
      {block.title.trim() && <strong style={{ fontSize: points(16) }}>{readableText(block.title, placed)}</strong>}
      <ChartSketch form={block.form} />
      <span className="free-sample" style={{ fontSize: points(12) }}>{by ? `Exemple. ${by.list.label} : ${sum ? sum.label : 'nombre'} par ${by.label.toLowerCase()}` : 'Donnée à choisir'}</span>
    </div>
  );
}

function Timeline({ block }: { block: Of<'timeline'> }) {
  const placed = useContext(PlacedData);
  const name = (t: string) => linkedColumn(t, placed)?.label ?? 'Donnée à choisir';
  return (
    <div className="free-timeline" style={{ fontSize: points(14) }}>
      {[1, 2, 3, 4].map((n) => (
        <div key={n}>
          <strong>{name(block.date)}</strong>
          <span className="free-mark" />
          <span>{`${name(block.label)} ${n}`}</span>
          {block.detail && <span style={{ fontSize: points(12) }}>{name(block.detail)}</span>}
        </div>
      ))}
    </div>
  );
}

type EditBlock = (next: FreeBlock, field?: string) => void;

/** `edit` absent : lecture seule, pour les vignettes. */
function Table({ block, edit }: { block: Of<'table'>; edit: EditBlock | undefined }) {
  const placed = useContext(PlacedData);
  const cell = (value: string, label: string, field: string, change: (text: string) => FreeBlock) =>
    edit ? <SlotInput aria-label={label} value={value} maxLength={LIMITS.text} onChange={(e) => edit(change(e.target.value), field)} /> : <span className="free-still">{readableText(value, placed)}</span>;
  return (
    <table className="template-slide-table free-table" aria-label="Tableau du bloc" style={{ fontSize: points(block.size ?? 14) }}>
      {block.widths && <colgroup>{block.widths.map((w, k) => <col key={k} style={{ width: `${w}%` }} />)}</colgroup>}
      <thead>
        <tr>{block.columns.map((t, k) => <th key={k} scope="col">{cell(t, `En-tête ${k + 1}`, `h${k}`, (text) => ({ ...block, columns: block.columns.map((x, i) => (i === k ? text : x)) }))}</th>)}</tr>
      </thead>
      <tbody>
        {block.rows.map((row, i) => (
          <tr key={i}>{row.map((t, k) => <td key={k}>{cell(t, `Ligne ${i + 1}, colonne ${k + 1}`, `${i}.${k}`, (text) => ({ ...block, rows: block.rows.map((x, a) => (a === i ? x.map((y, b) => (b === k ? text : y)) : x)) }))}</td>)}</tr>
        ))}
      </tbody>
    </table>
  );
}

function Line({ block }: { block: Of<'line'> }) {
  const across = block.w >= block.h;
  const color = !block.color ? 'var(--free-ink)' : block.color === 'accent' ? 'var(--template-accent)' : `#${block.color}`;
  return <span className={`free-rule${across ? '' : ' is-down'}`} data-arrow={block.arrow || undefined} style={{ '--rule': color, '--rule-size': points(block.width) } as CSSProperties} />;
}

/** Texte lu comme dans le fichier, avec ses puces ; vide, il invite à écrire. */
function Still({ block, text }: { block: Of<'text'>; text: string }) {
  if (!text.trim()) return <span className="free-still is-hint">{block.shape ? '' : 'Écrivez ici'}</span>;
  return <span className="free-still">{block.bullets ? text.split('\n').map((l, i) => <span key={i} className={l.trim() ? 'free-bullet' : 'free-blank'}>{l || ' '}</span>) : text}</span>;
}

export function BlockContent({ block, edit }: { block: FreeBlock; /** Texte ouvert. */ edit?: EditBlock | undefined }) {
  const known = useContext(KnownPictures).known;
  const placed = useContext(PlacedData);
  if (block.kind === 'chart') return <Chart block={block} />;
  if (block.kind === 'timeline') return <Timeline block={block} />;
  if (block.kind === 'table') return <Table block={block} edit={edit} />;
  if (block.kind === 'line') return <Line block={block} />;
  if (block.kind === 'image') return block.picture && known[block.picture.id] ? <PictureShown picture={block.picture} /> : <span className="free-image-empty">Image à choisir</span>;
  const fill = !block.fill ? undefined : block.fill === 'accent' ? 'var(--template-accent)' : block.fill === 'light' ? 'var(--sheet-head)' : `#${block.fill}`;
  return (
    <div className="free-text" data-bullets={(edit && block.bullets) || undefined} data-bold={block.bold || undefined} data-italic={block.italic || undefined} data-valign={block.valign} style={{ fontSize: points(block.size), textAlign: block.align }}>
      {block.shape === 'arrow' && <span className="free-arrow" aria-hidden="true" style={{ background: fill ?? 'none' }} />}
      {edit ? <SlotArea aria-label="Texte du bloc" placeholder={block.shape ? '' : 'Écrivez ici'} value={block.text} maxLength={LIMITS.text} onChange={(e) => edit({ ...block, text: e.target.value }, 'text')} /> : <Still block={block} text={readableText(block.text, placed)} />}
    </div>
  );
}
