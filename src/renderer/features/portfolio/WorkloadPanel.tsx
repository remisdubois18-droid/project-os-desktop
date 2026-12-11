/**
 * Charge partagée : charge par ressource et par période sur l'ensemble des projets (règle de l'onglet « Charge »
 * de chaque projet), détail par projet et par objet, capacité partagée saisie ici, surcharge signalée par un texte
 * et une marque (jamais la seule couleur), charge non planifiée visible.
 * Capacité appliquée (décision R-12, écart EC-36) : la capacité partagée ; l'écran le dit, et rappelle à titre
 * d'information la capacité de chaque projet pour la même ressource (celle de son onglet « Charge »), jamais appliquée ici.
 * Mandat D-288, tranche l4-1 (EXT-C-a, L4.9-e) : sous chaque personne, le disponible de la période du jour (capacité partagée moins charge
 * prévue) et, à part, le reste en retard « à replanifier » ; disponible par période dans les cellules ; enveloppe de chaque projet (sa capacité,
 * R-12 ; choix de la session, à confirmer) avec sa charge et son disponible de la période ; liste « En retard, à replanifier » séparée de la charge
 * sans date, chaque ligne menant à l'onglet « Temps » du projet (section « À replanifier »). Aucun calcul à l'écran : les nombres viennent du serveur.
 * Mandat D-288, tranche l4-2 (L4.9-b, c, d, f, EXT-C-b) : « Simuler un arbitrage » sous chaque personne chargée ouvre la simulation (report,
 * réaffectation, reprise du retard) comparée à l'état actuel ; rien n'est écrit. À côté du reste en retard d'une personne, « Simuler la reprise cette
 * semaine » (EXT-C-b) ouvre la même fenêtre avec la reprise de tout son reste en retard déjà composée.
 * Mandat D-288, tranche l4-5 (S12-a à S12-d) : « Relève… » sur la ligne de chaque personne, et « Relève d'une personne… » en tête (personne sans
 * charge), ouvrent la relève d'une personne indisponible (`HandoverDialog`) ; après une relève, la ligne de la personne qui reprend le dit.
 */
import { useState, type FormEvent } from 'react';
import type { WorkloadPeriodKind } from '../../../core/contracts/api/finance';
import type { SharedContribution, SharedResource, SharedWorkload, SharedWorkloadGroup } from '../../../core/contracts/api/portfolio';
import type { ChangeNotice } from '../../../core/contracts/entities';
import { formatAmount } from '../../../core/finance/format';
import { workloadCapacityLabel, workloadDaysLabel } from '../../../core/finance/workload';
import { currentPeriodText, lateRemainingText } from '../../../core/portfolio/workload';
import { call, toApiError, type ApiError } from '../../api/client';
import { MergeProposals, usePeopleChanged } from '../../components/people-context';
import { useQuery } from '../../api/hooks';
import { Button, ErrorBanner, Spinner } from '../../components/ui';
import { useToast } from '../../components/toast';
import { NotApplicable, Rules, SourceLink } from './shared';
import { permissionFor } from '../../components/permissions';
import { NoRightNote } from '../../components/pilot-rights';
import { WorkloadScenarioDialog } from './WorkloadScenarioDialog';
import { HandoverDialog, type HandoverDone } from './HandoverDialog';
import { takenOverLine } from '../../../core/resources/handover';

function useSaveCapacity() {
  const toast = useToast();
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  const save = async (resource: string, unit: string, period: WorkloadPeriodKind, capacity: number | null): Promise<boolean> => {
    setBusy(true);
    setError(null);
    try {
      await call('portfolio.setCapacity', { resource, unit, period, capacity });
      toast.success(capacity === null ? `Capacité partagée de ${resource.trim()} retirée` : `Capacité partagée de ${resource.trim()} enregistrée`);
      return true;
    } catch (e) {
      setError(toApiError(e));
      return false;
    } finally {
      setBusy(false);
    }
  };
  return { save, error, busy };
}

