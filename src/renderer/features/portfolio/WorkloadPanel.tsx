/**
 * Charge partagée : charge par ressource et par période sur l'ensemble des projets (règle de l'onglet « Charge »
 * de chaque projet), détail par projet et par objet, capacité de chaque personne, surcharge signalée par un texte
 * et une marque (jamais la seule couleur), charge non planifiée visible.
 * Capacité (D-328, audit US-012) : une seule par personne, celle de sa fiche, la même que dans l'onglet « Charge » de chaque projet ; la
 * modifier ici la modifie partout (la capacité par projet et l'« enveloppe » de chaque projet sont retirées).
 * Mandat D-288, tranche l4-1 (EXT-C-a, L4.9-e) : sous chaque personne, le disponible de la période du jour (capacité moins charge
 * prévue) et, à part, le reste en retard « à replanifier » ; disponible par période dans les cellules ; liste « En retard, à replanifier » séparée de la charge
 * sans date, chaque ligne menant à l'onglet « Temps » du projet (section « À replanifier »). Aucun calcul à l'écran : les nombres viennent du serveur.
 * Mandat D-288, tranche l4-2 (L4.9-b, c, d, f, EXT-C-b) : « Simuler un arbitrage » sous chaque personne chargée ouvre la simulation (report,
 * réaffectation, reprise du retard) comparée à l'état actuel ; rien n'est écrit. À côté du reste en retard d'une personne, « Simuler la reprise cette
 * semaine » (EXT-C-b) ouvre la même fenêtre avec la reprise de tout son reste en retard déjà composée.
 * Mandat D-288, tranche l4-5 (S12-a à S12-d) : « Relève… » sur la ligne de chaque personne, et « Relève d'une personne… » en tête (personne sans
 * charge), ouvrent la relève d'une personne indisponible (`HandoverDialog`) ; après une relève, la ligne de la personne qui reprend le dit.
 */
import { useState, type FormEvent } from 'react';
import { codedRef } from '../../../core/domain/qualified-ref';
import type { WorkloadPeriodKind } from '../../../core/contracts/api/finance';
import type { SharedContribution, SharedNameWarning, SharedResource, SharedWorkload, SharedWorkloadGroup } from '../../../core/contracts/api/portfolio';
import { plural } from '../../../core/domain/text';
import { formatAmount } from '../../../core/finance/format';
import { workloadCapacityLabel, workloadDaysLabel } from '../../../core/finance/workload';
import { currentPeriodText, lateRemainingText } from '../../../core/portfolio/workload';
import { call } from '../../api/client';
import { MergeProposals, usePeople, usePeopleChanged } from '../../components/people-context';
import { PersonInput } from '../../components/PersonInput';
import { useSavePersonCapacity } from '../../components/person-capacity';
import { useQuery } from '../../api/hooks';
import { Button, EmptyState, ErrorBanner, Spinner } from '../../components/ui';
import { NotApplicable, Rules, SourceLink } from './shared';
import { WorkloadScenarioDialog } from './WorkloadScenarioDialog';
import { HandoverDialog, type HandoverDone } from './HandoverDialog';
import { takenOverLine } from '../../../core/resources/handover';
import { Sign } from '../../components/icons';
import { REPLAN_ANCHOR } from '../../components/anchor-focus';

