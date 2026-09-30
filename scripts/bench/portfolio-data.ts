/**
 * Jeu de données du banc du portefeuille (lot R4 du chantier R, EC-19), généré par l'API réelle (mêmes transactions
 * que l'application), déterministe. Même forme que le banc de F (`tests/integration/portfolio-perf.test.ts`, non
 * modifié) : méthodes d'exemple de pilotage (simple, par phases) et `builtin.blank` en alternance ; ~70 % d'actions
 * (responsable, charge, dates sur six mois, retards et blocages), ~10 % de décisions, de risques cotés et de lignes
 * budgétaires ; ~5 % des actions dépendent d'une action d'un autre projet. Données fictives uniquement.
 */
import type { BackendApp } from '../../src/backend/app/backend-app';
import { pilotagePhasesMethod, pilotageSimpleMethod } from '../../tests/fixtures/example-methods';

export const BENCH_TODAY = '2026-09-26';

const PEOPLE = ['Alice', 'Bruno', 'Chloé', 'David', 'Emma', 'Farid', 'Gaëlle', 'Hugo', 'Inès', 'Jules', 'Karim', 'Léa', 'Marc', 'Nadia', 'Olivier'];
const METHODS = [
  { key: 'exemple.simple_pilotage', version: '1.0.0', rich: true },
  { key: 'exemple.phases_pilotage', version: '1.0.0', rich: true },
  { key: 'builtin.blank', version: '1.0.0', rich: false },
];

export async function buildPortfolioBench(app: BackendApp, projects: number, perProject: number, seed = 7): Promise<{ ids: string[]; items: number; links: number }> {
  let state = seed;
  const rnd = () => (state = (state * 1103515245 + 12345) % 2 ** 31) / 2 ** 31;
  const pick = <T>(a: T[]) => a[Math.floor(rnd() * a.length)]!;
  const day = (offset: number) => new Date(Date.UTC(2026, 8, 26 + offset)).toISOString().slice(0, 10);
  await app.call('methods.importDefinition', { definition: pilotageSimpleMethod() });
  await app.call('methods.importDefinition', { definition: pilotagePhasesMethod() });
  const ids: string[] = [];
  const actions: string[][] = [];
  for (let p = 0; p < projects; p++) {
    const m = METHODS[p % METHODS.length]!;
    const id = (await app.call('projects.create', { name: `Projet ${String(p + 1).padStart(3, '0')}`, methodKey: m.key, methodVersion: m.version })).id;
    ids.push(id);
    const list: string[] = [];
    for (let i = 0; i < perProject; i++) {
      const r = rnd();
      if (!m.rich || r < 0.7) {
        const start = Math.floor(rnd() * 180) - 30;
        const fields: Record<string, string | number> = m.rich
          ? { responsable: pick(PEOPLE), charge: 1 + Math.floor(rnd() * 8), debut: day(start), echeance: day(start + 3 + Math.floor(rnd() * 20)) }
          : { echeance: day(start) };
        const a = await app.call('items.create', { projectId: id, typeKey: 'action', title: `Action ${i}`, fields });
        list.push(a.id);
        if (m.rich && rnd() < 0.05) await app.call('items.transition', { id: a.id, rev: a.rev, to: 'bloquee' });
      } else if (r < 0.8) {
        await app.call('items.create', { projectId: id, typeKey: 'decision', title: `Décision ${i}` });
      } else if (r < 0.9) {
        await app.call('items.create', {
          projectId: id,
          typeKey: 'risque',
          title: `Risque ${i}`,
          fields: { probabilite: pick(['rare', 'possible', 'probable', 'quasi_certain']), impact: pick(['faible', 'modere', 'fort', 'critique']) },
        });
      } else {
        const planned = 1000 + Math.floor(rnd() * 9000);
        await app.call('items.create', { projectId: id, typeKey: 'ligne_budgetaire', title: `Ligne ${i}`, fields: { montant_prevu: planned, montant_engage: Math.floor(planned * rnd() * 1.2) } });
      }
    }
    actions.push(list);
  }
  let links = 0;
  for (let p = 1; p < projects; p++) {
    for (const from of actions[p]!.filter(() => rnd() < 0.05)) {
      const other = actions[Math.floor(rnd() * p)]!;
      if (!other.length) continue;
      await app.call('links.create', { projectId: ids[p]!, fromId: from, toId: pick(other), kind: 'depends_on' }).then(
        () => links++,
        () => undefined, // cycle éventuel refusé : ignoré
      );
    }
  }
  return { ids, items: projects * perProject, links };
}
