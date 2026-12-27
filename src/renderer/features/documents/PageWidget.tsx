/**
 * Bloc d'une page qui ne s'écrit pas au fil du texte (D-590) : champ, valeur reliée à une donnée du projet, tableau, trait, passage
 * verrouillé. Chaque changement est rendu à l'éditeur, qui l'inscrit dans l'historique (annuler, rétablir).
 */
import { useContext, type KeyboardEvent } from 'react';
import type { NativeAlign, NativeBlock, NativeLink } from '../../../core/contracts/api/documents';
import { NATIVE_LIMITS } from '../../../core/contracts/api/documents-native';
import { readableText } from '../../../core/documents/template-slots';
import { sectionsToWrite } from '../../../core/documents/sources';
import { Sign } from '../../components/icons';
import { Badge, Button, FormField } from '../../components/ui';
import { PagePicture } from '../../components/page-picture';
import { PAGE_WIDTH, sizedTo } from '../../components/rich-editor/page/picture';
import { LiveContext, type LiveBlockData } from './live/live-context';
import { LiveView } from './live/LiveView';
import { isMarker, LockedBlock } from './NativeCompare';
import { PlacedData, SlotArea, SlotInput } from './template-editor/SlotInput';
import type { TableBlock, TableRanks } from '../../../core/documents/native-draft';

export interface PageWidgetProps extends TableRanks {
  block: NativeBlock;
  /** Repère du bloc dans l'écran (identifiants des champs). */
  id: string;
  /** Place du bloc dans la page, à partir de 0. */
  index: number;
  onChange(next: { block: NativeBlock } & TableRanks): void;
  /** Ajoute une ligne de texte sous ce bloc. */
  onBelow(): void;
}

function LinkedBadge({ links }: { links: readonly NativeLink[] }) {
  if (links.length === 0) return null;
  return (
    <Badge tone="info" title="Valeur reliée à une donnée du projet : son lien est gardé tant que le texte fixe qui l’entoure ne change pas (écarts avec les données).">
      reliée à la donnée
    </Badge>
  );
}

export function PageWidget({ block: b, id, index, onChange, onBelow, rowsFrom, columnsFrom }: PageWidgetProps) {
  const placed = useContext(PlacedData);
  if (b.kind === 'locked') return <LockedBlock block={{ ...b, preview: readableText(b.preview, placed) }} />;
  if (b.kind === 'live') return <LiveWidget block={b} id={id} onChange={onChange} />;
  if (b.kind === 'divider') return b.page ? <p className="page-break small muted">Saut de page</p> : <hr />;
  if (b.kind === 'image') return <ImageWidget block={b} id={id} index={index} onChange={onChange} onBelow={onBelow} />;
  if (b.kind === 'table') return <TableWidget block={b} id={id} index={index} onChange={onChange} onBelow={onBelow} {...(rowsFrom ? { rowsFrom } : {})} {...(columnsFrom ? { columnsFrom } : {})} />;
  const onText = (text: string) => onChange({ block: b.kind === 'text' ? { ...b, text, spans: text ? [{ kind: 'text', text }] : [] } : { ...b, text } });
  const marker = isMarker(b);
  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== 'Enter' || e.shiftKey || e.ctrlKey || e.metaKey || e.nativeEvent.isComposing) return;
    e.preventDefault();
    // Le curseur passe dans la page pendant ce geste : l'éditeur ne doit pas y lire une seconde fois Entrée.
    e.stopPropagation();
    onBelow();
  };
  if (b.kind === 'title' || b.kind === 'heading') {
    return (
      <FormField label={b.kind === 'title' ? 'Titre du document' : `Intertitre (bloc ${index + 1})`} htmlFor={id}>
        <div className="input-row">
          <SlotInput id={id} className="page-widget-heading" value={b.text} onChange={(e) => onText(e.target.value)} onKeyDown={onKeyDown} />
          <LinkedBadge links={b.links} />
        </div>
      </FormField>
    );
  }
  if (b.kind === 'field') {
    return (
      <FormField label={b.label} htmlFor={id} hint={marker ? 'À saisir par une personne : Project OS ne remplit jamais cette valeur.' : undefined}>
        <div className="input-row">
          <SlotInput id={id} value={marker ? '' : b.text} placeholder={marker ? b.text : undefined} onChange={(e) => onText(e.target.value)} onKeyDown={onKeyDown} data-native-field={b.label} />
          <LinkedBadge links={b.links} />
        </div>
      </FormField>
    );
  }
  // Mandat D-288, tranche v4-suites (C, doc-b3 et j2b P3) : une section « à rédiger » (marqueur reconnu par la règle unique de
  // `sources.ts`, celle de l'encart « Visas » et de la preuve du jalon) est dite telle, sans le badge « reliée à la donnée ».
  const toWrite = sectionsToWrite([b]) > 0;
  return (
    <FormField label={`Paragraphe ${index + 1}${toWrite ? ' (à rédiger)' : b.links.length ? ' (valeur reliée)' : ''}`} htmlFor={id}>
      <div className="input-row">
        <SlotArea id={id} rows={Math.min(8, Math.max(2, b.text.split('\n').length))} value={marker ? '' : b.text} placeholder={marker ? b.text : undefined} onChange={(e) => onText(e.target.value)} />
        {!toWrite && <LinkedBadge links={b.links} />}
      </div>
    </FormField>
  );
}

