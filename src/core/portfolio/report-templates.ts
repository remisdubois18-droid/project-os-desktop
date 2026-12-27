/** Rapports prêts à l'emploi (D-577) : un point de départ, copié puis modifiable. Aucun n'est propre à une organisation. */
import type { ReportDefinition, ReportWidget } from '../contracts/api/portfolio-reports';

type Draft = Pick<ReportWidget, 'kind' | 'source' | 'measures'> & Partial<ReportWidget>;
const widgets = (list: readonly Draft[]): ReportWidget[] => list.map((w, i) => ({ title: '', group: null, split: null, filters: [], wide: false, ...w, id: `c${i + 1}` }));
const open: ReportWidget['filters'] = [{ dim: 'category', keys: ['todo', 'active'] }];

export interface ReportTemplate {
  key: string;
  name: string;
  hint: string;
  widgets: ReportWidget[];
}

export const REPORT_TEMPLATES: readonly ReportTemplate[] = [
  {
    key: 'sante',
    name: 'Santé des projets',
    hint: 'Ce qui est bloqué, ce qui est en retard, où en est chaque projet.',
    widgets: widgets([
      { kind: 'number', source: 'projects', measures: ['count'], title: 'Projets' },
      { kind: 'number', source: 'items', measures: ['blocked'] },
      { kind: 'number', source: 'items', measures: ['late'] },
      { kind: 'number', source: 'items', measures: ['done_share'] },
      { kind: 'bar', source: 'projects', measures: ['blocked', 'late'], group: 'project', title: 'Éléments bloqués et en retard par projet' },
      { kind: 'bar', source: 'projects', measures: ['done_share'], group: 'project' },
      { kind: 'table', source: 'projects', measures: ['count', 'done_share', 'blocked', 'late'], group: 'program', wide: true, title: 'Par programme' },
    ]),
  },
  {
    key: 'personnes',
    name: 'Qui fait quoi',
    hint: 'Les éléments ouverts de chaque personne, et ce qui arrive mois par mois.',
    widgets: widgets([
      { kind: 'number', source: 'items', measures: ['count'], filters: open, title: 'Éléments ouverts' },
      { kind: 'number', source: 'items', measures: ['late'] },
      { kind: 'bar', source: 'items', measures: ['count'], group: 'person', split: 'situation', filters: open, wide: true, title: 'Éléments ouverts par personne' },
      { kind: 'line', source: 'items', measures: ['count'], group: 'due_month', filters: open, title: 'Échéances à venir et passées' },
      { kind: 'bar', source: 'items', measures: ['count'], group: 'type', filters: open, title: 'Éléments ouverts par type' },
    ]),
  },
  {
    key: 'budget',
    name: 'Budget et demandes',
    hint: 'Prévu, commandé et payé, puis le coût des demandes reçues.',
    widgets: widgets([
      { kind: 'number', source: 'projects', measures: ['planned'] },
      { kind: 'number', source: 'projects', measures: ['actual'] },
      { kind: 'number', source: 'requests', measures: ['cost'], title: 'Coût des demandes' },
      { kind: 'bar', source: 'projects', measures: ['planned', 'committed', 'actual'], group: 'project', wide: true, title: 'Budget de chaque projet' },
      { kind: 'bar', source: 'requests', measures: ['cost'], group: 'state' },
      { kind: 'line', source: 'requests', measures: ['count'], group: 'created_month', title: 'Demandes reçues par mois' },
    ]),
  },
];

export const emptyReport = (currency: string, list: readonly ReportWidget[] = []): ReportDefinition => ({ includeClosed: false, currency, filters: [], widgets: [...list] });

/** Encart neuf d'un rapport, sous un repère libre. */
export function newReportWidget(def: ReportDefinition): ReportWidget {
  const taken = new Set(def.widgets.map((w) => w.id));
  let n = def.widgets.length + 1;
  while (taken.has(`c${n}`)) n += 1;
  return { id: `c${n}`, title: '', kind: 'bar', source: 'items', measures: ['count'], group: 'project', split: null, filters: [], wide: false };
}
