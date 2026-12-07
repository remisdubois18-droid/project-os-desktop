/**
 * Onglet « Charge » d'un projet (UC-18) : charge par ressource et par période calculée à partir des objets,
 * capacité saisie par ressource, surcharges signalées (texte et marque, jamais la seule couleur).
 * Hypothèse réversible : une ressource est la valeur d'un champ personne (pas de comptes, UC-36 / A5).
 * Capacité appliquée (décision R-12, écart EC-36) : la capacité du projet ; l'écran le dit, et montre à titre
 * d'information la capacité partagée du portefeuille de la même ressource (même unité et période), jamais appliquée ici.
 */
import { useId, useState, type FormEvent } from 'react';
import type { WorkloadContribution, WorkloadResource, WorkloadSummary } from '../../../core/contracts/api/finance';
import type { SharedCapacity, SharedWorkload } from '../../../core/contracts/api/portfolio';
import type { ChangeNotice } from '../../../core/contracts/entities';
import { formatAmount, roundAmount } from '../../../core/finance/format';
import { workloadCapacityLabel, workloadDaysLabel } from '../../../core/finance/workload';
import { call, toApiError, type ApiError } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { Button, ErrorBanner, Spinner } from '../../components/ui';
import { useToast } from '../../components/toast';
import type { ProjectContext } from '../types';
import { NotConfigured } from './BudgetTab';
import { NoRightNote, usePilotRights } from '../../components/pilot-rights';
import { projectWritable } from '../../../core/domain/project-writable';
import { MergeProposals, usePeopleChanged } from '../../components/people-context';
import { callIfAllowed } from '../../components/permissions';

