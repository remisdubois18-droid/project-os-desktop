/**
 * T11a (UC-42, leçon L2) — opérations forgées reçues : refusées **en entier**, sans arrêter la file, rien d'écrit nulle part (poste N,
 * point, poste A). Une opération forgée est écrite dans le journal de N à partir d'une opération légitime, puis envoyée par la synchronisation.
 * Même harnais que `t6-tri-deux-postes`. Essai écrit dans la même passe que le code (écart dit au journal de la fiche).
 */
import { describe, expect, it } from 'vitest';
import { newId } from '../../src/core/domain/ids';
import { boards, cardSpec, failedHere, forge, opsOf, refusedHere, rowsOf, settle, VIEW, world } from './t11-montage';

const T = ['automation_buttons', 'automation_settings', 'automation_runs'] as const;
const snapshot = (x: Parameters<typeof rowsOf>[0]) => T.map((t) => rowsOf(x, t));

describe('T11a : opérations forgées reçues (leçon L2)', () => {
  it('bouton ou exécution d’un autre projet, colonne étrangère, gestes hostiles, bilan hostile, identifiants hostiles : refusés en entier', async () => {
    const w = await world();
    const { one, two, cards, foreign } = await boards(w);
    const pid = one.p.id;
    // Un bouton de chaque projet, une exécution du projet 1.
    const b1 = (await w.n.call('automation.saveButton', { projectId: pid, viewKey: VIEW, scope: 'card', title: 'B1', spec: cardSpec() })).buttons[0]!;
    const b2 = (await w.a.call('automation.saveButton', { projectId: two.p.id, viewKey: VIEW, scope: 'card', title: 'B2', spec: cardSpec() })).buttons[0]!;
    const run = await w.n.call('automation.beginRun', { projectId: pid, sourceKind: 'button', sourceId: b1.id, cardId: cards[0]!.id, occurrenceOn: newId(), today: '2026-03-10', station: 'poste-N' });
    await w.n.call('automation.finishRun', { projectId: pid, runId: run.id, status: 'done', effects: JSON.stringify({ cards: [{ id: cards[0]!.id, changes: [] }] }) });
    // Une seconde exécution, annulée : donne à N une opération légitime de chaque méthode à imiter.
    const run2 = await w.n.call('automation.beginRun', { projectId: pid, sourceKind: 'button', sourceId: b1.id, cardId: cards[1]!.id, occurrenceOn: newId(), today: '2026-03-10', station: 'poste-N' });
    await w.n.call('automation.finishRun', { projectId: pid, runId: run2.id, status: 'done', effects: '{"cards":[]}' });
    await w.n.call('automation.markUndone', { projectId: pid, runId: run2.id, status: 'undone', restored: 0 });
    await w.n.call('automation.archiveButton', { projectId: pid, id: b1.id });
    await w.n.call('automation.restoreButton', { projectId: pid, id: b1.id });
    await w.n.call('automation.setPaused', { projectId: pid, paused: true });
    await settle(w);
    const before = snapshot(w.p);
    const tpl = (m: string) => opsOf(w.n, m).at(-1)!;
    const press = () => newId();
    const begin = { projectId: pid, sourceKind: 'button', sourceId: b1.id, cardId: cards[1]!.id, occurrenceOn: '', today: '2026-03-10', station: 'poste-N' };
    const save = { projectId: pid, viewKey: VIEW, scope: 'card', title: 'Forgé', spec: cardSpec() };
    const bad = (steps: Record<string, unknown>[]) => ({ ...save, spec: cardSpec(steps) });
    const forgeries: [string, string, unknown][] = [
      ['f-begin-bouton-etranger', 'automation.beginRun', { ...begin, sourceId: b2.id, occurrenceOn: press() }],
      ['f-begin-carte-etrangere', 'automation.beginRun', { ...begin, cardId: foreign.id, occurrenceOn: press() }],
      ['f-begin-projet-etranger', 'automation.beginRun', { ...begin, projectId: two.p.id, occurrenceOn: press() }],
      ['f-begin-chemin', 'automation.beginRun', { ...begin, cardId: '../x', occurrenceOn: press() }],
      ['f-begin-occurrence', 'automation.beginRun', { ...begin, occurrenceOn: 'pas-un-identifiant' }],
      ['f-begin-genre', 'automation.beginRun', { ...begin, sourceKind: 'repeat', occurrenceOn: press() }],
      ['f-begin-cle', 'automation.beginRun', { ...begin, occurrenceOn: press(), extra: 1 }],
      ['f-begin-sans-carte', 'automation.beginRun', { ...begin, cardId: undefined, occurrenceOn: press() }],
      ['f-finish-autre-projet', 'automation.finishRun', { projectId: two.p.id, runId: run.id, status: 'done', effects: '{"cards":[]}' }],
      ['f-finish-bilan-etranger', 'automation.finishRun', { projectId: pid, runId: run.id, status: 'done', effects: JSON.stringify({ cards: [{ id: foreign.id, changes: [] }] }) }],
      ['f-finish-deja-fini', 'automation.finishRun', { projectId: pid, runId: run.id, status: 'done', effects: '{"cards":[]}' }],
      ['f-finish-bilan-hostile', 'automation.finishRun', { projectId: pid, runId: run.id, status: 'done', effects: '{"cards":[{"id":"../x","changes":[]}]}' }],
      ['f-finish-bilan-gros', 'automation.finishRun', { projectId: pid, runId: run.id, status: 'done', effects: 'x'.repeat(40_000) }],
      ['f-finish-statut', 'automation.finishRun', { projectId: pid, runId: run.id, status: 'undone', effects: '{"cards":[]}' }],
      ['f-finish-inconnue', 'automation.finishRun', { projectId: pid, runId: newId(), status: 'done', effects: '{"cards":[]}' }],
      ['f-undo-autre-projet', 'automation.markUndone', { projectId: two.p.id, runId: run.id, status: 'undone', restored: 1 }],
      ['f-undo-nombre', 'automation.markUndone', { projectId: pid, runId: run.id, status: 'undone', restored: -5 }],
      ['f-save-colonne-etrangere', 'automation.saveButton', { ...save, scope: 'board', spec: { target: { kind: 'column', column: two.a.id, doneOnly: false }, steps: [{ kind: 'done', done: true }] } }],
      ['f-save-modele-etranger', 'automation.saveButton', { ...save, scope: 'board', spec: { target: { kind: 'new', template: newId(), column: one.a.id }, steps: [] } }],
      ['f-save-etape', 'automation.saveButton', bad([{ kind: 'transition', state: 'closed' }])],
      ['f-save-cloture', 'automation.saveButton', bad([{ kind: 'close' }])],
      ['f-save-suppression', 'automation.saveButton', bad([{ kind: 'delete' }])],
      ['f-save-code', 'automation.saveButton', bad([{ kind: 'comment', text: 'x', code: 'process.exit()' }])],
      ['f-save-jours', 'automation.saveButton', bad([{ kind: 'due', days: 9999 }])],
      ['f-save-trop-de-gestes', 'automation.saveButton', bad(Array.from({ length: 11 }, () => ({ kind: 'archive' })))],
      ['f-save-nom-long', 'automation.saveButton', { ...save, title: 'x'.repeat(61) }],
      ['f-save-bouton-etranger', 'automation.saveButton', { ...save, id: b2.id, title: 'Pris' }],
      ['f-save-vue', 'automation.saveButton', { ...save, viewKey: 'inconnue' }],
      ['f-archive-etranger', 'automation.archiveButton', { projectId: pid, id: b2.id }],
      ['f-pause-etrangere', 'automation.setPaused', { projectId: pid, buttonId: b2.id, paused: true }],
      ['f-pause-projet-inconnu', 'automation.setPaused', { projectId: newId(), paused: true }],
    ];
    const tplFor = (method: string) => tpl(method);
    for (const [id, method, params] of forgeries) forge(w.n, tplFor(method), id, params);
    // La file continue : un geste légitime après les forgeries arrive partout.
    const fine = await w.n.call('automation.saveButton', { projectId: pid, viewKey: VIEW, scope: 'card', title: 'Légitime après', spec: cardSpec() });
    await settle(w);
    for (const x of [w.a, w.n, w.p]) {
      const t = rowsOf(x, 'automation_buttons').filter((r) => r.project_id === pid).map((r) => r.title);
      expect(t, 'aucun bouton forgé').toEqual(['B1', 'Légitime après']);
      expect(rowsOf(x, 'automation_runs')).toHaveLength(2);
      expect(rowsOf(x, 'automation_buttons').find((r) => r.id === b2.id)?.title).toBe('B2');
    }
    void fine;
    // Aucune ligne d'exécution, de bouton ou de réglage modifiée par une forgerie : avant = après hors la ligne légitime.
    const after = snapshot(w.p);
    expect(after[1]).toEqual(before[1]);
    expect(after[2]).toEqual(before[2]);
    expect(after[0]!.filter((r) => r.title !== 'Légitime après')).toEqual(before[0]);
    const traced = [...failedHere(w.a), ...failedHere(w.n), ...failedHere(w.p), ...refusedHere(w.a), ...refusedHere(w.n), ...refusedHere(w.p)];
    expect(traced.length).toBeGreaterThan(0);
    for (const t of traced) expect(t.method.startsWith('automation.')).toBe(true);
  }, 600_000);

  /**
   * S3a-1b, relance 2 (perte décidée par la bascule) : en « Partage : Modification » seule (montage sans la Suppression), Nina ne met plus de côté
   * ni ne fait revenir un bouton. Essai à part : un refus laisse une trace `access.denied` sur le poste et fausserait les comparaisons ci-dessus.
   */
  it('S3a-1b : en Modification seule, le second compte ne met pas de côté ni ne fait revenir un bouton (FORBIDDEN, rien d’écrit)', async () => {
    const w = await world();
    const { one } = await boards(w, { suppression: false });
    const pid = one.p.id;
    const id = (await w.n.call('automation.saveButton', { projectId: pid, viewKey: VIEW, scope: 'card', title: 'B1', spec: cardSpec() })).buttons[0]!.id;
    await settle(w);
    const ops = () => w.n.requireSession().db.all<{ id: string }>('SELECT id FROM sync_ops').length;
    const lines = () => JSON.stringify([w.n, w.a, w.p].map((x) => rowsOf(x, 'automation_buttons')));
    let before = lines();
    let opsBefore = ops();
    await expect(w.n.call('automation.archiveButton', { projectId: pid, id })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(ops(), 'aucune opération écrite').toBe(opsBefore);
    await settle(w);
    expect(lines()).toBe(before);
    expect(rowsOf(w.n, 'automation_buttons').find((r) => r.id === id)?.archived_at).toBeNull();
    // Mis de côté par Camille et reçu : le retour est refusé de la même façon.
    await w.a.call('automation.archiveButton', { projectId: pid, id });
    await settle(w);
    expect(rowsOf(w.n, 'automation_buttons').find((r) => r.id === id)?.archived_at).not.toBeNull();
    before = lines();
    opsBefore = ops();
    await expect(w.n.call('automation.restoreButton', { projectId: pid, id })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(ops(), 'aucune opération écrite').toBe(opsBefore);
    await settle(w);
    expect(lines()).toBe(before);
    expect(refusedHere(w.n)).toEqual([]);
    // Ce qu'elle garde : elle écrit toujours (un autre bouton).
    expect((await w.n.call('automation.saveButton', { projectId: pid, viewKey: VIEW, scope: 'card', title: 'B2', spec: cardSpec() })).buttons.map((b) => b.title)).toContain('B2');
  }, 600_000);
});