function LiveWidget({ block: b, id, onChange }: Pick<PageWidgetProps, 'id' | 'onChange'> & { block: LiveBlockData }) {
  const { set } = useContext(LiveContext);
  const kind = b.source?.kind ?? (b.data.body.kind === 'table' ? 'list' : 'chart');
  return <LiveView block={b} name={id} onSet={set && (() => set({ kind, source: b.source, apply: (block) => onChange({ block }) }))} />;
}

const SIZES: readonly [number, string][] = [[25, 'Un quart de la page'], [50, 'La moitié de la page'], [75, 'Trois quarts de la page'], [100, 'Toute la largeur']];

/** Image : ce qu'elle montre, sa taille et sa place, écrits sous elle. */
function ImageWidget({ block: b, id, onChange }: PageWidgetProps & { block: Extract<NativeBlock, { kind: 'image' }> }) {
  const size = SIZES.find(([part]) => Math.abs((PAGE_WIDTH * part) / 100 - b.width) < 1)?.[0] ?? '';
  const place = (align: string) => {
    const { align: _was, ...rest } = b;
    onChange({ block: align ? { ...rest, align: align as NativeAlign } : rest });
  };
  return (
    <div className="page-image" style={{ textAlign: b.align ?? 'left' }}>
      <PagePicture block={b} />
      <div className="page-image-tools">
        <FormField label="Description de l’image" htmlFor={id}>
          <input id={id} value={b.alt} maxLength={1000} placeholder="Ce qu’elle montre, pour qui ne la voit pas" onChange={(e) => onChange({ block: { ...b, alt: e.target.value } })} />
        </FormField>
        <FormField label="Taille de l’image" htmlFor={`${id}-size`}>
          <select id={`${id}-size`} value={size} onChange={(e) => onChange({ block: { ...b, ...sizedTo(b, (PAGE_WIDTH * Number(e.target.value)) / 100) } })}>
            {size === '' && <option value="" disabled>{`${Math.round(b.width)} mm de large`}</option>}
            {SIZES.map(([part, name]) => <option key={part} value={part}>{name}</option>)}
          </select>
        </FormField>
        <FormField label="Place de l’image" htmlFor={`${id}-place`}>
          <select id={`${id}-place`} value={b.align === 'justify' ? '' : (b.align ?? '')} onChange={(e) => place(e.target.value)}>
            <option value="">À gauche</option>
            <option value="center">Au centre</option>
            <option value="right">À droite</option>
          </select>
        </FormField>
      </div>
    </div>
  );
}

const without = <T,>(list: readonly T[], at: number): T[] => list.filter((_, n) => n !== at);

