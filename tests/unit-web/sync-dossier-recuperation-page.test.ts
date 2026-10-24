/**
 * Tranche T1c de `sync-documents` (D-SD-9 A), reprise après relecture : écran du point rendu en entier (`SyncPage`, rendu
 * statique, API simulée), comme `sync-page-empreinte.test.ts`.
 * - Défaut (D), mineur 2 de la relecture : après une sortie d'équipe (statut « indisponible », espace redevenu
 *   individuel), le travail non retenu gardé sur ce poste reste présenté (« Travail non retenu par l'équipe ») ; rien
 *   n'est rendu en mode individuel sans entrée.
 * - Mineur 6 de la relecture : un conflit fermé par le réalignement (`resolution = 'realigned'`) dit « valeur du point
 *   rétablie ; votre valeur est dans le dossier de récupération » et mène à l'entrée qui garde la valeur.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { SyncConflict, SyncRecoveryItem, SyncStatus } from '../../src/core/contracts/api/sync';

const AT = '2026-10-19T09:30:00.000Z';
const entry: SyncRecoveryItem = {
  id: 'entree-1',
  kind: 'refused-value',
  kindLabel: 'valeur saisie',
  label: 'Modifier un objet',
  method: 'items.update',
  reason: 'refused-value',
  reasonLabel: 'valeur du point rétablie par le réalignement ; votre valeur est gardée ici',
  at: AT,
  createdAt: AT,
  size: null,
  sha256: null,
  hasFile: false,
  entityKind: 'item',
  entityId: 'objet-1',
  originProjectId: 'projet-alpha',
  projectName: 'Alpha',
  objectTitle: 'Objet Alpha',
  outcome: null,
  outcomeAt: null,
  groupKey: ['refused-value', 'items.update', 'projet-alpha', AT.slice(0, 10)].join('|'),
};
const realignedConflict = {
  id: 'conflit-1',
  opId: 'op-1',
  kind: 'same-field',
  kindLabel: 'Même champ modifié',
  message: 'Titre modifié des deux côtés.',
  entityKind: 'item',
  entityId: 'objet-1',
  projectId: 'projet-alpha',
  fields: [],
  state: 'resolved',
  resolution: 'realigned',
  recoveryItemId: 'entree-1',
  resolvedAt: AT,
  detectedAt: AT,
} as unknown as SyncConflict;

const unavailable: SyncStatus = {
  available: false,
  reason: 'Espace individuel : la synchronisation n’est pas activée.',
  point: null,
  token: 'absent',
  node: { state: 'individual', node: null, since: null, tokenAccountId: null },
  clockOffsetMs: null,
  pointIdKnown: false,
  status: 'simulated',
  statusLabel: 'non activé',
} as unknown as SyncStatus;

const state: { items: SyncRecoveryItem[]; resolved: SyncConflict[] } = { items: [], resolved: [] };

vi.mock('../../src/renderer/api/client', async (orig) => ({
  ...(await orig<typeof import('../../src/renderer/api/client')>()),
  call: (method: string, params?: { state?: string }) => {
    if (method === 'sync.status') return unavailable;
    if (method === 'sync.journal') return { counts: { applied: 0, pending: 0, refused: 0, local: 0, interrupted: 0 }, entries: [], received: { applied: 0, failed: [] }, divergences: [], lastSeq: 0 };
    if (method === 'sync.recoveryList') return { items: state.items, totalBytes: 0 };
    if (method === 'sync.conflicts') return params?.state === 'resolved' ? state.resolved : [];
    return [];
  },
}));
vi.mock('../../src/renderer/api/hooks', () => ({
  useQuery: (fn: () => unknown) => ({ data: fn(), error: null, loading: false, reload: () => undefined }),
}));
vi.mock('../../src/renderer/components/toast', () => ({ useToast: () => ({ show: () => undefined, push: () => undefined }) }));

beforeEach(() => {
  state.items = [];
  state.resolved = [];
});

describe('T1c — écran du point après une sortie d’équipe (défaut D) et conflits fermés par le réalignement (mineur 6)', () => {
  it('statut indisponible avec une entrée gardée : le dossier est présenté, avec l’entrée et ses actions', async () => {
    state.items = [entry];
    const { SyncPage } = await import('../../src/renderer/features/sync/SyncPage');
    const html = renderToStaticMarkup(createElement(SyncPage));
    expect(html).toContain('Espace individuel : la synchronisation n’est pas activée.');
    expect(html).toContain('Travail non retenu par l’équipe');
    expect(html).toContain('data-testid="recovery-entry"');
    expect(html).toContain('Modifier un objet');
    expect(html).toContain('Exporter…');
    expect(html).toContain('Effacer…');
  });

  it('statut indisponible sans entrée (mode individuel) : rien du dossier n’est rendu', async () => {
    const { SyncPage } = await import('../../src/renderer/features/sync/SyncPage');
    const html = renderToStaticMarkup(createElement(SyncPage));
    expect(html).not.toContain('Travail non retenu par l’équipe');
  });

  it('conflit fermé par le réalignement : le texte de la fiche et le lien vers l’entrée qui garde la valeur', async () => {
    state.items = [entry];
    state.resolved = [realignedConflict, { ...realignedConflict, id: 'conflit-2', resolution: 'theirs', recoveryItemId: null } as unknown as SyncConflict, { ...realignedConflict, id: 'conflit-3', recoveryItemId: 'entree-effacee' } as unknown as SyncConflict];
    const { SyncPage } = await import('../../src/renderer/features/sync/SyncPage');
    const html = renderToStaticMarkup(createElement(SyncPage));
    expect(html.match(/data-testid="recovery-realigned-conflict"/g)).toHaveLength(1);
    expect(html).toContain('Conflit « Même champ modifié »');
    expect(html).toContain('valeur du point rétablie ; votre valeur est dans le dossier de récupération');
    expect(html).toContain('Consulter la valeur gardée');
  });
});
