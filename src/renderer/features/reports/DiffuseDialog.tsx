/**
 * Fenêtre « Diffuser… » d'un point d'avancement (MANDAT-AUTONOMIE, tranche l3-4b ; L3.8-e, S31 ; D-288). La personne choisit le format
 * (PDF par défaut), lit ce que fait la diffusion — et qu'elle n'est pas une approbation (Q16) —, puis lance : export au chemin choisi,
 * rangement dans les documents du projet, contrôle de l'empreinte, rattachement au point (`diffuseReport`, `diffuse-steps.ts`). Si le
 * rattachement échoue, la version rangée est gardée et « Réessayer le rattachement » ne rejoue que lui (`retryAttach`). La fenêtre dit
 * où le fichier de ce format sera rangé (relecture B1) et ce qu'un nouveau document change à l'avancement (relecture B2).
 */
import { useState } from 'react';
import type { ProgressReportSummary, ReportAnnex } from '../../../core/contracts/api/reports';
import type { MethodDefinition } from '../../../core/contracts/method';
import { formatDateFr } from '../../../core/domain/dates';
import { call } from '../../api/client';
import { Button, ErrorBanner, Modal } from '../../components/ui';
import { permittedSections } from './data';
import {
  DIFFUSE_KINDS,
  DIFFUSE_NO_DOCUMENT_TYPE,
  DIFFUSE_NOT_APPROVAL,
  diffuseReport,
  EDITION_VERSION_PROGRESS_TEXT,
  editionDocument,
  editionPlaceText,
  editionProgressText,
  editionType,
  EXPORT_KINDS,
  retryAttach,
  type Caller,
  type DiffuseOutcome,
  type ExportKind,
} from './diffuse-steps';

type Step = { kind: 'choose' } | { kind: 'running'; what: string } | Exclude<DiffuseOutcome, { kind: 'cancelled' }>;

export function DiffuseDialog({
  projectId,
  projectName,
  def,
  report,
  annex,
  versionable,
  onClose,
  caller = call as Caller,
}: {
  projectId: string;
  projectName: string;
  def: MethodDefinition;
  /** Le point tel que la personne l'a vu (révision, météo, commentaire) : le rattachement part de lui. */
  report: ProgressReportSummary;
  /** Annexe du point lue par le compte (dernière édition : nouvelle version de son document) ; `undefined` : aucune. */
  annex: ReportAnnex | undefined;
  /** Documents du projet qui acceptent encore une version (`documents.list` : ni archivés ni supprimés). */
  versionable: ReadonlySet<string>;
  onClose(): void;
  caller?: Caller;
}) {
  const [kind, setKind] = useState<ExportKind>('pdf');
  const [step, setStep] = useState<Step>({ kind: 'choose' });
  const type = editionType(def);
  const documentId = editionDocument(annex, kind, versionable);
  const day = formatDateFr(report.reportDate);
  // Tranche l3-5 (D-291 Q26) : la phrase dit la règle — une édition hors de la méthode n'est pas comptée dans l'avancement.
  const progressText = type ? (documentId ? EDITION_VERSION_PROGRESS_TEXT : editionProgressText(def, type)) : null;
  const running = (what: string) => setStep({ kind: 'running', what });
  const show = (o: DiffuseOutcome) => setStep(o.kind === 'cancelled' ? { kind: 'choose' } : o);

  const diffuse = async () => {
    if (!type) return;
    show(await diffuseReport(caller, { projectId, projectName, report, kind, typeKey: type.key, documentId, sections: () => permittedSections(projectId) }, running));
  };

  const footer =
    step.kind === 'choose' ? (
      <>
        <Button variant="primary" onClick={() => void diffuse()} disabled={!type}>
          Diffuser
        </Button>
        <Button onClick={onClose}>Annuler</Button>
      </>
    ) : step.kind === 'attach-failed' ? (
      <>
        <Button variant="primary" onClick={() => void retryAttach(caller, report.id, step.stored, undefined, running).then(show)}>
          Réessayer le rattachement
        </Button>
        <Button onClick={onClose}>Fermer</Button>
      </>
    ) : step.kind === 'running' ? null : (
      <Button onClick={onClose}>Fermer</Button>
    );

  return (
    <Modal title={`Diffuser le rapport du point du ${day}`} onClose={step.kind === 'running' ? () => undefined : onClose} footer={footer}>
      <div className="report-diffuse" data-testid="report-diffuse">
        <p className="small" role="note" data-diffuse-note="">
          {DIFFUSE_NOT_APPROVAL}
        </p>
        {!type ? (
          <p className="small" role="alert" data-diffuse-no-type="">
            {DIFFUSE_NO_DOCUMENT_TYPE}
          </p>
        ) : (
          <>
            <fieldset className="report-diffuse-kinds" disabled={step.kind !== 'choose'}>
              <legend>Format de l’édition</legend>
              {DIFFUSE_KINDS.map((k) => (
                <label key={k} className="report-piece-option">
                  <input type="radio" name="diffuse-kind" value={k} checked={kind === k} onChange={() => setKind(k)} /> {EXPORT_KINDS[k].label}
                </label>
              ))}
            </fieldset>
            <p className="small muted" data-diffuse-place={documentId ? 'version' : 'new'}>
              {editionPlaceText(kind, documentId, type.label)}
            </p>
            {progressText && (
              <p className="small" role="note" data-diffuse-progress="">
                {progressText}
              </p>
            )}
          </>
        )}
        {step.kind === 'running' && (
          <p role="status" aria-live="polite">
            {step.what}
          </p>
        )}
        {step.kind === 'done' && (
          <p role="status" data-diffuse-done="">
            Édition rattachée au point : {step.stored.ref ? `${step.stored.ref} — ` : ''}
            {step.stored.title}, version {step.stored.version}. Elle se consulte depuis la photographie du point.
          </p>
        )}
        {step.kind === 'attach-failed' && <ErrorBanner error={{ message: step.message }} />}
        {step.kind === 'failed' && <ErrorBanner error={{ message: step.message }} />}
      </div>
    </Modal>
  );
}
