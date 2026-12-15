/**
 * BAO-3, relance 1 (I2) — lecture seule du Gantt : copie partielle, projet non modifiable, droit `items.update` absent ou « selon l'élément ». Aucune
 * lecture de droit dans une copie ni dans un projet non modifiable ; la phrase dit pourquoi. La vue s'en sert telle quelle (`GanttView.tsx`). Le cas
 * « projet non modifiable » est aussi prouvé sur le produit construit (`tests/e2e/bao3-gantt.spec.ts`, projet clos).
 */
import { describe, expect, it } from 'vitest';
import viewSource from '../../src/renderer/features/projects/gantt/GanttView.tsx?raw';
import * as M from '../../src/renderer/features/projects/gantt/gantt-messages';
import { ganttRights, isReadonly, NO_RIGHTS, readOnlySentence } from '../../src/renderer/features/projects/gantt/gantt-rights';

function decide(answers: Record<string, string>) {
  const asked: string[] = [];
  return {
    asked,
    decide: async (method: string) => {
      asked.push(method);
      return { permission: answers[method] ?? 'no' };
    },
  };
}

describe('lecture seule du Gantt', () => {
  it('copie partielle : aucun droit, aucune lecture de droit, phrase de la copie', async () => {
    const d = decide({ 'items.update': 'yes', 'links.create': 'yes', 'links.delete': 'yes' });
    expect(await ganttRights({ projectId: 'p', copy: true, writable: false, decide: d.decide })).toEqual(NO_RIGHTS);
    expect(d.asked).toEqual([]);
    expect(isReadonly(NO_RIGHTS)).toBe(true);
    expect(readOnlySentence(true, false)).toBe(M.READONLY_COPY);
  });

  it('projet non modifiable : aucun droit, aucune lecture de droit, phrase du projet', async () => {
    const d = decide({ 'items.update': 'yes' });
    expect(await ganttRights({ projectId: 'p', copy: false, writable: false, decide: d.decide })).toEqual(NO_RIGHTS);
    expect(d.asked).toEqual([]);
    expect(readOnlySentence(false, false)).toBe('Ce projet n’est pas modifiable : le Gantt est en lecture seule.');
  });

  it('droit items.update absent ou « selon l’élément » : les dates ne se changent pas ; phrase des droits', async () => {
    for (const answer of ['no', 'partial']) {
      // GANTT-LIENS : le droit `links.update` (type et décalage d'un lien) est lu de la même façon.
      const d = decide({ 'items.update': answer, 'links.create': answer, 'links.delete': answer, 'links.update': answer, 'items.setProgress': answer });
      const r = await ganttRights({ projectId: 'p', copy: false, writable: true, decide: d.decide });
      // D-333 : le droit `items.setProgress` (avancement réel) est lu de la même façon.
      expect(r).toEqual({ ...NO_RIGHTS, progress: false });
      expect(d.asked.sort()).toEqual(['items.setProgress', 'items.update', 'links.create', 'links.delete', 'links.update']);
      expect(isReadonly(r)).toBe(true);
    }
    // Liens permis, dates non : pas « lecture seule » en entier, mais aucune date ne se change.
    const mixed = await ganttRights({ projectId: 'p', copy: false, writable: true, decide: decide({ 'items.update': 'partial', 'links.create': 'yes', 'links.delete': 'yes' }).decide });
    expect(mixed).toEqual({ items: false, linkCreate: true, linkDelete: true, linkUpdate: false, progress: false });
    expect(isReadonly(mixed)).toBe(false);
    expect(readOnlySentence(false, true)).toBe(M.READONLY_RIGHTS);
  });

  it('la vue emploie ces règles : SVAR en lecture seule, raccourcis et formulaire de lien seulement avec le droit', () => {
    expect(viewSource).toContain('ganttRights({ projectId, copy, writable: writableProject, decide: decisionFor })');
    expect(viewSource).toContain('readonly={readonly}');
    expect(viewSource).toContain('const readonly = isReadonly(can);');
    expect(viewSource).toContain('aria-keyshortcuts={can.items ? M.KEYSHORTCUTS : undefined}');
    expect(viewSource).toContain('{can.linkCreate && linkable.length > 1 && (');
    expect(viewSource).toContain("(row.phase ? M.PHASE_READONLY : !can.items ? readOnlySentence : null)");
  });
});
