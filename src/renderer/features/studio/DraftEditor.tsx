/**
 * Éditeur de brouillon de méthode (UC-07, UC-08, UC-09, UC-10, UC-12) : édition locale, validation
 * en continu par le noyau (`methods.validate`) avec erreurs cliquables, enregistrement explicite
 * (`methods.updateDraft`), simulation et publication confirmée (`methods.publish`).
 * Studio 2 : configuration des modules validée par les modules eux-mêmes (`*.validateConfig`, bloquante pour la
 * publication) et impact documentaire affiché avant publication (`documents.checkMethodVersion`, D-3).
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { MethodVersionRecord } from '../../../core/contracts/entities';
import type { Issue } from '../../../core/contracts/errors';
import type { MethodDefinition } from '../../../core/contracts/method';
import { canonicalJson } from '../../../core/domain/canonical';
import { countProblems, moduleIssuesOf, problemsFromReports, reviewButtonLabel, translateDetails, type Problem } from '../../../core/studio/issue-text';
import { afterLeaveGuards, answerClose, registerClosePresenter, useDirtyGuard, useLockSave } from '../../components/leave-guard';
import { isLibraryKey } from '../../../core/studio/library';
import { simulateMethod, type SimulationReport } from '../../../core/studio/simulation';
import type { ApiParams } from '../../../core/contracts/api';
import { ApiError, call, toApiError } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { Sign } from '../../components/icons';
import { typingRecord } from '../../components/typing-record';
import { Badge, Button, ErrorBanner, Modal, Spinner, TabGroups, Tabs } from '../../components/ui';
import { useToast } from '../../components/toast';
import { reconcileCriticality, setCriticality } from '../../../core/studio/criticality';
import { projectLayoutType, withProjectFields, withProjectForm } from '../../../core/studio/form-layout';
import { FieldsEditor } from './FieldsEditor';
import { addStep, citedStepKeys, collectOtherStepKeys, duplicateStep, moveStep, moveStepTo, removeStep, renameStep, restoreStepKeyed, stepCitations, type RemovedStep } from '../../../core/studio/editing';
import { ABANDON_LABEL, FRISE, needsTrialReminder, publishErrorMessage, TRY_LABEL, triedMark } from './mots-methodes';
import { SIMULATION_TRIAL_LINK } from './trial-view';
import { TrialPanel } from './TrialPanel';
import { FormLayoutEditor } from './FormLayoutEditor';
import { ModulesEditor } from './ModulesEditor';
import { FindingsList, Sandbox } from './SimulationPanel';
import { DeliverableGaps } from './DeliverableGaps';
import { CloseDialog } from './CloseDialog';
import { PublishDialog, type TemplateImpact } from './PublishDialog';
import { ArchiveDraftDialog } from './ArchiveDialogs';
import { ProblemSummary } from './ProblemSummary';
import { TypesEditor } from './TypesEditor';
import { DashboardEditor } from './DashboardEditor';
import { PhasesEditor, ViewsEditor } from './ViewsPhasesEditor';
import { ADD_STEP_FOCUS, PhaseTimeline } from './PhaseTimeline';
import { ProjectFieldsRules, RulesEditor } from './RulesEditor';
import { StepPanel, type PanelFocusRequest } from './StepPanel';
import { citationsSentence, defaultStepName, REMOVE_REASSURANCE, removeStepTitle, stepAddedMessage, stepDuplicatedMessage, stepMovedMessage, stepRemovedMessage, stepRestoredMessage, stepRestoredRenamedMessage } from './step-messages';
import { WorkflowsEditor } from './WorkflowsEditor';
import { studioInserts } from '../registry';
import type { StudioInsertTarget } from '../types';
import { STATUS_LABELS } from './labels';
import { focusFirst } from './focus';
import { Fold } from './Fold';
import { fid, INITIAL_PLACE, pathSegments, stepIndexOf, targetOf, type EditorTab, type ProjectSection, type SettingsPlace } from './paths';
import { RevealContext, type RevealRequest } from './reveal-context';
import { AdaptList } from './AdaptList';
import { MODE_LABELS, SETTINGS_GROUPS, type EditorMode } from './settings-groups';
import { canRedo, canUndo, emptyHistory, recordChange, redoChange, undoChange, type History } from './undo-history';

const PROJECT_SECTIONS: { key: ProjectSection; label: string }[] = [
  { key: 'fields', label: 'Champs' },
  { key: 'layout', label: 'Mise en page de la fiche' },
];

/** Champ de saisie qui a le focus (texte, nombre, date, zone de texte), ou `null` : sert à regrouper une frappe en une seule entrée de « Annuler ». */
function typingSource(): Element | null {
  if (typeof document === 'undefined') return null;
  const el = document.activeElement;
  return el && el.matches('input:not([type="checkbox"]):not([type="radio"]), textarea') ? el : null;
}

/** Erreur d'API dont les problèmes détaillés sont traduits : un enregistrement refusé ne montre jamais de message zod en anglais. */
const inFrench = (e: ApiError): ApiError => new ApiError(e.code, e.message, translateDetails(e.details));

/** Enregistrement refusé avant un archivage : la fenêtre d'archivage dit que rien n'est archivé, puis la raison (problèmes gardés). */
const notArchived = (e: ApiError): ApiError => new ApiError(e.code, `Le brouillon n’a pas pu être enregistré : il n’est pas archivé. ${e.message}`, e.details);

function safeSimulate(def: MethodDefinition): SimulationReport | null {
  try {
    return simulateMethod(def);
  } catch {
    return null;
  }
}

/**
 * Écrit le brouillon (V1 sans comptes ni droits, D-428 : appel direct). `null` n'est plus rendu, le type le garde pour l'écran.
 */
export async function writeDraft(params: ApiParams<'methods.updateDraft'>): Promise<MethodVersionRecord | null> {
  return call('methods.updateDraft', params);
}

/** Région des problèmes : cible du bouton « Vérifier la méthode (n problèmes) » de l'en-tête (E05). */
const PROBLEMS_REGION_ID = 'studio-problems-region';

export { PublishDialog } from './PublishDialog';