const slug = (s: string) => s.replace(/\W+/g, '-');

/**
 * Mandat D-288, tranche l4-1 (L4.9-e) : enveloppe de chaque projet pour la période du jour — sa capacité (onglet « Charge » du projet, R-12),
 * sa charge prévue et son disponible, tels que l'onglet « Charge » du projet les calcule ; seulement pour un projet de même unité et de même
 * période que le tableau. Information : la capacité appliquée ici reste la capacité partagée.
 */
function EnvelopeLine({ r, unit, period, periods, capacities }: { r: SharedResource; unit: string; period: WorkloadPeriodKind; periods: SharedWorkloadGroup['periods']; capacities: ProjectCapacity[] }) {
  if (!r.current) return null;
  const current = r.current;
  const same = capacities.filter((c) => c.period === period);
  if (same.length === 0) return null;
  // Période du jour dans le tableau (même libellé) ; absente : aucune charge prévue sur cette période, dans aucun projet.
  const key = periods.find((p) => p.label === current.label)?.key;
  return (
    <span className="portfolio-project-capacity muted small" data-portfolio="enveloppes" style={{ display: 'block' }}>
      Enveloppe de chaque projet, {current.label.charAt(0).toLowerCase() + current.label.slice(1)} (capacité du projet, non appliquée ici) :{' '}
      {same
        .map((c) => {
          const cell = key === undefined ? undefined : c.cells.find((x) => x.period === key);
          const envelope = `${formatAmount(cell?.capacity ?? c.capacity)} ${unit}`;
          if (!cell || cell.load === 0) return `${c.projectName} : enveloppe ${envelope}, aucune charge prévue`;
          const rest =
            cell.available === undefined ? '' : cell.available >= 0 ? `, ${formatAmount(cell.available)} ${unit} disponible` : `, dépassement de ${formatAmount(-cell.available)} ${unit}`;
          return `${c.projectName} : ${formatAmount(cell.load)} ${unit} prévus pour une enveloppe de ${envelope}${rest}`;
        })
        .join(' · ')}
    </span>
  );
}

/**
 * Mandat D-288, tranche l4-1 (EXT-C-a) : éléments dont le reste est en retard (fin passée) — chacun mène à l'onglet « Temps » de son projet, section
 * « À replanifier », où une date peut être proposée et appliquée (rien ne change sans accord).
 */
