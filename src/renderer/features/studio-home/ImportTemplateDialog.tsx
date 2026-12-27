/** « Importer un modèle… » (D-739) : un modèle exporté de Project OS, montré avant d'être gardé, ou un fichier de Word, d'Excel ou de PowerPoint. */
import { useState, type FormEvent } from 'react';
import type { ApiResult } from '../../../core/contracts/api';
import type { TemplateFamily } from '../../../core/templates';
import { chooseTemplateFile, createTemplate, TEMPLATE_TITLE_LIMIT } from '../../components/templates/template-gestures';
import { Button, ErrorBanner, FormField, Modal } from '../../components/ui';
import { useRunner } from '../../components/use-runner';
import '../../components/templates/templates.css';

export function ImportTemplateDialog({ onClose, onDone, onOfficeFile }: { onClose: () => void; onDone: (family: TemplateFamily, id: string) => void; onOfficeFile: () => void }) {
  const [file, setFile] = useState<ApiResult<'template.readFile'> | null>(null);
  const [title, setTitle] = useState('');
  const { run, error, busy } = useRunner({ once: true });
  const choose = async () => {
    const read = await run(chooseTemplateFile);
    if (!read) return;
    setFile(read);
    setTitle(read.title);
  };
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const made = file && (await run(() => createTemplate(title.trim(), file.template), 'Modèle importé'));
    if (made) onDone(file.template.family, made.id);
  };
  return (
    <Modal
      title="Importer un modèle"
      onClose={onClose}
      wide={file !== null}
      footer={
        <>
          <Button onClick={onClose}>Annuler</Button>
          {file && <Button variant="primary" type="submit" form="template-import" disabled={busy || !title.trim()}>Garder ce modèle</Button>}
        </>
      }
    >
      <ErrorBanner error={error} />
      {!file ? (
        <div className="template-import-choices">
          <button type="button" disabled={busy} onClick={() => void choose()}>
            <strong>Un modèle de Project OS…</strong>
            <span className="small muted">Un fichier « .posmodele », fait avec « Exporter… » sur un autre ordinateur.</span>
          </button>
          <button type="button" onClick={onOfficeFile}>
            <strong>Un fichier Word, Excel ou PowerPoint</strong>
            <span className="small muted">Dans « Modèles de documents », avec « Partir d’un fichier ou d’un exemple… ».</span>
          </button>
        </div>
      ) : (
        <form id="template-import" onSubmit={submit}>
          <FormField label="Nom du modèle" htmlFor="template-import-title" required>
            <input id="template-import-title" value={title} maxLength={TEMPLATE_TITLE_LIMIT} onChange={(e) => setTitle(e.target.value)} data-autofocus />
          </FormField>
          <h3>Ce qu’il contient</h3>
          <div className="template-versions-content" tabIndex={0} role="region" aria-label="Contenu du modèle">
            <p className="template-outline">{file.outline}</p>
          </div>
        </form>
      )}
    </Modal>
  );
}
