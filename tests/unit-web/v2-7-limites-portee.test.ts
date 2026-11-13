/**
 * V2-7, point 4 : la note « Limites » ne promet pas « une copie complète » à chaque poste — un compte limité à certains
 * projets reçoit le tirage restreint à sa portée (`served_scope`, état réduit au point).
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { SyncJournal, SyncStatus } from '../../src/core/contracts/api/sync';

const PIN = 'a1b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3d4e5f60718293a4b5c6d7e8f90';
const state: { status: SyncStatus; journal: SyncJournal } = {
  status: {
    available: true,
    reason: null,
    point: { url: 'https://point.exemple', profile: 'serveur-local', destination: 'hors de ce poste', updatedAt: '2026-10-02T12:00:00.000Z', updatedBy: 'Camille', certificateSha256: PIN },
    token: 'ok',
    node: { state: 'registered', node: 'N1', since: null, tokenAccountId: null },
    clockOffsetMs: null,
    pointIdKnown: true,
    status: 'simulated',
    statusLabel: 'testé sur serveur simulé',
  },
  journal: {
    counts: { applied: 0, pending: 0, refused: 0, local: 0, interrupted: 0 },
    entries: [],
    received: { applied: 0, failed: [{ id: 'o1', method: 'items.create', accountName: 'Camille', accountId: 'acc-1', pointSeq: 7, error: { code: 'CONFLICT', message: 'Refus du module.' } }] },
    divergences: [],
    lastSeq: 7,
  } as unknown as SyncJournal,
};

vi.mock('../../src/renderer/api/client', async (orig) => ({
  ...(await orig<typeof import('../../src/renderer/api/client')>()),
  call: (method: string) =>
    method === 'sync.status'
      ? state.status
      : method === 'sync.journal'
        ? state.journal
        : method === 'access.myPermissions'
          ? { capabilities: [{ method: 'sync.movePoint', decision: 'granted', label: 'Déménager le point' }, { method: 'sync.leave', decision: 'granted', label: 'Quitter' }] }
          // `ConflictsSection` lit `access.accounts` avec `.catch` (S1 des conflits) : le vrai `call` rend une promesse ; ici les
          // lectures sont synchrones (`useQuery` simulé), la liste vide porte donc un `catch` qui la rend telle quelle.
          : Object.assign([], { catch: () => [] }),
}));
vi.mock('../../src/renderer/api/hooks', () => ({
  useQuery: (fn: () => unknown) => ({ data: fn(), error: null, loading: false, reload: () => undefined }),
}));
vi.mock('../../src/renderer/components/toast', () => ({ useToast: () => ({ show: () => undefined, push: () => undefined }) }));

describe('V2-7 : note « Limites » de la page Synchronisation', () => {
  it('dit la portée du compte, jamais « copie complète » pour chaque poste', async () => {
    const { SyncPage } = await import('../../src/renderer/features/sync/SyncPage');
    const html = renderToStaticMarkup(createElement(SyncPage));
    const note = html.match(/<p[^>]*aria-label="Limites de la synchronisation"[^>]*>([\s\S]*?)<\/p>/)?.[1] ?? '';
    expect(note).not.toMatch(/copie complète/);
    expect(note).toMatch(/chaque poste reçoit le contenu synchronisé que son compte peut lire : tous les projets pour un compte sans limite, seulement ceux qui lui sont ouverts pour un compte limité à certains projets/);
  });
});
