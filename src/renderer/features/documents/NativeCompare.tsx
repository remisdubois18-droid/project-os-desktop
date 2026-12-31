/**
 * Vues de lecture d'un document Word lu en blocs, partagées par l'éditeur natif (`NativeEditor.tsx`) et la page du document
 * (`NativeMergePanel.tsx`, `DocumentView.tsx`) — D-288, tranche natif-vues (CH-389) : une seule implémentation, au lieu des deux
 * copies de Doc-H et de doc-h2.
 *
 * - `NativeReadView` : une version entière (lecture dans l'éditeur, version arrivée) ; titres en titres, paragraphe vide omis.
 * - `NativeBlockView` : un bloc seul, au milieu d'une comparaison ou d'une fusion ; titre et intertitre en gras, sans balise de titre
 *   (le plan des titres de l'écran reste le sien), paragraphe vide dit tel.
 * - `NativeVersionsCompare` : comparaison en lecture seule de deux versions (règle `compareNativeVersions`), « Comparer avec la
 *   version N-1 » de l'éditeur et « deux versions quelconques » de la page. Rien n'est fusionné ni écrit.
 */
import { useMemo, useRef, type CSSProperties, type ReactNode } from 'react';
import type { NativeBlock, NativeDocument, NativeLink, NativeSpan } from '../../../core/contracts/api/documents';
import { withoutSignature } from '../../../core/documents/missing-marker';
import { compareNativeVersions, type NativeCompareRow } from '../../../core/documents/native-merge';
import { blockMark, linkedSpans, listNumbers, spanFormats } from '../../../core/documents/native-spans';
import { plural } from '../../components/text';
import { citedId } from '../../../core/documents/citations';
import { CiteButton } from '../../components/rich-editor/page/cites';
import { RichLinkButton } from '../../components/rich-editor/RichLinkButton';
import { Button } from '../../components/ui';
import { PagePicture, PagePictures } from '../../components/page-picture';
import { LiveView } from './live/LiveView';
import { PagePlan } from '../../components/rich-editor/page/PagePlan';
import '../../components/rich-editor/page/page-editor.css';

/** Valeur absente : marqueur encore en place (dit par le service), montré comme un champ vide à compléter par une personne. */
export const isMarker = (b: { text: string; links: readonly Pick<NativeLink, 'text' | 'missing'>[] }) => b.links.length === 1 && b.links[0]!.missing && b.links[0]!.text === b.text;

/** Texte d'un bloc, chaque repère d'une valeur absente surligné comme dans le document, sans sa signature invisible. */
function marked(text: string, links: readonly Pick<NativeLink, 'text' | 'missing'>[]): ReactNode {
  const marker = links.find((l) => l.missing && l.text !== '' && text.includes(l.text));
  if (!marker) return text;
  const at = text.indexOf(marker.text);
  return (
    <>
      {text.slice(0, at)}
      <mark className="native-missing">{withoutSignature(marker.text)}</mark>
      {marked(text.slice(at + marker.text.length), links)}
    </>
  );
}

type LockedBlockData = Extract<NativeBlock, { kind: 'locked' }>;
type TableBlock = Extract<NativeBlock, { kind: 'table' }>;

/** Passage hors du sous-ensemble modifiable : son motif, gardé tel quel (lecture, saisie, comparaison et fusion). */
export function LockedBlock({ block }: { block: LockedBlockData }) {
  return (
    <div className="banner banner-info small" role="note" data-native-locked="true">
      <strong>Passage verrouillé</strong> ({block.reason}) : gardé tel quel. Pour le modifier, ouvrez le document dans l’éditeur du poste.
      {block.preview && <div className="muted">« {block.preview} »</div>}
    </div>
  );
}

/** Passage d'un paragraphe : ses mises en forme, et un lien qui s'ouvre après confirmation. */
function spanView(span: NativeSpan, links: readonly NativeLink[], key: number): ReactNode {
  const base: ReactNode = span.href === undefined ? marked(span.text, links) : citedId(span.href) ? <CiteButton text={span.text} itemId={citedId(span.href)!} /> : <RichLinkButton text={span.text} address={span.href} />;
  const dressed = spanFormats(span).reduceRight<ReactNode>((within, f) => (f === 'strong' ? <strong>{within}</strong> : f === 'em' ? <em>{within}</em> : f === 'u' ? <u>{within}</u> : <s>{within}</s>), base);
  return <span key={key} style={{ ...(span.color ? { '--ink': `#${span.color}` } : {}), ...(span.fill ? { '--fill': `#${span.fill}` } : {}) } as CSSProperties}>{dressed}</span>;
}

