/**
 * Étape « Prévenir les participants » du panneau « Transcription » (C2, UC-31 ; R-31, D-27).
 * - pas encore de notice : le brouillon (`notice-default.ts`) dans le formulaire existant, passages « [à compléter : … ] »
 *   à remplacer par le texte de l'organisation (aucun texte juridique n'est fourni par le produit) ;
 * - notice enregistrée : son texte entier (la case dit « l'information ci-dessus », G-reunions-16) et case « les participants
 *   ont reçu l'information » ; l'accord d'enregistrement est donné au premier geste (démarrer le micro ou importer un
 *   fichier), jamais avant.
 */
import { Fragment, type ReactNode } from 'react';
import type { RecordingNotice } from '../../../core/contracts/api/recordings';
import { DEFAULT_NOTICE, NOTICE_FIELD_LABELS, NOTICE_ORDER, noticeMissing, noticePlaceholders } from '../../../core/recordings/notice-default';

/** `duration` : durée de conservation d'après les règles en vigueur (D-1247), dite entre les destinataires et le contact. */
export function NoticeSummary({ notice, duration }: { notice: RecordingNotice; duration?: string | undefined }) {
  const missing = noticeMissing(notice);
  return (
    <>
      <dl className="recordings-notice" aria-label="Notice aux participants">
        {NOTICE_ORDER.map((k) => (
          <Fragment key={k}>
            {(notice[k]?.trim() || k === 'recipients') && (
              <>
                <dt>{NOTICE_FIELD_LABELS[k]}</dt>
                <dd>{notice[k]?.trim() || '—'}</dd>
              </>
            )}
            {k === 'recipients' && duration && (
              <>
                <dt>Durée de conservation</dt>
                <dd>{duration}</dd>
              </>
            )}
          </Fragment>
        ))}
      </dl>
      {missing.length > 0 && (
        <p className="small transcription-warning" role="note" data-notice-missing>
          Cette notice ne dit pas encore : {missing.map((k) => NOTICE_FIELD_LABELS[k].toLowerCase()).join(', ')}. Un texte est proposé dans Portefeuille, Réunions, affichage « Enregistrements », sous « Réglages : notice et conservation ».
        </p>
      )}
    </>
  );
}

/** Vue pure (essais de rendu statique) ; le formulaire est passé par l'appelant. */
export function NoticeStepView({
  notice,
  duration,
  consentInForce,
  informed,
  onInformed,
  form,
}: {
  notice: RecordingNotice | null;
  duration?: string | undefined;
  consentInForce: boolean;
  informed: boolean;
  onInformed(v: boolean): void;
  form: ReactNode;
}) {
  if (!notice) {
    return (
      <div className="transcription-notice" data-notice="to-complete">
        <h4>Prévenir les participants</h4>
        <p className="small">
          Avant d’enregistrer ou d’importer un son, les participants doivent être prévenus. Voici un brouillon : remplacez les passages entre crochets par le texte de votre organisation (Project OS ne fournit aucun avis juridique), puis
          enregistrez-le.
        </p>
        {form}
      </div>
    );
  }
  return (
    <div className="transcription-notice" data-notice="saved">
      <h4>Prévenir les participants</h4>
      <NoticeSummary notice={notice} duration={duration} />
      {!consentInForce && (
        <>
          <label className="recordings-check">
            <input type="checkbox" checked={informed} onChange={(e) => onInformed(e.target.checked)} /> Les participants ont reçu l’information ci-dessus
          </label>
          <p className="small muted">L’accord d’enregistrement sera donné à votre premier geste : démarrer l’enregistrement ou importer un fichier audio.</p>
        </>
      )}
    </div>
  );
}

/** Phrase listant les passages encore à compléter (formulaire de la notice). */
export function placeholdersSentence(notice: RecordingNotice): string | null {
  const todo = noticePlaceholders(notice);
  return todo.length ? `À compléter avant d’enregistrer : ${todo.map((k) => NOTICE_FIELD_LABELS[k]).join(', ')}.` : null;
}

export { DEFAULT_NOTICE };
