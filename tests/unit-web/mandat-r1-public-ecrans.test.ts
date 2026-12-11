/**
 * Mandat D-288, tranche r1-public (D-296, UC-30) — console de séance : l'état relayé à l'écran public porte la collecte ;
 * lecture des captures sans refus inscrit (aucun appel sans droit acquis), rien sans capture ni en cas d'échec ; phrase
 * discrète de la console « La salle voit : … ». Rendu statique (`react-dom/server`) : les effets ne s'exécutent pas.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { CaptureSummary } from '../../src/core/contracts/api/recordings';

(globalThis as unknown as { window: object }).window = { localStorage: { getItem: () => null, setItem: () => undefined, removeItem: () => undefined } };

/** Appel direct au noyau : jamais pour cette lecture (un appel sans droit inscrirait un refus au Journal). */
const direct = vi.fn(async (..._args: unknown[]): Promise<unknown> => { throw new Error('appel direct interdit'); });
vi.mock('../../src/renderer/api/client', async (orig) => ({ ...(await orig<object>()), call: (...a: unknown[]) => direct(...a), callFor: (...a: unknown[]) => direct(...a) }));
/** `callIfAllowed` simulé : droit acquis → réponse ; sinon `null` sans appel. */
let answer: 'refus' | 'panne' | CaptureSummary[] = [];
const asked: unknown[][] = [];
vi.mock('../../src/renderer/components/permissions', async (orig) => ({
  ...(await orig<object>()),
  callIfAllowed: async (...a: unknown[]) => {
    asked.push(a);
    if (answer === 'refus') return null;
    if (answer === 'panne') throw new Error('base indisponible');
    return answer;
  },
}));

const { CollectionNotice, buildPublicState, readCollection } = await import('../../src/renderer/features/meetings/SessionConsole');

const capture = (status: CaptureSummary['status'], startedAt = '2026-12-09T09:00:00Z'): CaptureSummary => ({
  id: `c-${status}`, meetingId: 'm1', status, mimeType: 'audio/webm', bytes: 10, chunks: 1, seconds: 3, startedAt, startedBy: 'Claire',
  endedAt: null, recordingId: null, note: null, keepable: false,
});

beforeEach(() => {
  direct.mockClear();
  asked.length = 0;
  answer = [];
});

describe('état relayé à la fenêtre publique', () => {
  const base = { titre: 'Budget', running: false, anchor: { base: 0, at: 1_000 }, noir: false, slide: null };
  it('porte la collecte quand il y en a une', () => {
    expect(buildPublicState({ ...base, collecte: 'active' })).toEqual({ titre: 'Budget', minuteur: { enMarche: false, secondesDeBase: 0, horodatage: 1_000 }, noir: false, collecte: 'active' });
    expect(buildPublicState({ ...base, collecte: 'suspendue', slide: 'data:image/jpeg;base64,/9j/' })).toMatchObject({ diapo: 'data:image/jpeg;base64,/9j/', collecte: 'suspendue' });
  });
  it('sans collecte : aucun champ `collecte` (état d’avant, inchangé)', () => {
    const s = buildPublicState({ ...base, collecte: null });
    expect('collecte' in s).toBe(false);
    expect(Object.keys(s).sort()).toEqual(['minuteur', 'noir', 'titre']);
  });
});

describe('lecture des captures de la réunion', () => {
  it('passe par `callIfAllowed` (projet de la réunion), jamais par un appel direct', async () => {
    answer = [capture('active')];
    expect(await readCollection('m1', 'p1')).toBe('active');
    expect(asked).toEqual([['recordings.captures', { meetingId: 'm1' }, 'p1']]);
    expect(direct).not.toHaveBeenCalled();
  });
  it('droit non acquis : rien, et aucun appel au noyau (aucun refus inscrit)', async () => {
    answer = 'refus';
    expect(await readCollection('m1', 'p1')).toBeNull();
    expect(direct).not.toHaveBeenCalled();
  });
  it('aucune capture, capture terminée : rien', async () => {
    answer = [];
    expect(await readCollection('m1', 'p1')).toBeNull();
    answer = [capture('finished')];
    expect(await readCollection('m1', 'p1')).toBeNull();
  });
  it('lecture en échec : rien (jamais un état deviné)', async () => {
    answer = 'panne';
    expect(await readCollection('m1', 'p1')).toBeNull();
  });
  it('capture la plus récente : interrompue hier, en pause aujourd’hui → suspendue', async () => {
    answer = [capture('interrupted', '2026-12-08T09:00:00Z'), capture('paused', '2026-12-09T09:00:00Z')];
    expect(await readCollection('m1', 'p1')).toBe('suspendue');
  });
  it('r1-panne : panne du micro restée ouverte sur la plus récente → interrompue (intervalles lus avec les captures)', async () => {
    answer = [{ ...capture('paused'), gaps: [{ kind: 'panne', from: '2026-12-09T09:05:00Z', to: null, atMs: 300_000 }] }];
    expect(await readCollection('m1', 'p1')).toBe('interrompue');
    answer = [{ ...capture('active'), gaps: [{ kind: 'panne', from: '2026-12-09T09:05:00Z', to: '2026-12-09T09:06:00Z', atMs: 300_000 }] }];
    expect(await readCollection('m1', 'p1')).toBe('active');
    expect(direct).not.toHaveBeenCalled();
  });
});

describe('phrase de la console, près de « Projeter »', () => {
  const html = (collecte: Parameters<typeof CollectionNotice>[0]['collecte']) => renderToStaticMarkup(createElement(CollectionNotice, { collecte }));
  it('dit ce que la salle lit', () => {
    expect(html('active')).toContain('La salle voit : Enregistrement en cours');
    expect(html('suspendue')).toContain('La salle voit : Enregistrement suspendu');
    expect(html('interrompue')).toContain('La salle voit : Enregistrement interrompu');
    expect(html('active')).toContain('data-public-collecte="active"');
  });
  it('rien sans collecte', () => {
    expect(html(null)).toBe('');
  });
});
