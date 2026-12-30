/**
 * D-865 (constat MA-01) et D-868 (constat FM-19), contre le vrai serveur : une tâche repoussée garde son retard dans la valeur acquise quand une
 * référence du planning existe ; une échéance posée par un automatisme attend un jour de travail.
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { addDays } from '../../src/core/domain/dates';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { pilotageSimpleMethod } from '../fixtures/example-methods';
import { monde, nettoyer } from '../helpers/automatismes';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv | undefined;
afterEach(() => {
  env?.cleanup();
  env = undefined;
  nettoyer();
});

const METHOD: MethodDefinition = (() => {
  const m = structuredClone(pilotageSimpleMethod());
  m.key = 'exemple.d865';
  const finance = m.modules!.finance as { budget: { types: { dateField?: string }[] }; workload: { period: string } };
  finance.workload.period = 'month';
  finance.budget.types[0]!.dateField = 'date_commande';
  return m;
})();
const AS_OF = '2026-03-31';

/** Une tâche de 2 000 € due en février, une ligne de 1 000 € datée du 15/02. */
async function world() {
  env = testEnv();
  const a = env.makeApp();
  await a.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Espace' });
  await a.call('methods.importDefinition', { definition: METHOD });
  const p = await a.call('projects.create', { name: 'Alpha', methodKey: METHOD.key, fields: {} });
  const who = (await a.call('people.add', { name: 'Zed' })).people.find((x) => x.name === 'Zed')!;
  await a.call('resources.setRate', { personId: who.id, amount: 500, currency: '€', unit: 'j' });
  const add = (typeKey: string, title: string, fields: Record<string, unknown>) => a.call('items.create', { projectId: p.id, typeKey, title, fields } as never);
  const task = await add('action', 'Recette', { responsable: 'Zed', charge: 4, debut: '2026-02-02', echeance: '2026-02-27' });
  const line = await add('ligne_budgetaire', 'Licences', { montant_prevu: 1000, date_commande: '2026-02-15' });
  const move = async (id: string, fields: Record<string, unknown>) => a.call('items.update', { id, rev: (await a.call('items.get', { id })).rev, fields } as never);
  const read = (referenceId?: string | null) => a.call('finance.earnedValue', { projectId: p.id, asOf: AS_OF, ...(referenceId === undefined ? {} : { referenceId }) });
  const note = (s: Awaited<ReturnType<typeof read>>) => s.explanations.find((e) => e.key === 'note.reference')!.text;
  return { a, p, add, task, line, move, read, note };
}

describe('D-865 — le prévu suit une référence du planning', () => {
  it('sans référence : dates actuelles, et la limite est dite', async () => {
    const w = await world();
    expect(await w.read()).toMatchObject({ plannedValue: 3000, earnedValue: 0, scheduleVariance: -3000, reference: null, references: [] });
    await w.move(w.task.id, { debut: '2026-05-04', echeance: '2026-05-29' });
    const s = await w.read();
    expect(s.scheduleVariance).toBe(-1000);
    expect(w.note(s)).toContain('Aucune référence du planning n’est enregistrée');
  }, 60_000);

  it('tâche et ligne repoussées : le retard reste ; aux dates actuelles, il disparaît et c’est dit', async () => {
    const w = await world();
    const ref = await w.a.call('baselines.capture', { projectId: w.p.id, label: 'Plan accepté' });
    await w.move(w.task.id, { debut: '2026-05-04', echeance: '2026-05-29' });
    await w.move(w.line.id, { date_commande: '2026-06-15' });
    const s = await w.read();
    expect(s).toMatchObject({ plannedValue: 3000, scheduleVariance: -3000, spi: 0, budgetAtCompletion: 3000, reference: { id: ref.id, label: 'Plan accepté' } });
    expect(s.periods.find((x) => x.key === '2026-02')!.planned).toBe(3000);
    expect(w.note(s)).toMatch(/référence n° \d+ « Plan accepté »/);
    const now = await w.read(null);
    expect(now).toMatchObject({ plannedValue: 0, scheduleVariance: 0, reference: null });
    expect(now.references).toHaveLength(1);
    expect(w.note(now)).toContain('à votre choix');
  }, 60_000);

  it('référence choisie parmi deux ; élément ajouté depuis à ses dates actuelles ; élément supprimé dit', async () => {
    const w = await world();
    const first = await w.a.call('baselines.capture', { projectId: w.p.id, label: 'Un' });
    await w.move(w.task.id, { debut: '2026-05-04', echeance: '2026-05-29' });
    const second = await w.a.call('baselines.capture', { projectId: w.p.id, label: 'Deux' });
    await w.add('action', 'Ajoutée', { responsable: 'Zed', charge: 1, debut: '2026-03-02', echeance: '2026-03-06' });
    const line = await w.a.call('items.get', { id: w.line.id });
    await w.a.call('items.delete', { id: line.id, rev: line.rev } as never);
    const latest = await w.read();
    expect(latest.reference!.id).toBe(second.id);
    expect(latest.plannedValue).toBe(500);
    expect(w.note(latest)).toMatch(/1 élément ajouté depuis.*1 élément supprimé/);
    expect((await w.read(first.id)).plannedValue).toBe(2500);
  }, 60_000);
});

