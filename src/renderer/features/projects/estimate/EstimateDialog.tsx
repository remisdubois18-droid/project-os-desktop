/** Estimer une charge (D-1346) : on clique les cases de l'abaque, on dit combien de fois, et le total remplit la charge. */
import { useId, useState, type FormEvent } from 'react';
import type { WorkTemplate } from '../../../../core/contracts/api/worktemplates';
import { formatAmount } from '../../../../core/finance/format';
import { DAY_HOURS_DEFAULT } from '../../../../core/timesheets/convert';
import { ABACUS_LIMITS, conversion, convertLoad, estimate, estimateText, isCount } from '../../../../core/work-templates/abacus';
import { call } from '../../../api/client';
import { useQuery } from '../../../api/hooks';
import { Button, ErrorBanner, FormField, Modal, Spinner } from '../../../components/ui';
import '../../../components/work-templates/abacus.css';

export interface Estimated {
  load: number;
  /** Détail à garder en commentaire ; `null` : la personne n'en veut pas. */
  detail: string | null;
}
interface Picked {
  size: number;
  level: number;
  /** Tel que tapé. */
  count: string;
}

export function EstimateDialog({ abaci, unit, value, onClose, onDone }: { abaci: readonly WorkTemplate[]; unit: string; value: number | null; onClose: () => void; onDone: (e: Estimated) => void }) {
  const id = useId();
  const [abacusId, setAbacusId] = useState(abaci[0]!.id);
  const [picked, setPicked] = useState<readonly Picked[]>([]);
  const [hours, setHours] = useState(String(DAY_HOURS_DEFAULT));
  const [keep, setKeep] = useState(true);
  // Lu une fois : un abaque changé par un collègue ne déplace pas les cases choisies.
  const read = useQuery(() => call('worktemplate.read', { id: abacusId }), [abacusId], () => false);
  const abacus = read.data?.id === abacusId && read.data.content.kind === 'abacus' ? read.data.content : null;
  const lines = picked.map((p) => ({ ...p, count: Number(p.count) }));
  const result = abacus ? estimate(abacus, lines) : null;
  const how = abacus ? conversion(abacus.unit, unit) : 'same';
  const dayHours = Number(hours.trim().replace(',', '.'));
  const validHours = how !== 'hours' || (dayHours >= 1 && dayHours <= 24);
  const load = abacus && result?.ok && validHours ? convertLoad(result.total, abacus.unit, unit, dayHours) : null;
  const usable = load !== null && load > 0;
  const isEmpty = abacus !== null && abacus.loads.every((r) => r.every((v) => v === null));

  const at = (size: number, level: number) => picked.findIndex((p) => p.size === size && p.level === level);
  const toggle = (size: number, level: number) => setPicked((now) => (at(size, level) >= 0 ? now.filter((p) => p.size !== size || p.level !== level) : [...now, { size, level, count: '1' }]));
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (abacus && usable) onDone({ load, detail: keep ? estimateText({ title: read.data!.title, abacus, lines, load, unit, dayHours }) : null });
  };
  return (
    <Modal
      title="Estimer la charge"
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Annuler</Button>
          <Button variant="primary" type="submit" form={`${id}-form`} disabled={!usable}>Reprendre cette charge</Button>
        </>
      }
    >
      <form id={`${id}-form`} className="estimate-dialog" onSubmit={submit} data-testid="estimate-dialog">
        <FormField label="Abaque" htmlFor={`${id}-abacus`}>
          <select
            id={`${id}-abacus`}
            value={abacusId}
            onChange={(e) => {
              setAbacusId(e.target.value);
              setPicked([]);
            }}
          >
            {abaci.map((a) => <option key={a.id} value={a.id}>{a.title}</option>)}
          </select>
        </FormField>
        <ErrorBanner error={read.error} />
        {!abacus && !read.error && <Spinner />}
        {abacus && how === 'none' && <p className="rule rule-warning" role="status">Cet abaque compte en « {abacus.unit} » et ce projet en « {unit} » : choisissez un autre abaque.</p>}
        {abacus && how !== 'none' && isEmpty && <p className="rule rule-warning" role="status">Cet abaque n’a encore aucune charge. Remplissez-le dans la partie Studio, page « Modèles ».</p>}
        {abacus && how !== 'none' && !isEmpty && (
          <>
            {abacus.note.trim() && <p className="small muted">{abacus.note}</p>}
            <div className="abacus-scroll" role="region" aria-label={`Charges en ${abacus.unit}`} tabIndex={0}>
              <table className="abacus-grid">
                <caption className="sr-only">Cliquez sur les cases qui décrivent le travail.</caption>
                <thead>
                  <tr>
                    <th scope="col">Taille</th>
                    {abacus.levels.map((l) => <th scope="col" key={l}>{l}</th>)}
                  </tr>
                </thead>
                <tbody>
                  {abacus.sizes.map((s, i) => (
                    <tr key={s}>
                      <th scope="row">{s}</th>
                      {abacus.levels.map((l, j) => {
                        const v = abacus.loads[i]![j]!;
                        return (
                          <td key={l}>
                            {v === null ? (
                              <span className="muted">—<span className="sr-only"> pas prévu</span></span>
                            ) : (
                              <button type="button" className="estimate-pick" aria-pressed={at(i, j) >= 0} aria-label={`${s}, ${l} : ${formatAmount(v)} ${abacus.unit}`} onClick={() => toggle(i, j)}>
                                {formatAmount(v)} {abacus.unit}
                              </button>
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {picked.length === 0 && <p className="muted">Cliquez sur la case qui décrit le travail. Plusieurs cases s’additionnent.</p>}
            {picked.length > 0 && (
              <ul className="estimate-lines" aria-label="Cases choisies">
                {picked.map((p, n) => {
                  const name = `${abacus.sizes[p.size]}, ${abacus.levels[p.level]}`;
                  const isGood = isCount(Number(p.count));
                  return (
                    <li key={`${p.size}-${p.level}`}>
                      <input
                        type="number"
                        min={1}
                        max={ABACUS_LIMITS.count}
                        step={1}
                        aria-label={`Combien de fois : ${name}`}
                        aria-invalid={!isGood || undefined}
                        value={p.count}
                        onChange={(e) => setPicked((now) => now.map((x, k) => (k === n ? { ...x, count: e.target.value } : x)))}
                      />
                      <span>× {name}</span>
                      <strong>{isGood ? `${formatAmount(abacus.loads[p.size]![p.level]! * Number(p.count))} ${abacus.unit}` : 'Écrivez un nombre entier.'}</strong>
                    </li>
                  );
                })}
              </ul>
            )}
            {how === 'hours' && (
              <div className="estimate-hours">
                <FormField label="Heures par jour" htmlFor={`${id}-hours`} error={validHours ? undefined : 'Entre 1 et 24.'}>
                  <input id={`${id}-hours`} type="text" inputMode="decimal" value={hours} onChange={(e) => setHours(e.target.value)} />
                </FormField>
              </div>
            )}
            <p className="estimate-total" role="status" data-testid="estimate-total">
              {load === null ? '' : usable ? <><strong>Charge : {formatAmount(load)} {unit}</strong>{value !== null && value !== load && <span className="small muted"> à la place de {formatAmount(value)} {unit}</span>}</> : 'C’est trop court pour être compté dans ce projet.'}
            </p>
            <label className="checkbox">
              <input type="checkbox" checked={keep} onChange={(e) => setKeep(e.target.checked)} /> Garder le détail en commentaire
            </label>
          </>
        )}
      </form>
    </Modal>
  );
}
