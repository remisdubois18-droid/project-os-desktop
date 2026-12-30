/**
 * Écrire un modèle dans Project OS (D-622, D-623, D-755) : les blocs et les données du projet à gauche, la page Word, le classeur ou la
 * présentation au centre, les réglages à droite. Un classeur ou une présentation composés ici se recomposent librement ; un fichier venu d'ailleurs se modifie cellule par
 * cellule ou texte par texte. Les zones se rangent autrement au choix de la personne (D-757) : outils en haut, ou page seule. Enregistrer réécrit le brouillon du modèle ; depuis une version publiée, un nouveau brouillon est créé.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ApiParams, ApiResult } from '../../../../core/contracts/api';
import type { Binding, NativePicture, NativePictureInput, NativePictures, TemplateContent, TemplateDetail } from '../../../../core/contracts/api/documents';
import { picturesIn, TEMPLATE_DESIGN_LIMITS, type TemplateAspect, type TemplateDesign, type TemplatePage, type TemplateRunning } from '../../../../core/contracts/api/documents-template-editor';
import { isMinutesTemplate } from '../../../../core/documents/minutes-sources';
import { draftChanged, initialDraft, nativeEdits, rebaseDraft, type DraftBlock } from '../../../../core/documents/native-draft';
import { pageTooLong } from '../../../../core/documents/page-import';
import { placeListInDeck, placeListInWorkbook } from '../../../../core/documents/template-compose';
import { bindingsIn, insertList, insertScalar, linkColumns, readableText, slotsIn, type DataChoice, type ListChoice } from '../../../../core/documents/template-slots';
import { ApiError, call } from '../../../api/client';
import { useQuery } from '../../../api/hooks';
import { useCharter } from '../../../components/charter';
import { askConfirm } from '../../../components/confirm-dialog';
import { DraftNotKept, useDraftCopy, WaitingDrafts, type DraftCopy } from '../../../components/draft-copy';
import { confirmLeaveGuards, useDirtyGuard } from '../../../components/leave-guard';
import { PagePictures } from '../../../components/page-picture';
import { PageEditor } from '../../../components/rich-editor/page/PageEditor';
import type { PageEditorApi, PagePaper, PageSelection } from '../../../components/rich-editor/page/PageEditorCore';
import { newPictures } from '../../../components/rich-editor/page/picture';
import { Sign } from '../../../components/icons';
import { Badge, Button, ErrorBanner, Modal, Spinner } from '../../../components/ui';
import { useRunner } from '../../../components/use-runner';
import { typingSource } from '../../../components/undo/typing-source';
import { UndoButtons } from '../../../components/undo/UndoButtons';
import { tracked, trackChange, trackStep, type UndoStep } from '../../../components/undo/undo-history';
import { AssociationFields, type Association } from '../AssociationFields';
import { concernsDocuments } from '../common';
import { cellEdits, SheetCellEditor } from '../SheetCellEditor';
import { slideEdits, slideOrderChange, SlideTextEditor } from '../SlideTextEditor';
import { PreviewPanel, useMeetings } from '../TemplatePreview';
import { getLook } from '../../../shell/looks';
import { DataPanel } from './DataPanel';
import { RibbonZones, SideZone } from './EditorLooks';
import { DeckComposer } from './DeckComposer';
import { EditorZones, Palette, type Zones } from './EditorZones';
import { Paper, PaperWidget, USUAL_PAGE, type PaperCell } from './PaperWidget';
import { LookSettings, PageSettings, SelectionSettings } from './WordSettings';
import { WORD_BLOCKS, paperStyle } from './word-paper';
import { charterAspect } from '../../../../core/documents/charter';
import { jsonEqual } from '../../../../core/domain/canonical';
import { RunningEditor, runningEdit } from './RunningEditor';
import { KnownPictures } from './SlidePicture';
import { useLastField } from './last-field';
import { BLOCK_DRAG, DATA_DRAG } from '../../../components/rich-editor/page/drag-types';
import { droppedData } from './dropped-data';
import { SheetComposer } from './SheetComposer';
import { PlacedData } from './SlotInput';
import { blocksMoved, changedPart, useSteps } from './use-steps';
import { keptForeign, NOTHING_WRITTEN, type ForeignDraft } from './foreign-steps';
import { useWordSettings } from './word-steps';
import './template-editor.css';
import './studio-frame.css';
import './paper.css';
import './deck-frame.css';
import './sheet-frame.css';

/** Texte gardé pendant l'écriture. Les blocs sont ceux du contenu enregistré dont l'empreinte est `sha256`. */
interface Kept {
  v: 1;
  sha256: string;
  draft: DraftBlock[];
  pictures: NativePictures;
  /** Absent d'un brouillon gardé avant la 0.10.2. */
  running?: TemplateRunning;
  /** Page et allure : absentes d'un brouillon gardé avant la 0.10.4. */
  page?: TemplatePage | null;
  aspect?: NonNullable<TemplateContent['aspect']>;
  design: TemplateDesign | null;
  slideDraft: Record<string, string>;
  slideOrder: string[] | null;
  cellDraft: Record<string, string>;
  bindings: Binding[];
}
interface Resumed extends Kept {
  id: string;
}

