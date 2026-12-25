/** D-603, corrections de la relecture d'ensemble : annuler un geste, éléments créés par un automatisme, sous-éléments annulés, case « Terminé ». */
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { FlowAction, FlowSpec } from '../../src/core/contracts/api/flows';
import type { ChangeNotice, Item } from '../../src/core/contracts/entities';
import { addDays, toIsoDate } from '../../src/core/domain/dates';
import { FLOW_CAP, flowRecipes } from '../../src/core/domain/flows';
import { flowsModule } from '../../src/backend/modules/flows';
import type { Atomic, CallFn } from '../../src/renderer/api/atomic';
import { changeStatus, changeValues, doneTarget, undoGesture } from '../../src/renderer/features/projects/tasks/task-gestures';
import { undoChange, writeDates, type GanttCall } from '../../src/renderer/features/projects/gantt/gantt-write';
import { undoMove } from '../../src/renderer/features/projects/views/move-undo';
import { FlowMemory, STATE_KEY, type Fired } from '../../src/backend/modules/flows/undo';
import { monde, nettoyer } from '../helpers/automatismes';
import { lotOf } from '../helpers/lot-ecran';

afterEach(nettoyer);

const today = toIsoDate(new Date());
const FINI = { kind: 'state', to: 'terminee' } as const;
const VERIFIER: FlowAction = { kind: 'create', typeKey: 'action', title: 'Vérifier : {titre}', days: null, samePerson: true, child: false };

async function ecran() {
  const m = await monde();
  const atomic = (await lotOf<CallFn>(m.app)) as never as Atomic<CallFn>;
  const def = (await m.app.call('projects.get', { id: m.p.id })).method.definition;
  const avis: ChangeNotice[] = [];
  m.app.onChange((n) => void avis.push(...n));
  const cocher = async (...items: Item[]) => {
    const r = await changeStatus(atomic, def, items, (i, options) => doneTarget(def, i, options, true));
    if ('waiting' in r) throw new Error('réponses demandées');
    return r;
  };
  const defaire = (r: { undo: Parameters<typeof undoGesture>[1] | null }) => undoGesture(atomic, r.undo!);
  const dits = (action: string) => avis.filter((n) => n.action === action).map((n) => n.entityId);
  return { ...m, atomic, def, cocher, defaire, dits };
}

