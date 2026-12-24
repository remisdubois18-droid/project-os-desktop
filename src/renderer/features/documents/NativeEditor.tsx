/**
 * Éditeur natif d'un document Word (D-288, tranche Doc-A ; L2.3-e, L2.3-f, L2.3-g, L2.3-i, L2.3-k, S15-a) : la version est lue en
 * blocs par le service (`documents.readNative`), modifiée ici sans programme tiers, puis enregistrée comme **nouvelle version**
 * DOCX immuable (`documents.saveNativeVersion`, refus si une version plus récente existe, avec reprise du brouillon). Depuis D-590, le
 * document entier s'écrit dans une seule page (`components/rich-editor/page/`) ; champs et cellules : texte simple ; valeur reliée à une donnée : signalée,
 * son lien gardé tant que le texte fixe autour d'elle ne change pas ; contenu hors du sous-ensemble : verrouillé, montré avec son
 * motif, gardé tel quel. Le produit ne remplit jamais une décision, une date ni un signataire : un marqueur de valeur absente
 * s'affiche comme un champ vide à saisir par une personne. Exports DOCX (copie à l'identique) et PDF (impression interne).
 * Tranche Doc-H (S15-b) : sur un refus pour version concurrente, « Comparer et fusionner » ouvre `NativeMergePanel` (brouillon et
 * version arrivée comparés bloc par bloc à partir de la version de départ ; conflits au choix de la personne ; nouvelle version).
 * En lecture, « Comparer avec la version N-1 » compare la version lue (par exemple un fichier reçu et importé) à la précédente, en
 * lecture seule (`NativeVersionsCompare`, vue partagée avec la page du document) : rien n’est fusionné ni écrit.
 * Tranche Doc-G (D-288) : une présentation `.pptx` ou un classeur `.xlsx` reçus s'ouvrent dans `SlideTextEditor` ou
 * `SheetCellEditor` ; les pertes sont dites en tête, avant toute saisie (`NativeLosses`) ; même enregistrement, même refus pour
 * version concurrente et même reprise ; comparer, fusionner, reprendre des données et exporter restent réservés au DOCX.
 */
import { OPEN_FORMATS, OPEN_FORMAT_LABELS, type OpenFormat } from '../../../core/documents/open-formats';
import { Sign } from '../../components/icons';
import { MenuButton } from '../../components/Menu';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { NativeBlock, NativeDocument, NativePictures } from '../../../core/contracts/api/documents';
import { portableFileName } from '../../../core/domain/archive-paths';
import { call, type ApiError } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { confirmLeaveGuards, useDirtyGuard } from '../../components/leave-guard';
import { Button, ErrorBanner, FormField, Spinner } from '../../components/ui';
import { concernsDocuments, whileBusy } from './common';
import { arrivedVersion, NativeMergePanel, type VersionRead } from './NativeMergePanel';
// D-288 (natif-vues, CH-389) : lecture, bloc verrouillé et comparaison partagés avec la page du document (une seule vue).
import { NativeReadView, NativeVersionsCompare } from './NativeCompare';
import { draftAgainst, draftChanged, draftEdit, draftForMerge, initialDraft, mergeDraft, nativeEdits, type DraftBlock } from '../../../core/documents/native-draft';
import { alignSavedVersion } from '../../../core/documents/native-merge';
import { PageWidget } from './PageWidget';
import { PagePictures } from '../../components/page-picture';
import { newPictures } from '../../components/rich-editor/page/picture';
import { PageEditor } from '../../components/rich-editor/page/PageEditor';
import type { PageEditorApi } from '../../components/rich-editor/page/PageEditorCore';
// D-288 (Doc-G, ajout) : présentation et classeur reçus, modifiés par réécriture ciblée (même enregistrement, refus et reprise).
import { cellEdits, SheetCellEditor } from './SheetCellEditor';
import { slideEdits, slideOrderChange, SlideTextEditor } from './SlideTextEditor';
import './native-office.css';
// D-288 (Doc-I, ajout) : commentaires et révisions d'un document Word reçu, en-tête et pied, lus en lecture seule.
import { NativeReviewNotes } from './NativeReviewNotes';
import { useRunner } from '../../components/use-runner';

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
function OfficeView({ doc, slideDraft, cellDraft, editing, onSlide, onCell, slideOrder, onSlideOrder }: { doc: NativeDocument; slideDraft: Record<string, string>; cellDraft: Record<string, string>; editing: boolean; onSlide: (key: string, text: string) => void; onCell: (key: string, value: string) => void; slideOrder?: string[] | null; onSlideOrder?: (order: string[]) => void }) {
  if (doc.slides) return <SlideTextEditor slides={doc.slides} draft={slideDraft} editing={editing} onChange={onSlide} order={slideOrder} onOrder={onSlideOrder} />;
  if (doc.sheets) return <SheetCellEditor sheets={doc.sheets} draft={cellDraft} editing={editing} onChange={onCell} />;
  return null;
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
  /** Page qui vient d'être créée (D-590) : ouverte en écriture, curseur dans la page. */
  startInEdit?: boolean;
  /** L'écriture commence ou s'arrête (D-538 : les collègues le voient). */
  onWriting?: (writing: boolean) => void;
}

