/** Aperçu de « Réunion — actions » : ce qui partira, avant la confirmation (`children` : bouton d'envoi). */
import type { ReactNode } from 'react';
import type { AssistantPreview } from '../../../core/contracts/api/providers';
import { ProcessingPlace } from '../../components/processing-place';
import { AnonymizedPreview } from './AnonymizedPreview';

export function MeetingActionsPreview({ preview, children }: { preview: AssistantPreview; children?: ReactNode }) {
  return (
    <div className="providers-preview" aria-label="Données envoyées">
      <p>
        Destination : <strong>{preview.config.destination}</strong> — {preview.config.providerLabel}, modèle « {preview.config.model} ».
      </p>
      <ProcessingPlace provider={preview.config.providerLabel} sendsOutside={preview.config.sendsOutside} destination={preview.config.destination} />
      <ul className="small">
        {preview.dataSent.map((d) => (
          <li key={d}>{d}</li>
        ))}
      </ul>
      <AnonymizedPreview preview={preview} />
      <p className="small muted">
        {preview.request.method} {preview.request.url} · {preview.size} caractères{preview.requests.length > 1 ? ` en ${preview.requests.length} parties` : ''} · coûts et limites : {preview.costs}
      </p>
      <details>
        <summary>Contenu exact de la requête</summary>
        <pre className="providers-pre">{preview.requests.map((r) => r.body).join('\n\n')}</pre>
      </details>
      {children}
    </div>
  );
}
