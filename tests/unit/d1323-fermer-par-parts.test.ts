/** Fermer les changements d'ici par parts (D-1323) : tous partent, dans l'ordre, sans tenir l'application d'une traite. */
import { afterEach, expect, it, vi } from 'vitest';
import type { TeamScope } from '../../src/core/contracts/team';
import { Sealing, type SealingHooks } from '../../src/backend/modules/team/changes/sealing';

const cle = { keyId: 'k', key: Buffer.alloc(32, 7) };
const fermes = vi.hoisted(() => ({ ms: 0, now: 0 }));
vi.mock('../../src/backend/modules/team/keys/envelope', () => ({ sealOp: () => ((fermes.now += fermes.ms), { sha256: 'x', bytes: Buffer.from('lot') }) }));

afterEach(() => void vi.restoreAllMocks());

/** `lots` à fermer, de deux portées ; chacun prend `ms`. */
function fermeture(lots: number, ms: number, hooks: Partial<SealingHooks> = {}) {
  Object.assign(fermes, { ms, now: 0 });
  vi.spyOn(performance, 'now').mockImplementation(() => fermes.now);
  const portees: TeamScope[] = [{ kind: 'team' }, { kind: 'admins' }];
  const reste = Array.from({ length: lots }, (_, i) => ({ scope: portees[i < 3 ? 0 : 1]!, header: { seq: i + 1 } }));
  const faits: number[] = [];
  let enregistrements = 0;
  let equipe = 0;
  const changes = { nextToSeal: (peut: (s: TeamScope) => boolean) => (reste[0] && peut(reste[0].scope) ? reste[0] : null), sealed: (_scope: string, seq: number) => (reste.shift(), void faits.push(seq)) };
  const sealing = new Sealing({ tx: (fn) => ((enregistrements += 1), fn()) }, changes as never, {
    identity: () => ({ teamId: 't' }) as never,
    isIn: () => true,
    current: () => cle as never,
    isRenewing: () => false,
    teamSealed: () => void (equipe += 1),
    ...hooks,
  });
  return { sealing, faits, reste, compte: () => ({ enregistrements, equipe }) };
}

it('une part s’arrête au bout de son temps et dit qu’il en reste ; le tout est fermé dans l’ordre, une seule fois', () => {
  const f = fermeture(1_000, 1);
  let parts = 1;
  while (f.sealing.some()) {
    expect(f.faits.length).toBe(parts * 100);
    parts += 1;
  }
  expect([parts, f.faits]).toEqual([10, Array.from({ length: 1_000 }, (_, i) => i + 1)]);
  expect(f.compte()).toEqual({ enregistrements: 10, equipe: 3 });
  expect(f.sealing.some()).toBe(false);
  expect(f.compte().enregistrements).toBe(10);
});

it('un lot plus long qu’une part se ferme quand même', () => {
  const f = fermeture(3, 400);
  f.sealing.all();
  expect([f.faits, f.compte().enregistrements]).toEqual([[1, 2, 3], 3]);
});

it('hors de l’équipe, sans identité ou sans clé, rien ne se ferme ; pendant un changement de clés, la portée « équipe » seulement', () => {
  for (const hooks of [{ isIn: () => false }, { identity: () => null }, { current: () => null }]) {
    const f = fermeture(5, 1, hooks);
    expect([f.sealing.some(), f.faits]).toEqual([false, []]);
  }
  const f = fermeture(5, 1, { isRenewing: () => true });
  f.sealing.all();
  expect(f.faits).toEqual([1, 2, 3]);
});
