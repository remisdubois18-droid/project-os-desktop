/**
 * Réponse par fichier (chantier SONDAGES, D-258 ; façon D de l'étude) — **sondages nominatifs seulement** : ces écrans ne sont
 * jamais montés pour un sondage anonyme (le bouton n'existe pas ; le serveur refuse aussi).
 *
 * - `FilePanel` (organisateur) : exporter le questionnaire en fichier, copier une invitation prête à coller (formats existants
 *   des communications ; rien n'est envoyé), importer un fichier de réponse. Un doublon de nom est demandé à l'organisateur.
 * - `AnswerFileDialog` (personne qui répond, dans son propre espace) : ouvrir un fichier de questionnaire reçu, répondre,
 *   enregistrer son fichier de réponse. Rien n'est gardé chez elle hors de ce fichier.
 * Les fenêtres de fichiers sont celles du système (`shell.chooseFile`, `shell.chooseSaveTarget`).
 */
import { useId, useState } from 'react';
import { COMMUNICATION_FORMATS, COMMUNICATION_FORMAT_LABELS, type CommunicationFormat } from '../../../core/communications';
import { surveyDefinition, type Survey } from '../../../core/contracts/api/surveys';
import { portableFileName } from '../../../core/domain/archive-paths';
import { displayText } from '../../../core/domain/project-file';
import { SURVEY_FORM_EXTENSION, SURVEY_RESPONSE_EXTENSION, checkAnswers, invitationText, type SurveyFormFile } from '../../../core/surveys';
import { call, toApiError, type ApiError } from '../../api/client';
import { SendForm } from '../../components/forms/SendForm';
import { afterLeaveGuards, useDirtyGuard } from '../../components/leave-guard';
import { useToast } from '../../components/toast';
import { Button, ErrorBanner, Modal } from '../../components/ui';
import { AnswerForm, hasAnswers, issuesByPath, type Answers } from '../../components/forms/AnswerForm';
import { askDuplicateChoice, sendWithDuplicateChoice } from './duplicate';
import { FILE_NOTE, SEND_CANCELLED, SHARED_FILE_NOTE } from './messages';

const FORM_FILTER = [{ name: 'Questionnaire de sondage', extensions: [SURVEY_FORM_EXTENSION] }];
const RECEIVED_FILTER = [{ name: 'Réponse à un sondage', extensions: [SURVEY_RESPONSE_EXTENSION, 'xlsx'] }];
const RESPONSE_FILTER = [{ name: 'Réponse à un sondage', extensions: [SURVEY_RESPONSE_EXTENSION] }];

export function FilePanel({ survey, shared = false, replaceNote }: { survey: Survey; shared?: boolean; replaceNote?: string | undefined }) {
  const id = useId();
  const toast = useToast();
  const [format, setFormat] = useState<CommunicationFormat>('mail');
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  const invitation = invitationText(survey.title, format);

  const run = async (fn: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError(toApiError(e));
    } finally {
      setBusy(false);
    }
  };
  const exportForm = () =>
    run(async () => {
      const target = await call('shell.chooseSaveTarget', { title: 'Exporter le questionnaire', defaultPath: `${portableFileName(survey.title, 'Questionnaire', 120)}.${SURVEY_FORM_EXTENSION}`, filters: FORM_FILTER });
      if (!target) return;
      const done = await call('survey.exportForm', { id: survey.id, targetPath: target.path, overwrite: target.replaceConfirmed });
      toast.success(`Questionnaire écrit : ${done.path}`);
    });
  const copy = () =>
    run(async () => {
      await call('communications.copy', { projectId: survey.projectId, text: invitation.text, html: invitation.html });
      toast.success('Invitation copiée');
    });
  const importResponse = () =>
    run(async () => {
      const filePath = await call('shell.chooseFile', { title: 'Importer un fichier de réponse', filters: RECEIVED_FILTER });
      if (!filePath) return;
      // Même nom déjà présent : choix explicite (remplacer, garder les deux, annuler) ; toute fermeture annule l'import.
      const imported = await sendWithDuplicateChoice((onDuplicate) => call('survey.importResponse', { surveyId: survey.id, filePath, ...(onDuplicate ? { onDuplicate } : {}) }), () => askDuplicateChoice(replaceNote));
      if (imported === null) {
        toast.info(SEND_CANCELLED);
        return;
      }
      toast.success(`Réponse de « ${imported.respondentName} » importée`);
      if (imported.notAsked.length > 0) toast.info(`Pas gardé, car ce n’était pas à remplir d’après ses autres réponses : ${imported.notAsked.map((l) => `« ${l} »`).join(', ')}`);
    });

  return (
    <details className="survey-recopy" data-survey="fichier">
      <summary>Réponse par fichier</summary>
      <p className="small muted" role="note">
        {shared ? SHARED_FILE_NOTE : FILE_NOTE}
      </p>
      <p className="survey-actions">
        <Button disabled={busy} onClick={() => void exportForm()}>
          Exporter le questionnaire en fichier
        </Button>
        <Button disabled={busy} onClick={() => void importResponse()}>
          Importer un fichier de réponse
        </Button>
      </p>
      <div className="form-field">
        <label htmlFor={`${id}-format`}>Invitation prête à copier — format</label>
        <select id={`${id}-format`} value={format} onChange={(e) => setFormat(e.target.value as CommunicationFormat)}>
          {COMMUNICATION_FORMATS.map((f) => (
            <option key={f} value={f}>
              {COMMUNICATION_FORMAT_LABELS[f]}
            </option>
          ))}
        </select>
      </div>
      <div className="form-field">
        <label htmlFor={`${id}-text`}>Texte de l’invitation</label>
        <textarea id={`${id}-text`} rows={8} readOnly value={invitation.text} data-survey="invitation" />
      </div>
      <p className="survey-actions">
        <Button size="sm" disabled={busy} onClick={() => void copy()}>
          Copier l’invitation
        </Button>
      </p>
      <ErrorBanner error={error} />
      <details className="survey-outside" data-survey="sans-application">
        <summary>La personne n’a pas Project OS</summary>
        <SendForm questionnaire={surveyDefinition(survey).questionnaire} write={(kind, target) => call('survey.exportForm', { id: survey.id, kind, ...target })} />
        <p className="small muted">Sa réponse s’importe ci-dessus, comme les autres. Elle porte son nom.</p>
      </details>
    </details>
  );
}

