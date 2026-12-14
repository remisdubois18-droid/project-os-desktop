/**
 * A4 — corbeille (UC-37, UC-16) : fonctions pures de `trash-model.ts` et rendu statique du panneau « Éléments supprimés ».
 * Aucune suppression définitive n'est offerte (fiche A4, « Choix de forme »).
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { Item, Project } from '../../src/core/contracts/entities';
import { TrashTable } from '../../src/renderer/features/trash/TrashPanel';
import {
  TRASH_SCOPE_NOTE,
  groupTrash,
  restoreBlockedReason,
  restoreMessage,
  trashedItems,
  trashEmptyText,
  trashSummary,
} from '../../src/renderer/features/trash/trash-model';

function item(over: Partial<Item> & { ref: string }): Item {
  return {
    id: `id-${over.ref}`,
    projectId: 'p1',
    typeKey: 'action',
    title: `Titre ${over.ref}`,
    state: 'a_faire',
    fields: {},
    phase: null,
    origin: { kind: 'manual' },
    createdAt: '2026-10-01T08:00:00.000Z',
    createdBy: 'Alex',
    updatedAt: '2026-10-01T08:00:00.000Z',
    updatedBy: 'Alex',
    rev: 1,
    deletedAt: null,
    ...over,
  };
}

function project(over: Partial<Project> & { id: string; name: string }): Project {
  return {
    code: null,
    description: '',
    methodKey: 'builtin.simple',
    methodVersion: '1.3.0',
    status: 'active',
    fields: {},
    currentPhase: null,
    createdAt: '2026-10-01T08:00:00.000Z',
    createdBy: 'Alex',
    updatedAt: '2026-10-01T08:00:00.000Z',
    updatedBy: 'Alex',
    rev: 1,
    ...over,
  };
}

describe('liste des éléments supprimés', () => {
  it('ne garde que les éléments supprimés, le plus récemment supprimé d’abord, puis la référence en ordre naturel', () => {
    const items = [
      item({ ref: 'A-1' }),
      item({ ref: 'A-10', deletedAt: '2026-10-05T10:00:00.000Z' }),
      item({ ref: 'A-9', deletedAt: '2026-10-05T10:00:00.000Z' }),
      item({ ref: 'A-2', deletedAt: '2026-10-06T09:00:00.000Z' }),
    ];
    expect(trashedItems(items).map((i) => i.ref)).toEqual(['A-2', 'A-9', 'A-10']);
  });

  it('regroupe par projet : projets sans élément supprimé omis, copies partielles ignorées', () => {
    const p1 = project({ id: 'p1', name: 'Alpha' });
    const p2 = project({ id: 'p2', name: 'Beta' });
    const p3 = project({ id: 'p3', name: 'Gamma' });
    const copy = { ...project({ id: 'p4', name: 'Copie' }), copy: true as const };
    const groups = groupTrash([
      { project: p1, items: [item({ ref: 'A-1', deletedAt: '2026-10-05T10:00:00.000Z' })] },
      { project: p2, items: [item({ ref: 'A-1', projectId: 'p2' })] },
      { project: p3, items: [item({ ref: 'A-3', projectId: 'p3', deletedAt: '2026-10-04T10:00:00.000Z' })] },
      { project: copy, items: [item({ ref: 'A-1', projectId: 'p4', deletedAt: '2026-10-05T10:00:00.000Z' })] },
    ]);
    expect(groups.map((g) => g.project.name)).toEqual(['Alpha', 'Gamma']);
    expect(groups[0]!.items.map((i) => i.ref)).toEqual(['A-1']);
  });

  it('dit la raison quand le projet est clôturé ou archivé, rien quand il est actif', () => {
    expect(restoreBlockedReason({ status: 'active' })).toBeNull();
    expect(restoreBlockedReason({ status: 'closed' })).toContain('clôturé');
    expect(restoreBlockedReason({ status: 'archived' })).toContain('archivé');
  });

  it('phrases claires, sans pluriel entre parenthèses', () => {
    const phrases = [
      TRASH_SCOPE_NOTE,
      trashSummary(0),
      trashSummary(1),
      trashSummary(3),
      trashEmptyText('project'),
      trashEmptyText('all'),
      restoreMessage(item({ ref: 'A-3', title: 'Relancer' }), { name: 'Alpha' }),
      restoreBlockedReason({ status: 'closed' }) ?? '',
      restoreBlockedReason({ status: 'archived' }) ?? '',
    ];
    for (const p of phrases) expect(p).not.toMatch(/\(s\)/);
    expect(TRASH_SCOPE_NOTE).toBe('Éléments, points d’avancement et sondages supprimés restent ici jusqu’à leur suppression définitive.');
    expect(trashSummary(1)).toBe('1 élément supprimé');
    expect(trashSummary(3)).toBe('3 éléments supprimés');
    expect(trashEmptyText('project')).toBe('Aucun élément supprimé dans ce projet.');
    expect(trashEmptyText('all')).toBe('Aucun élément supprimé dans vos projets.');
    expect(restoreMessage(item({ ref: 'A-3', title: 'Relancer' }), { name: 'Alpha' })).toBe('A-3 « Relancer » est revenu dans le projet « Alpha ».');
  });
});

describe('panneau « Éléments supprimés » (rendu statique)', () => {
  const p1 = project({ id: 'p1', name: 'Alpha' });
  const p2 = project({ id: 'p2', name: 'Beta', status: 'closed' });
  const groups = [
    { project: p1, items: [item({ ref: 'A-3', title: 'Relancer le fournisseur', deletedAt: '2026-10-05T10:00:00.000Z', updatedBy: 'Camille' })] },
    { project: p2, items: [item({ ref: 'A-1', projectId: 'p2', deletedAt: '2026-10-04T10:00:00.000Z', updatedBy: 'Alex' })] },
  ];
  const html = renderToStaticMarkup(
    createElement(TrashTable, { groups, scope: 'all', typeLabel: () => 'Action', canRestore: true, busyId: null, onRestore: () => undefined }),
  );

  it('montre la portée, les colonnes et un bouton nommé avec la référence', () => {
    expect(html).toContain(TRASH_SCOPE_NOTE);
    for (const col of ['Élément', 'Type', 'Supprimé']) expect(html).toContain(col);
    expect(html).toContain('Relancer le fournisseur');
    expect(html).toContain('par Camille');
    expect(html).toContain('aria-label="Restaurer A-3"');
  });

  it('désactive le bouton d’un projet clôturé avec sa raison, et n’offre aucune suppression définitive', () => {
    expect(html).toMatch(/aria-label="Restaurer A-1"[^>]*disabled/);
    expect(html).toContain(restoreBlockedReason({ status: 'closed' }) as string);
    expect(html).not.toMatch(/Vider|définitivement|Supprimer/);
  });

  it('sans le droit de restaurer : boutons désactivés avec la phrase de droits', () => {
    const noRight = renderToStaticMarkup(
      createElement(TrashTable, { groups: [groups[0]!], scope: 'project', typeLabel: () => 'Action', canRestore: false, busyId: null, onRestore: () => undefined }),
    );
    expect(noRight).toMatch(/aria-label="Restaurer A-3"[^>]*disabled/);
    expect(noRight).toContain('Votre compte ne peut pas restaurer d’élément dans ce projet.');
  });

  it('état vide', () => {
    const empty = renderToStaticMarkup(
      createElement(TrashTable, { groups: [], scope: 'project', typeLabel: () => '', canRestore: true, busyId: null, onRestore: () => undefined }),
    );
    expect(empty).toContain('Aucun élément supprimé dans ce projet.');
  });
});
