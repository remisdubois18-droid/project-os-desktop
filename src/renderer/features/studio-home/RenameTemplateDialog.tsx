/** « Renommer… » un modèle, quelle que soit sa sorte (D-735). */
import { useState, type FormEvent } from 'react';
import { call } from '../../api/client';
import { readTemplate, saveTemplate, TEMPLATE_TITLE_LIMIT } from '../../components/templates/template-gestures';
import { Button, ErrorBanner, FormField, Modal } from '../../components/ui';
import { useRunner } from '../../components/use-runner';
import type { TemplateRow } from './catalog';

async function rename(row: TemplateRow, title: string): Promise<unknown> {
  if (row.family === 'office') return call('documents.updateTemplate', { templateId: row.id, name: title });
  const { template } = await readTemplate(row.family, row.id);
  // La révision de la liste : un changement arrivé depuis est dit, jamais écrasé.
  return saveTemplate({ id: row.id, rev: row.rev! }, title, template);
}

export function RenameTemplateDialog({ row, onClose }: { row: TemplateRow; onClose: () => void }) {
  const [title, setTitle] = useState(row.title);
  const { run, error, busy } = useRunner({ once: true });
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (await run(() => rename(row, title.trim()), 'Modèle renommé')) onClose();
  };
  return (
    <Modal
      title="Renommer le modèle"
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Annuler</Button>
          <Button variant="primary" type="submit" form="template-rename" disabled={busy || !title.trim() || title.trim() === row.title}>Renommer</Button>
        </>
      }
    >
      <ErrorBanner error={error} />
      <form id="template-rename" onSubmit={submit}>
        <FormField label="Nom du modèle" htmlFor="template-rename-title" required>
          <input id="template-rename-title" value={title} maxLength={TEMPLATE_TITLE_LIMIT} onChange={(e) => setTitle(e.target.value)} data-autofocus />
        </FormField>
      </form>
    </Modal>
  );
}
