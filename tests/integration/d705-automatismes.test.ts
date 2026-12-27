/** D-705 à D-707 sur l'API réelle : heure fixe, « sinon », message préparé, annulation. L'horloge est fixée ; tout se dit à l'heure du poste. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { FlowSpec } from '../../src/core/contracts/api/flows';
import { FLOW_CAP } from '../../src/core/domain/flows';
import { monde, nettoyer } from '../helpers/automatismes';

/** Le 4 janvier 2027 est un lundi. */
const le = (jour: number, heure: number, minute = 0) => vi.setSystemTime(new Date(2027, 0, jour, heure, minute));
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  le(1, 10);
});
afterEach(() => {
  vi.useRealTimers();
  nettoyer();
});

const LUNDI = (each: boolean): FlowSpec['when'] => ({ kind: 'schedule', every: { unit: 'week', days: [0] }, at: '09:00', each });
const MESSAGE = { kind: 'message', subject: 'Point du {date}', body: 'Bonjour,\n{{retards}}' } as const;
const RIEN = { done: 0, failed: 0, waiting: false };
type Monde = Awaited<ReturnType<typeof monde>>;
const passer = (m: Monde) => m.app.call('flow.runDue');
const messages = (m: Monde, includeArchived = false) => m.app.call('communications.list', { projectId: m.p.id, includeArchived });
const commentaires = async (m: Monde, itemId: string) => (await m.app.call('comment.list', { itemId })).comments.map((c) => c.text);

describe('une fois pour le projet', () => {
  it('agit à l’heure dite, une fois, et jamais pour un moment d’avant son réglage', async () => {
    const m = await monde();
    const s = await m.regle({ when: LUNDI(false), then: [MESSAGE, { kind: 'create', typeKey: 'action', title: 'Préparer le point du {date}', days: null, samePerson: false, child: false }] }, 'Point du lundi');
    expect(s.flows[0]).toMatchObject({ next: '2027-01-04T09:00', problem: null });
    expect(await passer(m)).toEqual({ ...RIEN, next: '2027-01-04T09:00' });
    le(4, 8, 59);
    expect(await passer(m)).toMatchObject(RIEN);
    le(4, 9);
    expect(await passer(m)).toEqual({ ...RIEN, done: 1, next: '2027-01-11T09:00' });
    expect(await passer(m)).toMatchObject(RIEN);
    expect(await m.titres()).toEqual(['Préparer le point du 04/01/2027']);
    // Le message attend dans « Communications » : objet rempli, valeurs du projet laissées à l'écran, rien d'envoyé.
    expect(await messages(m)).toMatchObject([{ title: 'Point du lundi · 04/01/2027', subject: 'Point du 04/01/2027', body: MESSAGE.body, archived: false }]);
    expect((await m.etat()).runs).toMatchObject([{ itemId: null, status: 'done', flowName: 'Point du lundi' }]);
  });

  it('application fermée trois semaines : une seule fois à l’ouverture', async () => {
    const m = await monde();
    await m.regle({ when: LUNDI(false), then: [{ kind: 'remind', text: 'Point' }] });
    le(27, 15);
    expect(await passer(m)).toMatchObject({ done: 1, next: '2027-02-01T09:00' });
    expect(await passer(m)).toMatchObject(RIEN);
    expect(m.app.requireSession().db.all('SELECT at FROM flow_times')).toEqual([{ at: '2027-01-25T09:00' }]);
    expect((await m.app.call('reminder.list', {} as never) as { note: string }[]).map((r) => r.note)).toEqual(['Refonte : Point']);
  });

  it('un échec est dit, défait en entier, et ne revient pas avant le moment suivant', async () => {
    const m = await monde();
    await m.regle({ when: LUNDI(false), then: [MESSAGE, { kind: 'create', typeKey: 'action', title: 'Suite', days: null, samePerson: false, child: false }] });
    m.app.requireSession().db.exec("CREATE TEMP TRIGGER casse BEFORE INSERT ON items BEGIN SELECT RAISE(ABORT, 'cassé'); END");
    le(4, 9);
    expect(await passer(m)).toMatchObject({ done: 0, failed: 1 });
    expect(await passer(m)).toMatchObject(RIEN);
    expect(await messages(m)).toEqual([]);
    expect((await m.etat()).runs).toMatchObject([{ itemId: null, status: 'failed', detail: expect.stringContaining('erreur') }]);
    m.app.requireSession().db.exec('DROP TRIGGER casse');
    le(11, 9);
    expect(await passer(m)).toMatchObject({ done: 1, failed: 0 });
  });

  it('horloge reculée : un moment plus ancien ne se fait pas après le dernier ; refusé à la validation : dit une fois', async () => {
    const m = await monde();
    await m.regle({ when: { kind: 'schedule', every: { unit: 'week', days: [0, 1, 2, 3, 4, 5, 6] }, at: '09:00', each: false }, then: [{ kind: 'remind', text: 'Point' }] });
    le(10, 9, 30);
    expect(await passer(m)).toMatchObject({ done: 1 });
    le(10, 8, 30);
    expect(await passer(m)).toMatchObject(RIEN);
    le(11, 9);
    const s = m.app.requireSession();
    const tx = s.tx.bind(s);
    let coupe = true;
    vi.spyOn(s, 'tx').mockImplementation(((run: () => unknown) => tx(() => {
      const r = run();
      if (coupe && r === 'done') { coupe = false; throw new Error('refusé'); }
      return r;
    })) as never);
    expect(await passer(m)).toMatchObject({ done: 0, failed: 1 });
    vi.restoreAllMocks();
    expect(await passer(m)).toMatchObject(RIEN);
    expect((await m.etat()).runs.map((r) => r.status)).toEqual(['failed', 'done']);
  });

  it('nouvel horaire, arrêt puis remise en service : rien n’est rattrapé', async () => {
    const m = await monde();
    const s = await m.regle({ when: LUNDI(false), then: [{ kind: 'remind', text: 'Point' }] });
    le(4, 10);
    const f = s.flows[0]!;
    await m.app.call('flow.save', { projectId: m.p.id, id: f.id, rev: f.rev, name: 'x', spec: { ...f.spec!, when: { kind: 'schedule', every: { unit: 'week', days: [0] }, at: '09:30', each: false } } });
    expect(await passer(m)).toMatchObject({ ...RIEN, next: '2027-01-11T09:30' });
    await m.app.call('flow.setEnabled', { projectId: m.p.id, id: f.id, rev: 2, enabled: false });
    le(12, 10);
    expect(await passer(m)).toEqual(RIEN);
    await m.app.call('flow.setEnabled', { projectId: m.p.id, id: f.id, rev: 3, enabled: true });
    expect(await passer(m)).toMatchObject(RIEN);
  });

  it('supprimé depuis plus d’une heure : ses moments partent avec lui', async () => {
    const m = await monde();
    const s = await m.regle({ when: LUNDI(false), then: [{ kind: 'remind', text: 'Point' }] });
    le(4, 9);
    await passer(m);
    await m.app.call('flow.remove', { projectId: m.p.id, id: s.flows[0]!.id, rev: 1 });
    le(4, 11);
    const autre = await m.regle({ when: LUNDI(false), then: [{ kind: 'remind', text: 'Autre' }] });
    await m.app.call('flow.remove', { projectId: m.p.id, id: autre.flows[0]!.id, rev: 1 });
    expect(m.app.requireSession().db.all('SELECT * FROM flow_times')).toEqual([]);
  });
});

