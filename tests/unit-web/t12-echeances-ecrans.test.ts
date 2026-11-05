/**
 * T12c — logique de l'écran des règles d'échéance, sans .tsx ni jsdom : brouillon ↔ règle pour les trois déclencheurs, un seul tour par projet et par jour (jamais
 * doublé, repris le lendemain), le jour envoyé au serveur est celui de l'horloge passée par l'écran, aucun appel refusé (droits lus avant), rien sans règle
 * ni carte concernée, ordre déterministe, carte à étapes ignorée. Le clavier, le focus et le jour qui change application ouverte sont prouvés par l'e2e `t12-echeances`.
 * Note honnête : écrits dans la même passe que le code.
 */
import { describe, expect, it } from 'vitest';
import type { RulesState } from '../../src/core/contracts/api/rules';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { validateRuleSpec, type RuleSpec } from '../../src/core/domain/automation-rules';
import { createDueTourGate, dueBlocker, planDue, runDueTour, type DueTourDeps } from '../../src/renderer/features/projects/views/rules-due';
import { isDueKind, toDraft, toSpec } from '../../src/renderer/features/projects/views/rules-draft';
import { readButtonContext } from '../../src/renderer/features/projects/views/automation-run';

const C = '00000000-0000-4000-8000-000000000001';
const L = '00000000-0000-4000-8000-0000000000a1';
const R1 = '00000000-0000-4000-8000-0000000000b1';
const R2 = '00000000-0000-4000-8000-0000000000b2';
const DAY = '2026-03-10';

describe('T12c : brouillon ↔ règle d’échéance', () => {
  it('aller-retour pour chaque déclencheur d’échéance', () => {
    for (const when of [{ kind: 'dueIn', days: 1 }, { kind: 'dueIn', days: 30 }, { kind: 'dueToday' }, { kind: 'overdue' }]) {
      const s = { when, only: [{ kind: 'notDone' }], then: [{ kind: 'label', mode: 'add', label: L }] };
      const checked = validateRuleSpec(s);
      expect(checked.ok).toBe(true);
      const draft = toDraft({ id: 'x', viewKey: 'kanban', name: 'R', spec: (checked as unknown as { value: RuleSpec }).value, enabled: true, position: 1, archivedAt: null, createdAt: '2026-01-01T00:00:00.000Z', problem: null });
      expect(isDueKind(draft.when.kind)).toBe(true);
      expect(validateRuleSpec(toSpec(draft))).toEqual({ ok: true, value: s });
    }
  });
  it('le nombre de jours est jugé par le noyau : vide, 0, 31, décimal, texte : jamais enregistré', () => {
    const draft = (ref: string) => ({ ...toDraft(null), when: { kind: 'dueIn' as const, ref }, then: [{ kind: 'archive' as const, ref: '', text: '' }] });
    expect(validateRuleSpec(toSpec(draft('3'))).ok).toBe(true);
    for (const bad of ['', '0', '31', '2.5', 'trois', '-1', ' ']) expect(validateRuleSpec(toSpec(draft(bad))).ok, JSON.stringify(bad)).toBe(false);
  });
  it('aucun brouillon ne peut écrire l’échéance, le responsable ou l’étape', () => {
    for (const kind of ['due', 'assignee', 'step']) expect(validateRuleSpec({ when: { kind: 'overdue' }, only: [], then: [{ kind }] }).ok).toBe(false);
  });
});

