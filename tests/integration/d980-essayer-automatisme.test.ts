/** D-980 : essayer un automatisme sur l'API réelle. Il dit ce qui changerait, refus compris, et ne garde rien. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { FLOW_TRIAL_SHOWN, type FlowSpec, type FlowTrialChange } from '../../src/core/contracts/api/flows';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { addDays, formatDateFr, toIsoDate } from '../../src/core/domain/dates';
import { methodeIncident } from '../fixtures/champs-sous-condition';
import { jourTravaille, monde, nettoyer } from '../helpers/automatismes';

afterEach(() => {
  vi.useRealTimers();
  nettoyer();
});

const today = toIsoDate(new Date());
type M = Awaited<ReturnType<typeof monde>>;
type Regle = Partial<FlowSpec> & Pick<FlowSpec, 'when' | 'then'>;
const complet = (spec: Regle): FlowSpec => ({ typeKey: 'action', only: [], ...spec });
const essai = (m: M, spec: Regle, id?: string) => m.app.call('flow.preview', { projectId: m.p.id, spec: complet(spec), ...(id ? { id } : {}) });

/** Toute la base, ligne à ligne, tables temporaires comprises. */
function photo(app: BackendApp): string {
  const { db } = app.requireSession();
  const tables = db.all<{ s: string; name: string }>("SELECT 'main' AS s, name FROM sqlite_master WHERE type = 'table' UNION ALL SELECT 'temp', name FROM sqlite_temp_master WHERE type = 'table' ORDER BY 1, 2");
  return JSON.stringify(tables.map(({ s, name }) => [name, db.all(`SELECT * FROM ${s}."${name}"`)]));
}
const champs = (changes: FlowTrialChange[]) => changes.flatMap((c) => (c.kind === 'field' ? [[c.label, c.before, c.after]] : []));

