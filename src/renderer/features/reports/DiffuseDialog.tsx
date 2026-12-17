/**
 * Fenêtre « Diffuser… » d'un point d'avancement (MANDAT-AUTONOMIE, tranche l3-4b ; L3.8-e, S31 ; D-288). La personne choisit le format
 * (PDF par défaut), lit ce que fait la diffusion — et qu'elle n'est pas une approbation (Q16) —, puis lance : export au chemin choisi,
 * rangement dans les documents du projet, contrôle de l'empreinte, rattachement au point (`diffuseReport`, `diffuse-steps.ts`). Si le
 * rattachement échoue, la version rangée est gardée et « Réessayer le rattachement » ne rejoue que lui (`retryAttach`). La fenêtre dit
 * où le fichier de ce format sera rangé (relecture B1) et ce qu'un nouveau document change à l'avancement (relecture B2).
 *
 * Tranche l3-5b (D-291 Q26 : « Si c'est un document prévu par la méthodologie il compte ») : si un porteur d'un document attendu a déjà
 * un fichier de ce format, une case propose de ranger l'édition comme sa nouvelle version (décochée par défaut : rien ne change par
 * rapport à l3-5). Cochée, la fenêtre avertit avant d'écrire (règle de j2) ; le porteur est relu avant l'export.
 */
import { useState } from 'react';
import type { ProgressReportSummary, ReportAnnex } from '../../../core/contracts/api/reports';
import type { MethodDefinition } from '../../../core/contracts/method';
import { formatDateFr } from '../../../core/domain/dates';
import { call, withBatch, type Atomic } from '../../api/client';
import { Button, ErrorBanner, Modal } from '../../components/ui';
import { permissionFor } from '../../components/permissions';
import { permittedSections } from './data';
import {
  DIFFUSE_KINDS,
  DIFFUSE_NO_DOCUMENT_TYPE,
  DIFFUSE_NOT_APPROVAL,
  diffuseReport,
  EDITION_VERSION_PROGRESS_TEXT,
  editionPlaceText,
  editionProgressText,
  editionType,
  EXPORT_KINDS,
  carrierChoiceLabel,
  carrierLockedLabel,
  carrierWithoutRightText,
  editionTarget,
  carrierNotProposedText,
  carrierPlaceText,
  carriersFor,
  carrierWarningText,
  CARRIER_RIGHTS,
  retryAttach,
  type Caller,
  type CarrierOption,
  type DiffuseOutcome,
  type ExportKind,
} from './diffuse-steps';

/**
 * Tranche l3-5b : droits de lire un porteur et d'y ranger une version (`CARRIER_RIGHTS`), lus sans trace (aucun appel « pour voir »,
 * donc aucun refus inscrit au Journal). Lecture en échec : non (prudence ; le chemin par défaut reste ouvert).
 */
export async function carrierAllowed(projectId: string): Promise<boolean> {
  try {
    for (const m of CARRIER_RIGHTS) if ((await permissionFor(m, projectId)) !== 'yes') return false;
    return true;
  } catch {
    return false;
  }
}

type Step = { kind: 'choose' } | { kind: 'running'; what: string } | Exclude<DiffuseOutcome, { kind: 'cancelled' }>;