describe('D-865 — référence reprise d’un planning importé (D-337)', () => {
  it('ses dates donnent le prévu, pas celles du jour de l’import', async () => {
    const w = await world();
    await w.move(w.task.id, { debut: '2026-05-04', echeance: '2026-05-29' });
    w.a.requireSession().baselines.captureWithSpans({ projectId: w.p.id, label: 'Import', spans: new Map([[w.task.id, { start: '2026-02-02', end: '2026-02-27' }]]) });
    const s = await w.read();
    expect(s).toMatchObject({ plannedValue: 3000, scheduleVariance: -3000 });
    expect(s.explanations.find((e) => e.key === 'note.lines')!.text).toContain('un payé saisi sur la ligne, à sa date actuelle');
  }, 60_000);
});

describe('D-868 — échéance posée par un automatisme', () => {
  it('un jour non travaillé passe au jour de travail suivant, sur l’élément créé comme sur l’élément lui-même', async () => {
    const { app, regle, action, lire } = await monde();
    const today = app.requireSession().today();
    // Le premier samedi d'ici sept jours, vu d'aujourd'hui.
    const days = [1, 2, 3, 4, 5, 6, 7].find((n) => new Date(`${addDays(today, n)}T12:00:00Z`).getUTCDay() === 6)!;
    await regle({ when: { kind: 'created' }, only: [{ kind: 'filled', is: false, field: 'echeance' }], then: [{ kind: 'date', field: 'echeance', days }, { kind: 'create', typeKey: 'action', title: 'Suite', samePerson: false, days, child: false }] });
    const made = await lire((await action('Commander')).id);
    const saturday = addDays(today, days);
    expect(made.fields.echeance).not.toBe(saturday);
    expect(new Date(`${String(made.fields.echeance)}T12:00:00Z`).getUTCDay() % 6).not.toBe(0);
    expect(String(made.fields.echeance) > saturday).toBe(true);
    const next = (await app.call('items.list', { projectId: made.projectId })).find((i) => i.title === 'Suite')!;
    expect(next.fields.echeance).toBe(made.fields.echeance);
  }, 60_000);
  it('un jour férié aussi (constat FM-19)', async () => {
    const { app, regle, action, lire } = await monde();
    const today = '2026-12-29';
    app.requireSession().today = () => today;
    await regle({ when: { kind: 'created' }, then: [{ kind: 'date', field: 'echeance', days: 3 }] });
    // Vendredi 1er janvier, puis la fin de semaine : lundi 4.
    expect((await lire((await action('Commander')).id)).fields.echeance).toBe('2027-01-04');
  }, 60_000);
});
