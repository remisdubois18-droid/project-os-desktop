/**
 * Revue MC33-K-1 (Q7) : l'écran C7 affiche l'erreur de l'aperçu des permissions quand sa lecture échoue (deux sections,
 * deux bannières « Permissions de ce compte illisibles »), au lieu de « Lecture des permissions… ». `useQuery` simulé en
 * échec (rendu statique, environnement `node`). Limite écrite (Q6) : le texte d'attente pendant `sync.movePoint` n'est pas
 * simulé ici (aucun appel lent en rendu statique) ; son composant est tenu par `sync-point-move-leave.test.ts`.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { SyncStatus } from '../../src/core/contracts/api/sync';

vi.mock('../../src/renderer/api/hooks', () => ({
  useQuery: () => ({ data: undefined, error: { code: 'INTERNAL', message: 'Lecture de l’aperçu impossible.' }, loading: false, reload: () => undefined }),
}));

const status: SyncStatus = {
  available: true,
  reason: null,
  point: { url: 'https://point.exemple', profile: 'serveur-local', destination: 'hors de ce poste', updatedAt: '2026-10-02T12:00:00.000Z', updatedBy: 'Camille' },
  token: 'ok',
  node: { state: 'registered', node: 'N1', since: null, tokenAccountId: 'c1' },
  clockOffsetMs: null,
  pointIdKnown: true,
  status: 'simulated',
  statusLabel: 'testé sur serveur simulé',
};

describe('MC33-K-1 : erreur de l’aperçu des permissions affichée par l’écran C7', () => {
  it('deux bannières d’erreur, plus de « Lecture des permissions… », aucun bouton', async () => {
    const { PointMoveLeave } = await import('../../src/renderer/features/sync/PointMoveLeave');
    const html = renderToStaticMarkup(createElement(PointMoveLeave, { status, nodeLabel: () => 'poste inscrit', onChanged: () => undefined }));
    expect(html.match(/Permissions de ce compte illisibles : action indisponible/g)?.length).toBe(2);
    expect(html).toContain('Lecture de l’aperçu impossible.');
    expect(html).not.toContain('Lecture des permissions de ce compte…');
    expect(html).not.toContain('Suivre le point à cette adresse');
    expect(html).not.toContain('Faire quitter l’équipe à ce poste…');
  });
});
