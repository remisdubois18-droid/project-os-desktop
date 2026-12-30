/**
 * D-1040 : la marque d'une règle de tableau et l'exécution d'une répétition demandent les droits de ce qu'elles disent fait. Un membre qui les a les
 * pose comme avant.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { TeamRow } from '../../src/core/contracts/team';
import { runIdFor } from '../../src/core/domain/automation-steps';
import { toIsoDate } from '../../src/core/domain/dates';
import type { TeamProfileCells } from '../../src/core/team/profiles';
import { TeamExchange, teamExchangeOf } from '../../src/backend/modules/team/transport/exchange';
import { equipe, fabriquer, idDe, refus } from '../helpers/equipe-droits';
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
const today = toIsoDate(new Date());
const quand = `${today}T08:00:00.000Z`;

/** Ana a posé une règle d'échéance, une répétition de carte et une échéance qui se répète, sur des actions ; Bao a `cells`, et un élément à lui. */
async function monter(cells: TeamProfileCells, sien: 'action' | 'risque', then: unknown[] = [{ kind: 'comment', text: 'À faire' }]) {
  const { a, b, liste, projet } = await equipe(cells);
  for (const p of liste) teamExchangeOf(p.s, {} as never);
  const A = appel(a);
  const carte = await creer(a, projet, 'À dater');
  await modifier(a, carte.id, { fields: { echeance: today } });
  const vue = (a.s.projects.boardMethodOf(a.s.projects.get(projet)).views.find((v) => v.kind === 'kanban' && v.typeKeys.includes('action')))!.key;
  const regle = (await A('rule.create', { projectId: projet, viewKey: vue, name: 'Échéance', spec: { when: { kind: 'dueToday' }, only: [], then } })).rules[0].id as string;
  await A('automation.setDueRepeat', { projectId: projet, itemId: carte.id, rule: { unit: 'week', every: 1, anchorDay: 1 } });
  const serie = a.s.db.get<{ series: string }>('SELECT series FROM automation_due_repeats')!.series;
  await A('board.saveTemplate', { projectId: projet, typeKey: 'action', title: 'Carte modèle', fields: {}, labelNames: [], entries: [] });
  const modele = a.s.db.get<{ id: string }>('SELECT id FROM board_card_templates')!.id;
  await A('automation.saveRepeat', { projectId: projet, viewKey: vue, templateId: modele, column: '', unit: 'day', every: 1, firstOn: today, dueOffset: null });
  const repetition = a.s.db.get<{ id: string }>('SELECT id FROM automation_card_repeats')!.id;
  echanger(liste);
  const pretexte = await appel(b)('items.create', { projectId: projet, typeKey: sien, title: 'À Bao' });
  echanger(liste);
  expect(refus(a)).toEqual([]);
  const envoyer = async (table: string, v: V): Promise<string[]> => {
    a.recevoir([await fabriquer(b, pretexte.id, [neuve(b, table, { project_id: projet, ...v })])]);
    return refus(a);
  };
  const execution = (kind: 'button' | 'repeat' | 'due', source: string, on: string, target: string) =>
    envoyer('automation_runs', { id: runIdFor(kind, source, on), source_kind: kind, source_id: source, target_card: target, occurrence_on: on, status: 'started', effects: '', started_at: quand, started_by: 'Bao', started_account: 'x', started_station: 'x' });
  const passage = (status: string) => envoyer('rule_runs', { id: idDe(b), rule: regle, card: carte.id, status, reason: '', started_at: quand, started_by: 'Bao', started_station: 'x' });
  return { a, b, projet, carte, regle, serie, repetition, pretexte, envoyer, execution, passage };
}
const SANS = expect.stringContaining('Tâches');