function TableWidget({ block: b, id, index, onChange, rowsFrom, columnsFrom }: PageWidgetProps & { block: TableBlock }) {
  const rows = rowsFrom ?? b.rows.map(() => null);
  const cols = columnsFrom ?? b.columns.map(() => null);
  const change = (block: TableBlock, ranks: TableRanks = {}) => onChange({ block, rowsFrom: rows, columnsFrom: cols, ...ranks });
  const setCell = (row: number, col: number, text: string) => change({ ...b, rows: b.rows.map((r, n) => (n === row ? { ...r, cells: r.cells.map((c, m) => (m === col ? text : c)) } : r)) });
  const addRow = () => change({ ...b, rows: [...b.rows, { cells: b.columns.map(() => ''), links: b.columns.map(() => []) }] }, { rowsFrom: [...rows, null] });
  const addColumn = () =>
    change({ ...b, columns: [...b.columns, `Colonne ${b.columns.length + 1}`], rows: b.rows.map((r) => ({ cells: [...r.cells, ''], links: [...r.links, []] })) }, { columnsFrom: [...cols, null] });
  const removeColumn = (col: number) =>
    change({ ...b, columns: without(b.columns, col), rows: b.rows.map((r) => ({ cells: without(r.cells, col), links: without(r.links, col) })) }, { columnsFrom: without(cols, col) });
  const cellId = (row: number, col: number) => `${id}-${row}-${col}`;
  /** Entrée : la cellule d'en dessous, comme dans un tableur ; sur la dernière ligne, une ligne de plus. */
  const onEnter = (e: KeyboardEvent<HTMLTextAreaElement>, row: number, col: number) => {
    if (e.key !== 'Enter' || e.shiftKey || e.ctrlKey || e.metaKey || e.nativeEvent.isComposing) return;
    e.preventDefault();
    if (row === b.rows.length - 1 && b.rows.length < NATIVE_LIMITS.rows) addRow();
    window.setTimeout(() => document.getElementById(cellId(row + 1, col))?.focus(), 0);
  };
  return (
    <div className="page-table" data-native-table={index}>
      <div className="table-wrap">
        <table aria-label={`Tableau du document, bloc ${index + 1}`} className="table">
          <thead>
            <tr>
              {b.columns.map((c, m) => (
                <th key={m} scope="col">
                  <div className="page-table-head">
                    <SlotInput aria-label={`Nom de la colonne ${m + 1} du tableau ${index + 1}`} value={c} onChange={(e) => change({ ...b, columns: b.columns.map((x, n) => (n === m ? e.target.value : x)) })} />
                    {b.columns.length > 1 && (
                      <Button size="sm" variant="ghost" onClick={() => removeColumn(m)} aria-label={`Supprimer la colonne ${c || m + 1} du tableau ${index + 1}`} title="Supprimer cette colonne">
                        <Sign kind="no" />
                      </Button>
                    )}
                  </div>
                </th>
              ))}
              <th scope="col"><span className="sr-only">Actions</span></th>
            </tr>
          </thead>
          <tbody>
            {b.rows.map((r, n) => (
              <tr key={n}>
                {r.cells.map((c, m) => (
                  <td key={m}>
                    <SlotArea id={cellId(n, m)} rows={1} aria-label={`${b.columns[m] || `Colonne ${m + 1}`} — ligne ${n + 1} du tableau ${index + 1}`} value={c} onChange={(e) => setCell(n, m, e.target.value)} onKeyDown={(e) => onEnter(e, n, m)} title={r.links[m]?.length ? 'Valeur reliée à une donnée du projet' : undefined} />
                  </td>
                ))}
                <td className="page-table-end">
                  <Button size="sm" variant="ghost" onClick={() => change({ ...b, rows: without(b.rows, n) }, { rowsFrom: without(rows, n) })} aria-label={`Supprimer la ligne ${n + 1} du tableau ${index + 1}`} title="Supprimer cette ligne">
                    <Sign kind="no" />
                  </Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="page-table-tools">
        <Button size="sm" variant="ghost" onClick={addRow} disabled={b.rows.length >= NATIVE_LIMITS.rows} aria-label={`Ajouter une ligne au tableau ${index + 1}`}>
          Ajouter une ligne
        </Button>
        <Button size="sm" variant="ghost" onClick={addColumn} disabled={b.columns.length >= NATIVE_LIMITS.columns} aria-label={`Ajouter une colonne au tableau ${index + 1}`}>
          Ajouter une colonne
        </Button>
      </div>
    </div>
  );
}