const slug = (s: string) => s.replace(/\W+/g, '-');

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
        Leur fin est passée : leur reste n’est reporté sur aucune période et n’entre pas dans le disponible. Il attend un arbitrage dans la rubrique « Temps » du
        projet, section « À replanifier » ; rien ne change sans votre accord.
      </p>
      <ul>
        {items.map((x, i) => (
          <li key={`${x.projectId}:${x.itemId}:${i}`}>
            <SourceLink projectId={x.projectId} tab="tab:timesheets" anchor={REPLAN_ANCHOR} label={`${x.projectName} · ${codedRef(x, x.ref)} ${x.title} : ${formatAmount(x.load)} ${unit} en retard — ouvrir « À replanifier » (rubrique « Temps » du projet)`}>
              {x.projectName} · {codedRef(x, x.ref)} {x.title}
            </SourceLink>{' '}
            : {formatAmount(x.load)} {unit}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Aide du bouton « Enregistrer » sur une valeur inchangée, en espace d'équipe (tranche T6, relecture du second tour). */

/** Bouton « Enregistrer » d'une capacité : inactif tant que la valeur ne change pas. */
function SaveCapacityButton({ unchanged, disabled }: { id: string; unchanged: boolean; empty: boolean; disabled: boolean }) {
  return (
    <Button data-shortcut="save" type="submit" size="sm" disabled={disabled || unchanged}>
      Enregistrer
    </Button>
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
        Capacité de {r.label} ({unit} par {periodWord}, pour tous les projets)
      </label>
      <input id={id} type="number" min={0} step="0.5" value={value} onChange={(e) => setValue(e.target.value)} disabled={disabled} placeholder="—" />
      <SaveCapacityButton id={id} unchanged={value.trim() === initial} empty={initial === ''} disabled={disabled} />
    </form>
  );
}

const warnedNames = (warnings: readonly SharedNameWarning[], unit: string, kind: SharedNameWarning['kind']): Set<string> => new Set(warnings.filter((n) => n.unit === unit && n.kind === kind).flatMap((n) => n.names));

function GroupTable({
  g,
  period,
  warned,
  doubtful,
  onSimulate,
  onHandover,
  taken,
}: {
  g: SharedWorkloadGroup;
  period: WorkloadPeriodKind;
  /** Noms écrits de plusieurs façons. */
  warned: Set<string>;
  /** Noms absents de la liste des personnes, dans plusieurs projets (D-1508). */
  doubtful: Set<string>;
  onSimulate: (resource: string, unit: string, catchUpLate?: boolean) => void;
  /** Mandat D-288, tranche l4-5 : relève de la personne de la ligne. */
  onHandover: (resource: string) => void;
  /** Dernière relève faite depuis cet écran (dite sur la ligne de la personne qui reprend), `null` sans relève ou après « Annuler ». */
  taken: HandoverDone | null;
}) {
  const { save, error, busy } = useSavePersonCapacity();
  const periodWord = period === 'week' ? 'semaine' : 'mois';
  const label = (key: string) => g.periods.find((p) => p.key === key)?.label ?? key;
  return (
    <section className="portfolio-block" data-portfolio-unit={g.unit} aria-labelledby={`portfolio-wl-${slug(g.unit)}`}>
      <h3 id={`portfolio-wl-${slug(g.unit)}`}>
        Charge en {g.unit} par ressource et par {periodWord}
      </h3>
      <ErrorBanner error={error} title="Capacité non enregistrée." />
      <div className="table-wrap">
        <table aria-label="Charge et capacité par personne" className="table portfolio-workload">
          <thead>
            <tr>
              <th scope="col">Ressource</th>
              <th scope="col">
                Capacité de la personne ({g.unit} / {periodWord})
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
                  <span className="portfolio-workload-name">{r.label}</span>
                  {r.overloadedPeriods > 0 && <span className="portfolio-flag portfolio-flag-danger">Surcharge</span>}
                  {r.byProject.length > 1 && (r.resource !== null && doubtful.has(r.resource) ? <span className="portfolio-flag portfolio-flag-warning">{r.byProject.length} projets : homonymie possible</span> : <span className="small muted">{r.byProject.length} projets</span>)}
                  {r.resource !== null && warned.has(r.resource) && <span className="portfolio-flag portfolio-flag-warning">écriture voisine</span>}
                  {/* Origine des jours de travail comptés (CAL-g, D-136 Q1) : le serveur compte, l'écran le dit. */}
                  {r.days && (
                    <span className="portfolio-days muted small" data-portfolio="jours-ressource" style={{ display: 'block', fontWeight: 'var(--weight-normal)' }}>
                      {workloadDaysLabel(r.days)}
                    </span>
                  )}
                  {/* Mandat D-288, tranche l4-1 (EXT-C-a) : disponible de la période du jour et, à part, reste en retard à replanifier.
                      Ligne « Sans ressource » : capacité sans objet, donc aucune phrase de disponible ; seul le retard est dit. */}
                  {r.current && (
                    <span data-portfolio="dette" style={{ display: 'block', fontWeight: 'var(--weight-normal)' }}>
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
                      {takenOverLine(taken.from, taken.to, taken.written.length)} — {taken.written.map((c) => `${codedRef(c, c.ref)} (${c.projectName})`).join(', ')}
                    </span>
                  )}
                </th>
                <td>
                  {r.resource === null ? (
                    <span className="muted small">sans objet</span>
                  ) : (
                    <CapacityInput key={`${r.label}:${r.capacity}`} r={r} unit={g.unit} periodWord={periodWord} disabled={busy} onSave={(v) => save({ name: r.resource! }, g.unit, period, v)} />
                  )}
                </td>
                {r.cells.map((c) => (
                  <td
                    key={c.period}
                    className={`portfolio-num ${c.overload ? 'portfolio-overload' : ''}`}
                    data-period={c.period}
                    title={c.contributions.map((x) => `${x.projectName} · ${codedRef(x, x.ref)} ${x.title} : ${formatAmount(x.load)} ${g.unit}`).join('\n')}
                  >
                    {c.load === 0 ? <span className="muted">—</span> : `${formatAmount(c.load)} ${g.unit}`}
                    {c.overload && <span className="portfolio-overload-mark"> <Sign kind="warning" /> surcharge</span>}
                    {/* Mandat D-288, tranche l4-1 (L4.9-e) : disponible de la période (capacité − charge), calculé par le serveur. */}
                    {c.available !== undefined && !c.overload && (
                      <span className="muted small" data-portfolio="disponible-periode" style={{ display: 'block' }}>
                        disponible {formatAmount(c.available)} {g.unit}
                      </span>
                    )}
                    {/* Capacité de la période, dite seulement quand elle est réduite des jours non travaillés (CAL-g, Q6 (a)). */}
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
                        <SourceLink projectId={x.projectId} tab="tab:workload" label={`${x.projectName} · ${codedRef(x, x.ref)} ${x.title} : ${formatAmount(x.load)} ${g.unit} — ouvrir la charge du projet`}>
                          {x.projectName} · {codedRef(x, x.ref)} {x.title}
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
                  <SourceLink projectId={x.projectId} tab="tab:workload" label={`${x.projectName} · ${codedRef(x, x.ref)} ${x.title} — ouvrir la charge du projet`}>
                    {x.projectName} · {codedRef(x, x.ref)} {x.title}
                  </SourceLink>{' '}
                  : {formatAmount(x.load)} {g.unit}
                </li>
              ))}
          </ul>
        </div>
      )}
      <NewCapacity unit={g.unit} periodWord={periodWord} busy={busy} onSave={(name, v) => save({ name }, g.unit, period, v)} />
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
  // D-319 : la personne se choisit dans la liste (ou s'y ajoute) ; jamais un nom libre.
  const people = usePeople();
  return (
    <form className="portfolio-new-capacity" onSubmit={submit}>
      <div>
        <label htmlFor={`${id}-name`}>Personne</label>
        <PersonInput id={`${id}-name`} value={name} onChange={setName} choices={people} />
      </div>
      <div>
        <label htmlFor={`${id}-value`}>
          Capacité ({unit} par {periodWord}, pour tous les projets)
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
  return (
    <div className="portfolio-panel" data-portfolio="charge">
      <p className="portfolio-summary muted" role="note" data-portfolio="capacite-appliquee">
        <strong>Capacité : celle de la personne</strong>, une seule par unité et par période, la même que dans la rubrique « Charge » des
        projets qui l’ont. La modifier ici la modifie partout. Les surcharges de cet écran lui comparent la charge de tous les projets retenus.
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
            <details className="portfolio-rules" data-portfolio="noms">
              <summary>{plural(new Set(w.nameWarnings.flatMap((n) => n.names)).size, 'nom à vérifier', 'noms à vérifier')}</summary>
              <ul className="portfolio-alerts">
                {w.nameWarnings.map((n) => (
                  <li key={`${n.unit}:${n.kind}:${n.names.join('|')}`}>
                    <span className="portfolio-flag portfolio-flag-warning">{n.kind === 'variants' ? 'Écritures voisines' : 'Homonymie possible'}</span> {n.message}
                  </li>
                ))}
              </ul>
            </details>
          )}
          {/* RES-PERS : écritures voisines parmi les ressources — fusion proposée, jamais faite sans confirmation. */}
          <MergeProposals names={[...new Set(w.groups.flatMap((g) => g.resources.flatMap((r) => (r.resource === null ? [] : [r.resource]))))]} />
          {w.groups.length === 0 ? (
            <EmptyState title="Aucune charge à montrer">
              {w.projects.some((p) => p.configured)
                ? 'La charge vient de vos actions : écrivez leur durée de travail dans le champ « Charge », avec une personne et des dates.'
                : 'Aucun de ces projets ne suit la charge. Pour la suivre, ouvrez un projet, cliquez « Ajouter une rubrique… » sous son menu, puis cochez « Temps et charge ».'}{' '}
              Pour voir seulement qui fait quoi et quand, ouvrez le « Planning » d’un projet, puis « Équipe ».
            </EmptyState>
          ) : (
            w.groups.map((g) => (
              <GroupTable
                key={g.unit}
                g={g}
                period={period}
                warned={warnedNames(w.nameWarnings, g.unit, 'variants')}
                doubtful={warnedNames(w.nameWarnings, g.unit, 'several_projects')}
                onSimulate={(resource, unit, catchUpLate) => setSimulated({ resource, unit, catchUpLate: catchUpLate === true })}
                onHandover={(person) => setHandover({ person })}
                taken={taken}
              />
            ))
          )}
          <section className="portfolio-block" aria-labelledby="portfolio-wl-projects">
            <h3 id="portfolio-wl-projects">Projets retenus</h3>
            <ul className="cockpit-list portfolio-kept">
              {w.projects.map((p) => (
                <li key={p.projectId}>
                  <SourceLink projectId={p.projectId} tab={p.configured ? 'tab:workload' : 'cockpit'} label={`Ouvrir le projet ${p.projectName}`}>
                    {p.projectName}
                  </SourceLink>
                  <span className="sr-only"> : </span>
                  {p.configured ? <span className="small muted">charge en {p.unit}</span> : <NotApplicable reason={p.reason ?? ''} />}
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
