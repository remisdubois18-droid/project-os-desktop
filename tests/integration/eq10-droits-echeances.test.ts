/**
 * EQ-10 / D-893 : une marque « échéance déjà traitée » (flow_due) d'un automatisme ne vaut que des droits de qui le déclenche légitimement
 * (la Modification de tout ce qu'il écrit). Un membre sans la rubrique de ce que l'automatisme écrit ne peut pas la poser ; un membre qui a
 * cette rubrique, même sans celle de l'élément déclencheur, le peut — l'avancement légitime d'un automatisme entre membres n'est pas gêné.
 */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { TeamRow } from '../../src/core/contracts/team';
import { toIsoDate } from '../../src/core/domain/dates';
import { TeamExchange, teamExchangeOf } from '../../src/backend/modules/team/transport/exchange';
import { equipe, fabriquer, refus } from '../helpers/equipe-droits';
import { creer, echanger, fermerPostes, modifier, type Poste } from '../helpers/postes';

let dernierEchange: string | null;
beforeEach(() => {
  dernierEchange = new Date().toISOString();
  vi.spyOn(TeamExchange.prototype, 'heardAt').mockImplementation(() => dernierEchange);
});
afterEach(() => {
  vi.restoreAllMocks();
  fermerPostes();
});

type V = Record<string, string | number | null>;
const neuve = (p: Poste, table: string, v: V): TeamRow => {
  const t = p.changes.catalog.byName.get(table)!;
  return { table, kind: 'insert', key: t.key.map((k) => v[k]!), cells: t.columns.map((column) => ({ column, value: v[column] ?? null })) };
};
const appel = (p: Poste) => (m: string, x: unknown) => (p.app.call as (m: string, x: unknown) => Promise<any>)(m, x);
const flowDue = (p: Poste) => p.s.db.all<{ flow: string; item: string; due_on: string }>('SELECT flow, item, due_on FROM flow_due');
const today = toIsoDate(new Date());

const ACTION_JOUR_J = { typeKey: 'action', only: [] as string[], when: { kind: 'due' as const, days: 0 }, then: [{ kind: 'comment' as const, text: 'C’est aujourd’hui' }] };
// Déclenché par un risque (rubrique Risques), crée une action (rubrique Tâches) : ce qu'il ÉCRIT est une action.
const RISQUE_CREE_ACTION = { typeKey: 'risque', only: [] as string[], when: { kind: 'created' as const }, then: [{ kind: 'create' as const, typeKey: 'action', title: 'Suite', days: null, samePerson: false, child: false }] };

it('refusée : un membre sans les Tâches forge le flow_due d’un automatisme qui écrit une action', async () => {
  const { a, b, liste, projet } = await equipe({ risques: 'edit' });
  for (const p of liste) teamExchangeOf(p.s, {} as never);
  const A = appel(a);
  const it = await creer(a, projet, 'À dater');
  await modifier(a, it.id, { fields: { echeance: today } });
  const f = (await A('flow.save', { projectId: projet, name: 'Essai', spec: ACTION_JOUR_J })).flows[0];
  echanger(liste);
  // Bao n'a que les Risques : il se crée un risque (prétexte) puis forge la marque de l'échéance de l'action.
  const r = await appel(b)('items.create', { projectId: projet, typeKey: 'risque', title: 'Un risque' });
  echanger(liste);
  const lot = await fabriquer(b, r.id, [neuve(b, 'flow_due', { project_id: projet, flow: f.id, item: it.id, due_on: today })]);
  a.recevoir([lot]);
  expect(refus(a)).toEqual([expect.stringContaining('Tâches')]);
  expect(flowDue(a)).toEqual([]);
}, 90_000);

it('acceptée : un membre qui a les Tâches mais pas les Risques pose le flow_due d’un automatisme risque → action', async () => {
  const { a, b, liste, projet } = await equipe({ taches: 'edit' });
  for (const p of liste) teamExchangeOf(p.s, {} as never);
  const A = appel(a);
  const risque = await A('items.create', { projectId: projet, typeKey: 'risque', title: 'Un risque' });
  const f = (await A('flow.save', { projectId: projet, name: 'Relance', spec: RISQUE_CREE_ACTION })).flows[0];
  echanger(liste);
  // Bao a les Tâches (ce que l'automatisme écrit) mais pas les Risques (l'élément déclencheur) : sa marque est légitime.
  const pretexte = await creer(b, projet, 'Une action');
  echanger(liste);
  const lot = await fabriquer(b, pretexte.id, [neuve(b, 'flow_due', { project_id: projet, flow: f.id, item: risque.id, due_on: today })]);
  a.recevoir([lot]);
  expect(refus(a)).toEqual([]);
  expect(flowDue(a)).toEqual([{ flow: f.id, item: risque.id, due_on: today }]);
}, 90_000);

it('refusée : flow_times (heure programmée) forgé par un membre sans la rubrique de ce que l’automatisme écrit', async () => {
  const { a, b, liste, projet } = await equipe({ risques: 'edit' });
  for (const p of liste) teamExchangeOf(p.s, {} as never);
  const A = appel(a);
  // Automatisme à heure fixe qui commente une action (rubrique Tâches). Créer un flow demande le Pilotage : Ana (administratrice) le fait.
  const scheduled = { typeKey: 'action', only: [] as string[], when: { kind: 'schedule' as const, every: { unit: 'week' as const, days: [0, 1, 2, 3, 4, 5, 6] }, at: '00:00', each: false }, then: [{ kind: 'create' as const, typeKey: 'action', title: 'Tâche du jour', days: null, samePerson: false, child: false }] };
  const f = (await A('flow.save', { projectId: projet, name: 'Heure fixe', spec: scheduled })).flows[0];
  echanger(liste);
  const r = await appel(b)('items.create', { projectId: projet, typeKey: 'risque', title: 'Un risque' });
  echanger(liste);
  const lot = await fabriquer(b, r.id, [neuve(b, 'flow_times', { project_id: projet, flow: f.id, at: `${today}T00:00`, flow_name: 'Heure fixe', status: 'done', detail: '', ran_at: new Date().toISOString() })]);
  a.recevoir([lot]);
  expect(refus(a)).toEqual([expect.stringContaining('Tâches')]);
  expect(a.s.db.all('SELECT flow FROM flow_times')).toEqual([]);
}, 90_000);

it('acceptée : même rubrique, un membre Tâches pose le flow_due d’un automatisme d’action', async () => {
  const { a, b, liste, projet } = await equipe({ taches: 'edit' });
  for (const p of liste) teamExchangeOf(p.s, {} as never);
  const A = appel(a);
  const it = await creer(a, projet, 'À dater');
  await modifier(a, it.id, { fields: { echeance: today } });
  const f = (await A('flow.save', { projectId: projet, name: 'Essai', spec: ACTION_JOUR_J })).flows[0];
  echanger(liste);
  const pretexte = await creer(b, projet, 'Une action');
  echanger(liste);
  const lot = await fabriquer(b, pretexte.id, [neuve(b, 'flow_due', { project_id: projet, flow: f.id, item: it.id, due_on: today })]);
  a.recevoir([lot]);
  expect(refus(a)).toEqual([]);
  expect(flowDue(a)).toEqual([{ flow: f.id, item: it.id, due_on: today }]);
}, 90_000);
