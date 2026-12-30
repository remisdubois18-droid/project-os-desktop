/**
 * Fiche ressource (BAO-5, UC-18) : fenêtre ouverte depuis l'onglet « Ressources » d'un projet. Elle réunit ce qui existe déjà — nom,
 * autres écritures, capacité de la personne (D-328 : la seule, commune à tous les projets, modifiable ici), jours de travail — et
 * ce que le chantier ajoute : taux, affectations, charge et coût prévus. Ni classement, ni note, ni comparaison entre personnes.
 */
import { useId, useState, type FormEvent } from 'react';
import type { PersonRate, RateEffect, ResourceCard } from '../../../core/contracts/api/resources';
import { isIsoDate, toIsoDate } from '../../../core/domain/dates';
import { sameName } from '../../../core/domain/workcal-resolve';
import { formatAmount } from '../../../core/finance/format';
import { workloadDaysLabel } from '../../../core/finance/workload';
import { rateHistoryText, rateOn, rateText, RATE_CURRENCY_MAX, RATE_UNIT_MAX, type RateStep, type RateValue } from '../../../core/resources';
import { call, toApiError, type ApiError } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { usePeopleChanged } from '../../components/people-context';
import { PersonCapacityEditor } from '../../components/PersonCapacityEditor';
import { useToast } from '../../components/toast';
import { Button, ErrorBanner, formatDateTime, Modal, Spinner } from '../../components/ui';
import { costText, parseAmount, PROJECT_RATE_NOTE, RATE_RULE, rateEffectText, type RatePeriod, ratePeriods, RATES_HIDDEN, RESOURCES_STATION_NOTE, withoutRate, withRate } from './resources-messages';


type WantedRate = Omit<RateValue, 'amount'> & { amount: number | null; later: RateStep[] };

/**
 * Taux de la personne : ses périodes, puis la saisie. Un nouveau taux part d'une date, aujourd'hui d'office, et laisse le passé tel quel (D-1335) ; « Corriger »
 * change une période en place. Ce qui changerait le coût de temps déjà notés se confirme (D-1336). Devise et unité proposées : celles du projet.
 */
