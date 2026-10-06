/**
 * Lectures des écrans de réunion et de l'onglet « Assistants » (chantier M) faites seulement avec le droit
 * (MC82-M-2, MC82-M-4) : sans droit, aucune de ces méthodes n'est appelée (donc aucun refus inscrit au Journal) et la
 * lecture rend `null` ; avec le droit, la méthode est appelée. Essai déterministe : client de l'API simulé.
 * (Fichier nommé `recordings-*` : seul motif d'essai `unit-web` attribué à M ; il couvre aussi les lectures des
 * fournisseurs montrées dans l'écran de réunion.)
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const GUARDED = ['recordings.meeting', 'proposals.list', 'providers.runs', 'providers.list', 'items.list'];
const calls: string[] = [];
let granted: string[] = [];

vi.mock('../../src/renderer/api/client', () => ({
  call: vi.fn(async (method: string) => {
    calls.push(method);
    if (method === 'access.status') return { team: true };
    if (method === 'access.myPermissions') return { capabilities: granted.map((m) => ({ method: m, decision: 'granted' })) };
    if (GUARDED.includes(method)) return method === 'recordings.meeting' ? { captures: [] } : [];
    throw new Error(`appel inattendu : ${method}`);
  }),
}));

const { assistantsReads } = await import('../../src/renderer/features/providers/reads');
const { meetingRecordingRead } = await import('../../src/renderer/features/recordings/reads');

const all = () =>
  Promise.all([
    meetingRecordingRead('m1', 'p1'),
    assistantsReads.proposals('p1'),
    assistantsReads.runs('p1'),
    assistantsReads.configs(),
    assistantsReads.meetings('p1', ['reunion']),
  ]);

beforeEach(() => {
  calls.length = 0;
  granted = [];
});

describe('lectures gardées par le droit (MC82-M-2, M-4)', () => {
  it('sans droit : aucune méthode lue n’est appelée, chaque lecture rend null', async () => {
    expect(await all()).toEqual([null, null, null, null, null]);
    expect(calls.filter((m) => GUARDED.includes(m))).toEqual([]);
    expect(new Set(calls)).toEqual(new Set(['access.status', 'access.myPermissions']));
  });

  it('avec le droit : chaque méthode est appelée une fois', async () => {
    granted = [...GUARDED];
    const r = await all();
    expect(r.every((x) => x !== null)).toBe(true);
    expect(calls.filter((m) => GUARDED.includes(m)).sort()).toEqual([...GUARDED].sort());
  });

  it('droit sur les seules réunions : l’état d’enregistrement n’est pas demandé', async () => {
    granted = ['items.list'];
    expect(await meetingRecordingRead('m1', 'p1')).toBeNull();
    expect(calls).not.toContain('recordings.meeting');
  });
});