describe('annuler un geste défait ce que les automatismes avaient fait à cause de lui', () => {
  it('liste : l’élément créé, le commentaire et le rappel partent ; recommencer n’en fait pas un double', async () => {
    const { app, regle, action, cocher, defaire, etat, titres } = await ecran();
    await regle({ when: FINI, then: [VERIFIER, { kind: 'comment', text: 'Fini' }, { kind: 'remind', text: '{titre}' }] }, 'Clore');
    const a = await action('Camion');
    const r = await cocher(a);
    expect(await titres()).toEqual(['Camion', 'Vérifier : Camion']);
    expect(await defaire(r)).toMatchObject({ restored: 1, skipped: [] });
    expect(await titres()).toEqual(['Camion']);
    expect((await app.call('comment.list', { itemId: a.id })).comments.filter((c) => !c.deletedAt)).toEqual([]);
    expect(await app.call('reminder.list')).toEqual([]);
    expect((await etat()).runs).toEqual([]);
    const undone = app.requireSession().db.all<{ data: string }>("SELECT data FROM events WHERE action = 'flows.undone'");
    expect(undone.map((e) => JSON.parse(e.data).Automatisme)).toEqual(['Clore']);
    await cocher((await app.call('items.get', { id: a.id })));
    expect(await titres()).toEqual(['Camion', 'Vérifier : Camion']);
  });

  it('dernier sous-élément : l’élément parent, terminé par l’automatisme, se rouvre avec lui', async () => {
    const { regle, action, cocher, defaire, lire, dits } = await ecran();
    await regle({ when: { kind: 'children' }, then: [{ kind: 'state', to: 'terminee' }] });
    const parent = await action('Stand');
    const [x, y] = [await action('Table', {}, { parentId: parent.id }), await action('Chaises', {}, { parentId: parent.id })];
    const r = await cocher(x, y);
    expect((await lire(parent.id)).state).toBe('terminee');
    expect(dits('flows.finished')).toEqual([parent.id]);
    await defaire(r);
    expect([(await lire(parent.id)).state, (await lire(x.id)).state, (await lire(y.id)).state]).toEqual([parent.state, x.state, y.state]);
    expect(dits('flows.reopened')).toEqual([parent.id]);
  });

  it('même élément emmené plus loin : il revient au statut de départ, sans avis pour l’écran qui lit déjà le statut rendu', async () => {
    const { app, regle, action, lire, atomic, def, defaire, dits } = await ecran();
    await regle({ when: { kind: 'state', to: 'en_cours' }, then: [{ kind: 'state', to: 'terminee' }, { kind: 'value', field: 'priorite', value: 'haute' }] });
    const a = await action('Relevé');
    const r = await changeStatus(atomic, def, [a], () => 'en_cours');
    if ('waiting' in r) throw new Error();
    expect(await lire(a.id)).toMatchObject({ state: 'terminee', fields: { priorite: 'haute' } });
    expect(dits('flows.finished')).toEqual([]);
    expect(await defaire(r)).toMatchObject({ restored: 1, skipped: [] });
    expect(await lire(a.id)).toMatchObject({ state: a.state, fields: a.fields });
    // Même chose depuis le tableau (D-605).
    const now = await lire(a.id);
    const moved = await app.call('items.transition', { id: a.id, rev: now.rev, to: 'en_cours' });
    const done = { viewKey: 'kanban', item: now, rawColumn: null, fromColumn: null, toColumn: null, rank: null, state: 'en_cours', changes: [] };
    expect(await undoMove(done, atomic)).toBe(false);
    expect(await undoMove({ ...done, landed: moved }, atomic)).toBe(true);
    expect(await lire(a.id)).toMatchObject({ state: a.state, fields: a.fields });
  });

  it('champ changé : la valeur mise par l’automatisme revient ; seule l’annulation du même champ y touche', async () => {
    const { regle, action, lire, atomic, def, defaire } = await ecran();
    await regle({ when: { kind: 'field', field: 'echeance' }, then: [{ kind: 'value', field: 'priorite', value: 'haute' }] });
    const a = await action('Plan', { priorite: 'basse' });
    const due = await changeValues(atomic, [a], () => ({ fields: { echeance: addDays(today, 5) } }), def);
    const who = await changeValues(atomic, [a], () => ({ fields: { responsable: 'Nadia Exemple' } }), def);
    expect((await lire(a.id)).fields.priorite).toBe('haute');
    await defaire(who);
    expect((await lire(a.id)).fields).toMatchObject({ priorite: 'haute', echeance: addDays(today, 5) });
    await defaire(due);
    expect((await lire(a.id)).fields).toEqual(a.fields);
  });

  it('un geste suivant sans automatisme s’annule seul, puis le premier avec ses effets', async () => {
    const { app, regle, action, lire, vers, titres } = await ecran();
    await regle({ when: { kind: 'state', to: 'en_cours' }, then: [VERIFIER] });
    const a = await action('Deux temps');
    const done = await vers(a.id, 'en_cours', 'terminee');
    const back = await app.call('items.undoTransition', { id: a.id, rev: done.rev });
    expect(await titres()).toEqual(['Deux temps', 'Vérifier : Deux temps']);
    await app.call('items.undoTransition', { id: a.id, rev: back.rev });
    expect(await titres()).toEqual(['Deux temps']);
    expect((await lire(a.id)).state).toBe(a.state);
  });

  it('ce qui a changé depuis reste, et l’écran le dit', async () => {
    const { app, regle, action, cocher, defaire, lire, titres, dits, etat } = await ecran();
    await regle({ when: FINI, then: [VERIFIER, { kind: 'comment', text: 'Fini' }] });
    const a = await action('Camion');
    const r = await cocher(a);
    const made = (await app.call('items.list', { projectId: a.projectId })).find((i) => i.id !== a.id)!;
    await app.call('items.update', { id: made.id, rev: made.rev, title: 'Appeler le loueur' });
    await defaire(r);
    expect(await titres()).toEqual(['Appeler le loueur', 'Camion']);
    expect((await lire(a.id)).state).toBe(a.state);
    expect(dits('flows.kept')).toEqual([a.id]);
    expect((await etat()).runs).toHaveLength(1);
  });

  it('tout ou rien : l’annulation coupée ne perd ni les effets, ni de quoi les défaire', async () => {
    const { app, regle, action, cocher, defaire, titres } = await ecran();
    await regle({ when: FINI, then: [VERIFIER] });
    const r = await cocher(await action('Camion'));
    const coupe = (await lotOf<CallFn>(app, { cut: true })) as never as Atomic<CallFn>;
    await expect(undoGesture(coupe, r.undo!)).rejects.toThrow('Coupure');
    expect(await titres()).toEqual(['Camion', 'Vérifier : Camion']);
    await defaire(r);
    expect(await titres()).toEqual(['Camion']);
  });

  it('annuler ne réveille aucun automatisme', async () => {
    const { regle, action, cocher, defaire, etat } = await ecran();
    const a = await action('Camion');
    const r = await cocher(a);
    await regle({ when: { kind: 'state', to: null }, then: [{ kind: 'comment', text: 'Statut changé' }] });
    await defaire(r);
    expect((await etat()).runs).toEqual([]);
  });
});

