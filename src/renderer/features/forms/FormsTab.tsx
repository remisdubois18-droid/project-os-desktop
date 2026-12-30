/** Onglet « Formulaires » d'un projet (D-702). */
import { hasItemRight, projectWritable } from '../../../core/domain/project-writable';
import { EmptyState } from '../../components/ui';
import { FormsPanel } from '../../components/forms/FormsPanel';
import { PageActions } from '../../components/page-actions';
import type { ProjectContext } from '../types';

export function FormsTab({ ctx }: { ctx: ProjectContext }) {
  const { project, method, items } = ctx;
  const def = method.definition;
  const active = projectWritable(project);
  const types = active ? def.objectTypes.filter((t) => hasItemRight(project, def, t.key)) : def.objectTypes;
  return (
    <FormsPanel
      projectId={project.id}
      types={types}
      items={items}
      writable={projectWritable(project, 'pilotage')}
      removable={projectWritable(project, 'pilotage', 'delete')}
      canFile={active}
      show={ctx.opening?.anchor}
      onMade={(id) => ctx.openItem(id)}
      actions={(buttons, empty) => (
        <>
          <PageActions>{buttons}</PageActions>
          {empty && <EmptyState title="Aucun formulaire">Créez-en un pour recevoir un risque, une action ou un autre élément de quelqu’un qui n’a pas Project OS.</EmptyState>}
        </>
      )}
    />
  );
}