/** Champ ou case : une valeur reliée mise en forme se montre avec ses passages (D-1493). */
const linkedView = (text: string, links: readonly NativeLink[]): ReactNode => linkedSpans(text, links)?.map((s, n) => spanView(s, links, n)) ?? marked(text, links);

/** Rendu d'un bloc : `whole` vrai dans une version entière, faux pour un bloc seul (voir l'en-tête du fichier). */
function blockView(b: NativeBlock, whole: boolean, key?: number, number: number | null = null) {
  switch (b.kind) {
    case 'title':
    case 'heading':
      if (whole) {
        const level = b.kind === 'title' ? 0 : (b.level ?? 1);
        const Tag = `h${3 + level}` as 'h3' | 'h4' | 'h5' | 'h6';
        return <Tag key={key} className={`page-block ${level ? `page-h${level}` : 'page-title'}`} data-read-block={key} style={{ textAlign: b.align }}>{marked(b.text, b.links)}</Tag>;
      }
      return <p key={key} className={b.kind === 'title' ? 'native-block-title' : 'native-block-heading'}><strong>{marked(b.text, b.links)}</strong></p>;
    case 'field':
      return <p key={key}><strong>{b.label} :</strong> {isMarker(b) ? <span className="muted">(à compléter)</span> : linkedView(b.text, b.links)}</p>;
    case 'text':
      // Paragraphe vide : omis dans une version entière (ligne vide du document), dit tel quand il est montré seul.
      if (!b.text && (whole || !b.role)) return whole ? null : <p key={key}><span className="muted">(paragraphe vide)</span></p>;
      {
        const Tag = b.role === 'quote' ? 'blockquote' : 'p';
        const mark = b.role === 'bullet' || b.role === 'number' ? blockMark(b, number) : null;
        return (
          <Tag key={key} className={`page-block page-${b.role ?? 'text'}`} style={{ whiteSpace: 'pre-wrap', textAlign: b.align, ...(b.depth ? ({ '--depth': String(b.depth) } as CSSProperties) : {}) }} {...(mark ? { 'data-mark': mark } : {})}>
            {(linkedSpans(b.text, b.links) ?? b.spans).map((s, n) => spanView(s, b.links, n))}
          </Tag>
        );
      }
    case 'divider':
      return b.page ? <p key={key} className="page-break small muted">Saut de page</p> : <hr key={key} />;
    case 'table':
      return (
        <div className="table-wrap" key={key}>
          <table aria-label="Tableau du document" className="table">
            <thead><tr>{b.columns.map((c, n) => <th key={n} scope="col">{c}</th>)}</tr></thead>
            <tbody>{b.rows.map((r, n) => <tr key={n}>{r.cells.map((c, m) => <td key={m}>{linkedView(c, r.links[m] ?? [])}</td>)}</tr>)}</tbody>
          </table>
        </div>
      );
    case 'image':
      return <p key={key} className="page-block page-image" style={{ textAlign: b.align }}><PagePicture block={b} /></p>;
    case 'live':
      return <LiveView key={key} block={b} name={`page-${key ?? 'seul'}`} />;
    case 'locked':
      return <LockedBlock key={key} block={b} />;
  }
}

/** Lecture seule d'une version entière en blocs (retrouver une version, aperçu sans LibreOffice). */
export function NativeReadView({ blocks }: { blocks: readonly NativeBlock[] }) {
  const body = useRef<HTMLDivElement>(null);
  const numbers = useMemo(() => listNumbers(blocks), [blocks]);
  return (
    <div className="native-read-body">
      <PagePlan blocks={blocks} onGo={(i) => body.current?.querySelector(`[data-read-block="${i}"]`)?.scrollIntoView({ block: 'start' })} />
      <div ref={body} className="native-read" data-testid="native-read">
        {blocks.map((b, i) => blockView(b, true, i, numbers[i]))}
      </div>
    </div>
  );
}

/** Un bloc seul, au milieu d'une comparaison ou d'une fusion. */
export function NativeBlockView({ block }: { block: NativeBlock }) {
  return blockView(block, false);
}

const COMPARE_LABEL = { same: 'Identique', changed: 'Modifié', added: 'Ajouté', removed: 'Retiré' } as const;

export interface NativeVersionsCompareProps {
  /** Version la plus ancienne (« avant »). */
  before: NativeDocument;
  after: NativeDocument;
  onClose: () => void;
  /** Repère de l'écran (`data-testid` de la section, `<testId>-summary` du résumé) : éditeur `native-compare`, page du document par défaut. */
  testId?: string;
}