describe('annuler : jamais plus, jamais moins que le geste', () => {
  const PRIORITE: FlowAction = { kind: 'value', field: 'priorite', value: 'haute' };

  it('la valeur de départ revient, même quand le statut ou le champ de départ réveille un automatisme (liste, fiche, planning)', async () => {
    const { app, regle, action, lire, vers, cocher, defaire, etat } = await ecran();
    const a = await action('Mettre en ligne', { priorite: 'haute', echeance: addDays(today, 5) });
    const b = await action('Cartons');
    await vers(b.id, 'en_cours');
    await regle({ when: { kind: 'state', to: 'en_cours' }, then: [{ kind: 'date', field: 'echeance', days: 14 }] });
    await regle({ when: { kind: 'field', field: 'echeance' }, then: [{ kind: 'value', field: 'priorite', value: 'basse' }] });
    const start = await lire(b.id);
    await defaire(await cocher(start));
    expect(await lire(b.id)).toMatchObject({ state: 'en_cours', fields: start.fields });
    const call = ((method: never, params: never) => app.call(method, params)) as unknown as GanttCall;
    const dates = await writeDates(call, a, { echeance: addDays(today, 9) }, { echeance: addDays(today, 5) });
    expect((await lire(a.id)).fields.priorite).toBe('basse');
    if (!dates.ok) throw new Error(dates.why);
    expect(await undoChange(call, dates.value)).toMatchObject({ ok: true });
    expect((await lire(a.id)).fields).toEqual(a.fields);
    expect((await etat()).runs).toEqual([]);
  });

  it('fiche : plusieurs enregistrements du même champ annulés d’un coup défont ce que chacun avait réveillé', async () => {
    const { app, regle, action, lire, titres } = await ecran();
    await regle({ when: { kind: 'field', field: 'priorite' }, then: [VERIFIER] });
    const a = await action('Devis', { priorite: 'basse' });
    const ecrire = async (priorite: string, undo?: true) => app.call('items.update', { id: a.id, rev: (await lire(a.id)).rev, fields: { priorite }, ...(undo ? { undo } : {}) });
    await ecrire('normale');
    await ecrire('haute');
    expect(await titres()).toEqual(['Devis', 'Vérifier : Devis', 'Vérifier : Devis']);
    await ecrire('basse', true);
    expect(await titres()).toEqual(['Devis']);
  });

  it('un passage qui remplit un champ : le remettre ensuite ne défait pas un geste plus ancien sur ce champ', async () => {
    const { app } = await ecran();
    const memory = new FlowMemory(app.requireSession());
    const fired = (name: string): Fired[] => [{ run: name, flow: name, name, item: 'i', effects: [] }];
    const names = (f: Fired[]) => f.map((x) => x.name);
    memory.keep('i', { echeance: null }, fired('ancien'));
    memory.keep('i', { [STATE_KEY]: 'a_faire', echeance: '2027-01-01' }, fired('passage'));
    expect(names(memory.take('i', { fields: { echeance: '2027-01-01' } }))).toEqual([]);
    expect(names(memory.take('i', { state: 'a_faire' }))).toEqual(['passage']);
    expect(names(memory.take('i', { fields: { echeance: '2027-01-01' } }))).toEqual([]);
    expect(names(memory.take('i', { fields: { echeance: null } }))).toEqual(['ancien']);
    // D'un coup depuis le tableau : statut et champs reviennent ensemble.
    memory.keep('i', { echeance: null }, fired('ancien'));
    memory.keep('i', { [STATE_KEY]: 'a_faire', echeance: '2027-01-01' }, fired('passage'));
    expect(names(memory.take('i', null))).toEqual(['passage']);
    expect(names(memory.take('i', { fields: { echeance: null } }))).toEqual(['ancien']);
  });

  it('équipe : sans le droit de supprimer, l’élément créé reste et l’annulation passe quand même', async () => {
    const { app, regle, action, cocher, defaire, lire, titres, dits } = await ecran();
    await regle({ when: FINI, then: [VERIFIER, PRIORITE] });
    const a = await action('Camion');
    const r = await cocher(a);
    const session = app.requireSession() as unknown as { teamRightsOf: unknown };
    session.teamRightsOf = () => ({ owner: false, rights: { pilotage: 'edit', taches: 'edit', risques: 'edit', decisions: 'edit', budget: 'edit', temps: 'edit', reunions: 'edit', documents: 'edit', autres: 'edit' } });
    await defaire(r);
    expect(await lire(a.id)).toMatchObject({ state: a.state, fields: a.fields });
    expect(await titres()).toEqual(['Camion', 'Vérifier : Camion']);
    expect(dits('flows.kept')).toEqual([a.id]);
  });

  it.each(['commentaire', 'sous-élément', 'lien', 'temps passé'])('l’élément créé reste dès qu’il porte un travail fait depuis : %s', async (quoi) => {
    const { app, p, regle, action, cocher, defaire, titres, dits } = await ecran();
    await regle({ when: FINI, then: [VERIFIER] });
    const a = await action('Camion');
    const r = await cocher(a);
    const made = (await app.call('items.list', { projectId: p.id })).find((i) => i.id !== a.id)!;
    if (quoi === 'commentaire') await app.call('comment.add', { itemId: made.id, text: 'Vu avec le loueur' });
    else if (quoi === 'lien') await app.call('links.create', { projectId: p.id, fromId: a.id, toId: made.id, kind: 'relates_to' });
    else if (quoi === 'temps passé') {
      const s = app.requireSession();
      const cols = ['project_id', 'item_id', 'person_id', 'day', 'quantity', 'unit', 'updated_at', 'updated_by'];
      s.tx(() => s.db.run(`INSERT INTO timesheets_entries (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`, p.id, made.id, 'x', today, 1, 'day', s.now(), 'Essai'));
    } else await action('Appeler', {}, { parentId: made.id });
    await defaire(r);
    expect(await titres()).toContain('Vérifier : Camion');
    expect(dits('flows.kept')).toEqual([a.id]);
    // Rien n'est revenu : le Journal ne dit pas le contraire.
    expect(app.requireSession().db.all("SELECT 1 FROM events WHERE action = 'flows.undone'")).toEqual([]);
  });

  it('commentaire : c’est le sien qui part, même avec un commentaire daté plus tard par une autre horloge', async () => {
    const { app, regle, action, cocher, defaire } = await ecran();
    await regle({ when: FINI, then: [{ kind: 'comment', text: 'Fini' }] });
    const a = await action('Camion');
    await app.call('comment.add', { itemId: a.id, text: 'À garder' });
    app.requireSession().tx(() => app.requireSession().db.run("UPDATE card_comments SET id = 'zz' || id WHERE item_id = ?", a.id));
    await defaire(await cocher(a));
    expect((await app.call('comment.list', { itemId: a.id })).comments.filter((c) => !c.deletedAt).map((c) => c.text)).toEqual(['À garder']);
  });

  it('rappel reporté par la personne : il reste', async () => {
    const { app, regle, action, cocher, defaire, dits } = await ecran();
    await regle({ when: FINI, then: [{ kind: 'remind', text: '{titre}' }] });
    const a = await action('Camion');
    const r = await cocher(a);
    const [rappel] = await app.call('reminder.list');
    await app.call('reminder.update', { id: rappel!.id, rev: rappel!.rev, note: 'Rappeler le loueur' });
    await defaire(r);
    expect((await app.call('reminder.list')).map((x) => x.note)).toEqual(['Rappeler le loueur']);
    expect(dits('flows.kept')).toEqual([a.id]);
  });

  it('onze minutes après, le statut mis par l’automatisme revient encore', async () => {
    const { app, regle, action, lire } = await ecran();
    await regle({ when: { kind: 'field', field: 'priorite' }, then: [{ kind: 'state', to: 'en_cours' }] });
    const a = await action('Devis', { priorite: 'basse' });
    const b = await app.call('items.update', { id: a.id, rev: a.rev, fields: { priorite: 'haute' } });
    expect(b.state).toBe('en_cours');
    const s = app.requireSession();
    const later = new Date(Date.now() + 11 * 60_000).toISOString();
    const now = vi.spyOn(s, 'now').mockReturnValue(later);
    await app.call('items.update', { id: a.id, rev: b.rev, fields: { priorite: 'basse' }, undo: true });
    now.mockRestore();
    expect(await lire(a.id)).toMatchObject({ state: a.state, fields: a.fields });
  });

  it('élément parent effacé de la corbeille entre-temps : le geste s’annule quand même', async () => {
    const { app, regle, action, cocher, defaire, lire } = await ecran();
    await regle({ when: { kind: 'children' }, then: [{ kind: 'state', to: 'terminee' }] });
    const parent = await action('Lot');
    const x = await action('Un', {}, { parentId: parent.id });
    const r = await cocher(x);
    const s = app.requireSession();
    const get = s.db.get.bind(s.db);
    // Effacé : plus aucune ligne ne le montre.
    const find = s.items.get.bind(s.items);
    vi.spyOn(s.items, 'get').mockImplementation((id) => find(id === parent.id ? 'efface' : id));
    vi.spyOn(s.db, 'get').mockImplementation(((sql: string, ...p: never[]) => get(sql, ...((sql.includes('FROM items WHERE id = ?') && String(p[0]) === parent.id ? ['efface'] : p) as never[]))) as never);
    await defaire(r);
    vi.restoreAllMocks();
    expect((await lire(x.id)).state).toBe(x.state);
  });

  it('deux champs remis d’un coup : les deux gestes sont défaits', async () => {
    const { app, regle, action, lire, titres } = await ecran();
    await regle({ when: { kind: 'field', field: 'priorite' }, then: [{ ...VERIFIER, title: 'P' }] });
    await regle({ when: { kind: 'field', field: 'echeance' }, then: [{ ...VERIFIER, title: 'E' }] });
    const a = await action('Devis', { priorite: 'basse' });
    for (const fields of [{ priorite: 'haute' }, { echeance: today }] as Record<string, string>[]) await app.call('items.update', { id: a.id, rev: (await lire(a.id)).rev, fields });
    expect(await titres()).toEqual(['Devis', 'E', 'P']);
    await app.call('items.update', { id: a.id, rev: (await lire(a.id)).rev, fields: { priorite: 'basse', echeance: null }, undo: true });
    expect(await titres()).toEqual(['Devis']);
  });

  it('deux gestes annulés l’un après l’autre depuis la liste ramènent au départ, effets compris', async () => {
    const { p, app, regle, action, lire, atomic, def, defaire, etat } = await ecran();
    await regle({ when: { kind: 'state', to: 'en_cours' }, then: [{ kind: 'state', to: 'terminee' }] });
    const a = await action('Relevé');
    const vers = async (to: string) => {
      const r = await changeStatus(atomic, def, [await lire(a.id)], () => to);
      if ('waiting' in r) throw new Error();
      return r;
    };
    const un = await vers('en_cours');
    expect((await lire(a.id)).state).toBe('terminee');
    const { id, rev } = (await etat()).flows[0]!;
    await app.call('flow.setEnabled', { projectId: p.id, id, rev, enabled: false });
    const deux = await vers('en_cours');
    await defaire(deux);
    expect((await lire(a.id)).state).toBe('terminee');
    expect(await defaire(un)).toMatchObject({ restored: 1, skipped: [] });
    expect((await lire(a.id)).state).toBe(a.state);
  });

  it('tableau groupé : un automatisme a changé la valeur du groupe, l’annulation la remet quand même', async () => {
    const { app, regle, action, lire, atomic } = await ecran();
    await regle({ when: { kind: 'field', field: 'priorite' }, then: [{ kind: 'value', field: 'priorite', value: 'haute' }] });
    const a = await action('Carte', { priorite: 'basse' });
    const landed = await app.call('items.update', { id: a.id, rev: a.rev, fields: { priorite: 'normale' } });
    expect(landed.fields.priorite).toBe('haute');
    const move = { viewKey: 'kanban', item: a, rawColumn: null, fromColumn: null, toColumn: null, rank: null, state: null, changes: [{ fields: { priorite: 'normale' } }], landed };
    expect(await undoMove(move, atomic)).toBe(true);
    expect((await lire(a.id)).fields).toEqual(a.fields);
  });
});