/** Brouillon repris, ou la raison pour laquelle il ne peut pas l'être. */
export function resumedTemplate(copy: Pick<DraftCopy, 'id' | 'content'>, content: Pick<TemplateContent, 'sha256' | 'design'>): Resumed | string {
  let kept: Partial<Kept> | null = null;
  try {
    kept = JSON.parse(copy.content) as Partial<Kept> | null;
  } catch {
    // Dit juste après, comme un brouillon d'une autre version.
  }
  if (kept?.v !== 1 || !Array.isArray(kept.draft) || !Array.isArray(kept.bindings)) return 'Ce brouillon ne peut pas être repris : il vient d’une autre version de Project OS ou il est abîmé. Le modèle n’a pas changé.';
  // Une composition est complète à elle seule ; le reste se lit par rapport au fichier dont il part.
  if (kept.sha256 !== content.sha256 && !(kept.design && content.design)) return 'Ce brouillon ne peut pas être repris : le fichier du modèle a changé depuis. Le modèle reste tel quel.';
  return { ...(kept as Kept), draft: kept.draft.map((x) => ({ ...x, key: `r:${x.key}` })), id: copy.id };
}

const BACK = 'Retour aux modèles';
/** Cases du modèle : leur frappe est dans la pile de l'éditeur, « Ctrl + Z » y vaut donc pour tout le modèle. */
const CANVAS_FIELDS = '.template-canvas input, .template-canvas textarea';
const designIds = (d: TemplateDesign): string[] => picturesIn(d).map((p) => p.id);
const logosOf = (r: TemplateRunning | undefined): string[] => [r?.header?.logo, r?.footer?.logo].filter((x) => x !== undefined);

export interface TemplateEditorProps {
  templateId: string;
  versionId: string;
  /** Modèle de compte rendu de réunion : ses données viennent d'une réunion, pas d'une méthode. */
  minutes?: boolean;
  /** Écran où l'on revient. */
  backLabel?: string;
  /** Fin de l'écriture ; `versionId` : version montrée ensuite. */
  onClose: (versionId: string) => void;
}

export function TemplateEditor(props: TemplateEditorProps) {
  const { versionId, onClose } = props;
  // Lu une fois : pendant l'écriture, l'écran fait foi (un fichier changé entre-temps est refusé à l'enregistrement).
  const read = useQuery(() => call('documents.readTemplateContent', { versionId }), [versionId], () => false);
  const [resumed, setResumed] = useState<Resumed | null>(null);
  const [refused, setRefused] = useState<string | null>(null);
  /** Une fois enregistré, un ancien brouillon ne se rapporte plus au contenu lu : il reste gardé et se propose à la réouverture. */
  const [written, setWritten] = useState(false);
  /** Contenu à relire en entier après « Appliquer la charte ». */
  const [dressed, setDressed] = useState<TemplateContent | null>(null);
  const content = dressed ?? read.data;
  if (!content) return <div className="page">{read.error ? <ErrorBanner error={read.error} /> : <Spinner />}</div>;
  if (!content.editable) {
    return (
      <div className="page">
        <div className="banner banner-warning" role="status">{content.refusal}</div>
        <Button onClick={() => onClose(versionId)}>{props.backLabel ?? BACK}</Button>
      </div>
    );
  }
  return (
    <div className="page template-editor" data-testid="template-editor">
      {refused && <ErrorBanner error={{ message: refused }} />}
      {!resumed && !written && (
        <WaitingDrafts kind="template" subjectId={versionId} onResume={(copy) => {
          const found = resumedTemplate(copy, content);
          if (typeof found === 'string') setRefused(found);
          else setResumed(found);
        }} />
      )}
      <Body key={dressed?.sha256 ?? resumed?.id ?? 'new'} {...props} start={content} resumed={dressed ? null : resumed} onSaved={() => setWritten(true)} onDressed={(next) => {
        setWritten(true);
        setDressed(next);
      }} />
    </div>
  );
}

