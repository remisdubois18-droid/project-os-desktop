/**
 * Fiche ressource (BAO-5, UC-18) : fenêtre ouverte depuis l'onglet « Ressources » d'un projet. Elle réunit ce qui existe déjà — nom,
 * autres écritures, compte lié, capacités du projet et partagée **en lecture**, jours de travail — et ce que le chantier ajoute : taux,
 * affectations, charge et coût prévus. Aucune troisième source de capacité ; ni classement, ni note, ni comparaison entre personnes.
 * Le taux et les coûts ne s'affichent qu'avec le droit des taux (le serveur ne les rend pas sinon) ; toute lecture facultative passe
 * par `callIfAllowed` : jamais un appel « pour voir », qui inscrirait un refus au Journal.
 */
import { useId, useState, type FormEvent } from 'react';
import type { PersonRate, ResourceCard } from '../../../core/contracts/api/resources';
import { sameName } from '../../../core/domain/workcal-resolve';
import { formatAmount } from '../../../core/finance/format';
import { workloadDaysLabel } from '../../../core/finance/workload';
import { rateText, RATE_CURRENCY_MAX, RATE_UNIT_MAX } from '../../../core/resources';
import { call, toApiError, type ApiError } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { usePeopleChanged } from '../../components/people-context';
import { callIfAllowed } from '../../components/permissions';
import { NoRightNote } from '../../components/pilot-rights';
import { useToast } from '../../components/toast';
import { Button, ErrorBanner, formatDateTime, Modal, Spinner } from '../../components/ui';
import { CAPACITY_RULE, costText, NO_RATE_ACCESS, parseAmount, RATE_RULE, RESOURCES_STATION_NOTE } from './resources-messages';

const periodWord = (p: string | null) => (p === 'week' ? 'semaine' : p === 'month' ? 'mois' : 'période');

/** Saisie du taux : montant, devise, unité de charge (proposées : celles du projet d'où la fiche est ouverte). */
function RateForm({ card, rate, unit, currency, onSaved }: { card: ResourceCard; rate: PersonRate; unit: string; currency: string; onSaved: () => void }) {
  const toast = useToast();
  const id = useId();
  const current = rate.entries.length === 1 ? rate.entries[0]! : null;
  const [amount, setAmount] = useState(current ? String(current.amount).replace('.', ',') : '');
  const [cur, setCur] = useState(current?.currency ?? currency);
  const [un, setUn] = useState(current?.unit ?? unit);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const [invalid, setInvalid] = useState<string | null>(null);
  const save = async (value: number | null, c: string, u: string, done: string) => {
    setBusy(true);
    setError(null);
    try {
      await call('resources.setRate', { personId: card.person.id, amount: value, currency: c, unit: u });
      toast.success(done);
      onSaved();
    } catch (e) {
      setError(toApiError(e));
    } finally {
      setBusy(false);
    }
  };
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const value = parseAmount(amount);
    if (value === null || Number.isNaN(value)) return setInvalid('Saisissez un montant positif ou nul (par exemple 450).');
    if (!cur.trim() || !un.trim()) return setInvalid('Indiquez la devise et l’unité de charge du taux.');
    setInvalid(null);
    await save(value, cur.trim(), un.trim(), `Taux de ${card.person.name} enregistré`);
  };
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
                {rateText(e)} — saisi le {formatDateTime(e.updatedAt)} par {e.updatedBy}{' '}
                <Button size="sm" disabled={busy} onClick={() => void save(e.amount, e.currency, e.unit, `Taux de ${card.person.name} choisi`)} data-resources="garder-taux">
                  Garder {rateText(e)}
                </Button>
              </li>
            ))}
          </ul>
        </div>
      )}
      <form className="resources-rate-form" onSubmit={submit} data-resources="taux-saisie">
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
        <Button type="submit" variant="primary" disabled={busy}>
          Enregistrer le taux
        </Button>
        {rate.entries.length > 0 && (
          <Button disabled={busy} onClick={() => void save(null, cur.trim() || currency, un.trim() || unit, `Taux de ${card.person.name} retiré`)} data-resources="retirer-taux">
            Retirer le taux
          </Button>
        )}
        {invalid && (
          <span id={`${id}-error`} className="field-error" role="alert">
            {invalid}
          </span>
        )}
      </form>
      {current && (
        <p className="small muted" data-resources="taux-actuel">
          Taux actuel : {rateText(current)} — saisi le {formatDateTime(current.updatedAt)} par {current.updatedBy}.
        </p>
      )}
      <p className="small muted">{RATE_RULE}</p>
    </>
  );
}