describe('sous-éléments créés par l’automatisme', () => {
  it('« quand tous sont terminés, créer un sous-élément » : terminer celui-ci n’en crée pas un autre', async () => {
    const { p, app, regle, action, vers, titres } = await ecran();
    await regle({ when: { kind: 'children' }, then: [{ ...VERIFIER, title: 'Relire', child: true }] });
    const parent = await action('Lot');
    await vers((await action('Un', {}, { parentId: parent.id })).id, 'en_cours', 'terminee');
    const made = (await app.call('items.list', { projectId: p.id })).find((i) => i.title === 'Relire')!;
    await vers(made.id, 'en_cours', 'terminee');
    expect(await titres()).toEqual(['Lot', 'Relire', 'Un']);
  });

  it('une case « Terminé » restée d’une ancienne méthode ne compte pas pour un type qui a des statuts', async () => {
    const { p, app, regle, action, vers, lire } = await ecran();
    await regle({ when: { kind: 'children' }, then: [{ kind: 'state', to: 'terminee' }] });
    const parent = await action('Lot');
    const [x, y] = [await action('Un', {}, { parentId: parent.id }), await action('Deux', {}, { parentId: parent.id })];
    const s = app.requireSession();
    const cols = s.db.all<{ name: string }>('PRAGMA table_info(board_done)').map((c) => c.name);
    const cocherEnBase = (id: string) => s.tx(() => s.db.run(`INSERT INTO board_done (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`, ...cols.map((c) => (c === 'item_id' ? id : c === 'project_id' ? p.id : c.endsWith('_at') ? s.now() : 'Essai'))));
    cocherEnBase(y.id);
    await vers(x.id, 'en_cours', 'terminee');
    expect((await lire(parent.id)).state).toBe(parent.state);
    cocherEnBase(parent.id);
    await vers(y.id, 'en_cours', 'terminee');
    expect((await lire(parent.id)).state).toBe('terminee');
  });
});