describe('T12c : un tour par projet, par compte et par jour', () => {
  it('le premier tour passe, le second du même jour non ; le lendemain oui ; chaque projet et chaque compte a le sien', () => {
    const gate = createDueTourGate();
    expect(gate.once('p1', 'camille', DAY)).toBe(true);
    expect(gate.once('p1', 'camille', DAY)).toBe(false); // déjà fait ce jour-là
    expect(gate.once('p2', 'camille', DAY)).toBe(true); // autre projet
    expect(gate.once('p1', 'nina', DAY)).toBe(true); // autre compte : ses droits ne sont pas ceux du précédent
    expect(gate.once('p1', 'camille', '2026-03-11')).toBe(true); // le jour a changé application ouverte
    expect(gate.once('p1', 'camille', '2026-03-11')).toBe(false);
    gate.reset();
    expect(gate.once('p1', 'camille', '2026-03-11')).toBe(true); // session neuve : les marques du serveur protègent, pas la mémoire
  });
  it('un tour en cours n’est jamais doublé (deux ouvertures rapprochées), puis le projet est libre', () => {
    const gate = createDueTourGate();
    expect([gate.enter('p'), gate.enter('p'), gate.enter('p')]).toEqual([true, false, false]);
    expect(gate.enter('autre')).toBe(true);
    gate.leave('p');
    expect(gate.enter('p')).toBe(true);
  });
});

describe('T12c : décision d’écrire', () => {
  it('ordre des raisons : pause, projet qui ne se modifie pas, prêt ; sinon rien ne s’oppose', () => {
    expect(dueBlocker({ paused: false, writable: true, lent: false })).toBeNull();
    expect(dueBlocker({ paused: true, writable: false, lent: true })).toMatch(/pause/);
    expect(dueBlocker({ paused: false, writable: false, lent: true })).toMatch(/ne se modifie pas/);
    expect(dueBlocker({ paused: false, writable: true, lent: true })).toMatch(/prêté/);
  });
});

/* ------------------------------------------------------------------------------------------------ un tour contre un faux serveur */

const def = { objectTypes: [{ key: 'action', fields: [], roles: { due: 'echeance' } }, { key: 'etapes', workflow: 'w', fields: [], roles: { due: 'echeance' } }] } as unknown as MethodDefinition;
const item = (id: string, due: string | null, typeKey = 'action') => ({ id, ref: id, title: `T-${id}`, typeKey, fields: due ? { echeance: due } : {}, deletedAt: null });
const rule = (id: string, position: number, when: RuleSpec['when'], then: RuleSpec['then'] = [{ kind: 'archive' }]) => ({ id, viewKey: 'kanban', name: id, spec: { when, only: [], then }, enabled: true, position, archivedAt: null, problem: null });

function server(opts: { rules: unknown[]; items: unknown[]; paused?: boolean; fired?: { ruleId: string; itemId: string; fireKey: string }[]; cap?: number; used?: number }) {
  const calls: { m: string; p: Record<string, unknown> }[] = [];
  const state = { projectId: 'p', paused: opts.paused ?? false, capPerHour: opts.cap ?? 100, usedInHour: opts.used ?? 0, skippedInHour: 0, asOf: '', rules: opts.rules, runs: [] } as unknown as RulesState;
  const call = async (m: string, p: unknown) => {
    calls.push({ m, p: p as Record<string, unknown> });
    switch (m) {
      case 'rule.list': return state;
      case 'rule.listFired': return { projectId: 'p', fired: opts.fired ?? [] };
      case 'board.get': return { columns: [{ id: C, label: 'À faire', rank: 'a' }], placements: [] };
      case 'board.getArchive': return { columns: [], cards: [], intakeColumnId: null };
      case 'items.list': return opts.items;
      case 'board.getDone': return { done: [] };
      case 'label.get': return { labels: [], assignments: [] };
      case 'rule.begin': return { id: 'run-1' };
      default: return {};
    }
  };
  return { call, calls, count: (m: string) => calls.filter((c) => c.m === m).length };
}
const deps = (s: ReturnType<typeof server>, o: Partial<DueTourDeps> = {}): DueTourDeps => ({ call: s.call as never, ok: () => true, solo: true, isLent: async () => false, projectId: 'p', viewKey: 'kanban', def, writable: true, today: DAY, station: 'poste', ...o });