/**
 * Comparaison **en lecture seule** de deux versions : seuls les blocs qui diffèrent sont montrés (avant, après), un tableau modifié
 * ligne par ligne ; les blocs identiques sont seulement comptés. Une version illisible en blocs : refus dit, aucune comparaison.
 */
export function NativeVersionsCompare({ before, after, onClose, testId = 'native-versions-compare' }: NativeVersionsCompareProps) {
  const unreadable = [before, after].find((d) => !d.editable);
  const cmp = useMemo(() => (unreadable ? null : compareNativeVersions(before.blocks, after.blocks)), [before, after, unreadable]);
  const headingId = `${testId}-${after.documentId}`;
  const images = useMemo(() => ({ ...before.pictures, ...after.pictures }), [before, after]);
  return (
    <PagePictures pictures={images}>
      <section className="documents-block" aria-labelledby={headingId} data-testid={testId} data-compare-before={before.version} data-compare-after={after.version}>
        <h4 id={headingId}>Comparer la version {before.version} et la version {after.version} (lecture seule)</h4>
        {unreadable && (
          <p className="banner banner-warning" role="alert" data-native-compare-refusal="true">
            La version {unreadable.version} ne peut pas être lue en blocs : {unreadable.refusal} Comparez les deux versions dans l’éditeur du poste.
          </p>
        )}
        {cmp && (
          <>
            <p className="small" role="status" data-testid={`${testId}-summary`}>
              {plural(cmp.counts.changed, 'modifié', 'modifiés')} · {plural(cmp.counts.added, 'ajouté', 'ajoutés')} · {plural(cmp.counts.removed, 'retiré', 'retirés')} · {plural(cmp.counts.same, 'identique', 'identiques')} ({cmp.counts.same > 1 ? 'non montrés' : 'non montré'})
            </p>
            {cmp.counts.same === cmp.pieces.length && <p className="muted small">Aucune différence entre les deux versions.</p>}
            <ol style={{ listStyle: 'none', padding: 0 }}>
              {cmp.pieces.map((p, i) =>
                p.status === 'same' ? null : (
                  <li key={i} data-compare-status={p.status} style={{ margin: '0 0 12px' }}>
                    <strong>{COMPARE_LABEL[p.status]}</strong>
                    <span className="muted small"> {p.status === 'removed' ? `dans la version ${after.version} (était dans la version ${before.version})` : `dans la version ${after.version}`}</span>
                    {p.status === 'changed' && p.rows ? (
                      <CompareRows columns={(after.blocks[p.after] as TableBlock).columns} rows={p.rows} beforeVersion={before.version} afterVersion={after.version} />
                    ) : p.status === 'changed' ? (
                      <div className="native-compare-sides">
                        <div data-compare-side="before"><span className="small muted">Version {before.version} (avant)</span><NativeBlockView block={before.blocks[p.before]!} /></div>
                        <div data-compare-side="after"><span className="small muted">Version {after.version} (après)</span><NativeBlockView block={after.blocks[p.after]!} /></div>
                      </div>
                    ) : (
                      <NativeBlockView block={p.status === 'added' ? after.blocks[p.after]! : before.blocks[p.before]!} />
                    )}
                  </li>
                ),
              )}
            </ol>
          </>
        )}
        <div className="documents-actions">
          <Button size="sm" variant="ghost" onClick={onClose}>Fermer la comparaison</Button>
        </div>
      </section>
    </PagePictures>
  );
}

/** Tableau modifié, ligne par ligne : une ligne modifiée montre ses cellules avant et après. */
function CompareRows({ columns, rows, beforeVersion, afterVersion }: { columns: readonly string[]; rows: readonly NativeCompareRow[]; beforeVersion: number; afterVersion: number }) {
  return (
    <div className="table-wrap">
      <table aria-label={`Tableau modifié entre les versions ${beforeVersion} et ${afterVersion}`} className="table">
        <thead>
          <tr>
            <th scope="col">État</th>
            {columns.map((c, n) => <th key={n} scope="col">{c}</th>)}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, n) => (
            <tr key={n} data-compare-row={r.status}>
              <td>{COMPARE_LABEL[r.status]}</td>
              {(r.after ?? r.before ?? []).map((_, m) => {
                const was = r.before && withoutSignature(r.before[m] ?? '');
                const now = r.after && withoutSignature(r.after[m] ?? '');
                if (r.status !== 'changed' || was === now) return <td key={m}>{now ?? was}</td>;
                return (
                  <td key={m}>
                    <del title={`Version ${beforeVersion}`}>{was}</del> <ins title={`Version ${afterVersion}`}>{now}</ins>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
