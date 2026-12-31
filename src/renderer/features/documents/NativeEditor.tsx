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
 * Relecture d'ensemble de la version 2 : le texte en cours est gardé toutes les quelques secondes (`components/draft-copy.tsx`) et se
 * reprend après un arrêt ; Ctrl + S enregistre une version sans quitter l'écriture ; pendant l'écriture, tout message (refus, version
 * arrivée) se lit dans la barre du bas, toujours à l'écran.
 */
import { OPEN_FORMATS, OPEN_FORMAT_LABELS, type OpenFormat } from '../../../core/documents/open-formats';
import { Sign } from '../../components/icons';
import { MenuButton } from '../../components/Menu';
import { KEEP_ENTRY } from '../../components/work-templates/KeepTemplateDialog';
import { KeepPageDialog } from './KeepPageDialog';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { MethodDefinition } from '../../../core/contracts/method';
import type { NativeBlock, NativeDocument, NativePictures } from '../../../core/contracts/api/documents';
import { portableFileName } from '../../../core/domain/archive-paths';
import { ApiError, call } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { askConfirm } from '../../components/confirm-dialog';
import { DraftNotKept, ownCopy, useDraftCopy, type DraftCopy } from '../../components/draft-copy';
import { confirmLeaveGuards, useDirtyGuard } from '../../components/leave-guard';
import { Button, ErrorBanner, FormField, Spinner } from '../../components/ui';
import { concernsDocuments, whileBusy } from './common';
import { arrivedVersion, NativeMergePanel, type VersionRead } from './NativeMergePanel';
// D-288 (natif-vues, CH-389) : lecture, bloc verrouillé et comparaison partagés avec la page du document (une seule vue).
import { LiveContext, saveWithToday, useLiveData, type LiveKind, type LiveSetting } from './live/live-context';
import { LiveDialog } from './live/LiveDialog';
import { NativeReadView, NativeVersionsCompare } from './NativeCompare';
import { contentOf, draftAgainst, draftChanged, draftEdit, draftForMerge, initialDraft, mergeDraft, nativeEdits, rebaseDraft, type DraftBlock } from '../../../core/documents/native-draft';
import { alignSavedVersion } from '../../../core/documents/native-merge';
import { pageTooLong } from '../../../core/documents/page-import';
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

/** Texte gardé pendant l'écriture : ce qu'il faut pour le reprendre tel quel. */
interface KeptText {
  v: 1;
  sourceVersionId: string;
  /** Version que l’enregistrement remplacera ; deux personnes ont pu en faire une du même numéro. */
  baseVersionId?: string;
  draft: DraftBlock[];
  /** Images ajoutées et pas encore enregistrées. */
  pictures: NativePictures;
  note: string;
  slideDraft: Record<string, string>;
  slideOrder: string[] | null;
  cellDraft: Record<string, string>;
  /** Dernière version enregistrée sans quitter l'écriture : sans elle, une fusion repartirait de trop loin et déferait un changement. */
  written?: Written;
}
/** Version faite par Ctrl + S pendant l'écriture, et ce qu'elle contient. */
interface Written {
  version: number;
  versionId: string;
  draft: DraftBlock[];
  office: string;
}
interface Resumed extends KeptText {
  id: string;
  baseVersion: number;
  baseVersionId: string;
}

export function resumedText(copy: DraftCopy): Resumed | null {
  try {
    const t = JSON.parse(copy.content) as Partial<KeptText> | null;
    if (t?.v !== 1 || typeof t.sourceVersionId !== 'string' || !Array.isArray(t.draft)) return null;
    // Clés à part de celles que la page donnera, les mêmes dans les deux listes : un bloc ajouté se retrouve dans ce qui a été enregistré.
    const keyed = (blocks: readonly DraftBlock[]) => blocks.map((x) => ({ ...x, key: `r:${x.key}` }));
    const { written, ...kept } = t as KeptText;
    return { ...kept, draft: keyed(kept.draft), ...(written && Array.isArray(written.draft) ? { written: { ...written, draft: keyed(written.draft) } } : {}), id: copy.id, baseVersion: copy.baseVersion, baseVersionId: t.baseVersionId ?? written?.versionId ?? t.sourceVersionId };
  } catch {
    return null;
  }
}

