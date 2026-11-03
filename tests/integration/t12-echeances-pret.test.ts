/**
 * T12c (UC-42, F3B, D-87) — projet prêté ou donné depuis ce poste : une règle d'échéance lancée à l'ouverture est **sautée et dite**, jamais confirmée à la place
 * de la personne. Aucune écriture, aucune réclamation, aucune fenêtre de confirmation (`projectfile.confirmLentWrite` n'est jamais appelée) ; la même suite lancée
 * quand même (ce que l'écran ne fait jamais) est arrêtée par la garde de prêt au premier refus, sans marque ni effet. Celui qui tient le projet repris n'est
 * pas bloqué. Horloge du poste fixée (2026-03-10) : jamais le jour courant.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { isLentFromHere } from '../../src/renderer/features/projects/views/automation-open';
import { readButtonContext } from '../../src/renderer/features/projects/views/automation-run';
import { dueRulesOf, firedSetOf, planDue, runDueRules, runDueTour, type DueRights } from '../../src/renderer/features/projects/views/rules-due';
import { callOf, publishWithOwner, spy, VIEW } from './t11-exec-montage';
import { call as raw, relayKit, type RelayKit } from './f3-montage';

const TODAY = '2026-03-10';
const ALL: DueRights = { place: true, setDone: true, labels: true, archive: true, comment: true, trace: true, claim: true };
let kit: RelayKit | null = null;
afterEach(() => {
  kit?.env.cleanup();
  kit = null;
});

describe('T12c : projet prêté (F3B)', () => {
  it('prêté depuis ce poste : sautée et dite, rien d’écrit, aucune réclamation, aucune confirmation ; arrêtée au premier refus si on la lance quand même ; le preneur n’est pas bloqué', async () => {
    kit = await relayKit({ seedProject: false, start: `${TODAY}T09:00:00.000Z` });
    const { paul, marie } = kit;
    await publishWithOwner(paul.app, 'essai.libre');
    const project = await raw(paul.app, 'projects.create', { name: 'Tableau prêté', methodKey: 'essai.libre' });
    const pid = project.id as string;
    const [col] = (await raw(paul.app, 'board.createColumns', { projectId: pid, viewKey: VIEW, columns: [{ label: 'À faire', rank: '00000001V' }] })).columns;
    const card = await raw(paul.app, 'items.create', { projectId: pid, typeKey: 'action', title: 'Carte du jour', fields: { echeance: TODAY } });
    await raw(paul.app, 'label.create', { projectId: pid, name: 'Urgent', color: 'rouge' });
    const label = (await raw(paul.app, 'label.get', { projectId: pid })).labels[0].id as string;
    await raw(paul.app, 'board.placeCard', { itemId: card.id, viewKey: VIEW, columnId: col.id });
    await raw(paul.app, 'rule.create', { projectId: pid, viewKey: VIEW, name: 'Du jour', spec: { when: { kind: 'dueToday' }, only: [], then: [{ kind: 'label', mode: 'add', label }, { kind: 'comment', text: 'Pour aujourd’hui' }] } });
    const def = (await raw(paul.app, 'projects.get', { id: pid })).method.definition;
    const given = await raw(paul.app, 'projectfile.give', { projectId: pid, plain: true, to: 'Marie', until: '2026-03-30' });
    const relays = await raw(paul.app, 'projectfile.relays', {});
    expect(isLentFromHere(relays, pid)).toBe(true);

    // (1) Le tour tel que l'écran le fait : sauté et dit, rien n'est appelé en écriture.
    const s = spy(paul.app);
    const out = await runDueTour({ call: s.call, ok: () => true, solo: true, isLent: async () => isLentFromHere(await s.call('projectfile.relays', {}) as never, pid), projectId: pid, viewKey: VIEW, def, writable: true, today: TODAY, station: 'p' });
    expect(out).toEqual({ lines: ['Règles d’échéance non appliquées sur 1 carte : le projet est prêté depuis ce poste, les règles d’échéance reprendront quand il sera rendu.'], wrote: false });
    for (const m of ['rule.claimFired', 'rule.begin', 'rule.finish', 'rule.skip', 'label.attach', 'comment.add', 'projectfile.confirmLentWrite']) expect(s.count(m), m).toBe(0);
    expect(paul.app.requireSession().db.all('SELECT * FROM rule_fired')).toEqual([]);
    expect(paul.app.requireSession().db.all('SELECT * FROM rule_runs')).toEqual([]);
    expect((await raw(paul.app, 'comment.list', { itemId: card.id })).comments).toEqual([]);

    // (2) La suite lancée quand même : refusée par la garde, arrêtée au premier refus, rien n'est marqué, aucun accord n'est donné.
    const ctx = await readButtonContext(callOf(paul.app), { projectId: pid, viewKey: VIEW, def, me: 'Paul', read: { labels: true, done: true, templates: false } });
    const state = await raw(paul.app, 'rule.list', { projectId: pid });
    expect(dueRulesOf(state, VIEW)).toHaveLength(1);
    const pairs = planDue(ctx, state, firedSetOf(null), TODAY);
    expect(pairs).toHaveLength(1);
    const s2 = spy(paul.app);
    const forced = await runDueRules(s2.call, ctx, { state, pairs, today: TODAY, rights: ALL, station: 'p' });
    expect(forced.stopped).toBe(true);
    expect(forced.done + forced.partial).toBe(0);
    expect(s2.count('rule.claimFired')).toBe(1); // un seul essai : le refus n'est pas répété
    expect(s2.count('rule.begin')).toBe(0);
    expect(s2.count('projectfile.confirmLentWrite')).toBe(0);
    expect(paul.app.requireSession().db.all('SELECT * FROM rule_fired')).toEqual([]);
    expect((await raw(paul.app, 'label.get', { projectId: pid })).assignments).toEqual([]);

    // (3) Le preneur (Marie) : pas de relais « donné » chez elle, la règle agit.
    const path = `${kit.reserved}/${given.fileName}`;
    const insp = await raw(marie.app, 'projectfile.inspect', { filePath: path });
    await raw(marie.app, 'projectfile.take', { filePath: path, expected: { bodySha256: insp.bodySha256, offerId: insp.relay.offer?.relayId ?? null, motiveRequired: insp.relay.motiveRequired, signerFingerprint: insp.signature.fingerprint } });
    expect(isLentFromHere(await raw(marie.app, 'projectfile.relays', {}), pid)).toBe(false);
    const mdef = (await raw(marie.app, 'projects.get', { id: pid })).method.definition;
    const made = await runDueTour({ call: callOf(marie.app), ok: () => true, solo: true, isLent: async () => isLentFromHere(await raw(marie.app, 'projectfile.relays', {}), pid), projectId: pid, viewKey: VIEW, def: mdef, writable: true, today: TODAY, station: 'm' });
    expect(made).toEqual({ lines: ['Une règle d’échéance a agi sur 1 carte.'], wrote: true });
  }, 600_000);

  it('espace d’équipe : le prêt n’existe pas (jamais de lecture des relais), la règle agit', async () => {
    const { setup } = await import('./t12-echeances-montage');
    const { addRule, dueRule, setDue, tour } = await import('./t12-echeances-montage');
    const w = await setup(1);
    try {
      await setDue(w.app, w.items[0]!.id, TODAY);
      await addRule(w.app, w.projectId, 'Du jour', dueRule({ kind: 'dueToday' }, [{ kind: 'archive' }]));
      const s = spy(w.app);
      const r = await tour(w, { call: s.call, solo: false });
      expect(r.lines).toEqual(['Une règle d’échéance a agi sur 1 carte.']);
      expect(s.count('projectfile.relays')).toBe(0);
    } finally {
      w.env.cleanup();
    }
  }, 300_000);
});
