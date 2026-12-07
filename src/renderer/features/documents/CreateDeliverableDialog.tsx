/**
 * « Créer ce livrable » depuis l'onglet Documents du projet (mandat D-288, tranche Doc-B2 ; L2.3-a, L2.3-l) : note de cadrage,
 * relevé de décisions, procès-verbal de mise en production. Le choix prépare la copie du modèle fourni pour la méthode du
 * projet (`create-deliverable-steps.ts`), puis l'onglet ouvre la génération existante (`GenerateDialog`) et, une fois le
 * document généré, l'éditeur natif existant (`NativeEditor`, tranche Doc-A) pour compléter et enregistrer une nouvelle version.
 * Un emplacement sans donnée de même nom arrête la préparation, nommé : rien n'est publié ni inventé.
 */
import { useState } from 'react';
import { PROJECT_DELIVERABLES } from '../../../core/documents/library-deliverables';
import { typesWithTrait } from '../../../core/domain/method-model';
import { call } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { permissionFor } from '../../components/permissions';
import { Button, FormField, Modal } from '../../components/ui';
import type { ProjectContext } from '../types';
import { useRunner } from './common';
import { createDeliverable } from './create-deliverable-steps';
import { exampleModelRights, type StepCall } from './example-model-steps';
import { NativeEditor } from './NativeEditor';

const stepCall: StepCall = (method, params) => (call as unknown as (m: string, p: unknown) => Promise<never>)(method, params);

export function CreateDeliverableDialog({ ctx, onClose, onReady }: { ctx: ProjectContext; onClose: () => void; onReady: (templateId: string, title: string) => void }) {
  const def = ctx.method.definition;
  const docTypes = typesWithTrait(def, 'document');
  const [docTypeKey, setDocTypeKey] = useState(docTypes[0]?.key ?? '');
  // Droits lus sans trace (en équipe, un appel refusé s'inscrit au Journal).
  const rights = useQuery(() => exampleModelRights((m) => permissionFor(m)), []);
  const [busy, setBusy] = useState<string | null>(null);
  const [failure, setFailure] = useState<{ key: string; message: string } | null>(null);

  const create = async (key: string, label: string) => {
    if (busy || rights.loading) return;
    setBusy(key);
    setFailure(null);
    try {
      const r = await createDeliverable(stepCall, { libraryKey: key, def, docTypeKey, writeRefusal: rights.data ?? null });
      if (r.ok) onReady(r.templateId, label);
      else setFailure({ key, message: r.message });
    } finally {
      setBusy(null);
    }
  };

  return (
    <Modal title="Créer un livrable" onClose={onClose} footer={<Button onClick={onClose}>Fermer</Button>}>
      <p className="small">
        Le livrable est préparé à partir du modèle fourni (rangé dans « Modèles de documents »), relié par le nom aux données du projet, puis généré. Une valeur absente est signalée dans le
        document, jamais inventée ; vous complétez ensuite le document dans Project OS et l’enregistrez comme nouvelle version.
      </p>
      {docTypes.length > 1 && (
        <FormField label="Type de document" htmlFor="deliverable-doc-type">
          <select id="deliverable-doc-type" value={docTypeKey} onChange={(e) => setDocTypeKey(e.target.value)}>
            {docTypes.map((t) => (
              <option key={t.key} value={t.key}>
                {t.label}
              </option>
            ))}
          </select>
        </FormField>
      )}
      <ul className="documents-rows" aria-label="Livrables">
        {PROJECT_DELIVERABLES.map((d) => (
          <li key={d.key} className="card" data-deliverable={d.key}>
            <p className="empty-title" id={`deliverable-${d.key}`}>
              {d.label}
            </p>
            <p className="small muted">{d.summary}</p>
            <Button variant="primary" disabled={busy !== null || rights.loading} onClick={() => void create(d.key, d.label)} aria-label={`Créer ce livrable : ${d.label}`}>
              {busy === d.key ? 'Préparation…' : 'Créer ce livrable'}
            </Button>
            {failure?.key === d.key && (
              <div className="banner banner-warning" role="alert" data-deliverable-stop>
                {failure.message}
              </div>
            )}
          </li>
        ))}
      </ul>
    </Modal>
  );
}

/** Éditeur natif ouvert sur le livrable tout juste généré (le même que « Modifier dans Project OS » de la page du document). */
export function CreatedDeliverableEditor({ ctx, documentId, title, onClose }: { ctx: ProjectContext; documentId: string; title: string; onClose: () => void }) {
  const { run } = useRunner();
  const openExternal = async () => {
    const target = await run(() => call('documents.pathToOpen', { documentId }));
    if (target) await run(() => call('shell.openPath', { path: target.path }), 'Document ouvert dans l’éditeur du poste');
  };
  return <NativeEditor documentId={documentId} projectId={ctx.project.id} title={title} writable={ctx.project.status === 'active'} onClose={onClose} onOpenExternal={() => void openExternal()} />;
}
