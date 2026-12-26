/**
 * Détail d'un fichier du dossier partagé (F2, étendu par F3) : l'aperçu (`projectfile.inspect`) puis « Reprendre » (`projectfile.take`
 * avec le code de contrôle de l'aperçu, l'offre lue et l'exigence de motif : un fichier qui ne vous est pas adressé demande un motif
 * écrit). Pour un projet déjà présent, « Reprendre » est une mise à jour et l'aperçu dit « Pendant votre absence ». Un état du **même** composant que la liste, réinitialisé par la clé du fichier (`key={path}` chez
 * l'appelant) : aucun état d'un fichier précédent ne survit. Le chemin vient toujours de la liste (`entry.path`), l'écran n'en construit aucun.
 */
import { useEffect, useId, useRef, useState } from 'react';
import type { NameStatus } from '../../../core/contracts/api/core';
import type { ProjectFileInspection, ProjectFileListEntry, ProjectFileTaken } from '../../../core/contracts/api/projectfile';
import { call, toApiError } from '../../api/client';
import { Button, FormField, Spinner } from '../../components/ui';
import { RecognizeDialog } from './RecognizeDialog';
import { SIGNER_FOCUS_IDS, ageLine, previewAction, signatureAdvice, signatureWord } from './signature-messages';
import { AbsenceSummary } from './AbsenceSummary';
import { RELAY_FOCUS_IDS, relayFocusTarget, takeResultView, takeView } from './relay-messages';
import { useNavigation } from '../../shell/navigation';
import { FOCUS_IDS, entryTitle, focusTarget, previewView, refusalMessage } from './sharing-messages';
import { focusId } from './use-sharing';

