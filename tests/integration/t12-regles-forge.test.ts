/**
 * T12a (UC-42, leçon 2) — opérations forgées reçues : refusées **en entier**, sans arrêter la file, rien d'écrit nulle part (poste N, point, poste A).
 * Une opération forgée est écrite dans le journal de N à partir d'une opération légitime, puis envoyée par la synchronisation. Aussi au point : une colonne,
 * une étiquette, une règle, une carte ou un projet d'un autre projet est refusé avec la même réponse qu'un identifiant inexistant. Même harnais que
 * `t11-boutons-forge`.
 */
import { describe, expect, it } from 'vitest';
import { newId } from '../../src/core/domain/ids';
import { boards, failedHere, forge, opsOf, refusedHere, rowsOf, settle, VIEW, world } from './t11-montage';

const T = ['automation_rules', 'rule_runs'] as const;
const snapshot = (x: Parameters<typeof rowsOf>[0]) => T.map((t) => rowsOf(x, t));
const whenDone = { kind: 'done' };
const mk = (then: Record<string, unknown>[], when: Record<string, unknown> = whenDone, only: Record<string, unknown>[] = []) => ({ when, only, then });

describe('T12a : opérations forgées reçues (leçon 2)', () => {
  it('au point : colonne, étiquette, règle, carte ou projet étrangers, formes hostiles, bornes, action inconnue : refus en entier, même réponse qu’un identifiant inexistant', async () => {
    const w = await world();
    const { one, two, cards, foreign } = await boards(w);
    const pid = one.p.id;
    const foreignLabel = (await w.a.call('label.create', { projectId: two.p.id, name: 'Étrangère', color: 'bleu' })).labels[0]!.id;
    const own = (await w.a.call('rule.create', { projectId: pid, viewKey: VIEW, name: 'À moi', spec: mk([{ kind: 'archive' }]) as never })).rules[0]!;
    const theirs = (await w.a.call('rule.create', { projectId: two.p.id, viewKey: VIEW, name: 'À eux', spec: mk([{ kind: 'archive' }]) as never })).rules[0]!;
    const before = JSON.stringify(snapshot(w.a));
    const create = (spec: unknown, extra: Record<string, unknown> = {}) => w.a.call('rule.create', { projectId: pid, viewKey: VIEW, spec: spec as never, ...extra } as never);
    const same = async (p: Promise<unknown>, q: Promise<unknown>) => {
      const a = await p.then(() => 'ok', (e: { code: string; message: string }) => `${e.code}|${e.message}`);
      const b = await q.then(() => 'ok', (e: { code: string; message: string }) => `${e.code}|${e.message}`);
      expect(a).not.toBe('ok');
      expect(a).toBe(b);
    };
    // colonne / étiquette d'un autre projet = colonne / étiquette inexistante
    await same(create(mk([{ kind: 'move', column: two.a.id }])), create(mk([{ kind: 'move', column: newId() }])));
    await same(create(mk([{ kind: 'label', mode: 'add', label: foreignLabel }])), create(mk([{ kind: 'label', mode: 'add', label: newId() }])));
    await same(create(mk([{ kind: 'archive' }], { kind: 'arrives', column: two.b.id })), create(mk([{ kind: 'archive' }], { kind: 'arrives', column: newId() })));
    await same(create(mk([{ kind: 'archive' }], whenDone, [{ kind: 'label', label: foreignLabel, has: true }])), create(mk([{ kind: 'archive' }], whenDone, [{ kind: 'label', label: newId(), has: true }])));
    // règle d'un autre projet = règle inexistante
    await same(w.a.call('rule.update', { projectId: pid, id: theirs.id, enabled: false }), w.a.call('rule.update', { projectId: pid, id: newId(), enabled: false }));
    await same(w.a.call('rule.archive', { projectId: pid, id: theirs.id }), w.a.call('rule.archive', { projectId: pid, id: newId() }));
    await same(w.a.call('rule.begin', { projectId: pid, ruleId: theirs.id, cardId: cards[0]!.id, station: 'p' }), w.a.call('rule.begin', { projectId: pid, ruleId: newId(), cardId: cards[0]!.id, station: 'p' }));
    // carte d'un autre projet = carte inexistante
    await same(w.a.call('rule.begin', { projectId: pid, ruleId: own.id, cardId: foreign.id, station: 'p' }), w.a.call('rule.begin', { projectId: pid, ruleId: own.id, cardId: newId(), station: 'p' }));
    await same(w.a.call('rule.skip', { projectId: pid, ruleId: own.id, cardId: foreign.id, reason: 'rights', station: 'p' }), w.a.call('rule.skip', { projectId: pid, ruleId: own.id, cardId: newId(), reason: 'rights', station: 'p' }));
    // formes hostiles : refusées par le contrat
    for (const bad of ['../x', 'x'.repeat(10_000), '', 'pas-un-identifiant']) {
      await expect(w.a.call('rule.update', { projectId: pid, id: bad, enabled: false } as never), bad.slice(0, 10)).rejects.toBeTruthy();
      await expect(w.a.call('rule.begin', { projectId: pid, ruleId: bad, cardId: cards[0]!.id, station: 'p' } as never)).rejects.toBeTruthy();
      await expect(w.a.call('rule.finish', { projectId: pid, runId: bad, status: 'done' } as never)).rejects.toBeTruthy();
    }
    await expect(w.a.call('rule.skip', { projectId: pid, ruleId: own.id, cardId: cards[0]!.id, reason: 'inconnue', station: 'p' } as never)).rejects.toBeTruthy();
    await expect(w.a.call('rule.finish', { projectId: pid, runId: newId(), status: 'undone' } as never)).rejects.toBeTruthy();
    await expect(create(mk([{ kind: 'archive' }]), { extra: 1 })).rejects.toBeTruthy();
    // JSON hors bornes, action inconnue
    await expect(create(mk([{ kind: 'archive' }, { kind: 'archive' }, { kind: 'archive' }, { kind: 'archive' }]))).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(create(mk([{ kind: 'due', days: 1 }]))).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(create(mk([{ kind: 'comment', text: 'x'.repeat(2001) }]))).rejects.toMatchObject({ code: 'VALIDATION' });
    // projet inconnu / d'un autre espace : même réponse
    await same(w.a.call('rule.list', { projectId: newId() }), w.a.call('rule.list', { projectId: newId() }));
    expect(JSON.stringify(snapshot(w.a))).toBe(before); // rien d'écrit
  }, 600_000);

  it('chez un second poste : opérations forgées reçues refusées en entier, la file continue, rien d’écrit nulle part', async () => {
    const w = await world();
    const { one, two, cards, foreign } = await boards(w);
    const pid = one.p.id;
    const fLabel = (await w.a.call('label.create', { projectId: two.p.id, name: 'Étrangère', color: 'bleu' })).labels[0]!.id;
    const r1 = (await w.n.call('rule.create', { projectId: pid, viewKey: VIEW, name: 'R1', spec: mk([{ kind: 'done', done: true }]) as never })).rules[0]!;
    const r2 = (await w.a.call('rule.create', { projectId: two.p.id, viewKey: VIEW, name: 'R2', spec: mk([{ kind: 'archive' }]) as never })).rules[0]!;
    const run = await w.n.call('rule.begin', { projectId: pid, ruleId: r1.id, cardId: cards[0]!.id, station: 'poste-N' });
    await w.n.call('rule.finish', { projectId: pid, runId: run.id, status: 'done' });
    await w.n.call('rule.skip', { projectId: pid, ruleId: r1.id, cardId: cards[0]!.id, reason: 'rights', station: 'poste-N' });
    await w.n.call('rule.update', { projectId: pid, id: r1.id, enabled: false });
    await w.n.call('rule.archive', { projectId: pid, id: r1.id });
    await w.n.call('rule.restore', { projectId: pid, id: r1.id });
    await settle(w);
    const before = snapshot(w.p);
    const tpl = (m: string) => opsOf(w.n, m).at(-1)!;
    const create = { projectId: pid, viewKey: VIEW, spec: mk([{ kind: 'done', done: true }]) };
    const begin = { projectId: pid, ruleId: r1.id, cardId: cards[1]!.id, station: 'poste-N' };
    const forgeries: [string, string, unknown][] = [
      ['f-create-colonne-etrangere', 'rule.create', { ...create, spec: mk([{ kind: 'move', column: two.a.id }]) }],
      ['f-create-etiquette-etrangere', 'rule.create', { ...create, spec: mk([{ kind: 'label', mode: 'add', label: fLabel }]) }],
      ['f-create-declencheur-etranger', 'rule.create', { ...create, spec: mk([{ kind: 'archive' }], { kind: 'arrives', column: two.b.id }) }],
      ['f-create-condition-etrangere', 'rule.create', { ...create, spec: mk([{ kind: 'archive' }], whenDone, [{ kind: 'column', column: two.a.id, is: true }]) }],
      ['f-create-echeance', 'rule.create', { ...create, spec: mk([{ kind: 'due', days: 3 }]) }],
      ['f-create-responsable', 'rule.create', { ...create, spec: mk([{ kind: 'assignee', who: 'me' }]) }],
      ['f-create-etape', 'rule.create', { ...create, spec: mk([{ kind: 'transition', state: 'closed' }]) }],
      ['f-create-quatre-actions', 'rule.create', { ...create, spec: mk(Array.from({ length: 4 }, () => ({ kind: 'archive' }))) }],
      ['f-create-trois-conditions', 'rule.create', { ...create, spec: mk([{ kind: 'archive' }], whenDone, Array.from({ length: 3 }, () => ({ kind: 'notDone' }))) }],
      ['f-create-code', 'rule.create', { ...create, spec: mk([{ kind: 'comment', text: 'x', code: 'process.exit()' }]) }],
      ['f-create-nom-rtl', 'rule.create', { ...create, name: 'a‮b' }],
      ['f-create-chemin', 'rule.create', { ...create, spec: mk([{ kind: 'move', column: '../x' }]) }],
      ['f-create-vue', 'rule.create', { ...create, viewKey: 'inconnue' }],
      ['f-create-projet-etranger', 'rule.create', { ...create, projectId: two.p.id, spec: mk([{ kind: 'move', column: one.a.id }]) }],
      ['f-update-regle-etrangere', 'rule.update', { projectId: pid, id: r2.id, enabled: false }],
      ['f-update-colonne-etrangere', 'rule.update', { projectId: pid, id: r1.id, spec: mk([{ kind: 'move', column: two.a.id }]) }],
      ['f-archive-regle-etrangere', 'rule.archive', { projectId: pid, id: r2.id }],
      ['f-restore-regle-etrangere', 'rule.restore', { projectId: pid, id: r2.id }],
      ['f-begin-regle-etrangere', 'rule.begin', { ...begin, ruleId: r2.id }],
      ['f-begin-carte-etrangere', 'rule.begin', { ...begin, cardId: foreign.id }],
      ['f-begin-projet-etranger', 'rule.begin', { ...begin, projectId: two.p.id }],
      ['f-begin-chemin', 'rule.begin', { ...begin, cardId: '../x' }],
      ['f-begin-cle', 'rule.begin', { ...begin, extra: 1 }],
      ['f-finish-autre-projet', 'rule.finish', { projectId: two.p.id, runId: run.id, status: 'done' }],
      ['f-finish-deja-fini', 'rule.finish', { projectId: pid, runId: run.id, status: 'done' }],
      ['f-finish-statut', 'rule.finish', { projectId: pid, runId: run.id, status: 'undone' }],
      ['f-finish-inconnue', 'rule.finish', { projectId: pid, runId: newId(), status: 'done' }],
      ['f-skip-raison', 'rule.skip', { projectId: pid, ruleId: r1.id, cardId: cards[1]!.id, reason: 'inventee', station: 'p' }],
      ['f-skip-carte-etrangere', 'rule.skip', { projectId: pid, ruleId: r1.id, cardId: foreign.id, reason: 'rights', station: 'p' }],
      ['f-skip-regle-etrangere', 'rule.skip', { projectId: pid, ruleId: r2.id, cardId: cards[1]!.id, reason: 'rights', station: 'p' }],
    ];
    for (const [id, method, params] of forgeries) forge(w.n, tpl(method), id, params);
    // La file continue : un geste légitime après les forgeries arrive partout.
    await w.n.call('rule.create', { projectId: pid, viewKey: VIEW, name: 'Légitime après', spec: mk([{ kind: 'done', done: true }]) as never });
    await settle(w);
    for (const x of [w.a, w.n, w.p]) {
      const names = rowsOf(x, 'automation_rules').filter((r) => r.project_id === pid).map((r) => r.name);
      expect(names, 'aucune règle forgée').toEqual(['R1', 'Légitime après']);
      expect(rowsOf(x, 'rule_runs')).toHaveLength(2);
      expect(rowsOf(x, 'automation_rules').find((r) => r.id === r2.id)?.name).toBe('R2');
    }
    const after = snapshot(w.p);
    expect(after[1]).toEqual(before[1]);
    expect(after[0]!.filter((r) => r.name !== 'Légitime après')).toEqual(before[0]);
    const traced = [...failedHere(w.a), ...failedHere(w.n), ...failedHere(w.p), ...refusedHere(w.a), ...refusedHere(w.n), ...refusedHere(w.p)];
    expect(traced.length).toBeGreaterThan(0);
    for (const t of traced) expect(t.method.startsWith('rule.')).toBe(true);
  }, 600_000);

  /**
   * S3a-1b, relance 2 (perte décidée par la bascule) : en « Partage : Modification » seule (montage sans la Suppression), Nina ne met plus de côté
   * ni ne fait revenir une règle automatique. Essai à part : un refus laisse une trace `access.denied` sur le poste et fausserait les comparaisons ci-dessus.
   */
  it('S3a-1b : en Modification seule, le second compte ne met pas de côté ni ne fait revenir une règle automatique (FORBIDDEN, rien d’écrit)', async () => {
    const w = await world();
    const { one } = await boards(w, { suppression: false });
    const pid = one.p.id;
    const id = (await w.n.call('rule.create', { projectId: pid, viewKey: VIEW, name: 'R1', spec: mk([{ kind: 'done', done: true }]) as never })).rules[0]!.id;
    await settle(w);
    const ops = () => w.n.requireSession().db.all<{ id: string }>('SELECT id FROM sync_ops').length;
    const lines = () => JSON.stringify([w.n, w.a, w.p].map((x) => rowsOf(x, 'automation_rules')));
    let before = lines();
    let opsBefore = ops();
    await expect(w.n.call('rule.archive', { projectId: pid, id })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(ops(), 'aucune opération écrite').toBe(opsBefore);
    await settle(w);
    expect(lines()).toBe(before);
    expect(rowsOf(w.n, 'automation_rules').find((r) => r.id === id)?.archived_at).toBeNull();
    // Mis de côté par Camille et reçu : le retour est refusé de la même façon.
    await w.a.call('rule.archive', { projectId: pid, id });
    await settle(w);
    expect(rowsOf(w.n, 'automation_rules').find((r) => r.id === id)?.archived_at).not.toBeNull();
    before = lines();
    opsBefore = ops();
    await expect(w.n.call('rule.restore', { projectId: pid, id })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(ops(), 'aucune opération écrite').toBe(opsBefore);
    await settle(w);
    expect(lines()).toBe(before);
    expect(refusedHere(w.n)).toEqual([]);
    // Ce qu'elle garde : elle écrit toujours (une autre règle).
    expect((await w.n.call('rule.create', { projectId: pid, viewKey: VIEW, name: 'R2', spec: mk([{ kind: 'done', done: true }]) as never })).rules.length).toBeGreaterThan(0);
  }, 600_000);
});