/** Même contenu que ce qui vient d'être enregistré ? Un bloc non touché est le même objet. */
const sameDraft = (a: readonly DraftBlock[], b: readonly DraftBlock[]): boolean =>
  a === b || (a.length === b.length && a.every((d, i) => d === b[i] || (d.from === b[i]!.from && contentOf(d.block) === contentOf(b[i]!.block) && JSON.stringify([d.rowsFrom, d.columnsFrom]) === JSON.stringify([b[i]!.rowsFrom, b[i]!.columnsFrom]))));

export interface NativeEditorProps {
  documentId: string;
  /** Version lue (dernière par défaut). */
  versionId?: string | undefined;
  projectId: string;
  /** Méthode du projet : les vues qu'une page peut montrer (D-717). */
  definition: MethodDefinition;
  title: string;
  /** Faux : lecture seule (projet clos, document archivé, version ancienne consultée). */
  writable: boolean;
  onClose: () => void;
  /** D-880 : l'enregistrement a trouvé le fichier du document abîmé ; la page le relit pour proposer de le rétablir. */
  onDamaged: () => void;
  /** Ouverture volontaire dans l'éditeur du poste (toujours proposée). */
  onOpenExternal: () => void;
  /** Page qui vient d'être créée (D-590) : ouverte en écriture, curseur dans la page. */
  startInEdit?: boolean;
  /** « Modifier dans Project OS » : la version ouverte passe tout de suite en écriture ; la suivante se lit d'abord. */
  write?: boolean;
  /** Texte non enregistré que la personne reprend : l'éditeur s'ouvre en écriture avec lui. */
  resume?: DraftCopy | undefined;
  /** L'écriture commence ou s'arrête (D-538 : les collègues le voient). */
  onWriting?: (writing: boolean) => void;
}

type ExportFormat = 'docx' | 'pdf' | OpenFormat;
const EXPORT_FORMATS: readonly ExportFormat[] = ['docx', 'pdf', ...OPEN_FORMATS];
const exportLabel = (format: ExportFormat) => (format === 'pdf' ? 'PDF (.pdf)' : format === 'docx' ? 'Document Word (.docx)' : OPEN_FORMAT_LABELS[format]);
const EXTERNAL_HELP = 'Ouverture volontaire dans Word ou LibreOffice (copie de travail) ; la modification revient comme nouvelle version';

/** D-715 : le modèle se prend sur la page enregistrée, telle qu'elle se lit. */
const KEEP_AFTER_SAVE = 'Enregistrez la page, puis cliquez « Terminer ».';

export function NativeEditor({ documentId, versionId, projectId, definition, title, writable, onClose, onDamaged, onOpenExternal, startInEdit, write, resume, onWriting }: NativeEditorProps) {
  const resumed = useMemo(() => (resume ? resumedText(resume) : null), [resume]);
  const [shown, setShown] = useState<string | undefined>(resumed?.sourceVersionId ?? versionId);
  const doc = useQuery(() => call('documents.readNative', { documentId, ...(shown ? { versionId: shown } : {}) }), [documentId, shown], concernsDocuments(projectId));
  const d = doc.data;
  /** D-715 : la page lue devient un modèle. */
  const [keeping, setKeeping] = useState(false);
  // La version lue est épinglée : une version arrivée d'un autre poste ou d'un autre auteur ne remplace jamais le brouillon à l'écran.
  useEffect(() => {
    if (!shown && d) setShown(d.versionId);
  }, [d, shown]);
  const first = useRef<string | null>(null);
  if (d) first.current ??= d.versionId;
  if (resume && !resumed) return <ErrorBanner error={new ApiError('VALIDATION', 'Ce brouillon ne peut pas être repris : il vient d’une autre version de Project OS ou il est abîmé. Le document n’a pas changé.')} />;
  if (!d) return doc.error ? <ErrorBanner error={doc.error} /> : <Spinner />;
  return (
    <>
      {/* Une relecture en échec se dit au-dessus : l'éditeur ouvert garde ce qui y est écrit. */}
      <ErrorBanner error={doc.error} />
      <NativeEditorBody key={d.versionId} doc={d} projectId={projectId} definition={definition} title={title} writable={writable} onClose={onClose} onDamaged={onDamaged} onOpenExternal={onOpenExternal} onShowVersion={setShown} cameFromSave={first.current !== d.versionId} startInEdit={(!!startInEdit && d.version === 1 && d.latestVersion === 1) || (!!write && first.current === d.versionId)} resumed={resumed?.sourceVersionId === d.versionId ? resumed : null} onWriting={onWriting} onKeep={() => setKeeping(true)} />
      {keeping && <KeepPageDialog blocks={d.blocks} pictures={d.pictures ?? {}} title={title} projectId={projectId} onClose={() => setKeeping(false)} />}
    </>
  );
}

