/**
 * Contenu d'une Pareto (BAO-22, étape 2) : catégories saisies à la main ou comptées depuis les éléments du projet (un type et un
 * champ à options), puis le résultat en tableau (rang, nombre, part, part cumulée, repère des 80 %, égalités) et en graphique par
 * l'enveloppe commune (BAO-6), avec sa description et son tableau équivalent. Le comptage est recopié dans l'analyse avec sa
 * date : il ne se met pas à jour seul.
 */
import { useId, useMemo, useState } from 'react';
import type { ParetoData } from '../../../core/analyses/model';
import { computePareto, countableFields, countParetoFromItems, paretoCountProblem } from '../../../core/analyses/pareto';
import { Chart } from '../../components/chart/Chart';
import { Button } from '../../components/ui';
import type { ProjectContext } from '../types';
import { localDayText, PARETO_MARKER_NOTE, PARETO_NO_ARCHIVE_READ, PARETO_PARTIAL_NOTE, PARETO_SCOPE_NOTE, percentText } from './analyses-text';
import { loadArchivedIds, readsAllItems } from './data';
import { paretoChartModel } from './pareto-chart';

interface Props {
  data: ParetoData;
  editable: boolean;
  onChange: (d: ParetoData) => void;
  ctx: ProjectContext;
}

export function ParetoContent({ data, editable, onChange, ctx }: Props) {
  const result = useMemo(() => computePareto(data.categories.filter((c) => c.label.trim() !== '')), [data.categories]);
  const manual = (categories: ParetoData['categories']) => onChange({ source: null, categories });
  return (
    <div className="analyses-pareto" data-analyses="pareto">
      {editable && <ParetoCounter ctx={ctx} data={data} onChange={onChange} />}
      {data.source && (
        <p className="small" data-pareto="origine">
          Compté le {localDayText(data.source.countedAt)} depuis {data.source.typeLabel}, champ « {data.source.fieldLabel} ». {PARETO_SCOPE_NOTE}
        </p>
      )}
      {data.source?.partial && (
        <p className="small" role="note" data-pareto="partiel">
          <strong>{PARETO_PARTIAL_NOTE}</strong>
        </p>
      )}
      {editable && (
        <section aria-label="Catégories saisies">
          <h3>Catégories</h3>
          <ul className="analyses-lines">
            {data.categories.map((c, i) => (
              <li key={i} className="analyses-row">
                <input aria-label={`Catégorie ${i + 1}`} value={c.label} maxLength={500} onChange={(e) => manual(data.categories.map((x, k) => (k === i ? { ...x, label: e.target.value } : x)))} />
                <input
                  aria-label={`Nombre de la catégorie ${i + 1}`}
                  className="analyses-count"
                  type="number"
                  min={0}
                  step={1}
                  value={c.count}
                  onChange={(e) => {
                    const n = Number.parseInt(e.target.value, 10);
                    manual(data.categories.map((x, k) => (k === i ? { ...x, count: Number.isFinite(n) ? n : 0 } : x)));
                  }}
                />
                <Button size="sm" aria-label={`Retirer la catégorie ${i + 1}`} onClick={() => manual(data.categories.filter((_, k) => k !== i))}>
                  Retirer
                </Button>
              </li>
            ))}
          </ul>
          <Button size="sm" onClick={() => manual([...data.categories, { label: '', count: 0 }])}>
            Ajouter une catégorie
          </Button>
          {data.source && <p className="small muted">Modifier une catégorie à la main remplace le comptage par une saisie à la main.</p>}
        </section>
      )}
      <ParetoTable result={result} />
      {result.total > 0 && <Chart model={paretoChartModel('Pareto : part et part cumulée', result)} name="pareto" height={Math.max(240, Math.min(360, 160 + result.rows.length * 20))} />}
    </div>
  );
}

