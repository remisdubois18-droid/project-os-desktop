/**
 * Fenêtre de publication d'une version de méthode (UC-13, D-3) : extraite de `DraftEditor.tsx` (SM-10) sans changer de
 * comportement. Texte d'irréversibilité, rappel d'essai, erreurs de validation bloquantes, alertes de simulation à
 * confirmer, impact documentaire à confirmer.
 */
import { WordHelp } from '../../components/word-help';
import { useState } from 'react';
import { blockedPublishSentence, locateProblems, problemsFromReports, publishButtonLabel, SEE_PROBLEM_LABEL, type Problem } from '../../../core/studio/issue-text';
import type { Issue } from '../../../core/contracts/errors';
import type { MethodDefinition } from '../../../core/contracts/method';
import type { BindingIssue } from '../../../core/contracts/api/documents';
import type { SimulationReport } from '../../../core/studio/simulation';
import type { ApiError } from '../../api/client';
import { Button, ErrorBanner, FormField, Modal } from '../../components/ui';
import { ChangesAgainstPrevious } from './ChangesView';
import { NO_TRIAL_REMINDER, PUBLISH_PARTS, RELEASE_NOTE_LABEL, TRY_FIRST_LABEL } from './mots-methodes';
import { FindingsList } from './SimulationPanel';

export type TemplateImpact = { templateId: string; templateName: string; version: number; issues: BindingIssue[] };

/** Impact documentaire de la version (D-3) : modèles publiés dont les correspondances ne tiennent plus. */
function DocumentImpact({ impact, error }: { impact: TemplateImpact[] | null; error: ApiError | null }) {
  if (error) return <p className="banner banner-warning">Impact documentaire non vérifié : {error.message}</p>;
  if (!impact) return <p className="muted">Vérification des modèles de documents…</p>;
  if (impact.length === 0) return <p>Modèles de documents : aucun modèle publié pour cette méthode.</p>;
  const affected = impact.filter((t) => t.issues.length > 0);
  if (affected.length === 0) return <p>Modèles de documents : {impact.length > 1 ? `${impact.length} modèles vérifiés` : '1 modèle vérifié'}, toutes les correspondances tiennent dans cette version.</p>;
  return (
    <section className="banner banner-warning studio-doc-impact" aria-label="Impact sur les modèles de documents">
      <strong>
        Impact documentaire : {affected.length > 1 ? `${affected.length} modèles` : '1 modèle'} sur {impact.length} {affected.length > 1 ? 'ne correspondent plus entièrement' : 'ne correspond plus entièrement'} à cette version.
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

/** Bloquants de la publication : chaque ligne est située comme dans la liste des problèmes, et son bouton mène à SA ligne. */
export function BlockingList({ blocking, onGo }: { blocking: Problem[]; onGo?: ((problem: Problem) => void) | undefined }) {
  const where = locateProblems(blocking);
  return (
    <ul>
      {blocking.map((p, n) => (
        <li key={n}>
          {p.message}
          {where[n] ? ` (${where[n]})` : ''}{' '}
          {onGo && (
            <Button size="sm" aria-label={`${SEE_PROBLEM_LABEL} : ${p.message}${where[n] ? ` (${where[n]})` : ''}`} onClick={() => onGo(p)}>
              {SEE_PROBLEM_LABEL}
            </Button>
          )}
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
  canPublish = true,
  onCancel,
  onConfirm,
  onTryFirst,
  onGoToProblem,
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
  /** La note de version saisie (vide : aucune note n'est envoyée). */
  onConfirm: (releaseNote: string) => void;
  /** Droit de publier (SM-10, ARB-I-11) : sans lui, le bouton de publication est absent, jamais grisé. */
  canPublish?: boolean;
  /** Ferme ce dialogue puis ouvre l'essai. */
  onTryFirst: () => void;
  /** Ferme ce dialogue puis met au point l'élément du problème (E11 : « Voir le problème »). */
  onGoToProblem?: (problem: Problem) => void;
}) {
  const [docsAcknowledged, setDocsAcknowledged] = useState(false);
  const [releaseNote, setReleaseNote] = useState('');
  // Une liste unique (ARB-I-28) : bloquants = validation + ce que la barre de publication refuse ; à vérifier = le reste des alertes.
  const problems = problemsFromReports(issues, report?.findings ?? [], def);
  const blocking = problems.filter((p) => p.severity === 'blocking');
  const toCheck = problems.filter((p) => p.severity === 'check');
  const warnings = (report?.findings ?? []).filter((f) => f.severity === 'warning' && toCheck.some((p) => p.path === f.path && p.message === f.message));
  const blocked = blocking.length > 0;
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
          {canPublish && (
            <Button variant="primary" disabled={busy || blocked || docsPending || (docsAtRisk && !docsAcknowledged)} onClick={() => onConfirm(releaseNote.trim())}>
              {publishButtonLabel(def.version, warnings.length)}
            </Button>
          )}
        </>
      }
    >
      <ErrorBanner error={error} />
      <div className="banner banner-warning">
        {PUBLISH_PARTS.before}
        <strong>{PUBLISH_PARTS.strong}</strong>
        {PUBLISH_PARTS.after}
        <WordHelp word="publier" />
      </div>
      <FormField label={RELEASE_NOTE_LABEL} htmlFor="publish-release-note" hint="Montrée sur la page de la version, avec votre nom et la date.">
        <textarea id="publish-release-note" rows={3} maxLength={2000} value={releaseNote} onChange={(e) => setReleaseNote(e.target.value)} />
      </FormField>
      <ChangesAgainstPrevious methodKey={def.key} version={def.version} definition={def} level={3} />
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
          <p className="studio-publish-blocked">
            <strong>{blockedPublishSentence(blocking.length)}</strong>
          </p>
          <BlockingList blocking={blocking} onGo={onGoToProblem} />
        </div>
      ) : (
        <p>Validation : aucune erreur bloquante.</p>
      )}
      {!blocked && warnings.length > 0 && (
        <>
          <p>
            La simulation signale {warnings.length} {warnings.length > 1 ? 'points à vérifier' : 'point à vérifier'} ; le bouton de publication le rappelle :
          </p>
          <FindingsList findings={warnings} def={def} />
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
