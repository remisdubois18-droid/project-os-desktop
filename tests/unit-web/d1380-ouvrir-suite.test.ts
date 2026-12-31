/** D-1380 : où mène une réservation, un formulaire, un rappel ou un modèle de projet trouvé. */
import { describe, expect, it } from 'vitest';
import type { SearchHit } from '../../src/core/contracts/api/search';
import { requestOpening } from '../../src/renderer/features/search/use-search';
import { readBookingAnchor, readFormAnchor } from '../../src/renderer/shell/navigation';

const hit = (kind: SearchHit['kind'], more: Partial<SearchHit> = {}): SearchHit => ({ kind, id: 'x1', projectId: null, itemId: null, projectName: null, title: 'T', ref: '', typeLabel: '', state: null, snippet: '', snippetField: null, updatedAt: '2026-01-01T00:00:00.000Z', ...more }) as SearchHit;
const anchorOf = (h: SearchHit) => {
  const route = requestOpening(h);
  return 'anchor' in route ? (route.anchor ?? null) : null;
};

describe('D-1380 — ouvrir ce qui est trouvé', () => {
  it('une réservation : le calendrier des salles, à sa date', () => {
    const h = hit('booking', { day: '2031-01-12' });
    expect(requestOpening(h)).toMatchObject({ kind: 'section', key: 'bookings' });
    expect(readBookingAnchor(anchorOf(h))).toEqual({ id: 'x1', day: '2031-01-12' });
    // Un repère nu désigne une salle (D-831).
    expect(readBookingAnchor('x1')).toBeNull();
  });
  it('un formulaire : dans son projet, sinon dans « Demandes »', () => {
    expect(requestOpening(hit('form', { projectId: 'P' }))).toEqual({ kind: 'project', projectId: 'P', tab: 'tab:forms', anchor: 'x1' });
    const h = hit('form');
    expect(requestOpening(h)).toMatchObject({ kind: 'section', key: 'requests' });
    expect(readFormAnchor(anchorOf(h))).toBe('x1');
    expect(readFormAnchor('x1')).toBeNull();
  });
  it('un sondage : l’onglet des sondages de son projet, sur lui (D-1499)', () => {
    expect(requestOpening(hit('survey', { projectId: 'P' }))).toEqual({ kind: 'project', projectId: 'P', tab: 'tab:surveys', anchor: 'x1' });
  });
  it('un modèle : la page des modèles de projet ; un rappel : la fiche de son élément', () => {
    expect(requestOpening(hit('model'))).toMatchObject({ kind: 'section', key: 'project-templates', anchor: 'modele-x1' });
    expect(requestOpening(hit('reminder', { projectId: 'P', itemId: 'i1' }))).toMatchObject({ kind: 'project', projectId: 'P' });
  });
});
