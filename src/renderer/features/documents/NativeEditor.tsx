/**
 * Éditeur natif d'un document Word (D-288, tranche Doc-A ; L2.3-e, L2.3-f, L2.3-g, L2.3-i, L2.3-k, S15-a) : la version est lue en
 * blocs par le service (`documents.readNative`), modifiée ici sans programme tiers, puis enregistrée comme **nouvelle version**
 * DOCX immuable (`documents.saveNativeVersion`, refus si une version plus récente existe, avec reprise du brouillon). Paragraphes
 * libres : éditeur riche (Lexical, `RichEditor`) ; champs, titres et cellules : texte simple ; valeur reliée à une donnée : signalée,
 * son lien gardé tant que le texte fixe autour d'elle ne change pas ; contenu hors du sous-ensemble : verrouillé, montré avec son
 * motif, gardé tel quel. Le produit ne remplit jamais une décision, une date ni un signataire : un marqueur de valeur absente
 * s'affiche comme un champ vide à saisir par une personne. Exports DOCX (copie à l'identique) et PDF (impression interne).
 * Tranche Doc-H (S15-b) : sur un refus pour version concurrente, « Comparer et fusionner » ouvre `NativeMergePanel` (brouillon et
 * version arrivée comparés bloc par bloc à partir de la version de départ ; conflits au choix de la personne ; nouvelle version).
 * En lecture, « Comparer avec la version N-1 » compare la version lue (par exemple un fichier reçu et importé) à la précédente, en
 * lecture seule (`compareNativeVersions`) : rien n'est fusionné ni écrit.
 * Tranche Doc-G (D-288) : une présentation `.pptx` ou un classeur `.xlsx` reçus s'ouvrent dans `SlideTextEditor` ou
 * `SheetCellEditor` ; les pertes sont dites en tête, avant toute saisie (`NativeLosses`) ; même enregistrement, même refus pour
 * version concurrente et même reprise ; comparer, fusionner, reprendre des données et exporter restent réservés au DOCX.
 */
import { useEffect, useMemo, useState } from 'react';
import type { NativeBlock, NativeDocument, NativeEditBlock, NativeLink, NativeSpan } from '../../../core/contracts/api/documents';
import { compareNativeVersions, type NativeCompareRow, type NativeMergeMine } from '../../../core/documents/native-merge';
import { sectionsToWrite } from '../../../core/documents/sources';
import { portableFileName } from '../../../core/domain/archive-paths';
import { parseRichText, renderPlain } from '../../../core/domain/rich-text';
import { call, type ApiError } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { RichEditor } from '../../components/rich-editor/RichEditor';
import { spansToMarks } from '../../components/rich-editor/marks-text';
import { Badge, Button, ErrorBanner, FormField, Spinner } from '../../components/ui';
import { permissionFor } from '../../components/permissions';
import { concernsDocuments, useRunner } from './common';
import { NativeMergePanel } from './NativeMergePanel';
// D-288 (Doc-G, ajout) : présentation et classeur reçus, modifiés par réécriture ciblée (même enregistrement, refus et reprise).
import { cellEdits, SheetCellEditor } from './SheetCellEditor';
import { slideEdits, SlideTextEditor } from './SlideTextEditor';
import './native-office.css';
// D-288 (Doc-I, ajout) : commentaires et révisions d'un document Word reçu, en-tête et pied, lus en lecture seule.
import { NativeReviewNotes } from './NativeReviewNotes';

/** Bloc du brouillon : rang dans la version de départ (`null` : nouveau), bloc courant, modifié ou non. */
export interface DraftBlock {
  key: string;
  from: number | null;
  block: NativeBlock;
  /** Paragraphe libre écrit avec les marques de l'éditeur riche. */
  marks: string | null;
  dirty: boolean;
}

type TableBlock = Extract<NativeBlock, { kind: 'table' }>;
type DraftRow = TableBlock['rows'][number] & { from?: number };

/** Valeur absente : marqueur encore en place (dit par le service), montré comme un champ vide à saisir. */
const isMarker = (b: { text: string; links: readonly NativeLink[] }) => b.links.length === 1 && b.links[0]!.missing && b.links[0]!.text === b.text;

/** Marques d'un paragraphe libre, si leur relecture rend exactement ses passages (sinon il se modifie en texte simple). */
function marksOf(b: Extract<NativeBlock, { kind: 'text' }>): string | null {
  if (b.links.length > 0) return null;
  const marks = spansToMarks(b.spans);
  const read = parseRichText(marks);
  if (b.spans.length === 0) return '';
  if (read.length !== 1 || read[0]!.kind !== 'paragraph') return null;
  const spans = read[0]!.spans;
  const same = spans.length === b.spans.length && spans.every((s, i) => s.kind === b.spans[i]!.kind && s.text === b.spans[i]!.text);
  return same ? marks : null;
}

