/**
 * W4-2 (equipe-2) : les libellés « coffre illisible » de « Point de synchronisation » et de « Mise en place de l’équipe » donnent le
 * geste juste (déverrouiller le coffre par le bandeau) avant de conseiller de ressaisir le jeton, et la page se relit quand l’état du
 * coffre change (`vaultChanged`, jamais à la première lecture). La relecture réelle (déverrouillage par le bandeau, page ouverte) est
 * prouvée par l’essai e2e `w4-2-equipe-coffre`.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { SyncJournal, SyncStatus } from '../../src/core/contracts/api/sync';
import { vaultChanged } from '../../src/renderer/features/sync/vault-reload';

const status: SyncStatus = {
  available: true,
  reason: null,
  point: { url: 'http://127.0.0.1:9', profile: 'poste', destination: 'ce poste', updatedAt: '2026-11-13T10:00:00.000Z', updatedBy: 'Camille' },
  token: 'unreadable',
  node: { state: 'unreadable', node: null, since: null, tokenAccountId: null },
  clockOffsetMs: null,
  pointIdKnown: false,
  status: 'simulated',
  statusLabel: 'testé sur serveur simulé',
} as unknown as SyncStatus;
const journal = { counts: { applied: 0, pending: 0, refused: 0, local: 0, interrupted: 0 }, entries: [], received: { applied: 0, failed: [] }, divergences: [], lastSeq: 0 } as unknown as SyncJournal;

vi.mock('../../src/renderer/api/client', async (orig) => ({
  ...(await orig<typeof import('../../src/renderer/api/client')>()),
  // Les lectures sont synchrones (`useQuery` simulé) : chaque valeur porte un `catch` qui la rend telle quelle.
  call: (method: string) => {
    const valeur: unknown =
    method === 'sync.status'
      ? status
      : method === 'sync.journal'
        ? journal
        : method === 'access.status'
          ? { team: true, currentAccount: null }
          : method === 'workspace.current'
            ? { name: 'Équipe', directory: '/x' }
            : method === 'sync.profiles'
              ? []
              : method === 'access.myPermissions'
                ? { capabilities: [] }
                : [];
    return Object.assign(valeur as object, { catch: () => valeur });
  },
}));
vi.mock('../../src/renderer/api/hooks', () => ({
  useQuery: (fn: () => unknown) => ({ data: fn(), error: null, loading: false, reload: () => undefined }),
}));
vi.mock('../../src/renderer/components/toast', () => ({ useToast: () => ({ show: () => undefined, push: () => undefined }) }));
// Rendu statique : le magasin externe du coffre n'a pas d'instantané serveur ; l'état est donné tel quel.
vi.mock('../../src/renderer/features/vault/vault-state', () => ({ useVaultStatus: () => ({ status: null, error: null, loading: false, refresh: () => undefined }) }));
vi.mock('../../src/renderer/shell/navigation', () => ({ useNavigation: () => ({ navigate: () => undefined }) }));

const GESTE = 'coffre du poste verrouillé ou illisible : déverrouillez-le (bandeau du coffre)';

describe('coffre illisible : le geste juste avant de ressaisir le jeton', () => {
  it('« Point de synchronisation » : jeton et poste', async () => {
    const { SyncPage } = await import('../../src/renderer/features/sync/SyncPage');
    const html = renderToStaticMarkup(createElement(SyncPage));
    expect(html.split(GESTE).length - 1).toBeGreaterThanOrEqual(2);
    expect(html).toContain('s’il reste illisible, ressaisissez le jeton de ce poste puis réinscrivez ce poste');
    expect(html).not.toContain('coffre du poste illisible');
  });

  it('« Mise en place de l’équipe » : jeton et poste', async () => {
    const { PromoteWizard } = await import('../../src/renderer/features/team-setup/PromoteWizard');
    const html = renderToStaticMarkup(createElement(PromoteWizard));
    expect(html).toContain(`Jeton : ${GESTE} ; s’il reste illisible, ressaisissez le jeton.`);
    expect(html).toContain(`Inscription : ${GESTE} ; s’il reste illisible, réinscrivez ce poste.`);
    expect(html).not.toContain('coffre du poste illisible');
  });
});

describe('relecture quand l’état du coffre change', () => {
  it('jamais à la première lecture ni sans changement ; oui au déverrouillage et au verrouillage', () => {
    expect(vaultChanged(null, 'app-vault-locked')).toBe(false);
    expect(vaultChanged('app-vault-locked', 'app-vault-locked')).toBe(false);
    expect(vaultChanged('app-vault-locked', null)).toBe(false);
    expect(vaultChanged('app-vault-locked', 'app-vault-unlocked')).toBe(true);
    expect(vaultChanged('app-vault-unlocked', 'app-vault-locked')).toBe(true);
  });
});
