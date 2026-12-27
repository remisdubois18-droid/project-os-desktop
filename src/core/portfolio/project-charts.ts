/**
 * Graphiques d'un seul projet (D-699, D-701) : ceux que l'on ajoute d'un clic, et des lignes d'exemple pour dessiner ceux d'une méthode, qui
 * n'a pas encore de projet.
 */
import type { ProjectChart, ProjectChartsRun, ReportKey } from '../contracts/api/portfolio-reports';
import type { MethodDefinition } from '../contracts/method';
import { monthLabel, REPORT_CATEGORY_LABELS, REPORT_SITUATION_LABELS, runReport, type ReportFact } from './reporting';

type Draft = Omit<ProjectChart, 'id'>;
const chart = (d: Pick<Draft, 'title' | 'kind' | 'measures'> & Partial<Draft>): Draft => ({ source: 'items', group: null, split: null, filters: [], ...d });
const open: Draft['filters'] = [{ dim: 'category', keys: ['todo', 'active'] }];

/** Proposés tout prêts dans « Ajouter un encart » ; chacun se règle ensuite. */
export const CHART_STARTERS: readonly Draft[] = [
  chart({ title: 'Qui fait quoi', kind: 'bar', measures: ['count'], group: 'person', split: 'situation', filters: open }),
  chart({ title: 'Éléments par statut', kind: 'bar', measures: ['count'], group: 'state' }),
  chart({ title: 'Échéances mois par mois', kind: 'bar', measures: ['count'], group: 'due_month', filters: open }),
  chart({ title: 'Part terminée', kind: 'number', measures: ['done_share'] }),
];

export const blankChart = (): Draft => chart({ title: '', kind: 'bar', measures: ['count'], group: 'state' });

/** Premier identifiant libre : `g1`, `g2`… ; `prefix` pour le rendre unique d'une version de méthode à l'autre. */
export function freeChartId(taken: readonly string[], prefix = 'g'): string {
  let n = 1;
  while (taken.includes(`${prefix}${n}`)) n += 1;
  return `${prefix}${n}`;
}

const same = (label: string): ReportKey => ({ key: label, label });
const PEOPLE = ['Personne 1', 'Personne 2', 'Personne 3'].map(same);
const SITUATIONS = ['ontime', 'late', 'blocked', 'nodate'] as const;

/** Lignes d'exemple d'une méthode : chaque statut de chaque type y paraît, avec des quantités inégales pour que le dessin se lise. */
export function exampleFacts(def: MethodDefinition, today: string): ReportFact[] {
  const base = { projectId: null, ref: null, project: null, due: null, currency: null, nums: {} };
  const month = (shift: number): ReportKey => {
    const n = Number(today.slice(0, 4)) * 12 + Number(today.slice(5, 7)) - 1 + shift;
    const key = `${Math.floor(n / 12)}-${String((n % 12) + 1).padStart(2, '0')}`;
    return { key, label: monthLabel(key) };
  };
  const facts: ReportFact[] = [];
  for (const [t, type] of def.objectTypes.entries()) {
    if (!type.workflow && !type.roles?.due) continue;
    const states = def.workflows.find((w) => w.key === type.workflow)?.states ?? [null];
    for (const [s, state] of states.entries()) {
      for (let i = 0; i <= (t + 2 * s) % 4; i += 1) {
        const n = facts.length;
        const category = state?.category ?? null;
        const over = category === 'done' || category === 'cancelled';
        const situation = over ? 'closed' : state?.blocked ? 'blocked' : SITUATIONS[n % SITUATIONS.length]!;
        const phase = def.phases.length > 0 ? def.phases[n % def.phases.length]! : null;
        facts.push({
          ...base,
          source: 'items',
          id: `exemple-${n}`,
          title: `${type.label} ${i + 1}`,
          late: Number(situation === 'late'),
          blocked: Number(situation === 'blocked'),
          done: Number(category === 'done'),
          counted: Number(category !== 'cancelled'),
          dims: {
            person: PEOPLE[n % PEOPLE.length]!,
            type: same(type.label),
            state: state && same(state.label),
            category: category && { key: category, label: REPORT_CATEGORY_LABELS[category] },
            situation: { key: situation, label: REPORT_SITUATION_LABELS[situation] },
            phase: phase && same(phase.label),
            due_month: month((n % 5) - 1),
            created_month: month(-(n % 5)),
          },
        });
      }
    }
  }
  const sum = (k: 'late' | 'blocked' | 'done' | 'counted') => facts.reduce((n, f) => n + (f[k] ?? 0), 0);
  facts.push({ ...base, source: 'projects', id: 'exemple', title: 'Projet d’exemple', late: sum('late'), blocked: sum('blocked'), done: sum('done'), counted: sum('counted'), nums: { planned: 40_000, committed: 25_000, actual: 12_000, risks: 3 }, currency: '€', dims: {} });
  return facts;
}

/** Calcule des graphiques sur les lignes d'exemple. */
export function runExample(def: MethodDefinition, today: string, charts: readonly ProjectChart[]): ProjectChartsRun {
  const { widgets, options, filterNames } = runReport(exampleFacts(def, today), { includeClosed: true, currency: '€', filters: [], widgets: charts.map((c) => ({ ...c, wide: false })) }, []);
  return { widgets, options, filterNames, currency: '€' };
}
