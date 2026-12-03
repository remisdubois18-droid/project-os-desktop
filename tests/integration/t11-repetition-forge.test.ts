/**
 * T11c (UC-42, leçon L2) — opérations forgées des cartes qui se répètent, reçues par le point puis par les postes : refusées **en entier**, sans arrêter la
 * file, rien d'écrit nulle part. Même harnais que `t11-boutons-forge` (horloge injectée). Essai écrit dans la même passe que le code (écart dit au journal).
 */
import { describe, expect, it } from 'vitest';
import { addDays, toIsoDate } from '../../src/core/domain/dates';
import { newId } from '../../src/core/domain/ids';
import { boards, failedHere, forge, opsOf, refusedHere, rowsOf, settle, VIEW, world } from './t11-montage';

const T = ['automation_buttons', 'automation_settings', 'automation_runs', 'automation_due_repeats', 'automation_due_occurrences', 'automation_card_repeats'] as const;
const snapshot = (x: Parameters<typeof rowsOf>[0]) => T.map((t) => rowsOf(x, t));
// Horloge réelle des postes (une horloge injectée dans le harnais à deux postes casse la synchronisation) : les dates en découlent, et rien n'est affirmé qui dépende du jour.
const TODAY = toIsoDate(new Date());
const FIRST = addDays(TODAY, -16); // cadence hebdomadaire : FIRST, FIRST+7, FIRST+14 sont venues
const SECOND = addDays(FIRST, 7);