describe('un automatisme qui crée n’agit pas sur ce qui vient de lui', () => {
  it('modèle « Créer une vérification » : la terminer clôt le sujet', async () => {
    const { p, app, action, vers, titres, def } = await ecran();
    const recette = flowRecipes(def).find((r) => r.key === 'follow-up')!;
    await app.call('flow.save', { projectId: p.id, name: recette.label, spec: recette.spec });
    const a = await action('Camion');
    await vers(a.id, 'en_cours', 'terminee');
    const made = (await app.call('items.list', { projectId: p.id })).find((i) => i.id !== a.id)!;
    await vers(made.id, 'en_cours', 'terminee');
    expect(await titres()).toEqual(['Camion', 'Vérifier : Camion']);
  });

  it('deux automatismes qui se répondent : chacun agit une fois sur la suite', async () => {
    const { p, app, regle, action, vers, titres } = await ecran();
    await regle({ when: FINI, then: [{ ...VERIFIER, title: 'Un' }] }, 'Un');
    await regle({ when: FINI, then: [{ ...VERIFIER, title: 'Deux' }] }, 'Deux');
    await vers((await action('Départ')).id, 'en_cours', 'terminee');
    for (let tour = 0; tour < 6; tour += 1) for (const i of await app.call('items.list', { projectId: p.id })) if (i.state === 'a_faire') await vers(i.id, 'en_cours', 'terminee');
    // Départ donne Un et Deux ; Un donne un Deux, Deux donne un Un ; puis plus rien.
    expect(await titres()).toEqual(['Deux', 'Deux', 'Départ', 'Un', 'Un']);
  });

  it('une suite voulue reste possible : ce qu’un automatisme crée en réveille un autre', async () => {
    const { regle, action, vers, titres, p, app } = await ecran();
    await regle({ when: FINI, only: [{ kind: 'filled', is: true, field: 'echeance' }], then: [{ ...VERIFIER, title: 'Contrôler' }] });
    await regle({ when: FINI, only: [{ kind: 'filled', is: false, field: 'echeance' }], then: [{ ...VERIFIER, title: 'Archiver' }] });
    await vers((await action('Livrer', { echeance: addDays(today, 3) })).id, 'en_cours', 'terminee');
    const made = (await app.call('items.list', { projectId: p.id })).find((i) => i.title === 'Contrôler')!;
    await vers(made.id, 'en_cours', 'terminee');
    expect(await titres()).toEqual(['Archiver', 'Contrôler', 'Livrer']);
  });
});

