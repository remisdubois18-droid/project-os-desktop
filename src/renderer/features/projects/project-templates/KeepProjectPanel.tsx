/** « Garder comme modèle… » dans la fiche d'un projet (D-695). */
import { useState } from 'react';
import type { Project } from '../../../../core/contracts/entities';
import { lazyScreen } from '../../../components/lazy-screen';
import { Button } from '../../../components/ui';
const KeepProjectDialog = lazyScreen(() => import('./KeepProjectDialog'), 'KeepProjectDialog');

export function KeepProjectPanel({ project }: { project: Project }) {
  const [isOpen, setOpen] = useState(false);
  // Une copie partielle ou un projet rendu ne sert pas de modèle : son contenu n'est pas complet, ou n'est plus le vôtre.
  if (project.copy || project.handedBack !== undefined) return null;
  return (
    <section className="card" aria-labelledby="project-template-keep-title">
      <h2 id="project-template-keep-title">Modèle de projet</h2>
      <p className="small muted">Gardez les tâches, leurs durées, leurs enchaînements et les rôles de ce projet pour en créer d’autres.</p>
      <p>
        <Button onClick={() => setOpen(true)} data-testid="project-template-keep">
          Garder comme modèle…
        </Button>
      </p>
      {isOpen && <KeepProjectDialog project={{ id: project.id, name: project.name }} onClose={() => setOpen(false)} />}
    </section>
  );
}
