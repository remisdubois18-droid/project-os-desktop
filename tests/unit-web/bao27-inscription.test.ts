/**
 * BAO-27 relance 1 (D-259) — « Inscrire dans mes jours » sous un compte non administrateur : `workcal.get` ne lui rend que la ligne de son
 * compte, donc l'écran ne peut pas voir une ligne saisie par son nom. Le service dit seulement qu'elle existe (`nameLine`) : l'écran refuse
 * alors l'inscription, l'explique, et n'appelle jamais `workcal.setPerson`. Faux client, sans jsdom ; dates écrites en dur.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { WorkcalLeave } from '../../src/core/contracts/api/workcal';

const S = vi.hoisted(() => ({ calls: [] as { account: unknown; method: string }[], people: [] as unknown[] }));

vi.mock('../../src/renderer/api/client', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../src/renderer/api/client')>();
  return {
    ...real,
    callFor: async (account: unknown, method: string) => {
      S.calls.push({ account, method });
      if (method === 'workcal.get') return { people: S.people };
      return { team: true, accountId: 'acc-marie', admin: false, hasManager: true, requests: [] };
    },
  };
});

const { recordLeave, NAME_LINE_PROBLEM } = await import('../../src/renderer/features/workdays/leave/leave-api');

const approved = (over: Partial<WorkcalLeave> = {}): WorkcalLeave => ({
  id: 'd-1', account: 'acc-marie', accountName: 'Marie', from: '2031-03-10', to: '2031-03-14', part: 'day', status: 'approved', recorded: false, nameLine: false,
  decidedBy: 'acc-remi', decidedByName: 'Rémi', decidedAt: '2026-11-20T12:00:00.000Z', rev: 2, createdAt: '2026-11-19T10:00:00.000Z', mine: true, canDecide: false, ...over,
});
const view = { account: 'acc-marie', leaves: null };

beforeEach(() => {
  S.calls = [];
  S.people = [];
});

describe('BAO-27 relance 1 : inscription refusée quand des jours sont saisis par le nom', () => {
  it('compte non administrateur : sa lecture ne montre aucune ligne par le nom, le service dit qu’il en existe une : refus expliqué, aucune écriture', async () => {
    await expect(recordLeave(view, approved({ nameLine: true }))).rejects.toMatchObject({ code: 'VALIDATION', message: NAME_LINE_PROBLEM });
    expect(S.calls.map((c) => c.method)).not.toContain('workcal.setPerson');
    expect(NAME_LINE_PROBLEM).toContain('L’absence n’a pas été inscrite');
    expect(NAME_LINE_PROBLEM).toContain('demandez à un Administrateur');
  });
  it('Administrateur qui lit la ligne par le nom : même refus, même sans le signal du service', async () => {
    S.people = [{ name: 'Marie', account: null, rhythms: [], off: [], worked: [] }];
    await expect(recordLeave(view, approved())).rejects.toMatchObject({ code: 'VALIDATION', message: NAME_LINE_PROBLEM });
    expect(S.calls.map((c) => c.method)).toEqual(['workcal.get']);
  });
  it('aucune ligne par le nom : l’absence est inscrite par l’écrivain d’aujourd’hui, sous le compte lu', async () => {
    await recordLeave(view, approved());
    expect(S.calls).toEqual([
      { account: 'acc-marie', method: 'workcal.get' },
      { account: 'acc-marie', method: 'workcal.setPerson' },
      { account: 'acc-marie', method: 'workcal.leaves' },
    ]);
  });
});