/** Brouillon de départ d'une version lue (exporté pour l'essai unit-web de v4-suites, rendu réel d'un bloc). */
export function initialDraft(doc: NativeDocument): DraftBlock[] {
  return doc.blocks.map((block, i) => ({
    key: `b${i}`,
    from: i,
    // Chaque ligne d'un tableau garde son rang de départ : ses valeurs reliées gardent leur lien.
    block: block.kind === 'table' ? { ...block, rows: block.rows.map((r, n): DraftRow => ({ ...r, from: n })) } : block,
    marks: block.kind === 'text' ? marksOf(block) : null,
    dirty: false,
  }));
}

/**
 * Demande d'un bloc du brouillon. Sans `at` : un bloc inchangé est gardé à l'octet (`keep`), un bloc modifié ou nouveau est réécrit
 * avec son rang de départ. Avec `at` (fusion, Doc-H) : le bloc est réécrit avec ce rang dans la version arrivée (tableau identique à
 * celui de départ : rangs de lignes gardés), ou sans aucun rang (`null` : valeurs reliées jamais rattachées à un autre texte).
 */
export function draftEdit(d: DraftBlock, at?: number | null): NativeEditBlock {
  const merging = at !== undefined;
  const start = merging ? at : d.from;
  const from = start === null ? {} : { from: start };
  if (!merging && !d.dirty && d.from !== null) return { kind: 'keep', from: d.from };
  const b = d.block;
  switch (b.kind) {
    case 'title':
    case 'heading':
      return { kind: b.kind, text: b.text, ...from };
    case 'field':
      return { kind: 'field', label: b.label, text: b.text, ...from };
    case 'text':
      return d.marks !== null ? { kind: 'text', text: d.marks, marks: true, ...from } : { kind: 'text', text: b.text, ...from };
    case 'table':
      return { kind: 'table', columns: b.columns, rows: (b.rows as DraftRow[]).map((r) => ({ cells: r.cells, ...(r.from !== undefined && start !== null ? { from: r.from } : {}) })), ...from };
    case 'locked':
      return { kind: 'keep', from: start ?? 0 };
  }
}

/** Demande d'enregistrement : un bloc inchangé est gardé à l'octet (`keep`), un bloc modifié ou nouveau est réécrit. */
export function nativeEdits(draft: readonly DraftBlock[]): NativeEditBlock[] {
  return draft.map((d) => draftEdit(d));
}

/** Passages d'un paragraphe écrit avec les marques de l'éditeur riche (lien : « texte (adresse) », comme à l'enregistrement). */
function spansOfMarks(marks: string): { text: string; spans: NativeSpan[] } {
  const read = parseRichText(marks);
  if (read.length === 1 && read[0]!.kind === 'paragraph') {
    const spans = read[0]!.spans.map((s): NativeSpan => (s.kind === 'link' ? { kind: 'text', text: `${s.text} (${s.href})` } : { kind: s.kind, text: s.text }));
    return { text: spans.map((s) => s.text).join(''), spans };
  }
  const text = renderPlain(marks);
  return { text, spans: text ? [{ kind: 'text', text }] : [] };
}

/** Le brouillon tel que la fusion le compare (Doc-H) : chaque bloc avec son rang de départ, lignes de tableau comprises. */
export function draftForMerge(draft: readonly DraftBlock[]): NativeMergeMine[] {
  return draft.map((d): NativeMergeMine => {
    const b = d.block;
    if (b.kind === 'table') {
      const rows = b.rows as DraftRow[];
      return { from: d.from, block: { kind: 'table', columns: b.columns, rows: rows.map((r) => ({ cells: r.cells, links: r.links })) }, rowsFrom: rows.map((r) => r.from ?? null) };
    }
    if (b.kind === 'text' && d.marks !== null && d.dirty) return { from: d.from, block: { kind: 'text', links: [], ...spansOfMarks(d.marks) } };
    // Paragraphe modifié en texte simple : ses passages sont le texte saisi.
    if (b.kind === 'text' && d.dirty) return { from: d.from, block: { ...b, spans: b.text ? [{ kind: 'text', text: b.text }] : [] } };
    return { from: d.from, block: b };
  });
}

function LinkedBadge({ links }: { links: readonly NativeLink[] }) {
  if (links.length === 0) return null;
  return (
    <Badge tone="info" title="Valeur reliée à une donnée du projet : son lien est gardé tant que le texte fixe qui l’entoure ne change pas (écarts avec les données).">
      reliée à la donnée
    </Badge>
  );
}