export function DraftEditor({
  methodKey,
  version,
  onBack,
  onPublished,
  tryOnOpen = false,
}: {
  methodKey: string;
  version: string;
  /** Ouvre « Essayer ma méthode » dès que le brouillon est chargé, une seule fois (SM-29, Demande D1 de SM-25). */
  tryOnOpen?: boolean;
  onBack: () => void;
  onPublished: (record: MethodVersionRecord) => void;
}) {
  const toast = useToast();
  const record = useQuery(() => call('methods.get', { key: methodKey, version }), [methodKey, version], () => false);
  const [def, setDefState] = useState<MethodDefinition | null>(null);
  // « Annuler / Rétablir » (STU-09 ; mots choisis par le propriétaire le 21/12/2026, comme le menu Édition) : états d'avant chaque modification du brouillon, pour tout retrait comme pour toute saisie.
  const history = useRef<History<MethodDefinition>>(emptyHistory());
  const undoRef = useRef<() => void>(() => undefined);
  const redoRef = useRef<() => void>(() => undefined);
  const shortcutsOffRef = useRef(false);
  const typingStep = useRef<string | null>(null);
  const [historyNote, setHistoryNote] = useState('');
  const [saved, setSaved] = useState<string>('');
  // stu-T5a : empreinte du brouillon tel qu'il a été lu ou enregistré ici ; envoyée à l'enregistrement (jamais d'écrasement
  // silencieux d'une modification faite ailleurs entre-temps).
  const [baseChecksum, setBaseChecksum] = useState<string | null>(null);
  const [conflict, setConflict] = useState<MethodVersionRecord | null>(null);
  const [conflictError, setConflictError] = useState<ApiError | null>(null);
  const [tab, setTab] = useState<EditorTab>('general');
  const [typeIndex, setTypeIndex] = useState(0);
  const [workflowIndex, setWorkflowIndex] = useState(0);
  // Problèmes rendus par le noyau : structure de la méthode ET blocs de modules, contrôlés par les modules installés
  // (écart EC-15) — une seule source, la même que pour la publication.
  const [issues, setIssues] = useState<Issue[]>([]);
  const [impact, setImpact] = useState<TemplateImpact[] | null>(null);
  const [impactError, setImpactError] = useState<ApiError | null>(null);
  const [validating, setValidating] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  const [publishing, setPublishing] = useState(false);
  // Essai à l'écran (UC-12) : fenêtre ouverte, et marque de la dernière définition ouverte dans l'essai (rappel avant publication).
  const [trying, setTrying] = useState(false);
  const [tried, setTried] = useState<string | null>(null);
  // « Abandonner ce brouillon », écrire et publier : toujours offerts (V1 sans comptes ni droits, D-428).
  const canAbandon = true;
  const [archiving, setArchiving] = useState(false);
  // Erreur propre à la fenêtre d'archivage (constat 17) : jamais celle d'un enregistrement refusé plus tôt.
  const [archiveError, setArchiveError] = useState<ApiError | null>(null);
  const savedChecksumRef = useRef<string | null>(null);
  const pendingFocus = useRef<string[] | null>(null);
  // Frise des étapes (SM-09) : étape choisie, annonce, mises au point demandées, retrait annulable, clés des autres versions.
  const canEdit = true;
  // Publier (SM-10, ARB-I-11).
  const canPublish = true;
  // Fermeture de la fenêtre (SM-10, ARB-R-17) : dialogue à trois choix, ouvert quand le processus principal le demande.
  const [closeAsk, setCloseAsk] = useState(false);
  const dirtyRef = useRef(false);
  const saveRef = useRef<() => Promise<boolean>>(async () => false);
  const [selectedStep, setSelectedStep] = useState<string | null>(null);
  const [announcement, setAnnouncementText] = useState('');
  const [announcementId, setAnnouncementId] = useState(0);
  // Chaque geste est annoncé, même avec un texte identique au précédent (la frise vide puis remplit sa région).
  const setAnnouncement = (text: string) => {
    setAnnouncementText(text);
    setAnnouncementId((n) => n + 1);
  };
  // Toutes les clés d'étape vues pendant la session (y compris les étapes retirées) : jamais reprises par une étape neuve.
  const sessionStepKeys = useRef(new Set<string>());
  const [timelineFocus, setTimelineFocus] = useState<string | null>(null);
  const [panelFocus, setPanelFocus] = useState<PanelFocusRequest | null>(null);
  const [removing, setRemoving] = useState<string | null>(null);
  const [undo, setUndo] = useState<{ removed: RemovedStep; label: string } | null>(null);
  const [otherKeys, setOtherKeys] = useState<string[]>([]);
  const [otherKeysError, setOtherKeysError] = useState(false);
  // ERG-01 : une bascule visible remplace les deux replis. La vue simple (frise et étape) à l'ouverture ; les réglages avancés
  // montrent les dix parties, chacune avec une seule fiche ouverte (`place`).
  const [mode, setMode] = useState<EditorMode>('simple');
  const [place, setPlace] = useState<SettingsPlace>(INITIAL_PLACE);
  // Champ à déplier dans la liste des champs affichée (un problème ou un lien y mène) ; `n` distingue deux demandes de suite.
  const [fieldReveal, setFieldReveal] = useState<{ index: number; n: number } | null>(null);
  // Chemin à montrer aux lignes repliées plus profondes (prérequis d'un jalon) : voir `reveal-context.ts`.
  const [reveal, setReveal] = useState<RevealRequest | null>(null);
  // Numéro de la demande, toujours croissant ; la demande est effacée une fois servie (une liste montée plus tard ne la rejoue pas).
  const revealSeq = useRef(0);
  const clearReveal = () => {
    setFieldReveal(null);
    setReveal(null);
  };
  // Brouillon modifié : définition affichée différente de la dernière enregistrée. Seul critère de la confirmation de
  // sortie, pour « Retour aux méthodes » comme pour la garde de sortie.
  const dirty = def !== null && canonicalJson(def) !== saved;
  dirtyRef.current = dirty;

  // Garde de fermeture : tant que cet éditeur est affiché, une fermeture de la fenêtre avec un brouillon modifié ouvre le
  // dialogue ; sans modification, la fenêtre se ferme directement (leave-guard.ts répond sans rien demander).
  useEffect(() => registerClosePresenter({ guarded: true, dirty: () => dirtyRef.current, ask: () => setCloseAsk(true) }), []);

  // Garde de sortie (U-11, MC71-UA-5 ; RCI-05) : l'éditeur passe par le registre commun des saisies non enregistrées. Le cadre de
  // l'espace le consulte avant d'ouvrir une autre rubrique, un projet ou une entrée du cadre, et au nouveau clic sur « Méthodes » ;
  // même confirmation que « Retour aux méthodes » et que tous les autres formulaires. Retirée au démontage de l'éditeur.
  // Verrouillage de l'espace (FDP-04) : le brouillon est enregistré, comme par « Enregistrer » ; la garde de sortie ne le propose pas.
  useDirtyGuard(() => dirtyRef.current);
  useLockSave(dirty, () => saveRef.current());

  // ERG-10 : la hauteur de la barre fixe est publiée à la feuille de style (`--studio-bar`), pour que ni la liste de gauche des
  // réglages ni un élément amené à l'écran (bloc des problèmes, champ mis au point) ne se retrouvent cachés dessous.
  const barObserver = useRef<ResizeObserver | null>(null);
  const barRef = useCallback((bar: HTMLElement | null) => {
    barObserver.current?.disconnect();
    barObserver.current = null;
    if (typeof document === 'undefined' || typeof ResizeObserver === 'undefined') return;
    const root = document.documentElement;
    if (!bar) {
      root.style.removeProperty('--studio-bar');
      return;
    }
    const publish = () => root.style.setProperty('--studio-bar', `${Math.ceil(bar.getBoundingClientRect().height)}px`);
    barObserver.current = new ResizeObserver(publish);
    barObserver.current.observe(bar);
    publish();
  }, []);

  // Ctrl+Z annule la dernière modification, Ctrl+Y (ou Ctrl+Maj+Z) la rétablit. Dans un champ de saisie, le raccourci reste celui du champ (il défait la
  // frappe) ; quand une fenêtre est ouverte (publication, essai, confirmation), il ne fait rien ici.
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
      const key = e.key.toLowerCase();
      const redo = key === 'y' || (key === 'z' && e.shiftKey);
      if (key !== 'z' && !redo) return;
      const target = e.target instanceof Element ? e.target : null;
      if (target?.closest('input:not([type="checkbox"]):not([type="radio"]), textarea, [contenteditable="true"], [role="dialog"]')) return;
      if (shortcutsOffRef.current || document.querySelector('[role="dialog"]')) return;
      e.preventDefault();
      (redo ? redoRef : undoRef).current();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    if (record.data && def === null) {
      setDefState(record.data.definition);
      setSaved(canonicalJson(record.data.definition));
      setBaseChecksum(record.data.checksum);
    }
  }, [record.data, def]);
  const methodUid = record.data?.methodUid ?? null;
  // « Créer et essayer ma méthode » (SM-29, Demande D1 de SM-25) : l'essai s'ouvre une seule fois, dès que le brouillon est chargé. Placé avant
  // les retours anticipés de l'écran (même nombre de crochets à chaque rendu) ; mêmes gestes que `openTrial`.
  const autoTried = useRef(false);
  useEffect(() => {
    if (!tryOnOpen || autoTried.current || def === null) return;
    autoTried.current = true;
    setTried(triedMark(def));
    setPublishing(false);
    setTrying(true);
  }, [tryOnOpen, def]);

  // ARB-I-12 : une étape neuve ou dupliquée ne reprend jamais la clé d'une version antérieure. Clés d'étape de toutes les
  // autres versions de la méthode et de celles de ses ancêtres (copies), lues une fois à l'ouverture.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const keys = await collectOtherStepKeys(
          methodKey,
          version,
          () => call('methods.list', { includeDrafts: true }),
          (key, v) => call('methods.get', { key, version: v }),
        );
        if (!cancelled) setOtherKeys(keys);
      } catch {
        if (!cancelled) setOtherKeysError(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [methodKey, version]);

  // Validation en continu par le noyau (source de vérité), avec un léger délai de saisie.
  useEffect(() => {
    if (!def) return;
    let cancelled = false;
    setValidating(true);
    const timer = setTimeout(() => {
      call('methods.validate', { definition: def }).then(
        (r) => {
          if (!cancelled) {
            setIssues(r.issues);
            setValidating(false);
          }
        },
        (e) => {
          if (!cancelled) {
            setIssues([{ message: toApiError(e).message }]);
            setValidating(false);
          }
        },
      );
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [def]);

  const pendingProblemsFocus = useRef(false);
  const focusProblemsRegion = () => {
    const region = document.getElementById(PROBLEMS_REGION_ID);
    if (!region) return;
    pendingProblemsFocus.current = false;
    region.scrollIntoView?.({ block: 'nearest' });
    region.focus();
  };
  useEffect(() => {
    if (pendingProblemsFocus.current) focusProblemsRegion();
    if (pendingFocus.current) {
      const ids = pendingFocus.current;
      pendingFocus.current = null;
      // Hors d'une page (rendu d'essai sans navigateur), il n'y a rien à mettre au point.
      if (typeof requestAnimationFrame === 'function')
        requestAnimationFrame(() => {
          focusFirst(ids);
          clearReveal();
        });
    }
  });

  const report = useMemo(() => (def ? safeSimulate(def) : null), [def]);
  // Une liste unique (ARB-I-28) : erreurs de validation (bloquantes) puis alertes de simulation (à vérifier).
  const problems = useMemo(() => problemsFromReports(issues, report?.findings ?? [], def ?? undefined), [issues, report, def]);
  const blockingCount = countProblems(problems).blocking;
  const moduleIssues = useMemo(
    () => moduleIssuesOf(issues),
    [issues],
  );
  // V-19 : problèmes des modules réglés sous « Types d'éléments » (risques et problèmes, qualité…), dits sur le titre du bloc replié.
  const insertIssues = moduleIssues.filter((i) => !/^modules\.(?:risks|finance|meetings|starter)\b/.test(i.path ?? '')).length;

  if (record.error) return <ErrorBanner error={record.error} />;
  if (!record.data || !def) return <Spinner />;
  if (record.data.status !== 'draft') {
    return (
      <div className="banner banner-warning">
        Cette version est {STATUS_LABELS[record.data.status].toLowerCase()} : elle ne peut plus être modifiée.{' '}
        <Button size="sm" onClick={onBack}>
          Retour aux méthodes
        </Button>
      </div>
    );
  }

  /** Toute modification du brouillon passe par ici : l'état d'avant est gardé pour « Annuler » (STU-09). */
  const setDef = (next: MethodDefinition) => {
    if (next === def) return;
    // Le champ « Nom de l'étape » est le même pour toutes les étapes : une frappe dans une autre étape ouvre une nouvelle entrée.
    if (typingStep.current !== stepKey) history.current = { ...history.current, lastSource: null };
    typingStep.current = stepKey;
    history.current = recordChange(history.current, def, typingSource(), Date.now());
    setHistoryNote('');
    setDefState(next);
  };
  const stepBack = (direction: 'undo' | 'redo') => {
    const r = direction === 'undo' ? undoChange(history.current, def) : redoChange(history.current, def);
    if (!r) return;
    history.current = r.history;
    setDefState(r.state);
    // Le bandeau « Annuler le retrait » d'une étape ne vaut plus quand l'étape est revenue par « Annuler » ; sinon il reste.
    if (undo && r.state.phases.some((p) => p.key === undo.removed.step.key)) setUndo(null);
    setHistoryNote(direction === 'undo' ? 'Dernière modification annulée.' : 'Modification rétablie.');
  };
  undoRef.current = () => stepBack('undo');
  redoRef.current = () => stepBack('redo');
  shortcutsOffRef.current = busy || trying || publishing || archiving || closeAsk || conflict !== null || removing !== null;

  /** Ouvre une partie des réglages avancés (bascule, liste « Ce que vous pouvez adapter »). */
  const openTab = (next: EditorTab) => {
    setMode('advanced');
    setTab(next);
    // Le bouton cliqué disparaît avec la vue simple : le focus va au panneau de la partie ouverte (mis au point après le rendu).
    pendingFocus.current = [`studio-tab-${next}`];
  };

  /** Un chemin de la méthode mène à son réglage : réglages avancés, partie, fiche et champ. */
  const navigate = (path: string | undefined) => {
    const t = targetOf(path);
    setMode('advanced');
    setTab(t.tab);
    if (t.typeIndex !== undefined) setTypeIndex(t.typeIndex);
    if (t.workflowIndex !== undefined) setWorkflowIndex(t.workflowIndex);
    const step = typeof t.phasesItem === 'number' ? def.phases[t.phasesItem] : undefined;
    setPlace((current) => ({
      ...current,
      ...(step ? { phasesItem: { step: step.key } } : typeof t.phasesItem === 'string' ? { phasesItem: t.phasesItem } : {}),
      ...(t.viewIndex !== undefined ? { viewIndex: t.viewIndex } : {}),
      ...(t.typeSection ? { typeSection: t.typeSection } : {}),
      ...(t.projectSection ? { projectSection: t.projectSection } : {}),
    }));
    const n = ++revealSeq.current;
    // La criticité du projet se règle dans le champ qu'elle désigne : c'est lui qu'on déplie.
    const criticalityField = pathSegments(path)[0] === 'projectCriticality' ? def.projectFields.findIndex((f) => f.key === def.projectCriticality?.field) : -1;
    const fieldIndex = t.fieldIndex ?? (criticalityField >= 0 ? criticalityField : undefined);
    setFieldReveal(fieldIndex !== undefined ? { index: fieldIndex, n } : null);
    setReveal({ segments: pathSegments(path), n });
    const ids = [...t.ids, `studio-tab-${t.tab}`];
    pendingFocus.current = ids;
    // Rien ne change à l'écran (même partie, même fiche déjà ouverte) : aucun rendu ne viendra, la mise au point se fait ici.
    requestAnimationFrame(() => {
      if (pendingFocus.current !== ids) return;
      pendingFocus.current = null;
      focusFirst(ids);
      clearReveal();
    });
  };

  /** Un problème mène à son élément : l'étape dans la frise, sinon la partie, la fiche et le champ des réglages avancés. */
  const goToProblem = (problem: Problem) => {
    const index = stepIndexOf(problem.path);
    const phase = index === null ? undefined : def.phases[index];
    if (phase) {
      selectStep(phase.key);
      // Le problème vise un réglage d'un point de validation (un prérequis replié, son texte) : la ligne se déplie et reçoit le focus.
      const segments = pathSegments(problem.path);
      if (segments.length > 4) {
        setReveal({ segments, n: ++revealSeq.current });
        pendingFocus.current = targetOf(problem.path).ids;
      }
      return;
    }
    // Intégration g41 (PARCOURS E09, SM-30 D1) : un document ou une réunion attendu ouvre l'étape qui le porte.
    const element = /^(deliverables|expectedMeetings)\[(\d+)\]/.exec(problem.path ?? '');
    const owner = element ? (element[1] === 'deliverables' ? def.deliverables : def.expectedMeetings)?.[Number(element[2])]?.phase : undefined;
    if (owner && def.phases.some((p) => p.key === owner)) return selectStep(owner);
    navigate(problem.path);
  };

  /** Conflit (stu-T5a) : relit la version actuelle (soumise au droit de lecture) et ouvre le choix. */
  const openConflict = async () => {
    setConflictError(null);
    try {
      setConflict(await call('methods.get', { key: methodKey, version }));
    } catch (e) {
      setError(toApiError(e));
    }
  };

  /**
   * Enregistre le brouillon. Un refus (autre qu'un conflit) va à `report` : le bandeau de l'éditeur, ou la fenêtre d'archivage
   * pour « Enregistrer puis archiver » (jamais d'échec caché sous elle). Un conflit ferme la publication et l'archivage avant
   * d'ouvrir le choix « Brouillon modifié ailleurs » : jamais deux fenêtres l'une sous l'autre.
   */
  const save = async (base: string | null = baseChecksum, report: (e: ApiError) => void = setError): Promise<boolean> => {
    setBusy(true);
    setError(null);
    setConflictError(null);
    try {
      const sent = def;
      const r = await writeDraft({ key: methodKey, version, definition: sent, ...(base ? { baseChecksum: base } : {}) });
      if (!r) {
        report(Object.assign(new Error('Enregistrer ce brouillon n’est pas permis à ce compte.'), { code: 'FORBIDDEN' }) as ApiError);
        return false;
      }
      const stored = canonicalJson(r.definition);
      setSaved(stored);
      // SM-13 : le service peut enregistrer autre chose que ce qu'il a reçu (le format 2, un libellé rogné).
      // L'éditeur prend alors la définition rendue, si celle qu'il affiche est encore celle qu'il a envoyée ; une retouche faite
      // pendant l'enregistrement est gardée, et reste « non enregistrée ».
      if (stored !== canonicalJson(sent)) setDefState((current) => (current === sent ? r.definition : current));
      setBaseChecksum(r.checksum);
      savedChecksumRef.current = r.checksum;
      setConflict(null);
      toast.success('Brouillon enregistré');
      return true;
    } catch (e) {
      const err = inFrench(toApiError(e));
      if (err.code === 'CONFLICT') {
        setPublishing(false);
        setArchiving(false);
        await openConflict();
      } else if (conflict) setConflictError(err);
      else report(err);
      return false;
    } finally {
      setBusy(false);
    }
  };

  saveRef.current = () => save();

  /**
   * Avant de publier un brouillon sans modification locale : la version enregistrée est-elle encore celle que l'écran
   * montre ? Sinon, le choix s'ouvre au lieu de publier une version jamais vue ici (relecture F2).
   */
  const unchangedElsewhere = async (): Promise<boolean> => {
    if (!baseChecksum) return true;
    const current = await call('methods.get', { key: methodKey, version });
    if (current.checksum === baseChecksum) return true;
    setPublishing(false);
    setConflictError(null);
    setConflict(current);
    return false;
  };

  /** Conflit : garder la mienne (elle remplace l'autre, en connaissance de cause). */
  const keepMine = () => void save(conflict?.checksum ?? null);
  /** Conflit : prendre la version enregistrée ailleurs (mes modifications non enregistrées sont abandonnées). */
  const takeTheirs = (message = 'Version enregistrée ailleurs reprise') => {
    if (!conflict) return;
    // Une autre version remplace le brouillon affiché : ce qui précède ne se défait plus.
    history.current = emptyHistory();
    setDefState(conflict.definition);
    setSaved(canonicalJson(conflict.definition));
    setBaseChecksum(conflict.checksum);
    setConflict(null);
    setConflictError(null);
    setUndo(null);
    toast.success(message);
  };
  /**
   * Conflit : copier ma version dans un nouveau brouillon (version suivante de la même méthode), puis reprendre l'autre
   * ici. La copie s'écrit en un seul appel : si elle échoue, rien n'est écrit.
   */
  const copyMine = async () => {
    if (!conflict || !def) return;
    setBusy(true);
    setConflictError(null);
    try {
      // Un seul appel (SM-11, ARB-I-06 (4)) : le brouillon est créé avec la définition de l'utilisateur ; en cas d'échec, rien n'est écrit.
      const fresh = await call('methods.createDraft', { from: { key: methodKey, version }, definition: def });
      takeTheirs(`Votre version est copiée dans le brouillon ${fresh.version} ; ce brouillon reprend l’autre version`);
    } catch (e) {
      setConflictError(toApiError(e));
    } finally {
      setBusy(false);
    }
  };

  const publish = async (releaseNote = '') => {
    setBusy(true);
    setError(null);
    try {
      if (dirty) {
        if (!(await save())) return;
      } else if (!(await unchangedElsewhere())) return;
      // La note n'est envoyée que si elle est remplie (une installation plus ancienne refuserait le paramètre neuf).
      // L'empreinte publiée est celle du brouillon enregistré ou relu ici : un poste resté en arrière ne fige jamais un autre contenu.
      const published = dirty ? savedChecksumRef.current : baseChecksum;
      const r = await call('methods.publish', { key: methodKey, version, ...(releaseNote ? { releaseNote } : {}), ...(published ? { checksum: published } : {}) });
      toast.success(`Version ${r.version} publiée`);
      setPublishing(false);
      onPublished(r);
    } catch (e) {
      const err = inFrench(toApiError(e));
      err.message = publishErrorMessage(err);
      setError(err);
    } finally {
      setBusy(false);
    }
  };

  /** Ouvre la publication : enregistre d'abord le brouillon (l'impact documentaire porte sur la version enregistrée). */
  const openPublish = async () => {
    if (dirty) {
      if (!(await save())) return;
    } else {
      try {
        if (!(await unchangedElsewhere())) return;
      } catch (e) {
        setError(toApiError(e));
        return;
      }
    }
    setImpact(null);
    setImpactError(null);
    setPublishing(true);
    call('documents.checkMethodVersion', { methodKey, version }).then(
      (r) => setImpact(r),
      (e) => setImpactError(toApiError(e)),
    );
  };

  /** Essai : travaille sur la définition affichée, enregistrée ou non, et en garde la marque pour le rappel avant publication. */
  const openTrial = () => {
    setTried(triedMark(def));
    setPublishing(false);
    setTrying(true);
  };

  /**
   * Archive le brouillon (rien n'est effacé, il se restaure) puis revient au catalogue. L'empreinte envoyée est celle que cet
   * écran a lue ou enregistrée : un brouillon modifié entre-temps n'est pas archivé (la phrase de l'enregistrement s'affiche).
   */
  const abandon = async (reason = '', afterSave = false) => {
    setBusy(true);
    setError(null);
    setArchiveError(null);
    const fail = (e: ApiError) => {
      // La fenêtre d'archivage reste ouverte et montre son propre refus ; hors fenêtre (essai), l'éditeur le montre.
      if (archiving) setArchiveError(e);
      else setError(e);
    };
    try {
      // « Enregistrer puis archiver » : l'état enregistré devient celui qu'on archive. Sinon, l'état déjà enregistré (la fenêtre l'a dit).
      // Enregistrement refusé : la fenêtre le dit et rien n'est archivé ; conflit : elle se ferme et le choix s'ouvre (voir `save`).
      if (afterSave && !(await save(baseChecksum, (e) => setArchiveError(notArchived(e))))) return;
      const checksum = (afterSave ? savedChecksumRef.current : null) ?? baseChecksum ?? (await call('methods.get', { key: methodKey, version })).checksum;
      await call('methods.archiveDraft', { key: methodKey, version, checksum, ...(methodUid ? { methodUid } : {}), ...(reason ? { reason } : {}) });
      toast.success('Brouillon archivé');
      setTrying(false);
      setArchiving(false);
      onBack();
    } catch (e) {
      fail(toApiError(e));
      setTrying(false);
    } finally {
      setBusy(false);
    }
  };

  const back = () => {
    if (!dirty) return onBack();
    afterLeaveGuards(onBack);
  };

  // Frise des étapes (SM-09). Chaque geste modifie le brouillon local comme toute autre saisie ; rien n'est enregistré seul.
  for (const p of def.phases) sessionStepKeys.current.add(p.key);
  /** Clés qu'une étape ou une phase neuve ne reprend jamais : autres versions, ancêtres, étapes vues pendant la session, clés encore citées. */
  const avoidKeys = [...new Set([...otherKeys, ...sessionStepKeys.current, ...citedStepKeys(def)])];
  const stepKey = def.phases.some((p) => p.key === selectedStep) ? selectedStep : (def.phases[0]?.key ?? null);
  const positionOf = (next: MethodDefinition, key: string) => next.phases.findIndex((p) => p.key === key) + 1;
  const askPanelFocus = (kind: PanelFocusRequest['kind']) => setPanelFocus((n) => ({ kind, n: (n?.n ?? 0) + 1 }));
  const selectStep = (key: string) => {
    // L'étape se lit dans la vue simple : un problème ou un lien qui y mène quitte les réglages avancés.
    setMode('simple');
    setSelectedStep(key);
    askPanelFocus('title');
  };
  const onAddStep = () => {
    let n = def.phases.length + 1;
    while (def.phases.some((p) => p.label === defaultStepName(n - 1))) n++;
    const next = addStep(def, defaultStepName(n - 1), avoidKeys);
    const added = next.phases[next.phases.length - 1];
    if (!added) return;
    setDef(next);
    setSelectedStep(added.key);
    setUndo(null);
    setAnnouncement(stepAddedMessage(next.phases.length, next.phases.length));
    askPanelFocus('name');
  };
  const onMoveStep = (key: string, delta: number) => {
    const next = moveStep(def, key, delta);
    if (next === def || positionOf(next, key) === positionOf(def, key)) return;
    setDef(next);
    setSelectedStep(key);
    setAnnouncement(stepMovedMessage(positionOf(next, key), next.phases.length));
  };
  const onMoveStepTo = (key: string, index: number) => {
    const next = moveStepTo(def, key, index);
    setDef(next);
    setSelectedStep(key);
    setAnnouncement(stepMovedMessage(positionOf(next, key), next.phases.length));
  };
  const onDuplicateStep = (key: string) => {
    const next = duplicateStep(def, key, avoidKeys);
    const at = def.phases.findIndex((p) => p.key === key);
    const copy = next.phases[at + 1];
    if (!copy || next === def) return;
    setDef(next);
    setSelectedStep(copy.key);
    setUndo(null);
    setAnnouncement(stepDuplicatedMessage(at + 2, next.phases.length));
  };
  const confirmRemove = () => {
    const key = removing;
    setRemoving(null);
    if (!key) return;
    const at = def.phases.findIndex((p) => p.key === key);
    const { def: next, removed } = removeStep(def, key);
    if (!removed) return;
    const neighbour = def.phases[at + 1]?.key ?? def.phases[at - 1]?.key ?? null;
    setDef(next);
    setSelectedStep(neighbour);
    setTimelineFocus(neighbour ?? ADD_STEP_FOCUS);
    setUndo({ removed, label: removed.step.label });
    setAnnouncement(stepRemovedMessage(removed.step.label));
  };
  const undoRemove = () => {
    if (!undo) return;
    // Clé reprise entre-temps : l'étape revient sous une clé neuve, et l'annonce le dit ; jamais d'annonce qui ne correspond pas à l'écran.
    const r = restoreStepKeyed(def, undo.removed, avoidKeys);
    if (!r.key) return;
    setDef(r.def);
    setSelectedStep(r.key);
    setTimelineFocus(r.key);
    setAnnouncement(r.renamed ? stepRestoredRenamedMessage(undo.label) : stepRestoredMessage(undo.label));
    setUndo(null);
  };
  const openSettingsFor = (key: string) => {
    const i = def.phases.findIndex((p) => p.key === key);
    navigate(`phases[${i}].label`);
  };
  const removingStep = def.phases.find((p) => p.key === removing);
  const removingCitations = removing ? stepCitations(def, removing) : null;

  return (
    <div className="page studio-editor" {...typingRecord('method', `${methodKey}@${version}`)}>
      <header className="page-header" ref={barRef}>
        <div>
          <h1>
            {def.name} <span className="muted">v{version}</span>
          </h1>
          <div className="project-meta">
            <Badge tone="warning">Brouillon</Badge>
            <span className="small" role="status" aria-live="polite">
              {dirty ? 'Modifications non enregistrées' : 'Toutes les modifications sont enregistrées'}
            </span>
          </div>
        </div>
        <div className="create-group">
          <Button onClick={back}>Retour aux méthodes</Button>
          {problems.length > 0 && (
            <Button
              onClick={() => {
                // La région peut ne pas encore être à l'écran (validation en cours) : le focus est repris au rendu qui la montre.
                pendingProblemsFocus.current = true;
                focusProblemsRegion();
              }}
            >
              {reviewButtonLabel(problems)}
            </Button>
          )}
          <Button disabled={busy || !canUndo(history.current)} aria-label="Annuler la dernière modification" title="Annuler la dernière modification (Ctrl+Z)" onClick={() => stepBack('undo')}>
            <Sign kind="undo" /> Annuler
          </Button>
          <Button disabled={busy || !canRedo(history.current)} aria-label="Rétablir la modification annulée" title="Rétablir la modification annulée (Ctrl+Y)" onClick={() => stepBack('redo')}>
            <Sign kind="redo" /> Rétablir
          </Button>
          <span className="sr-only" role="status" data-history-note>
            {historyNote}
          </span>
          <Button data-shortcut="save" variant={dirty ? 'primary' : 'secondary'} disabled={busy || !dirty} onClick={() => void save()}>
            Enregistrer le brouillon
          </Button>
          <Button disabled={busy} onClick={openTrial}>
            {TRY_LABEL}
          </Button>
          {canPublish && (
            <Button variant={dirty ? 'secondary' : 'primary'} disabled={busy} onClick={() => void openPublish()}>
              Publier…
            </Button>
          )}
          {canAbandon && (
            <Button
              variant="danger"
              disabled={busy}
              onClick={() => {
                setError(null);
                setArchiveError(null);
                setArchiving(true);
              }}
            >
              {ABANDON_LABEL}
            </Button>
          )}
        </div>
      </header>

      <ErrorBanner error={error} title={error ? 'Enregistrement impossible' : undefined} />

      <section className={`studio-validation ${blockingCount > 0 ? 'has-errors' : ''}`} aria-label="Validation de la méthode" aria-live="polite">
        {validating && issues.length === 0 ? (
          <span className="muted">Validation en cours…</span>
        ) : (
          <>
            {/* D-168 (ARB-I-28) : cette phrase n'existe que sans aucun problème ; sinon seule la phrase de comptage parle. */}
            {problems.length === 0 && <span className="studio-ok">Validation : aucune erreur bloquante. Simulation : aucune alerte.</span>}
            {problems.length > 0 && (
              <div role="region" aria-label="Problèmes de la méthode" id={PROBLEMS_REGION_ID} tabIndex={-1}>
                <ProblemSummary problems={problems} onGo={goToProblem} />
              </div>
            )}
          </>
        )}
      </section>

      <div className="studio-mode" role="group" aria-label="Vue de l’éditeur">
        {(['simple', 'advanced'] as const).map((m) => (
          <button key={m} type="button" id={`studio-mode-${m}`} className={m === mode ? 'studio-mode-button active' : 'studio-mode-button'} aria-pressed={m === mode} onClick={() => setMode(m)}>
            {MODE_LABELS[m]}
          </button>
        ))}
        <span className="muted small studio-mode-hint">
          {mode === 'simple' ? 'Les étapes du projet, une par une.' : 'Champs, types, statuts, vues, règles de la méthode : tout ce qu’elle contient.'}
        </span>
      </div>

      {otherKeysError && <p className="muted small">Les noms courts des autres versions de la méthode n’ont pas pu être relus : une étape neuve ne peut pas être garantie différente de celles-ci.</p>}
      <RevealContext.Provider value={reveal}>
      {mode === 'simple' && (
        <>
          <PhaseTimeline
            phases={def.phases}
            selectedKey={stepKey}
            canEdit={canEdit}
            announcement={announcement}
            announcementId={announcementId}
            onSelect={selectStep}
            onAdd={onAddStep}
            onMove={onMoveStep}
            onMoveTo={onMoveStepTo}
            onDuplicate={onDuplicateStep}
            onRemove={setRemoving}
            focusKey={timelineFocus}
            onFocused={() => setTimelineFocus(null)}
          />
          {canEdit && undo && (
            <div className="banner banner-info studio-undo">
              Étape « {undo.label} » retirée.{' '}
              <Button size="sm" onClick={undoRemove}>
                {FRISE.undoRemove}
              </Button>
            </div>
          )}
          {stepKey && (
            <StepPanel
              def={def}
              stepKey={stepKey}
              canEdit={canEdit}
              onRename={(label) => setDef(renameStep(def, stepKey, label))}
              onChangeDef={setDef}
              onOpenSettings={() => openSettingsFor(stepKey)}
              onEscape={() => setTimelineFocus(stepKey)}
              focusRequest={panelFocus}
              onFocusHandled={() => setPanelFocus(null)}
            />
          )}
          <AdaptList def={def} onOpen={openTab} />
        </>
      )}

      {mode === 'advanced' && (
        <div id="studio-settings">
          <p className="muted small" data-settings-lead>
            Tout ce que la méthode contient se modifie ici, partie par partie. « {TRY_LABEL} » vous laisse l’essayer avec quelques cartes ; quand elle vous convient,
            « Publier… » la rend disponible pour de nouveaux projets.
          </p>
          <TabGroups label="Parties de la méthode" groups={SETTINGS_GROUPS} active={tab} onChange={setTab} />
          <div className="tab-panel" role="tabpanel" id={`studio-tab-${tab}`} tabIndex={-1}>
            {tab === 'general' && (
              <div className="studio-panel">
                <div className="studio-label">
                  <label htmlFor={fid('name')}>Nom de la méthode</label>
                  <input id={fid('name')} value={def.name} maxLength={120} onChange={(e) => setDef({ ...def, name: e.target.value })} />
                </div>
                <div className="studio-label">
                  <label htmlFor={fid('description')}>Description</label>
                  <textarea id={fid('description')} rows={4} value={def.description} maxLength={5000} onChange={(e) => setDef({ ...def, description: e.target.value })} />
                </div>
                <p className="muted small">
                  Nom court <code>{def.key}</code> · version {def.version}. Le nom court et la version sont fixés à la création du brouillon.
                </p>
              </div>
            )}
            {tab === 'projectFields' && (
              <div className="studio-panel">
                <p className="muted">Champs supplémentaires de la fiche projet, en plus du nom, du code et de la description.</p>
                <Tabs label="Volets des champs du projet" tabs={PROJECT_SECTIONS} active={place.projectSection} onChange={(projectSection) => setPlace({ ...place, projectSection })} />
                {place.projectSection === 'fields' && (
                  <ProjectFieldsRules def={def} onChange={setDef} onGoToRule={navigate}>
                    {(onRemoveField, refusal) => (
                      <FieldsEditor
                        fields={def.projectFields}
                        idBase={['projectFields']}
                        types={def.objectTypes}
                        scopeLabel="fiche projet"
                        criticality={{ fieldKey: def.projectCriticality?.field ?? null, onChange: (fieldKey) => setDef(setCriticality(def, fieldKey)) }}
                        onChange={(projectFields) => setDef(reconcileCriticality(withProjectFields(def, projectFields)))}
                        onRemove={onRemoveField}
                        refusal={refusal}
                        reveal={fieldReveal}
                      />
                    )}
                  </ProjectFieldsRules>
                )}
                {place.projectSection === 'layout' && (
                  <section aria-label="Mise en page de la fiche projet">
                    <h3>Mise en page de la fiche projet</h3>
                    <FormLayoutEditor type={projectLayoutType(def)} ti={-1} idBase={['projectForm']} onChange={(edited) => setDef(withProjectForm(def, edited))} />
                  </section>
                )}
              </div>
            )}
            {tab === 'types' && (
              <TypesEditor
                def={def}
                onChange={setDef}
                selected={typeIndex}
                onSelect={setTypeIndex}
                section={place.typeSection}
                onSection={(typeSection) => setPlace({ ...place, typeSection })}
                reveal={fieldReveal}
              />
            )}
            {tab === 'types' && <StudioInserts target="types" def={def} setDef={setDef} alerts={insertIssues} />}
            {tab === 'workflows' && <WorkflowsEditor def={def} onChange={setDef} selected={workflowIndex} onSelect={setWorkflowIndex} />}
            {tab === 'workflows' && <StudioInserts target="workflows" def={def} setDef={setDef} alerts={0} />}
            {tab === 'views' && <ViewsEditor def={def} onChange={setDef} selected={place.viewIndex} onSelect={(viewIndex) => setPlace({ ...place, viewIndex })} />}
            {tab === 'dashboard' && <DashboardEditor def={def} onChange={setDef} />}
            {tab === 'phases' && <PhasesEditor def={def} onChange={setDef} avoidKeys={avoidKeys} selected={place.phasesItem} onSelect={(phasesItem) => setPlace({ ...place, phasesItem })} />}
            {tab === 'rules' && (
              <div className="studio-panel">
                <RulesEditor def={def} canEdit={canEdit} onChange={setDef} />
              </div>
            )}
            {tab === 'modules' && <ModulesEditor def={def} issues={moduleIssues} onChange={setDef} onNavigate={navigate} />}
            {tab === 'simulation' && (
              <div className="studio-panel">
                <h2>Contrôles de la méthode</h2>
                {issues.length > 0 && <p className="banner banner-warning">Corrigez d’abord les erreurs de validation : la simulation porte sur une méthode cohérente.</p>}
                {report ? <FindingsList findings={report.findings} onNavigate={navigate} def={def} /> : <p className="muted">Simulation indisponible tant que la définition est mal formée.</p>}
                {/* D-356 : avertissement, jamais bloquant ; seulement sur une définition bien formée (comme la simulation). */}
                {report && <DeliverableGaps def={def} />}
                <h2>Simulateur interactif</h2>
                <p className="muted">Renseignez un élément d’exemple : les transitions sont calculées avec les mêmes règles de passage que le logiciel, sans rien enregistrer.</p>
                <p className="muted">{SIMULATION_TRIAL_LINK}</p>
                <Sandbox def={def} />
              </div>
            )}
          </div>
        </div>
      )}
      </RevealContext.Provider>

      {removing && removingStep && removingCitations && (
        <Modal
          title={removeStepTitle(removingStep.label)}
          onClose={() => setRemoving(null)}
          footer={
            <>
              <Button data-autofocus onClick={() => setRemoving(null)}>
                {FRISE.cancel}
              </Button>
              <Button variant="danger" onClick={confirmRemove}>
                {FRISE.confirmRemove}
              </Button>
            </>
          }
        >
          <p>{citationsSentence(removingCitations)}</p>
          {removingCitations.exitPoints.length + removingCitations.expectedTypes.length + removingCitations.starterItems.length + (removingCitations.documents?.length ?? 0) + (removingCitations.meetings?.length ?? 0) > 0 && (
            <ul>
              {removingCitations.exitPoints.map((x, i) => (
                <li key={`p${i}`}>Point de validation : {x}</li>
              ))}
              {removingCitations.expectedTypes.map((t) => (
                <li key={`t${t.key}`}>Éléments attendus : {t.label}</li>
              ))}
              {(removingCitations.documents ?? []).map((x, i) => (
                <li key={`dc${i}`}>Document attendu : {x}</li>
              ))}
              {(removingCitations.meetings ?? []).map((x, i) => (
                <li key={`rn${i}`}>Réunion attendue : {x}</li>
              ))}
              {removingCitations.starterItems.map((x, i) => (
                <li key={`d${i}`}>Élément de départ : {x}</li>
              ))}
            </ul>
          )}
          <p>{REMOVE_REASSURANCE}</p>
        </Modal>
      )}
      {conflict && (
        <Modal
          title="Brouillon modifié ailleurs"
          onClose={() => setConflict(null)}
          footer={
            <>
              <Button onClick={() => setConflict(null)}>Décider plus tard</Button>
              <Button disabled={busy} onClick={() => takeTheirs()}>
                Prendre l’autre version
              </Button>
              {!isLibraryKey(methodKey) && (
                <Button disabled={busy} onClick={() => void copyMine()}>
                  Copier la mienne dans un nouveau brouillon
                </Button>
              )}
              <Button variant="primary" disabled={busy} onClick={keepMine}>
                Garder la mienne
              </Button>
            </>
          }
        >
          <div data-testid="draft-conflict">
            <ErrorBanner error={conflictError} />
            <p>
              Ce brouillon a été enregistré ailleurs depuis que vous l’avez ouvert. Rien n’a été écrasé : choisissez quelle version
              garder.
            </p>
            <ul>
              <li>
                <strong>Garder la mienne</strong> : vos modifications remplacent l’autre version.
              </li>
              <li>
                <strong>Prendre l’autre version</strong> : vos modifications non enregistrées sont abandonnées.
              </li>
              {!isLibraryKey(methodKey) && (
                <li>
                  <strong>Copier la mienne dans un nouveau brouillon</strong> : vos modifications vont dans la version suivante de
                  cette méthode ; le brouillon ouvert ici reprend l’autre version.
                </li>
              )}
              <li>
                <strong>Décider plus tard</strong> : vos modifications restent à l’écran ; le choix reviendra au prochain
                enregistrement.
              </li>
            </ul>
          </div>
        </Modal>
      )}
      {publishing && (
        <PublishDialog
          def={def}
          issues={issues}
          report={report}
          impact={impact}
          impactError={impactError}
          busy={busy}
          error={error}
          reminder={needsTrialReminder(def, tried)}
          canPublish={canPublish}
          onCancel={() => setPublishing(false)}
          onConfirm={(note) => void publish(note)}
          onTryFirst={openTrial}
          onGoToProblem={(problem) => {
            setPublishing(false);
            goToProblem(problem);
          }}
        />
      )}
      {closeAsk &&
        // Dernier enfant du corps de page : au-dessus de l'essai et du menu « Personnaliser » (même calque, z-index 50).
        createPortal(
          <CloseDialog
            busy={busy}
            onCancel={() => setCloseAsk(false)}
            onQuit={() => {
              setCloseAsk(false);
              answerClose(true);
            }}
            onSave={() => {
              void saveRef.current().then((saved) => {
                setCloseAsk(false);
                if (saved) answerClose(true);
              });
            }}
          />,
          document.body,
        )}
      {trying && (
        <TrialPanel
          def={def}
          canAbandon={canAbandon}
          onClose={() => setTrying(false)}
          onPublish={() => {
            setTrying(false);
            void openPublish();
          }}
          onAbandon={() => {
            // Brouillon modifié : jamais d'archivage silencieux depuis l'essai ; la fenêtre dit ce qui est gardé et propose d'enregistrer d'abord.
            if (dirty) {
              setError(null);
              setArchiveError(null);
              setTrying(false);
              setArchiving(true);
              return;
            }
            void abandon();
          }}
        />
      )}
      {archiving && (
        <ArchiveDraftDialog
          name={def.name}
          version={version}
          busy={busy}
          error={archiveError}
          unsaved={dirty}
          onConfirm={(reason) => void abandon(reason)}
          onSaveAndConfirm={(reason) => void abandon(reason, true)}
          onClose={() => setArchiving(false)}
        />
      )}
    </div>
  );
}

/**
 * Emplacements des modules dans le brouillon (écart EC-39 : « Insérer depuis un pack ») : chaque module rend un
 * brouillon complet modifié, appliqué comme une modification ordinaire. Rien n'est affiché si aucun module n'en déclare.
 */
/** Titre du bloc replié qui range, sous une partie, ce que les modules y ajoutent (V-18). */
const INSERTS_TITLE: Record<StudioInsertTarget, string> = {
  types: 'Ajouts prêts à l’emploi et réglages des modules (risques, qualité, marchés…)',
  workflows: 'Ajouts prêts à l’emploi pour les statuts',
};

function StudioInserts({ target, def, setDef, alerts }: { target: StudioInsertTarget; def: MethodDefinition; setDef: (next: MethodDefinition) => void; alerts: number }) {
  const inserts = studioInserts(target);
  if (!inserts.length) return null;
  return (
    <div className="studio-inserts" data-testid={`studio-inserts-${target}`}>
      <Fold title={INSERTS_TITLE[target]} alerts={alerts}>
        {inserts.map((i) => (
          <div key={i.key}>{i.render({ draft: def, apply: setDef })}</div>
        ))}
      </Fold>
    </div>
  );
}
