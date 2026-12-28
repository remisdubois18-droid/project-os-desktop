/**
 * Ce que la méthode prévoit d'office et qui n'a jamais été créé (D-769) : méthode changée en cours de projet, création refusée, droit manquant.
 * La personne le reprend d'un geste ; ce qui ne peut pas se créer garde sa raison à l'écran.
 */
import { useState } from 'react';
import type { AutoCreationView } from '../../../core/contracts/entities';
import { projectWritable } from '../../../core/domain/project-writable';
import { useQuery } from '../../api/hooks';
import { call, toApiError, type ApiError } from '../../api/client';
import { Button, ErrorBanner } from '../../components/ui';
import type { ProjectContext } from '../types';

export function ExpectedMissing({ ctx, auto }: { ctx: ProjectContext; auto: AutoCreationView | undefined }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const missing = auto?.missing ?? [];
  if (missing.length === 0 || !projectWritable(ctx.project)) return null;
  const create = async () => {
    setBusy(true);
    setError(null);
    try {
      const after = await call('phases.createExpected', { projectId: ctx.project.id });
      // L'encadré disparaît avec son bouton : le clavier reprend sur le premier élément de l'étape.
      if (!after.auto?.missing.length) setTimeout(() => document.querySelector<HTMLElement>('[data-expected-documents] .link-button, [data-expected-meetings] .link-button')?.focus(), 200);
    } catch (e) {
      setError(toApiError(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className="banner banner-info" aria-label="À créer selon la méthode" data-expected-missing>
      <p>La méthode prévoit de créer d’office ces éléments, mais ils n’existent pas dans le projet :</p>
      <ul>
        {missing.map((m) => (
          <li key={m.id}>
            {m.kind === 'meeting' ? 'Réunion' : 'Document'} « {m.label} »{m.why ? <span className="small"> — {m.why}</span> : null}
          </li>
        ))}
      </ul>
      <ErrorBanner error={error} />
      {missing.some((m) => !m.blocked) && (
        <Button size="sm" disabled={busy} onClick={() => void create()}>
          Les créer
        </Button>
      )}
    </section>
  );
}

/** Fiche du projet, quand aucune étape n'est en cours : une méthode sans étape n'a pas de rubrique « Étapes et jalons ». */
export function SheetExpectedMissing({ ctx }: { ctx: ProjectContext }) {
  const overview = useQuery(() => call('phases.overview', { projectId: ctx.project.id }), [ctx.project.id], (n) => n.some((x) => x.projectId === ctx.project.id));
  return <ExpectedMissing ctx={ctx} auto={overview.data?.auto} />;
}