/** Lecture seule d'une version en blocs (retrouver une version, aperçu sans LibreOffice). */
function NativeReadView({ blocks }: { blocks: readonly NativeBlock[] }) {
  return (
    <div className="native-read" data-testid="native-read">
      {blocks.map((b, i) => {
        if (b.kind === 'title') return <h3 key={i}>{b.text}</h3>;
        if (b.kind === 'heading') return <h4 key={i}>{b.text}</h4>;
        if (b.kind === 'field') return <p key={i}><strong>{b.label} :</strong> {isMarker(b) ? <span className="muted">(à compléter)</span> : b.text}</p>;
        if (b.kind === 'text') return b.text ? <p key={i} style={{ whiteSpace: 'pre-wrap' }}>{b.spans.map((s, n) => (s.kind === 'strong' ? <strong key={n}>{s.text}</strong> : s.kind === 'em' ? <em key={n}>{s.text}</em> : s.kind === 'u' ? <u key={n}>{s.text}</u> : <span key={n}>{s.text}</span>))}</p> : null;
        if (b.kind === 'table') {
          return (
            <div className="table-wrap" key={i}>
              <table className="table">
                <thead><tr>{b.columns.map((c, n) => <th key={n} scope="col">{c}</th>)}</tr></thead>
                <tbody>{b.rows.map((r, n) => <tr key={n}>{r.cells.map((c, m) => <td key={m}>{c}</td>)}</tr>)}</tbody>
              </table>
            </div>
          );
        }
        return b.kind === 'locked' ? <LockedBlock key={i} block={b} /> : null;
      })}
    </div>
  );
}

const COMPARE_LABEL = { same: 'Identique', changed: 'Modifié', added: 'Ajouté', removed: 'Retiré' } as const;

/**
 * Comparaison en lecture seule de la version lue et de la précédente (Doc-H) : seuls les blocs qui diffèrent sont montrés (avant,
 * après), un tableau modifié ligne par ligne ; les blocs identiques sont seulement comptés.
 */
