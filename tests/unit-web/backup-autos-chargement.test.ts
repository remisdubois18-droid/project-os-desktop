/**
 * Liste des sauvegardes automatiques (`BackupPage`, rendu statique, API simulée) : la vérification de chaque archive en
 * entier peut durer plusieurs secondes (9,5 s mesurées pour 30 000 fichiers, décision 4C) ; tant qu'elle dure, la
 * section le dit au lieu de rester vide.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

const state: { autos: { data: unknown; error: unknown; loading: boolean } } = { autos: { data: undefined, error: null, loading: true } };

vi.mock('../../src/renderer/api/client', async (orig) => ({
  ...(await orig<typeof import('../../src/renderer/api/client')>()),
  call: () => undefined,
}));
vi.mock('../../src/renderer/api/hooks', () => ({
  useQuery: (fn: () => unknown) => {
    const name = String(fn);
    if (name.includes('backup.listAutomatic')) return { ...state.autos, reload: () => undefined };
    if (name.includes('backup.uncitedFiles')) return { data: null, error: null, loading: false, reload: () => undefined };
    return { data: { info: { name: 'Équipe', directory: '/espace' } }, error: null, loading: false, reload: () => undefined };
  },
}));
vi.mock('../../src/renderer/components/toast', () => ({ useToast: () => ({ show: () => undefined, push: () => undefined }) }));

describe('sauvegardes automatiques : indication pendant la vérification', () => {
  it('chargement en cours : message visible, ni tableau ni « aucune sauvegarde »', async () => {
    const { BackupPage } = await import('../../src/renderer/features/backup/BackupPage');
    state.autos = { data: undefined, error: null, loading: true };
    const html = renderToStaticMarkup(createElement(BackupPage));
    expect(html).toContain('data-testid="backup-autos-loading"');
    expect(html).toContain('Vérification des sauvegardes automatiques en cours');
    expect(html).not.toContain('Aucune sauvegarde automatique');
  });

  it('liste rendue (vide) : plus de message de chargement', async () => {
    const { BackupPage } = await import('../../src/renderer/features/backup/BackupPage');
    state.autos = { data: [], error: null, loading: false };
    const html = renderToStaticMarkup(createElement(BackupPage));
    expect(html).not.toContain('backup-autos-loading');
    expect(html).toContain('Aucune sauvegarde automatique');
  });
});