describe('sans la rubrique des cartes, rien ne se marque comme fait', () => {
  it('règle d’échéance', async () => {
    const m = await monter({ risques: 'edit' }, 'risque');
    expect(await m.envoyer('rule_fired', { rule: m.regle, card: m.carte.id, fire_key: `${today}:today` })).toEqual([SANS]);
    expect(m.a.s.db.all('SELECT rule FROM rule_fired')).toEqual([]);
  }, 90_000);
  it('exécution d’une règle ; une règle qui n’a pas agi se note encore', async () => {
    const m = await monter({ risques: 'edit' }, 'risque');
    expect(await m.passage('skipped')).toEqual([]);
    expect(await m.passage('done')).toEqual([SANS]);
  }, 90_000);
  it('une règle notée « sautée » ne devient pas une exécution', async () => {
    const m = await monter({ risques: 'edit' }, 'risque');
    await m.passage('skipped');
    const { id } = m.a.s.db.get<{ id: string }>('SELECT id FROM rule_runs')!;
    m.a.recevoir([await fabriquer(m.b, m.pretexte.id, [{ table: 'rule_runs', kind: 'update', key: [id], cells: [{ column: 'status', value: 'done' }] }])]);
    expect(refus(m.a)).toEqual([SANS]);
  }, 90_000);
  it('carte qui se répète', async () => {
    const m = await monter({ risques: 'edit' }, 'risque');
    expect(await m.execution('repeat', m.repetition, today, '')).toEqual([SANS]);
  }, 90_000);
  it('échéance qui se répète : la carte est celle de la série, quoi que dise l’exécution', async () => {
    const m = await monter({ risques: 'edit' }, 'risque');
    expect(await m.execution('due', m.serie, today, m.pretexte.id)).toEqual([SANS]);
  }, 90_000);
  it('répétition inconnue : refusée', async () => {
    const m = await monter({ taches: 'edit' }, 'action');
    expect(await m.execution('repeat', idDe(m.b), today, '')).toHaveLength(1);
  }, 90_000);
});

describe('avec cette rubrique, tout se marque comme avant', () => {
  it('règle, exécution, carte qui se répète, échéance qui se répète', async () => {
    const m = await monter({ taches: 'edit' }, 'action');
    expect(await m.envoyer('rule_fired', { rule: m.regle, card: m.carte.id, fire_key: `${today}:today` })).toEqual([]);
    expect(await m.passage('done')).toEqual([]);
    expect(await m.execution('repeat', m.repetition, today, '')).toEqual([]);
    expect(await m.execution('due', m.serie, today, m.carte.id)).toEqual([]);
    expect(m.a.s.db.all('SELECT rule FROM rule_fired')).toHaveLength(1);
  }, 90_000);
  it('une règle qui archive demande la Suppression', async () => {
    const m = await monter({ taches: 'edit' }, 'action', [{ kind: 'archive' }]);
    expect(await m.envoyer('rule_fired', { rule: m.regle, card: m.carte.id, fire_key: `${today}:today` })).toEqual([SANS]);
  }, 90_000);
  it('… et se marque avec elle', async () => {
    const m = await monter({ taches: 'delete' }, 'action', [{ kind: 'archive' }]);
    expect(await m.envoyer('rule_fired', { rule: m.regle, card: m.carte.id, fire_key: `${today}:today` })).toEqual([]);
  }, 90_000);
});

it('à l’ouverture du tableau, la date reste à prendre par qui a le droit de créer la carte', async () => {
  const m = await monter({ risques: 'edit' }, 'risque');
  const { runOpening } = await import('../../src/renderer/features/projects/views/automation-open');
  const { cardRepeats } = await appel(m.b)('automation.list', { projectId: m.projet });
  const def = m.b.s.projects.boardMethodOf(m.b.s.projects.get(m.projet));
  const { templates } = await appel(m.b)('board.getTemplates', { projectId: m.projet });
  const ctx = { projectId: m.projet, viewKey: cardRepeats[0].viewKey, def, templates, columns: [], intakeId: 'x', labels: [] } as never;
  const r = await runOpening(appel(m.b), { ctx, repeats: cardRepeats, today, station: 's' });
  expect(r).toMatchObject({ created: [], failures: [], missed: [] });
  expect(m.b.s.db.all('SELECT id FROM automation_runs')).toEqual([]);
}, 90_000);
