/** Lecture seule du Gantt : copie partielle ou projet non modifiable ; la phrase dit pourquoi et la vue s'en sert telle quelle (`GanttView.tsx`). */
import { describe, expect, it } from 'vitest';
import viewSource from '../../src/renderer/features/projects/gantt/GanttView.tsx?raw';
import * as M from '../../src/renderer/features/projects/gantt/gantt-messages';

describe('lecture seule du Gantt', () => {
  it('copie partielle : phrase de la copie ; projet non modifiable : phrase du projet', () => {
    expect(M.readOnlySentence(true)).toBe(M.READONLY_COPY);
    expect(M.readOnlySentence(false)).toBe('Ce projet n’est pas modifiable : le Gantt est en lecture seule.');
  });

  it('la vue emploie cette règle : SVAR en lecture seule, raccourcis et formulaire de lien seulement si le projet se modifie', () => {
    expect(viewSource).toContain('const canEdit = !copy && writableProject;');
    expect(viewSource).toContain('readonly={!canEdit}');
    expect(viewSource).toContain('aria-keyshortcuts={canEditRow(r.id) ? M.KEYSHORTCUTS : undefined}');
    expect(viewSource).toContain('{canEdit && linkable.length > 1 && <PlanLinkForm');
    // Dépendances non lues : dit, et aucun recalcul proposé sans elles (les dates ne suivraient pas les liens).
    expect(viewSource).toContain('{links.error && <ReadFailed what="les dépendances"');
    expect(viewSource).toContain('{canEdit && calendar !== null && links.data && !links.error && recalc === null && (');
    expect(viewSource).toContain('(row.phase ? M.PHASE_READONLY : !canEdit ? readOnlySentence : rightNote(row.id))');
  });
});