/** Répondre à un questionnaire reçu en fichier : rien n'est écrit dans l'espace, seulement le fichier de réponse. */
export function AnswerFileDialog({ onClose }: { onClose: () => void }) {
  const id = useId();
  const [form, setForm] = useState<SurveyFormFile | null>(null);
  const [name, setName] = useState('');
  const [values, setValues] = useState<Answers>({});
  const [issues, setIssues] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [written, setWritten] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const typing = form !== null && written === null && (name.trim() !== '' || hasAnswers(values));
  useDirtyGuard(typing);

  const guard = async (fn: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (e) {
      const api = toApiError(e);
      setIssues(issuesByPath(api.details));
      setError(api.message);
    } finally {
      setBusy(false);
    }
  };
  const choose = () =>
    guard(async () => {
      const filePath = await call('shell.chooseFile', { title: 'Ouvrir un questionnaire reçu', filters: FORM_FILTER });
      if (!filePath) return;
      setForm(await call('survey.readForm', { filePath }));
      setValues({});
      setIssues({});
      setWritten(null);
    });
  const save = () =>
    guard(async () => {
      if (!form) return;
      const checked = checkAnswers(form.questionnaire.questions, values);
      if (checked.issues.length) {
        setIssues(issuesByPath(checked.issues));
        setError('Certaines réponses sont à compléter ou à corriger.');
        return;
      }
      if (name.trim() === '') {
        setError('Votre nom est obligatoire : la réponse est nominative.');
        return;
      }
      const target = await call('shell.chooseSaveTarget', { title: 'Enregistrer ma réponse', defaultPath: `${portableFileName(`Réponse ${name}`, 'Réponse', 120)}.${SURVEY_RESPONSE_EXTENSION}`, filters: RESPONSE_FILTER });
      if (!target) return;
      const done = await call('survey.writeResponseFile', { form, respondentName: name, answers: checked.values, targetPath: target.path, overwrite: target.replaceConfirmed });
      setWritten(done.path);
    });

  return (
    <Modal title="Répondre à un questionnaire reçu" onClose={() => (typing ? afterLeaveGuards(onClose) : onClose())} wide>
      <div data-survey="repondre-fichier">
        {!form ? (
          <>
            <p>Ouvrez le fichier de questionnaire que vous avez reçu. Vous répondez ici, puis vous enregistrez un fichier de réponse à renvoyer à la personne qui vous a invité.</p>
            <p className="small muted" role="note">
              Rien n’est enregistré dans cet Espace de travail : seul le fichier de réponse est écrit, à l’emplacement que vous choisissez. La réponse est nominative : elle porte votre nom.
            </p>
            <p className="survey-actions">
              <Button variant="primary" disabled={busy} onClick={() => void choose()} data-autofocus>
                Ouvrir un fichier de questionnaire
              </Button>
              <Button onClick={onClose}>Fermer</Button>
            </p>
          </>
        ) : written ? (
          <>
            <p className="banner survey-recorded" role="status" data-survey="reponse-ecrite">
              Votre fichier de réponse est enregistré. Renvoyez-le à la personne qui vous a invité.
            </p>
            <p className="small muted">{written}</p>
            <p className="survey-actions">
              <Button variant="primary" onClick={onClose} data-autofocus>
                Fermer
              </Button>
            </p>
          </>
        ) : (
          <form
            autoComplete="off"
            noValidate
            onSubmit={(e) => {
              e.preventDefault();
              void save();
            }}
          >
            {/* Textes venus d'un fichier : montrés comme du texte, nettoyés pour l'affichage. */}
            <h3>{displayText(form.questionnaire.title)}</h3>
            {form.questionnaire.info && <p className="survey-urn-info">{form.questionnaire.info}</p>}
            {form.questionnaire.intro && <p>{form.questionnaire.intro}</p>}
            <div className="form-field">
              <label htmlFor={`${id}-name`}>Votre nom</label>
              <input id={`${id}-name`} type="text" autoComplete="off" maxLength={200} value={name} onChange={(e) => setName(e.target.value)} data-autofocus />
            </div>
            <AnswerForm idPrefix={`${id}-q`} questions={form.questionnaire.questions} layout={form.questionnaire.layout} values={values} onChange={setValues} issues={issues} disabled={busy} />
            <p className="survey-actions">
              <Button variant="primary" type="submit" disabled={busy}>
                Enregistrer mon fichier de réponse
              </Button>
              <Button onClick={onClose}>Fermer sans enregistrer</Button>
            </p>
          </form>
        )}
        {error && (
          <p className="banner banner-error" role="alert">
            {error}
          </p>
        )}
      </div>
    </Modal>
  );
}
