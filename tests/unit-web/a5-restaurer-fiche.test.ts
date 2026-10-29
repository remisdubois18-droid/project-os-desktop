/**
 * A5, étape 5 (Demande 7 d'A4) — « Restaurer » dans la fiche d'un élément supprimé : le bouton, son crochet et les trois
 * fonctions pures vivent dans `components/restore-item.tsx` (voie (b) d'A4 : `trash` peut importer `projects`, pas
 * l'inverse) ; `features/trash` les réexporte, ses essais restent verts sans modification.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { Item } from '../../src/core/contracts/entities';
import { DeletedItemBanner, NO_RESTORE_RIGHT, restoreBlockedReason, restoreMessage } from '../../src/renderer/components/restore-item';
import * as FromTrashModel from '../../src/renderer/features/trash/trash-model';
import * as FromTrashButton from '../../src/renderer/features/trash/RestoreItemButton';
import * as Shared from '../../src/renderer/components/restore-item';

const item = (over: Partial<Item> = {}): Item => ({
  id: 'i1',
  projectId: 'p1',
  typeKey: 'action',
  ref: 'A-1',
  title: 'Relancer',
  state: 'a_faire',
  fields: {},
  phase: null,
  origin: { kind: 'manual' },
  createdAt: '2026-10-01T08:00:00.000Z',
  createdBy: 'Alex',
  updatedAt: '2026-10-05T10:00:00.000Z',
  updatedBy: 'Alex',
  rev: 2,
  deletedAt: '2026-10-05T10:00:00.000Z',
  ...over,
} as Item);
const noop = () => undefined;
const html = (props: Partial<Parameters<typeof DeletedItemBanner>[0]> = {}) =>
  renderToStaticMarkup(createElement(DeletedItemBanner, { item: item(), project: { status: 'active' }, right: 'yes', busy: false, onRestore: noop, ...props }));

describe('bandeau « supprimé » de la fiche', () => {
  it('la date, puis le bouton « Restaurer A-1 » (nom accessible avec la référence)', () => {
    const out = html();
    expect(out).toMatch(/Cet élément a été supprimé le .*\./);
    expect(out).toContain('aria-label="Restaurer A-1"');
    expect(out.indexOf('Cet élément a été supprimé')).toBeLessThan(out.indexOf('Restaurer A-1'));
    expect(out).not.toMatch(/<button[^>]*\sdisabled/);
  });

  it('désactivé avec sa raison pour un projet clôturé, archivé ou supprimé ; la raison est reliée au bouton', () => {
    const reasons = {
      closed: 'Ce projet est clôturé : rouvrez-le pour restaurer cet élément.',
      archived: 'Ce projet est archivé : désarchivez-le pour restaurer cet élément.',
    } as const;
    for (const status of ['closed', 'archived'] as const) {
      const out = html({ project: { status } });
      expect(out).toContain(reasons[status]);
      expect(out).toMatch(/<button[^>]*disabled[^>]*>/);
      const id = /aria-describedby="([^"]+)"/.exec(out)![1]!;
      expect(out).toContain(`id="${id}"`);
    }
    const trashed = html({ project: { status: 'active', deletedAt: '2026-10-06T10:00:00.000Z' } });
    expect(trashed).toContain('Ce projet est supprimé : restaurez-le d’abord pour restaurer cet élément.');
    expect(trashed).toMatch(/<button[^>]*disabled[^>]*>/);
    // Supprimé passe avant clôturé.
    expect(html({ project: { status: 'closed', deletedAt: '2026-10-06T10:00:00.000Z' } })).toContain('Ce projet est supprimé');
    expect(restoreBlockedReason({ status: 'active' })).toBeNull();
  });

  it('sans droit : la phrase, pas de bouton ; « selon l’élément » : essayable ; droit pas encore lu : le bouton (le noyau décide)', () => {
    const no = html({ right: 'no' });
    expect(no).toContain(NO_RESTORE_RIGHT);
    expect(no).not.toContain('Restaurer A-1');
    expect(html({ right: 'partial' })).toContain('aria-label="Restaurer A-1"');
    expect(html({ right: undefined })).toContain('aria-label="Restaurer A-1"');
  });

  it('absent pour un élément vivant et pour une copie partielle', () => {
    expect(html({ item: item({ deletedAt: null }) })).toBe('');
    expect(html({ item: item({ copy: true }) })).toBe('');
  });

  it('en cours : le bouton garde son nom et reste désactivé le temps de l’appel', () => {
    const out = html({ busy: true });
    expect(out).toContain('Restauration…');
    expect(out).toMatch(/<button[^>]*disabled[^>]*>/);
  });
});

describe('voie (b) : le composant partagé et les réexportations d’A4', () => {
  it('trash-model et RestoreItemButton réexportent les mêmes fonctions', () => {
    expect(FromTrashModel.restoreBlockedReason).toBe(Shared.restoreBlockedReason);
    expect(FromTrashModel.NO_RESTORE_RIGHT).toBe(Shared.NO_RESTORE_RIGHT);
    expect(FromTrashModel.restoreMessage).toBe(Shared.restoreMessage);
    expect(FromTrashButton.RestoreItemButton).toBe(Shared.RestoreItemButton);
    expect(FromTrashButton.useRestoreItem).toBe(Shared.useRestoreItem);
  });

  it('messages identiques à ceux d’A4', () => {
    expect(restoreMessage(item({ ref: 'A-3', title: 'Relancer' }), { name: 'Alpha' })).toBe('A-3 « Relancer » est revenu dans le projet « Alpha ».');
    expect(restoreMessage(item({ ref: 'A-3', title: 'Relancer' }))).toBe('A-3 « Relancer » est revenu dans ce projet.');
    expect(NO_RESTORE_RIGHT).toBe('Votre compte ne peut pas restaurer d’élément dans ce projet.');
    expect(restoreBlockedReason({ status: 'closed' })).toBe('Ce projet est clôturé : rouvrez-le pour restaurer cet élément.');
    expect(restoreBlockedReason({ status: 'archived' })).toBe('Ce projet est archivé : désarchivez-le pour restaurer cet élément.');
  });
});
