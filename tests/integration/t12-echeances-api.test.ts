/**
 * T12c (UC-37) — règles d'échéance contre le vrai module (`call` injecté) : une fois par carte et par échéance, deuxième tour le même jour = rien (aucun appel
 * de geste), échéance modifiée = la règle peut agir de nouveau, seuils, carte sans droit sautée, carte d'un autre projet introuvable (même réponse qu'un
 * identifiant inexistant), **jour forgé ou impossible refusé en entier**, marque forgée refusée, pause / règle désactivée / mise de côté / carte supprimée.
 * Horloge injectée (2026-03-10) : jamais le jour courant, jamais le jour de la semaine.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { columnOfCard, doneIds, eventsOf, runsOf, spy, T0 } from './t12-montage';
import { addRule, dueRule, firedOf, setDue, setup, tour, TODAY, type RulesWorld } from './t12-echeances-montage';

let w: RulesWorld | undefined;
afterEach(() => {
  w?.env.cleanup();
  w = undefined;
});
const labelsOf = async (x: RulesWorld, itemId: string) => (await x.app.call('label.get', { projectId: x.projectId })).assignments.filter((a) => a.itemId === itemId).map((a) => a.labelId);

describe('T12c : une fois par carte et par échéance', () => {
  it('trois règles, trois cartes : chacune agit sur la sienne ; le deuxième tour du même jour ne fait aucun appel de geste ni de réclamation', async () => {
    w = await setup(4);
    const [today, soon, late, none] = w.items.map((i) => i.id) as [string, string, string, string];
    await setDue(w.app, today, TODAY);
    await setDue(w.app, soon, '2026-03-12');
    await setDue(w.app, late, '2026-03-01');
    const a = await addRule(w.app, w.projectId, 'Aujourd’hui', dueRule({ kind: 'dueToday' }, [{ kind: 'label', mode: 'add', label: w.urgent }]));
    const b = await addRule(w.app, w.projectId, 'Bientôt', dueRule({ kind: 'dueIn', days: 3 }, [{ kind: 'comment', text: 'À relancer' }]));
    const c = await addRule(w.app, w.projectId, 'En retard', dueRule({ kind: 'overdue' }, [{ kind: 'move', column: w.fait }]));
    const first = await tour(w);
    expect(first.wrote).toBe(true);
    // CAL-d (D-132 (1), PD-3) : « dans 3 jours ou moins » agit aussi sur la carte dont l'échéance est le jour même (compte 1) : 4 cartes, et non 3.
    expect(first.lines).toEqual(['Des règles d’échéance ont agi sur 4 cartes.']);
    expect(await labelsOf(w, today)).toEqual([w.urgent]);
    expect((await w.app.call('comment.list', { itemId: soon })).comments.map((x) => x.text)).toEqual(['À relancer']);
    expect(await columnOfCard(w, late)).toBe(w.fait);
    expect(await labelsOf(w, none)).toEqual([]);
    expect(runsOf(w.app).map((r) => [r.rule, r.card, r.status])).toEqual([[a, today, 'done'], [b, today, 'done'], [b, soon, 'done'], [c, late, 'done']]);
    expect(firedOf(w.app).map((f) => [f.rule, f.card, f.fire_key])).toEqual([[a, today, `${TODAY}:today`], [b, today, `${TODAY}:in3`], [b, soon, '2026-03-12:in3'], [c, late, '2026-03-01:overdue']]);
    // Une ligne par exécution sur la carte (sans nom), une ligne de la règle (avec nom) : celles de T12a, rien de plus.
    expect(eventsOf(w.app, 'rules.fired')).toHaveLength(4);
    expect(eventsOf(w.app, 'rules.applied').map((e) => JSON.parse(e.data).Règle).sort()).toEqual(['Aujourd’hui', 'Bientôt', 'Bientôt', 'En retard']);
    // Deuxième tour, même jour : rien, et aucun appel d'écriture ou de réclamation.
    const s = spy(w.app);
    const second = await tour(w, { call: s.call });
    expect(second).toEqual({ lines: [], wrote: false });
    for (const m of ['rule.begin', 'rule.finish', 'board.placeCard', 'label.attach', 'comment.add']) expect(s.count(m), m).toBe(0);
    // CAL-d (PD-2) : l'écran ne connaît pas le jour de création de la règle ; pour la carte déjà en retard il demande, et le serveur refuse (la règle « Bientôt »
    // a été créée après l'échéance du 1er mars). Cette seule réclamation refusée, sans marque ni ligne (Demande 25 : `createdAt` dans `RuleRecord`).
    expect(s.count('rule.claimFired')).toBeLessThanOrEqual(1);
    expect(runsOf(w.app)).toHaveLength(4);
    expect(firedOf(w.app)).toHaveLength(4);
  }, 300_000);

  it('un autre jour, la marque tient encore : « dans 3 jours ou moins » n’agit pas une seconde fois quand l’échéance se rapproche', async () => {
    w = await setup(1);
    const id = w.items[0]!.id;
    await setDue(w.app, id, '2026-03-12');
    await addRule(w.app, w.projectId, 'Bientôt', dueRule({ kind: 'dueIn', days: 3 }, [{ kind: 'comment', text: 'À relancer' }]));
    expect((await tour(w, { today: '2026-03-10' })).wrote).toBe(true);
    for (const day of ['2026-03-11', '2026-03-12']) expect(await tour(w, { today: day })).toEqual({ lines: [], wrote: false });
    expect((await w.app.call('comment.list', { itemId: id })).comments).toHaveLength(1);
  }, 300_000);

  it('l’échéance de la carte change : la règle peut agir de nouveau (clé neuve) ; revenir à l’ancienne échéance ne la refait pas', async () => {
    w = await setup(1);
    const id = w.items[0]!.id;
    await setDue(w.app, id, '2026-03-12');
    await addRule(w.app, w.projectId, 'Relance', dueRule({ kind: 'dueIn', days: 5 }, [{ kind: 'comment', text: 'Relance' }]));
    await tour(w);
    expect((await w.app.call('comment.list', { itemId: id })).comments).toHaveLength(1);
    await setDue(w.app, id, '2026-03-14');
    expect((await tour(w)).lines).toEqual(['Une règle d’échéance a agi sur 1 carte.']);
    expect((await w.app.call('comment.list', { itemId: id })).comments).toHaveLength(2);
    expect(firedOf(w.app).map((f) => f.fire_key)).toEqual(['2026-03-12:in5', '2026-03-14:in5']);
    await setDue(w.app, id, '2026-03-12'); // l'échéance de départ : sa marque existe encore
    expect(await tour(w)).toEqual({ lines: [], wrote: false });
    expect((await w.app.call('comment.list', { itemId: id })).comments).toHaveLength(2);
  }, 300_000);

  it('le seuil de la règle change : nouvelle clé, la règle modifiée peut agir', async () => {
    w = await setup(1);
    const id = w.items[0]!.id;
    await setDue(w.app, id, '2026-03-12');
    const rule = await addRule(w.app, w.projectId, 'Relance', dueRule({ kind: 'dueIn', days: 3 }, [{ kind: 'label', mode: 'add', label: w.urgent }]));
    await tour(w);
    await w.app.call('label.detach', { itemId: id, labelId: w.urgent });
    await w.app.call('rule.update', { projectId: w.projectId, id: rule, spec: dueRule({ kind: 'dueIn', days: 4 }, [{ kind: 'label', mode: 'add', label: w.urgent }]) as never });
    await tour(w);
    expect(await labelsOf(w, id)).toEqual([w.urgent]);
    expect(firedOf(w.app).map((f) => f.fire_key)).toEqual(['2026-03-12:in3', '2026-03-12:in4']);
  }, 300_000);

  it('une règle qui n’a rien à changer (l’étiquette est déjà là) pose quand même la marque : elle n’agira pas plus tard, sans exécution ni ligne de Journal', async () => {
    w = await setup(1);
    const id = w.items[0]!.id;
    await setDue(w.app, id, TODAY);
    await w.app.call('label.attach', { itemId: id, labelId: w.urgent });
    await addRule(w.app, w.projectId, 'Déjà là', dueRule({ kind: 'dueToday' }, [{ kind: 'label', mode: 'add', label: w.urgent }]));
    expect(await tour(w)).toEqual({ lines: [], wrote: true });
    expect(runsOf(w.app)).toEqual([]);
    expect(eventsOf(w.app, 'rules.%')).toEqual([eventsOf(w.app, 'rules.created')[0]]);
    expect(firedOf(w.app)).toHaveLength(1);
    await w.app.call('label.detach', { itemId: id, labelId: w.urgent });
    expect(await tour(w)).toEqual({ lines: [], wrote: false }); // la marque tient : pas de seconde action pour la même échéance
    expect(await labelsOf(w, id)).toEqual([]);
  }, 300_000);

  it('conditions : « n’est pas terminée » exclut une carte terminée ; une carte archivée, supprimée ou sans échéance n’est jamais touchée', async () => {
    w = await setup(4);
    const [open, done, archived, gone] = w.items.map((i) => i.id) as [string, string, string, string];
    for (const id of [open, done, archived, gone]) await setDue(w.app, id, '2026-03-01');
    await w.app.call('board.setDone', { itemId: done, done: true });
    await w.app.call('board.archiveCards', { projectId: w.projectId, viewKey: 'kanban', itemIds: [archived] });
    await w.app.call('items.delete', { id: gone, rev: (await w.app.call('items.get', { id: gone })).rev });
    await addRule(w.app, w.projectId, 'Retard', dueRule({ kind: 'overdue' }, [{ kind: 'label', mode: 'add', label: w.urgent }], [{ kind: 'notDone' }]));
    await tour(w);
    expect(firedOf(w.app).map((f) => f.card)).toEqual([open]);
    expect(await labelsOf(w, done)).toEqual([]);
    expect(await doneIds(w)).toEqual([done]);
  }, 300_000);

  it('une règle d’échéance ne change jamais l’échéance elle-même (ni le responsable, ni l’étape)', async () => {
    w = await setup(2);
    const [a, b] = w.items.map((i) => i.id) as [string, string];
    await setDue(w.app, a, '2026-03-01');
    await setDue(w.app, b, '2026-03-11');
    await addRule(w.app, w.projectId, 'Tout', dueRule({ kind: 'overdue' }, [{ kind: 'move', column: w.fait }, { kind: 'label', mode: 'add', label: w.urgent }, { kind: 'done', done: true }]));
    await addRule(w.app, w.projectId, 'Demain', dueRule({ kind: 'dueIn', days: 2 }, [{ kind: 'archive' }]));
    const before = await w.app.call('items.list', { projectId: w.projectId });
    await tour(w);
    const after = await w.app.call('items.list', { projectId: w.projectId });
    for (const i of after) {
      const o = before.find((x) => x.id === i.id)!;
      expect([i.fields.echeance, i.fields.responsable, i.state, i.phase, i.rev]).toEqual([o.fields.echeance, o.fields.responsable, o.state, o.phase, o.rev]);
    }
  }, 300_000);
});

describe('T12c : garde-fous du tour', () => {
  it('pause : dite, rien d’écrit ; une règle désactivée ou mise de côté n’agit pas', async () => {
    w = await setup(2);
    const [a, b] = w.items.map((i) => i.id) as [string, string];
    await setDue(w.app, a, TODAY);
    await setDue(w.app, b, TODAY);
    const r1 = await addRule(w.app, w.projectId, 'Une', dueRule({ kind: 'dueToday' }, [{ kind: 'label', mode: 'add', label: w.urgent }]));
    const r2 = await addRule(w.app, w.projectId, 'Deux', dueRule({ kind: 'dueToday' }, [{ kind: 'comment', text: 'x' }]), false as never);
    void r2;
    await w.app.call('automation.setPaused', { projectId: w.projectId, paused: true });
    const s = spy(w.app);
    const paused = await tour(w, { call: s.call });
    expect(paused).toEqual({ lines: ['Règles d’échéance non appliquées sur 2 cartes : les automatisations sont en pause.'], wrote: false });
    for (const m of ['rule.claimFired', 'rule.begin', 'label.attach']) expect(s.count(m), m).toBe(0);
    expect(firedOf(w.app)).toEqual([]);
    await w.app.call('automation.setPaused', { projectId: w.projectId, paused: false });
    await w.app.call('rule.update', { projectId: w.projectId, id: r1, enabled: false });
    expect(await tour(w)).toEqual({ lines: [], wrote: false });
    await w.app.call('rule.update', { projectId: w.projectId, id: r1, enabled: true });
    await w.app.call('rule.archive', { projectId: w.projectId, id: r1 });
    expect(await tour(w)).toEqual({ lines: [], wrote: false });
    expect(firedOf(w.app)).toEqual([]);
  }, 300_000);

  it('projet en lecture seule (clos, archivé, reçu) : dit, rien d’écrit', async () => {
    w = await setup(1);
    await setDue(w.app, w.items[0]!.id, TODAY);
    await addRule(w.app, w.projectId, 'Une', dueRule({ kind: 'dueToday' }, [{ kind: 'archive' }]));
    const s = spy(w.app);
    expect(await tour(w, { call: s.call, writable: false })).toEqual({ lines: ['Règles d’échéance non appliquées sur 1 carte : ce projet ne se modifie pas (clos, archivé, reçu en lecture seule ou rendu depuis ce poste).'], wrote: false });
    expect(s.count('rule.claimFired')).toBe(0);
  }, 300_000);

  it('plafond : le tour s’arrête, une seule ligne de plafond, les cartes restantes ne sont pas marquées (elles seront traitées à la prochaine ouverture)', async () => {
    w = await setup(5);
    for (const i of w.items) await setDue(w.app, i.id, TODAY);
    await w.app.call('rule.setCap', { projectId: w.projectId, maxPerHour: 10 });
    await addRule(w.app, w.projectId, 'Une', dueRule({ kind: 'dueToday' }, [{ kind: 'comment', text: 'a' }]));
    await addRule(w.app, w.projectId, 'Deux', dueRule({ kind: 'dueToday' }, [{ kind: 'comment', text: 'b' }]));
    await addRule(w.app, w.projectId, 'Trois', dueRule({ kind: 'dueToday' }, [{ kind: 'comment', text: 'c' }]));
    const r = await tour(w);
    expect(r.lines).toEqual(['Des règles d’échéance ont agi sur 10 cartes.', 'Plafond de règles atteint : les cartes restantes seront traitées à une prochaine ouverture de l’application.']);
    expect(runsOf(w.app).filter((x) => x.status === 'done')).toHaveLength(10);
    expect(firedOf(w.app)).toHaveLength(10);
    expect(eventsOf(w.app, 'rules.cap')).toHaveLength(1);
    expect(runsOf(w.app).filter((x) => x.status === 'skipped')).toHaveLength(1);
    // Une heure et une milliseconde plus tard, le tour du lendemain reprend où il s'était arrêté — la marque tient pour les dix premières.
    w.clock.t = T0 + 24 * 3_600_000;
    const next = await tour(w, { today: '2026-03-11' });
    expect(next.lines).toEqual([]); // plus aucune carte à échéance « aujourd'hui » le 11 : les marques du 10 ne changent rien
  }, 300_000);

  it('droits partiels : sans le droit d’archiver, la règle « archiver » ne tente rien (aucun appel refusé) ; avec les autres actions elle agit en partie', async () => {
    w = await setup(2);
    const [a, b] = w.items.map((i) => i.id) as [string, string];
    await setDue(w.app, a, TODAY);
    await setDue(w.app, b, TODAY);
    await addRule(w.app, w.projectId, 'Archive', dueRule({ kind: 'dueToday' }, [{ kind: 'archive' }]));
    const s = spy(w.app);
    const r = await tour(w, { call: s.call, ok: (m) => m !== 'board.archiveCards' });
    expect(r.lines).toEqual([`Règles d’échéance sans effet sur 2 cartes : vos droits ne le permettent pas.`]);
    expect(s.count('board.archiveCards')).toBe(0);
    expect(s.count('rule.claimFired')).toBe(0);
    expect(firedOf(w.app)).toEqual([]);
    await addRule(w.app, w.projectId, 'Deux gestes', dueRule({ kind: 'dueToday' }, [{ kind: 'archive' }, { kind: 'label', mode: 'add', label: w.urgent }]));
    const partial = await tour(w, { ok: (m) => m !== 'board.archiveCards' });
    expect(partial.lines).toContain('2 règles d’échéance n’ont agi qu’en partie.');
    expect(runsOf(w.app).map((x) => [x.status, x.reason])).toEqual([['partial', 'rights'], ['partial', 'rights']]);
  }, 300_000);

  it('sans le droit de lire ou de réclamer : rien n’est dit, rien n’est écrit, aucun appel', async () => {
    w = await setup(1);
    await setDue(w.app, w.items[0]!.id, TODAY);
    await addRule(w.app, w.projectId, 'Une', dueRule({ kind: 'dueToday' }, [{ kind: 'archive' }]));
    for (const refused of ['rule.list', 'items.list', 'board.get', 'rule.claimFired', 'rule.begin']) {
      const s = spy(w.app);
      expect(await tour(w, { call: s.call, ok: (m) => m !== refused }), refused).toEqual({ lines: [], wrote: false });
      expect(s.count('rule.claimFired') + s.count('board.archiveCards'), refused).toBe(0);
    }
    expect(firedOf(w.app)).toEqual([]);
  }, 300_000);

  it('un échec d’écriture au milieu : exécution partielle, la marque tient, le tour continue sur les autres cartes', async () => {
    w = await setup(2);
    const [a, b] = w.items.map((i) => i.id) as [string, string];
    await setDue(w.app, a, TODAY);
    await setDue(w.app, b, TODAY);
    await addRule(w.app, w.projectId, 'Une', dueRule({ kind: 'dueToday' }, [{ kind: 'label', mode: 'add', label: w.urgent }, { kind: 'comment', text: 'x' }]));
    const s = spy(w.app, (m, _p, n) => m === 'label.attach' && n === 1);
    const r = await tour(w, { call: s.call });
    expect(r.lines).toEqual(['Une règle d’échéance a agi sur 1 carte.', '1 règle d’échéance n’a agi qu’en partie.']);
    expect(runsOf(w.app).map((x) => x.status).sort()).toEqual(['done', 'partial']);
    expect(firedOf(w.app)).toHaveLength(2);
  }, 300_000);
});

describe('T12c : rule.claimFired au point', () => {
  const claim = (x: RulesWorld, p: Record<string, unknown>) => (x.app.call as (m: string, p: unknown) => Promise<any>)('rule.claimFired', { projectId: x.projectId, today: TODAY, fireKey: `${TODAY}:today`, ...p });
  const setupOne = async () => {
    w = await setup(2);
    const id = w.items[0]!.id;
    await setDue(w.app, id, TODAY);
    const rule = await addRule(w.app, w.projectId, 'Une', dueRule({ kind: 'dueToday' }, [{ kind: 'archive' }]));
    return { id, rule };
  };

  it('réclamer deux fois : la seconde est refusée (CONFLICT), une seule ligne de marque', async () => {
    const { id, rule } = await setupOne();
    expect(await claim(w!, { ruleId: rule, itemId: id })).toEqual({ ruleId: rule, itemId: id, fireKey: `${TODAY}:today` });
    await expect(claim(w!, { ruleId: rule, itemId: id })).rejects.toMatchObject({ code: 'CONFLICT' });
    expect(firedOf(w!.app)).toHaveLength(1);
    expect((await w!.app.call('rule.listFired', { projectId: w!.projectId })).fired).toEqual([{ ruleId: rule, itemId: id, fireKey: `${TODAY}:today` }]);
  }, 300_000);

  it('jour forgé ou impossible : refusé en entier, rien d’écrit', async () => {
    const { id, rule } = await setupOne();
    for (const today of ['9999-12-31', '2026-13-40', '2026-02-30', '2026-00-10', '../', '', '1999-01-01', ['2026-03-10'], { d: 1 }, null, 20260310, 'x'.repeat(10_000)])
      await expect(claim(w!, { ruleId: rule, itemId: id, today }), JSON.stringify(today)?.slice(0, 40)).rejects.toThrow();
    expect(firedOf(w!.app)).toEqual([]);
  }, 300_000);

  it('jour à plus d’un jour de l’horloge : refusé ; à un jour : accepté', async () => {
    const { id, rule } = await setupOne();
    await expect(claim(w!, { ruleId: rule, itemId: id, today: '2026-03-12', fireKey: '2026-03-10:today' })).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(claim(w!, { ruleId: rule, itemId: id, today: '2026-03-08', fireKey: '2026-03-10:today' })).rejects.toMatchObject({ code: 'VALIDATION' });
    expect(firedOf(w!.app)).toEqual([]);
    const soon = await addRule(w!.app, w!.projectId, 'Demain', dueRule({ kind: 'dueIn', days: 2 }, [{ kind: 'archive' }]));
    await expect(claim(w!, { ruleId: soon, itemId: id, today: '2026-03-09', fireKey: '2026-03-10:in2' })).resolves.toMatchObject({ fireKey: '2026-03-10:in2' });
  }, 300_000);

  it('marque forgée : forme hostile, autre échéance, autre seuil, autre déclencheur, carte sans échéance : refusées, rien d’écrit', async () => {
    const { id, rule } = await setupOne();
    const other = w!.items[1]!.id; // sans échéance
    for (const fireKey of ['', '../x', `${TODAY}:in0`, `${TODAY}:in31`, '2026-02-30:today', `${TODAY}:overdue`, `${TODAY}:in3`, '2026-03-11:today', `${TODAY}:today\n`, 'x'.repeat(10_000), ['a'], { k: 1 }, null])
      await expect(claim(w!, { ruleId: rule, itemId: id, fireKey }), JSON.stringify(fireKey)?.slice(0, 40)).rejects.toThrow();
    await expect(claim(w!, { ruleId: rule, itemId: other })).rejects.toMatchObject({ code: 'IMMUTABLE' });
    expect(firedOf(w!.app)).toEqual([]);
  }, 300_000);

  it('règle ou carte d’un autre projet, identifiant hostile : même réponse qu’un identifiant inexistant', async () => {
    const { id, rule } = await setupOne();
    const other = await w!.app.call('projects.create', { name: 'Autre', methodKey: 'essai.libre' }).catch(async () => w!.app.call('projects.create', { name: 'Autre', methodKey: 'builtin.blank' }));
    const foreign = (await w!.app.call('items.create', { projectId: other.id, typeKey: 'action', title: 'Étrangère', fields: { echeance: TODAY } }))!;
    const answer = async (p: Record<string, unknown>) => {
      try {
        await claim(w!, p);
        return 'ok';
      } catch (e) {
        const x = e as { code?: string; message?: string };
        return `${x.code}|${x.message}`;
      }
    };
    const missing = await answer({ ruleId: rule, itemId: '00000000-0000-4000-8000-0000000000ff' });
    expect(missing).toMatch(/^NOT_FOUND/);
    expect(await answer({ ruleId: rule, itemId: foreign.id })).toBe(missing);
    const missingRule = await answer({ ruleId: '00000000-0000-4000-8000-0000000000ee', itemId: id });
    expect(missingRule).toMatch(/^NOT_FOUND/);
    expect(await answer({ projectId: other.id, ruleId: rule, itemId: foreign.id })).toBe(missingRule);
    expect(firedOf(w!.app)).toEqual([]);
  }, 300_000);

  it('règle d’événement, désactivée, mise de côté, pause, projet clos : refusés', async () => {
    const { id, rule } = await setupOne();
    const event = await addRule(w!.app, w!.projectId, 'Événement', { when: { kind: 'done' }, only: [], then: [{ kind: 'archive' }] });
    await expect(claim(w!, { ruleId: event, itemId: id })).rejects.toMatchObject({ code: 'IMMUTABLE' });
    await w!.app.call('rule.update', { projectId: w!.projectId, id: rule, enabled: false });
    await expect(claim(w!, { ruleId: rule, itemId: id })).rejects.toMatchObject({ code: 'IMMUTABLE' });
    await w!.app.call('rule.update', { projectId: w!.projectId, id: rule, enabled: true });
    await w!.app.call('rule.archive', { projectId: w!.projectId, id: rule });
    await expect(claim(w!, { ruleId: rule, itemId: id })).rejects.toMatchObject({ code: 'IMMUTABLE' });
    await w!.app.call('rule.restore', { projectId: w!.projectId, id: rule });
    await w!.app.call('automation.setPaused', { projectId: w!.projectId, paused: true });
    await expect(claim(w!, { ruleId: rule, itemId: id })).rejects.toMatchObject({ code: 'IMMUTABLE' });
    await w!.app.call('automation.setPaused', { projectId: w!.projectId, paused: false });
    await w!.app.call('projects.close', { id: w!.projectId, rev: (await w!.app.call('projects.get', { id: w!.projectId })).project.rev, kind: 'approved', comment: 'Fin de l’essai' });
    await expect(claim(w!, { ruleId: rule, itemId: id })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(firedOf(w!.app)).toEqual([]);
  }, 300_000);

  it('une règle à corriger (colonne disparue) est inerte : le tour ne la voit pas, le serveur refuse la marque', async () => {
    w = await setup(1);
    const id = w.items[0]!.id;
    await setDue(w.app, id, TODAY);
    const col = (await w.app.call('board.createColumns', { projectId: w.projectId, viewKey: 'kanban', columns: [{ label: 'Éphémère', rank: '00000009V' }, { label: 'Dernière', rank: '00000010V' }] })).columns.find((c) => c.label === 'Éphémère')!;
    const rule = await addRule(w.app, w.projectId, 'Vers éphémère', dueRule({ kind: 'dueToday' }, [{ kind: 'move', column: col.id }]));
    await w.app.call('board.archiveColumn', { projectId: w.projectId, viewKey: 'kanban', id: col.id });
    expect((await w.app.call('rule.list', { projectId: w.projectId })).rules[0]!.problem).not.toBeNull();
    expect(await tour(w)).toEqual({ lines: [], wrote: false });
    await expect(claim(w, { ruleId: rule, itemId: id })).rejects.toMatchObject({ code: 'IMMUTABLE' });
  }, 300_000);
});
