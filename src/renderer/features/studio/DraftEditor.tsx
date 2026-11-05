/**
 * Éditeur de brouillon de méthode (UC-07, UC-08, UC-09, UC-10, UC-12) : édition locale, validation
 * en continu par le noyau (`methods.validate`) avec erreurs cliquables, enregistrement explicite
 * (`methods.updateDraft`), simulation et publication confirmée (`methods.publish`).
 * Studio 2 : configuration des modules validée par les modules eux-mêmes (`*.validateConfig`, bloquante pour la
 * publication) et impact documentaire affiché avant publication (`documents.checkMethodVersion`, D-3).
 */
import { useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { MethodVersionRecord } from '../../../core/contracts/entities';
import type { Issue } from '../../../core/contracts/errors';
import type { MethodDefinition } from '../../../core/contracts/method';
import type { BindingIssue } from '../../../core/contracts/api/documents';
import { canonicalJson } from '../../../core/domain/canonical';
import { isLibraryKey } from '../../../core/studio/library';
import { simulateMethod, type SimulationReport } from '../../../core/studio/simulation';
import type { ApiParams } from '../../../core/contracts/api';
import { call, callFor, toApiError, type ApiError } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { Badge, Button, ErrorBanner, Modal, Spinner, Tabs } from '../../components/ui';
import { useToast } from '../../components/toast';
import { NavigationContext } from '../../shell/navigation';
import { projectLayoutType, withProjectFields, withProjectForm } from '../../../core/studio/form-layout';
import { FieldsEditor } from './FieldsEditor';
import { decisionFor, isAllowed } from '../../components/permissions';
import { addStep, citedStepKeys, collectOtherStepKeys, duplicateStep, moveStep, moveStepTo, removeStep, renameStep, restoreStepKeyed, stepCitations, type RemovedStep } from '../../../core/studio/editing';
import { ABANDON_LABEL, abandonConfirm, FRISE, MOTS, needsTrialReminder, NO_TRIAL_REMINDER, PUBLISH_PARTS, publishErrorMessage, TRY_FIRST_LABEL, TRY_LABEL, triedMark } from './mots-methodes';
import { SIMULATION_TRIAL_LINK } from './trial-view';
import { TrialPanel } from './TrialPanel';
import { FormLayoutEditor } from './FormLayoutEditor';
import { ModulesEditor } from './ModulesEditor';
import { FindingsList, Sandbox } from './SimulationPanel';
import { TypesEditor } from './TypesEditor';
import { DashboardEditor } from './DashboardEditor';
import { PhasesEditor, ViewsEditor } from './ViewsPhasesEditor';
import { ADD_STEP_FOCUS, PhaseTimeline } from './PhaseTimeline';
import { StepPanel, type PanelFocusRequest } from './StepPanel';
import { citationsSentence, defaultStepName, REMOVE_REASSURANCE, removeStepTitle, stepAddedMessage, stepDuplicatedMessage, stepMovedMessage, stepRemovedMessage, stepRestoredMessage, stepRestoredRenamedMessage, simpleIssuesSentence } from './step-messages';
import { WorkflowsEditor } from './WorkflowsEditor';
import { studioInserts } from '../registry';
import type { StudioInsertTarget } from '../types';
import { STATUS_LABELS } from './labels';
import { focusFirst } from './focus';
import { fid, targetOf, type EditorTab } from './paths';

const TABS: { key: EditorTab; label: string }[] = [
  { key: 'general', label: 'Général' },
  { key: 'projectFields', label: 'Champs du projet' },
  { key: 'types', label: MOTS.elementTypes },
  { key: 'workflows', label: MOTS.steps },
  { key: 'views', label: 'Vues' },
  { key: 'dashboard', label: 'Tableau de bord' },
  { key: 'phases', label: 'Phases' },
  { key: 'modules', label: 'Modules' },
  { key: 'simulation', label: 'Simulation' },
];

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

type TemplateImpact = { templateId: string; templateName: string; version: number; issues: BindingIssue[] };

/** Seule confirmation de sortie de l'éditeur : « Retour au catalogue » et garde de sortie de la navigation (U-11). */
export const LEAVE_DRAFT_MESSAGE = 'Des modifications ne sont pas enregistrées. Quitter l’éditeur sans les enregistrer ?';

/** Vrai si l'on peut quitter l'éditeur : brouillon non modifié (aucun dialogue), ou perte acceptée par la personne. */
export function confirmLeaveDraft(dirty: boolean): boolean {
  return !dirty || window.confirm(LEAVE_DRAFT_MESSAGE);
}

/** Impact documentaire de la version (D-3) : modèles publiés dont les correspondances ne tiennent plus. */
function DocumentImpact({ impact, error }: { impact: TemplateImpact[] | null; error: ApiError | null }) {
  if (error) return <p className="banner banner-warning">Impact documentaire non vérifié : {error.message}</p>;
  if (!impact) return <p className="muted">Vérification des modèles de documents…</p>;
  if (impact.length === 0) return <p>Modèles de documents : aucun modèle publié pour cette méthode.</p>;
  const affected = impact.filter((t) => t.issues.length > 0);
  if (affected.length === 0) return <p>Modèles de documents : {impact.length} modèle(s) vérifié(s), toutes les correspondances tiennent dans cette version.</p>;
  return (
    <section className="banner banner-warning studio-doc-impact" aria-label="Impact sur les modèles de documents">
      <strong>
        Impact documentaire : {affected.length} modèle(s) sur {impact.length} ne correspondent plus entièrement à cette version.
      </strong>
      <ul>
        {affected.map((t) => (
          <li key={t.templateId} data-template={t.templateName}>
            <strong>
              « {t.templateName} » (version {t.version})
            </strong>
            <ul>
              {t.issues.map((i, n) => (
                <li key={n}>
                  {i.severity === 'error' ? 'Correspondance cassée' : 'À vérifier'}
                  {i.slot ? ` (emplacement « ${i.slot} »)` : ''} : {i.message}
                  {i.suggestion && <em> — suggestion : {i.suggestion.label}</em>}
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ul>
      <p className="small">
        Les modèles publiés ne sont pas modifiés : les projets passés sur cette version devront utiliser une nouvelle version du modèle, à relier dans «
        Modèles de documents ». Aucune correction n’est appliquée automatiquement.
      </p>
    </section>
  );
}

export function IssuesList({ issues, onNavigate }: { issues: Issue[]; onNavigate: (path: string | undefined) => void }) {
  return (
    <ul className="studio-issues">
      {issues.map((issue, i) => (
        <li key={i}>
          <button type="button" className="link-button" onClick={() => onNavigate(issue.path)}>
            {issue.message}
          </button>
          {issue.path && <span className="muted small"> ({issue.path})</span>}
        </li>
      ))}
    </ul>
  );
}

export function PublishDialog({
  def,
  issues,
  report,
  impact,
  impactError,
  busy,
  error,
  reminder,
  onCancel,
  onConfirm,
  onTryFirst,
}: {
  def: MethodDefinition;
  issues: Issue[];
  impact: TemplateImpact[] | null;
  impactError: ApiError | null;
  report: SimulationReport | null;
  busy: boolean;
  error: ApiError | null;
  /** La définition à publier n'est pas celle de la dernière définition essayée : rappel, jamais bloquant. */
  reminder: boolean;
  onCancel: () => void;
  onConfirm: () => void;
  /** Ferme ce dialogue puis ouvre l'essai. */
  onTryFirst: () => void;
}) {
  const [acknowledged, setAcknowledged] = useState(false);
  const [docsAcknowledged, setDocsAcknowledged] = useState(false);
  const warnings = report?.findings.filter((f) => f.severity === 'warning') ?? [];
  const blocked = issues.length > 0;
  // Publication possible après confirmation explicite si des modèles cassent ou si l'impact n'a pas pu être vérifié.
  const docsAtRisk = impactError !== null || (impact ?? []).some((t) => t.issues.length > 0);
  const docsPending = impact === null && impactError === null;
  return (
    <Modal
      title={`Publier « ${def.name} » version ${def.version}`}
      onClose={onCancel}
      wide
      footer={
        <>
          <Button onClick={onCancel}>Annuler</Button>
          <Button variant="primary" disabled={busy || blocked || docsPending || (warnings.length > 0 && !acknowledged) || (docsAtRisk && !docsAcknowledged)} onClick={onConfirm}>
            Publier définitivement la version {def.version}
          </Button>
        </>
      }
    >
      <ErrorBanner error={error} />
      <div className="banner banner-warning">
        {PUBLISH_PARTS.before}
        <strong>{PUBLISH_PARTS.strong}</strong>
        {PUBLISH_PARTS.after}
      </div>
      {reminder && (
        <div className="banner banner-info" role="status" data-testid="trial-reminder">
          <p>{NO_TRIAL_REMINDER}</p>
          <Button size="sm" onClick={onTryFirst}>
            {TRY_FIRST_LABEL}
          </Button>
        </div>
      )}
      {blocked ? (
        <div className="banner banner-error" role="alert">
          <strong>Publication impossible : {issues.length} erreur(s) de validation à corriger.</strong>
          <ul>
            {issues.map((i, n) => (
              <li key={n}>{i.message}</li>
            ))}
          </ul>
        </div>
      ) : (
        <p>Validation : aucune erreur bloquante.</p>
      )}
      {!blocked && warnings.length > 0 && (
        <>
          <p>La simulation signale {warnings.length} alerte(s) :</p>
          <FindingsList findings={warnings} />
          <label className="checkbox">
            <input type="checkbox" checked={acknowledged} onChange={(e) => setAcknowledged(e.target.checked)} />
            J’ai pris connaissance de ces alertes et je confirme la publication
          </label>
        </>
      )}
      {!blocked && warnings.length === 0 && <p>Simulation : aucune alerte.</p>}
      {!blocked && <DocumentImpact impact={impact} error={impactError} />}
      {!blocked && docsAtRisk && (
        <label className="checkbox">
          <input type="checkbox" checked={docsAcknowledged} onChange={(e) => setDocsAcknowledged(e.target.checked)} />
          Je confirme la publication malgré l’impact sur les modèles de documents
        </label>
      )}
    </Modal>
  );
}

export function DraftEditor({
  methodKey,
  version,
  onBack,
  onPublished,
}: {
  methodKey: string;
  version: string;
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
  const canAbandon = useQuery(() => isAllowed('methods.deleteDraft'), [], (n) => n.some((x) => x.entityKind.startsWith('access'))).data === true;
  const pendingFocus = useRef<string[] | null>(null);
  // Frise des étapes (SM-09) : étape choisie, annonce, mises au point demandées, retrait annulable, clés des autres versions.
  const canEdit = useQuery(async () => (await decisionFor('methods.updateDraft')).permission === 'yes', [], (n) => n.some((x) => x.entityKind.startsWith('access'))).data === true;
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
  // sortie, pour « Retour au catalogue » comme pour la garde de sortie.
  const dirty = def !== null && canonicalJson(def) !== saved;

  // Garde de sortie (U-11, MC71-UA-5) : le cadre de l'espace la consulte avant d'ouvrir une autre rubrique, un projet ou
  // une entrée du cadre, et au nouveau clic sur « Méthodes ». Même confirmation que « Retour au catalogue ». Retirée au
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

  useEffect(() => {
    if (pendingFocus.current) {
      const ids = pendingFocus.current;
      pendingFocus.current = null;
      requestAnimationFrame(() => focusFirst(ids));
    }
  });

  const report = useMemo(() => (def ? safeSimulate(def) : null), [def]);
  const moduleIssues = useMemo(() => issues.filter((i) => i.path?.startsWith('modules.')), [issues]);

  if (record.error) return <ErrorBanner error={record.error} />;
  if (!record.data || !def) return <Spinner />;
  if (record.data.status !== 'draft') {
    return (
      <div className="banner banner-warning">
        Cette version est {STATUS_LABELS[record.data.status].toLowerCase()} : elle ne peut plus être modifiée.{' '}
        <Button size="sm" onClick={onBack}>
          Retour au catalogue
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
    pendingFocus.current = t.ids.length > 0 ? t.ids : [`studio-tab-${t.tab}`];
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

  const save = async (base: string | null = baseChecksum): Promise<boolean> => {
    setBusy(true);
    setError(null);
    setConflictError(null);
    try {
      const r = await writeDraft({ key: methodKey, version, definition: def, ...(base ? { baseChecksum: base } : {}) });
      if (!r) {
        setError(Object.assign(new Error('Enregistrer ce brouillon n’est pas permis à ce compte.'), { code: 'FORBIDDEN' }) as ApiError);
        return false;
      }
      setSaved(canonicalJson(r.definition));
      setBaseChecksum(r.checksum);
      setConflict(null);
      toast.success('Brouillon enregistré');
      return true;
    } catch (e) {
      const err = toApiError(e);
      if (err.code === 'CONFLICT') {
        setPublishing(false);
        await openConflict();
      } else if (conflict) setConflictError(err);
      else setError(err);
      return false;
    } finally {
      setBusy(false);
    }
  };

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
   * ici. Si l'écriture de la copie échoue, le brouillon tout juste créé est retiré (au mieux) : pas de brouillon orphelin.
   */
  const copyMine = async () => {
    if (!conflict || !def) return;
    setBusy(true);
    setConflictError(null);
    let fresh: MethodVersionRecord | null = null;
    try {
      fresh = await call('methods.createDraft', { from: { key: methodKey, version } });
      await call('methods.updateDraft', { key: fresh.key, version: fresh.version, definition: def, baseChecksum: fresh.checksum });
      takeTheirs(`Votre version est copiée dans le brouillon ${fresh.version} ; ce brouillon reprend l’autre version`);
    } catch (e) {
      if (fresh) await call('methods.deleteDraft', { key: fresh.key, version: fresh.version }).catch(() => undefined);
      setConflictError(toApiError(e));
    } finally {
      setBusy(false);
    }
  };

  const publish = async () => {
    setBusy(true);
    setError(null);
    try {
      if (dirty) {
        if (!(await save())) return;
      } else if (!(await unchangedElsewhere())) return;
      const r = await call('methods.publish', { key: methodKey, version });
      toast.success(`Version ${r.version} publiée`);
      setPublishing(false);
      onPublished(r);
    } catch (e) {
      const err = toApiError(e);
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

  /** Abandonne le brouillon (suppression, après la confirmation de l'appelant) puis revient au catalogue. */
  const abandon = async () => {
    setBusy(true);
    setError(null);
    try {
      await call('methods.deleteDraft', { key: methodKey, version });
      toast.success('Brouillon abandonné');
      setTrying(false);
      onBack();
    } catch (e) {
      setError(toApiError(e));
      setTrying(false);
    } finally {
      setBusy(false);
    }
  };

  const back = () => {
    if (!confirmLeaveDraft(dirty)) return;
    onBack();
  };

  const warnings = report?.warnings ?? 0;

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
          <Button onClick={back}>Retour au catalogue</Button>
          <Button variant={dirty ? 'primary' : 'secondary'} disabled={busy || !dirty} onClick={() => void save()}>
            Enregistrer le brouillon
          </Button>
          <Button disabled={busy} onClick={openTrial}>
            {TRY_LABEL}
          </Button>
          <Button variant="primary" disabled={busy} onClick={() => void openPublish()}>
            Publier…
          </Button>
          {canAbandon && (
            <Button
              variant="danger"
              disabled={busy}
              onClick={() => {
                if (window.confirm(abandonConfirm(def.name, version))) void abandon();
              }}
            >
              {ABANDON_LABEL}
            </Button>
          )}
        </div>
      </header>

      <ErrorBanner error={error} title={error ? 'Enregistrement impossible' : undefined} />

      <section className={`studio-validation ${issues.length ? 'has-errors' : ''}`} aria-label="Validation de la méthode" aria-live="polite">
        {validating && issues.length === 0 ? (
          <span className="muted">Validation en cours…</span>
        ) : issues.length === 0 ? (
          <span className="studio-ok">
            Validation : aucune erreur bloquante. Simulation : {warnings === 0 ? 'aucune alerte' : `${warnings} alerte(s)`}
            {warnings > 0 && (
              <>
                {' '}
                —{' '}
                <button type="button" className="link-button" onClick={() => goToTab('simulation')}>
                  voir la simulation
                </button>
              </>
            )}
            .
          </span>
        ) : (
          <>
            {showMore && showSettings ? (
              <>
                <strong>{issues.length} erreur(s) de validation bloquent la publication :</strong>
                <IssuesList issues={issues} onNavigate={navigate} />
              </>
            ) : (
              <>
                <strong>{simpleIssuesSentence(issues.length)}</strong>{' '}
                <button type="button" className="link-button" onClick={() => navigate(issues[0]?.path)}>
                  Voir le détail dans les réglages détaillés
                </button>
              </>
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
      {otherKeysError && <p className="muted small">Les clés des autres versions de la méthode n’ont pas pu être relues : une étape neuve ne peut pas être garantie différente de celles-ci.</p>}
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
              Clé <code>{def.key}</code> · version {def.version} · format {def.format} v{def.formatVersion}. La clé et la version sont fixées à la création du
              brouillon.
            </p>
          </div>
        )}
        {tab === 'projectFields' && (
          <div className="studio-panel">
            <p className="muted">Champs supplémentaires de la fiche projet, en plus du nom, du code et de la description.</p>
            <FieldsEditor
              fields={def.projectFields}
              idBase={['projectFields']}
              types={def.objectTypes}
              scopeLabel="fiche projet"
              onChange={(projectFields) => setDef(withProjectFields(def, projectFields))}
            />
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
        {tab === 'modules' && <ModulesEditor def={def} issues={moduleIssues} onChange={setDef} onNavigate={navigate} />}
        {tab === 'simulation' && (
          <div className="studio-panel">
            <h2>Contrôles de la méthode</h2>
            {issues.length > 0 && <p className="banner banner-warning">Corrigez d’abord les erreurs de validation : la simulation porte sur une méthode cohérente.</p>}
            {report ? <FindingsList findings={report.findings} onNavigate={navigate} /> : <p className="muted">Simulation indisponible tant que la définition est mal formée.</p>}
            <h2>Simulateur interactif</h2>
            <p className="muted">Renseignez un élément d’exemple : les transitions sont calculées avec les mêmes règles d’étapes que le logiciel, sans rien enregistrer.</p>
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
          {removingCitations.exitPoints.length + removingCitations.expectedTypes.length + removingCitations.starterItems.length > 0 && (
            <ul>
              {removingCitations.exitPoints.map((x, i) => (
                <li key={`p${i}`}>Point de validation : {x}</li>
              ))}
              {removingCitations.expectedTypes.map((t) => (
                <li key={`t${t.key}`}>Éléments attendus : {t.label}</li>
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
          onCancel={() => setPublishing(false)}
          onConfirm={() => void publish()}
          onTryFirst={openTrial}
        />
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
          onAbandon={() => void abandon()}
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