/** Capacités existantes de la personne, en lecture : celle du projet (appliquée dans sa charge) et la capacité partagée du portefeuille. */
function Capacities({ card, projectId, projectName }: { card: ResourceCard; projectId: string; projectName: string }) {
  const names = [card.person.name, ...card.person.aliases];
  const mine = (resource: string | null) => resource !== null && names.some((n) => sameName(n, resource));
  const workload = useQuery(() => callIfAllowed('finance.workload', { projectId }, projectId), [projectId, card.person.id], (n) => n.some((x) => x.projectId === projectId || x.entityKind.startsWith('workcal')));
  const shared = useQuery(() => callIfAllowed('portfolio.capacities', undefined), [card.person.id], (n) => n.some((x) => x.entityKind === 'portfolio_capacity'));
  const w = workload.data;
  const row = w?.configured ? w.resources.find((r) => mine(r.resource)) : undefined;
  const sharedRows = (shared.data ?? []).filter((c) => mine(c.resource));
  return (
    <>
      <dl data-resources="capacites">
        <dt>Capacité du projet « {projectName} »</dt>
        <dd data-resources="capacite-projet">
          {!w || !w.configured ? 'non lue' : row && row.capacity !== null ? `${formatAmount(row.capacity)} ${w.unit} par ${periodWord(w.period)} — appliquée dans la charge de ce projet` : 'aucune capacité saisie dans l’onglet « Charge »'}
        </dd>
        <dt>Capacité partagée (portefeuille)</dt>
        <dd data-resources="capacite-partagee">
          {shared.data === null || shared.data === undefined
            ? 'non lue'
            : sharedRows.length === 0
              ? 'aucune capacité partagée saisie'
              : sharedRows.map((c) => `${formatAmount(c.capacity)} ${c.unit} par ${periodWord(c.period)}`).join(' ; ') + ' — appliquée dans la charge partagée seulement'}
        </dd>
        <dt>Jours de travail</dt>
        <dd data-resources="jours">{row?.days ? workloadDaysLabel(row.days) : 'dits dans l’onglet « Charge » dès que la personne porte un élément du projet'}</dd>
        {/* Mandat D-288, tranche l4-1b (EXT-C-a) : reste en retard de la personne dans ce projet (`late`, rendu par le serveur), à part de sa capacité. */}
        <dt>Reste en retard dans « {projectName} »</dt>
        <dd data-resources="reste-retard">
          {!w || !w.configured
            ? 'non lu'
            : row?.late
              ? `${formatAmount(row.late)} ${w.unit} à replanifier : sa fin est passée, ce reste est compté « non planifié » dans la charge de ce projet. Il s’arbitre dans l’onglet « Temps » du projet, section « À replanifier ».`
              : 'aucun reste en retard dans ce projet'}
        </dd>
      </dl>
      <p className="small muted" role="note" data-resources="capacite-appliquee">
        {CAPACITY_RULE}
      </p>
    </>
  );
}

export function ResourceCardDialog({ personId, projectId, projectName, unit, currency, onClose }: { personId: string; projectId: string; projectName: string; unit: string; currency: string; onClose: () => void }) {
  const q = useQuery(
    () => callIfAllowed('resources.person', { personId }),
    [personId],
    (n) => n.some((x) => x.entityKind.startsWith('resource_') || x.entityKind === 'item' || x.entityKind.startsWith('access_') || x.entityKind === 'workspace'),
  );
  usePeopleChanged(q.reload);
  const card = q.data;
  return (
    <Modal title={card ? `Fiche ressource — ${card.person.name}` : 'Fiche ressource'} onClose={onClose} wide>
      <div className="resources-card" data-resources="fiche">
        <ErrorBanner error={q.error} title="Impossible de lire la fiche ressource." />
        {q.loading && !card && !q.error && <Spinner />}
        {card === null && <NoRightNote>Vous n’avez pas le droit de lire la fiche d’une ressource.</NoRightNote>}
        {card && (
          <>
            <dl data-resources="identite">
              <dt>Nom</dt>
              <dd>{card.person.name}</dd>
              <dt>Autres écritures</dt>
              <dd>{card.person.aliases.length ? card.person.aliases.join(', ') : 'aucune'}</dd>
              <dt>Compte lié</dt>
              <dd>{card.person.accountId ? 'liée à un compte de l’équipe' : 'aucun compte lié'}</dd>
            </dl>

            <h3>Taux</h3>
            {card.rateAccess && card.rate ? <RateForm key={JSON.stringify(card.rate)} card={card} rate={card.rate} unit={unit} currency={currency} onSaved={q.reload} /> : <NoRightNote>{NO_RATE_ACCESS}</NoRightNote>}

            <h3>Capacités et jours de travail (lecture)</h3>
            <Capacities card={card} projectId={projectId} projectName={projectName} />

            <h3>Charge {card.rateAccess ? 'et coût prévus ' : 'prévue '}par projet</h3>
            {card.projects.length === 0 ? (
              <p className="muted small">Aucune charge prévue ni affectation dans les projets que vous lisez.</p>
            ) : (
              <div className="table-wrap">
                <table className="table" data-resources="fiche-projets">
                  <thead>
                    <tr>
                      <th scope="col">Projet</th>
                      <th scope="col" className="finance-num">
                        Charge prévue
                      </th>
                      {card.rateAccess && (
                        <th scope="col" className="finance-num">
                          Coût prévu
                        </th>
                      )}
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
                        {card.rateAccess && (
                          <td className="finance-num" data-resources="fiche-cout">
                            {p.cost ? costText(p.cost, p.currency, p.unit) : '—'}
                            {p.cost?.rateNote && <span className="small muted" style={{ display: 'block' }}>{p.cost.rateNote}</span>}
                          </td>
                        )}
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
              Les projets et les éléments listés sont ceux que vous lisez. {RESOURCES_STATION_NOTE}
            </p>
          </>
        )}
      </div>
    </Modal>
  );
}