function NativeEditorBody({ doc, projectId, definition, title, writable, onClose, onDamaged, onOpenExternal, onShowVersion, startInEdit, cameFromSave, resumed, onWriting, onKeep }: { projectId: string; definition: MethodDefinition; onKeep: () => void; onWriting: ((writing: boolean) => void) | undefined; resumed: Resumed | null; startInEdit: boolean; cameFromSave: boolean; doc: NativeDocument; title: string; writable: boolean; onClose: () => void; onDamaged: () => void; onOpenExternal: () => void; onShowVersion: (versionId: string | undefined) => void }) {
  const runner = useRunner();
  const { run, busy, error, setError } = runner;
  const [draft, setDraft] = useState<DraftBlock[]>(() => resumed?.draft ?? initialDraft(doc));
  /** Images de la version lue, et celles que la personne a ajoutées. */
  const [pictures, setPictures] = useState<NativePictures>(() => ({ ...doc.pictures, ...resumed?.pictures }));
  /** Dernier état rendu par la page : un enregistrement qui a attendu une image lit celui-ci, pas celui de son départ. */
  const latest = useRef({ draft, pictures });
  latest.current = { draft, pictures };
  /** Une image choisie se prépare : elle n'est pas encore dans le brouillon, mais serait perdue en fermant. */
  const [preparing, setPreparing] = useState(false);
  const [note, setNote] = useState(resumed?.note ?? '');
  const [editing, setEditing] = useState((startInEdit || !!resumed) && writable && doc.editable);
  /** Entrée volontaire dans l'écriture : le curseur va dans la page. */
  const [focusPage, setFocusPage] = useState(startInEdit || !!resumed);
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
  const [base, setBase] = useState<VersionRead>(resumed ? { version: resumed.baseVersion, versionId: resumed.baseVersionId } : lastRead);
  /** Dernière version enregistrée sans quitter l'écriture (Ctrl + S), et ce qu'elle contient. */
  const [written, setWritten] = useState<Written | null>(resumed?.written ?? null);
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
  const common = merging?.common ?? null;
  /** Enregistré d'ici par Ctrl + S, et rien d'autre avant : le brouillon se compare depuis cette version, bloc pour bloc. */
  const rebased = useMemo(() => (common && written && common.versionId === written.versionId ? rebaseDraft(draft, written.draft, common.blocks) : null), [common, written, draft]);
  /** Version commune plus ancienne que ce que la personne a écrit. */
  const ancestor = common !== null && common.versionId !== written?.versionId;
  const mergeBlocks = useMemo(() => (common && ancestor ? draftAgainst(draft, alignSavedVersion(common.blocks, draft.map((x) => x.block))) : mergeDraft(rebased ?? draft)), [draft, common, ancestor, rebased]);
  const mergeInput = useMemo(() => draftForMerge(mergeBlocks), [mergeBlocks]);
  /** Doc-G : présentation ou classeur reçus (sinon document Word, éditeur par blocs). */
  const office = doc.slides ? 'pptx' : doc.sheets ? 'xlsx' : null;
  const [slideDraft, setSlideDraft] = useState<Record<string, string>>(resumed?.slideDraft ?? {});
  /** b3-editeur : ordre des diapositives en cours (liste finale des parties), ou rien tant qu'il n'a pas changé. */
  const [slideOrder, setSlideOrder] = useState<string[] | null>(resumed?.slideOrder ?? null);
  const [cellDraft, setCellDraft] = useState<Record<string, string>>(resumed?.cellDraft ?? {});
  const officeEdits = useMemo(() => (doc.slides ? slideEdits(doc.slides, slideDraft, slideOrder) : doc.sheets ? cellEdits(doc.sheets, cellDraft) : []), [doc.slides, doc.sheets, slideDraft, slideOrder, cellDraft]);
  const orderChange = useMemo(() => (doc.slides ? slideOrderChange(doc.slides, slideOrder) : undefined), [doc.slides, slideOrder]);
  const officeNow = useMemo(() => (office ? JSON.stringify([officeEdits, orderChange ?? null]) : ''), [office, officeEdits, orderChange]);
  const dirty = useMemo(() => {
    if (written) return office ? written.office !== officeNow : !sameDraft(draft, written.draft);
    return office ? officeEdits.length > 0 || orderChange !== undefined : draftChanged(draft, doc.blocks);
  }, [written, office, officeNow, officeEdits, orderChange, draft, doc.blocks]);
  const unsaved = dirty || preparing;
  const stamp = useMemo(() => ({ draft, pictures, note, slideDraft, slideOrder, cellDraft }), [draft, pictures, note, slideDraft, slideOrder, cellDraft]);
  const copy = useDraftCopy({
    kind: 'document',
    subjectId: doc.documentId,
    baseVersion: base.version,
    dirty: editing && dirty,
    stamp,
    read: () => {
      const known = latest.current.pictures;
      const added = office ? [] : newPictures(latest.current.draft.map((x) => x.block), known);
      const kept: KeptText = { v: 1, sourceVersionId: doc.versionId, baseVersionId: base.versionId, note, slideDraft, slideOrder, cellDraft, draft: office ? [] : latest.current.draft, pictures: Object.fromEntries(added.map((x) => [x.id, known[x.id]!])), ...(written ? { written } : {}) };
      return JSON.stringify(kept);
    },
    // Page devenue illisible en écriture : la copie n'est pas reprise, elle continue d'attendre.
    adopted: writable && doc.editable ? resumed?.id : undefined,
  });
  const canEdit = writable && doc.editable && doc.versionId === doc.latestVersionId;
  const canResume = writable && doc.editable;
  /** D-717 : la dernière version suit le projet ; une version ancienne, ou un document qui ne se modifie plus, garde les données de son fichier. */
  const live = useLiveData(projectId, editing ? draft.map((x) => x.block) : doc.blocks, editing || canEdit);
  const [setting, setSetting] = useState<LiveSetting | null>(null);
  const liveNow = useMemo(() => ({ of: live.of, ...(editing ? { set: setSetting } : {}) }), [live.of, editing]);
  const askLive = (kind: LiveKind, place: (block: NativeBlock) => void) => setSetting({ kind, source: null, apply: place });
  /** Nouvelle version où seules les données du projet changent. */
  const refreshFile = async () => {
    const saved = await run(
      () => saveWithToday(doc),
      (r) => `Version ${r.currentVersion} enregistrée avec les données du moment`,
    );
    const last = saved?.versions.at(-1);
    if (last) onShowVersion(last.id);
  };

  const startEditing = () => {
    setPrevious(null);
    setBase(lastRead);
    setFocusPage(true);
    setEditing(true);
  };

  const now = useRef({ note, slideDraft, slideOrder, cellDraft, orderChange, officeNow });
  now.current = { note, slideDraft, slideOrder, cellDraft, orderChange, officeNow };
  const point = useRef({ base, written });
  point.current = { base, written };

  const closing = useRef(false);
  /** `stay` (Ctrl + S) : la version s'enregistre et l'écriture continue, sans perdre ni le curseur ni ce qui se tape pendant ce temps. */
  const saveOnce = async (chosen: VersionRead | undefined, stay: boolean): Promise<boolean> => {
    // Tout vient d'être enregistré et l'écriture se ferme : l'enregistrement qui attendait n'a plus rien à faire.
    if (closing.current) return true;
    // Lu au moment d'agir : un enregistrement qui a attendu le précédent part de la version que celui-ci vient de faire.
    const { note, slideDraft, slideOrder, cellDraft, orderChange, officeNow } = now.current;
    const written = point.current.written;
    const after = chosen ?? point.current.base;
    const nothingLeft = () => (written ? (office ? written.office === officeNow : sameDraft(latest.current.draft, written.draft)) : false);
    if (chosen === undefined && nothingLeft() && !preparing) return true;
    const writing = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    if (!stay) setSaving(true);
    const waited = await page.current?.settled();
    const { draft: sent, pictures: known } = latest.current;
    // L'image attendue a été refusée, et rien d'autre n'a changé : il n'y a rien à enregistrer.
    if (waited && !office && !(written ? !sameDraft(sent, written.draft) : draftChanged(sent, doc.blocks))) {
      setSaving(false);
      return true;
    }
    setConflict(null);
    const added = newPictures(sent.map((x) => x.block), known);
    // Doc-G : seuls les paragraphes ou cellules modifiés sont envoyés ; `blocks` vide.
    const content = doc.slides ? { blocks: [], slides: slideEdits(doc.slides, slideDraft, slideOrder), ...(orderChange ? { slideOrder: orderChange } : {}) } : doc.sheets ? { blocks: [], cells: cellEdits(doc.sheets, cellDraft) } : { blocks: nativeEdits(sent), ...(added.length ? { pictures: added } : {}) };
    const saved = await run(
      async () => {
        // Dit avant l'envoi, avec la limite : le service, lui, refuserait la demande sans dire pourquoi.
        const refusal = office ? null : pageTooLong(content.blocks, 'page');
        if (refusal) throw new ApiError('VALIDATION', `${refusal} Rien n’a été enregistré.`);
        return call('documents.saveNativeVersion', { documentId: doc.documentId, baseVersion: after.version, baseVersionId: after.versionId, sourceVersion: doc.version, sourceVersionId: doc.versionId, ...content, ...(note.trim() ? { note: note.trim() } : {}) });
      },
      (r) => `Version ${r.currentVersion} enregistrée (les versions précédentes sont conservées)`,
      (e: ApiError) => {
        const arrived = arrivedVersion(e);
        if (arrived) setConflict({ message: e.message, latest: arrived });
        if ((e.details as { damagedCopy?: unknown } | undefined)?.damagedCopy === true) onDamaged();
      },
    );
    setSaving(false);
    // Refusé : la frappe reprend là où elle était.
    if (!saved && !stay) window.setTimeout(() => writing?.focus({ preventScroll: true }), 0);
    const last = saved?.versions[saved.versions.length - 1];
    if (last && stay) {
      const done = { version: last.version, versionId: last.id, draft: sent, office: officeNow };
      point.current = { base: { version: last.version, versionId: last.id }, written: done };
      setWritten(done);
      setBase({ version: last.version, versionId: last.id });
      setNote((x) => (x === note ? '' : x));
      setOther(null);
      setNotice(null);
    } else if (last) {
      closing.current = true;
      copy.drop();
      setEditing(false);
      setOther(null);
      onShowVersion(last.id);
    }
    return !!saved;
  };
  /** L'un après l'autre : un second Ctrl + S, un clic ou le verrouillage attendent le premier au lieu d'entrer en conflit avec lui. */
  const inFlight = useRef<Promise<unknown>>(Promise.resolve());
  const waiting = useRef(0);
  const save = (chosen?: VersionRead, stay = false): Promise<boolean> => {
    waiting.current += 1;
    const next = inFlight.current.then(() => saveNow.current(chosen, stay)).finally(() => void (waiting.current -= 1));
    inFlight.current = next.catch(() => undefined);
    return next;
  };
  const saveNow = useRef(saveOnce);
  saveNow.current = saveOnce;
  /** Fin d'une écriture dont tout est déjà enregistré : la dernière version se montre en lecture. */
  const finish = () => {
    if (!written) return;
    setEditing(false);
    onShowVersion(written.versionId);
  };
  const abandon = async () => {
    if (!(await askConfirm({ title: 'Abandonner votre brouillon ?', message: `Ce que vous avez écrit depuis la version ${base.version} sera effacé. La version ${conflict?.latest.version ?? base.version} s’affichera à la place.`, confirmLabel: 'Abandonner mon brouillon', cancelLabel: 'Continuer à écrire' }))) return;
    const now = await run(() => call('documents.readNative', { documentId: doc.documentId }));
    if (!now) return;
    copy.drop();
    setError(null);
    setConflict(null);
    setMerging(null);
    setOther(null);
    setNotice(null);
    setEditing(false);
    setWritten(null);
    setDraft(initialDraft(doc));
    setPictures(doc.pictures ?? {});
    setNote('');
    setSlideDraft({});
    setSlideOrder(null);
    setCellDraft({});
    onShowVersion(now.versionId);
  };
  // Ctrl + S pendant l'écriture, avant le raccourci commun (`shell/shortcuts.ts`), qui cliquerait le bouton et ferait quitter l'écriture.
  const quickSave = useRef<() => boolean>(() => false);
  quickSave.current = () => {
    // Occupé par un autre enregistrement : celui-ci attend son tour. Occupé par autre chose : rien ne part.
    if (!unsaved || (busy && waiting.current === 0) || saving || joining) return false;
    void save(undefined, true);
    return true;
  };
  useEffect(() => {
    if (!editing) return;
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey || e.repeat || e.key.toLowerCase() !== 's') return;
      if (document.querySelector('[role="dialog"][aria-modal="true"]')) return;
      const at = e.target instanceof Node ? e.target : null;
      if (at && at !== document.body && !top.current?.contains(at)) return;
      if (!quickSave.current()) return;
      e.preventDefault();
      e.stopImmediatePropagation();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [editing]);
  // Verrouillage de l'espace (FDP-04) : le texte en cours devient une version du document, les précédentes restent.
  useDirtyGuard(editing && unsaved, () => save(), 'save');
  const close = async () => {
    if (editing && unsaved && !(await confirmLeaveGuards())) return;
    copy.drop();
    onClose();
  };

  /**
   * Doc-H : relit la dernière version et ouvre la comparaison avec le brouillon (rien n'est écrit avant le choix de la personne). Faites en
   * même temps, les deux versions se comparent depuis leur version commune : ce que la mienne avait déjà changé n'est pas « retiré » par l'autre.
   */
  const openMerge = async () => {
    const { documentId } = doc;
    // Ce que j'ai enregistré en dernier (Ctrl + S), sinon la version d'où part le brouillon.
    const versionId = written?.versionId ?? doc.versionId;
    const read = await run(async () => {
      const theirs = await call('documents.readNative', { documentId });
      return { theirs, common: await call('documents.readNative', { documentId, versionId: theirs.versionId, commonWith: versionId }) };
    });
    if (read) {
      setOther(null);
      setMerging({ theirs: read.theirs, common: read.common.versionId === doc.versionId || !read.common.editable ? null : read.common });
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
        // La mise en forme de la donnée nouvelle est posée à l'enregistrement (D-1493).
        const links = [{ ...link, text: value, spans: undefined }];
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

  // Panneau ouvert depuis la barre du bas : il est plus haut dans la page, l'écran y va.
  const panel = useRef<HTMLDivElement>(null);
  const panelShown = merging?.theirs.versionId ?? other?.versionId ?? null;
  useEffect(() => {
    if (panelShown) panel.current?.scrollIntoView?.({ block: 'start' });
  }, [panelShown]);
  // En lecture, un message naît en tête : la personne qui a cliqué plus bas doit le voir.
  // Hauteur de la barre du bas, messages compris : la page défile assez pour que la ligne écrite reste au-dessus (page-editor.css).
  const bar = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const view = bar.current?.closest<HTMLElement>('.content');
    if (!editing || !bar.current || !view || typeof ResizeObserver === 'undefined') return;
    const watch = new ResizeObserver(([x]) => view.style.setProperty('--native-bar', `${Math.ceil(x!.target.getBoundingClientRect().height)}px`));
    watch.observe(bar.current);
    return () => {
      watch.disconnect();
      view.style.removeProperty('--native-bar');
    };
  }, [editing]);
  const alerts = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!editing && (error || notice)) alerts.current?.scrollIntoView?.({ block: 'nearest' });
  }, [editing, error, notice]);

  const headingId = `native-editor-${doc.documentId}`;
  const version = written?.version ?? doc.version;
  const latestKnown = Math.max(version, doc.latestVersion);
  const messages = (
    <div ref={alerts} className="native-messages">
      <ErrorBanner error={conflict ? null : error} />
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
            <Button size="sm" variant="ghost" disabled={busy} onClick={() => void abandon()} data-testid="native-abandon">
              Abandonner mon brouillon
            </Button>
          </div>
        </div>
      )}
    </div>
  );
  return (
    <section ref={top} className="documents-block" aria-labelledby={headingId} data-testid="native-editor" data-native-version={version} data-native-mode={editing ? 'edit' : 'read'}>
      <h3 id={headingId}>
        {editing ? `Modifier dans Project OS — version ${version}` : `Version ${doc.version} lue dans Project OS`}
        {version !== latestKnown && <span className="muted small"> (dernière version : {latestKnown})</span>}
      </h3>
      {!editing && messages}
      {!doc.editable && (
        <div className="banner banner-warning" role="status" data-native-refusal="true">
          {doc.refusal}
          <Button size="sm" onClick={onOpenExternal}>Ouvrir dans l’éditeur du poste</Button>
        </div>
      )}
      {doc.editable && doc.losses && doc.losses.length > 0 && <NativeLosses losses={doc.losses} />}
      {doc.editable && !office && <NativeReviewNotes doc={doc} />}
      <div ref={panel} className="native-panel">
      {merging && (
        <NativeMergePanel
          key={merging.theirs.versionId}
          base={common && (ancestor || rebased) ? common : doc}
          draftFrom={rebased && common ? common : doc}
          mine={mergeInput}
          pictures={{ ...common?.pictures, ...pictures }}
          theirs={merging.theirs}
          mineEdit={(i, at) => draftEdit(mergeBlocks[i]!, at)}
          note={note}
          writable={canResume}
          onSaved={(saved) => {
            copy.drop();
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
      </div>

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
        {!office && doc.editable && (editing || !previous) ? (
          <MenuButton
            bare
            floating
            label={<Sign kind="more" />}
            ariaLabel="Autres gestes de la version lue"
            testId="native-menu"
            entries={[
              ...(doc.version > 1 && !editing
                ? [
                    {
                      key: 'compare',
                      label: <span title="Montre ce qui a changé depuis la version précédente, en lecture seule (rien n’est fusionné ni enregistré)">Comparer avec la version {doc.version - 1}</span>,
                      testId: 'native-compare-open',
                      onSelect: () => void openCompare(),
                      ...whileBusy(busy),
                    },
                  ]
                : []),
              { key: 'keep', label: KEEP_ENTRY, testId: 'native-keep', onSelect: onKeep, ...(editing && (unsaved || written) ? { disabled: KEEP_AFTER_SAVE } : {}) },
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

      {!editing && live.stale > 0 && (
        <div className="banner banner-info" role="status" data-testid="live-stale">
          <span>Les données du projet ont changé. Cette page montre celles du moment ; le fichier garde celles de la version {doc.version}.</span>{' '}
          <Button size="sm" disabled={busy} onClick={() => void refreshFile()} data-testid="live-refresh">
            Mettre le fichier à jour
          </Button>
        </div>
      )}
      {!editing && doc.editable && (office ? <OfficeView doc={doc} slideDraft={{}} cellDraft={{}} editing={false} onSlide={() => undefined} onCell={() => undefined} /> : <PagePictures pictures={doc.pictures}><LiveContext.Provider value={liveNow}><NativeReadView blocks={doc.blocks} /></LiveContext.Provider></PagePictures>)}

      {editing && (
        <div className="native-edit" data-testid="native-edit" inert={saving || joining} {...ownCopy(copy)}>
          {office && <OfficeView doc={doc} slideDraft={slideDraft} cellDraft={cellDraft} editing onSlide={(k, t) => setSlideDraft((x) => ({ ...x, [k]: t }))} onCell={(k, v) => setCellDraft((x) => ({ ...x, [k]: v }))} slideOrder={slideOrder} onSlideOrder={setSlideOrder} />}
          {!office && (
            <PagePictures pictures={pictures}>
              <LiveContext.Provider value={liveNow}>
              <PageEditor renderWidget={(view) => <PageWidget {...view} />} draft={draft} blocks={doc.blocks} pictures={pictures} onPicture={(id, picture) => {
                latest.current.pictures = { ...latest.current.pictures, [id]: picture };
                setPictures((x) => ({ ...x, [id]: picture }));
              }} onPreparing={setPreparing} onChange={(next) => {
                latest.current.draft = next;
                setDraft(next);
              }} label="Mise en forme du texte" api={page} autoFocus={focusPage} project={projectId} onLive={askLive} />
              </LiveContext.Provider>
              {setting && <LiveDialog projectId={projectId} definition={definition} setting={setting} onClose={() => setSetting(null)} />}
            </PagePictures>
          )}
          <div ref={bar} className="native-save-bar">
            {messages}
            <DraftNotKept copy={copy} />
            <FormField label="Note de version" htmlFor={`${headingId}-note`} hint="Facultative. La nouvelle version s’ajoute ; aucune version n’est remplacée.">
              <input id={`${headingId}-note`} value={note} onChange={(e) => setNote(e.target.value)} maxLength={2000} />
            </FormField>
            {/* Une autre version est arrivée : ce bouton serait refusé à coup sûr, le message au-dessus porte les bons. */}
            {!conflict && (
              <Button data-shortcut="save" variant="primary" disabled={busy || saving || !unsaved} onClick={() => void save()} data-testid="native-save">
                Enregistrer comme version {latestKnown + 1}
              </Button>
            )}
            {written && !unsaved && (
              <Button disabled={busy} onClick={finish} data-testid="native-finish">
                Terminer
              </Button>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