function LateList({ items, unit }: { items: SharedContribution[]; unit: string }) {
  if (items.length === 0) return null;
  return (
    <div className="portfolio-unscheduled" data-portfolio="a-replanifier">
      <h4>En retard, à replanifier</h4>
      <p className="muted small">
        Leur fin est passée : leur reste n’est reporté sur aucune période et n’entre pas dans le disponible. Il attend un arbitrage dans l’onglet « Temps » du
        projet, section « À replanifier » ; rien ne change sans votre accord.
      </p>
      <ul>
        {items.map((x, i) => (
          <li key={`${x.projectId}:${x.itemId}:${i}`}>
            <SourceLink projectId={x.projectId} tab="tab:timesheets" label={`${x.projectName} · ${x.ref} ${x.title} : ${formatAmount(x.load)} ${unit} en retard — ouvrir « À replanifier » (onglet « Temps » du projet)`}>
              {x.projectName} · {x.ref} {x.title}
            </SourceLink>{' '}
            : {formatAmount(x.load)} {unit}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Capacité appliquée dans un projet (onglet « Charge » du projet) pour une ressource. */
interface ProjectCapacity {
  resource: string;
  projectId: string;
  projectName: string;
  capacity: number;
  unit: string;
  period: WorkloadPeriodKind | null;
  /**
   * Mandat D-288, tranche l4-1 (L4.9-e) : cellules de la ressource dans l'onglet « Charge » du projet (charge du projet, capacité de la période si
   * réduite, disponible calculé par le serveur) — l'enveloppe du projet est sa capacité existante (R-12 ; choix de la session, à confirmer).
   */
  cells: { period: string; load: number; capacity?: number | undefined; available?: number | undefined }[];
}

/**
 * Capacités appliquées dans chaque projet retenu, lues par l'API du module Budget et charge (règle de l'onglet
 * « Charge », unité et période de la méthode du projet) ; information seulement. Un projet illisible est omis.
 */
function useProjectCapacities(projects: SharedWorkload['projects'] | undefined): ProjectCapacity[] {
  const configured = (projects ?? []).filter((p) => p.configured);
  const q = useQuery<ProjectCapacity[]>(
    async () => {
      const out: ProjectCapacity[] = [];
      for (const p of configured) {
        try {
          const wl = await call('finance.workload', { projectId: p.projectId });
          if (!wl.configured) continue;
          for (const r of wl.resources) {
            if (r.resource === null || r.capacity === null) continue;
            out.push({ resource: r.resource.trim(), projectId: p.projectId, projectName: p.projectName, capacity: r.capacity, unit: wl.unit, period: wl.period, cells: r.cells });
          }
        } catch {
          // Information seulement : la charge partagée reste juste sans ce rappel.
        }
      }
      return out;
    },
    [configured.map((p) => p.projectId).join('|')],
    (n: ChangeNotice[]) => n.some((x) => x.entityKind === 'finance_capacity' || x.entityKind === 'project'),
  );
  return q.data ?? [];
}

/** Aide du bouton « Enregistrer » sur une valeur inchangée, en espace d'équipe (tranche T6, relecture du second tour). */
const RESEND_HELP = 'Enregistrer de nouveau envoie la valeur au point de synchronisation (après un refus, par exemple).';

/**
 * Bouton « Enregistrer » d'une capacité partagée (tranche T6 de la fiche `sync-documents`, relectures du second et du
 * troisième tour). Espace d'équipe : actif aussi sur une valeur inchangée — une nouvelle saisie de la valeur affichée est
 * captée et envoyée au point (seule issue à l'écran après un refus « droit retiré » pris acte), aide dite au bouton ;
 * jamais pour un retrait d'une capacité absente (rien d'écrit ni d'envoyé : limite écrite). Mode individuel inchangé :
 * inactif tant que la valeur ne change pas. Le mode de l'espace est lu par le bouton lui-même (`access.status`, toujours
 * permis ; relu à un changement des accès) : rien d'autre de l'écran ne change.
 */
function SaveCapacityButton({ id, unchanged, empty, disabled }: { id: string; unchanged: boolean; empty: boolean; disabled: boolean }) {
  const team = useQuery(
    () => call('access.status'),
    [],
    (n: ChangeNotice[]) => n.some((x) => x.entityKind.startsWith('access_') || x.entityKind === 'workspace'),
  ).data?.team === true;
  const resend = team && unchanged && !empty;
  return (
    <>
      <Button type="submit" size="sm" disabled={disabled || (unchanged && !resend)} title={resend ? RESEND_HELP : undefined} aria-describedby={resend ? `${id}-resend` : undefined}>
        Enregistrer
      </Button>
      {resend && (
        <span id={`${id}-resend`} className="sr-only">
          {RESEND_HELP}
        </span>
      )}
    </>
  );
}

function CapacityInput({ r, unit, periodWord, disabled, onSave }: { r: SharedResource; unit: string; periodWord: string; disabled: boolean; onSave: (v: number | null) => Promise<boolean> }) {
  const initial = r.capacity === null ? '' : String(r.capacity);
  const [value, setValue] = useState(initial);
  const id = `portfolio-capacity-${slug(unit)}-${slug(r.label)}`;
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const n = value.trim() === '' ? null : Number(value.replace(',', '.'));
    if (n !== null && !Number.isFinite(n)) return;
    await onSave(n);
  };
  return (
    <form className="portfolio-capacity" onSubmit={submit}>
      <label htmlFor={id} className="sr-only">
        Capacité partagée de {r.label} ({unit} par {periodWord})
      </label>
      <input id={id} type="number" min={0} step="0.5" value={value} onChange={(e) => setValue(e.target.value)} disabled={disabled} placeholder="—" />
      <SaveCapacityButton id={id} unchanged={value.trim() === initial} empty={initial === ''} disabled={disabled} />
    </form>
  );
}

function GroupTable({
  g,
  period,
  warned,
  projectCapacities,
  canEdit,
  onSimulate,
  onHandover,
  taken,
}: {
  g: SharedWorkloadGroup;
  period: WorkloadPeriodKind;
  warned: Set<string>;
  projectCapacities: ProjectCapacity[];
  canEdit: boolean;
  onSimulate: (resource: string, unit: string, catchUpLate?: boolean) => void;
  /** Mandat D-288, tranche l4-5 : relève de la personne de la ligne. */
  onHandover: (resource: string) => void;
  /** Dernière relève faite depuis cet écran (dite sur la ligne de la personne qui reprend), `null` sans relève ou après « Annuler ». */
  taken: HandoverDone | null;
}) {
  const { save, error, busy } = useSaveCapacity();
  const periodWord = period === 'week' ? 'semaine' : 'mois';
  const perProject = (resource: string) => projectCapacities.filter((c) => c.unit === g.unit && c.resource === resource.trim());
  const label = (key: string) => g.periods.find((p) => p.key === key)?.label ?? key;
  return (
    <section className="portfolio-block" data-portfolio-unit={g.unit} aria-labelledby={`portfolio-wl-${slug(g.unit)}`}>
      <h3 id={`portfolio-wl-${slug(g.unit)}`}>
        Charge en {g.unit} par ressource et par {periodWord}
      </h3>
      <ErrorBanner error={error} title="Capacité non enregistrée." />
      <div className="table-wrap">
        <table className="table portfolio-workload">
          <thead>
            <tr>
              <th scope="col">Ressource</th>
              <th scope="col">
                Capacité partagée, appliquée ici ({g.unit} / {periodWord})
              </th>
              {g.periods.map((p) => (
                <th scope="col" key={p.key} className="portfolio-num">
                  {p.label}
                </th>
              ))}
              <th scope="col" className="portfolio-num">
                Non planifiée
              </th>
              <th scope="col" className="portfolio-num">
                Total
              </th>
            </tr>
          </thead>
          <tbody>
            {g.resources.map((r) => (
              <tr key={r.label} data-resource={r.label}>
                <th scope="row">
                  {r.label}
                  {r.overloadedPeriods > 0 && <span className="portfolio-flag portfolio-flag-danger">Surcharge</span>}
                  {r.byProject.length > 1 && <span className="portfolio-flag portfolio-flag-warning">{r.byProject.length} projets : homonymie possible</span>}
                  {r.resource !== null && warned.has(r.resource) && <span className="portfolio-flag portfolio-flag-warning">écriture voisine</span>}
                  {/* Origine des jours de travail comptés (CAL-g, D-136 Q1) : le serveur compte, l'écran le dit. */}
                  {r.days && (
                    <span className="portfolio-days muted small" data-portfolio="jours-ressource" style={{ display: 'block', fontWeight: 'normal' }}>
                      {workloadDaysLabel(r.days)}
                    </span>
                  )}
                  {/* Mandat D-288, tranche l4-1 (EXT-C-a) : disponible de la période du jour et, à part, reste en retard à replanifier.
                      Ligne « Sans ressource » : capacité sans objet, donc aucune phrase de disponible ; seul le retard est dit. */}
                  {r.current && (
                    <span data-portfolio="dette" style={{ display: 'block', fontWeight: 'normal' }}>
                      {r.resource !== null && (
                        <span data-portfolio="disponible-courant" style={{ display: 'block' }}>
                          {currentPeriodText(r.current, g.unit, period)}
                        </span>
                      )}
                      {lateRemainingText(r.late, g.unit) && (
                        <span data-portfolio="retard" className="portfolio-flag portfolio-flag-warning" style={{ display: 'inline-block', marginLeft: 0 }}>
                          {lateRemainingText(r.late, g.unit)}
                        </span>
                      )}
                      {/* Mandat D-288, tranche l4-2 (EXT-C-b) : reprise de tout le reste en retard de la personne, simulée avant toute écriture. */}
                      {r.resource !== null && (r.late ?? 0) > 0 && (
                        <Button
                          size="sm"
                          data-portfolio="simuler-reprise"
                          onClick={() => onSimulate(r.resource!, g.unit, true)}
                          aria-label={`Simuler la reprise du retard de ${r.label} ${period === 'week' ? 'cette semaine' : 'ce mois-ci'} (${g.unit})`}
                        >
                          Simuler la reprise {period === 'week' ? 'cette semaine' : 'ce mois-ci'}
                        </Button>
                      )}
                    </span>
                  )}
                  {/* Mandat D-288, tranche l4-2 : simulation d'un report, d'une réaffectation ou de la reprise du retard, sans rien écrire. */}
                  {r.resource !== null && (r.total > 0 || (r.late ?? 0) > 0) && (
                    <Button size="sm" data-portfolio="simuler" onClick={() => onSimulate(r.resource!, g.unit)} aria-label={`Simuler un arbitrage pour ${r.label} (${g.unit})`}>
                      Simuler un arbitrage
                    </Button>
                  )}
                  {/* Mandat D-288, tranche l4-5 (S12-a) : relève de la personne, même sans charge (ses actions sans charge comptent aussi). */}
                  {r.resource !== null && (
                    <Button size="sm" data-portfolio="releve" onClick={() => onHandover(r.resource!)} aria-label={`Relève de ${r.label} : réaffecter ses actions ouvertes`}>
                      Relève…
                    </Button>
                  )}
                  {/* S12-d : la personne qui reprend voit ce qu'elle reprend sur sa ligne (dernière relève faite ici, jusqu'à « Annuler »). */}
                  {r.resource !== null && taken !== null && taken.to === r.resource && (
                    <span className="handover-taken muted small" data-portfolio="repris">
                      {takenOverLine(taken.from, taken.to, taken.written.length)} — {taken.written.map((c) => `${c.ref} (${c.projectName})`).join(', ')}
                    </span>
                  )}
                </th>
                <td>
                  {r.resource === null ? (
                    <span className="muted small">sans objet</span>
                  ) : (
                    <>
                      {canEdit ? (
                        <CapacityInput key={`${r.label}:${r.capacity}`} r={r} unit={g.unit} periodWord={periodWord} disabled={busy} onSave={(v) => save(r.resource!, g.unit, period, v)} />
                      ) : (
                        // Sans le droit de saisir (PIL-B) : la valeur seule, sans champ ni bouton.
                        <span data-portfolio="capacite-lecture">{r.capacity === null ? '—' : `${formatAmount(r.capacity)} ${g.unit}`}</span>
                      )}
                      {perProject(r.resource).length > 0 && (
                        <span className="portfolio-project-capacity muted small" data-portfolio="capacites-projet">
                          Dans les projets (non appliquées ici) :{' '}
                          {perProject(r.resource)
                            .map((c) => `${c.projectName} ${formatAmount(c.capacity)} ${c.unit}${c.period ? ` / ${c.period === 'week' ? 'semaine' : 'mois'}` : ''}`)
                            .join(' · ')}
                        </span>
                      )}
                      <EnvelopeLine r={r} unit={g.unit} period={period} periods={g.periods} capacities={perProject(r.resource)} />
                    </>
                  )}
                </td>
                {r.cells.map((c) => (
                  <td
                    key={c.period}
                    className={`portfolio-num ${c.overload ? 'portfolio-overload' : ''}`}
                    data-period={c.period}
                    title={c.contributions.map((x) => `${x.projectName} · ${x.ref} ${x.title} : ${formatAmount(x.load)} ${g.unit}`).join('\n')}
                  >
                    {c.load === 0 ? <span className="muted">—</span> : `${formatAmount(c.load)} ${g.unit}`}
                    {c.overload && <span className="portfolio-overload-mark"> ▲ surcharge</span>}
                    {/* Mandat D-288, tranche l4-1 (L4.9-e) : disponible de la période (capacité partagée − charge), calculé par le serveur. */}
                    {c.available !== undefined && !c.overload && (
                      <span className="muted small" data-portfolio="disponible-periode" style={{ display: 'block' }}>
                        disponible {formatAmount(c.available)} {g.unit}
                      </span>
                    )}
                    {/* Capacité partagée de la période, dite seulement quand elle est réduite des jours non travaillés (CAL-g, Q6 (a)). */}
                    {c.capacity !== undefined && (
                      <span className="portfolio-period-capacity muted small" data-portfolio="capacite-periode" style={{ display: 'block' }}>
                        {workloadCapacityLabel(c.capacity, g.unit)}
                      </span>
                    )}
                  </td>
                ))}
                <td className="portfolio-num">
                  {r.unscheduled ? `${formatAmount(r.unscheduled)} ${g.unit}` : <span className="muted">—</span>}
                  {r.late !== undefined && (
                    <span className="muted small" data-portfolio="dont-retard" style={{ display: 'block' }}>
                      dont {formatAmount(r.late)} {g.unit} en retard
                    </span>
                  )}
                </td>
                <td className="portfolio-num">
                  {formatAmount(r.total)} {g.unit}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="portfolio-details">
        {g.resources
          .filter((r) => r.total > 0)
          .map((r) => (
            <details key={r.label} data-detail={r.label}>
              <summary>
                Détail de {r.label} : {r.byProject.map((p) => `${p.projectName} ${formatAmount(p.total)} ${g.unit}`).join(' · ')}
              </summary>
              <ul>
                {r.cells
                  .filter((c) => c.contributions.length)
                  .flatMap((c) =>
                    c.contributions.map((x) => (
                      <li key={`${c.period}:${x.itemId}`}>
                        {label(c.period)} —{' '}
                        <SourceLink projectId={x.projectId} tab="tab:workload" label={`${x.projectName} · ${x.ref} ${x.title} : ${formatAmount(x.load)} ${g.unit} — ouvrir la charge du projet`}>
                          {x.projectName} · {x.ref} {x.title}
                        </SourceLink>{' '}
                        : {formatAmount(x.load)} {g.unit}
                      </li>
                    )),
                  )}
              </ul>
            </details>
          ))}
      </div>
      <LateList items={g.unscheduled.filter((x) => x.late)} unit={g.unit} />
      {g.unscheduled.some((x) => !x.late) && (
        <div className="portfolio-unscheduled" data-portfolio="non-planifiee">
          <h4>Charge non planifiée (sans date)</h4>
          <ul>
            {g.unscheduled
              .filter((x) => !x.late)
              .map((x, i) => (
                <li key={`${x.projectId}:${x.itemId}:${i}`}>
                  <SourceLink projectId={x.projectId} tab="tab:workload" label={`${x.projectName} · ${x.ref} ${x.title} — ouvrir la charge du projet`}>
                    {x.projectName} · {x.ref} {x.title}
                  </SourceLink>{' '}
                  : {formatAmount(x.load)} {g.unit}
                </li>
              ))}
          </ul>
        </div>
      )}
      {canEdit && <NewCapacity unit={g.unit} periodWord={periodWord} busy={busy} onSave={(name, v) => save(name, g.unit, period, v)} />}
    </section>
  );
}

function NewCapacity({ unit, periodWord, busy, onSave }: { unit: string; periodWord: string; busy: boolean; onSave: (r: string, v: number) => Promise<boolean> }) {
  const [name, setName] = useState('');
  const [value, setValue] = useState('');
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const n = Number(value.replace(',', '.'));
    if (!name.trim() || value.trim() === '' || !Number.isFinite(n)) return;
    if (await onSave(name, n)) {
      setName('');
      setValue('');
    }
  };
  const id = `portfolio-new-${slug(unit)}`;
  return (
    <form className="portfolio-new-capacity" onSubmit={submit}>
      <div>
        <label htmlFor={`${id}-name`}>Ressource</label>
        <input id={`${id}-name`} value={name} onChange={(e) => setName(e.target.value)} />
      </div>
      <div>
        <label htmlFor={`${id}-value`}>
          Capacité partagée ({unit} par {periodWord})
        </label>
        <input id={`${id}-value`} type="number" min={0} step="0.5" value={value} onChange={(e) => setValue(e.target.value)} />
      </div>
      <Button type="submit" disabled={busy || !name.trim() || value.trim() === ''}>
        Ajouter la capacité
      </Button>
    </form>
  );
}

export function WorkloadPanel({ includeClosed }: { includeClosed: boolean }) {
  const [period, setPeriod] = useState<WorkloadPeriodKind>('week');
  // Mandat D-288, tranche l4-2 : personne et unité de la simulation ouverte (aucune écriture).
  const [simulated, setSimulated] = useState<{ resource: string; unit: string; catchUpLate: boolean } | null>(null);
  // Mandat D-288, tranche l4-5 : relève ouverte (`person: null` : personne à choisir) et dernière relève faite depuis cet écran.
  const [handover, setHandover] = useState<{ person: string | null } | null>(null);
  const [taken, setTaken] = useState<HandoverDone | null>(null);
  const q = useQuery<SharedWorkload>(() => call('portfolio.workload', { period, includeClosed }), [period, includeClosed]);
  const w = q.data;
  // RES-PERS : la charge partagée regroupe par personne ; elle se relit quand la liste des personnes change (fusion confirmée ou défaite).
  usePeopleChanged(q.reload);
  const projectCapacities = useProjectCapacities(w?.projects);
  // Capacité partagée (portée espace) : saisie seulement avec le droit sur l'espace entier ; un droit limité à un projet (`partial`)
  // est refusé à l'appel (PIL-B, D-UC08-3). Aucune saisie tant que le droit n'est pas lu.
  const rightQuery = useQuery(
    () => permissionFor('portfolio.setCapacity'),
    [],
    (n) => n.some((x) => x.entityKind.startsWith('access_') || x.entityKind === 'workspace'),
  );
  const right = rightQuery.data;
  // Lecture du droit en échec : refus non certain, saisie gardée (le noyau décide à l'appel).
  const canEdit = right === 'yes' || (right === undefined && !!rightQuery.error);
  return (
    <div className="portfolio-panel" data-portfolio="charge">
      <p className="portfolio-applied" role="note" data-portfolio="capacite-appliquee">
        <strong>Capacité appliquée ici : la capacité partagée</strong>, saisie dans cet écran par ressource, unité et période, pour la charge de tous
        les projets retenus. Les surcharges de cet écran ne tiennent compte que d’elle. Chaque projet a aussi sa propre capacité (onglet « Charge »
        du projet), appliquée seulement dans ce projet ; elle est rappelée sous la capacité partagée quand elle existe.
      </p>
      <div className="portfolio-toolbar">
        <label htmlFor="portfolio-period">Période</label>
        <select id="portfolio-period" value={period} onChange={(e) => setPeriod(e.target.value as WorkloadPeriodKind)}>
          <option value="week">Semaine</option>
          <option value="month">Mois</option>
        </select>
        {/* Mandat D-288, tranche l4-5 : relève d'une personne qui n'a pas de ligne (aucune charge, aucune capacité). */}
        <Button size="sm" data-portfolio="releve-personne" onClick={() => setHandover({ person: null })}>
          Relève d’une personne…
        </Button>
      </div>
      <ErrorBanner error={q.error} />
      {!w ? (
        <Spinner />
      ) : (
        <>
          {w.alerts.length > 0 && (
            <ul className="portfolio-alerts" data-portfolio="surcharges" aria-label="Surcharges">
              {w.alerts.map((a) => (
                <li key={`${a.unit}:${a.resource}:${a.period}`}>
                  <span className="portfolio-flag portfolio-flag-danger">Surcharge</span> {a.message}
                </li>
              ))}
            </ul>
          )}
          {w.nameWarnings.length > 0 && (
            <section className="portfolio-block portfolio-block-warning" data-portfolio="noms" aria-labelledby="portfolio-names-title">
              <h3 id="portfolio-names-title">Ressources identifiées par leur nom : à vérifier</h3>
              <ul className="portfolio-alerts">
                {w.nameWarnings.map((n) => (
                  <li key={`${n.unit}:${n.kind}:${n.names.join('|')}`}>
                    <span className="portfolio-flag portfolio-flag-warning">{n.kind === 'variants' ? 'Écritures voisines' : 'Homonymie possible'}</span> {n.message}
                  </li>
                ))}
              </ul>
            </section>
          )}
          {/* RES-PERS : écritures voisines parmi les ressources — fusion proposée, jamais faite sans confirmation. */}
          <MergeProposals names={[...new Set(w.groups.flatMap((g) => g.resources.flatMap((r) => (r.resource === null ? [] : [r.resource]))))]} />
          {right !== undefined && !canEdit && w.groups.length > 0 && (
            <NoRightNote>Vous pouvez consulter la charge partagée ; vous n’avez pas le droit de saisir les capacités partagées.</NoRightNote>
          )}
          {w.groups.length === 0 ? (
            <p className="muted">Aucune charge renseignée dans les projets retenus.</p>
          ) : (
            w.groups.map((g) => (
              <GroupTable
                key={g.unit}
                g={g}
                period={period}
                warned={new Set(w.nameWarnings.filter((n) => n.unit === g.unit && n.kind === 'variants').flatMap((n) => n.names))}
                projectCapacities={projectCapacities}
                canEdit={canEdit}
                onSimulate={(resource, unit, catchUpLate) => setSimulated({ resource, unit, catchUpLate: catchUpLate === true })}
                onHandover={(person) => setHandover({ person })}
                taken={taken}
              />
            ))
          )}
          <section className="portfolio-block" aria-labelledby="portfolio-wl-projects">
            <h3 id="portfolio-wl-projects">Projets retenus</h3>
            <ul className="portfolio-plain">
              {w.projects.map((p) => (
                <li key={p.projectId}>
                  <SourceLink projectId={p.projectId} tab={p.configured ? 'tab:workload' : 'cockpit'} label={`Ouvrir le projet ${p.projectName}`}>
                    {p.projectName}
                  </SourceLink>{' '}
                  : {p.configured ? <span>charge en {p.unit}</span> : <NotApplicable reason={p.reason ?? ''} />}
                </li>
              ))}
            </ul>
          </section>
          <Rules rules={w.explanations} />
          {simulated && (
            <WorkloadScenarioDialog
              resource={simulated.resource}
              unit={simulated.unit}
              period={period}
              includeClosed={includeClosed}
              catchUpLate={simulated.catchUpLate}
              // L4.9-c : personnes proposées pour une réaffectation, celles de l'unité que la charge partagée montre déjà (aucune lecture de plus).
              people={(w.groups.find((g) => g.unit === simulated.unit)?.resources ?? []).flatMap((r) => (r.resource !== null ? [r.resource] : []))}
              onClose={() => setSimulated(null)}
            />
          )}
        </>
      )}
      {/* Mandat D-288, tranche l4-5 : montée hors de la charge partagée, pour s'ouvrir même si celle-ci ne se lit pas (« Relève d'une personne… »). */}
      {handover && (
        <HandoverDialog
          person={handover.person}
          // Personnes proposées si la liste des personnes ne se lit pas : celles que la charge partagée montre déjà (aucune lecture de plus).
          people={[...new Set((w?.groups ?? []).flatMap((g) => g.resources.flatMap((r) => (r.resource !== null ? [r.resource] : []))))]}
          onClose={() => setHandover(null)}
          onDone={(d) => {
            setTaken(d);
            q.reload();
          }}
        />
      )}
    </div>
  );
}
