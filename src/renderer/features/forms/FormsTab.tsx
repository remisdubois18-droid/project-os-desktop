/** Onglet « Formulaires » d'un projet (D-702). */
import { useState } from 'react';
import { hasItemRight, itemWritable, projectWritable } from '../../../core/domain/project-writable';
import { mergeableType } from '../../../core/merge/item-merge';
import { EmptyState } from '../../components/ui';
import { FormsPanel } from '../../components/forms/FormsPanel';
import { PageActions } from '../../components/page-actions';
import { MergeDialog } from '../projects/merge/MergeDialog';
import type { ProjectContext } from '../types';

export function FormsTab({ ctx }: { ctx: ProjectContext }) {
  const { project, method, items } = ctx;
  const def = method.definition;
  const active = projectWritable(project);
  const [merging, setMerging] = useState<{ pair: readonly [string, string]; done: () => void } | null>(null);
  const canMerge = (id: string): boolean => {
    const typeKey = items.find((i) => i.id === id)?.typeKey;
    return typeKey !== undefined && mergeableType(def, typeKey) && itemWritable(project, def, typeKey, 'delete');
  };
  const types = active ? def.objectTypes.filter((t) => hasItemRight(project, def, t.key)) : def.objectTypes;
  return (
    <>
      <FormsPanel
        projectId={project.id}
        types={types}
        items={items}
        writable={projectWritable(project, 'pilotage')}
        removable={projectWritable(project, 'pilotage', 'delete')}
        canFile={active}
        show={ctx.opening?.anchor}
        onMade={(id) => ctx.openItem(id)}
        onMerge={(pair, done) => (pair.every(canMerge) ? () => setMerging({ pair, done }) : undefined)}
        actions={(buttons, empty) => (
          <>
            <PageActions>{buttons}</PageActions>
            {empty && <EmptyState title="Aucun formulaire">Créez-en un pour recevoir un risque, une action ou un autre élément de quelqu’un qui n’a pas Project OS.</EmptyState>}
          </>
        )}
      />
      {merging && <MergeDialog projectId={project.id} ids={merging.pair} onClose={() => setMerging(null)} onMerged={merging.done} />}
    </>
  );
}
