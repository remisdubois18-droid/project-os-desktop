/** Liste ou graphique du projet, dessiné dans la page (D-717, D-718) : lecture, saisie, comparaison et version ancienne. */
import { useContext, useMemo } from 'react';
import type { LiveChart, LiveData } from '../../../../core/contracts/api/documents';
import { liveStamp } from '../../../../core/documents/wordml-live';
import { Chart } from '../../../components/chart/Chart';
import type { ChartModel } from '../../../components/chart/model';
import { Button } from '../../../components/ui';
import { LiveContext, type LiveBlockData } from './live-context';
import './live.css';

function modelOf(title: string, c: LiveChart): ChartModel {
  return {
    title,
    categoryHeader: c.header,
    categoryNoun: ['valeur', 'valeurs'],
    categories: c.names,
    series: c.series.map((s, i) => ({ key: String(i), label: s.label, tone: s.tone, values: s.values, shape: c.form })),
    unit: c.unit === 'amount' ? { kind: 'amount', currency: c.currency } : c.unit === 'percent' ? { kind: 'percent' } : { kind: 'count', label: c.unit === 'days' ? 'j' : '' },
    ...(c.across ? { horizontal: true } : {}),
    ...(c.stacked ? { stacked: true } : {}),
    ...(c.tones ? { categoryTones: c.tones } : {}),
  };
}
const heightOf = (c: LiveChart): number => (c.across ? Math.max(160, Math.min(520, 60 + c.names.length * (c.stacked ? 34 : 14 + 14 * c.series.length))) : 260);

/** Les données seules, sans dire d'où elles viennent. */
export function LiveBody({ data, name }: { data: LiveData; name: string }) {
  const { body } = data;
  const model = useMemo(() => (data.body.kind === 'chart' ? modelOf(data.title, data.body.chart) : null), [data]);
  if (body.kind === 'table') {
    return (
      <div className="table-wrap">
        <table className="table" aria-label={data.title}>
          <thead><tr>{body.columns.map((c, n) => <th key={n} scope="col">{c}</th>)}</tr></thead>
          <tbody>{body.rows.map((r, n) => <tr key={n}>{r.map((c, m) => <td key={m}>{c}</td>)}</tr>)}</tbody>
        </table>
      </div>
    );
  }
  if (body.kind === 'chart' && model) return <Chart name={name} height={heightOf(body.chart)} model={model} />;
  return 'text' in body ? <p className={body.kind === 'number' ? 'live-number' : 'muted'}>{body.text}</p> : null;
}

export function LiveView({ block: b, name, onSet }: { block: LiveBlockData; name: string; /** Écriture : ouvre les réglages. */ onSet?: (() => void) | undefined }) {
  const now = useContext(LiveContext).of(b);
  const data = now && 'data' in now ? now.data : b.data;
  const list = b.data.body.kind === 'table';
  const state = b.elsewhere
    ? 'Réglé dans un autre projet : ses données ne changent plus.'
    : !b.source
      ? 'Ce fichier a perdu ses réglages : ses données ne changent plus.'
      : now && 'problem' in now
        ? `Pas à jour : ${now.problem}`
        : null;
  return (
    <figure className="live-block" aria-label={data.title || (list ? 'Liste du projet' : 'Graphique du projet')} data-live={b.source?.kind ?? 'figé'}>
      <figcaption>
        <strong>{data.title}</strong>
        {onSet && <Button size="sm" variant="ghost" onClick={onSet} aria-label={`Régler : ${data.title}`}>Régler…</Button>}
      </figcaption>
      <LiveBody data={data} name={name} />
      {data.notes.map((n, i) => <p key={i} className="small muted">{n}</p>)}
      <p className="small muted live-state">{[liveStamp(data.asOf), state].filter(Boolean).join(' ')}</p>
    </figure>
  );
}