function Body({ templateId, minutes = false, backLabel = BACK, onClose, start, resumed, onSaved, onDressed }: TemplateEditorProps & { start: TemplateContent; resumed: Resumed | null; onSaved: () => void; onDressed: (next: TemplateContent) => void }) {
  const runner = useRunner();
  const { run, busy, error } = runner;
  const detail = useQuery(() => call('documents.getTemplate', { templateId }), [templateId], concernsDocuments(null));
  /** Dernier contenu enregistré : son empreinte est la base du prochain enregistrement. */
  const [saved, setSaved] = useState(start);
  const [bindings, setBindings] = useState<Binding[]>(resumed?.bindings ?? start.bindings);
  const [savedBindings, setSavedBindings] = useState(start.bindings);

  /* Word : la page garde ses rangs d'ouverture ; `written` est ce qui a été enregistré depuis, pour traduire ces rangs. */
  const [draft, setDraft] = useState<DraftBlock[]>(() => resumed?.draft ?? initialDraft(start));
  const [written, setWritten] = useState<DraftBlock[] | null>(null);
  const [pictures, setPictures] = useState<NativePictures>(() => ({ ...start.pictures, ...resumed?.pictures }));
  const [preparing, setPreparing] = useState(false);
  const page = useRef<PageEditorApi | null>(null);
  const [choosing, setChoosing] = useState(false);
  const [saving, setSaving] = useState(false);
  /** Dernier enregistrement avant de fermer : rien ne s'écrit pendant ce temps, ce serait perdu. */
  const [ending, setEnding] = useState(false);
  /** Une image se prépare, ou l'éditeur se ferme : « Annuler » perdrait un geste. */
  const held = preparing || choosing || saving || ending;
  const settings = useWordSettings({ running: resumed?.running ?? start.running, page: resumed?.page ?? start.page ?? null, aspect: resumed?.aspect ?? start.aspect }, page, held);
  const { running, page: sheet, aspect } = settings.value;
  const [selection, setSelection] = useState<PageSelection | null>(null);
  const [cell, setCell] = useState<PaperCell | null>(null);
  /* Composition. */
  const steps = useSteps<TemplateDesign | null>(resumed?.design ?? start.design ?? null);
  const design = steps.value;
  const [part, setPart] = useState(0);
  const [moved, setMoved] = useState(0);
  /* Fichier venu d'ailleurs. */
  const [foreign, setForeign] = useState(() => tracked<ForeignDraft>(resumed ? { slides: resumed.slideDraft, order: resumed.slideOrder, cells: resumed.cellDraft } : NOTHING_WRITTEN));
  const { slides: slideDraft, order: slideOrder, cells: cellDraft } = foreign.now;
  const writeForeign = (change: (now: ForeignDraft) => ForeignDraft) => {
    const source = typingSource();
    const at = Date.now();
    setForeign((t) => trackChange(t, change(t.now), source, at));
  };

  const word = start.format === 'docx';
  const latestSaved = useRef(saved);
  latestSaved.current = saved;
  const latest = useRef({ draft, pictures, running, sheet, aspect, design, bindings });
  latest.current = { draft, pictures, running, sheet, aspect, design, bindings };

  /** Le texte de la page tel que le fichier enregistré le connaît ; `null` : il ne se retrouve pas, la page doit être relue. */
  const ranked = (blocks: readonly DraftBlock[]): DraftBlock[] | null => (written ? rebaseDraft(blocks, written, saved.blocks) : [...blocks]);

  const contentChanged = useMemo(() => {
    if (word && (runningEdit(running, saved.running) || !jsonEqual(sheet, saved.page ?? null) || !jsonEqual(aspect ?? null, saved.aspect ?? null))) return true;
    if (word) return written ? draft !== written && (rebaseDraft(draft, written, saved.blocks)?.some((d, i) => d.dirty || d.from !== i) ?? true) || draft.length !== written.length : draftChanged(draft, start.blocks);
    // L'ordre des champs diffère entre l'écran et le fichier relu : il ne compte pas.
    if (design) return !jsonEqual(design, saved.design);
    if (saved.slides) return slideEdits(saved.slides, slideDraft, slideOrder).length > 0 || slideOrderChange(saved.slides, slideOrder) !== undefined;
    return saved.sheets ? cellEdits(saved.sheets, cellDraft).length > 0 : false;
  }, [word, running, sheet, aspect, draft, written, saved, start.blocks, design, slideDraft, slideOrder, cellDraft]);
  /** Logos et images de diapositive en préparation. */
  const waiting = useRef(new Set<Promise<void>>());
  const track = useCallback((work: Promise<void>) => {
    const settled: Promise<void> = work.catch(() => undefined).then(() => {
      waiting.current.delete(settled);
      setChoosing(waiting.current.size > 0);
    });
    waiting.current.add(settled);
    setChoosing(true);
  }, []);
  const dirty = contentChanged || preparing || choosing;

  const addPicture = useCallback((id: string, picture: NativePicture) => {
    latest.current.pictures = { ...latest.current.pictures, [id]: picture };
    setPictures((x) => ({ ...x, [id]: picture }));
  }, []);
  const nameOf = useCallback((text: string) => readableText(text, bindings), [bindings]);
  const knownPictures = useMemo(() => ({ known: pictures, add: addPicture, busy: choosing, track }), [pictures, addPicture, choosing, track]);
  /** Parmi ces images, citées par leur empreinte, celles que le fichier enregistré n'a pas encore. */
  const unsavedPictures = (ids: readonly string[], known: NativePictures): NativePictureInput[] => [...new Set(ids)].flatMap((id) => (known[id] && !saved.pictures?.[id] ? [{ id, data: known[id].data }] : []));

  /** Champs écrits dans le modèle, relus du texte à l'écran. */
  const allText = useMemo(() => {
    return word ? JSON.stringify([draft.map((d) => d.block), running]) : design ? JSON.stringify(design) : JSON.stringify([saved.slides, saved.sheets, slideDraft, cellDraft]);
  }, [word, draft, running, design, saved.slides, saved.sheets, slideDraft, cellDraft]);
  const slots = useMemo(() => slotsIn(allText), [allText]);
  const placed = bindings.filter((b) => slots.has(b.slot));
  const unlinked = [...slots].filter((s) => !bindings.some((b) => b.slot === s));

  const stamp = useMemo(() => ({ draft, pictures, running, sheet, aspect, design, slideDraft, slideOrder, cellDraft, bindings }), [draft, pictures, running, sheet, aspect, design, slideDraft, slideOrder, cellDraft, bindings]);
  const copy = useDraftCopy({
    kind: 'template',
    subjectId: saved.versionId,
    baseVersion: saved.version,
    dirty,
    stamp,
    read: () => {
      const { draft: blocks, pictures: known, running: edges, sheet: paper, aspect: look, design: composed, bindings: linked } = latest.current;
      const own = word ? ranked(blocks) : [];
      const added = word ? [...newPictures(blocks.map((x) => x.block), known), ...unsavedPictures(logosOf(edges), known)] : composed ? unsavedPictures(designIds(composed), known) : [];
      // Sans rangs sûrs, l'empreinte vide fait refuser la reprise : mieux vaut cela que des blocs mélangés.
      const kept: Kept = { v: 1, sha256: own ? saved.sha256 : '', draft: own ?? blocks, pictures: Object.fromEntries(added.map((x) => [x.id, known[x.id]!])), ...(edges ? { running: edges } : {}), ...(paper ? { page: paper } : {}), ...(look ? { aspect: look } : {}), design: composed, slideDraft, slideOrder, cellDraft, bindings: linked };
      return JSON.stringify(kept);
    },
    adopted: resumed?.id,
  });

  type Content = Pick<ApiParams<'documents.saveTemplateContent'>, 'blocks' | 'pictures' | 'running' | 'page' | 'aspect' | 'design' | 'slides' | 'slideOrder' | 'cells'>;
  const contentToSend = (): Content => {
    const { draft: blocks, pictures: known, running: edges, sheet: paper, aspect: look, design: composed } = latest.current;
    if (word) {
      const own = ranked(blocks);
      if (!own) throw new ApiError('CONFLICT', 'Ce modèle ne peut pas être enregistré d’ici. Copiez votre texte, fermez, puis rouvrez-le. Rien n’a été enregistré.');
      const edits = nativeEdits(own);
      const refusal = pageTooLong(edits, 'page');
      if (refusal) throw new ApiError('VALIDATION', `${refusal} Rien n’a été enregistré.`);
      const change = runningEdit(edges, saved.running);
      const added = [...newPictures(own.map((x) => x.block), known), ...(change ? unsavedPictures(logosOf(edges), known) : [])];
      return { blocks: edits, ...(change ? { running: change } : {}), ...(paper && !jsonEqual(paper, saved.page ?? null) ? { page: paper } : {}), ...(look?.accent && look.second && !jsonEqual(look, saved.aspect ?? null) ? { aspect: look as TemplateAspect } : {}), ...(added.length ? { pictures: added } : {}) };
    }
    if (composed) {
      const added = unsavedPictures(designIds(composed), known);
      return { design: composed, ...(added.length ? { pictures: added } : {}) };
    }
    if (saved.slides) {
      const order = slideOrderChange(saved.slides, slideOrder);
      return { slides: slideEdits(saved.slides, slideDraft, slideOrder), ...(order ? { slideOrder: order } : {}) };
    }
    return { cells: cellEdits(saved.sheets ?? [], cellDraft) };
  };

  const saveOnce = async (): Promise<string | null> => {
    await page.current?.settled();
    await Promise.all(waiting.current);
    const sent = { ...latest.current };
    const base = saved;
    // Texte ou cellules d'un fichier venu d'ailleurs : rien ne s'y écrit pendant l'envoi, la réponse les remplace.
    const hold = !word && !design;
    const at = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    if (hold) setSaving(true);
    const done = await run<ApiResult<'documents.saveTemplateContent'>>(
      async () => call('documents.saveTemplateContent', { versionId: saved.versionId, baseSha256: saved.sha256, ...contentToSend(), bindings: sent.bindings }),
      (r) => (r.versionId === saved.versionId ? 'Modèle enregistré' : `Modèle enregistré : nouveau brouillon, version ${r.version}`),
    );
    if (hold) {
      setSaving(false);
      if (at) window.setTimeout(() => at.isConnected && at.focus({ preventScroll: true }), 0);
    }
    if (!done) return null;
    onSaved();
    // Brouillon suivant d'une version publiée : la copie de l'ancien n'a plus lieu d'être.
    if (done.versionId !== saved.versionId) copy.drop();
    latestSaved.current = done;
    setSaved(done);
    setSavedBindings(sent.bindings);
    if (word) setWritten(sent.draft);
    // Le fichier a pu écarter un caractère que Word n'accepte pas.
    if (word) settings.settle({ running: sent.running, page: sent.sheet, aspect: sent.aspect }, { running: done.running, page: done.page ?? null, aspect: done.aspect });
    if (hold) setForeign((t) => keptForeign(t, base, done));
    return done.versionId;
  };
  /** L'un après l'autre : un second Ctrl + S attend le premier. */
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const now = useRef(saveOnce);
  now.current = saveOnce;
  const save = (): Promise<string | null> => {
    const next = queue.current.then(() => now.current());
    queue.current = next.catch(() => undefined);
    return next;
  };
  // Une donnée placée puis annulée reste connue de l'écran, pour « Rétablir » : seules comptent celles qui sont écrites.
  const unsaved = dirty || !jsonEqual(bindingsIn(allText, bindings), bindingsIn(allText, savedBindings));
  useDirtyGuard(unsaved, async () => (await save()) !== null, 'save');

  const step = (kind: UndoStep) => {
    if (word) return settings.step(kind);
    if (!design) return setForeign((t) => trackStep(t, kind));
    const next = steps.step(kind);
    // Le geste défait était sur une autre feuille ou une autre diapositive : elle se montre.
    if (!next) return;
    setPart(changedPart(design, next, part));
    if (blocksMoved(design, next, part)) setMoved((n) => n + 1);
  };

  const root = useRef<HTMLDivElement>(null);
  const quick = useRef<() => void>(() => undefined);
  quick.current = () => {
    if (unsaved && !busy) void save();
  };
  useEffect(() => {
    // Avant le raccourci commun, qui cliquerait le premier bouton marqué.
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey || e.repeat || e.key.toLowerCase() !== 's') return;
      if (document.querySelector('[role="dialog"][aria-modal="true"]')) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      quick.current();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, []);
  useEffect(() => {
    // Sans rien rendre : ce geste rend une promesse dans les moteurs récents, que l'écran prendrait pour sa fonction de retrait.
    void root.current?.scrollIntoView?.({ block: 'start' });
  }, []);

  const back = async () => {
    if (unsaved && !(await confirmLeaveGuards())) return;
    copy.drop();
    onClose(saved.versionId);
  };
  /** Mène un geste qui ferme l'écriture ; s'il échoue, l'écriture reprend. */
  const ended = async (step: () => Promise<string | null>) => {
    setEnding(true);
    const id = await step();
    if (!id) return setEnding(false);
    copy.drop();
    onClose(id);
  };
  const finish = () => ended(async () => (unsaved ? save() : saved.versionId));

  /** Publier d'ici : la version enregistrée devient utilisable dans les projets. Un refus dit ce qui manque et laisse l'écriture ouverte. */
  const publish = () => ended(async () => {
    const id = unsaved ? await save() : saved.versionId;
    if (!id) return null;
    const done = await run(async () => {
      const check = await call('documents.validateBindings', { versionId: id });
      if (!check.valid) throw new ApiError('VALIDATION', `Le modèle est enregistré, mais pas encore publié. ${check.issues.find((i) => i.severity === 'error')?.message ?? ''}`.trim());
      return call('documents.publishTemplateVersion', { versionId: id });
    }, 'Modèle publié : il est proposé dans les projets');
    return done ? id : null;
  });

  /** D-691 : le modèle prend la charte ; ce qui n'est pas enregistré l'est d'abord. */
  const charter = useCharter();
  const dress = async () => {
    const yes = await askConfirm({ title: 'Appliquer la charte à ce modèle ?', message: `Ses couleurs et ses polices${start.format === 'xlsx' ? '' : ', son logo, son en-tête et son pied de page'} seront remplacés par ceux de la charte. Son texte ne change pas.`, confirmLabel: 'Appliquer la charte', cancelLabel: 'Garder son aspect', danger: false });
    if (!yes) return;
    setEnding(true);
    const id = unsaved ? await save() : saved.versionId;
    const base = latestSaved.current;
    const done = id && (await run(() => call('documents.applyCharter', { versionId: base.versionId, baseSha256: base.sha256 }), 'Charte appliquée'));
    if (!done) return setEnding(false);
    copy.drop();
    onDressed(done);
  };

  /** Aperçu du fichier enregistré : ce qui ne l'est pas l'est d'abord, sinon l'aperçu montrerait un autre texte. */
  const [seen, setSeen] = useState<string | null>(null);
  const look = async () => {
    const id = unsaved ? await save() : saved.versionId;
    if (id) setSeen(id);
  };

  /* ---------------------------------------------------------------- Données */
  const t = detail.data;
  const [asMinutes, setAsMinutes] = useState(minutes || isMinutesTemplate(null, start.bindings));
  const minutesHere = word && !t?.methodKey && asMinutes;
  const catalog = useQuery(
    () => (t?.methodKey && t.typeKey ? call('documents.sources', { methodKey: t.methodKey, typeKey: t.typeKey }) : minutesHere ? call('documents.sources', { usage: 'minutes' }) : Promise.resolve(null)),
    [t?.methodKey, t?.typeKey, minutesHere],
  );
  const meetings = useMeetings(minutesHere && seen !== null);
  const field = useLastField();
  const [hint, setHint] = useState<string | null>(null);
  const link = (next: Binding[]) => {
    latest.current.bindings = next;
    setBindings(next);
  };
  /** Colonnes d'un graphique ou d'une frise. */
  const linkList = (choice: ListChoice): string[] => {
    const made = linkColumns(latest.current.bindings, slots, choice);
    link(made.bindings);
    return made.row;
  };
  /** Relie une donnée et rend ce qui s'écrit. */
  const linkValue = (choice: DataChoice): string => {
    const made = insertScalar(latest.current.bindings, slots, choice);
    link(made.bindings);
    return made.text;
  };
  /** Bloc de diapositive choisi : il reçoit la donnée avant le dernier champ écrit. */
  const placer = useRef<((text: string, fresh: boolean) => boolean) | null>(null);
  const deck = design?.kind === 'pptx';
  const onValue = (choice: DataChoice) => {
    const made = insertScalar(latest.current.bindings, slots, choice);
    if (!(deck && placer.current?.(made.text, false)) && !field.insert(made.text) && !(deck && placer.current?.(made.text, true))) {
      if (!word) {
        setHint('Cliquez d’abord dans le modèle, à l’endroit où placer la donnée.');
        return;
      }
      page.current?.insertText(made.text);
    }
    setHint(null);
    link(made.bindings);
  };
  const onList = (choice: ListChoice) => {
    const made = insertList(latest.current.bindings, slots, choice);
    if (word) page.current?.insertBlocks([{ kind: 'table', columns: made.header, rows: [{ cells: made.row, links: made.row.map(() => []) }] }]);
    else if (design) {
      const list = { label: choice.label, header: made.header, row: made.row };
      if (design.kind === 'xlsx') {
        const done = placeListInWorkbook(design, Math.min(part, design.sheets.length - 1), list);
        if (!done) return setHint('Ce classeur a déjà toutes ses feuilles : supprimez-en une avant d’ajouter cette liste.');
        steps.change(done.design);
        setPart(done.sheet);
      } else {
        const done = placeListInDeck(design, Math.min(part, design.slides.length - 1), list);
        if (!done) return setHint(design.slides[part]?.kind === 'free' ? 'Cette diapositive a déjà tous ses blocs : supprimez-en un avant d’ajouter cette liste.' : 'Cette présentation a déjà toutes ses diapositives : supprimez-en une avant d’ajouter cette liste.');
        steps.change(done.design);
        setPart(done.slide);
      }
    }
    setHint(null);
    link(made.bindings);
  };
  const maxColumns = word ? 8 : design ? (design.kind === 'xlsx' ? TEMPLATE_DESIGN_LIMITS.columns : TEMPLATE_DESIGN_LIMITS.tableColumns) : 0;

  // Lue à l'ouverture : changer les zones pendant l'écriture referait la page. Un fichier venu d'ailleurs n'a ni blocs ni réglages.
  const [editorLook] = useState(() => getLook('editor'));
  const [chosenBlock, setChosenBlock] = useState<string | null>(null);
  /** Image ou tableau choisi dans la page, ou bloc d'une diapositive. */
  const chosenKey = selection?.widget ? selection.key : chosenBlock;
  /** Ce qui manque avant de publier se règle dans la zone des données : elle s'ouvre seule. */
  const toSettle = t && !t.methodKey && !minutesHere ? 'method' : unlinked.length > 0 ? 'link' : null;
  const layout = word || design ? editorLook : 'zones';
  const [zones, setZones] = useState<Zones>({ blocks: null, settings: null });
  const blocksZone = useCallback((el: HTMLElement | null) => setZones((z) => ({ ...z, blocks: el })), []);
  const settingsZone = useCallback((el: HTMLElement | null) => setZones((z) => ({ ...z, settings: el })), []);
  const zonesValue = useMemo(() => ({ ...zones, onChosen: setChosenBlock }), [zones]);
  const paperPage = sheet ?? USUAL_PAGE;
  const readError = detail.error ?? catalog.error;
  const paperValue = useMemo(() => ({ page: paperPage, onCell: setCell }), [paperPage]);
  const dropped = useRef(onValue);
  dropped.current = onValue;
  const paper: PagePaper | undefined = word
    ? {
        style: paperStyle(paperPage, aspect),
        above: running && <RunningEditor kind="header" value={running} saved={saved.running} onChange={(next) => settings.change({ running: next })} />,
        below: running && <RunningEditor kind="footer" value={running} saved={saved.running} onChange={(next) => settings.change({ running: next })} />,
        steps: settings.steps,
        onSelection: setSelection,
        droppedBlock: (transfer) => transfer.getData(BLOCK_DRAG),
        onDropped: (transfer) => {
          const choice = droppedData(transfer.getData(DATA_DRAG));
          if (choice) dropped.current(choice);
        },
      }
    : undefined;
  const publishes = !!t && (!!t.methodKey || minutesHere) && (saved.status === 'draft' || unsaved);
  const charterHere = charter.data?.charter && saved.takesCharter && (
    <Button size="sm" disabled={busy || ending} onClick={() => void dress()} data-testid="template-charter">Appliquer la charte…</Button>
  );

  return (
    <EditorZones.Provider value={zonesValue}>
    <div ref={root} className="template-studio">
      <header className="template-editor-head">
        <Button variant="ghost" onClick={() => void back()} data-testid="template-back"><Sign kind="back" /> {backLabel}</Button>
        <h1>{start.name}</h1>
        <Badge tone={saved.status === 'published' ? 'success' : 'info'}>{saved.status === 'published' ? `Publiée v${saved.version}` : `Brouillon v${saved.version}`}</Badge>
        <span className="small muted" role="status">{unsaved ? 'Modifications non enregistrées' : 'Tout est enregistré'}</span>
        <div className="template-editor-actions">
          <UndoButtons compact history={word ? settings.history : design ? steps.history : foreign.history} onStep={step} disabled={held} fields={CANVAS_FIELDS} />
          <Button data-shortcut="save" disabled={busy || !unsaved} onClick={() => void save()} data-testid="template-save">Enregistrer</Button>
          <Button disabled={busy} onClick={() => void look()} data-testid="template-look">Voir avec un vrai projet</Button>
          <Button variant={publishes ? 'secondary' : 'primary'} disabled={busy} onClick={() => void finish()} title={unsaved ? 'Enregistre, puis ferme' : undefined} data-testid="template-finish">Terminer</Button>
          {publishes && <Button variant="primary" disabled={busy} onClick={() => void publish()} title="Le modèle devient utilisable dans les projets" data-testid="template-publish">Publier</Button>}
        </div>
      </header>
      <div className="template-editor-messages">
        <ErrorBanner error={error ?? (layout === 'page' ? readError : null)} />
        {hint && <p className="banner banner-info small" role="status">{hint}</p>}
        <DraftNotKept copy={copy} />
        {saved.status === 'published' && <p className="banner banner-info small" role="note">La version {saved.version} publiée ne change pas. Votre premier enregistrement crée un nouveau brouillon.</p>}
        {saved.losses && saved.losses.length > 0 && (
          <div className="banner banner-warning small" role="note">
            <strong>Ce fichier vient d’un autre logiciel : ce qui ne se modifie pas ici</strong>
            <ul>{saved.losses.map((l, i) => <li key={i}>{l}</li>)}</ul>
          </div>
        )}
      </div>
      {layout === 'ribbon' && <RibbonZones blocks={blocksZone} settings={settingsZone} inert={ending} openFor={chosenKey} />}
      <div className="template-editor-body" data-look={layout} inert={ending}>
        <SideZone className="template-side" label={layout === 'ribbon' ? 'Données' : 'Blocs et données'} button={layout === 'page' ? 'Ajouter un bloc ou une donnée' : null} openFor={toSettle}>
          {layout !== 'ribbon' && <div ref={blocksZone} />}
          <DataPanel
            catalog={t ? (t.methodKey || minutesHere ? catalog.data : null) : undefined}
            choose={t && <ChooseData t={t} word={word} onMinutes={() => setAsMinutes(true)} />}
            placed={placed}
            unlinked={unlinked}
            maxColumns={maxColumns}
            draggable={word || !!design}
            onValue={onValue}
            onList={onList}
          />
          <ErrorBanner error={readError} />
        </SideZone>
        <div className="template-canvas" onFocusCapture={field.onFocus} inert={saving}>
          <PlacedData value={bindings}>
          {word && (
            <KnownPictures value={knownPictures}>
            <Paper.Provider value={paperValue}>
            <Palette blocks={WORD_BLOCKS.map((b) => ({ ...b, onAdd: () => page.current?.addBlock(b.key) }))} />
            <SelectionSettings selection={selection} page={paperPage} pageApi={page.current} cell={cell} accent={aspect?.accent ?? null} />
            <PageSettings page={sheet} onChange={(next) => settings.change({ page: next })} />
            {aspect && <LookSettings aspect={aspect} usual={charterAspect(charter.data?.charter)} changeable={!!saved.takesCharter} onChange={(next) => settings.change({ aspect: next })}>{charterHere}</LookSettings>}
            <PagePictures pictures={pictures}>
              <PageEditor
                renderWidget={(view) => <PaperWidget {...view} />}
                draft={draft}
                blocks={start.blocks}
                pictures={pictures}
                onPicture={addPicture}
                nameOf={nameOf}
                onPreparing={setPreparing}
                onChange={(next) => {
                  latest.current.draft = next;
                  setDraft(next);
                }}
                label="Mise en forme du texte"
                api={page}
                autoFocus
                paper={paper}
              />
            </PagePictures>
            </Paper.Provider>
            </KnownPictures>
          )}
          {design?.kind === 'xlsx' && (
            <KnownPictures value={knownPictures}>
              <SheetComposer design={design} onChange={steps.change} current={part} onCurrent={setPart} value={linkValue} typed={field.insert} charter={charterHere} />
            </KnownPictures>
          )}
          {design?.kind === 'pptx' && (
            <KnownPictures value={knownPictures}>
              <DeckComposer design={design} onChange={steps.change} current={part} onCurrent={setPart} data={{ catalog: catalog.data, link: linkList, value: linkValue }} placer={placer} moved={moved} typed={field.insert} charter={charterHere} />
            </KnownPictures>
          )}
          </PlacedData>
          {!design && saved.slides && <SlideTextEditor slides={saved.slides} draft={slideDraft} editing onChange={(k, v) => writeForeign((x) => ({ ...x, slides: { ...x.slides, [k]: v } }))} order={slideOrder} onOrder={(order) => writeForeign((x) => ({ ...x, order }))} />}
          {!design && saved.sheets && <SheetCellEditor sheets={saved.sheets} draft={cellDraft} editing onChange={(k, v) => writeForeign((x) => ({ ...x, cells: { ...x.cells, [k]: v } }))} />}
        </div>
        {(word || design) && layout !== 'ribbon' && <SideZone className="template-side is-settings" label="Réglages" button={layout === 'page' ? 'Réglages' : null} zone={settingsZone} openFor={chosenKey} />}
      </div>
      {seen && (
        <Modal title="Aperçu du modèle" wide onClose={() => setSeen(null)} footer={<Button variant="primary" onClick={() => setSeen(null)}>Fermer</Button>}>
          <PreviewPanel pages real version={{ id: seen, bindings: savedBindings }} methodKey={t?.methodKey ?? null} minutes={minutesHere} meetings={meetings} />
        </Modal>
      )}
    </div>
    </EditorZones.Provider>
  );
}

/** Modèle sans méthode : d'où viennent ses données ? */
function ChooseData({ t, word, onMinutes }: { t: TemplateDetail; word: boolean; onMinutes: () => void }) {
  const [value, setValue] = useState<Association | null>(null);
  const { run, error, busy } = useRunner();
  return (
    <div className="template-choose">
      <p className="small">Choisissez la méthode des projets qui utiliseront ce modèle. Ses données pourront alors être placées ici.</p>
      <ErrorBanner error={error} />
      <AssociationFields idPrefix="template-choose" value={value} onChange={setValue} allowNone={false} />
      <Button size="sm" disabled={busy || !value?.typeKey} onClick={() => value && void run(() => call('documents.associateTemplate', { templateId: t.id, methodKey: value.methodKey, typeKey: value.typeKey }), 'Méthode choisie')}>
        Choisir cette méthode
      </Button>
      {word && (
        <>
          <p className="small">Pour un compte rendu, les données viennent de la réunion.</p>
          <Button size="sm" variant="ghost" onClick={onMinutes}>C’est un compte rendu de réunion</Button>
        </>
      )}
    </div>
  );
}
