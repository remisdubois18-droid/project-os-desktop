/**
 * Éditeur de brouillon de méthode (UC-07, UC-08, UC-09, UC-10, UC-12) : édition locale, validation
 * en continu par le noyau (`methods.validate`) avec erreurs cliquables, enregistrement explicite
 * (`methods.updateDraft`), simulation et publication confirmée (`methods.publish`).
 * Studio 2 : configuration des modules validée par les modules eux-mêmes (`*.validateConfig`, bloquante pour la
 * publication) et impact documentaire affiché avant publication (`documents.checkMethodVersion`, D-3).
 */
import { useContext, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { MethodVersionRecord } from '../../../core/contracts/entities';
import type { Issue } from '../../../core/contracts/errors';
import type { MethodDefinition } from '../../../core/contracts/method';
import { canonicalJson } from '../../../core/domain/canonical';
import { countProblems, moduleIssuesOf, problemsFromReports, reviewButtonLabel, translateDetails, type Problem } from '../../../core/studio/issue-text';
import { answerClose, registerClosePresenter } from '../../components/leave-guard';
import { isLibraryKey } from '../../../core/studio/library';
import { simulateMethod, type SimulationReport } from '../../../core/studio/simulation';
import type { ApiParams } from '../../../core/contracts/api';
import { ApiError, call, callFor, toApiError } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { Badge, Button, ErrorBanner, Modal, Spinner, Tabs } from '../../components/ui';
import { useToast } from '../../components/toast';
import { NavigationContext } from '../../shell/navigation';
import { reconcileCriticality, setCriticality } from '../../../core/studio/criticality';
import { projectLayoutType, withProjectFields, withProjectForm } from '../../../core/studio/form-layout';
import { FieldsEditor } from './FieldsEditor';
import { decisionFor, isAllowed } from '../../components/permissions';
import { addStep, citedStepKeys, collectOtherStepKeys, duplicateStep, moveStep, moveStepTo, removeStep, renameStep, restoreStepKeyed, stepCitations, type RemovedStep } from '../../../core/studio/editing';
import { ABANDON_LABEL, FRISE, MOTS, needsTrialReminder, publishErrorMessage, PUBLISH_FORBIDDEN, TRY_LABEL, triedMark } from './mots-methodes';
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
import { fid, stepIndexOf, targetOf, type EditorTab } from './paths';
import { askConfirm } from '../../components/confirm-dialog';

const TABS: { key: EditorTab; label: string }[] = [
  { key: 'general', label: 'Général' },
  { key: 'projectFields', label: 'Champs du projet' },
  { key: 'types', label: MOTS.elementTypes },
  { key: 'workflows', label: MOTS.steps },
  { key: 'views', label: 'Vues' },
  { key: 'dashboard', label: 'Tableau de bord' },
  { key: 'phases', label: 'Étapes' },
  { key: 'rules', label: 'Règles de la méthode' },
  { key: 'modules', label: 'Modules' },
  { key: 'simulation', label: 'Simulation' },
];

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
 * Écrit le brouillon : droit lu (`decisionFor`) puis appel sous le compte qui l'a décidé (`callFor`, D-121, D-116). Sans droit :
 * `null`, rien n'est appelé et aucun refus n'est inscrit.
 */
export async function writeDraft(params: ApiParams<'methods.updateDraft'>): Promise<MethodVersionRecord | null> {
  const decision = await decisionFor('methods.updateDraft');
  if (decision.permission !== 'yes') return null;
  return callFor(decision.account, 'methods.updateDraft', params);
}

/** Région des problèmes : cible du bouton « Vérifier la méthode (n problèmes) » de l'en-tête (E05). */
const PROBLEMS_REGION_ID = 'studio-problems-region';

/** Seule confirmation de sortie de l'éditeur : « Retour aux méthodes » et garde de sortie de la navigation (U-11). */
export const LEAVE_DRAFT_MESSAGE = 'Des modifications ne sont pas enregistrées. Quitter l’éditeur sans les enregistrer ?';

/** Vrai si l'on peut quitter l'éditeur : brouillon non modifié (aucun dialogue), ou perte acceptée par la personne. */
export async function confirmLeaveDraft(dirty: boolean): Promise<boolean> {
  return !dirty || askConfirm({ title: 'Quitter l’éditeur sans enregistrer ?', message: LEAVE_DRAFT_MESSAGE, confirmLabel: 'Quitter sans enregistrer', cancelLabel: 'Continuer à modifier' });
}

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
  const [def, setDef] = useState<MethodDefinition | null>(null);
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
  // « Abandonner ce brouillon » écrit : offert à qui a le droit d'écrire un brouillon (lecture sans trace) ; « Essayer » ne demande que la lecture.
  const canAbandon = useQuery(() => isAllowed('methods.archiveDraft'), [], (n) => n.some((x) => x.entityKind.startsWith('access'))).data === true;
  const [archiving, setArchiving] = useState(false);
  // Erreur propre à la fenêtre d'archivage (constat 17) : jamais celle d'un enregistrement refusé plus tôt.
  const [archiveError, setArchiveError] = useState<ApiError | null>(null);
  const savedChecksumRef = useRef<string | null>(null);
  const pendingFocus = useRef<string[] | null>(null);
  // Frise des étapes (SM-09) : étape choisie, annonce, mises au point demandées, retrait annulable, clés des autres versions.
  const canEdit = useQuery(async () => (await decisionFor('methods.updateDraft')).permission === 'yes', [], (n) => n.some((x) => x.entityKind.startsWith('access'))).data === true;
  // Publier (SM-10, ARB-I-11) : droit lu sans trace ; sans lui, « Publier… » et le bouton de la fenêtre sont absents.
  const canPublish = useQuery(async () => (await decisionFor('methods.publish')).permission === 'yes', [], (n) => n.some((x) => x.entityKind.startsWith('access'))).data === true;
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
  const [showMore, setShowMore] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  // Brouillon modifié : définition affichée différente de la dernière enregistrée. Seul critère de la confirmation de
  // sortie, pour « Retour aux méthodes » comme pour la garde de sortie.
  const dirty = def !== null && canonicalJson(def) !== saved;
  dirtyRef.current = dirty;

  // Garde de fermeture : tant que cet éditeur est affiché, une fermeture de la fenêtre avec un brouillon modifié ouvre le
  // dialogue ; sans modification, la fenêtre se ferme directement (leave-guard.ts répond sans rien demander).
  useEffect(() => registerClosePresenter({ dirty: () => dirtyRef.current, ask: () => setCloseAsk(true) }), []);

  // Garde de sortie (U-11, MC71-UA-5) : le cadre de l'espace la consulte avant d'ouvrir une autre rubrique, un projet ou
  // une entrée du cadre, et au nouveau clic sur « Méthodes ». Même confirmation que « Retour aux méthodes ». Retirée au
  // démontage de l'éditeur (retour au catalogue, publication, sortie). Contexte lu sans l'exiger (rendus isolés).
  const setLeaveGuard = useContext(NavigationContext)?.setLeaveGuard;
  useEffect(() => {
    if (!setLeaveGuard) return;
    setLeaveGuard(() => confirmLeaveDraft(dirty));
    return () => setLeaveGuard(null);
  }, [setLeaveGuard, dirty]);

  useEffect(() => {
    if (record.data && def === null) {
      setDef(record.data.definition);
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
      requestAnimationFrame(() => focusFirst(ids));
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

  const navigate = (path: string | undefined) => {
    const t = targetOf(path);
    setShowMore(true);
    setShowSettings(true);
    setTab(t.tab);
    if (t.typeIndex !== undefined) setTypeIndex(t.typeIndex);
    if (t.workflowIndex !== undefined) setWorkflowIndex(t.workflowIndex);
    const ids = [...t.ids, `studio-tab-${t.tab}`];
    pendingFocus.current = ids;
    // Rien ne change à l'écran (même onglet, réglages déjà ouverts) : aucun rendu ne viendra, la mise au point se fait ici.
    requestAnimationFrame(() => {
      if (pendingFocus.current !== ids) return;
      pendingFocus.current = null;
      focusFirst(ids);
    });
  };

  /** Un problème mène à son élément : l'étape dans la frise, sinon l'onglet et le champ des réglages détaillés. */
  const goToProblem = (problem: Problem) => {
    const index = stepIndexOf(problem.path);
    const phase = index === null ? undefined : def.phases[index];
    if (phase) return selectStep(phase.key);
    // Intégration g41 (PARCOURS E09, SM-30 D1) : un document ou une réunion attendu ouvre l'étape qui le porte.
    const element = /^(deliverables|expectedMeetings)\[(\d+)\]/.exec(problem.path ?? '');
    const owner = element ? (element[1] === 'deliverables' ? def.deliverables : def.expectedMeetings)?.[Number(element[2])]?.phase : undefined;
    if (owner && def.phases.some((p) => p.key === owner)) {
      setTab('phases');
      return selectStep(owner);
    }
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
      // SM-13 : le service peut enregistrer autre chose que ce qu'il a reçu (la plus ancienne forme qui suffit, un libellé rogné).
      // L'éditeur prend alors la définition rendue, si celle qu'il affiche est encore celle qu'il a envoyée ; une retouche faite
      // pendant l'enregistrement est gardée, et reste « non enregistrée ».
      if (stored !== canonicalJson(sent)) setDef((current) => (current === sent ? r.definition : current));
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
    setDef(conflict.definition);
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
      // Droit lu puis appel sous le compte qui l'a décidé (D-121) ; sans droit, rien n'est appelé.
      const decision = await decisionFor('methods.publish');
      if (decision.permission !== 'yes') {
        setError(Object.assign(new Error(PUBLISH_FORBIDDEN), { code: 'FORBIDDEN' }) as ApiError);
        return;
      }
      // La note n'est envoyée que si elle est remplie (une installation plus ancienne refuserait le paramètre neuf).
      // L'empreinte publiée est celle du brouillon enregistré ou relu ici : un poste resté en arrière ne fige jamais un autre contenu.
      const published = dirty ? savedChecksumRef.current : baseChecksum;
      const r = await callFor(decision.account, 'methods.publish', { key: methodKey, version, ...(releaseNote ? { releaseNote } : {}), ...(published ? { checksum: published } : {}) });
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
      // Droit lu puis appel sous le compte qui l'a décidé (D-121) ; sans droit, rien n'est appelé.
      const decision = await decisionFor('methods.archiveDraft');
      if (decision.permission !== 'yes') {
        fail(Object.assign(new Error('Vous n’avez pas le droit de faire cela : demandez à un administrateur.'), { code: 'FORBIDDEN' }) as ApiError);
        setTrying(false);
        return;
      }
      // « Enregistrer puis archiver » : l'état enregistré devient celui qu'on archive. Sinon, l'état déjà enregistré (la fenêtre l'a dit).
      // Enregistrement refusé : la fenêtre le dit et rien n'est archivé ; conflit : elle se ferme et le choix s'ouvre (voir `save`).
      if (afterSave && !(await save(baseChecksum, (e) => setArchiveError(notArchived(e))))) return;
      const checksum = (afterSave ? savedChecksumRef.current : null) ?? baseChecksum ?? (await call('methods.get', { key: methodKey, version })).checksum;
      await callFor(decision.account, 'methods.archiveDraft', { key: methodKey, version, checksum, ...(methodUid ? { methodUid } : {}), ...(reason ? { reason } : {}) });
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
    void confirmLeaveDraft(dirty).then((yes) => {
      if (yes) onBack();
    });
  };

  // Frise des étapes (SM-09). Chaque geste modifie le brouillon local comme toute autre saisie ; rien n'est enregistré seul.
  for (const p of def.phases) sessionStepKeys.current.add(p.key);
  /** Clés qu'une étape ou une phase neuve ne reprend jamais : autres versions, ancêtres, étapes vues pendant la session, clés encore citées. */
  const avoidKeys = [...new Set([...otherKeys, ...sessionStepKeys.current, ...citedStepKeys(def)])];
  const stepKey = def.phases.some((p) => p.key === selectedStep) ? selectedStep : (def.phases[0]?.key ?? null);
  const positionOf = (next: MethodDefinition, key: string) => next.phases.findIndex((p) => p.key === key) + 1;
  const askPanelFocus = (kind: PanelFocusRequest['kind']) => setPanelFocus((n) => ({ kind, n: (n?.n ?? 0) + 1 }));
  const selectStep = (key: string) => {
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
  const goToTab = (t: EditorTab) => {
    setShowMore(true);
    setShowSettings(true);
    setTab(t);
  };

  return (
    <div className="page studio-editor">
      <header className="page-header">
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
          <Button variant={dirty ? 'primary' : 'secondary'} disabled={busy || !dirty} onClick={() => void save()}>
            Enregistrer le brouillon
          </Button>
          <Button disabled={busy} onClick={openTrial}>
            {TRY_LABEL}
          </Button>
          {canPublish && (
            <Button variant="primary" disabled={busy} onClick={() => void openPublish()}>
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
      {otherKeysError && <p className="muted small">Les noms courts des autres versions de la méthode n’ont pas pu être relus : une étape neuve ne peut pas être garantie différente de celles-ci.</p>}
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

      <details className="studio-more" open={showMore} onToggle={(e) => setShowMore(e.currentTarget.open)}>
        <summary>{FRISE.moreOptions}</summary>
        {showMore && (
          <details className="studio-reglages" open={showSettings} onToggle={(e) => setShowSettings(e.currentTarget.open)}>
            <summary>{FRISE.detailedSettings}</summary>
            {showSettings && (
              <div id="studio-settings">
      <section className="banner banner-info" aria-label="Réglages détaillés (mode expert)">
        <strong>Réglages détaillés (mode expert).</strong> Tout ce que l’assistant a préparé se modifie ici, onglet par onglet. « {TRY_LABEL} » (en haut à
        droite) vous laisse l’essayer avec quelques cartes ; quand elle vous convient, « Publier… » la rend disponible pour de nouveaux projets.
      </section>

      <Tabs label="Parties de la méthode" tabs={TABS} active={tab} onChange={setTab} />
      <div className="tab-panel" role="tabpanel" id={`studio-tab-${tab}`} tabIndex={-1}>
        {tab === 'general' && (
          <div className="studio-panel">
            <div className="studio-label">
              <label htmlFor={fid('name')}>
                Nom de la méthode
              </label>
              <input id={fid('name')} value={def.name} maxLength={120} onChange={(e) => setDef({ ...def, name: e.target.value })} />
            </div>
            <div className="studio-label">
              <label htmlFor={fid('description')}>
                Description
              </label>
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
            <ProjectFieldsRules def={def} onChange={setDef}>
              {(onRemoveField) => (
                <FieldsEditor
                  fields={def.projectFields}
                  idBase={['projectFields']}
                  types={def.objectTypes}
                  scopeLabel="fiche projet"
                  criticality={{ fieldKey: def.projectCriticality?.field ?? null, onChange: (fieldKey) => setDef(setCriticality(def, fieldKey)) }}
                  onChange={(projectFields) => setDef(reconcileCriticality(withProjectFields(def, projectFields)))}
                  onRemove={onRemoveField}
                />
              )}
            </ProjectFieldsRules>
            <section aria-label="Mise en page de la fiche projet">
              <h3>Mise en page de la fiche projet</h3>
              <FormLayoutEditor type={projectLayoutType(def)} ti={-1} idBase={['projectForm']} onChange={(edited) => setDef(withProjectForm(def, edited))} />
            </section>
          </div>
        )}
        {tab === 'types' && <TypesEditor def={def} onChange={setDef} selected={typeIndex} onSelect={setTypeIndex} />}
        {tab === 'types' && <StudioInserts target="types" def={def} setDef={setDef} />}
        {tab === 'workflows' && <WorkflowsEditor def={def} onChange={setDef} selected={workflowIndex} onSelect={setWorkflowIndex} />}
        {tab === 'workflows' && <StudioInserts target="workflows" def={def} setDef={setDef} />}
        {tab === 'views' && <ViewsEditor def={def} onChange={setDef} />}
        {tab === 'dashboard' && <DashboardEditor def={def} onChange={setDef} />}
        {tab === 'phases' && <PhasesEditor def={def} onChange={setDef} avoidKeys={avoidKeys} />}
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
          </details>
        )}
      </details>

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
function StudioInserts({ target, def, setDef }: { target: StudioInsertTarget; def: MethodDefinition; setDef: (next: MethodDefinition) => void }) {
  const inserts = studioInserts(target);
  if (!inserts.length) return null;
  return (
    <div className="studio-inserts" data-testid={`studio-inserts-${target}`}>
      {inserts.map((i) => (
        <div key={i.key}>{i.render({ draft: def, apply: setDef })}</div>
      ))}
    </div>
  );
}
