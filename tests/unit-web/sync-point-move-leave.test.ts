/**
 * Revue MC31-K-3 (suite de MC30-K-5) : écrans C7 (d), (e) de K, rendus par `react-dom/server` (environnement `node`, sans
 * interaction) : indication d'attente pendant la lecture de l'identité du point, erreur de l'aperçu des permissions, et
 * section jamais muette pendant la lecture des permissions. Limite : l'appel lent ou en échec n'est pas simulé (aucun
 * rendu interactif ici) ; les morceaux qui l'affichent sont rendus directement, et le parcours e2e vérifie la zone
 * d'attente vide après un refus.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { SyncStatus } from '../../src/core/contracts/api/sync';
import { MoveProgress, PointMoveLeave, RightsState } from '../../src/renderer/features/sync/PointMoveLeave';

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

describe('MC31-K-3 : indications des écrans C7', () => {
  it('« Vérification de l’adresse… » pendant `sync.movePoint`, zone d’état vide sinon', () => {
    const busy = renderToStaticMarkup(createElement(MoveProgress, { busy: true }));
    expect(busy).toContain('Vérification de l’adresse… (lecture de l’identité du point, jusqu’à 10 s)');
    expect(busy).toContain('role="status"');
    expect(renderToStaticMarkup(createElement(MoveProgress, { busy: false }))).toMatch(/<p[^>]*role="status"[^>]*><\/p>/);
  });

  it('aperçu des permissions illisible : erreur dite (jamais une section muette) ; en lecture : « Lecture des permissions… »', () => {
    const failed = renderToStaticMarkup(createElement(RightsState, { error: { code: 'INTERNAL', message: 'Lecture impossible.' } as never }));
    expect(failed).toContain('Permissions de ce compte illisibles : action indisponible');
    expect(failed).toContain('Lecture impossible.');
    expect(renderToStaticMarkup(createElement(RightsState, { error: null }))).toContain('Lecture des permissions de ce compte…');
  });

  it('section rendue avant la lecture des permissions : les deux sections le disent, aucun bouton', () => {
    const html = renderToStaticMarkup(createElement(PointMoveLeave, { status, nodeLabel: () => 'poste inscrit', onChanged: () => undefined }));
    expect(html).toContain('Point déménagé à une nouvelle adresse');
    expect(html).toContain('Sortie de ce poste de l’équipe');
    expect(html.match(/Lecture des permissions de ce compte…/g)?.length).toBe(2);
    expect(html).not.toContain('Suivre le point à cette adresse');
    expect(html).not.toContain('Faire quitter l’équipe à ce poste…');
  });
});
