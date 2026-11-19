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
import type { Survey } from '../../../core/contracts/api/surveys';
import { portableFileName } from '../../../core/domain/archive-paths';
import { displayText } from '../../../core/domain/project-file';
import { SURVEY_FORM_EXTENSION, SURVEY_RESPONSE_EXTENSION, checkAnswers, invitationText, type SurveyFormFile } from '../../../core/surveys';
import { call, toApiError, type ApiError } from '../../api/client';
import { askConfirm } from '../../components/confirm-dialog';
import { useToast } from '../../components/toast';
import { Button, ErrorBanner, Modal } from '../../components/ui';
import { AnswerForm, issuesByPath, type Answers } from './AnswerForm';
import { DUPLICATE_MESSAGE, DUPLICATE_TITLE } from './messages';

const FORM_FILTER = [{ name: 'Questionnaire de sondage', extensions: [SURVEY_FORM_EXTENSION] }];
const RESPONSE_FILTER = [{ name: 'Réponse à un sondage', extensions: [SURVEY_RESPONSE_EXTENSION] }];

export function FilePanel({ survey }: { survey: Survey }) {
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
      const filePath = await call('shell.chooseFile', { title: 'Importer un fichier de réponse', filters: RESPONSE_FILTER });
      if (!filePath) return;
      const send = (onDuplicate?: 'replace' | 'keep') => call('survey.importResponse', { surveyId: survey.id, filePath, ...(onDuplicate ? { onDuplicate } : {}) });
      let imported;
      try {
        imported = await send();
      } catch (e) {
        const api = toApiError(e);
        if (api.code !== 'CONFLICT' || (api.details as { reason?: string } | undefined)?.reason !== 'duplicate_respondent') throw e;
        // Même nom déjà présent : l'organisateur choisit, jamais en silence.
        const replace = await askConfirm({ title: DUPLICATE_TITLE, message: DUPLICATE_MESSAGE, confirmLabel: 'Remplacer la réponse', cancelLabel: 'Garder les deux', danger: true });
        imported = await send(replace ? 'replace' : 'keep');
      }
      toast.success(`Réponse de « ${imported.respondentName} » importée`);
    });

  return (
    <details className="survey-recopy" data-survey="fichier">
      <summary>Réponse par fichier</summary>
      <p className="small muted" role="note">
        Pour une personne qui répond depuis un autre poste : remettez-lui le fichier de questionnaire (courriel, clé, dossier partagé) ; elle répond dans son application et vous renvoie un fichier de réponse, que vous importez ici. La réponse est nominative. Rien
        n’est envoyé par l’application.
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
    <Modal title="Répondre à un questionnaire reçu" onClose={onClose} wide>
      <div data-survey="repondre-fichier">
        {!form ? (
          <>
            <p>Ouvrez le fichier de questionnaire que vous avez reçu. Vous répondez ici, puis vous enregistrez un fichier de réponse à renvoyer à la personne qui vous a invité.</p>
            <p className="small muted" role="note">
              Rien n’est enregistré dans cet espace : seul le fichier de réponse est écrit, à l’emplacement que vous choisissez. La réponse est nominative : elle porte votre nom.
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