export function FileDetailPanel({ entry, name, confirmName, onBack, onCreated, onRecognized }: { entry: ProjectFileListEntry; name: NameStatus | undefined; confirmName: () => Promise<boolean>; onBack: () => void; onCreated: () => void; onRecognized: () => void }) {
  const nav = useNavigation();
  const [insp, setInsp] = useState<ProjectFileInspection | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [created, setCreated] = useState<ProjectFileTaken | null>(null);
  const [motive, setMotive] = useState('');
  const motiveId = useId();
  const [recognizing, setRecognizing] = useState(false);
  const [recognizeBusy, setRecognizeBusy] = useState(false);
  const [recognizeError, setRecognizeError] = useState<string | null>(null);
  const afterRecognition = useRef(false);
  // Un fichier d'une personne non reconnue (ou sans signature, ou à signature fausse) n'est jamais lu au-delà de son en-tête :
  // l'aperçu du contenu n'est demandé que pour un fichier de ce poste ou d'une personne reconnue.
  const state = entry.signature?.state ?? null;
  const action = state === null ? ({ kind: 'resume' } as const) : previewAction(state);
  const readable = action.kind === 'resume';

  useEffect(() => {
    let active = true;
    setInsp(null);
    setLoadError(null);
    if (!readable) {
      focusId(focusTarget({ kind: 'detail-opened' }));
      return () => {
        active = false;
      };
    }
    call('projectfile.inspect', { filePath: entry.path }).then(
      (r) => {
        if (!active) return;
        setInsp(r);
        // Après « C'est bien cette personne », le focus est posé par l'effet qui suit (le bouton « Reprendre » n'existe pas encore).
        if (!afterRecognition.current) focusId(focusTarget({ kind: 'detail-opened' }));
      },
      (e) => {
        if (!active) return;
        setLoadError(refusalMessage(toApiError(e)));
        focusId(focusTarget({ kind: 'detail-failed' }));
      },
    );
    return () => {
      active = false;
    };
  }, [entry.path, readable]);

  const create = async () => {
    if (!insp || busy) return;
    setBusy(true);
    setError(null);
    try {
      // Premier geste de partage : le nom est confirmé d'abord ; annulé, rien n'est repris.
      if (name && !name.confirmed && !(await confirmName())) return;
      const taken = await call('projectfile.take', {
        filePath: entry.path,
        expected: { bodySha256: insp.bodySha256, offerId: insp.relay.offer?.relayId ?? null, motiveRequired: insp.relay.motiveRequired, signerFingerprint: insp.signature.fingerprint ?? '' },
        ...(insp.relay.motiveRequired ? { motive } : {}),
      });
      setCreated(taken);
      onCreated();
      focusId(relayFocusTarget({ kind: 'take-done' }));
    } catch (e) {
      setError(refusalMessage(toApiError(e)));
      focusId(relayFocusTarget({ kind: 'take-refused' }));
    } finally {
      setBusy(false);
    }
  };

  const recognize = async (newName: string) => {
    if (recognizeBusy || action.kind !== 'recognize') return;
    setRecognizeBusy(true);
    setRecognizeError(null);
    try {
      await call('projectfile.recognize', { filePath: entry.path, name: newName });
      afterRecognition.current = true;
      setRecognizing(false);
      onRecognized();
    } catch (e) {
      setRecognizeError(refusalMessage(toApiError(e)));
    } finally {
      setRecognizeBusy(false);
    }
  };

  const preview = insp ? previewView(insp, name ?? null) : null;
  const take = insp ? takeView(insp) : null;
  // Après « C'est bien cette personne » : « Reprendre » remplace le bouton de reconnaissance et reçoit le focus ; un fichier qui demande un
  // motif écrit garde « Reprendre » désactivé (un bouton désactivé ne peut pas recevoir le focus) : le focus va alors au champ du motif.
  const motiveRequired = take?.motive.required === true;
  useEffect(() => {
    if (!insp || !afterRecognition.current) return;
    afterRecognition.current = false;
    focusId(motiveRequired ? motiveId : SIGNER_FOCUS_IDS.resume);
  }, [insp, motiveRequired, motiveId]);
  const result = created ? takeResultView(created) : null;
  return (
    <section aria-labelledby={FOCUS_IDS.detailTitle} className="sharing-block sharing-detail">
      <h2 id={FOCUS_IDS.detailTitle} tabIndex={-1}>
        {preview?.title ?? entryTitle(entry)}
      </h2>
      {entry.signature && (
        <div role="status" aria-live="polite" className="sharing-signature">
          <p>
            <strong>{signatureWord(entry.signature)}</strong>
            {entry.summary?.createdAt ? ` · ${ageLine(entry.summary.createdAt, new Date())}` : ''}
          </p>
          {state !== null && !readable && signatureAdvice(state) && <p className="banner banner-warning">{signatureAdvice(state)}</p>}
        </div>
      )}
      {!readable && entry.summary && (
        <ul className="sharing-meta">
          <li>Nom annoncé par le fichier (non vérifié) : {entry.summary.createdBy.name || 'une personne'}</li>
        </ul>
      )}
      {readable && !insp && !loadError && <Spinner label="Lecture du fichier…" />}
      {loadError && (
        <div className="banner banner-error" role="alert">
          {loadError}
        </div>
      )}
      {preview && (
        <>
          <ul className="sharing-meta">
            {preview.meta.map((m, i) => (
              <li key={i}>{m}</li>
            ))}
          </ul>
          {preview.documents.length > 0 && (
            <div>
              <h3>Documents</h3>
              <ul>
                {preview.documents.map((m, i) => (
                  <li key={i}>{m}</li>
                ))}
              </ul>
            </div>
          )}
          {preview.attachments.length > 0 && (
            <div>
              <h3>Pièces jointes</h3>
              <ul>
                {preview.attachments.map((m, i) => (
                  <li key={i}>{m}</li>
                ))}
              </ul>
            </div>
          )}
          {preview.notCarried.length > 0 && (
            <div>
              <h3>Ce qui n’est pas repris</h3>
              <ul>
                {preview.notCarried.map((m, i) => (
                  <li key={i}>{m}</li>
                ))}
              </ul>
            </div>
          )}
          {preview.warnings.length > 0 && (
            <div className="banner banner-warning">
              <ul>
                {preview.warnings.map((m, i) => (
                  <li key={i}>{m}</li>
                ))}
              </ul>
            </div>
          )}
          {take && take.offer.length > 0 && (
            <ul className="sharing-meta">
              {take.offer.map((m, i) => (
                <li key={i}>{m}</li>
              ))}
            </ul>
          )}
          {take && take.update.length > 0 && (
            <div className="banner banner-warning" role="note">
              <ul>
                {take.update.map((m, i) => (
                  <li key={i}>{m}</li>
                ))}
              </ul>
            </div>
          )}
          {insp?.relay.update && <AbsenceSummary absence={insp.relay.update.absence} />}
          <div className="banner banner-warning" role="note">
            <ul>
              {preview.identity.map((m, i) => (
                <li key={i}>{m}</li>
              ))}
            </ul>
          </div>
          {preview.blockers.length > 0 && (
            <div className="banner banner-error" role="alert">
              <ul>
                {preview.blockers.map((m, i) => (
                  <li key={i}>{m}</li>
                ))}
              </ul>
            </div>
          )}
        </>
      )}
      {take?.motive.required && !created && (
        <FormField label={take.motive.label} htmlFor={motiveId}>
          <textarea id={motiveId} value={motive} onChange={(e) => setMotive(e.target.value)} maxLength={500} rows={3} />
          <p className="muted">{take.motive.hint}</p>
        </FormField>
      )}
      {error && (
        <div id={RELAY_FOCUS_IDS.takeError} tabIndex={-1} className="banner banner-error" role="alert">
          {error}
        </div>
      )}
      <div role="status" aria-live="polite">
        {result && (
          <div id={FOCUS_IDS.createResult} tabIndex={-1} className="sharing-result">
            <p>{result.headline}</p>
            <ul>
              {result.lines.map((l, i) => (
                <li key={i}>{l}</li>
              ))}
            </ul>
          </div>
        )}
      </div>
      <p className="sharing-actions">
        {created ? (
          <Button variant="primary" onClick={() => nav.navigate({ kind: 'project', projectId: created.projectId })}>
            Ouvrir le projet
          </Button>
        ) : action.kind === 'recognize' ? (
          <Button variant="primary" id={SIGNER_FOCUS_IDS.recognize} onClick={() => setRecognizing(true)}>
            {action.label}
          </Button>
        ) : action.kind === 'none' ? null : (
          <Button id={SIGNER_FOCUS_IDS.resume} variant="primary" onClick={() => void create()} disabled={busy || !preview?.canCreate || (take?.motive.required === true && motive.trim() === '')} aria-busy={busy}>
            {take?.button ?? 'Reprendre'}
          </Button>
        )}{' '}
        <Button onClick={onBack}>Retour à la liste</Button>
      </p>
      {recognizing && entry.signature && (
        <RecognizeDialog
          signature={entry.signature}
          busy={recognizeBusy}
          error={recognizeError}
          onCancel={() => {
            setRecognizing(false);
            setRecognizeError(null);
          }}
          onConfirm={(n) => void recognize(n)}
        />
      )}
    </section>
  );
}