describe('pour chaque élément ouvert', () => {
  it('en retard ou non : « alors » ou « sinon » ; ni les clos, ni ceux créés après l’heure', async () => {
    const m = await monde();
    const tard = await m.action('En retard', { echeance: '2026-12-30' });
    const bien = await m.action('À l’heure', { echeance: '2027-03-01' });
    const fini = await m.action('Finie', { echeance: '2026-12-30' });
    await m.vers(fini.id, 'en_cours', 'terminee');
    await m.regle({ when: LUNDI(true), only: [{ kind: 'late', is: true }], then: [{ kind: 'comment', text: 'En retard le {date}' }], otherwise: [{ kind: 'comment', text: 'Tout va bien' }] });
    le(4, 9, 30);
    const neuf = await m.action('Neuve');
    expect(await passer(m)).toMatchObject({ done: 2, failed: 0 });
    expect(await passer(m)).toMatchObject(RIEN);
    expect(await commentaires(m, tard.id)).toEqual(['En retard le 04/01/2027']);
    expect(await commentaires(m, bien.id)).toEqual(['Tout va bien']);
    expect([await commentaires(m, fini.id), await commentaires(m, neuf.id)]).toEqual([[], []]);
    expect(m.app.requireSession().db.all('SELECT * FROM flow_due')).toEqual([]);
    le(11, 9);
    expect(await passer(m)).toMatchObject({ done: 3 });
  });

  it('au-delà du plafond, il reprend une heure après là où il s’est arrêté', async () => {
    const m = await monde();
    for (let i = 0; i < FLOW_CAP + 5; i += 1) await m.action(`Action ${i}`);
    await m.regle({ when: LUNDI(true), then: [{ kind: 'comment', text: 'Lundi' }] });
    await m.regle({ when: { ...LUNDI(false), at: '09:05' } as FlowSpec['when'], then: [MESSAGE] });
    le(4, 9);
    expect(await passer(m)).toMatchObject({ done: FLOW_CAP });
    expect(await passer(m)).toMatchObject(RIEN);
    // Le plafond d'un automatisme ne retarde pas celui du projet.
    le(4, 9, 5);
    expect(await passer(m)).toMatchObject({ done: 1, next: '2027-01-11T09:00' });
    le(4, 10, 1);
    expect(await passer(m)).toMatchObject({ done: 5 });
    le(4, 11, 2);
    expect(await passer(m)).toMatchObject(RIEN);
    expect(m.app.requireSession().db.get('SELECT COUNT(*) AS n FROM card_comments')).toEqual({ n: FLOW_CAP + 5 });
  });

  it('créer une suite chaque lundi ne fait pas boule de neige', async () => {
    const m = await monde();
    await m.action('Départ');
    await m.regle({ when: LUNDI(true), then: [{ kind: 'create', typeKey: 'action', title: 'Suite de {titre}', days: null, samePerson: true, child: false }] });
    for (const jour of [4, 11, 18]) {
      le(jour, 9);
      expect(await passer(m)).toMatchObject({ done: 1 });
    }
    expect(await m.titres()).toEqual(['Départ', 'Suite de Départ', 'Suite de Départ', 'Suite de Départ']);
  });
});