describe('T11c : opérations forgées reçues (leçon L2)', () => {
  it('répétition, modèle, colonne ou projet étrangers, dates et cadences hostiles, carte suivante sur une répétition : refusés en entier', async () => {
    const w = await world();
    const { one, two, cards } = await boards(w);
    const pid = one.p.id;
    const tpl = async (projectId: string, title: string) => (await w.a.call('board.saveTemplate', { projectId, typeKey: 'action', title, fields: {}, labelNames: [], entries: [] })).id;
    const t1 = await tpl(pid, 'Modèle 1');
    const t2 = await tpl(two.p.id, 'Modèle 2');
    await settle(w);
    const base = { projectId: pid, viewKey: VIEW, templateId: t1, column: one.a.id, unit: 'week', every: 1, firstOn: FIRST, dueOffset: 3 };
    const r1 = (await w.n.call('automation.saveRepeat', base as never)).cardRepeats[0]!;
    const r2 = (await w.a.call('automation.saveRepeat', { ...base, projectId: two.p.id, templateId: t2, column: two.a.id } as never)).cardRepeats[0]!;
    // Un parcours légitime chez N : donne à N une opération légitime de chaque méthode à imiter.
    await w.n.call('automation.saveRepeat', { ...base, id: r1.id, dueOffset: 5 } as never);
    const run = await w.n.call('automation.beginRun', { projectId: pid, sourceKind: 'repeat', sourceId: r1.id, occurrenceOn: FIRST, today: TODAY, station: 'poste-N' });
    await w.n.call('automation.finishRun', { projectId: pid, runId: run.id, status: 'done', effects: JSON.stringify({ cards: [{ id: cards[0]!.id, created: true, changes: [] }] }) });
    await w.n.call('automation.markUndone', { projectId: pid, runId: run.id, status: 'undone', restored: 1 });
    await w.n.call('automation.archiveRepeat', { projectId: pid, id: r1.id });
    await w.n.call('automation.restoreRepeat', { projectId: pid, id: r1.id });
    // Une troisième répétition créée par N : la dernière opération `saveRepeat` de N est une création (les créations forgées imitent un identifiant imposé).
    const r3 = (await w.n.call('automation.saveRepeat', { ...base, dueOffset: null } as never)).cardRepeats.find((r) => r.id !== r1.id)!;
    // Une seconde réclamation, non terminée : contre elle, on essaie des bilans forgés.
    const open = await w.n.call('automation.beginRun', { projectId: pid, sourceKind: 'repeat', sourceId: r1.id, occurrenceOn: SECOND, today: TODAY, station: 'poste-N' });
    await settle(w);
    const before = snapshot(w.p);
    const tpl_ = (m: string) => opsOf(w.n, m).at(-1)!;
    const begin = { projectId: pid, sourceKind: 'repeat', sourceId: r1.id, occurrenceOn: addDays(FIRST, 14), today: TODAY, station: 'poste-N' };
    const forgeries: [string, string, unknown][] = [
      ['f-begin-repetition-etrangere', 'automation.beginRun', { ...begin, sourceId: r2.id }],
      ['f-begin-projet-etranger', 'automation.beginRun', { ...begin, projectId: two.p.id }],
      ['f-begin-date-31-fevrier', 'automation.beginRun', { ...begin, occurrenceOn: '2026-02-31' }],
      ['f-begin-date-forme', 'automation.beginRun', { ...begin, occurrenceOn: '02/11/2026' }],
      ['f-begin-identifiant-comme-date', 'automation.beginRun', { ...begin, occurrenceOn: newId() }],
      ['f-begin-repetition-inconnue', 'automation.beginRun', { ...begin, sourceId: newId() }],
      ['f-begin-avec-carte', 'automation.beginRun', { ...begin, cardId: cards[0]!.id }],
      ['f-begin-chemin', 'automation.beginRun', { ...begin, sourceId: '../x' }],
      ['f-begin-genre', 'automation.beginRun', { ...begin, sourceKind: 'cron' }],
      ['f-finish-bilan-etranger', 'automation.finishRun', { projectId: pid, runId: open.id, status: 'done', effects: JSON.stringify({ cards: [{ id: (await w.a.call('items.create', { projectId: two.p.id, typeKey: 'action', title: 'Étrangère', fields: {} }))!.id, created: true, changes: [] }] }) }],
      ['f-finish-carte-suivante', 'automation.finishRun', { projectId: pid, runId: open.id, status: 'done', effects: '{"cards":[]}', nextCard: cards[1]!.id }],
      ['f-finish-bilan-hostile', 'automation.finishRun', { projectId: pid, runId: open.id, status: 'done', effects: '{"cards":[{"id":"../../x","created":true,"changes":[]}]}' }],
      ['f-finish-autre-projet', 'automation.finishRun', { projectId: two.p.id, runId: open.id, status: 'done', effects: '{"cards":[]}' }],
      ['f-undo-autre-projet', 'automation.markUndone', { projectId: two.p.id, runId: run.id, status: 'undone', restored: 1 }],
      ['f-save-modele-etranger', 'automation.saveRepeat', { ...base, templateId: t2 }],
      ['f-save-colonne-etrangere', 'automation.saveRepeat', { ...base, column: two.a.id }],
      ['f-save-projet-etranger', 'automation.saveRepeat', { ...base, projectId: two.p.id }],
      ['f-save-repetition-etrangere', 'automation.saveRepeat', { ...base, id: r2.id }],
      ['f-save-unite', 'automation.saveRepeat', { ...base, unit: 'year' }],
      ['f-save-nombre-zero', 'automation.saveRepeat', { ...base, every: 0 }],
      ['f-save-nombre-immense', 'automation.saveRepeat', { ...base, every: 99999 }],
      ['f-save-date', 'automation.saveRepeat', { ...base, firstOn: '2026-02-31' }],
      ['f-save-echeance', 'automation.saveRepeat', { ...base, dueOffset: 9999 }],
      ['f-save-cle-en-trop', 'automation.saveRepeat', { ...base, script: 'x' }],
      ['f-save-vue', 'automation.saveRepeat', { ...base, viewKey: 'inconnue' }],
      ['f-archive-etrangere', 'automation.archiveRepeat', { projectId: pid, id: r2.id }],
      ['f-restore-etrangere', 'automation.restoreRepeat', { projectId: pid, id: r2.id }],
      ['f-archive-identifiant', 'automation.archiveRepeat', { projectId: pid, id: 'pas-un-identifiant' }],
    ];
    for (const [id, method, params] of forgeries) {
      forge(w.n, tpl_(method), id, params);
      // Une création forgée porte un identifiant imposé NEUF (sinon elle serait refusée pour cause de clé déjà prise, et l'essai ne prouverait pas la garde).
      if (method === 'automation.saveRepeat') w.n.requireSession().db.run('UPDATE sync_ops SET created_ids = ? WHERE id = ?', JSON.stringify([newId()]), id);
    }
    // La file continue : un geste légitime après les forgeries arrive partout.
    await w.n.call('automation.saveRepeat', { ...base, id: r1.id, dueOffset: 6 } as never);
    await settle(w);
    for (const x of [w.a, w.n, w.p]) {
      expect(rowsOf(x, 'automation_card_repeats').filter((r) => r.project_id === pid).map((r) => r.id).sort(), 'aucune répétition forgée').toEqual([r1.id, r3.id].sort());
      expect(rowsOf(x, 'automation_card_repeats').find((r) => r.id === r2.id)).toMatchObject({ every: 1, template_id: t2 });
      expect(rowsOf(x, 'automation_card_repeats').find((r) => r.id === r1.id)).toMatchObject({ due_offset: 6 });
      expect(rowsOf(x, 'automation_runs').filter((r) => r.source_kind === 'repeat')).toHaveLength(2);
    }
    // Rien d'autre n'a bougé que la cadence changée à la fin (légitime).
    const after = snapshot(w.p);
    for (const i of [0, 1, 2, 3, 4]) expect(after[i]).toEqual(before[i]);
    const plain = (rows: Record<string, unknown>[]) => rows.map((r) => ({ ...r, updated_at: null, updated_by: null, due_offset: null }));
    expect(plain(after[5]!)).toEqual(plain(before[5]!));
    const traced = [...failedHere(w.a), ...failedHere(w.n), ...failedHere(w.p), ...refusedHere(w.a), ...refusedHere(w.n), ...refusedHere(w.p)];
    expect(traced.length).toBeGreaterThan(0);
    for (const t of traced) expect(t.method.startsWith('automation.')).toBe(true);
  }, 600_000);

  /**
   * S3a-1b, relance 2 (perte décidée par la bascule) : en « Partage : Modification » seule (montage sans la Suppression), Nina ne met plus de côté
   * ni ne fait revenir une carte qui se répète. Essai à part : un refus laisse une trace `access.denied` sur le poste et fausserait les comparaisons ci-dessus.
   */
  it('S3a-1b : en Modification seule, le second compte ne met pas de côté ni ne fait revenir une carte qui se répète (FORBIDDEN, rien d’écrit)', async () => {
    const w = await world();
    const { one } = await boards(w, { suppression: false });
    const pid = one.p.id;
    const templateId = (await w.a.call('board.saveTemplate', { projectId: pid, typeKey: 'action', title: 'Modèle 1', fields: {}, labelNames: [], entries: [] })).id;
    await settle(w);
    const base = { projectId: pid, viewKey: VIEW, templateId, column: one.a.id, unit: 'week', every: 1, firstOn: FIRST, dueOffset: 3 };
    const id = (await w.n.call('automation.saveRepeat', base as never)).cardRepeats[0]!.id;
    await settle(w);
    const ops = () => w.n.requireSession().db.all<{ id: string }>('SELECT id FROM sync_ops').length;
    const lines = () => JSON.stringify([w.n, w.a, w.p].map((x) => rowsOf(x, 'automation_card_repeats')));
    let before = lines();
    let opsBefore = ops();
    await expect(w.n.call('automation.archiveRepeat', { projectId: pid, id })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(ops(), 'aucune opération écrite').toBe(opsBefore);
    await settle(w);
    expect(lines()).toBe(before);
    expect(rowsOf(w.n, 'automation_card_repeats').find((r) => r.id === id)?.archived_at).toBeNull();
    // Mis de côté par Camille et reçu : le retour est refusé de la même façon.
    await w.a.call('automation.archiveRepeat', { projectId: pid, id });
    await settle(w);
    expect(rowsOf(w.n, 'automation_card_repeats').find((r) => r.id === id)?.archived_at).not.toBeNull();
    before = lines();
    opsBefore = ops();
    await expect(w.n.call('automation.restoreRepeat', { projectId: pid, id })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(ops(), 'aucune opération écrite').toBe(opsBefore);
    await settle(w);
    expect(lines()).toBe(before);
    expect(refusedHere(w.n)).toEqual([]);
    // Ce qu'elle garde : elle écrit toujours (la cadence).
    expect((await w.n.call('automation.saveRepeat', { ...base, id, dueOffset: 5 } as never)).cardRepeats.find((r) => r.id === id)).toMatchObject({ dueOffset: 5 });
  }, 600_000);
});