function RateForm({ card, projectId, rate, unit, currency, onSaved }: { card: ResourceCard; projectId: string; rate: PersonRate; unit: string; currency: string; onSaved: () => void }) {
  const toast = useToast();
  const id = useId();
  const today = toIsoDate(new Date());
  const entry = rate.entries.length === 1 ? rate.entries[0]! : null;
  const periods = entry ? ratePeriods(entry, today) : [];
  const now = entry ? rateOn(entry, today) : null;
  const text = (amount: number | undefined) => (amount === undefined ? '' : String(amount).replace('.', ','));
  /** Période corrigée ; `null` : un nouveau taux. */
  const [fixing, setFixing] = useState<RatePeriod | null>(null);
  const [amount, setAmount] = useState(text(now?.amount));
  const [cur, setCur] = useState(now?.currency ?? currency);
  const [un, setUn] = useState(now?.unit ?? unit);
  const [from, setFrom] = useState(today);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const [invalid, setInvalid] = useState<string | null>(null);
  /** Saisie qui changerait le coût de temps déjà notés : à confirmer. */
  const [asked, setAsked] = useState<{ wanted: WantedRate; done: string; effects: RateEffect[]; isNew: boolean } | null>(null);
  const isDated = entry !== null && fixing?.from !== null;

  const write = async (wanted: WantedRate, done: string, { isConfirmed = false, isNew = false } = {}) => {
    setBusy(true);
    setError(null);
    try {
      const params = { personId: card.person.id, amount: wanted.amount, currency: wanted.currency, unit: wanted.unit, later: wanted.later, projectId };
      const effects = isConfirmed ? [] : await call('resources.rateEffect', params);
      if (effects.length > 0) return setAsked({ wanted, done, effects, isNew });
      await call('resources.setRate', params);
      setAsked(null);
      toast.success(done);
      onSaved();
    } catch (e) {
      setError(toApiError(e));
    } finally {
      setBusy(false);
    }
  };
  const edit = (p: RatePeriod | null) => {
    const v = p ?? now!;
    setFixing(p);
    setAmount(text(v.amount));
    setCur(v.currency);
    setUn(v.unit);
    setFrom(p?.from ?? today);
    setInvalid(null);
    setAsked(null);
  };
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setAsked(null);
    const value = parseAmount(amount);
    if (value === null || Number.isNaN(value)) return setInvalid('Saisissez un montant positif ou nul (par exemple 450).');
    if (!cur.trim() || !un.trim()) return setInvalid('Indiquez la devise et l’unité de charge du taux.');
    if (isDated && !isIsoDate(from)) return setInvalid('Indiquez le premier jour où ce taux vaut.');
    if (isDated && from !== fixing?.from && periods.some((p) => p.from === from)) return setInvalid('Un autre taux commence déjà ce jour-là : choisissez une autre date, ou corrigez-le.');
    setInvalid(null);
    const typed = { amount: value, currency: cur.trim(), unit: un.trim() };
    const wanted = entry ? withRate(periods, typed, isDated ? from : null, fixing?.from) : { ...typed, later: [] };
    await write(wanted, `Taux de ${card.person.name} enregistré`, { isNew: entry !== null && !fixing });
  };
  const clear = () => void write({ amount: null, currency: cur.trim() || currency, unit: un.trim() || unit, later: [] }, `Taux de ${card.person.name} retiré`);

  return (
    <>
      <ErrorBanner error={error} title="Taux non enregistré." />
      {rate.conflict && (
        <div className="finance-ignored" role="note" data-resources="taux-fusion">
          <p>
            <strong>Deux taux depuis une fusion : aucun n’est appliqué</strong> tant qu’un seul n’est pas choisi. Gardez l’un des deux, ou saisissez-en un autre ci-dessous.
          </p>
          <ul>
            {rate.entries.map((e) => (
              <li key={e.sourcePersonId}>
                {rateHistoryText(e)} — saisi le {formatDateTime(e.updatedAt)} par {e.updatedBy}{' '}
                <Button size="sm" disabled={busy} onClick={() => void write(e, `Taux de ${card.person.name} choisi`)} data-resources="garder-taux">
                  Garder {rateHistoryText(e)}
                </Button>
              </li>
            ))}
          </ul>
        </div>
      )}
      {entry && now && (
        <p data-resources="taux-actuel">
          <strong>Taux actuel : {rateText(now)}</strong>
          <span className="small muted">
            {' '}
            — saisi le {formatDateTime(entry.updatedAt)} par {entry.updatedBy}.
          </span>
        </p>
      )}
      {periods.length > 0 && (
        <ul className="resources-periods" aria-label="Taux par période" data-resources="taux-periodes">
          {periods.map((p) => (
            <li key={p.from ?? 'debut'} data-from={p.from ?? 'debut'} aria-current={p.current ? 'true' : undefined}>
              <span>
                {rateText(p)}, {p.when}
              </span>
              <Button size="sm" disabled={busy} onClick={() => edit(p)} aria-label={`Corriger ${rateText(p)}, ${p.when}`}>
                Corriger
              </Button>
              {p.from !== null && (
                <Button size="sm" disabled={busy} onClick={() => void write(withoutRate(periods, p.from!), `Taux de ${card.person.name} enregistré`)} aria-label={`Retirer ${rateText(p)}, ${p.when}`}>
                  Retirer
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
      {entry && <h4>{fixing ? `Corriger le taux ${fixing.when}` : 'Nouveau taux'}</h4>}
      <form className="resources-rate-form" onSubmit={submit} onChange={() => setAsked(null)} data-resources="taux-saisie">
        <div>
          <label htmlFor={`${id}-amount`}>Taux (montant)</label>
          <input id={`${id}-amount`} inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} disabled={busy} aria-invalid={invalid ? true : undefined} aria-describedby={invalid ? `${id}-error` : undefined} />
        </div>
        <div>
          <label htmlFor={`${id}-currency`}>Devise</label>
          <input id={`${id}-currency`} className="resources-short" value={cur} maxLength={RATE_CURRENCY_MAX} onChange={(e) => setCur(e.target.value)} disabled={busy} />
        </div>
        <div>
          <label htmlFor={`${id}-unit`}>Par (unité de charge)</label>
          <input id={`${id}-unit`} className="resources-short" value={un} maxLength={RATE_UNIT_MAX} onChange={(e) => setUn(e.target.value)} disabled={busy} />
        </div>
        {isDated && (
          <div>
            <label htmlFor={`${id}-from`}>À partir du</label>
            <input id={`${id}-from`} type="date" min="2000-01-01" max="2999-12-31" value={from} onChange={(e) => setFrom(e.target.value)} disabled={busy} />
          </div>
        )}
        <Button data-shortcut="save" type="submit" variant="primary" disabled={busy}>
          Enregistrer le taux
        </Button>
        {fixing && (
          <Button disabled={busy} onClick={() => edit(null)}>
            Ne pas corriger
          </Button>
        )}
        {rate.entries.length > 0 && !fixing && (
          <Button disabled={busy} onClick={clear} data-resources="retirer-taux">
            {periods.length > 1 ? 'Retirer tous les taux' : 'Retirer le taux'}
          </Button>
        )}
        {invalid && (
          <span id={`${id}-error`} className="field-error" role="alert">
            {invalid}
          </span>
        )}
      </form>
      {asked && (
        <div className="finance-ignored" role="alert" data-resources="taux-effet">
          {asked.effects.map((e) => (
            <p key={`${e.unit} ${e.currency}`}>
              <strong>{rateEffectText(e)}</strong>
            </p>
          ))}
          {asked.isNew && <p>Pour garder ces coûts, donnez au nouveau taux une date de début plus tardive.</p>}
          <Button size="sm" autoFocus disabled={busy} onClick={() => setAsked(null)}>
            Revenir à la saisie
          </Button>{' '}
          <Button size="sm" disabled={busy} onClick={() => void write(asked.wanted, asked.done, { isConfirmed: true })}>
            Recompter et enregistrer
          </Button>
        </div>
      )}
      <p className="small muted">{card.rateScope === 'project' ? PROJECT_RATE_NOTE : RATE_RULE}</p>
    </>
  );
}

/** Capacité de la personne (D-328 : la seule, celle de sa fiche) ; jours de travail et reste en retard dans ce projet. */
function Capacities({ card, projectId, projectName }: { card: ResourceCard; projectId: string; projectName: string }) {
  const names = [card.person.name, ...card.person.aliases];
  const mine = (resource: string | null) => resource !== null && names.some((n) => sameName(n, resource));
  const workload = useQuery(() => call('finance.workload', { projectId }), [projectId, card.person.id], (n) => n.some((x) => x.projectId === projectId || x.entityKind.startsWith('workcal')));
  const w = workload.data;
  const row = w?.configured ? w.resources.find((r) => mine(r.resource)) : undefined;
  return (
    <>
      <dl data-resources="capacites">
        <dt>Capacité</dt>
        <dd data-resources="capacite">
          <PersonCapacityEditor person={card.person} capacities={card.capacities} unit={w?.configured ? w.unit : undefined} period={w?.configured && w.period ? w.period : undefined} />
        </dd>
        <dt>Jours de travail</dt>
        <dd data-resources="jours">{row?.days ? workloadDaysLabel(row.days) : 'dits dans la rubrique « Charge » dès que la personne porte un élément du projet'}</dd>
        {/* Mandat D-288, tranche l4-1b (EXT-C-a) : reste en retard de la personne dans ce projet (`late`, rendu par le serveur), à part de sa capacité. */}
        <dt>Reste en retard dans « {projectName} »</dt>
        <dd data-resources="reste-retard">
          {!w || !w.configured
            ? 'non lu'
            : row?.late
              ? `${formatAmount(row.late)} ${w.unit} à replanifier : sa fin est passée, ce reste est compté « non planifié » dans la charge de ce projet. Il s’arbitre dans la rubrique « Temps » du projet, section « À replanifier ».`
              : 'aucun reste en retard dans ce projet'}
        </dd>
      </dl>
    </>
  );
}

export function ResourceCardDialog({ personId, projectId, projectName, unit, currency, onClose }: { personId: string; projectId: string; projectName: string; unit: string; currency: string; onClose: () => void }) {
  const q = useQuery(
    () => call('resources.person', { personId, projectId }),
    [personId, projectId],
    (n) => n.some((x) => x.entityKind.startsWith('resource_') || x.entityKind === 'item' || x.entityKind === 'project' || x.entityKind === 'workspace'),
  );
  usePeopleChanged(q.reload);
  const card = q.data;
  return (
    <Modal title={card ? `Fiche ressource — ${card.person.name}` : 'Fiche ressource'} onClose={onClose} wide>
      <div className="resources-card" data-resources="fiche">
        <ErrorBanner error={q.error} title="Impossible de lire la fiche ressource." />
        {q.loading && !card && !q.error && <Spinner />}
        {card && (
          <>
            <dl data-resources="identite">
              <dt>Nom</dt>
              <dd>{card.person.name}</dd>
              <dt>Autres écritures</dt>
              <dd>{card.person.aliases.length ? card.person.aliases.join(', ') : 'aucune'}</dd>
            </dl>

            <h3>Taux</h3>
            {card.rateScope === 'hidden' ? (
              <p className="muted small" data-resources="taux-reserves">
                {RATES_HIDDEN}
              </p>
            ) : (
              <RateForm key={JSON.stringify(card.rate)} card={card} projectId={projectId} rate={card.rate} unit={unit} currency={currency} onSaved={q.reload} />
            )}

            <h3>Capacités et jours de travail</h3>
            <Capacities card={card} projectId={projectId} projectName={projectName} />

            <h3>Charge et coût prévus par projet</h3>
            {card.projects.length === 0 ? (
              <p className="muted small">Aucune charge prévue ni affectation dans vos projets.</p>
            ) : (
              <div className="table-wrap">
                <table aria-label="Charge et coût prévus par projet" className="table" data-resources="fiche-projets">
                  <thead>
                    <tr>
                      <th scope="col">Projet</th>
                      <th scope="col" className="finance-num">
                        Charge prévue
                      </th>
                      <th scope="col" className="finance-num">
                        Coût prévu
                      </th>
                      <th scope="col">Affectations</th>
                    </tr>
                  </thead>
                  <tbody>
                    {card.projects.map((p) => (
                      <tr key={p.projectId} data-project={p.name}>
                        <th scope="row">{p.name}</th>
                        <td className="finance-num">
                          {formatAmount(p.load)} {p.unit}
                        </td>
                        <td className="finance-num" data-resources="fiche-cout">
                          {costText(p.cost, p.currency, p.unit)}
                          {p.cost.rateNote && <span className="small muted" style={{ display: 'block' }}>{p.cost.rateNote}</span>}
                        </td>
                        <td>
                          {p.assignments.length === 0
                            ? 'aucune (charge des éléments dont elle est la personne)'
                            : p.assignments.map((x) => `${x.ref} ${x.title} : ${formatAmount(x.percent)} %${x.load !== null ? ` (${formatAmount(x.load)} ${p.unit})` : ''}`).join(' ; ')}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <p className="small muted" role="note">
              {RESOURCES_STATION_NOTE}
            </p>
          </>
        )}
      </div>
    </Modal>
  );
}
