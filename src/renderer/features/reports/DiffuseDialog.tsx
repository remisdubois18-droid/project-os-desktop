/**
 * Fenêtre « Diffuser… » d'un point d'avancement (MANDAT-AUTONOMIE, tranche l3-4b ; L3.8-e, S31 ; D-288). La personne choisit le format
 * (PDF par défaut), lit ce que fait la diffusion — et qu'elle n'est pas une approbation (Q16) —, puis lance : export au chemin choisi,
 * rangement dans les documents du projet, contrôle de l'empreinte, rattachement au point (`diffuse-steps.ts`). Si le rattachement
 * échoue, la version rangée est gardée et « Réessayer le rattachement » ne rejoue que lui.
 */
import { useState } from 'react';
import type { ProgressReportSummary, ReportAnnex } from '../../../core/contracts/api/reports';
import type { MethodDefinition } from '../../../core/contracts/method';
import { formatDateFr } from '../../../core/domain/dates';
import { call, type ApiError } from '../../api/client';
import { Button, ErrorBanner, Modal } from '../../components/ui';
import {
  attachEdition,
  attachFailedMessage,
  chooseTarget,
  DIFFUSE_KINDS,
  DIFFUSE_NO_DOCUMENT_TYPE,
  DIFFUSE_NOT_APPROVAL,
  DiffuseError,
  editionDocument,
  editionType,
  EXPORT_KINDS,
  permittedSections,
  storeExport,
  type Caller,
  type ExportKind,
  type StoredEdition,
} from './diffuse-steps';

type Step =
  | { kind: 'choose' }
  | { kind: 'running'; what: string }
  | { kind: 'done'; stored: StoredEdition }
  | { kind: 'attach-failed'; stored: StoredEdition; message: string }
  | { kind: 'failed'; message: string };

const messageOf = (e: unknown) => (e instanceof Error ? e.message : (e as ApiError | null)?.message ?? String(e));

export function DiffuseDialog({
  projectId,
  projectName,
  def,
  report,
  annex,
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
  onClose(): void;
  caller?: Caller;
}) {
  const [kind, setKind] = useState<ExportKind>('pdf');
  const [step, setStep] = useState<Step>({ kind: 'choose' });
  const type = editionType(def);
  const documentId = editionDocument(annex);
  const day = formatDateFr(report.reportDate);

  const attach = async (stored: StoredEdition, seen: boolean) => {
    setStep({ kind: 'running', what: 'Rattachement au point…' });
    try {
      await attachEdition(caller, report.id, stored, seen ? report : undefined);
      setStep({ kind: 'done', stored });
    } catch (e) {
      setStep({ kind: 'attach-failed', stored, message: attachFailedMessage(stored, messageOf(e)) });
    }
  };

  const diffuse = async () => {
    if (!type) return;
    setStep({ kind: 'running', what: 'Choix de l’emplacement du fichier…' });
    let stored: StoredEdition;
    try {
      const target = await chooseTarget(caller, kind, projectName, report);
      if (!target) {
        setStep({ kind: 'choose' });
        return;
      }
      setStep({ kind: 'running', what: 'Export et rangement dans les documents du projet…' });
      stored = await storeExport(caller, { projectId, report, kind, typeKey: type.key, documentId, target, sections: await permittedSections(projectId) });
    } catch (e) {
      // Empreinte différente : la version est rangée mais jamais rattachée ; aucune reprise du rattachement n'est proposée.
      setStep({ kind: 'failed', message: e instanceof DiffuseError ? e.message : messageOf(e) });
      return;
    }
    await attach(stored, true);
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
        <Button variant="primary" onClick={() => void attach(step.stored, false)}>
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
            <p className="small muted">
              {documentId
                ? 'Une nouvelle diffusion range le fichier comme nouvelle version du document de la dernière édition de ce point.'
                : `Le fichier sera rangé comme nouveau document « ${type.label} » du projet.`}
            </p>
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
