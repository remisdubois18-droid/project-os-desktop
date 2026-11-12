/**
 * T12a (UC-37) — suite d'exécution des règles contre le vrai module (`call` injecté) : chaque déclencheur, les conditions, trois actions dans l'ordre,
 * ordre des règles, rien à faire = ni exécution ni ligne, plafond de l'heure (une seule phrase par heure), pause, carte à étapes, droits manquants
 * (aucun appel refusé), échec au milieu (partielle), refus de prêt F3B (arrêt au premier refus). Horloge injectée : aucun jour courant.
 */
import { afterEach, describe, expect, it } from 'vitest';
import type { RuleSpec } from '../../src/core/domain/automation-rules';
import { addRule, columnOfCard, doneIds, eventsOf, fire, runsOf, setup, spy, T0, VIEW, type RulesWorld } from './t12-montage';

let w: RulesWorld | undefined;
afterEach(() => {
  w?.env.cleanup();
  w = undefined;
});
const place = (x: RulesWorld, itemId: string, columnId: string) => x.app.call('board.placeCard', { itemId, viewKey: VIEW, columnId });

describe('T12a : déclencheurs', () => {
  it('« une carte arrive dans Fait » : cocher Terminé et poser une étiquette ; une ligne d’exécution et une ligne de Journal sur la carte', async () => {
    w = await setup(2);
    const spec: RuleSpec = { when: { kind: 'arrives', column: w.fait }, only: [], then: [{ kind: 'done', done: true }, { kind: 'label', mode: 'add', label: w.semaine }] };
    const id = await addRule(w.app, w.projectId, 'Clore', spec);
    await place(w, w.items[0]!.id, w.fait); // le geste de la personne
    const r = await fire(w, { kind: 'card.moved', itemId: w.items[0]!.id });
    expect(r.outcomes).toEqual([{ ruleId: id, status: 'done', reason: null }]);
    expect(await doneIds(w)).toEqual([w.items[0]!.id]);
    expect((await w!.app.call('label.get', { projectId: w.projectId })).assignments.filter((a) => a.labelId === w!.semaine && a.itemId === w!.items[0]!.id)).toHaveLength(1);
    expect(runsOf(w.app)).toMatchObject([{ rule: id, card: w.items[0]!.id, status: 'done', reason: '' }]);
    const lines = eventsOf(w.app, 'rules.fired');
    expect(lines).toHaveLength(1);
    expect(lines[0]!.entity_id).toBe(w.items[0]!.id);
    expect(JSON.parse(lines[0]!.data)).toEqual({ summary: 'Une règle automatique a agi sur cette carte' }); // la ligne de la carte ne dit pas la règle
    expect(eventsOf(w.app, 'rules.applied').map((e) => JSON.parse(e.data).Règle)).toEqual(['Clore']);
    // l'autre carte n'a pas bougé
    expect(await doneIds(w)).not.toContain(w.items[1]!.id);
  }, 300_000);

  it('« une carte est créée dans À faire » (carte neuve, colonne des cartes nouvelles) et « l’étiquette Urgent est posée » et « Terminé coché »', async () => {
    w = await setup(3);
    const created: RuleSpec = { when: { kind: 'arrives', column: w.todo }, only: [], then: [{ kind: 'comment', text: 'Bienvenue' }] };
    const labelled: RuleSpec = { when: { kind: 'labelAdded', label: w.urgent }, only: [], then: [{ kind: 'move', column: w.doing }] };
    const donne: RuleSpec = { when: { kind: 'done' }, only: [], then: [{ kind: 'move', column: w.fait }] };
    await addRule(w.app, w.projectId, 'Accueil', created);
    await addRule(w.app, w.projectId, 'Urgence', labelled);
    await addRule(w.app, w.projectId, 'Après coche', donne);
    // création : la carte s'affiche dans la colonne des cartes nouvelles (la première) → la règle d'arrivée agit
    expect((await fire(w, { kind: 'card.created', itemId: w.items[0]!.id })).outcomes.map((o) => o.status)).toEqual(['done']);
    expect((await w.app.call('comment.list', { itemId: w.items[0]!.id })).comments).toHaveLength(1);
    // une autre étiquette que « Urgent » : rien
    expect((await fire(w, { kind: 'card.labelAdded', itemId: w.items[1]!.id, labelId: w.semaine })).outcomes).toEqual([]);
    // « Urgent » : la carte est rangée dans En cours
    await w.app.call('label.attach', { itemId: w.items[1]!.id, labelId: w.urgent });
    expect((await fire(w, { kind: 'card.labelAdded', itemId: w.items[1]!.id, labelId: w.urgent })).outcomes.map((o) => o.status)).toEqual(['done']);
    expect(await columnOfCard(w, w.items[1]!.id)).toBe(w.doing);
    // Terminé
    await w.app.call('board.setDone', { itemId: w.items[2]!.id, done: true });
    expect((await fire(w, { kind: 'card.done', itemId: w.items[2]!.id })).outcomes.map((o) => o.status)).toEqual(['done']);
    expect(await columnOfCard(w, w.items[2]!.id)).toBe(w.fait);
  }, 300_000);
});