describe('D-980 — essayer un automatisme', () => {
  it('ne garde rien, ne prévient aucun écran et n’en réveille aucun autre, avec toutes les actions', async () => {
    const m = await monde();
    await m.regle({ when: { kind: 'created' }, then: [{ kind: 'comment', text: 'Réveillé' }] }, 'Autre');
    const a = await m.action('Devis', { responsable: 'Nadia Exemple' });
    const avant = photo(m.app);
    const avis = vi.fn();
    m.app.requireSession().onChange(avis);
    const r = await essai(m, {
      when: { kind: 'state', to: 'en_cours' },
      then: [
        { kind: 'state', to: 'terminee' },
        { kind: 'date', field: 'echeance', days: 5 },
        { kind: 'comment', text: 'Fini : {titre}' },
        { kind: 'message', subject: 'Point {référence}', body: 'Bonjour' },
        { kind: 'create', typeKey: 'action', title: 'Vérifier : {titre}', days: 2, samePerson: true, child: true },
      ],
    });
    expect(photo(m.app)).toBe(avant);
    expect(avis).not.toHaveBeenCalled();
    expect(r).toMatchObject({ total: 1, then: 1, otherwise: 0, aside: 0, left: [], asked: [], next: null, overCap: false });
    const [e] = r.entries;
    expect(e).toMatchObject({ item: { id: a.id, ref: a.ref, title: 'Devis' }, on: null, part: 'then', status: 'acts', why: '' });
    expect(champs(e!.changes)).toEqual(expect.arrayContaining([['Statut', 'En cours', 'Terminée'], ['Échéance', '', formatDateFr(jourTravaille(m.app, addDays(today, 5), 'Nadia Exemple'))]]));
    expect(e!.changes.filter((c) => c.kind !== 'field')).toEqual([
      { kind: 'comment', text: 'Fini : Devis' },
      { kind: 'message', text: `Point ${a.ref}` },
      { kind: 'create', type: 'Action', title: 'Vérifier : Devis', person: 'Nadia Exemple', due: jourTravaille(m.app, addDays(today, 2), 'Nadia Exemple'), child: true },
    ]);
    // Après l'essai, le moteur marche comme avant.
    await m.action('Suivante');
    expect((await m.etat()).runs.map((x) => x.flowName)).toEqual(['Autre', 'Autre']);
  });

  it('dit la même chose que ce qui arrive ensuite pour de vrai', async () => {
    const m = await monde();
    const regle: Regle = { when: { kind: 'field', field: 'responsable' }, only: [{ kind: 'filled', is: false, field: 'echeance' }], then: [{ kind: 'date', field: 'echeance', days: 7 }], otherwise: [{ kind: 'comment', text: 'Déjà datée' }] };
    const sans = await m.action('Sans date');
    const avec = await m.action('Avec date', { echeance: '2099-01-01' });
    const r = await essai(m, regle);
    expect(r).toMatchObject({ total: 2, then: 1, otherwise: 1, aside: 0 });
    const dit = new Map(r.entries.map((e) => [e.item!.id, e]));
    await m.regle(regle);
    for (const i of [sans, avec]) await m.app.call('items.update', { id: i.id, rev: i.rev, fields: { responsable: 'Nadia Exemple' } });
    const date = (await m.lire(sans.id)).fields.echeance as string;
    expect(champs(dit.get(sans.id)!.changes)).toEqual([['Échéance', '', formatDateFr(date)]]);
    expect((await m.app.call('comment.list', { itemId: avec.id })).comments.map((c) => c.text)).toEqual(['Déjà datée']);
    expect(dit.get(avec.id)).toMatchObject({ part: 'otherwise', changes: [{ kind: 'comment', text: 'Déjà datée' }] });
    // Le relevé dit quelle partie a joué.
    expect((await m.etat()).runs.map((x) => [x.itemTitle, x.detail]).sort()).toEqual([
      ['Avec date', 'Conditions non remplies : « Sinon » a joué.'],
      ['Sans date', 'Conditions remplies : « Alors » a joué.'],
    ]);
  });

  it('échéance : le jour où il agirait, sans les éléments clos, déjà passés ou déjà traités', async () => {
    const m = await monde();
    const regle: Regle = { when: { kind: 'due', days: -3 }, then: [{ kind: 'date', field: 'echeance', days: 0 }] };
    await m.action('Passée', { echeance: addDays(today, -1) });
    await m.action('Sans date');
    await m.action('Loin', { echeance: addDays(today, 30) });
    await m.action('Bientôt', { echeance: addDays(today, 2) });
    const finie = await m.action('Finie', { echeance: addDays(today, 2) });
    await m.vers(finie.id, 'en_cours', 'terminee');
    const r = await essai(m, regle);
    expect(r.entries.map((e) => [e.item!.title, e.on])).toEqual([['Bientôt', today], ['Loin', addDays(today, 27)]]);
    // Les dates se comptent du jour où il agirait, pas d'aujourd'hui.
    expect(champs(r.entries[1]!.changes)).toEqual([['Échéance', formatDateFr(addDays(today, 30)), formatDateFr(addDays(today, 27))]]);

    const rappel: Regle = { when: { kind: 'due', days: -3 }, then: [{ kind: 'remind', text: 'Bientôt : {titre}' }] };
    const f = (await m.regle(rappel)).flows[0]!;
    await m.app.call('flow.runDue');
    expect((await essai(m, rappel, f.id)).entries.map((e) => e.item!.title)).toEqual(['Loin']);
    expect((await essai(m, rappel)).entries.map((e) => e.item!.title)).toEqual(['Bientôt', 'Loin']);
  });

  it('échéance dépassée depuis l’activation : la condition « en retard » se juge le jour venu', async () => {
    const m = await monde();
    await m.action('À venir', { echeance: addDays(today, 4) });
    const r = await essai(m, { when: { kind: 'due', days: 1 }, only: [{ kind: 'late', is: true }], then: [{ kind: 'comment', text: 'En retard' }] });
    expect(r).toMatchObject({ then: 1, aside: 0, entries: [{ on: addDays(today, 5), status: 'acts' }] });
  });

  it('heure fixe : pour le projet, ou pour chaque élément ouvert, au prochain moment', async () => {
    const m = await monde();
    await m.action('Ouverte');
    const every = { unit: 'week' as const, days: [0] };
    const projet = await essai(m, { when: { kind: 'schedule', every, at: '09:00', each: false }, then: [{ kind: 'remind', text: 'Point du {date}' }] });
    expect(projet.next).toMatch(/T09:00$/);
    expect(projet.entries).toEqual([{ item: null, on: projet.next!.slice(0, 10), part: 'then', status: 'acts', changes: [{ kind: 'remind', text: `Point du ${formatDateFr(projet.next!.slice(0, 10))}` }], why: '' }]);
    const chacun = await essai(m, { when: { kind: 'schedule', every, at: '09:00', each: true }, then: [{ kind: 'comment', text: 'Lundi' }] });
    expect(chacun).toMatchObject({ total: 1, then: 1, entries: [{ item: { title: 'Ouverte' }, on: chacun.next!.slice(0, 10) }] });
  });

  it('refus, rien à changer et laissés de côté sont dits', async () => {
    const m = await monde();
    await m.action('Prête');
    const cours = await m.action('En cours');
    await m.vers(cours.id, 'en_cours');
    const r = await essai(m, { when: { kind: 'field', field: 'echeance' }, then: [{ kind: 'state', to: 'en_cours' }] });
    expect(r.entries.map((e) => [e.item!.title, e.status])).toEqual([['En cours', 'same'], ['Prête', 'acts']]);
    // Une action sur deux échoue : rien ne serait changé, et la raison est celle du vrai moteur.
    m.app.requireSession().db.exec("CREATE TEMP TRIGGER panne BEFORE INSERT ON card_comments BEGIN SELECT RAISE(ABORT, 'panne'); END");
    const refus = await essai(m, { when: { kind: 'created' }, only: [{ kind: 'state', is: true, state: 'a_faire' }], then: [{ kind: 'state', to: 'en_cours' }, { kind: 'comment', text: 'Après' }] });
    expect(refus).toMatchObject({ total: 2, then: 1, aside: 1, left: [{ title: 'En cours' }], entries: [{ status: 'refused', changes: [] }] });
    expect(refus.entries[0]!.why).not.toBe('');
  });

  it('sous-éléments : seulement les éléments ouverts qui en ont', async () => {
    const m = await monde();
    const parent = await m.action('Lot');
    await m.action('Un', {}, { parentId: parent.id });
    const r = await essai(m, { when: { kind: 'children' }, then: [{ kind: 'comment', text: 'Tout est fini' }] });
    expect(r.entries.map((e) => e.item!.title)).toEqual(['Lot']);
  });

  it('beaucoup d’éléments : tous comptés, les premiers essayés ; la limite d’une heure est dite', async () => {
    const m = await monde();
    m.app.requireSession().tx(() => {
      for (let i = 0; i < 101; i += 1) m.app.requireSession().items.create({ projectId: m.p.id, typeKey: 'action', title: `Action ${i}`, fields: {} });
    });
    const geste = await essai(m, { when: { kind: 'created' }, then: [{ kind: 'comment', text: 'x' }] });
    expect(geste).toMatchObject({ total: 101, then: 101, overCap: false });
    expect(geste.entries).toHaveLength(FLOW_TRIAL_SHOWN);
    const heure = await essai(m, { when: { kind: 'schedule', every: { unit: 'month', day: 1 }, at: '08:00', each: true }, then: [{ kind: 'comment', text: 'x' }] });
    expect(heure.overCap).toBe(true);
  });

  it('mêmes refus qu’à l’enregistrement : choix inconnu, projet clos, automatisme disparu', async () => {
    const m = await monde();
    await expect(essai(m, { when: { kind: 'state', to: 'inconnu' }, then: [{ kind: 'comment', text: 'x' }] })).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(essai(m, { when: { kind: 'created' }, then: [{ kind: 'comment', text: 'x' }] }, '01a00000-0000-7000-8000-000000000000')).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await m.app.call('projects.close', { id: m.p.id, rev: (await m.app.call('projects.get', { id: m.p.id })).project.rev, kind: 'approved', comment: 'Bilan fait.' });
    await expect(essai(m, { when: { kind: 'created' }, then: [{ kind: 'comment', text: 'x' }] })).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });

  it('« quand il passe à » : les champs que le passage met à jour sont remplis, ceux qu’il demande sont nommés', async () => {
    const m = await monde();
    await m.app.call('methods.importDefinition', { definition: methodeIncident() });
    const p = await m.app.call('projects.create', { name: 'Incidents', methodKey: 'essai.incidents' });
    const i = await m.app.call('items.create', { projectId: p.id, typeKey: 'incident', title: 'Écran noir', fields: {} });
    const spec = (field: string): FlowSpec => ({ typeKey: 'incident', when: { kind: 'state', to: 'resolu' }, only: [{ kind: 'filled', is: true, field }], then: [{ kind: 'comment', text: 'Clos' }] });
    const r = await m.app.call('flow.preview', { projectId: p.id, spec: spec('cloture') });
    expect(r).toMatchObject({ then: 1, aside: 0, asked: ['Solution', expect.any(String)] });
    await m.app.call('flow.save', { projectId: p.id, name: 'Clos', spec: spec('cloture') });
    await m.app.call('items.transition', { id: i.id, rev: i.rev, to: 'resolu', fields: { solution: 'Câble changé' } });
    expect((await m.app.call('comment.list', { itemId: i.id })).comments.map((c) => c.text)).toEqual(['Clos']);
  });
});
