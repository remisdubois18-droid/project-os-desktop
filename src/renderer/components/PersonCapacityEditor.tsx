/**
 * Capacités d'une personne (D-328, audit US-012) sur sa fiche : une par unité de charge et par période, communes à tous les projets et au
 * portefeuille. Montrées et modifiées ici (fiche ressource, liste des personnes) comme dans l'onglet « Charge » d'un projet et la charge
 * partagée : c'est la même valeur.
 */
import { useId, useState, type FormEvent } from 'react';
import type { WorkloadPeriodKind } from '../../core/contracts/api/finance';
import type { PersonCapacity } from '../../core/contracts/api/resources';
import { formatAmount } from '../../core/finance/format';
import { periodWordOf, useSavePersonCapacity } from './person-capacity';
import { Button, ErrorBanner } from './ui';

export const CAPACITY_SHARED_RULE =
  'Une seule capacité par personne, par unité et par période : la même dans la rubrique « Charge » de chaque projet et dans la charge partagée du portefeuille. Elle n’est jamais convertie d’une unité ou d’une période à l’autre.';

export function capacityText(c: Pick<PersonCapacity, 'capacity' | 'unit' | 'period'>): string {
  return `${formatAmount(c.capacity)} ${c.unit} par ${periodWordOf(c.period)}`;
}

export function PersonCapacityEditor({
  person,
  capacities,
  unit = 'j',
  period = 'week',
  disabled = false,
}: {
  person: { id: string; name: string };
  capacities: readonly PersonCapacity[];
  /** Unité et période proposées pour une nouvelle saisie (celles du projet d'où l'on vient, sinon jours par semaine). */
  unit?: string;
  period?: WorkloadPeriodKind;
  disabled?: boolean;
}) {
  const id = useId();
  const { save, error, busy } = useSavePersonCapacity();
  const [value, setValue] = useState('');
  const [un, setUn] = useState(unit);
  const [per, setPer] = useState<WorkloadPeriodKind>(period);
  const [invalid, setInvalid] = useState<string | null>(null);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const n = Number(value.replace(',', '.'));
    if (value.trim() === '' || !Number.isFinite(n) || n < 0 || !un.trim()) {
      setInvalid('Saisissez une capacité positive ou nulle et son unité.');
      return;
    }
    setInvalid(null);
    if (await save(person, un.trim(), per, n)) setValue('');
  };
  return (
    <div className="person-capacities" data-person-capacities={person.name}>
      <ErrorBanner error={error} title="Capacité non enregistrée." />
      {capacities.length === 0 ? (
        <p className="small muted" data-person-capacity="aucune">
          Aucune capacité saisie.
        </p>
      ) : (
        <ul className="person-capacity-list">
          {capacities.map((c) => (
            <li key={`${c.unit}:${c.period}`} data-person-capacity={`${c.unit}/${c.period}`}>
              {capacityText(c)}{' '}
              {!disabled && (
                <Button size="sm" variant="ghost" disabled={busy} onClick={() => void save(person, c.unit, c.period, null)} aria-label={`Retirer la capacité de ${person.name} (${c.unit} par ${periodWordOf(c.period)})`}>
                  Retirer
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
      {!disabled && (
        <form className="person-capacity-form" onSubmit={submit}>
          <label htmlFor={`${id}-value`}>Capacité de {person.name}</label>
          <input id={`${id}-value`} type="number" min={0} step="0.5" value={value} onChange={(e) => setValue(e.target.value)} disabled={busy} />
          <label htmlFor={`${id}-unit`} className="sr-only">
            Unité
          </label>
          <input id={`${id}-unit`} value={un} onChange={(e) => setUn(e.target.value)} maxLength={20} size={4} disabled={busy} />
          <label htmlFor={`${id}-period`} className="sr-only">
            Période
          </label>
          <select id={`${id}-period`} value={per} onChange={(e) => setPer(e.target.value as WorkloadPeriodKind)} disabled={busy}>
            <option value="week">par semaine</option>
            <option value="month">par mois</option>
          </select>
          <Button data-shortcut="save" type="submit" size="sm" disabled={busy || value.trim() === ''}>
            Enregistrer
          </Button>
          {invalid && (
            <span className="field-error" role="alert">
              {invalid}
            </span>
          )}
        </form>
      )}
      <p className="small muted">{CAPACITY_SHARED_RULE}</p>
    </div>
  );
}
