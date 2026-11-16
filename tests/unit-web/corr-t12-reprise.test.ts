/**
 * CORR-T12-REPRISE (UC-16, UC-37 ; D-132 (3) et (5)) — les règles d'échéance font leur tour dès que la pause est levée ou que le projet est revenu.
 * Sans .tsx ni jsdom : le pilote d'écran (`startDueRules`) tourne contre un faux serveur ; le jour et le minuteur sont injectés (aucun essai ne dépend de la date).
 * (a) pause levée → tour le même jour ; (b) prêt rendu + nouvelle ouverture → tour ; (c) tour qui a agi : rien de plus ; (d) plafond : inchangé ;
 * (e) la phrase de blocage n'est dite qu'une fois par jour ; (f) un seul bouton : rien ne se réveille ; (g) compte changé : le tour part sous le compte décidé.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { MethodDefinition } from '../../src/core/contracts/method';

type Rec = { m: string; p: Record<string, unknown>; account: unknown };
const S = vi.hoisted(() => ({
  calls: [] as { m: string; p: Record<string, unknown>; account: unknown }[],
  team: false,
  accountId: 'camille',
  paused: false,
  lent: false,
  used: 0,
  fired: [] as { ruleId: string; itemId: string; fireKey: string }[],
}));

const DAY = '2026-03-11';
const R1 = '00000000-0000-4000-8000-0000000000b1';

vi.mock('../../src/renderer/api/client', () => {
  const answer = (m: string, p: Record<string, unknown>): unknown => {
    switch (m) {
      case 'access.status': return S.team ? { team: true, currentAccount: { id: S.accountId } } : { team: false };
      case 'access.myPermissions': return { account: { id: S.accountId, name: 'Compte', active: true }, capabilities: ['rule.list', 'rule.listFired', 'rule.claimFired', 'rule.begin', 'rule.finish', 'rule.skip', 'board.get', 'board.getArchive', 'items.list', 'board.placeCard', 'board.setDone', 'label.attach', 'label.detach', 'board.archiveCards', 'comment.add', 'label.get', 'board.getDone'].map((method) => ({ method, decision: 'always' })) };
      case 'projectfile.relays': return S.lent ? [{ projectId: 'p', role: 'gave', state: 'open' }] : [];
      case 'rule.list': return { projectId: 'p', paused: S.paused, capPerHour: 100, usedInHour: S.used, skippedInHour: 0, asOf: '', runs: [], rules: [{ id: R1, viewKey: 'kanban', name: 'R', spec: { when: { kind: 'overdue' }, only: [], then: [{ kind: 'comment', text: 'x' }] }, enabled: true, position: 1, archivedAt: null, problem: null }] };
      case 'rule.listFired': return { projectId: 'p', fired: S.fired };
      case 'rule.claimFired': S.fired.push({ ruleId: String(p.ruleId), itemId: String(p.itemId), fireKey: String(p.fireKey) }); return {};
      case 'board.get': return { columns: [{ id: '00000000-0000-4000-8000-000000000001', label: 'À faire', rank: 'a' }], placements: [] };
      case 'board.getArchive': return { columns: [], cards: [], intakeColumnId: null };
      case 'items.list': return [{ id: 'a', ref: 'a', title: 'T-a', typeKey: 'action', fields: { echeance: '2026-03-10' }, deletedAt: null }];
      case 'board.getDone': return { done: [] };
      case 'label.get': return { labels: [], assignments: [] };
      case 'rule.begin': return { id: 'run-1' };
      default: return {};
    }
  };
  return {
    accountOfStatus: (st: { team?: unknown; currentAccount?: { id?: unknown } | null }) => (st.team === true ? (typeof st.currentAccount?.id === 'string' ? st.currentAccount.id : null) : undefined),
    call: async (m: string, p: Record<string, unknown> = {}) => (S.calls.push({ m, p, account: 'courant' }), answer(m, p)),
    callFor: async (account: unknown, m: string, p: Record<string, unknown> = {}) => (S.calls.push({ m, p, account }), answer(m, p)),
    toApiError: (e: unknown) => e,
  };
});

const { startDueRules, resetDueToursForTests } = await import('../../src/renderer/features/projects/views/use-due-rules');
const { wakeAfterPause } = await import('../../src/renderer/features/projects/views/rules-due');

const def = { objectTypes: [{ key: 'action', fields: [], roles: { due: 'echeance' } }] } as unknown as MethodDefinition;
const count = (m: string): number => S.calls.filter((c) => c.m === m).length;
const writes = (): number => count('rule.claimFired') + count('comment.add');
const settle = async (): Promise<void> => {
  for (let i = 0; i < 20; i++) await new Promise((r) => setTimeout(r, 0));
};

function open(said: string[], day = DAY) {
  return startDueRules(() => ({ projectId: 'p', viewKey: 'kanban', def, active: true, writable: true, onSay: (t: string) => said.push(t), today: () => day }), { every: () => () => undefined });
}

beforeEach(() => {
  S.calls.length = 0;
  S.team = false;
  S.accountId = 'camille';
  S.paused = false;
  S.lent = false;
  S.used = 0;
  S.fired.length = 0;
  resetDueToursForTests();
});

describe('CORR-T12-REPRISE', () => {
  it('(a) tour bloqué par la pause, pause levée par l’écran : un second tour le même jour agit, une seule fois', async () => {
    S.paused = true;
    const said: string[] = [];
    const stop = open(said);
    await settle();
    expect(writes()).toBe(0);
    expect(said).toHaveLength(1);
    S.paused = false;
    wakeAfterPause({ projectId: 'p', paused: false });
    await settle();
    expect(count('rule.claimFired')).toBe(1);
    expect(count('comment.add')).toBe(1);
    wakeAfterPause({ projectId: 'p', paused: false }); // une seconde levée le même jour : la carte est déjà traitée
    await settle();
    expect(count('rule.claimFired')).toBe(1);
    expect(count('comment.add')).toBe(1);
    stop();
  });

  it('(b) tour bloqué par le prêt, projet rendu, nouvelle ouverture du Kanban le même jour : le tour agit', async () => {
    S.lent = true;
    const stop1 = open([]);
    await settle();
    expect(writes()).toBe(0);
    stop1(); // le Kanban est quitté
    S.lent = false; // le relais dit le projet rendu
    const stop2 = open([]);
    await settle();
    expect(count('rule.claimFired')).toBe(1);
    expect(count('comment.add')).toBe(1);
    stop2();
  });

  it('(c) tour qui a agi : une nouvelle ouverture le même jour n’appelle aucune écriture', async () => {
    open([])();
    await settle();
    expect(writes()).toBe(2);
    S.calls.length = 0;
    open([])();
    await settle();
    expect(writes() + count('rule.skip') + count('rule.begin')).toBe(0);
  });

  it('(d) tour coupé par le plafond : inchangé, pas de nouveau tour le même jour', async () => {
    S.used = 100;
    open([])();
    await settle();
    expect(count('rule.skip')).toBe(1);
    expect(count('rule.claimFired')).toBe(0);
    S.calls.length = 0;
    open([])();
    wakeAfterPause({ projectId: 'p', paused: false });
    await settle();
    expect(writes() + count('rule.skip') + count('rule.begin')).toBe(0);
  });

  it('(e) la phrase de blocage n’est dite qu’une fois par jour malgré trois ouvertures pendant la pause ; rien d’écrit', async () => {
    S.paused = true;
    const said: string[] = [];
    for (let i = 0; i < 3; i++) {
      open(said)();
      await settle();
    }
    expect(said).toHaveLength(1);
    expect(said[0]).toMatch(/non appliquées sur 1 carte : les automatisations sont en pause/);
    expect(writes()).toBe(0);
    expect(count('rule.skip') + count('rule.begin')).toBe(0);
    open(said, '2026-03-12')(); // le lendemain : elle peut être dite de nouveau
    await settle();
    expect(said).toHaveLength(2);
  });

  it('(f) lever la pause d’un seul bouton, ou poser la pause, ne réveille rien', async () => {
    S.paused = true;
    const stop = open([]);
    await settle();
    S.calls.length = 0;
    S.paused = false;
    wakeAfterPause({ projectId: 'p', buttonId: 'b1', paused: false });
    wakeAfterPause({ projectId: 'p', paused: true });
    wakeAfterPause({ projectId: 'autre', paused: false });
    await settle();
    expect(S.calls).toEqual([]);
    stop();
  });

  it('(g) compte changé entre-temps : le tour part sous le compte décidé, jamais un refus au Journal', async () => {
    S.team = true;
    S.paused = true;
    const stop = open([]);
    await settle();
    expect(writes()).toBe(0);
    S.accountId = 'nina';
    S.paused = false;
    S.calls.length = 0;
    wakeAfterPause({ projectId: 'p', paused: false });
    await settle();
    expect(count('rule.claimFired')).toBe(1);
    const written = S.calls.filter((c: Rec) => ['rule.claimFired', 'rule.begin', 'comment.add', 'rule.finish'].includes(c.m));
    expect(written.length).toBeGreaterThan(0);
    for (const c of written) expect(c.account, c.m).toBe('nina');
    expect(count('rule.skip')).toBe(0);
    stop();
  });
});