export function DiffuseDialog({
  projectId,
  projectName,
  def,
  report,
  annex,
  versionable,
  carriers = [],
  carrierTitles,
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
  /** Tranche l3-5b : porteurs d'un document attendu lus avant tout export (`readCarriers`) ; vide : rien n'est proposé. */
  carriers?: readonly CarrierOption[] | undefined;
  /** Relance 1 (B1) : titres des porteurs parmi les documents listés, quels que soient les droits (`carrierTitlesOf`). */
  carrierTitles?: ReadonlyMap<string, string> | undefined;
  onClose(): void;
  caller?: Caller;
}) {
  const [kind, setKind] = useState<ExportKind>('pdf');
  const [step, setStep] = useState<Step>({ kind: 'choose' });
  const [chosen, setChosen] = useState<CarrierOption | null>(null);
  const type = editionType(def);
  const offer = carriersFor(carriers ?? [], kind);
  // Porteur coché, gardé tel qu'il a été coché : si une relecture de la fenêtre le retire de la liste (archivé, supprimé ailleurs), il
  // reste coché et affiché — jamais un retour silencieux au nouveau document ; il est relu avant l'export (`checkCarrier`), qui refuse.
  // Un changement de format le décoche (`setChosen(null)`) ; la garde d'extension ci-dessous reste une seconde sûreté.
  // Relance 1 (B1) : rien de coché et dernière édition de ce format dans un porteur — il est repris comme coché (case grisée).
  const target = editionTarget({ annex, kind, versionable, carriers: carriers ?? [], carrierTitles: carrierTitles ?? new Map(), chosen });
  const carrier = target.carrier;
  const locked = target.locked ? target.carrier : null;
  const choosable = offer.proposed.filter((c) => c.documentId !== locked?.documentId);
  const shown = carrier && !locked && !choosable.some((c) => c.documentId === carrier.documentId) ? [...choosable, carrier] : choosable;
  const documentId = target.documentId;
  const day = formatDateFr(report.reportDate);
  // Tranche l3-5 (D-291 Q26) : la phrase dit la règle — une édition hors de la méthode n'est pas comptée dans l'avancement. Porteur
  // coché (l3-5b) : l'avertissement la remplace.
  const progressText = !type || carrier ? null : documentId ? EDITION_VERSION_PROGRESS_TEXT : editionProgressText(def, type);
  const running = (what: string) => setStep({ kind: 'running', what });
  const show = (o: DiffuseOutcome) => setStep(o.kind === 'cancelled' ? { kind: 'choose' } : o);

  const diffuse = async () => {
    if (!type) return;
    show(
      await diffuseReport(
        caller,
        { projectId, projectName, report, kind, typeKey: type.key, documentId, ...(carrier ? { carrier: { def, title: carrier.title, allowed: () => carrierAllowed(projectId) } } : {}), sections: () => permittedSections(projectId) },
        running,
        // Lot de l'écran (D-395) avec l'appel réel seulement : un appel d'essai injecté garde ses appels successifs.
        caller === (call as Caller) ? (withBatch as unknown as Atomic<Caller>) : undefined,
      ),
    );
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
                  <input type="radio" name="diffuse-kind" value={k} checked={kind === k} onChange={() => {
                      // Changer de format décoche le porteur : le défaut (l3-5) est rétabli, jamais recoché sans geste.
                      setKind(k);
                      setChosen(null);
                    }}
                  /> {EXPORT_KINDS[k].label}
                </label>
              ))}
            </fieldset>
            {(shown.length > 0 || locked) && (
              <div className="report-diffuse-carriers">
                {locked && (
                  <label className="report-piece-option">
                    <input type="checkbox" checked disabled readOnly data-diffuse-carrier-locked={locked.documentId} /> {carrierLockedLabel(locked.title)}
                  </label>
                )}
                {shown.map((c) => (
                  <label key={c.documentId} className="report-piece-option">
                    <input
                      type="checkbox"
                      checked={carrier?.documentId === c.documentId}
                      disabled={step.kind !== 'choose'}
                      data-diffuse-carrier={c.documentId}
                      onChange={(e) => setChosen(e.target.checked ? c : null)}
                    />{' '}
                    {carrierChoiceLabel(c.title)}
                  </label>
                ))}
              </div>
            )}
            {target.carrierWithoutRight !== null && (
              <p className="small" role="note" data-diffuse-carrier-without-right="">
                {carrierWithoutRightText(target.carrierWithoutRight)}
              </p>
            )}
            {offer.other.map((c) => (
              <p key={c.documentId} className="small muted" data-diffuse-carrier-other={c.documentId}>
                {carrierNotProposedText(c.title)}
              </p>
            ))}
            <p className="small muted" data-diffuse-place={carrier ? 'carrier' : documentId ? 'version' : 'new'}>
              {carrier ? carrierPlaceText(kind, carrier.title) : editionPlaceText(kind, documentId, type.label)}
            </p>
            {carrier && (
              <p className="small" role="note" data-diffuse-carrier-warning="">
                {carrierWarningText(carrier.title)}
              </p>
            )}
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
