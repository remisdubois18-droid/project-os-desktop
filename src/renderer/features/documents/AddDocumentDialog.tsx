/** Fenêtre « Ajouter un document… » : range un fichier que la personne a déjà (A2-METHODES-DOCUMENT, UC-27). */
import { useRef, useState, type FormEvent } from 'react';
import { call } from '../../api/client';
import { Button, ErrorBanner, FormField, Modal } from '../../components/ui';
import { typesWithTrait } from '../../../core/domain/method-model';
import type { ProjectContext } from '../types';
import { ADD_COPY_NOTE, ADD_LEGACY_NOTE, addDocumentRefusal, isLegacyFormat, suggestTitle, TITLE_MAX } from './add-document';
import { useRunner } from '../../components/use-runner';

export function AddDocumentDialog({ ctx, onClose, onDone }: { ctx: ProjectContext; onClose: () => void; onDone: (documentId: string) => void }) {
  const types = typesWithTrait(ctx.method.definition, 'document');
  const [path, setPath] = useState('');
  const [title, setTitle] = useState('');
  const [titleTouched, setTitleTouched] = useState(false);
  const [typeKey, setTypeKey] = useState(types[0]?.key ?? 'document');
  const { run, error, busy } = useRunner();
  // Un double clic (ou Entrée répétée) ne crée qu'un document : le verrou est posé avant tout rendu.
  const submitting = useRef(false);
  const refusal = addDocumentRefusal(path.trim());
  const canSubmit = path.trim() !== '' && title.trim() !== '' && !refusal && !busy;

  const choose = (next: string) => {
    setPath(next);
    if (!titleTouched) setTitle(suggestTitle(next));
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!canSubmit || submitting.current) return;
    submitting.current = true;
    try {
      const doc = await run(() => call('documents.importFile', { projectId: ctx.project.id, typeKey, sourcePath: path.trim(), title: title.trim() }), 'Document ajouté');
      if (doc) onDone(doc.item.id);
    } finally {
      submitting.current = false;
    }
  };

  return (
    <Modal
      title="Ajouter un document"
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Annuler</Button>
          <Button variant="primary" type="submit" form="documents-add" disabled={!canSubmit}>
            Ajouter
          </Button>
        </>
      }
    >
      <ErrorBanner error={error} />
      <form id="documents-add" onSubmit={submit}>
        <FormField label="Fichier" htmlFor="documents-add-path" required error={refusal ?? undefined}>
          <div className="input-row">
            <input id="documents-add-path" value={path} onChange={(e) => choose(e.target.value)} />
            <Button
              onClick={async () => {
                const chosen = await run(() => call('shell.chooseFile', { title: 'Document à ajouter' }));
                if (chosen) choose(chosen);
              }}
            >
              Parcourir…
            </Button>
          </div>
        </FormField>
        <FormField label="Titre du document" htmlFor="documents-add-title" required>
          <input
            id="documents-add-title"
            value={title}
            maxLength={TITLE_MAX}
            onChange={(e) => {
              setTitle(e.target.value);
              setTitleTouched(true);
            }}
          />
        </FormField>
        {types.length > 1 && (
          <FormField label="Type de document" htmlFor="documents-add-type">
            <select id="documents-add-type" value={typeKey} onChange={(e) => setTypeKey(e.target.value)}>
              {types.map((t) => (
                <option key={t.key} value={t.key}>
                  {t.label}
                </option>
              ))}
            </select>
          </FormField>
        )}
        <p className="muted small">{ADD_COPY_NOTE}</p>
        {isLegacyFormat(path.trim()) && <p className="muted small">{ADD_LEGACY_NOTE}</p>}
      </form>
    </Modal>
  );
}
