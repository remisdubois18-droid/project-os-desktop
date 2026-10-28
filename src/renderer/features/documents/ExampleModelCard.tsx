/** Carte « modèle d'exemple » de l'onglet Documents (A2-METHODES-DOCUMENT, UC-23 à UC-25) : un premier document rempli en un geste. */
import { useState } from 'react';
import { exampleModelBindings } from '../../../core/documents/example-model';
import { findType, typesWithTrait } from '../../../core/domain/method-model';
import { call } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { permissionFor } from '../../components/permissions';
import { Button } from '../../components/ui';
import type { ProjectContext } from '../types';
import { concernsDocuments } from './common';
import { addExampleModel, exampleModelRights, type StepCall } from './example-model-steps';

const stepCall: StepCall = (method, params) => (call as unknown as (m: string, p: unknown) => Promise<never>)(method, params);

export function ExampleModelCard({ ctx, onReady }: { ctx: ProjectContext; onReady: (templateId: string) => void }) {
  const def = ctx.method.definition;
  const docTypes = typesWithTrait(def, 'document');
  const templates = useQuery(() => call('documents.listTemplates', { methodKey: ctx.project.methodKey }), [ctx.project.methodKey], concernsDocuments(null));
  // Droits lus sans trace (en équipe, un appel refusé s'inscrit au Journal) et mode d'équipe, pour le dire.
  const rights = useQuery(async () => ({ reason: await exampleModelRights((m) => permissionFor(m)), team: (await call('access.status')).team }), []);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<{ message: string; done: string; kept: boolean } | null>(null);

  const usable = (templates.data ?? []).filter((t) => t.publishedVersion !== null && !!t.typeKey && docTypes.some((d) => d.key === t.typeKey));
  if (!templates.data || !rights.data || usable.length > 0) return null;
  const docType = docTypes[0] ? findType(def, docTypes[0].key) : undefined;
  if (!docType) return null;
  const bindings = exampleModelBindings(def, docType);

  if (!bindings.ok) {
    return (
      <div className="banner banner-info" role="status" data-example-model="unavailable">
        {bindings.reason}
      </div>
    );
  }
  if (rights.data.reason) {
    return (
      <div className="banner banner-info" role="status" data-example-model="no-right">
        {rights.data.reason}
      </div>
    );
  }

  const add = async () => {
    if (busy) return;
    setBusy(true);
    setFailure(null);
    try {
      const r = await addExampleModel(stepCall, { methodKey: ctx.project.methodKey, docTypeKey: docType.key, bindings: bindings.bindings });
      if (r.ok) onReady(r.templateId);
      else setFailure({ message: r.message, done: r.done, kept: r.templateId !== null });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="card" data-example-model="offer">
      <p className="empty-title">Essayer avec un modèle d’exemple</p>
      <p className="small">
        Le « Tableau de suivi » liste les actions du projet avec leur responsable, leur échéance et leur statut. Ajoutez-le pour générer un premier document rempli avec les données du projet.
        Il est rangé dans « Modèles de documents ».{rights.data.team ? ' Dans une équipe, il est partagé avec les autres postes.' : ''}
      </p>
      <Button variant="primary" onClick={() => void add()} disabled={busy}>
        Ajouter le modèle d’exemple
      </Button>
      {failure && (
        <div className="banner banner-error" role="alert">
          <p>{failure.message}</p>
          <p className="small">
            {failure.done}
            {failure.kept ? ' Il reste visible dans « Modèles de documents » ; relancez l’ajout pour continuer.' : ''}
          </p>
        </div>
      )}
    </div>
  );
}