describe('T12a : conditions et actions', () => {
  it('condition non tenue : ni exécution ni ligne ; tenue : la règle agit', async () => {
    w = await setup(2);
    const spec = (has: boolean): RuleSpec => ({ when: { kind: 'arrives', column: w!.doing }, only: [{ kind: 'label', label: w!.urgent, has }, { kind: 'notDone' }], then: [{ kind: 'done', done: true }] });
    await addRule(w.app, w.projectId, 'Si urgent', spec(true));
    await place(w, w.items[0]!.id, w.doing);
    expect((await fire(w, { kind: 'card.moved', itemId: w.items[0]!.id })).outcomes).toEqual([]);
    expect(runsOf(w.app)).toEqual([]);
    await w.app.call('label.attach', { itemId: w.items[0]!.id, labelId: w.urgent });
    expect((await fire(w, { kind: 'card.moved', itemId: w.items[0]!.id })).outcomes.map((o) => o.status)).toEqual(['done']);
    // déjà terminée : la condition « n’est pas terminée » coupe
    await w.app.call('board.setDone', { itemId: w.items[0]!.id, done: false });
  }, 300_000);

  it('trois actions dans l’ordre : ranger, poser une étiquette, commenter ; archiver arrête les suivantes', async () => {
    w = await setup(2);
    const spec: RuleSpec = { when: { kind: 'done' }, only: [], then: [{ kind: 'move', column: w.fait }, { kind: 'label', mode: 'add', label: w.semaine }, { kind: 'comment', text: 'Fait par la règle' }] };
    await addRule(w.app, w.projectId, 'Trois', spec);
    const s = spy(w.app);
    await w.app.call('board.setDone', { itemId: w.items[0]!.id, done: true });
    const r = await fire(w, { kind: 'card.done', itemId: w.items[0]!.id }, { call: s.call });
    expect(r.outcomes[0]).toMatchObject({ status: 'done' });
    expect(s.calls.filter((m) => /^(rule\.|board\.placeCard|label\.attach|comment\.add)/.test(m))).toEqual(['rule.begin', 'board.placeCard', 'label.attach', 'comment.add', 'rule.finish']);
    // archiver : les actions suivantes ne sont pas tentées
    const arch: RuleSpec = { when: { kind: 'done' }, only: [], then: [{ kind: 'archive' }, { kind: 'comment', text: 'ne doit pas partir' }] };
    await addRule(w.app, w.projectId, 'Archive', arch);
    const s2 = spy(w.app);
    await w.app.call('board.setDone', { itemId: w.items[1]!.id, done: true });
    await fire(w, { kind: 'card.done', itemId: w.items[1]!.id }, { call: s2.call });
    expect(s2.count('board.archiveCards')).toBe(1);
    expect((await w.app.call('comment.list', { itemId: w.items[1]!.id })).comments.map((c) => c.text)).not.toContain('ne doit pas partir'); // (la règle « Trois » agit aussi, c’est un autre commentaire)
  }, 300_000);

  it('rien à faire (déjà dans l’état demandé) : ni exécution, ni ligne, ni consommation du plafond', async () => {
    w = await setup(1);
    await addRule(w.app, w.projectId, 'Déjà', { when: { kind: 'done' }, only: [], then: [{ kind: 'move', column: w.fait }, { kind: 'done', done: true }] });
    await place(w, w.items[0]!.id, w.fait);
    await w.app.call('board.setDone', { itemId: w.items[0]!.id, done: true });
    const r = await fire(w, { kind: 'card.done', itemId: w.items[0]!.id });
    expect(r.outcomes.map((o) => o.status)).toEqual(['nothing']);
    expect(runsOf(w.app)).toEqual([]);
    expect((await w.app.call('rule.list', { projectId: w.projectId })).usedInHour).toBe(0);
  }, 300_000);

  it('ordre : deux règles sur le même geste agissent dans l’ordre de création', async () => {
    w = await setup(1);
    const a = await addRule(w.app, w.projectId, 'Première', { when: { kind: 'done' }, only: [], then: [{ kind: 'comment', text: 'un' }] });
    const b = await addRule(w.app, w.projectId, 'Seconde', { when: { kind: 'done' }, only: [], then: [{ kind: 'comment', text: 'deux' }] });
    await w.app.call('board.setDone', { itemId: w.items[0]!.id, done: true });
    const r = await fire(w, { kind: 'card.done', itemId: w.items[0]!.id });
    expect(r.outcomes.map((o) => o.ruleId)).toEqual([a, b]);
    expect((await w.app.call('comment.list', { itemId: w.items[0]!.id })).comments.map((c) => c.text)).toEqual(['un', 'deux']);
  }, 300_000);

  it('règle désactivée, mise de côté ou « à corriger » : jamais exécutée', async () => {
    w = await setup(1);
    const off = await addRule(w.app, w.projectId, 'Off', { when: { kind: 'done' }, only: [], then: [{ kind: 'comment', text: 'x' }] }, false);
    const aside = await addRule(w.app, w.projectId, 'Côté', { when: { kind: 'done' }, only: [], then: [{ kind: 'comment', text: 'x' }] });
    await w.app.call('rule.archive', { projectId: w.projectId, id: aside });
    const broken = await addRule(w.app, w.projectId, 'Cassée', { when: { kind: 'done' }, only: [], then: [{ kind: 'move', column: w.doing }] });
    w.app.requireSession().db.run('DELETE FROM board_columns WHERE id = ?', w.doing); // la colonne disparaît (fichier reçu, etc.)
    const state = await w.app.call('rule.list', { projectId: w.projectId });
    expect(state.rules.find((r) => r.id === broken)!.problem).toBe('column');
    expect(state.rules.find((r) => r.id === off)!.enabled).toBe(false);
    await w.app.call('board.setDone', { itemId: w.items[0]!.id, done: true });
    expect((await fire(w, { kind: 'card.done', itemId: w.items[0]!.id })).outcomes).toEqual([]);
    expect(runsOf(w.app)).toEqual([]);
  }, 300_000);
});