describe('« tous ses sous-éléments sont terminés »', () => {
  const parentFini: Pick<FlowSpec, 'when' | 'then'> = { when: { kind: 'children' }, then: [{ kind: 'state', to: 'terminee' }] };
  it('tous annulés : rien n’a été fait, le parent reste ouvert', async () => {
    const { regle, action, vers, lire } = await ecran();
    await regle(parentFini);
    const parent = await action('Garde-meuble');
    await vers((await action('Comparer', {}, { parentId: parent.id })).id, 'annulee');
    expect((await lire(parent.id)).state).toBe(parent.state);
    // Un annulé et un terminé : le travail est fait.
    await vers((await action('Louer', {}, { parentId: parent.id })).id, 'en_cours', 'terminee');
    expect((await lire(parent.id)).state).toBe('terminee');
  });

  it('une seule fois : passer un sous-élément de terminé à annulé ne recommence rien', async () => {
    const { regle, action, etat, app } = await ecran();
    await regle({ when: { kind: 'children' }, then: [{ kind: 'comment', text: 'Tout est fini' }] });
    const parent = await action('Lot');
    const [x, y] = [await action('Un', {}, { parentId: parent.id }), await action('Deux', {}, { parentId: parent.id })];
    const s = app.requireSession();
    const to = (id: string, state: string) => s.items.transition({ id, rev: s.items.get(id).rev, to: state });
    for (const i of [x, y]) for (const e of ['en_cours', 'terminee']) to(i.id, e);
    expect((await etat()).runs).toHaveLength(1);
    // La méthode n'a pas de passage direct de terminée à annulée : une autre pourrait en avoir un.
    s.tx(() => {
      s.db.run("UPDATE items SET state = 'annulee' WHERE id = ?", y.id);
      flowsModule.afterItemTransition!(s, { item: s.items.get(y.id), before: { ...s.items.get(y.id), state: 'terminee' }, from: 'terminee', to: 'annulee' });
    });
    expect((await etat()).runs).toHaveLength(1);
  });
});

