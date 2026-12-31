/** Fenêtre « Mesures du tableau » (D-553) : ce qui est terminé, en combien de temps, et ce qui n'avance plus. Des cartes, jamais des personnes. */
import { useMemo, useState } from 'react';
import type { Item } from '../../../../core/contracts/entities';
import { FLOW_PERIODS, flowReport, monthlyFlow, STILL_DAYS, stillCards, type FlowCard, type FlowPeriod, type FlowState, type Spread } from '../../../../core/domain/board-flow';
import { monthlyChartModel } from '../../../components/chart/monthly';
import { Chart } from '../../../components/chart/Chart';
import type { ChartModel, ChartTone } from '../../../components/chart/model';
import { shortDay } from '../../../components/dates';
import { plural } from '../../../components/text';
import { Button, Modal, Spinner } from '../../../components/ui';
import './kanban-look.css';

const jours = (n: number): string => n === 0 ? 'Moins d’un jour' : `${String(n).replace('.', ',')} ${n >= 2 ? 'jours' : 'jour'}`;
const CARDS = { kind: 'count', label: 'cartes', one: 'carte' } as const;
/** Une courbe se lit avec une quinzaine de points ; le dernier jour est toujours le dernier point. */
const POINTS = 15;
/** Trois courbes au plus, quel que soit le nombre de statuts. */
const STAGES: readonly { category: FlowState['category']; label: string; tone: ChartTone }[] = [
  { category: 'todo', label: 'À faire', tone: 'envelope' },
  { category: 'active', label: 'En cours', tone: 'planned' },
  { category: 'done', label: 'Terminées', tone: 'actual' },
];

export function KanbanFlowDialog({ cards, failed, states, items, today, onOpen, onClose }: { cards: readonly FlowCard[] | null; failed: boolean; states: readonly FlowState[]; items: readonly Item[]; today: string; onOpen: (id: string) => void; onClose: () => void }) {
  const [period, setPeriod] = useState<FlowPeriod>(30);
  const report = useMemo(() => (cards ? flowReport(cards, states, period, today) : null), [cards, states, period, today]);
  const byId = new Map(items.map((i) => [i.id, i]));
  const still = cards ? stillCards(cards.filter((c) => byId.has(c.itemId)), states, today) : [];
  const label = (key: string) => states.find((s) => s.key === key)?.label ?? key;
  const weeks: ChartModel | null = report && {
    title: 'Cartes terminées par semaine',
    categoryHeader: 'Semaine du',
    categoryNoun: ['semaine', 'semaines'],
    categories: report.weeks.map((w) => shortDay(w.monday)),
    series: [{ key: 'done', label: 'Terminées', tone: 'planned', values: report.weeks.map((w) => w.done) }],
    unit: CARDS,
    whole: true,
    manyCategories: true,
  };
  const months = useMemo(() => (cards ? monthlyFlow(cards, (key) => states.find((s) => s.key === key)?.category ?? null, today) : null), [cards, states, today]);
  const step = report ? Math.ceil(report.days.length / POINTS) : 1;
  const points = report ? report.days.map((_, day) => day).filter((day) => (report.days.length - 1 - day) % step === 0) : [];
  const flow: ChartModel | null = report && {
    title: 'Cartes à faire, en cours et terminées, au fil des jours',
    categoryHeader: 'Jour',
    categoryNoun: ['jour', 'jours'],
    categories: points.map((day) => shortDay(report.days[day]!)),
    series: STAGES.map((stage) => {
      const bands = report.bands.filter((b) => states.some((s) => s.key === b.key && s.category === stage.category));
      return { key: stage.category, label: stage.label, tone: stage.tone, shape: 'line', values: points.map((day) => bands.reduce((sum, b) => sum + b.counts[day]!, 0)) };
    }),
    unit: CARDS,
    whole: true,
    manyCategories: true,
  };
  const delay = (title: string, help: string, s: Spread | null) => (
    <div>
      <dt>{title}</dt>
      <dd>
        <strong>{s ? jours(s.median) : '—'}</strong>
        <span className="small muted">{s ? `Pour une carte sur deux.${s.most === 0 ? '' : ` Huit sur dix : ${jours(s.most)} au plus.`}` : help}</span>
      </dd>
    </div>
  );
  return (
    <Modal title="Mesures du tableau" wide onClose={onClose} footer={<Button onClick={onClose}>Fermer</Button>}>
      <div className="kanban-flow" data-testid="kanban-flow">
        <div className="kanban-views" role="group" aria-label="Période">
          {FLOW_PERIODS.map((p) => (
            <button key={p} type="button" aria-pressed={p === period} onClick={() => setPeriod(p)}>
              {p} jours
            </button>
          ))}
        </div>
        {failed ? (
          <p className="muted">L’historique n’a pas pu être lu.</p>
        ) : !report ? (
          <Spinner />
        ) : (
          <>
            <dl className="kanban-flow-figures">
              <div>
                <dt>Cartes terminées</dt>
                <dd>
                  <strong>{report.finished}</strong>
                  <span className="small muted">Sur les {period} derniers jours.</span>
                </dd>
              </div>
              {delay('De la création à la fin', 'Aucune carte terminée sur la période.', report.lead)}
              {delay('Du début du travail à la fin', 'Aucune carte terminée après un statut « en cours ».', report.cycle)}
            </dl>
            <section>
              <h3>Cartes qui n’avancent plus</h3>
              {still.length === 0 ? (
                <p className="muted">Toutes les cartes ouvertes ont bougé ces {STILL_DAYS} derniers jours.</p>
              ) : (
                <ul className="kanban-flow-still">
                  {still.map((c) => (
                    <li key={c.itemId}>
                      <button type="button" className="link-button" onClick={() => onOpen(c.itemId)}>
                        {byId.get(c.itemId)!.title}
                      </button>
                      <span className="small muted">
                        {label(c.state)} depuis {plural(c.days, 'jour', 'jours')}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
            <section>
              <h3>{weeks!.title}</h3>
              <Chart model={weeks!} name="kanban-weeks" height={200} />
            </section>
            <section>
              <h3>Cartes créées et terminées par mois</h3>
              <Chart model={monthlyChartModel(months!, 'Cartes créées et terminées par mois', CARDS, true)} name="kanban-months" height={220} />
            </section>
            <section>
              <h3>{flow!.title}</h3>
              <Chart model={flow!} name="kanban-flow" height={240} />
            </section>
            {report.stays.length > 0 && (
              <section>
                <h3>Temps moyen passé dans chaque statut</h3>
                <dl className="kanban-flow-stays">
                  {report.stays.map((s) => (
                    <div key={s.key}>
                      <dt>{s.label}</dt>
                      <dd>{jours(s.days)}</dd>
                    </div>
                  ))}
                </dl>
              </section>
            )}
          </>
        )}
      </div>
    </Modal>
  );
}