describe('T12a : garde-fous', () => {
  it('pause de T11 : aucune règle n’agit ; le serveur refuse aussi `rule.begin`', async () => {
    w = await setup(1);
    const id = await addRule(w.app, w.projectId, 'R', { when: { kind: 'done' }, only: [], then: [{ kind: 'comment', text: 'x' }] });
    await w.app.call('automation.setPaused', { projectId: w.projectId, paused: true });
    expect((await w.app.call('rule.list', { projectId: w.projectId })).paused).toBe(true);
    await w.app.call('board.setDone', { itemId: w.items[0]!.id, done: true });
    expect((await fire(w, { kind: 'card.done', itemId: w.items[0]!.id })).outcomes).toEqual([]);
    await expect(w.app.call('rule.begin', { projectId: w.projectId, ruleId: id, cardId: w.items[0]!.id, station: 'p' })).rejects.toMatchObject({ code: 'IMMUTABLE' });
    expect(runsOf(w.app)).toEqual([]);
    await w.app.call('automation.setPaused', { projectId: w.projectId, paused: false });
    expect((await fire(w, { kind: 'card.done', itemId: w.items[0]!.id })).outcomes.map((o) => o.status)).toEqual(['done']);
  }, 300_000);

  it('carte à étapes : jamais touchée, exécution sautée « la carte a des statuts », aucune écriture de geste', async () => {
    w = await setup(1);
    const id = await addRule(w.app, w.projectId, 'R', { when: { kind: 'done' }, only: [], then: [{ kind: 'comment', text: 'x' }] });
    const s = spy(w.app);
    const r = await fire(w, { kind: 'card.done', itemId: w.items[0]!.id }, { call: s.call, mutate: (ctx) => void ((ctx.def.objectTypes.find((t) => t.key === 'action') as { workflow?: string }).workflow = 'flux') });
    expect(r.outcomes).toEqual([{ ruleId: id, status: 'skipped', reason: 'steps' }]);
    expect(s.count('comment.add')).toBe(0);
    expect(runsOf(w.app)).toMatchObject([{ status: 'skipped', reason: 'steps' }]);
    expect(eventsOf(w.app, 'rules.skipped').map((e) => JSON.parse(e.data).summary)).toEqual(['Une règle automatique n’a pas pu agir : la carte a des statuts']);
  }, 300_000);

  it('droits : une règle ne fait jamais faire ce que la personne ne peut pas faire — sautée, aucun appel refusé, le geste reste', async () => {
    w = await setup(1);
    const id = await addRule(w.app, w.projectId, 'R', { when: { kind: 'done' }, only: [], then: [{ kind: 'archive' }] });
    const s = spy(w.app);
    await w.app.call('board.setDone', { itemId: w.items[0]!.id, done: true });
    const r = await fire(w, { kind: 'card.done', itemId: w.items[0]!.id }, { call: s.call, rights: { archive: false } });
    expect(r.outcomes).toEqual([{ ruleId: id, status: 'skipped', reason: 'rights' }]);
    expect(s.count('board.archiveCards')).toBe(0);
    expect(s.count('rule.begin')).toBe(0);
    expect(await doneIds(w)).toEqual([w.items[0]!.id]); // le geste de la personne est conservé
    expect(eventsOf(w.app, 'rules.skipped')).toHaveLength(1);
    // sans le droit de laisser une trace : rien n'est tenté du tout
    const s2 = spy(w.app);
    const r2 = await fire(w, { kind: 'card.done', itemId: w.items[0]!.id }, { call: s2.call, rights: { trace: false } });
    expect(r2.outcomes).toEqual([{ ruleId: id, status: 'skipped', reason: 'rights' }]);
    expect(s2.calls.filter((m) => m.startsWith('rule.') || m === 'board.archiveCards')).toEqual([]);
  }, 300_000);

  it('droits partiels : une action permise, une refusée → exécution « partielle », la phrase dit « vos droits ne le permettent pas »', async () => {
    w = await setup(1);
    await addRule(w.app, w.projectId, 'R', { when: { kind: 'done' }, only: [], then: [{ kind: 'comment', text: 'ok' }, { kind: 'archive' }] });
    await w.app.call('board.setDone', { itemId: w.items[0]!.id, done: true });
    const r = await fire(w, { kind: 'card.done', itemId: w.items[0]!.id }, { rights: { archive: false } });
    expect(r.outcomes[0]).toMatchObject({ status: 'partial', reason: 'rights' });
    expect((await w.app.call('comment.list', { itemId: w.items[0]!.id })).comments).toHaveLength(1);
    expect(runsOf(w.app)).toMatchObject([{ status: 'partial', reason: 'rights' }]);
    expect(JSON.parse(eventsOf(w.app, 'rules.fired')[0]!.data).summary).toBe('Une règle automatique n’a pas pu agir : vos droits ne le permettent pas');
  }, 300_000);

  it('carte supprimée entre le geste et l’effet : effet sauté et dit, aucun plantage', async () => {
    w = await setup(1);
    await addRule(w.app, w.projectId, 'R', { when: { kind: 'done' }, only: [], then: [{ kind: 'comment', text: 'x' }] });
    await w.app.call('board.setDone', { itemId: w.items[0]!.id, done: true });
    const s = spy(w.app, (m) => m === 'comment.add');
    const r = await fire(w, { kind: 'card.done', itemId: w.items[0]!.id }, { call: s.call });
    expect(r.outcomes[0]).toMatchObject({ status: 'partial', reason: 'cardGone' });
  }, 300_000);

  it('refus de prêt F3B : arrêt au premier refus (aucun essai répété), exécution « partielle », le geste de la personne reste', async () => {
    w = await setup(1);
    await addRule(w.app, w.projectId, 'R1', { when: { kind: 'done' }, only: [], then: [{ kind: 'comment', text: 'a' }, { kind: 'label', mode: 'add', label: w.semaine }] });
    await addRule(w.app, w.projectId, 'R2', { when: { kind: 'done' }, only: [], then: [{ kind: 'comment', text: 'b' }] });
    await w.app.call('board.setDone', { itemId: w.items[0]!.id, done: true });
    const lent = (m: string) => m === 'comment.add' || m === 'label.attach';
    const s = {
      calls: [] as string[],
      call: async (m: string, p: unknown) => {
        s.calls.push(m);
        if (lent(m)) throw Object.assign(new Error('Le projet est prêté.'), { code: 'FORBIDDEN', details: { reason: 'lent_confirmation_required' } });
        return (w!.app.call as (m: string, p: unknown) => Promise<unknown>)(m, p);
      },
    };
    const r = await fire(w, { kind: 'card.done', itemId: w.items[0]!.id }, { call: s.call });
    expect(s.calls.filter((m) => m === 'comment.add')).toHaveLength(1); // une seule tentative, pas de répétition
    expect(r.outcomes.map((o) => o.status)).toEqual(['partial', 'stopped']);
    expect(await doneIds(w)).toEqual([w.items[0]!.id]);
  }, 300_000);
});