describe('limite de l’heure', () => {
  it('pendant un geste, chaque élément laissé de côté est signalé à l’écran', async () => {
    const { regle, action, cocher, dits } = await ecran();
    const items: Item[] = [];
    for (let i = 0; i < FLOW_CAP + 3; i += 1) items.push(await action(`Action ${i}`));
    await regle({ when: FINI, then: [{ kind: 'value', field: 'priorite', value: 'haute' }] });
    await cocher(...items);
    expect(dits('flows.capped')).toEqual(items.slice(FLOW_CAP).map((i) => i.id));
  });
});

describe('tableau sans statuts : la case « Terminé »', () => {
  async function libre() {
    const m = await monde('builtin.board');
    const type = (await m.app.call('projects.get', { id: m.p.id })).method.definition.objectTypes[0]!.key;
    const carte = (title: string, more: object = {}, fields: Record<string, unknown> = {}) => m.app.call('items.create', { projectId: m.p.id, typeKey: type, title, fields, ...more } as never);
    const cocher = (id: string, done = true) => m.app.call('board.setDone', { itemId: id, done });
    return { ...m, type, carte, cocher };
  }
  it('cocher la dernière sous-carte réveille « tous ses sous-éléments sont terminés », une seule fois', async () => {
    const { regle, carte, cocher, type, etat } = await libre();
    await regle({ typeKey: type, when: { kind: 'children' }, then: [{ kind: 'remind', text: 'Fini : {titre}' }] });
    const parent = await carte('Parent');
    const [x, y] = [await carte('Un', { parentId: parent.id }), await carte('Deux', { parentId: parent.id })];
    await cocher(x.id);
    expect((await etat()).runs).toEqual([]);
    await cocher(y.id);
    expect((await etat()).runs.map((r) => [r.itemTitle, r.status])).toEqual([['Parent', 'done']]);
    await cocher(y.id, false);
    expect((await etat()).runs).toHaveLength(1);
  });
  it('une carte terminée ne déclenche plus rien à son échéance, et un rappel lié à sa date est refusé comme pour une action terminée', async () => {
    const { app, regle, carte, cocher, type, etat } = await libre();
    const a = await carte('Finie', {}, { echeance: addDays(today, 1) });
    await app.call('reminder.create', { itemId: a.id, note: '', when: { kind: 'due', daysBefore: 0, time: '09:00' } });
    await cocher(a.id);
    await regle({ typeKey: type, when: { kind: 'due', days: -3 }, then: [{ kind: 'remind', text: '{titre}' }] });
    expect(await app.call('flow.runDue', {})).toEqual({ done: 0, failed: 0, waiting: false });
    expect((await etat()).runs).toEqual([]);
    expect(await app.call('reminder.list')).toMatchObject([{ at: null, waiting: 'done' }]);
    await expect(app.call('reminder.create', { itemId: a.id, note: '', when: { kind: 'due', daysBefore: 1, time: '09:00' } })).rejects.toThrow('terminé');
  });
});