describe('T12c : le tour de l’écran', () => {
  it('le jour envoyé au serveur est celui de l’horloge passée par l’écran, jamais celui du poste qui exécute', async () => {
    const s = server({ rules: [rule(R1, 1, { kind: 'dueToday' })], items: [item('a', '2031-07-04')] });
    expect((await runDueTour(deps(s, { today: '2031-07-04' }))).wrote).toBe(true);
    expect(s.calls.filter((c) => c.m === 'rule.claimFired').map((c) => [c.p.today, c.p.fireKey])).toEqual([['2031-07-04', '2031-07-04:today']]);
    const none = server({ rules: [rule(R1, 1, { kind: 'dueToday' })], items: [item('a', '2031-07-04')] });
    expect(await runDueTour(deps(none, { today: DAY }))).toEqual({ lines: [], wrote: false }); // un autre jour : la carte n'est pas concernée
    expect(none.count('rule.claimFired')).toBe(0);
  });
  it('sans règle d’échéance active ou sans carte concernée : une lecture, aucune écriture, rien à dire', async () => {
    const event = server({ rules: [rule(R1, 1, { kind: 'done' } as never)], items: [item('a', DAY)] });
    expect(await runDueTour(deps(event))).toEqual({ lines: [], wrote: false });
    expect(event.calls.map((c) => c.m)).toEqual(['rule.list']); // une règle d'événement n'ouvre même pas le tableau
    const noCard = server({ rules: [rule(R1, 1, { kind: 'dueToday' })], items: [item('a', null), item('b', '2026-04-01')] });
    expect(await runDueTour(deps(noCard))).toEqual({ lines: [], wrote: false });
    for (const m of ['rule.claimFired', 'rule.begin', 'board.archiveCards']) expect(noCard.count(m)).toBe(0);
  });
  it('carte à étapes, archivée ou supprimée : ignorée, sans marque ni ligne', async () => {
    const s = server({ rules: [rule(R1, 1, { kind: 'overdue' })], items: [item('s', '2026-01-01', 'etapes'), { ...item('d', '2026-01-01'), deletedAt: '2026-02-01T00:00:00.000Z' }, item('ok', '2026-01-01')] });
    await runDueTour(deps(s));
    expect(s.calls.filter((c) => c.m === 'rule.claimFired').map((c) => c.p.itemId)).toEqual(['ok']);
  });
  it('ordre déterministe : règle par rang puis identifiant, carte par échéance puis identifiant', async () => {
    const s = server({
      rules: [rule(R2, 2, { kind: 'overdue' }, [{ kind: 'comment', text: 'x' }]), rule(R1, 1, { kind: 'overdue' }, [{ kind: 'comment', text: 'y' }])],
      items: [item('z', '2026-01-02'), item('b', '2026-01-01'), item('a', '2026-01-01')],
    });
    await runDueTour(deps(s));
    expect(s.calls.filter((c) => c.m === 'rule.claimFired').map((c) => `${c.p.ruleId === R1 ? 'R1' : 'R2'}:${String(c.p.itemId)}`)).toEqual(['R1:a', 'R1:b', 'R1:z', 'R2:a', 'R2:b', 'R2:z']);
  });
  it('une carte archivée par une règle du tour n’est plus touchée par la suivante (et sa marque n’est pas posée)', async () => {
    const s = server({ rules: [rule(R1, 1, { kind: 'overdue' }, [{ kind: 'archive' }]), rule(R2, 2, { kind: 'overdue' }, [{ kind: 'comment', text: 'x' }])], items: [item('a', '2026-01-01')] });
    await runDueTour(deps(s));
    expect(s.calls.filter((c) => c.m === 'rule.claimFired').map((c) => c.p.ruleId)).toEqual([R1]);
    expect(s.count('comment.add')).toBe(0);
  });
  it('marque déjà posée (lue avant) : aucune réclamation pour elle ; échéance changée : réclamée', async () => {
    const s = server({ rules: [rule(R1, 1, { kind: 'dueToday' })], items: [item('a', DAY), item('b', DAY)], fired: [{ ruleId: R1, itemId: 'a', fireKey: `${DAY}:today` }, { ruleId: R1, itemId: 'b', fireKey: '2026-03-09:today' }] });
    await runDueTour(deps(s));
    expect(s.calls.filter((c) => c.m === 'rule.claimFired').map((c) => c.p.itemId)).toEqual(['b']);
  });
  it('jamais d’appel d’une méthode refusée : chaque droit manquant retire son appel', async () => {
    const acts = [rule(R1, 1, { kind: 'dueToday' }, [{ kind: 'archive' }])];
    for (const refused of ['rule.claimFired', 'rule.begin', 'rule.finish', 'rule.skip', 'board.archiveCards']) {
      const s = server({ rules: acts, items: [item('a', DAY)] });
      await runDueTour(deps(s, { ok: (m) => m !== refused }));
      expect(s.count(refused), refused).toBe(0);
      expect(s.count('board.archiveCards') + s.count('rule.claimFired') + s.count('rule.begin') <= 1 || refused === 'board.archiveCards', refused).toBe(true);
    }
    const noRead = server({ rules: acts, items: [item('a', DAY)] });
    expect(await runDueTour(deps(noRead, { ok: (m) => m !== 'rule.list' }))).toEqual({ lines: [], wrote: false });
    expect(noRead.calls).toEqual([]); // sans le droit de lire : aucun appel du tout
  });
  it('pause, lecture seule, prêt : une phrase, aucune écriture ; le prêt n’est lu qu’hors équipe et seulement si une règle devait agir', async () => {
    const mk = () => server({ rules: [rule(R1, 1, { kind: 'dueToday' })], items: [item('a', DAY), item('b', DAY)] });
    let lentAsked = 0;
    const lent = async () => (lentAsked++, true);
    const paused = server({ rules: [rule(R1, 1, { kind: 'dueToday' })], items: [item('a', DAY)], paused: true });
    expect((await runDueTour(deps(paused, { isLent: lent }))).lines).toEqual(['Règles d’échéance non appliquées sur 1 carte : les automatisations sont en pause.']);
    expect(lentAsked).toBe(0);
    const ro = mk();
    expect((await runDueTour(deps(ro, { writable: false, isLent: lent }))).lines[0]).toMatch(/2 cartes : ce projet ne se modifie pas/);
    expect(lentAsked).toBe(0);
    const lentS = mk();
    expect((await runDueTour(deps(lentS, { isLent: lent }))).lines[0]).toMatch(/2 cartes : le projet est prêté/);
    expect(lentAsked).toBe(1);
    const team = mk();
    expect((await runDueTour(deps(team, { solo: false, isLent: lent }))).wrote).toBe(true);
    expect(lentAsked).toBe(1); // en équipe, la garde de prêt n'existe pas : rien n'est lu
    for (const s of [paused, ro, lentS]) for (const m of ['rule.claimFired', 'rule.begin', 'board.archiveCards']) expect(s.count(m), m).toBe(0);
  });
  it('un serveur qui échoue ne fait jamais lever le tour', async () => {
    const boom = { ...deps(server({ rules: [], items: [] })), call: async () => { throw new Error('panne'); } };
    expect(await runDueTour(boom as never)).toEqual({ lines: [], wrote: false });
  });
  it('planDue : un tour ne planifie jamais deux fois la même carte pour la même règle, et ignore une condition qu’il ne peut pas vérifier', async () => {
    const withNotDone = { ...rule(R1, 1, { kind: 'overdue' }), spec: { when: { kind: 'overdue' }, only: [{ kind: 'notDone' }], then: [{ kind: 'archive' }] } };
    const s = server({ rules: [withNotDone], items: [item('a', '2026-01-01')] });
    const ctx = await readButtonContext(s.call as never, { projectId: 'p', viewKey: 'kanban', def, me: '', read: { labels: false, done: false, templates: false } });
    const state = (await s.call('rule.list', {})) as RulesState;
    expect(planDue(ctx, state, new Set(), DAY, { done: true, labels: true })).toHaveLength(1);
    expect(planDue(ctx, state, new Set(), DAY, { done: false, labels: true })).toEqual([]);
  });
});
