/** D-1213 : quand chaque envoi déposé se relit, ce qui se remet, et ce qui se dit. */
import { afterEach, expect, it, vi } from 'vitest';
import { TeamFolderAway } from '../../src/backend/modules/team/transport/folder/causes';
import type { FolderTransport } from '../../src/backend/modules/team/transport/folder/transport';
import type { MendableLots, TeamLedger } from '../../src/backend/modules/team/transport/ledger';
import { Reread, REREAD_TIMES } from '../../src/backend/modules/team/transport/reread';
import { TeamTransportError, type TeamHead } from '../../src/core/contracts/team';

const HEURE = 3600_000;
afterEach(() => vi.useRealTimers());

const fiche = (deviceId: string, scope: string, seq = 9): TeamHead => ({ deviceId, scope, first: 1, seq, sha256: 'x' });
function banc({ admin = false, garde = true, gardees = {}, remet = () => Promise.resolve() }: { admin?: boolean; garde?: boolean; gardees?: Record<string, number>; remet?: () => Promise<void> } = {}) {
  if (!vi.isFakeTimers()) vi.useFakeTimers({ toFake: ['Date'], now: 1_000 * HEURE });
  let notees: Record<string, number> = {};
  const lus: string[] = [];
  const remis: string[] = [];
  const abimes = new Map<string, { from: number; to: number }>();
  const pose = (scope: string, deviceId: string, from: number, n: number) => remet().then(() => {
    remis.push(`${deviceId} ${scope} ${from}-${from + n - 1}`);
    const part = abimes.get(`${deviceId} ${scope}`);
    if (part && from <= part.from) abimes.delete(`${deviceId} ${scope}`);
  });
  const transport = {
    reread: ({ scope, deviceId, from, to }: { scope: string; deviceId: string; from: number; to: number }) => {
      lus.push(`${deviceId} ${scope} ${from}-${to}`);
      const part = abimes.get(`${deviceId} ${scope}`);
      return Promise.resolve(part && part.from >= from && part.to <= to ? [part] : []);
    },
    append: (scope: string, from: number, lots: Uint8Array[]) => pose(scope, 'moi', from, lots.length),
    bring: (scope: string, _key: string, from: number, lots: Uint8Array[]) => pose(scope, 'parti', from, lots.length),
  } as unknown as FolderTransport;
  const lots = (deviceId: string, scope: string, isOwn: boolean): MendableLots => ({ deviceId, scope, signKey: 'k', to: 9, isGone: !isOwn, isOwn });
  const ledger = {
    mendable: () => [lots('moi', 'team', true), lots('moi', 'projet', true), lots('parti', 'team', false)],
    resend: ({ from }: { from: number }) => (garde ? Array.from({ length: 10 - from }, () => new Uint8Array(1)) : []),
  } as unknown as TeamLedger;
  const relecture = new Reread(transport, ledger, { isKnown: (id) => id !== 'intrus', isAdmin: () => admin }, (fn) => Promise.resolve(fn()), new AbortController().signal, { kept: gardees, keep: (d) => void (notees = d) });
  const heads = [fiche('moi', 'team'), fiche('autre', 'team'), fiche('parti', 'team'), fiche('intrus', 'team'), fiche('moi', 'projet', 12), fiche('autre', 'projet')];
  const tour = async (which: 'due' | 'mine' | 'all' = 'due') => (lus.splice(0), await relecture.run(heads, which), [...lus]);
  return { relecture, heads, tour, abimes, remis, notees: () => notees };
}

it('de lui-même : les siens ; « équipe » toutes les heures, le reste une fois par jour', async () => {
  const { tour, relecture, heads } = banc();
  // Ce qui n'est pas encore noté comme déposé (10 à 12) attend la boucle d'échange.
  expect(await tour()).toEqual(['moi team 1-9', 'moi projet 1-9']);
  expect(await tour()).toEqual([]);
  vi.setSystemTime(Date.now() + REREAD_TIMES.ownTeamMs);
  expect(await tour()).toEqual(['moi team 1-9']);
  vi.setSystemTime(Date.now() + REREAD_TIMES.againMs);
  expect(await tour()).toHaveLength(2);
  expect(relecture.since(heads)).toBeNull();
});