function ParetoTable({ result }: { result: ReturnType<typeof computePareto> }) {
  if (result.rows.length === 0) return <p className="muted small">Aucune catégorie.</p>;
  return (
    <div className="table-wrap">
      <table className="analyses-table" data-pareto="tableau">
        <caption>Pareto : catégories triées par nombre décroissant ({result.total} au total)</caption>
        <thead>
          <tr>
            <th scope="col" className="analyses-num">
              Rang
            </th>
            <th scope="col">Catégorie</th>
            <th scope="col" className="analyses-num">
              Nombre
            </th>
            <th scope="col" className="analyses-num">
              Part
            </th>
            <th scope="col" className="analyses-num">
              Part cumulée
            </th>
            <th scope="col">Repère</th>
          </tr>
        </thead>
        <tbody>
          {result.rows.map((r) => (
            <tr key={r.rank} data-pareto-row={r.rank} data-vital={r.vital ? 'oui' : 'non'}>
              <td className="analyses-num">{r.rank}</td>
              <th scope="row">{r.label}</th>
              <td className="analyses-num">{r.count}</td>
              <td className="analyses-num">{percentText(r.sharePercent)}</td>
              <td className="analyses-num">{percentText(r.cumulativePercent)}</td>
              <td>
                {r.vital ? (r.rank === result.vitalCount ? '80 % atteint' : 'dans les 80 %') : ''}
                {r.tied ? `${r.vital ? ' · ' : ''}à égalité` : ''}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="small muted">{result.total === 0 ? 'Total nul : aucune part ni repère.' : PARETO_MARKER_NOTE}</p>
    </div>
  );
}

/** Choix du type et du champ, puis « Compter » : lit `ctx.items` (ce que l'écran a déjà) et les cartes archivées par `callIfAllowed`. */
function ParetoCounter({ ctx, data, onChange }: { ctx: ProjectContext; data: ParetoData; onChange: (d: ParetoData) => void }) {
  const fields = useMemo(() => countableFields(ctx.method.definition), [ctx.method.definition]);
  const keyOf = (f: { typeKey: string; fieldKey: string }) => `${f.typeKey}/${f.fieldKey}`;
  const initial = data.source ? keyOf(data.source) : fields[0] ? keyOf(fields[0]) : '';
  const [choice, setChoice] = useState(fields.some((f) => keyOf(f) === initial) ? initial : fields[0] ? keyOf(fields[0]) : '');
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const selectId = useId();
  if (fields.length === 0) return <p className="small muted">La méthode de ce projet n’a aucun champ à options à compter : saisissez les catégories à la main.</p>;
  const count = async () => {
    const f = fields.find((x) => keyOf(x) === choice);
    if (!f) return;
    setBusy(true);
    setMessage(null);
    try {
      const archived = await loadArchivedIds(ctx.project.id);
      if (archived === null) {
        setMessage(PARETO_NO_ARCHIVE_READ);
        return;
      }
      const full = await readsAllItems(ctx.project);
      const r = countParetoFromItems(ctx.method.definition, ctx.items, f.typeKey, f.fieldKey, archived, new Date().toISOString());
      if (!r) return;
      // Trop de catégories : dit tout de suite, rien n'est recopié ni regroupé (l'enregistrement le refuserait).
      const problem = paretoCountProblem(r);
      if (problem) {
        setMessage(problem);
        return;
      }
      onChange({ source: full ? r.source : { ...r.source, partial: true }, categories: r.categories });
      setMessage(
        `${full ? '' : `${PARETO_PARTIAL_NOTE} `}${r.counted} ${r.counted > 1 ? 'éléments comptés' : 'élément compté'}${r.withoutValue > 0 ? `, dont ${r.withoutValue} sans valeur` : ''}${r.ignored > 0 ? ` ; ${r.ignored} écarté${r.ignored > 1 ? 's' : ''} (archivé ou à la corbeille)` : ''}. Enregistrez pour garder ce comptage.`,
      );
    } catch {
      setMessage('Le comptage n’a pas pu lire les éléments archivés : réessayez.');
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className="analyses-field" aria-label="Compter depuis les éléments" data-pareto="compter">
      <label htmlFor={selectId}>Compter depuis les éléments du projet</label>
      <div className="analyses-row">
        <select id={selectId} value={choice} onChange={(e) => setChoice(e.target.value)}>
          {fields.map((f) => (
            <option key={keyOf(f)} value={keyOf(f)}>
              {f.typeLabel} — {f.fieldLabel}
            </option>
          ))}
        </select>
        <Button size="sm" disabled={busy} onClick={() => void count()}>
          {data.source ? 'Compter à nouveau' : 'Compter'}
        </Button>
      </div>
      {message && (
        <p className="small" role="status" data-pareto="message">
          {message}
        </p>
      )}
    </section>
  );
}