describe('après un geste', () => {
  it('« sinon » ajouté à une échéance ne reprend pas les échéances déjà passées', async () => {
    const m = await monde();
    await m.action('Passée', { echeance: '2027-01-05' });
    const spec: FlowSpec = { typeKey: 'action', when: { kind: 'due', days: 1 }, only: [{ kind: 'filled', is: true, field: 'responsable' }], then: [{ kind: 'comment', text: 'x' }] };
    const f = (await m.regle(spec)).flows[0]!;
    le(20, 9);
    expect(await passer(m)).toEqual(RIEN);
    const venir = await m.action('À venir', { echeance: '2027-01-21' });
    await m.app.call('flow.save', { projectId: m.p.id, id: f.id, rev: f.rev, name: 'x', spec: { ...spec, otherwise: [{ kind: 'comment', text: 'Personne' }] } });
    expect(await passer(m)).toEqual(RIEN);
    le(22, 9);
    expect(await passer(m)).toEqual({ ...RIEN, done: 1 });
    expect(await commentaires(m, venir.id)).toEqual(['Personne']);
  });

  it('« sinon » agit quand une condition manque, et cite une personne suivie à son renommage', async () => {
    const m = await monde();
    await m.regle({ when: { kind: 'created' }, only: [{ kind: 'filled', is: true, field: 'responsable' }], then: [{ kind: 'comment', text: 'Confiée' }], otherwise: [{ kind: 'person', field: 'responsable', name: 'Nadia Exemple' }] });
    const seule = await m.action('Seule');
    expect((await m.lire(seule.id)).fields.responsable).toBe('Nadia Exemple');
    const nadia = (await m.app.call('people.list')).people.find((x) => x.name === 'Nadia Exemple')!;
    await m.app.call('people.rename', { id: nadia.id, name: 'Nadia Modèle' });
    expect((await m.etat()).flows[0]!.spec!.otherwise).toEqual([{ kind: 'person', field: 'responsable', name: 'Nadia Modèle' }]);
  });

  it('message d’un élément : un titre ne peut pas y appeler une valeur du projet ; annuler le geste l’archive, sauf s’il a servi', async () => {
    const m = await monde();
    await m.regle({ when: { kind: 'state', to: 'en_cours' }, then: [{ kind: 'message', subject: '{référence} démarre', body: '{titre}, avant le {échéance}' }] }, 'Annoncer');
    const it = await m.action('Lire {{{budget}}', { echeance: '2027-02-01' });
    const lance = async () => {
      const cur = await m.lire(it.id);
      return m.app.call('items.transition', { id: it.id, rev: cur.rev, to: 'en_cours' });
    };
    const annule = async () => m.app.call('items.undoTransition', { id: it.id, rev: (await m.lire(it.id)).rev });
    await lance();
    const [un] = await messages(m);
    expect(un).toMatchObject({ title: `Annoncer · ${it.ref} · 01/01/2027`, subject: `${it.ref} démarre`, body: 'Lire { { {budget}}, avant le 01/02/2027' });
    await annule();
    expect(await messages(m)).toEqual([]);
    expect(await messages(m, true)).toMatchObject([{ id: un!.id, archived: true }]);
    await lance();
    const [deux] = await messages(m);
    await m.app.call('communications.update', { projectId: m.p.id, id: deux!.id, title: deux!.title, subject: 'Relu', body: deux!.body, rev: deux!.rev });
    await annule();
    expect(await messages(m)).toMatchObject([{ id: deux!.id, subject: 'Relu' }]);
  });
});
