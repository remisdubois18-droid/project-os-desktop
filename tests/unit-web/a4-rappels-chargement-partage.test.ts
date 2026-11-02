/**
 * A4 — rappels : le centre et le déclencheur de la notification partagent un seul chargement en cours (pas de double
 * lecture au lancement) ; une lecture « fraîche » (changement de données, minuit) en relance une.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const calls: string[] = [];
vi.mock('../../src/renderer/api/client', async () => (await import('../helpers/client-pin-mock')).withPinned({
  call: vi.fn(async (method: string) => {
    calls.push(method);
    if (method === 'access.status') return { team: false };
    if (method === 'projects.list') return [];
    return null;
  }),
  onAppEvent: () => () => undefined,
  toApiError: (e: unknown) => e,
}));

beforeEach(() => {
  calls.length = 0;
});

describe('chargement partagé des rappels', () => {
  it('deux demandes simultanées : une seule lecture de la liste des projets', async () => {
    const { loadRemindersShared } = await import('../../src/renderer/features/reminders/data');
    const [a, b] = await Promise.all([loadRemindersShared(), loadRemindersShared()]);
    expect(a).toBe(b);
    expect(calls.filter((m) => m === 'projects.list')).toHaveLength(1);
    expect(a.reminders.total).toBe(0);
  });
  it('une lecture fraîche relance une lecture', async () => {
    const { loadRemindersShared } = await import('../../src/renderer/features/reminders/data');
    await loadRemindersShared();
    await loadRemindersShared(true);
    expect(calls.filter((m) => m === 'projects.list')).toHaveLength(2);
  });
});