type ExportFormat = 'docx' | 'pdf' | OpenFormat;
const EXPORT_FORMATS: readonly ExportFormat[] = ['docx', 'pdf', ...OPEN_FORMATS];
const exportLabel = (format: ExportFormat) => (format === 'pdf' ? 'PDF (.pdf)' : format === 'docx' ? 'Document Word (.docx)' : OPEN_FORMAT_LABELS[format]);
const EXTERNAL_HELP = 'Ouverture volontaire dans Word ou LibreOffice (copie de travail) ; la modification revient comme nouvelle version';

export function NativeEditor({ documentId, versionId, projectId, title, writable, onClose, onOpenExternal, startInEdit, onWriting }: NativeEditorProps) {
  const [shown, setShown] = useState<string | undefined>(versionId);
  const doc = useQuery(() => call('documents.readNative', { documentId, ...(shown ? { versionId: shown } : {}) }), [documentId, shown], concernsDocuments(projectId));
  const d = doc.data;
  // La version lue est épinglée : une version arrivée d'un autre poste ou d'un autre auteur ne remplace jamais le brouillon à l'écran.
  useEffect(() => {
    if (!shown && d) setShown(d.versionId);
  }, [d, shown]);
  const first = useRef<string | null>(null);
  if (d) first.current ??= d.versionId;
  if (!d) return doc.error ? <ErrorBanner error={doc.error} /> : <Spinner />;
  return (
    <>
      {/* Une relecture en échec se dit au-dessus : l'éditeur ouvert garde ce qui y est écrit. */}
      <ErrorBanner error={doc.error} />
      <NativeEditorBody key={d.versionId} doc={d} title={title} writable={writable} onClose={onClose} onOpenExternal={onOpenExternal} onShowVersion={setShown} cameFromSave={first.current !== d.versionId} startInEdit={!!startInEdit && d.version === 1 && d.latestVersion === 1} onWriting={onWriting} />
    </>
  );
}