it('un administrateur relit aussi ceux d’un ordinateur parti, et les envois « équipe » des autres, sans quoi personne n’entre', async () => {
  const { tour } = banc({ admin: true });
  expect(await tour()).toEqual(['moi team 1-9', 'autre team 1-9', 'parti team 1-9', 'moi projet 1-9']);
});

it('une ouverture ne relit pas ce qui vient de l’être ; ce qui ne se lisait pas, si', async () => {
  const hier = banc({ garde: false });
  hier.abimes.set('moi projet', { from: 4, to: 6 });
  await hier.tour();
  expect(hier.notees()).toEqual({ 'moi team': 1_000 * HEURE });
  expect(await banc({ gardees: hier.notees() }).tour()).toEqual(['moi projet 1-9']);
  // Notée par une horloge en avance : elle ne compte pas.
  expect(await banc({ gardees: { 'moi team': 2_000 * HEURE } }).tour()).toHaveLength(2);
});

it('à la demande : les siens, ou tout ; jamais deux fois de suite, jamais un inconnu', async () => {
  const { tour, relecture, heads } = banc();
  expect(await tour('mine')).toHaveLength(3);
  expect(await tour('mine')).toEqual([]);
  expect(await tour('all')).toEqual(['autre team 1-9', 'autre projet 1-9']);
  expect(relecture.since(heads)).toBe(new Date(1_000 * HEURE).toISOString());
});

it('remet ce qui ne se lit plus, et seulement cela', async () => {
  const { tour, abimes, remis, relecture } = banc({ admin: true });
  abimes.set('moi projet', { from: 4, to: 6 }).set('parti team', { from: 2, to: 2 });
  await tour();
  expect(remis).toEqual(['parti team 2-2', 'moi projet 4-6']);
  expect([...relecture.damaged()]).toEqual([]);
});

it('ce qui ne peut pas être remis d’ici se dit, se regarde à chaque passage, et ne se dit plus une fois réparé', async () => {
  const { tour, abimes, remis, relecture } = banc({ garde: false });
  abimes.set('moi team', { from: 4, to: 6 }).set('autre projet', { from: 1, to: 1 });
  await tour('all');
  expect(remis).toEqual([]);
  expect([...relecture.damaged()].sort()).toEqual(['autre', 'moi']);
  // Ses propres envois, qu'il n'a plus : à dire à la personne d'ici. Ceux d'un autre, non.
  expect([relecture.isStuck('moi'), relecture.isStuck('autre')]).toEqual([true, false]);
  expect(await tour()).toEqual(['moi team 4-6', 'autre projet 1-1']);
  abimes.clear();
  await tour();
  expect([...relecture.damaged()]).toEqual([]);
});

it.each([
  ['un fichier tenu', new TeamFolderAway('busy'), ['moi']],
  ['un autre envoi sous ce numéro', new TeamTransportError('taken', 'pris', 3), ['moi']],
  ['la place ne répond plus', new TeamTransportError('away', 'loin'), []],
])('%s : rien ne lève, et la suite se reprend', async (_, erreur, dits) => {
  let panne: Error | null = erreur;
  const { tour, abimes, remis, relecture } = banc({ remet: () => (panne === null ? Promise.resolve() : Promise.reject(panne)) });
  abimes.set('moi team', { from: 4, to: 6 });
  await tour();
  expect([...relecture.damaged()]).toEqual(dits);
  expect(relecture.isStuck('moi')).toBe(false);
  panne = null;
  await tour();
  expect(remis).toEqual(['moi team 4-6']);
  expect([...relecture.damaged()]).toEqual([]);
});
