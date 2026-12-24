/** D-603, corrections de la relecture d'ensemble : annuler un geste, éléments créés par un automatisme, sous-éléments annulés, case « Terminé ». */
import { afterEach, describe, expect, it } from 'vitest';
import type { FlowAction, FlowSpec } from '../../src/core/contracts/api/flows';
import type { ChangeNotice, Item } from '../../src/core/contracts/entities';
import { addDays, toIsoDate } from '../../src/core/domain/dates';
import { FLOW_CAP, flowRecipes } from '../../src/core/domain/flows';
import { flowsModule } from '../../src/backend/modules/flows';
import type { Atomic, CallFn } from '../../src/renderer/api/atomic';
import { changeStatus, changeValues, doneTarget, undoGesture } from '../../src/renderer/features/projects/tasks/task-gestures';
import { undoMove } from '../../src/renderer/features/projects/views/move-undo';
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
    expect(await undoMove({ ...done, landed: moved.state }, atomic)).toBe(true);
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
      flowsModule.afterItemTransition!(s, { item: s.items.get(y.id), from: 'terminee', to: 'annulee' });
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
