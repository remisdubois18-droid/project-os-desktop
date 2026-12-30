/**
 * Graphiques d'un seul projet (D-699, D-701) : ceux que l'on ajoute d'un clic, et des lignes d'exemple pour dessiner ceux d'une méthode, qui
 * n'a pas encore de projet.
 */
import type { ProjectChart, ProjectChartsRun, ReportKey } from '../contracts/api/portfolio-reports';
import type { FieldDef, MethodDefinition } from '../contracts/method';
import { shownField } from '../domain/amount-fields';
import { resolveFinanceConfig } from '../finance/config';
import { fieldsContext, numberIn, timeIn, type FieldKit, type ReportNumber } from './report-fields';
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
const EXAMPLE = 'exemple';
const SITUATIONS = ['ontime', 'late', 'blocked', 'nodate'] as const;

/** Valeurs d'exemple des champs d'une ligne (D-1388), inégales elles aussi ; `n` : son rang. */
function exampleKit(fields: readonly FieldDef[], n: number, month: (shift: number) => ReportKey, spent: ReportNumber | null): FieldKit {
  const by = new Map(fields.map((f) => [f.key, f]));
  return {
    has: (key, type) => by.get(key)?.type === type,
    keys: (_row, key) => {
      const f = by.get(key)!;
      if (f.type === 'boolean') return [n % 3 === 0 ? { key: 'true', label: 'Oui' } : { key: 'false', label: 'Non' }];
      if (f.type === 'date') return [month((n % 5) - 2)];
      if (f.type === 'person' || f.type === 'people') return [PEOPLE[(n * n) % PEOPLE.length]!];
      if (f.type === 'reference' || f.type === 'references') return [same(`Élément ${((n * n) % 4) + 1}`)];
      const options = f.options ?? [];
      return options.length > 0 ? [same(options[(n * n) % options.length]!.label)] : [];
    },
    number: (_row, key) => ((f) => (f?.type === 'number' ? numberIn(f, unitSample(f, n)) : null))(by.get(key)),
    spent: () => spent,
  };
}
/** Un nombre crédible pour ce champ : jamais plus que son maximum. */
const unitSample = (f: FieldDef, n: number): number => Math.ceil((f.max ?? (f.format === 'percent' || f.format === 'progress' ? 100 : f.format === 'rating' ? 5 : 1_000)) * (((n % 4) + 1) / 5));

/** Lignes d'exemple d'une méthode : chaque statut de chaque type y paraît, avec des quantités inégales pour que le dessin se lise. */
export function exampleFacts(def: MethodDefinition, today: string): ReportFact[] {
  const base = { projectId: null, ref: null, project: null, due: null, currency: null, nums: {} };
  const month = (shift: number): ReportKey => {
    const n = Number(today.slice(0, 4)) * 12 + Number(today.slice(5, 7)) - 1 + shift;
    const key = `${Math.floor(n / 12)}-${String((n % 12) + 1).padStart(2, '0')}`;
    return { key, label: monthLabel(key) };
  };
  const facts: ReportFact[] = [];
  const work = resolveFinanceConfig(def).config?.workload;
  const timed = new Set(work?.types.map((x) => x.typeKey));
  const bare = (type: MethodDefinition['objectTypes'][number]) => !type.workflow && !type.roles?.due;
  // Les types sans suivi viennent après : l'exemple des autres reste le même.
  for (const [t, type] of [...def.objectTypes.entries()].sort((a, b) => Number(bare(a[1])) - Number(bare(b[1])))) {
    const untracked = bare(type);
    const fields = type.fields.map((f) => shownField(def, type.key, f));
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
          kit: exampleKit(fields, n, month, work && timed.has(type.key) ? timeIn(2 + ((3 * n) % 7), work.unit) : null),
          row: { id: `exemple-${n}`, typeKey: type.key, fields: {} },
          ...(untracked ? { untracked } : {}),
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
  const sum = (k: 'late' | 'blocked' | 'done' | 'counted') => facts.reduce((n, f) => (f.untracked ? n : n + (f[k] ?? 0)), 0);
  const kit = exampleKit(def.projectFields, 3, month, work ? timeIn(120, work.unit) : null);
  facts.push({ ...base, kit, row: { id: EXAMPLE, typeKey: '', fields: {} }, source: 'projects', id: EXAMPLE, title: 'Projet d’exemple', late: sum('late'), blocked: sum('blocked'), done: sum('done'), counted: sum('counted'), nums: { planned: 40_000, committed: 25_000, actual: 12_000, risks: 3 }, currency: '€', dims: {} });
  return facts;
}

/** Calcule des graphiques sur les lignes d'exemple. */
export function runExample(def: MethodDefinition, today: string, charts: readonly ProjectChart[]): ProjectChartsRun {
  const definition = { includeClosed: true, currency: '€', filters: [], widgets: charts.map((c) => ({ ...c, wide: false })) };
  const { widgets, options, filterNames, fields, time } = runReport(exampleFacts(def, today), definition, [], undefined, fieldsContext([{ id: EXAMPLE, def, time: () => null }]));
  return { widgets, options, filterNames, fields, time, currency: '€' };
}