function useSaveCapacity(projectId: string) {
  const toast = useToast();
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  const save = async (resource: string, capacity: number | null): Promise<boolean> => {
    setBusy(true);
    setError(null);
    try {
      await call('finance.setCapacity', { projectId, resource, capacity });
      toast.success(capacity === null ? `Capacité de ${resource.trim()} retirée` : `Capacité de ${resource.trim()} enregistrée`);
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

/** Aide du bouton « Enregistrer » sur une valeur inchangée, en espace d'équipe (tranche T6, relecture du second tour). */
const RESEND_HELP = 'Enregistrer de nouveau envoie la valeur au point de synchronisation (après un refus, par exemple).';

/**
 * Bouton « Enregistrer » d'une capacité (tranche T6 de la fiche `sync-documents`, relectures du second et du troisième
 * tour). Espace d'équipe : actif aussi sur une valeur inchangée — une nouvelle saisie de la valeur affichée est captée
 * et envoyée au point (seule issue à l'écran après un refus « droit retiré » pris acte, la valeur restée sur ce poste
 * étant celle affichée), aide dite au bouton ; jamais pour un retrait d'une capacité absente (rien d'écrit ni d'envoyé :
 * limite écrite). Mode individuel inchangé : inactif tant que la valeur ne change pas. Le mode de l'espace est lu par le
 * bouton lui-même (`access.status`, toujours permis ; relu à un changement des accès) : rien d'autre de l'écran ne change.
 */
function SaveCapacityButton({ id, changed, empty, disabled }: { id: string; changed: boolean; empty: boolean; disabled: boolean }) {
  const team = useQuery(
    () => call('access.status'),
    [],
    (n) => n.some((x) => x.entityKind.startsWith('access_') || x.entityKind === 'workspace'),
  ).data?.team === true;
  const resend = team && !changed && !empty;
  return (
    <>
      <Button type="submit" size="sm" disabled={disabled || (!changed && !resend)} title={resend ? RESEND_HELP : undefined} aria-describedby={resend ? `${id}-resend` : undefined}>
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

/** Saisie de la capacité d'une ressource ; vide = retirer la capacité. */
function CapacityInput({ r, unit, period, disabled, onSave }: { r: WorkloadResource; unit: string; period: string; disabled: boolean; onSave: (v: number | null) => Promise<boolean> }) {
  const [value, setValue] = useState(r.capacity === null ? '' : String(r.capacity));
  // Identifiant unique par instance : un nom de ressource (accents, espaces) ne doit pas servir d'identifiant.
  const id = `finance-capacity-${useId()}`;
  const [invalid, setInvalid] = useState<string | null>(null);
  const changed = value.trim() !== (r.capacity === null ? '' : String(r.capacity));
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const n = value.trim() === '' ? null : Number(value.replace(',', '.'));
    if (n !== null && (!Number.isFinite(n) || n < 0)) {
      setInvalid('Saisissez un nombre positif ou nul, ou videz le champ pour retirer la capacité.');
      return;
    }
    setInvalid(null);
    await onSave(n);
  };
  return (
    <form className="finance-capacity" onSubmit={submit}>
      <label htmlFor={id} className="sr-only">
        Capacité de {r.label} ({unit} par {period})
      </label>
      <input
        id={id}
        type="number"
        min={0}
        step="0.5"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        disabled={disabled}
        placeholder="—"
        aria-invalid={invalid ? true : undefined}
        aria-describedby={invalid ? `${id}-error` : undefined}
      />
      <SaveCapacityButton id={id} changed={changed} empty={r.capacity === null} disabled={disabled} />
      {invalid && (
        <span id={`${id}-error`} className="field-error" role="alert">
          {invalid}
        </span>
      )}
    </form>
  );
}

/**
 * Capacité partagée (portefeuille) de chaque ressource, dans l'unité et la période de la méthode du projet ; lue à
 * titre d'information seulement. Illisible (module absent, erreur, droit non acquis) : rien n'est affiché, la charge reste juste.
 */
function useSharedCapacities(w: WorkloadSummary): Map<string, number> {
  // Mandat D-288, tranche l4-1b : lue seulement si le droit est acquis (`callIfAllowed`) — un compte qui ne lit que ce projet n'inscrit plus de refus.
  const q = useQuery<SharedCapacity[] | null>(
    () => callIfAllowed('portfolio.capacities', undefined),
    [],
    (n) => n.some((x) => x.entityKind === 'portfolio_capacity'),
  );
  const out = new Map<string, number>();
  for (const c of q.data ?? []) if (c.unit === w.unit && c.period === w.period) out.set(c.resource.trim(), c.capacity);
  return out;
}

function Grid({ w, ctx, writable, canEdit }: { w: WorkloadSummary; ctx: ProjectContext; writable: boolean; canEdit: boolean }) {
  const { save, error, busy } = useSaveCapacity(ctx.project.id);
  const shared = useSharedCapacities(w);
  const periodWord = w.period === 'week' ? 'semaine' : 'mois';
  return (
    <section className="finance-block" aria-labelledby="finance-workload-title" data-finance="charge">
      <h2 id="finance-workload-title">Charge par ressource et par {periodWord}</h2>
      <p className="finance-applied" role="note" data-finance="capacite-appliquee">
        <strong>Capacité appliquée ici : la capacité du projet</strong>, saisie dans cet onglet pour chaque ressource. Les surcharges de cet onglet ne
        tiennent compte que d’elle. La capacité partagée, saisie dans le portefeuille (onglet « Charge partagée ») pour la charge de tous les projets,
        n’est pas appliquée ici ; elle est rappelée sous la capacité du projet quand elle existe.
      </p>
      <ErrorBanner error={error} title="Capacité non enregistrée." />
      {w.resources.length === 0 ? (
        <p className="muted small">Aucune charge renseignée sur les éléments du projet.</p>
      ) : (
        <div className="table-wrap">
          <table className="table finance-workload">
            <thead>
              <tr>
                <th scope="col">Ressource</th>
                <th scope="col">
                  Capacité du projet, appliquée ici ({w.unit} / {periodWord})
                </th>
                {w.periods.map((p) => (
                  <th scope="col" key={p.key} className="finance-num">
                    {p.label}
                  </th>
                ))}
                <th scope="col" className="finance-num">
                  Non planifiée
                </th>
                <th scope="col" className="finance-num">
                  Total
                </th>
              </tr>
            </thead>
            <tbody>
              {w.resources.map((r) => (
                <tr key={r.label} data-resource={r.label}>
                  <th scope="row">
                    {r.label}
                    {r.overloadedPeriods > 0 && <span className="finance-flag finance-flag-danger">Surcharge</span>}
                    {/* Origine des jours de travail comptés (CAL-g, D-136 Q1) : le serveur compte, l'écran le dit. */}
                    {r.days && (
                      <span className="finance-days muted small" data-finance="jours-ressource" style={{ display: 'block', fontWeight: 'normal' }}>
                        {workloadDaysLabel(r.days)}
                      </span>
                    )}
                  </th>
                  <td>
                    {r.resource === null ? (
                      <span className="muted small">sans objet</span>
                    ) : (
                      <>
                        {canEdit ? (
                          <CapacityInput
                            key={`${r.label}:${r.capacity}`}
                            r={r}
                            unit={w.unit}
                            period={periodWord}
                            disabled={!writable || busy}
                            onSave={(v) => save(r.resource!, v)}
                          />
                        ) : (
                          // Sans le droit de saisir (PIL-B) : la valeur seule, sans champ ni bouton.
                          <span data-finance="capacite-lecture">{r.capacity === null ? '—' : `${formatAmount(r.capacity)} ${w.unit}`}</span>
                        )}
                        {shared.has(r.resource.trim()) && (
                          <span className="finance-shared-capacity muted small" data-finance="capacite-partagee">
                            Capacité partagée (portefeuille) : {formatAmount(shared.get(r.resource.trim())!)} {w.unit} — non appliquée ici
                          </span>
                        )}
                      </>
                    )}
                  </td>
                  {r.cells.map((c) => (
                    <td
                      key={c.period}
                      className={`finance-num ${c.overload ? 'finance-overload' : ''}`}
                      data-period={c.period}
                      title={c.contributions.map((x) => `${x.ref} ${x.title} : ${formatAmount(x.load)} ${w.unit}`).join('\n')}
                    >
                      {c.load === 0 ? <span className="muted">—</span> : `${formatAmount(c.load)} ${w.unit}`}
                      {c.overload && <span className="finance-overload-mark"> ▲ surcharge</span>}
                      {/* Capacité de la période, dite seulement quand elle est réduite des jours non travaillés (CAL-g, Q6 (a)). */}
                      {c.capacity !== undefined && (
                        <span className="finance-period-capacity muted small" data-finance="capacite-periode" style={{ display: 'block' }}>
                          {workloadCapacityLabel(c.capacity, w.unit)}
                        </span>
                      )}
                    </td>
                  ))}
                  <td className="finance-num">
                    {r.unscheduled ? `${formatAmount(r.unscheduled)} ${w.unit}` : <span className="muted">—</span>}
                    {/* Mandat D-288, tranche l4-1b (EXT-C-a) : part en retard rendue par le serveur (`late`), à replanifier ; le reste est sans date. */}
                    {r.late !== undefined && r.late > 0 && (
                      <span className="finance-late muted small" data-finance="dont-retard" style={{ display: 'block' }}>
                        dont {formatAmount(r.late)} {w.unit} en retard
                      </span>
                    )}
                  </td>
                  <td className="finance-num">
                    {formatAmount(r.total)} {w.unit}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {w.ignoredCapacities.length > 0 && (
        <div className="finance-ignored" role="note" data-finance="capacites-ignorees">
          <p>
            <strong>Capacités non appliquées</strong> : saisies dans une autre unité ou pour une autre période que celles de la méthode du projet
            ({w.unit} par {periodWord}). Elles ne sont jamais converties : saisissez-les de nouveau si elles restent valables.
          </p>
          <ul>
            {w.ignoredCapacities.map((c) => (
              <li key={c.resource} data-resource={c.resource}>
                {c.resource} : {formatAmount(c.capacity)} {c.unit} par {c.period === 'week' ? 'semaine' : 'mois'}
              </li>
            ))}
          </ul>
        </div>
      )}
      {writable && <NewCapacity onSave={save} busy={busy} unit={w.unit} period={periodWord} />}
    </section>
  );
}

function NewCapacity({ onSave, busy, unit, period }: { onSave: (r: string, v: number | null) => Promise<boolean>; busy: boolean; unit: string; period: string }) {
  const [name, setName] = useState('');
  const [value, setValue] = useState('');
  const [invalid, setInvalid] = useState<string | null>(null);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const n = Number(value.replace(',', '.'));
    if (!name.trim() || value.trim() === '' || !Number.isFinite(n) || n < 0) {
      setInvalid('Indiquez une ressource et une capacité positive ou nulle.');
      return;
    }
    setInvalid(null);
    if (await onSave(name, n)) {
      setName('');
      setValue('');
    }
  };
  return (
    <form className="finance-new-capacity" onSubmit={submit}>
      <div>
        <label htmlFor="finance-new-resource">Ressource</label>
        <input id="finance-new-resource" value={name} onChange={(e) => setName(e.target.value)} maxLength={200} />
      </div>
      <div>
        <label htmlFor="finance-new-capacity">
          Capacité du projet ({unit} / {period})
        </label>
        <input id="finance-new-capacity" type="number" min={0} step="0.5" value={value} onChange={(e) => setValue(e.target.value)} />
      </div>
      <Button type="submit" disabled={busy || !name.trim() || value.trim() === ''}>
        Ajouter une capacité
      </Button>
      {invalid && (
        <span className="field-error" role="alert">
          {invalid}
        </span>
      )}
    </form>
  );
}

/* ------------------------------------------------------------------ Non planifiée : en retard ou sans date */

/**
 * Mandat D-288, tranche l4-1b (EXT-C-a) — la liste « non planifiée » de l'onglet sépare le reste **en retard** (fin passée, à replanifier) de la
 * charge **sans date**, comme la charge partagée. L'écran ne juge aucun retard : il lit ce que le serveur rend.
 * - `WorkloadResource.late` (onglet « Charge ») : part en retard du non planifié de chaque ressource ;
 * - la marque `late` d'un élément n'existe que dans la charge partagée (`SharedContribution.late`, même calcul du serveur) : elle n'est lue que si
 *   les totaux ne suffisent pas (mélange de retard et de sans date), par `callIfAllowed` (jamais un appel « pour voir »), et n'est retenue que si
 *   sa somme redonne le retard rendu par ressource ;
 * - sinon (droit absent, erreur, projet non retenu, lecture d'un autre moment) : une seule liste « en retard ou sans date », qui dit la part en retard,
 *   jamais un titre faux ; pendant la lecture, la même liste, sans dire la charge partagée « non lue ».
 */
export type UnscheduledLists = { split: true; late: WorkloadContribution[]; undated: WorkloadContribution[] } | { split: false; all: WorkloadContribution[]; late: number };

/** Retard total rendu par le serveur pour le projet (somme des `late` des ressources), au centième. */
function lateTotalOf(w: Pick<WorkloadSummary, 'resources'>): number {
  return roundAmount(w.resources.reduce((acc, r) => acc + (r.late ?? 0), 0));
}

/** Tout le non planifié de chaque ressource est en retard (les totaux du serveur suffisent). */
function allLate(w: Pick<WorkloadSummary, 'resources'>): boolean {
  return w.resources.every((r) => (r.late ?? 0) === r.unscheduled);
}

/** La marque des éléments est nécessaire : du retard et de la charge sans date à la fois. */
export function needsLateMarks(w: Pick<WorkloadSummary, 'resources'>): boolean {
  return lateTotalOf(w) > 0 && !allLate(w);
}

/** Éléments du projet marqués « en retard » par la charge partagée ; `null` : non lue. */
export function lateMarksOf(shared: SharedWorkload | null | undefined, projectId: string): Set<string> | null {
  if (!shared) return null;
  return new Set(shared.groups.flatMap((g) => g.unscheduled.filter((x) => x.projectId === projectId && x.late === true).map((x) => x.itemId)));
}

/** Partage de la liste « non planifiée » (pure) ; voir ci-dessus. */
export function splitUnscheduled(w: Pick<WorkloadSummary, 'resources' | 'unscheduled'>, marks: ReadonlySet<string> | null): UnscheduledLists {
  const late = lateTotalOf(w);
  if (late === 0) return { split: true, late: [], undated: [...w.unscheduled] };
  if (allLate(w)) return { split: true, late: [...w.unscheduled], undated: [] };
  if (marks) {
    const marked = w.unscheduled.filter((u) => marks.has(u.itemId));
    // Somme au centième ; une marge d'un demi-centième par ressource couvre les arrondis par ressource du serveur.
    const sum = roundAmount(marked.reduce((acc, u) => acc + u.load, 0));
    if (Math.abs(sum - late) <= 0.005 * Math.max(1, w.resources.length) + 1e-9) return { split: true, late: marked, undated: w.unscheduled.filter((u) => !marks.has(u.itemId)) };
  }
  return { split: false, all: [...w.unscheduled], late };
}

const OPEN_REPLAN = 'Ouvrir « À replanifier » (onglet « Temps »)';

/** Bouton qui mène à l'onglet « Temps » du projet, où la section « À replanifier » propose des dates (rien ne change sans accord). */
function OpenReplan({ ctx }: { ctx: ProjectContext }) {
  return (
    <Button size="sm" onClick={() => ctx.showTab('timesheets')} data-finance="ouvrir-a-replanifier">
      {OPEN_REPLAN}
    </Button>
  );
}

function UnscheduledList({ items, unit, ctx, late }: { items: WorkloadContribution[]; unit: string; ctx: ProjectContext; late: boolean }) {
  return (
    <ul className="finance-explain">
      {items.map((u, i) => (
        // Un élément partagé entre deux personnes paraît une fois par part : la clé tient compte du rang.
        <li key={`${u.itemId}:${i}`}>
          {late ? (
            <button type="button" className="link-button" onClick={() => ctx.showTab('timesheets')} aria-label={`${u.ref} ${u.title} : ${formatAmount(u.load)} ${unit} en retard — ouvrir « À replanifier » (onglet « Temps »)`}>
              <span className="ref">{u.ref}</span> {u.title}
            </button>
          ) : (
            <button type="button" className="link-button" onClick={() => ctx.openItem(u.itemId)}>
              <span className="ref">{u.ref}</span> {u.title}
            </button>
          )}{' '}
          : {formatAmount(u.load)} {unit}
        </li>
      ))}
    </ul>
  );
}

function Unscheduled({ w, ctx }: { w: WorkloadSummary; ctx: ProjectContext }) {
  const needed = needsLateMarks(w);
  // Relue avec la charge du projet (`w` change à chaque relecture) ; rien n'est demandé quand les totaux suffisent.
  const shared = useQuery<SharedWorkload | null>(
    () => (needed ? callIfAllowed('portfolio.workload', { period: w.period ?? 'week', includeClosed: true }) : Promise.resolve(null)),
    [ctx.project.id, needed, w],
    () => false,
  );
  const lists = splitUnscheduled(w, needed && !shared.error ? lateMarksOf(shared.data, ctx.project.id) : null);
  if (!lists.split) {
    return (
      <section className="finance-block" aria-labelledby="finance-unscheduled-title" data-finance="non-planifiee-melee">
        <h2 id="finance-unscheduled-title">Charge non planifiée (en retard ou sans date)</h2>
        {/* Pendant la lecture de la charge partagée, rien n'est dit « non lu » : la phrase reste vraie à toute réponse (relecture indépendante). */}
        <p className="muted small" data-finance="non-planifiee-melee-phrase">
          dont {formatAmount(lists.late)} {w.unit} en retard (fin passée), à replanifier ; le reste n’a pas de date.{' '}
          {shared.loading
            ? 'Les éléments en retard sont listés dans l’onglet « Temps », section « À replanifier ».'
            : 'Les éléments en retard ne sont pas distingués ici (charge partagée non lue) : ils sont listés dans l’onglet « Temps », section « À replanifier ».'}
        </p>
        <UnscheduledList items={lists.all} unit={w.unit} ctx={ctx} late={false} />
        <OpenReplan ctx={ctx} />
      </section>
    );
  }
  return (
    <>
      {lists.late.length > 0 && (
        <section className="finance-block" aria-labelledby="finance-late-title" data-finance="a-replanifier">
          <h2 id="finance-late-title">En retard, à replanifier</h2>
          <p className="muted small">
            Leur fin (ou leur seule date) est passée : leur reste est compté « non planifié », il n’est reporté sur aucune période. Il attend un arbitrage
            dans l’onglet « Temps », section « À replanifier » ; rien ne change sans votre accord.
          </p>
          <UnscheduledList items={lists.late} unit={w.unit} ctx={ctx} late />
          <OpenReplan ctx={ctx} />
        </section>
      )}
      {lists.undated.length > 0 && (
        <section className="finance-block" aria-labelledby="finance-unscheduled-title" data-finance="non-planifiee">
          <h2 id="finance-unscheduled-title">Charge non planifiée (sans date)</h2>
          <UnscheduledList items={lists.undated} unit={w.unit} ctx={ctx} late={false} />
        </section>
      )}
    </>
  );
}

export function WorkloadTab({ ctx }: { ctx: ProjectContext }) {
  // Saisie des capacités absente quand le refus est certain (PIL-B, D-UC08-3) ; aucune saisie tant que les droits ne sont pas lus.
  const can = usePilotRights(ctx.project);
  // La charge se compte avec les jours de travail (CAL-g) : elle se relit aussi quand ils changent.
  const concerns = (n: ChangeNotice[]) => n.some((x) => x.projectId === ctx.project.id || x.action.startsWith('workcal.') || x.entityKind.startsWith('workcal'));
  const q = useQuery(() => call('finance.workload', { projectId: ctx.project.id }), [ctx.project.id], concerns);
  const w = q.data;
  // RES-PERS : la charge regroupe par personne ; elle se relit quand la liste des personnes change (fusion confirmée ou défaite).
  usePeopleChanged(q.reload);
  if (q.error) return <ErrorBanner error={q.error} title="Impossible de calculer la charge." />;
  if (!w) return <Spinner />;
  if (!w.configured) return <NotConfigured what="Charge" text={w.explanations[0] ?? ''} issues={w.issues} testId="charge-non-configure" />;
  const allowed = !!can?.('finance.setCapacity');
  const writable = projectWritable(ctx.project) && allowed;
  return (
    <div className="finance">
      <section className={`finance-block ${w.alerts.length ? 'finance-block-danger' : ''}`} aria-labelledby="finance-overload-title" data-finance="surcharges">
        <h2 id="finance-overload-title">Surcharges ({w.alerts.length})</h2>
        {w.alerts.length === 0 ? (
          <p className="muted small">Aucune surcharge par rapport aux capacités du projet.</p>
        ) : (
          <ul className="finance-alerts">
            {w.alerts.map((a, k) => (
              <li key={k} className="finance-alert-danger">
                <span className="finance-flag finance-flag-danger">Surcharge</span> {a.message.replace(/^Surcharge : /, '')}
              </li>
            ))}
          </ul>
        )}
      </section>
      {projectWritable(ctx.project) && can && !allowed && <NoRightNote>Vous pouvez consulter la charge ; vous n’avez pas le droit de saisir les capacités du projet.</NoRightNote>}
      {/* RES-PERS : écritures voisines parmi les ressources — fusion proposée, jamais faite sans confirmation. */}
      <MergeProposals names={w.resources.flatMap((r) => (r.resource === null ? [] : [r.resource]))} />
      <Grid w={w} ctx={ctx} writable={writable} canEdit={allowed} />
      {w.unscheduled.length > 0 && <Unscheduled w={w} ctx={ctx} />}
      <section className="finance-block" aria-labelledby="finance-wexplain-title" data-finance="explications-charge">
        <h2 id="finance-wexplain-title">Comment la charge est calculée</h2>
        <ul className="finance-explain">
          {w.explanations.map((e, k) => (
            <li key={k}>{e}</li>
          ))}
        </ul>
      </section>
    </div>
  );
}
