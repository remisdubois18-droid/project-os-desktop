/** Fichier à envoyer et message prêt à copier (D-703), pour un formulaire ou un sondage. L'application n'envoie rien elle-même. */
import { useId, useState } from 'react';
import { FORM_FILE_EXTENSIONS, type FormFileKind, type FormPageLook } from '../../../core/contracts/api/forms';
import { portableFileName } from '../../../core/domain/archive-paths';
import { sendingMessage } from '../../../core/forms';
import type { Questionnaire } from '../../../core/surveys';
import { call, toApiError } from '../../api/client';
import { useLook } from '../../shell/looks';
import { lookName } from '../../shell/looks-panel';
import { CopyButton } from '../CopyButton';
import { useToast } from '../toast';
import { Button, ErrorBanner } from '../ui';
import { usePagePreview } from './page-preview';
import './forms.css';

const KINDS: readonly { key: FormFileKind; label: string; about: string }[] = [
  { key: 'page', label: 'Page à ouvrir dans un navigateur', about: 'La plus simple à remplir, aussi sur un téléphone. Certaines messageries bloquent ces pièces jointes.' },
  { key: 'workbook', label: 'Classeur Excel', about: 'Passe presque partout. La personne remplit les cases, enregistre et renvoie le classeur.' },
];
const FILTERS: Record<FormFileKind, string> = { page: 'Page à remplir', workbook: 'Classeur Excel' };

export interface FormTargetFile {
  targetPath: string;
  overwrite: boolean;
  /** Apparence de la page ; un classeur n'en a pas. */
  look?: FormPageLook;
}

export function SendForm({ questionnaire, write, onWritten }: { questionnaire: Questionnaire; write: (kind: FormFileKind, target: FormTargetFile) => Promise<{ path: string }>; onWritten?: () => void }) {
  const id = useId();
  const toast = useToast();
  const [kind, setKind] = useState<FormFileKind>('page');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ message: string } | null>(null);
  const look = useLook('form');
  const { title } = questionnaire;
  const message = sendingMessage(title, kind);
  const showPage = usePagePreview();
  const preview = () => {
    setError(null);
    void showPage(questionnaire).catch((e: unknown) => setError(toApiError(e)));
  };

  const save = async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const extension = FORM_FILE_EXTENSIONS[kind];
      const target = await call('shell.chooseSaveTarget', { title: 'Enregistrer le formulaire à envoyer', defaultPath: `${portableFileName(title, 'Formulaire', 120)}.${extension}`, filters: [{ name: FILTERS[kind], extensions: [extension] }] });
      if (!target) return;
      const { path } = await write(kind, { targetPath: target.path, overwrite: target.replaceConfirmed, ...(kind === 'page' ? { look } : {}) });
      toast.success(`Formulaire enregistré : ${path}`);
      onWritten?.();
    } catch (e) {
      setError(toApiError(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="form-send">
      <fieldset className="form-send-kinds">
        <legend>1. Enregistrez le fichier à envoyer</legend>
        {KINDS.map((k) => (
          <label key={k.key} className="form-send-kind">
            <input type="radio" name={`${id}-kind`} value={k.key} checked={kind === k.key} onChange={() => setKind(k.key)} />
            <span>
              <strong>{k.label}</strong>
              <span className="small muted">{k.about}</span>
            </span>
          </label>
        ))}
        {kind === 'page' && <p className="small muted">Présentation de la page : {lookName('form', look)}. Elle se change dans Paramètres, rubrique « Apparence ».</p>}
        <span className="forms-buttons">
          <Button disabled={busy} onClick={() => void save()}>
            Enregistrer le fichier
          </Button>
          {kind === 'page' && <Button onClick={preview}>Voir la page</Button>}
        </span>
        <ErrorBanner error={error} />
      </fieldset>
      <div className="form-field">
        <label htmlFor={`${id}-text`}>2. Joignez-le à votre message. En voici un, prêt à copier</label>
        <textarea id={`${id}-text`} rows={10} readOnly value={message} />
        <p>
          <CopyButton text={message} label="Copier le message" />
        </p>
      </div>
    </div>
  );
}
