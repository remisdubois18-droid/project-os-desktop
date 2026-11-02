/**
 * T11a (UC-42) — boutons sur deux postes et un point réels, en processus (postes simulés : jamais deux PC). Preuves : un bouton pressé chez A
 * produit chez N les mêmes lignes d'exécution et les écritures ordinaires, et **N n'exécute rien** ; deux postes qui réclament la même
 * exécution avant de se recevoir convergent sur UNE ligne, puis la seconde réclamation est refusée ; une ligne « démarrée » reçue n'est
 * « à moi » que chez son auteur. Essai écrit dans la même passe que le code (écart dit au journal de la fiche). Aucun jour courant.
 */
import { describe, expect, it } from 'vitest';
import { newId } from '../../src/core/domain/ids';
import { runIdFor } from '../../src/core/domain/automation-steps';
import { boards, cardSpec, failedHere, noConflict, refusedHere, rowsOf, settle, stripped, VIEW, world } from './t11-montage';

const T = ['automation_buttons', 'automation_settings', 'automation_runs'] as const;
const GESTURES = ['board.setDone', 'board.placeCard', 'board.moveCards', 'label.attach', 'label.detach', 'items.update', 'board.archiveCards', 'comment.add', 'items.create'];

describe('T11a : boutons sur deux postes et un point (UC-42)', () => {
  it('un bouton pressé chez A : mêmes lignes partout, les écritures ordinaires arrivent, et N n’exécute aucun geste', async () => {
    const w = await world();
    const { one, cards } = await boards(w);
    const pid = one.p.id;
    const st = await w.a.call('automation.saveButton', { projectId: pid, viewKey: VIEW, scope: 'card', title: 'Terminer', spec: cardSpec() });
    const buttonId = st.buttons[0]!.id;
    const press = newId();
    const run = await w.a.call('automation.beginRun', { projectId: pid, sourceKind: 'button', sourceId: buttonId, cardId: cards[0]!.id, occurrenceOn: press, today: '2026-03-10', station: 'poste-A' });
    await w.a.call('board.setDone', { itemId: cards[0]!.id, done: true }); // le geste : une écriture ordinaire de la personne
    await w.a.call('automation.finishRun', { projectId: pid, runId: run.id, status: 'done', effects: JSON.stringify({ cards: [{ id: cards[0]!.id, changes: [{ kind: 'done', before: false, after: true }] }] }) });
    await settle(w);
    await noConflict(w);
    for (const x of [w.a, w.n, w.p]) expect(failedHere(x)).toEqual([]);
    for (const t of T) {
      expect(stripped(rowsOf(w.n, t)), t).toEqual(stripped(rowsOf(w.a, t)));
      expect(stripped(rowsOf(w.p, t)), t).toEqual(stripped(rowsOf(w.a, t)));
    }
    expect(rowsOf(w.n, 'automation_runs')).toHaveLength(1);
    // L'écriture ordinaire du geste est arrivée chez N…
    const done = (x: typeof w.a) => x.requireSession().db.all<{ item_id: string }>('SELECT item_id FROM board_done').map((r) => r.item_id);
    expect(done(w.n)).toEqual([cards[0]!.id]);
    // … et N n'a **rien exécuté** : aucune écriture de geste n'a été faite par N (ses opérations propres ne portent aucun geste).
    const own = w.n.requireSession().db.all<{ method: string }>('SELECT method FROM sync_ops');
    expect(own.filter((o) => GESTURES.includes(o.method) || o.method.startsWith('automation.'))).toEqual([]);
    // La ligne démarrée par A est « à moi » chez A seulement.
    expect((await w.a.call('automation.list', { projectId: pid })).runs[0]!.mine).toBe(true);
    const seenByN = (await w.n.call('automation.list', { projectId: pid })).runs[0]!;
    expect(seenByN).toMatchObject({ mine: false, startedStation: 'poste-A', status: 'done' });
  }, 300_000);

  it('une ligne « démarrée » (plantage) reçue chez N : jamais « à moi » chez N, donc aucun geste proposé ni exécuté', async () => {
    const w = await world();
    const { one, cards } = await boards(w);
    const pid = one.p.id;
    const st = await w.a.call('automation.saveButton', { projectId: pid, viewKey: VIEW, scope: 'card', title: 'B', spec: cardSpec() });
    await w.a.call('automation.beginRun', { projectId: pid, sourceKind: 'button', sourceId: st.buttons[0]!.id, cardId: cards[0]!.id, occurrenceOn: newId(), today: '2026-03-10', station: 'poste-A' });
    await settle(w);
    const run = (await w.n.call('automation.list', { projectId: pid })).runs[0]!;
    expect(run).toMatchObject({ status: 'started', mine: false });
    expect(w.n.requireSession().db.all(`SELECT method FROM sync_ops WHERE method NOT LIKE 'sync.%'`)).toEqual([]);
  }, 300_000);

  it('deux postes qui réclament la même exécution avant de se recevoir : UNE ligne partout ; ensuite la seconde réclamation est refusée', async () => {
    const w = await world();
    const { one, cards } = await boards(w);
    const pid = one.p.id;
    const st = await w.a.call('automation.saveButton', { projectId: pid, viewKey: VIEW, scope: 'card', title: 'B', spec: cardSpec() });
    await settle(w);
    const buttonId = st.buttons[0]!.id;
    const press = newId();
    const claim = (x: typeof w.a, station: string) => x.call('automation.beginRun', { projectId: pid, sourceKind: 'button', sourceId: buttonId, cardId: cards[0]!.id, occurrenceOn: press, today: '2026-03-10', station });
    const mineA = await claim(w.a, 'poste-A');
    const mineN = await claim(w.n, 'poste-N'); // strictement simultané : N n'a pas encore reçu la ligne de A
    expect(mineA.id).toBe(mineN.id);
    expect(mineA.id).toBe(runIdFor('button', buttonId, press));
    await settle(w);
    await noConflict(w);
    for (const x of [w.a, w.n, w.p]) {
      expect(failedHere(x)).toEqual([]);
      expect(refusedHere(x)).toEqual([]);
      expect(rowsOf(x, 'automation_runs')).toHaveLength(1);
    }
    // Les trois côtés ont gardé la même réclamation (la plus petite : auteur puis compte).
    const keep = (x: typeof w.a) => x.requireSession().db.get<{ started_by: string; started_account: string }>('SELECT started_by, started_account FROM automation_runs')!;
    expect(keep(w.n)).toEqual(keep(w.a));
    expect(keep(w.p)).toEqual(keep(w.a));
    // Après réception, réclamer encore la même clé est refusé.
    await expect(claim(w.n, 'poste-N')).rejects.toThrow(/déjà été faite/);
    await expect(claim(w.a, 'poste-A')).rejects.toThrow(/déjà été faite/);
  }, 300_000);

  it('la pause du projet, la mise de côté et la modification d’un bouton voyagent ; le dernier qui écrit l’emporte', async () => {
    const w = await world();
    const { one } = await boards(w);
    const pid = one.p.id;
    const st = await w.a.call('automation.saveButton', { projectId: pid, viewKey: VIEW, scope: 'card', title: 'B', spec: cardSpec() });
    await settle(w);
    await w.a.call('automation.setPaused', { projectId: pid, paused: true });
    await w.n.call('automation.saveButton', { projectId: pid, id: st.buttons[0]!.id, viewKey: VIEW, scope: 'card', title: 'Renommé sur N', spec: cardSpec([{ kind: 'done', done: false }]) });
    await settle(w);
    await w.a.call('automation.archiveButton', { projectId: pid, id: st.buttons[0]!.id });
    await settle(w);
    await noConflict(w);
    for (const x of [w.a, w.n, w.p]) expect(failedHere(x)).toEqual([]);
    for (const t of T) {
      expect(stripped(rowsOf(w.n, t)), t).toEqual(stripped(rowsOf(w.a, t)));
      expect(stripped(rowsOf(w.p, t)), t).toEqual(stripped(rowsOf(w.a, t)));
    }
    const b = rowsOf(w.n, 'automation_buttons')[0]!;
    expect(b.title).toBe('Renommé sur N');
    expect(b.archived_at).not.toBeNull();
    expect((await w.n.call('automation.list', { projectId: pid })).paused).toBe(true);
  }, 300_000);
});