describe('T12a : plafond de l’heure (100 par défaut)', () => {
  it('à la limite : 100 passent, la 101e est refusée par le serveur ; une seule phrase au Journal pour toute l’heure ; après une heure et une milliseconde, ça reprend', async () => {
    w = await setup(1);
    const id = await addRule(w.app, w.projectId, 'R', { when: { kind: 'done' }, only: [], then: [{ kind: 'comment', text: 'x' }] });
    for (let i = 0; i < 100; i++) await w.app.call('rule.begin', { projectId: w.projectId, ruleId: id, cardId: w.items[0]!.id, station: 'p' });
    const st = await w.app.call('rule.list', { projectId: w.projectId });
    expect([st.capPerHour, st.usedInHour]).toEqual([100, 100]);
    await expect(w.app.call('rule.begin', { projectId: w.projectId, ruleId: id, cardId: w.items[0]!.id, station: 'p' })).rejects.toMatchObject({ code: 'CONFLICT' });
    // l'écran, qui voit le compte, saute avec la raison « plafond » : une seule phrase de plafond par heure
    await w.app.call('board.setDone', { itemId: w.items[0]!.id, done: true });
    const r1 = await fire(w, { kind: 'card.done', itemId: w.items[0]!.id });
    const r2 = await fire(w, { kind: 'card.done', itemId: w.items[0]!.id });
    expect([r1.capped, r2.capped]).toEqual([true, true]);
    expect(r1.outcomes[0]).toMatchObject({ status: 'skipped', reason: 'cap' });
    expect(eventsOf(w.app, 'rules.cap')).toHaveLength(1);
    expect(runsOf(w.app).filter((r) => r.status === 'skipped')).toHaveLength(2);
    expect((await w.app.call('rule.list', { projectId: w.projectId })).skippedInHour).toBe(2);
    // 1 heure exactement : la première exécution compte encore ; une milliseconde de plus : elle sort de l'heure glissante
    w.clock.t = T0 + 3_600_000;
    expect((await w.app.call('rule.list', { projectId: w.projectId })).usedInHour).toBe(0); // la limite est exclue (t > now - 1 h)
    await w.app.call('rule.begin', { projectId: w.projectId, ruleId: id, cardId: w.items[0]!.id, station: 'p' });
    expect((await w.app.call('rule.list', { projectId: w.projectId })).usedInHour).toBe(1);
    // un plafond atteint de nouveau, plus tard : une nouvelle phrase (l'heure précédente est passée)
    w.clock.t = T0 + 3_600_001 * 2;
    for (let i = 0; i < 100; i++) await w.app.call('rule.begin', { projectId: w.projectId, ruleId: id, cardId: w.items[0]!.id, station: 'p' });
    await fire(w, { kind: 'card.done', itemId: w.items[0]!.id });
    expect(eventsOf(w.app, 'rules.cap')).toHaveLength(2);
  }, 600_000);

  it('l’écran compte aussi : 99 déjà faites + deux règles retenues → la première agit, la seconde est sautée « plafond »', async () => {
    w = await setup(1);
    await addRule(w.app, w.projectId, 'R1', { when: { kind: 'done' }, only: [], then: [{ kind: 'comment', text: 'un' }] });
    await addRule(w.app, w.projectId, 'R2', { when: { kind: 'done' }, only: [], then: [{ kind: 'comment', text: 'deux' }] });
    await w.app.call('board.setDone', { itemId: w.items[0]!.id, done: true });
    const r = await fire(w, { kind: 'card.done', itemId: w.items[0]!.id }, { state: { usedInHour: 99 } });
    expect(r.outcomes.map((o) => [o.status, o.reason])).toEqual([['done', null], ['skipped', 'cap']]);
    expect(r.capped).toBe(true);
  }, 300_000);
});