function NativeEditorBody({ doc, title, writable, onClose, onOpenExternal, onShowVersion, startInEdit, cameFromSave, onWriting }: { onWriting: ((writing: boolean) => void) | undefined; startInEdit: boolean; cameFromSave: boolean; doc: NativeDocument; title: string; writable: boolean; onClose: () => void; onOpenExternal: () => void; onShowVersion: (versionId: string | undefined) => void }) {
  const runner = useRunner();
  const { run, busy, error } = runner;
  const [draft, setDraft] = useState<DraftBlock[]>(() => initialDraft(doc));
  /** Images de la version lue, et celles que la personne a ajoutées. */
  const [pictures, setPictures] = useState<NativePictures>(doc.pictures ?? {});
  /** Dernier état rendu par la page : un enregistrement qui a attendu une image lit celui-ci, pas celui de son départ. */
  const latest = useRef({ draft, pictures });
  latest.current = { draft, pictures };
  /** Une image choisie se prépare : elle n'est pas encore dans le brouillon, mais serait perdue en fermant. */
  const [preparing, setPreparing] = useState(false);
  const [note, setNote] = useState('');
  const [editing, setEditing] = useState(startInEdit && writable && doc.editable);
  useEffect(() => onWriting?.(editing), [editing, onWriting]);
  const page = useRef<PageEditorApi | null>(null);
  /** L'écriture prend toute la place : à l'entrée comme à la sortie (version enregistrée comprise), l'écran revient en tête du texte. */
  const top = useRef<HTMLElement>(null);
  const wasEditing = useRef(!cameFromSave && editing);
  useEffect(() => {
    if (cameFromSave || wasEditing.current !== editing) top.current?.scrollIntoView?.({ block: 'start' });
    wasEditing.current = editing;
  }, [editing, cameFromSave]);
  /** Dernière version connue quand la modification a commencé : la base envoyée à l'enregistrement (refus si une autre est arrivée). */
  const lastRead: VersionRead = { version: doc.latestVersion, versionId: doc.latestVersionId };
  const [base, setBase] = useState(lastRead);
  /** Pendant l'enregistrement, la page ne reçoit plus de frappe : ce qui s'écrirait alors serait perdu avec l'ancien éditeur. */
  const [saving, setSaving] = useState(false);
  /** De même pendant l'enregistrement d'une fusion. */
  const [joining, setJoining] = useState(false);
  const [conflict, setConflict] = useState<{ message: string; latest: VersionRead } | null>(null);
  const [other, setOther] = useState<NativeDocument | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  /** Doc-H : version arrivée comparée au brouillon (fusion à l'écran) et leur version commune (`null` : celle du brouillon), ou rien. */
  const [merging, setMerging] = useState<{ theirs: NativeDocument; common: NativeDocument | null } | null>(null);
  /** Version précédente comparée en lecture seule à la version lue, ou rien. */
  const [previous, setPrevious] = useState<NativeDocument | null>(null);
  /** Un bloc déplacé se compare comme retiré d'un endroit et ajouté à l'autre ; la même liste sert à écrire les blocs retenus. */
  const common = merging?.common;
  const mergeBlocks = useMemo(() => (common ? draftAgainst(draft, alignSavedVersion(common.blocks, draft.map((x) => x.block))) : mergeDraft(draft)), [draft, common]);
  const mergeInput = useMemo(() => draftForMerge(mergeBlocks), [mergeBlocks]);
  /** Doc-G : présentation ou classeur reçus (sinon document Word, éditeur par blocs). */
  const office = doc.slides ? 'pptx' : doc.sheets ? 'xlsx' : null;
  const [slideDraft, setSlideDraft] = useState<Record<string, string>>({});
  /** b3-editeur : ordre des diapositives en cours (liste finale des parties), ou rien tant qu'il n'a pas changé. */
  const [slideOrder, setSlideOrder] = useState<string[] | null>(null);
  const [cellDraft, setCellDraft] = useState<Record<string, string>>({});
  const officeEdits = useMemo(() => (doc.slides ? slideEdits(doc.slides, slideDraft, slideOrder) : doc.sheets ? cellEdits(doc.sheets, cellDraft) : []), [doc.slides, doc.sheets, slideDraft, slideOrder, cellDraft]);
  const orderChange = useMemo(() => (doc.slides ? slideOrderChange(doc.slides, slideOrder) : undefined), [doc.slides, slideOrder]);
  const dirty = useMemo(() => (office ? officeEdits.length > 0 || orderChange !== undefined : draftChanged(draft, doc.blocks)), [office, officeEdits, orderChange, draft, doc.blocks]);
  const unsaved = dirty || preparing;
  const canEdit = writable && doc.editable && doc.versionId === doc.latestVersionId;
  const canResume = writable && doc.editable;

  const startEditing = () => {
    setPrevious(null);
    setBase(lastRead);
    setEditing(true);
  };

  const save = async (after: VersionRead): Promise<boolean> => {
    const writing = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setSaving(true);
    const waited = await page.current?.settled();
    const { draft: written, pictures: known } = latest.current;
    // L'image attendue a été refusée, et rien d'autre n'a changé : il n'y a rien à enregistrer.
    if (waited && !office && !draftChanged(written, doc.blocks)) {
      setSaving(false);
      return true;
    }
    setConflict(null);
    const added = newPictures(written.map((x) => x.block), known);
    // Doc-G : seuls les paragraphes ou cellules modifiés sont envoyés ; `blocks` vide.
    const content = doc.slides ? { blocks: [], slides: slideEdits(doc.slides, slideDraft, slideOrder), ...(orderChange ? { slideOrder: orderChange } : {}) } : doc.sheets ? { blocks: [], cells: cellEdits(doc.sheets, cellDraft) } : { blocks: nativeEdits(written), ...(added.length ? { pictures: added } : {}) };
    const saved = await run(
      () => call('documents.saveNativeVersion', { documentId: doc.documentId, baseVersion: after.version, baseVersionId: after.versionId, sourceVersion: doc.version, sourceVersionId: doc.versionId, ...content, ...(note.trim() ? { note: note.trim() } : {}) }),
      (r) => `Version ${r.currentVersion} enregistrée (les versions précédentes sont conservées)`,
      (e: ApiError) => {
        const arrived = arrivedVersion(e);
        if (arrived) setConflict({ message: e.message, latest: arrived });
      },
    );
    setSaving(false);
    // Refusé : la frappe reprend là où elle était.
    if (!saved) window.setTimeout(() => writing?.focus({ preventScroll: true }), 0);
    if (saved) {
      setEditing(false);
      setOther(null);
      onShowVersion(saved.versions[saved.versions.length - 1]?.id);
    }
    return !!saved;
  };
  // Verrouillage de l'espace (FDP-04) : le texte en cours devient une version du document, les précédentes restent.
  useDirtyGuard(editing && unsaved, () => save(base), 'save');
  const close = async () => {
    if (editing && unsaved && !(await confirmLeaveGuards())) return;
    onClose();
  };

  /**
   * Doc-H : relit la dernière version et ouvre la comparaison avec le brouillon (rien n'est écrit avant le choix de la personne). Faites en
   * même temps, les deux versions se comparent depuis leur version commune : ce que la mienne avait déjà changé n'est pas « retiré » par l'autre.
   */
  const openMerge = async () => {
    const { documentId, versionId } = doc;
    const read = await run(async () => {
      const theirs = await call('documents.readNative', { documentId });
      return { theirs, common: await call('documents.readNative', { documentId, versionId: theirs.versionId, commonWith: versionId }) };
    });
    if (read) {
      setOther(null);
      setMerging({ theirs: read.theirs, common: read.common.versionId === versionId || !read.common.editable ? null : read.common });
    }
  };

  /** Version précédente de la version lue, relue en blocs pour une comparaison en lecture seule (rien n'est écrit). */
  const openCompare = async () => {
    const detail = await run(() => call('documents.get', { documentId: doc.documentId }));
    if (!detail) return;
    const prev = detail.versions[detail.versions.findIndex((v) => v.id === doc.versionId) - 1];
    if (!prev) {
      setNotice(`La version ${doc.version - 1} n’est pas disponible : aucune comparaison possible.`);
      return;
    }
    const read = await run(() => call('documents.readNative', { documentId: doc.documentId, versionId: prev.id }));
    if (read) setPrevious(read);
  };

  const showOther = async (arrived: VersionRead) => {
    const read = await run(() => call('documents.readNative', { documentId: doc.documentId, versionId: arrived.versionId }));
    if (read) setOther(read);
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
    page.current?.mapLinked((blk): NativeBlock | null => {
      if ((blk.kind === 'title' || blk.kind === 'heading' || blk.kind === 'field' || blk.kind === 'text') && blk.links.length === 1 && changed.has(blk.links[0]!.key)) {
        const link = blk.links[0]!;
        const value = changed.get(link.key)!;
        if (!blk.text.includes(link.text)) return null;
        n++;
        const text = blk.text.replace(link.text, () => value);
        const links = [{ ...link, text: value }];
        return blk.kind === 'text' ? { ...blk, text, links, spans: text ? [{ kind: 'text', text }] : [] } : { ...blk, text, links };
      }
      if (blk.kind !== 'table') return null;
      let touched = false;
      const rowsOut = blk.rows.map((r) => ({
        ...r,
        cells: r.cells.map((c, m) => {
          const link = r.links[m]?.length === 1 ? r.links[m]![0]! : null;
          if (!link || !changed.has(link.key) || c !== link.text) return c;
          touched = true;
          n++;
          return changed.get(link.key)!;
        }),
      }));
      return touched ? { ...blk, rows: rowsOut } : null;
    });
    setNotice(`${n === 0 ? 'Aucune valeur reliée à reprendre' : `${n} valeur${n > 1 ? 's' : ''} reliée${n > 1 ? 's' : ''} reprise${n > 1 ? 's' : ''} des données`}${rows ? ` ; ${rows} ligne${rows > 1 ? 's' : ''} ajoutée${rows > 1 ? 's' : ''} ou retirée${rows > 1 ? 's' : ''} dans le projet depuis la génération : régénérez le document pour les reprendre` : ''}. Le texte saisi n’est pas modifié.`);
  };

  const exportAs = async (format: ExportFormat) => {
    const label = exportLabel(format);
    const target = await run(() => call('shell.chooseSaveTarget', { title: `Exporter la version ${doc.version} en ${format.toUpperCase()}`, defaultPath: `${portableFileName(title, 'Document', 120)} v${doc.version}.${format}`, filters: [{ name: label, extensions: [format] }] }));
    if (!target) return;
    await run(
      () => call('documents.exportNative', { documentId: doc.documentId, versionId: doc.versionId, format, targetPath: target.path, overwrite: target.replaceConfirmed }),
      (r) => `Version ${r.version} exportée en ${r.format.toUpperCase()} par ${r.engine}, sans programme tiers${r.replaced ? ' (fichier existant remplacé)' : ''} — ${r.path}${r.losses?.length ? `. À savoir : ${r.losses.join(' ; ')}.` : ''}`,
    );
  };

  const headingId = `native-editor-${doc.documentId}`;
  return (
    <section ref={top} className="documents-block" aria-labelledby={headingId} data-testid="native-editor" data-native-version={doc.version} data-native-mode={editing ? 'edit' : 'read'}>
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
        <div className="banner banner-warning" role="alert" data-native-conflict={conflict.latest.version}>
          <p>{conflict.message}</p>
          <div className="documents-actions">
            <Button size="sm" disabled={busy} onClick={() => void showOther(conflict.latest)}>Voir la version {conflict.latest.version}</Button>
            {!office && (
              <Button size="sm" disabled={busy || !canResume} onClick={() => void openMerge()} data-testid="native-merge-open">
                Comparer et fusionner
              </Button>
            )}
            <Button size="sm" variant="primary" disabled={busy || !canResume} onClick={() => void save(conflict.latest)}>
              Enregistrer mon brouillon comme version {conflict.latest.version + 1}
            </Button>
            <Button size="sm" variant="ghost" disabled={busy} onClick={() => { setConflict(null); setMerging(null); setEditing(false); setDraft(initialDraft(doc)); setSlideDraft({}); setSlideOrder(null); setCellDraft({}); }}>
              Abandonner mon brouillon
            </Button>
          </div>
        </div>
      )}
      {merging && (
        <NativeMergePanel
          key={merging.theirs.versionId}
          base={merging.common ?? doc}
          draftFrom={doc}
          mine={mergeInput}
          pictures={pictures}
          theirs={merging.theirs}
          mineEdit={(i, at) => draftEdit(mergeBlocks[i]!, at)}
          note={note}
          writable={canResume}
          onSaved={(saved) => {
            setMerging(null);
            setConflict(null);
            setEditing(false);
            onShowVersion(saved.versions[saved.versions.length - 1]?.id);
          }}
          onBusy={setJoining}
          onCompareAgain={() => void openMerge()}
          onCancel={() => setMerging(null)}
        />
      )}
      {previous && !editing && <NativeVersionsCompare testId="native-compare" before={previous} after={doc} onClose={() => setPrevious(null)} />}
      {other && (
        <div className="documents-block" data-testid="native-other" aria-label={`Version ${other.version} arrivée`}>
          <h4>Version {other.version} arrivée (lecture seule)</h4>
          {other.slides || other.sheets ? <OfficeView doc={other} slideDraft={{}} cellDraft={{}} editing={false} onSlide={() => undefined} onCell={() => undefined} /> : <PagePictures pictures={other.pictures}><NativeReadView blocks={other.blocks} /></PagePictures>}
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
        {!editing && !office && doc.editable && (
          <MenuButton
            floating
            label="Exporter"
            testId="native-export"
            entries={EXPORT_FORMATS.map((f) => ({
              key: f,
              label: `${exportLabel(f)}…`,
              testId: `native-export-${f}`,
              onSelect: () => void exportAs(f),
              ...(f === OPEN_FORMATS[0] ? { separatorBefore: true } : {}),
              ...whileBusy(busy),
            }))}
          />
        )}
        {!editing && !office && doc.editable && doc.version > 1 && !previous ? (
          <MenuButton
            bare
            floating
            label={<Sign kind="more" />}
            ariaLabel="Autres gestes de la version lue"
            testId="native-menu"
            entries={[
              {
                key: 'compare',
                label: <span title="Montre ce qui a changé depuis la version précédente, en lecture seule (rien n’est fusionné ni enregistré)">Comparer avec la version {doc.version - 1}</span>,
                testId: 'native-compare-open',
                onSelect: () => void openCompare(),
                ...whileBusy(busy),
              },
              { key: 'external', label: <span title={EXTERNAL_HELP}>Ouvrir dans l’éditeur du poste</span>, onSelect: onOpenExternal },
            ]}
          />
        ) : (
          <Button variant="ghost" onClick={onOpenExternal} title={EXTERNAL_HELP}>
            Ouvrir dans l’éditeur du poste
          </Button>
        )}
        <Button variant="ghost" disabled={busy} onClick={() => void close()}>
          {editing && unsaved ? 'Fermer sans enregistrer' : 'Fermer'}
        </Button>
      </div>

      {!editing && doc.editable && (office ? <OfficeView doc={doc} slideDraft={{}} cellDraft={{}} editing={false} onSlide={() => undefined} onCell={() => undefined} /> : <PagePictures pictures={doc.pictures}><NativeReadView blocks={doc.blocks} /></PagePictures>)}

      {editing && (
        <div className="native-edit" data-testid="native-edit" inert={saving || joining}>
          {office && <OfficeView doc={doc} slideDraft={slideDraft} cellDraft={cellDraft} editing onSlide={(k, t) => setSlideDraft((x) => ({ ...x, [k]: t }))} onCell={(k, v) => setCellDraft((x) => ({ ...x, [k]: v }))} slideOrder={slideOrder} onSlideOrder={setSlideOrder} />}
          {!office && (
            <PagePictures pictures={pictures}>
              <PageEditor renderWidget={(view) => <PageWidget {...view} />} draft={draft} blocks={doc.blocks} pictures={pictures} onPicture={(id, picture) => {
                latest.current.pictures = { ...latest.current.pictures, [id]: picture };
                setPictures((x) => ({ ...x, [id]: picture }));
              }} onPreparing={setPreparing} onChange={(next) => {
                latest.current.draft = next;
                setDraft(next);
              }} label="Mise en forme du texte" api={page} autoFocus={startInEdit} />
            </PagePictures>
          )}
          <div className="native-save-bar">
            <FormField label="Note de version" htmlFor={`${headingId}-note`} hint="Facultative. La nouvelle version s’ajoute ; aucune version n’est remplacée.">
              <input id={`${headingId}-note`} value={note} onChange={(e) => setNote(e.target.value)} maxLength={2000} />
            </FormField>
            <Button data-shortcut="save" variant="primary" disabled={busy || saving || !unsaved} onClick={() => void save(base)} data-testid="native-save">
              Enregistrer comme version {doc.latestVersion + 1}
            </Button>
          </div>
        </div>
      )}
    </section>
  );
}