function NativeCompareView({ before, after, onClose }: { before: NativeDocument; after: NativeDocument; onClose: () => void }) {
  const cmp = useMemo(() => (before.editable && after.editable ? compareNativeVersions(before.blocks, after.blocks) : null), [before, after]);
  const plural = (n: number, word: string) => `${n} ${word}${n > 1 ? 's' : ''}`;
  const headingId = `native-compare-${after.documentId}`;
  return (
    <section className="documents-block" aria-labelledby={headingId} data-testid="native-compare" data-compare-before={before.version} data-compare-after={after.version}>
      <h4 id={headingId}>Comparer la version {before.version} et la version {after.version} (lecture seule)</h4>
      {!cmp && (
        <p className="banner banner-warning" role="alert" data-native-compare-refusal="true">
          La version {before.version} ne peut pas être lue en blocs : {before.refusal} Comparez les deux versions dans l’éditeur du poste.
        </p>
      )}
      {cmp && (
        <>
          <p className="small" role="status" data-testid="native-compare-summary">
            {plural(cmp.counts.changed, 'modifié')} · {plural(cmp.counts.added, 'ajouté')} · {plural(cmp.counts.removed, 'retiré')} · {plural(cmp.counts.same, 'identique')} (non montré{cmp.counts.same > 1 ? 's' : ''})
          </p>
          {cmp.pieces.length > 0 && cmp.counts.same === cmp.pieces.length && <p className="muted small">Aucune différence entre les deux versions.</p>}
          <ol style={{ listStyle: 'none', padding: 0 }}>
            {cmp.pieces.map((p, i) =>
              p.status === 'same' ? null : (
                <li key={i} data-compare-status={p.status} style={{ margin: '0 0 12px' }}>
                  <strong>{COMPARE_LABEL[p.status]}</strong>
                  <span className="muted small"> {p.status === 'removed' ? `dans la version ${after.version} (était dans la version ${before.version})` : `dans la version ${after.version}`}</span>
                  {p.status === 'changed' && p.rows ? (
                    <CompareRows columns={(after.blocks[p.after] as Extract<NativeBlock, { kind: 'table' }>).columns} rows={p.rows} beforeVersion={before.version} afterVersion={after.version} />
                  ) : p.status === 'changed' ? (
                    <div className="native-compare-sides">
                      <div data-compare-side="before"><span className="small muted">Version {before.version} (avant)</span><NativeReadView blocks={[before.blocks[p.before]!]} /></div>
                      <div data-compare-side="after"><span className="small muted">Version {after.version} (après)</span><NativeReadView blocks={[after.blocks[p.after]!]} /></div>
                    </div>
                  ) : (
                    <NativeReadView blocks={[p.status === 'added' ? after.blocks[p.after]! : before.blocks[p.before]!]} />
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
  );
}

/** Tableau modifié, ligne par ligne : une ligne modifiée montre ses cellules avant et après. */
function CompareRows({ columns, rows, beforeVersion, afterVersion }: { columns: readonly string[]; rows: readonly NativeCompareRow[]; beforeVersion: number; afterVersion: number }) {
  return (
    <div className="table-wrap">
      <table className="table">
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
                const was = r.before?.[m];
                const now = r.after?.[m];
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

/** Doc-G : pertes dites en tête de l'éditeur d'une présentation ou d'un classeur, avant toute saisie. */
function NativeLosses({ losses }: { losses: readonly string[] }) {
  return (
    <div className="banner banner-warning small native-losses" role="note" data-native-losses="true">
      <strong>Avant de modifier dans Project OS : ce qui ne se modifie pas ici ou n’est pas gardé</strong>
      <ul>
        {losses.map((l, i) => <li key={i}>{l}</li>)}
      </ul>
      <span>La version actuelle reste intacte : l’enregistrement crée une nouvelle version.</span>
    </div>
  );
}

/** Doc-G : présentation ou classeur, en lecture (`editing` faux) ou en saisie. */
function OfficeView({ doc, slideDraft, cellDraft, editing, onSlide, onCell }: { doc: NativeDocument; slideDraft: Record<string, string>; cellDraft: Record<string, string>; editing: boolean; onSlide: (key: string, text: string) => void; onCell: (key: string, value: string) => void }) {
  if (doc.slides) return <SlideTextEditor slides={doc.slides} draft={slideDraft} editing={editing} onChange={onSlide} />;
  if (doc.sheets) return <SheetCellEditor sheets={doc.sheets} draft={cellDraft} editing={editing} onChange={onCell} />;
  return null;
}

function LockedBlock({ block }: { block: Extract<NativeBlock, { kind: 'locked' }> }) {
  return (
    <div className="banner banner-info small" role="note" data-native-locked="true">
      <strong>Passage verrouillé</strong> ({block.reason}) : gardé tel quel. Pour le modifier, ouvrez le document dans l’éditeur du poste.
      {block.preview && <div className="muted">« {block.preview} »</div>}
    </div>
  );
}

export interface NativeEditorProps {
  documentId: string;
  /** Version lue (dernière par défaut). */
  versionId?: string | undefined;
  projectId: string;
  title: string;
  /** Faux : lecture seule (projet clos, document archivé, version ancienne consultée). */
  writable: boolean;
  onClose: () => void;
  /** Ouverture volontaire dans l'éditeur du poste (toujours proposée). */
  onOpenExternal: () => void;
}

export function NativeEditor({ documentId, versionId, projectId, title, writable, onClose, onOpenExternal }: NativeEditorProps) {
  const [shown, setShown] = useState<string | undefined>(versionId);
  const doc = useQuery(() => call('documents.readNative', { documentId, ...(shown ? { versionId: shown } : {}) }), [documentId, shown], concernsDocuments(projectId));
  const d = doc.data;
  // Retouche de la coordination (CH-328) : en espace d'équipe, un compte qui lit le document sans pouvoir l'enregistrer le lit
  // seulement (au lieu d'un refus « FORBIDDEN » à l'enregistrement) ; un droit limité à certains documents (« partial ») garde
  // l'édition, le service tranche pour ce document. Tant que la réponse n'est pas connue : lecture seule.
  const permission = useQuery(() => permissionFor('documents.saveNativeVersion', projectId), [projectId], (n) => n.some((x) => x.entityKind.startsWith('access'))).data;
  const allowed = permission === 'yes' || permission === 'partial';
  // La version lue est épinglée : une version arrivée d'un autre poste ou d'un autre auteur ne remplace jamais le brouillon à l'écran.
  useEffect(() => {
    if (!shown && d) setShown(d.versionId);
  }, [d, shown]);
  if (doc.error) return <ErrorBanner error={doc.error} />;
  if (!d) return <Spinner />;
  return <NativeEditorBody key={d.versionId} doc={d} title={title} writable={writable && allowed} onClose={onClose} onOpenExternal={onOpenExternal} onShowVersion={setShown} />;
}

function NativeEditorBody({ doc, title, writable, onClose, onOpenExternal, onShowVersion }: { doc: NativeDocument; title: string; writable: boolean; onClose: () => void; onOpenExternal: () => void; onShowVersion: (versionId: string | undefined) => void }) {
  const runner = useRunner();
  const { run, busy, error } = runner;
  const [draft, setDraft] = useState<DraftBlock[]>(() => initialDraft(doc));
  const [note, setNote] = useState('');
  const [editing, setEditing] = useState(false);
  /** Dernière version connue quand la modification a commencé : la base envoyée à l'enregistrement (refus si une autre est arrivée). */
  const [base, setBase] = useState(doc.latestVersion);
  const [conflict, setConflict] = useState<{ message: string; latest: number } | null>(null);
  const [other, setOther] = useState<NativeDocument | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  /** Doc-H : version arrivée comparée au brouillon (fusion à l'écran), ou rien. */
  const [merging, setMerging] = useState<NativeDocument | null>(null);
  /** Version précédente comparée en lecture seule à la version lue, ou rien. */
  const [previous, setPrevious] = useState<NativeDocument | null>(null);
  const mergeInput = useMemo(() => draftForMerge(draft), [draft]);
  /** Doc-G : présentation ou classeur reçus (sinon document Word, éditeur par blocs). */
  const office = doc.slides ? 'pptx' : doc.sheets ? 'xlsx' : null;
  const [slideDraft, setSlideDraft] = useState<Record<string, string>>({});
  const [cellDraft, setCellDraft] = useState<Record<string, string>>({});
  const officeEdits = useMemo(() => (doc.slides ? slideEdits(doc.slides, slideDraft) : doc.sheets ? cellEdits(doc.sheets, cellDraft) : []), [doc.slides, doc.sheets, slideDraft, cellDraft]);
  const dirty = useMemo(() => (office ? officeEdits.length > 0 : draft.some((b) => b.dirty || b.from === null) || draft.length !== doc.blocks.length), [office, officeEdits, draft, doc.blocks.length]);
  const canEdit = writable && doc.editable && doc.version === doc.latestVersion;
  const canResume = writable && doc.editable;

  const update = (key: string, change: (b: DraftBlock) => DraftBlock) => setDraft((all) => all.map((b) => (b.key === key ? { ...change(b), dirty: true } : b)));
  const setText = (key: string, text: string) => update(key, (b) => (b.block.kind === 'title' || b.block.kind === 'heading' || b.block.kind === 'field' || b.block.kind === 'text' ? { ...b, block: { ...b.block, text } } : b));
  const setCell = (key: string, row: number, col: number, text: string) =>
    update(key, (b) => (b.block.kind === 'table' ? { ...b, block: { ...b.block, rows: b.block.rows.map((r, n) => (n === row ? { ...r, cells: r.cells.map((c, m) => (m === col ? text : c)) } : r)) } } : b));
  const addRow = (key: string) => update(key, (b) => (b.block.kind === 'table' ? { ...b, block: { ...b.block, rows: [...b.block.rows, { cells: b.block.columns.map(() => ''), links: b.block.columns.map(() => []) }] } } : b));
  const removeRow = (key: string, row: number) => update(key, (b) => (b.block.kind === 'table' ? { ...b, block: { ...b.block, rows: b.block.rows.filter((_, n) => n !== row) } } : b));
  const addParagraph = (after: string) =>
    setDraft((all) => {
      const at = all.findIndex((b) => b.key === after);
      const fresh: DraftBlock = { key: `n${Date.now()}${Math.random().toString(36).slice(2, 6)}`, from: null, block: { kind: 'text', text: '', links: [], spans: [] }, marks: '', dirty: true };
      return [...all.slice(0, at + 1), fresh, ...all.slice(at + 1)];
    });
  const removeBlock = (key: string) => setDraft((all) => all.filter((b) => b.key !== key));

  const startEditing = () => {
    setPrevious(null);
    setBase(doc.latestVersion);
    setEditing(true);
  };

  const save = async (baseVersion: number) => {
    setConflict(null);
    const sourceVersion = doc.version !== baseVersion ? { sourceVersion: doc.version } : {};
    // Doc-G : seuls les paragraphes ou cellules modifiés sont envoyés ; `blocks` vide.
    const content = doc.slides ? { blocks: [], slides: slideEdits(doc.slides, slideDraft) } : doc.sheets ? { blocks: [], cells: cellEdits(doc.sheets, cellDraft) } : { blocks: nativeEdits(draft) };
    const saved = await run(
      () => call('documents.saveNativeVersion', { documentId: doc.documentId, baseVersion, ...sourceVersion, ...content, ...(note.trim() ? { note: note.trim() } : {}) }),
      (r) => `Version ${r.currentVersion} enregistrée (les versions précédentes sont conservées)`,
      (e: ApiError) => {
        const latest = (e.details as { latestVersion?: unknown } | undefined)?.latestVersion;
        if (e.code === 'CONFLICT' && typeof latest === 'number') setConflict({ message: e.message, latest });
      },
    );
    if (saved) {
      setEditing(false);
      setOther(null);
      onShowVersion(saved.versions[saved.versions.length - 1]?.id);
    }
  };

  /** Doc-H : relit la dernière version et ouvre la comparaison avec le brouillon (rien n'est écrit avant le choix de la personne). */
  const openMerge = async () => {
    const latest = await run(() => call('documents.readNative', { documentId: doc.documentId }));
    if (latest) {
      setOther(null);
      setMerging(latest);
    }
  };

  /** Version précédente de la version lue, relue en blocs pour une comparaison en lecture seule (rien n'est écrit). */
  const openCompare = async () => {
    const detail = await run(() => call('documents.get', { documentId: doc.documentId }));
    if (!detail) return;
    const prev = detail.versions.find((v) => v.version === doc.version - 1);
    if (!prev) {
      setNotice(`La version ${doc.version - 1} n’est pas disponible : aucune comparaison possible.`);
      return;
    }
    const read = await run(() => call('documents.readNative', { documentId: doc.documentId, versionId: prev.id }));
    if (read) setPrevious(read);
  };

  const showOther = async () => {
    const latest = await run(() => call('documents.readNative', { documentId: doc.documentId }));
    if (latest) setOther(latest);
  };

  /** L2.3-f : valeurs reliées dont la donnée a changé depuis la génération, reprises dans le brouillon (le texte saisi n'est pas touché). */
  const refreshFromData = async () => {
    const report = await run(() => call('documents.divergences', { documentId: doc.documentId, versionId: doc.versionId }));
    if (!report) return;
    if (report.unavailable) {
      setNotice(report.unavailable);
      return;
    }
    const changed = new Map(report.divergences.filter((x) => x.kind === 'data_changed' && x.referenceValue !== null).map((x) => [x.key, x.referenceValue!]));
    const rows = report.divergences.filter((x) => x.kind === 'row_added' || x.kind === 'row_removed').length;
    let n = 0;
    setDraft((all) =>
      all.map((b) => {
        const blk = b.block;
        if ((blk.kind === 'title' || blk.kind === 'heading' || blk.kind === 'field' || blk.kind === 'text') && blk.links.length === 1 && changed.has(blk.links[0]!.key)) {
          const link = blk.links[0]!;
          const value = changed.get(link.key)!;
          if (!blk.text.includes(link.text)) return b;
          n++;
          return { ...b, dirty: true, block: { ...blk, text: blk.text.replace(link.text, value), links: [{ ...link, text: value }] } };
        }
        if (blk.kind === 'table') {
          let touched = false;
          const rowsOut = blk.rows.map((r) => ({
            ...r,
            cells: r.cells.map((c, m) => {
              const link = r.links[m]?.length === 1 ? r.links[m]![0]! : null;
              if (link && changed.has(link.key) && c === link.text) {
                touched = true;
                n++;
                return changed.get(link.key)!;
              }
              return c;
            }),
          }));
          return touched ? { ...b, dirty: true, block: { ...blk, rows: rowsOut } } : b;
        }
        return b;
      }),
    );
    // Le compte est fait pendant la mise à jour : lu au tour suivant.
    setTimeout(() => setNotice(`${n === 0 ? 'Aucune valeur reliée à reprendre' : `${n} valeur${n > 1 ? 's' : ''} reliée${n > 1 ? 's' : ''} reprise${n > 1 ? 's' : ''} des données`}${rows ? ` ; ${rows} ligne${rows > 1 ? 's' : ''} ajoutée${rows > 1 ? 's' : ''} ou retirée${rows > 1 ? 's' : ''} dans le projet depuis la génération : régénérez le document pour les reprendre` : ''}. Le texte saisi n’est pas modifié.`), 0);
  };

  const exportAs = async (format: 'docx' | 'pdf') => {
    const label = format === 'pdf' ? 'PDF (.pdf)' : 'Document Word (.docx)';
    const target = await run(() => call('shell.chooseSaveTarget', { title: `Exporter la version ${doc.version} en ${format.toUpperCase()}`, defaultPath: `${portableFileName(title, 'Document', 120)} v${doc.version}.${format}`, filters: [{ name: label, extensions: [format] }] }));
    if (!target) return;
    await run(
      () => call('documents.exportNative', { documentId: doc.documentId, versionId: doc.versionId, format, targetPath: target.path, overwrite: target.replaceConfirmed }),
      (r) => `Version ${r.version} exportée en ${r.format.toUpperCase()} par ${r.engine}, sans programme tiers${r.replaced ? ' (fichier existant remplacé)' : ''} — ${r.path}`,
    );
  };

  const headingId = `native-editor-${doc.documentId}`;
  return (
    <section className="documents-block" aria-labelledby={headingId} data-testid="native-editor" data-native-version={doc.version} data-native-mode={editing ? 'edit' : 'read'}>
      <h3 id={headingId}>
        {editing ? `Modifier dans Project OS — version ${doc.version}` : `Version ${doc.version} lue dans Project OS`}
        {doc.version !== doc.latestVersion && <span className="muted small"> (dernière version : {doc.latestVersion})</span>}
      </h3>
      <ErrorBanner error={conflict ? null : error} />
      {!doc.editable && (
        <div className="banner banner-warning" role="status" data-native-refusal="true">
          {doc.refusal}
          <Button size="sm" onClick={onOpenExternal}>Ouvrir dans l’éditeur du poste</Button>
        </div>
      )}
      {doc.editable && doc.losses && doc.losses.length > 0 && <NativeLosses losses={doc.losses} />}
      {doc.editable && !office && <NativeReviewNotes doc={doc} />}
      {notice && <p className="banner banner-info small" role="status" data-native-notice="true">{notice}</p>}
      {conflict && (
        <div className="banner banner-warning" role="alert" data-native-conflict={conflict.latest}>
          <p>{conflict.message}</p>
          <div className="documents-actions">
            <Button size="sm" disabled={busy} onClick={() => void showOther()}>Voir la version {conflict.latest}</Button>
            {!office && (
              <Button size="sm" disabled={busy || !canResume} onClick={() => void openMerge()} data-testid="native-merge-open">
                Comparer et fusionner
              </Button>
            )}
            <Button size="sm" variant="primary" disabled={busy || !canResume} onClick={() => void save(conflict.latest)}>
              Enregistrer mon brouillon comme version {conflict.latest + 1}
            </Button>
            <Button size="sm" variant="ghost" disabled={busy} onClick={() => { setConflict(null); setMerging(null); setEditing(false); setDraft(initialDraft(doc)); setSlideDraft({}); setCellDraft({}); }}>
              Abandonner mon brouillon
            </Button>
          </div>
        </div>
      )}
      {merging && (
        <NativeMergePanel
          key={merging.versionId}
          base={doc}
          mine={mergeInput}
          theirs={merging}
          mineEdit={(i, at) => draftEdit(draft[i]!, at)}
          note={note}
          writable={canResume}
          renderBlock={(b) => <NativeReadView blocks={[b]} />}
          onSaved={(saved) => {
            setMerging(null);
            setConflict(null);
            setEditing(false);
            onShowVersion(saved.versions[saved.versions.length - 1]?.id);
          }}
          onCompareAgain={() => void openMerge()}
          onCancel={() => setMerging(null)}
        />
      )}
      {previous && !editing && <NativeCompareView before={previous} after={doc} onClose={() => setPrevious(null)} />}
      {other && (
        <div className="documents-block" data-testid="native-other" aria-label={`Version ${other.version} arrivée`}>
          <h4>Version {other.version} arrivée (lecture seule)</h4>
          {other.slides || other.sheets ? <OfficeView doc={other} slideDraft={{}} cellDraft={{}} editing={false} onSlide={() => undefined} onCell={() => undefined} /> : <NativeReadView blocks={other.blocks} />}
        </div>
      )}

      <div className="documents-actions documents-toolbar">
        {!editing && canEdit && (
          <Button variant="primary" onClick={startEditing} data-testid="native-start">
            Modifier dans Project OS
          </Button>
        )}
        {editing && !office && (
          <Button disabled={busy} onClick={() => void refreshFromData()} title="Reprend dans le brouillon les valeurs reliées dont la donnée du projet a changé depuis la génération ; le texte saisi n’est pas modifié.">
            Mettre à jour depuis les données
          </Button>
        )}
        {!editing && !office && doc.editable && doc.version > 1 && !previous && (
          <Button disabled={busy} onClick={() => void openCompare()} data-testid="native-compare-open" title="Montre ce qui a changé depuis la version précédente, en lecture seule (rien n’est fusionné ni enregistré)">
            Comparer avec la version {doc.version - 1}
          </Button>
        )}
        {!editing && !office && doc.editable && (
          <>
            <Button disabled={busy} onClick={() => void exportAs('docx')} data-native-export="docx">Exporter en DOCX…</Button>
            <Button disabled={busy} onClick={() => void exportAs('pdf')} data-native-export="pdf">Exporter en PDF…</Button>
          </>
        )}
        <Button variant="ghost" onClick={onOpenExternal} title="Ouverture volontaire dans Word ou LibreOffice (copie de travail) ; la modification revient comme nouvelle version">
          Ouvrir dans l’éditeur du poste
        </Button>
        <Button variant="ghost" disabled={busy} onClick={onClose}>
          {editing && dirty ? 'Fermer sans enregistrer' : 'Fermer'}
        </Button>
      </div>

      {!editing && doc.editable && (office ? <OfficeView doc={doc} slideDraft={{}} cellDraft={{}} editing={false} onSlide={() => undefined} onCell={() => undefined} /> : <NativeReadView blocks={doc.blocks} />)}

      {editing && (
        <div className="native-edit" data-testid="native-edit">
          {office && <OfficeView doc={doc} slideDraft={slideDraft} cellDraft={cellDraft} editing onSlide={(k, t) => setSlideDraft((x) => ({ ...x, [k]: t }))} onCell={(k, v) => setCellDraft((x) => ({ ...x, [k]: v }))} />}
          {!office && draft.map((d, index) => (
            <div key={d.key} className="native-block" data-native-kind={d.block.kind} style={{ margin: '0 0 12px' }}>
              <DraftBlockEditor d={d} index={index} onText={(t) => setText(d.key, t)} onMarks={(m) => update(d.key, (b) => ({ ...b, marks: m }))} onCell={(r, c, t) => setCell(d.key, r, c, t)} onAddRow={() => addRow(d.key)} onRemoveRow={(r) => removeRow(d.key, r)} />
              {d.block.kind !== 'locked' && (
                <div className="documents-actions">
                  <Button size="sm" variant="ghost" onClick={() => addParagraph(d.key)} aria-label={`Ajouter un paragraphe après le bloc ${index + 1}`}>
                    Ajouter un paragraphe ici
                  </Button>
                  {d.block.kind === 'text' && (
                    <Button size="sm" variant="ghost" onClick={() => removeBlock(d.key)} aria-label={`Supprimer le paragraphe ${index + 1}`}>
                      Supprimer ce paragraphe
                    </Button>
                  )}
                </div>
              )}
            </div>
          ))}
          <FormField label="Note de version" htmlFor={`${headingId}-note`} hint="Facultative. La nouvelle version s’ajoute ; aucune version n’est remplacée.">
            <input id={`${headingId}-note`} value={note} onChange={(e) => setNote(e.target.value)} maxLength={2000} />
          </FormField>
          <div className="documents-actions">
            <Button variant="primary" disabled={busy || !dirty} onClick={() => void save(base)} data-testid="native-save">
              Enregistrer comme version {base + 1}
            </Button>
          </div>
        </div>
      )}
    </section>
  );
}

/** Éditeur d'un bloc du brouillon (exporté pour l'essai unit-web de v4-suites : libellé d'une section « à rédiger »). */
export function DraftBlockEditor({ d, index, onText, onMarks, onCell, onAddRow, onRemoveRow }: { d: DraftBlock; index: number; onText: (t: string) => void; onMarks: (m: string) => void; onCell: (row: number, col: number, t: string) => void; onAddRow: () => void; onRemoveRow: (row: number) => void }) {
  const b = d.block;
  const id = `native-${d.key}`;
  if (b.kind === 'locked') return <LockedBlock block={b} />;
  if (b.kind === 'title' || b.kind === 'heading') {
    return (
      <FormField label={b.kind === 'title' ? 'Titre du document' : `Intertitre (bloc ${index + 1})`} htmlFor={id}>
        <div className="input-row">
          <input id={id} value={b.text} onChange={(e) => onText(e.target.value)} style={{ fontWeight: 600 }} />
          <LinkedBadge links={b.links} />
        </div>
      </FormField>
    );
  }
  if (b.kind === 'field') {
    const marker = isMarker(b) && !d.dirty;
    return (
      <FormField label={b.label} htmlFor={id} hint={marker ? 'À saisir par une personne : Project OS ne remplit jamais cette valeur.' : undefined}>
        <div className="input-row">
          <input id={id} value={marker ? '' : b.text} placeholder={marker ? b.text : undefined} onChange={(e) => onText(e.target.value)} data-native-field={b.label} />
          <LinkedBadge links={b.links} />
        </div>
      </FormField>
    );
  }
  if (b.kind === 'text') {
    if (d.marks !== null) {
      return (
        <div>
          <span id={`${id}-label`} className="small muted">Paragraphe {index + 1}</span>
          <RichEditor id={id} value={d.marks} onChange={onMarks} toolbarLabel={`Mise en forme du paragraphe ${index + 1}`} aria-labelledby={`${id}-label`} />
        </div>
      );
    }
    const marker = isMarker(b) && !d.dirty;
    // Mandat D-288, tranche v4-suites (C, doc-b3 et j2b P3) : une section « à rédiger » (marqueur reconnu par la règle unique de
    // `sources.ts`, celle de l'encart « Visas » et de la preuve du jalon) est dite telle, sans le badge « reliée à la donnée ».
    const toWrite = sectionsToWrite([b]) > 0;
    return (
      <FormField label={`Paragraphe ${index + 1}${toWrite ? ' (à rédiger)' : b.links.length ? ' (valeur reliée)' : ''}`} htmlFor={id}>
        <div className="input-row">
          <textarea id={id} rows={Math.min(8, Math.max(2, b.text.split('\n').length))} value={marker ? '' : b.text} placeholder={marker ? b.text : undefined} onChange={(e) => onText(e.target.value)} />
          {!toWrite && <LinkedBadge links={b.links} />}
        </div>
      </FormField>
    );
  }
  if (b.kind !== 'table') return null;
  return (
    <div className="table-wrap" data-native-table={index}>
      <table className="table">
        <thead>
          <tr>
            {b.columns.map((c, n) => <th key={n} scope="col">{c}</th>)}
            <th scope="col"><span className="sr-only">Actions</span></th>
          </tr>
        </thead>
        <tbody>
          {b.rows.map((r, n) => (
            <tr key={n}>
              {r.cells.map((c, m) => (
                <td key={m}>
                  <input aria-label={`${b.columns[m] || `Colonne ${m + 1}`} — ligne ${n + 1} du tableau ${index + 1}`} value={c} onChange={(e) => onCell(n, m, e.target.value)} title={r.links[m]?.length ? 'Valeur reliée à une donnée du projet' : undefined} />
                </td>
              ))}
              <td>
                <Button size="sm" variant="ghost" onClick={() => onRemoveRow(n)} aria-label={`Supprimer la ligne ${n + 1} du tableau ${index + 1}`}>
                  Supprimer
                </Button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <Button size="sm" onClick={onAddRow} aria-label={`Ajouter une ligne au tableau ${index + 1}`}>
        Ajouter une ligne
      </Button>
    </div>
  );
}
