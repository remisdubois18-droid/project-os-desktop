/**
 * Rubrique « Demandes » (audit du 2026-12-11, FUN-02 / US-030) : les besoins reçus avant tout projet. On saisit une demande,
 * on la qualifie (notes sur les critères de priorité du portefeuille, estimation), on décide (accepter, traiter sans projet,
 * refuser, reporter ; justification obligatoire), puis une demande acceptée devient un projet : la création guidée s'ouvre
 * préremplie et le projet n'est créé que rattaché à la demande (même lot). Le score est une aide, jamais une décision.
 */
import { useMemo, useState, type FormEvent } from 'react';
import type { PortfolioCriterion } from '../../../../core/contracts/api/portfolio';
import {
  REQUEST_OUTCOME_LABELS,
  REQUEST_STATUS_LABELS,
  REQUEST_URGENCY_LABELS,
  type PortfolioRequest,
  type PortfolioRequests,
  type PortfolioPrograms,
  type RequestOutcome,
  type RequestStatus,
  type RequestUrgency,
} from '../../../../core/contracts/api/portfolio-demand';
import { formatDateFr } from '../../../../core/domain/dates';
import { searchFold } from '../../../../core/domain/search-text';
import { call, toApiError, type ApiError } from '../../../api/client';
import { useQuery } from '../../../api/hooks';
import { plural } from '../../../components/text';
import { Button, EmptyState, ErrorBanner, FormField, Modal, Spinner, formatDateTime } from '../../../components/ui';
// Écran chargé à la demande (US-018, D-327) : déclaré à la place de son import, pour garder l'ordre des feuilles de style.
const NewProjectWizard = lazyScreen(() => import('../../projects/NewProjectWizard'), 'NewProjectWizard');
import { Rules, useOpenProject } from '../shared';
import { sectionAnchorOf, useNavigation } from '../../../shell/navigation';
import '../demand.css';
import { lazyScreen } from '../../../components/lazy-screen';
import { requestProjectFields } from '../../../../core/portfolio/request-to-project';


type StatusFilter = 'open' | 'all' | RequestStatus;
const OPEN: ReadonlySet<RequestStatus> = new Set(['new', 'qualifying', 'postponed', 'accepted']);
const EDITABLE: ReadonlySet<RequestStatus> = new Set(['new', 'qualifying', 'postponed']);

export const scoreLabel = (r: Pick<PortfolioRequest, 'score' | 'rated' | 'total'>): string =>
  r.total === 0 ? 'Sans critère' : r.score === null ? `Incomplet (${r.rated}/${r.total})` : `${Math.round(r.score)} %`;

/**
 * Filtre de la liste : statut, puis recherche sans casse ni accents sur la référence, l'intitulé, le demandeur, la direction, le sponsor,
 * et (audit du 2026-12-16, FUN-N22) le besoin, le résultat attendu et les contraintes.
 */
export function filterRequests(list: readonly PortfolioRequest[], status: StatusFilter, query: string): PortfolioRequest[] {
  const q = searchFold(query.trim());
  return list.filter(
    (r) =>
      (status === 'all' || (status === 'open' ? OPEN.has(r.status) : r.status === status)) &&
      (!q || searchFold(`${r.ref} ${r.title} ${r.requester} ${r.direction} ${r.sponsor} ${r.need} ${r.expectedResult} ${r.constraints}`).includes(q)),
  );
}

export function RequestsPage() {
  const requests = useQuery<PortfolioRequests>(() => call('portfolio.requests'), []);
  const programs = useQuery<PortfolioPrograms>(() => call('portfolio.programs'), []);
  const [status, setStatus] = useState<StatusFilter>('open');
  const [query, setQuery] = useState('');
  const [creating, setCreating] = useState(false);
  // D-332 : arrivée depuis le registre des décisions (suite donnée à une demande) → la fiche de la demande s'ouvre d'emblée.
  const { route } = useNavigation();
  const [openId, setOpenId] = useState<string | null>(() => sectionAnchorOf(route, 'requests'));
  const shown = useMemo(() => filterRequests(requests.data?.requests ?? [], status, query), [requests.data, status, query]);
  const opened = requests.data?.requests.find((r) => r.id === openId) ?? null;

  return (
    <div className="page demand">
      <header className="page-header">
        <div>
          <h1>Demandes</h1>
          <p className="muted">Les besoins reçus, avant qu’ils deviennent des projets : qualifiez-les, décidez, puis créez le projet d’une demande acceptée.</p>
        </div>
        <Button variant="primary" onClick={() => setCreating(true)}>
          Nouvelle demande
        </Button>
      </header>
      <ErrorBanner error={requests.error} />
      {!requests.data ? (
        !requests.error && <Spinner />
      ) : requests.data.requests.length === 0 ? (
        <EmptyState title="Aucune demande pour l’instant">Saisissez la première demande reçue (courriel, appel, réunion) pour la qualifier ici.</EmptyState>
      ) : (
        <>
          <div className="demand-toolbar">
            <label htmlFor="demand-status">Afficher</label>
            <select id="demand-status" value={status} onChange={(e) => setStatus(e.target.value as StatusFilter)}>
              <option value="open">À traiter (reçues, en qualification, reportées, acceptées)</option>
              <option value="all">Toutes</option>
              {(Object.keys(REQUEST_STATUS_LABELS) as RequestStatus[]).map((s) => (
                <option key={s} value={s}>
                  {REQUEST_STATUS_LABELS[s]}
                </option>
              ))}
            </select>
            <label htmlFor="demand-search" className="sr-only">
              Rechercher une demande
            </label>
            <input id="demand-search" type="search" placeholder="Rechercher (référence, intitulé, demandeur, besoin…)" value={query} onChange={(e) => setQuery(e.target.value)} />
            <span className="muted small" role="status">
              {plural(shown.length, 'demande affichée', 'demandes affichées')} sur {requests.data.requests.length}
            </span>
          </div>
          <div className="table-wrap">
            <table className="table demand-table" aria-label="Demandes">
              <thead>
                <tr>
                  <th scope="col">Réf.</th>
                  <th scope="col">Intitulé</th>
                  <th scope="col">Demandeur</th>
                  <th scope="col">Direction</th>
                  <th scope="col">Urgence</th>
                  <th scope="col">Score</th>
                  <th scope="col">Statut</th>
                  <th scope="col">Reçue le</th>
                </tr>
              </thead>
              <tbody>
                {shown.map((r) => (
                  <tr key={r.id} data-demande={r.ref}>
                    <td>{r.ref}</td>
                    <th scope="row">
                      <button type="button" className="link-button" onClick={() => setOpenId(r.id)}>
                        {r.title}
                      </button>
                    </th>
                    <td>{r.requester || '—'}</td>
                    <td>{r.direction || '—'}</td>
                    <td>{REQUEST_URGENCY_LABELS[r.urgency]}</td>
                    <td className="portfolio-num">{scoreLabel(r)}</td>
                    <td>
                      <span className={`demand-status demand-status-${r.status}`}>{REQUEST_STATUS_LABELS[r.status]}</span>
                    </td>
                    <td>{formatDateTime(r.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Rules rules={requests.data.rules} />
        </>
      )}
      {creating && (
        <RequestFormDialog
          programs={programs.data ?? null}
          onClose={() => setCreating(false)}
          onSaved={(r) => {
            setCreating(false);
            setOpenId(r.id);
          }}
        />
      )}
      {opened && requests.data && <RequestDialog request={opened} criteria={requests.data.criteria} programs={programs.data ?? null} onClose={() => setOpenId(null)} />}
    </div>
  );
}

/* ------------------------------------------------------------------ Saisie */

interface FormValues {
  title: string;
  requester: string;
  direction: string;
  sponsor: string;
  need: string;
  expectedResult: string;
  constraints: string;
  desiredDate: string;
  urgency: RequestUrgency;
  estimate: string;
  programId: string;
}

const valuesOf = (r: PortfolioRequest | null): FormValues => ({
  title: r?.title ?? '',
  requester: r?.requester ?? '',
  direction: r?.direction ?? '',
  sponsor: r?.sponsor ?? '',
  need: r?.need ?? '',
  expectedResult: r?.expectedResult ?? '',
  constraints: r?.constraints ?? '',
  desiredDate: r?.desiredDate ?? '',
  urgency: r?.urgency ?? 'normal',
  estimate: r?.estimate ?? '',
  programId: r?.programId ?? '',
});

function RequestFormDialog({ request, programs, onClose, onSaved }: { request?: PortfolioRequest; programs: PortfolioPrograms | null; onClose: () => void; onSaved: (r: PortfolioRequest) => void }) {
  const [v, setV] = useState<FormValues>(valuesOf(request ?? null));
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  const set = <K extends keyof FormValues>(k: K, value: FormValues[K]) => setV((x) => ({ ...x, [k]: value }));
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    const body = { ...v, desiredDate: v.desiredDate || null, programId: v.programId || null };
    try {
      const saved = request ? await call('portfolio.updateRequest', { id: request.id, rev: request.rev, ...body }) : await call('portfolio.createRequest', body);
      onSaved(saved);
    } catch (err) {
      setError(toApiError(err));
    } finally {
      setBusy(false);
    }
  };
  const activePrograms = (programs?.programs ?? []).filter((p) => p.archivedAt === null || p.id === v.programId);
  return (
    <Modal
      title={request ? `Modifier la demande ${request.ref}` : 'Nouvelle demande'}
      onClose={onClose}
      wide
      footer={
        <>
          <Button onClick={onClose}>Annuler</Button>
          <Button data-shortcut="save" variant="primary" type="submit" form="demand-form" disabled={busy || !v.title.trim()}>
            {request ? 'Enregistrer' : 'Enregistrer la demande'}
          </Button>
        </>
      }
    >
      <form id="demand-form" className="demand-form" onSubmit={submit}>
        <ErrorBanner error={error} />
        <FormField label="Intitulé" htmlFor="dm-title" required>
          <input id="dm-title" value={v.title} onChange={(e) => set('title', e.target.value)} autoFocus />
        </FormField>
        <div className="demand-grid">
          <FormField label="Demandeur" htmlFor="dm-requester">
            <input id="dm-requester" value={v.requester} onChange={(e) => set('requester', e.target.value)} />
          </FormField>
          <FormField label="Direction ou service" htmlFor="dm-direction">
            <input id="dm-direction" list="dm-directions" value={v.direction} onChange={(e) => set('direction', e.target.value)} />
            <datalist id="dm-directions">
              {(programs?.directions ?? []).map((d) => (
                <option key={d} value={d} />
              ))}
            </datalist>
          </FormField>
          <FormField label="Sponsor pressenti" htmlFor="dm-sponsor">
            <input id="dm-sponsor" value={v.sponsor} onChange={(e) => set('sponsor', e.target.value)} />
          </FormField>
          <FormField label="Urgence" htmlFor="dm-urgency">
            <select id="dm-urgency" value={v.urgency} onChange={(e) => set('urgency', e.target.value as RequestUrgency)}>
              {(Object.keys(REQUEST_URGENCY_LABELS) as RequestUrgency[]).map((u) => (
                <option key={u} value={u}>
                  {REQUEST_URGENCY_LABELS[u]}
                </option>
              ))}
            </select>
          </FormField>
          <FormField label="Date souhaitée" htmlFor="dm-date">
            <input id="dm-date" type="date" value={v.desiredDate} onChange={(e) => set('desiredDate', e.target.value)} />
          </FormField>
          <FormField label="Programme" htmlFor="dm-program" hint="Le projet créé y sera rattaché.">
            <select id="dm-program" value={v.programId} onChange={(e) => set('programId', e.target.value)}>
              <option value="">Aucun</option>
              {activePrograms.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </FormField>
        </div>
        <FormField label="Besoin exprimé" htmlFor="dm-need" hint="Dans les mots du demandeur, sans solution imposée.">
          <textarea id="dm-need" rows={4} value={v.need} onChange={(e) => set('need', e.target.value)} />
        </FormField>
        <FormField label="Résultat attendu et bénéfices" htmlFor="dm-result">
          <textarea id="dm-result" rows={3} value={v.expectedResult} onChange={(e) => set('expectedResult', e.target.value)} />
        </FormField>
        <FormField label="Contraintes connues" htmlFor="dm-constraints" hint="Délai, budget, réglementation…">
          <textarea id="dm-constraints" rows={2} value={v.constraints} onChange={(e) => set('constraints', e.target.value)} />
        </FormField>
        <FormField label="Première estimation" htmlFor="dm-estimate" hint="Périmètre pressenti, ordre de grandeur de charge, dépendances évidentes.">
          <textarea id="dm-estimate" rows={2} value={v.estimate} onChange={(e) => set('estimate', e.target.value)} />
        </FormField>
      </form>
    </Modal>
  );
}

/* ------------------------------------------------------------------ Fiche d'une demande */

function Detail({ label, value }: { label: string; value: string }) {
  if (!value.trim()) return null;
  return (
    <div className="demand-detail">
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  );
}

function RequestDialog({ request, criteria, programs, onClose }: { request: PortfolioRequest; criteria: PortfolioCriterion[]; programs: PortfolioPrograms | null; onClose: () => void }) {
  // Dernière version renvoyée par un geste de cette fenêtre : le geste suivant part de la bonne révision sans attendre le rechargement de la liste.
  const [fresh, setFresh] = useState<PortfolioRequest | null>(null);
  const r = fresh && fresh.id === request.id && fresh.rev > request.rev ? fresh : request;
  const [editing, setEditing] = useState(false);
  const [converting, setConverting] = useState(false);
  const [outcome, setOutcome] = useState<RequestOutcome | ''>('');
  const [note, setNote] = useState('');
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  const openProject = useOpenProject();
  const editable = EDITABLE.has(r.status);
  const active = criteria.filter((c) => c.archivedAt === null);
  const program = programs?.programs.find((p) => p.id === r.programId) ?? null;

  const run = async (fn: () => Promise<unknown>) => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (err) {
      setError(toApiError(err));
    } finally {
      setBusy(false);
    }
  };
  const decide = (e: FormEvent) => {
    e.preventDefault();
    if (!outcome) return;
    void run(async () => {
      setFresh(await call('portfolio.decideRequest', { id: r.id, rev: r.rev, outcome, note }));
      setOutcome('');
      setNote('');
    });
  };

  return (
    <>
      <Modal
        title={`Demande ${r.ref} — ${r.title}`}
        onClose={onClose}
        wide
        footer={
          <>
            {editable && <Button onClick={() => setEditing(true)}>Modifier</Button>}
            {r.status !== 'converted' && !editable && (
              <Button disabled={busy} onClick={() => void run(async () => setFresh(await call('portfolio.reopenRequest', { id: r.id, rev: r.rev })))}>
                Reprendre en qualification
              </Button>
            )}
            {r.status === 'accepted' && (
              <Button variant="primary" onClick={() => setConverting(true)}>
                Créer le projet
              </Button>
            )}
            {r.status === 'converted' && r.projectId && (
              <Button variant="primary" onClick={() => openProject(r.projectId!, 'cockpit')}>
                Ouvrir le projet
              </Button>
            )}
            <Button onClick={onClose}>Fermer</Button>
          </>
        }
      >
        <ErrorBanner error={error} />
        <p>
          <span className={`demand-status demand-status-${r.status}`} data-demande-statut="">
            {REQUEST_STATUS_LABELS[r.status]}
          </span>{' '}
          <span className="muted small">
            Reçue le {formatDateTime(r.createdAt)} ({r.createdBy}) · urgence {REQUEST_URGENCY_LABELS[r.urgency].toLowerCase()}
            {r.desiredDate ? ` · souhaitée pour le ${formatDateFr(r.desiredDate)}` : ''}
          </span>
        </p>
        <dl className="demand-details">
          <Detail label="Demandeur" value={r.requester} />
          <Detail label="Direction ou service" value={r.direction} />
          <Detail label="Sponsor pressenti" value={r.sponsor} />
          <Detail label="Programme" value={program?.name ?? ''} />
          <Detail label="Besoin exprimé" value={r.need} />
          <Detail label="Résultat attendu et bénéfices" value={r.expectedResult} />
          <Detail label="Contraintes connues" value={r.constraints} />
          <Detail label="Première estimation" value={r.estimate} />
        </dl>

        <section className="portfolio-block" aria-label="Qualification">
          <h2>Qualification</h2>
          {active.length === 0 ? (
            <p className="muted">Aucun critère de priorité : ajoutez-en dans le Portefeuille, onglet « Priorités ». Les demandes se notent sur les mêmes critères que les projets.</p>
          ) : (
            <table className="table demand-scores" aria-label="Notes de la demande">
              <thead>
                <tr>
                  <th scope="col">Critère</th>
                  <th scope="col">Poids</th>
                  <th scope="col">Note (1 à 5)</th>
                </tr>
              </thead>
              <tbody>
                {active.map((c) => (
                  <tr key={c.id}>
                    <th scope="row">
                      {c.name}
                      {c.direction === 'higher_worse' && <span className="muted small"> (plus haut = moins bien)</span>}
                    </th>
                    <td className="portfolio-num">{c.weight}</td>
                    <td>
                      <select
                        aria-label={`Note « ${c.name} »`}
                        disabled={!editable || busy}
                        value={r.scores[c.id] ?? ''}
                        onChange={(e) => void run(async () => setFresh(await call('portfolio.setRequestScore', { id: r.id, criterionId: c.id, score: e.target.value ? Number(e.target.value) : null })))}
                      >
                        <option value="">—</option>
                        {[1, 2, 3, 4, 5].map((n) => (
                          <option key={n} value={n}>
                            {n}
                          </option>
                        ))}
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          <p>
            Score : <strong data-demande-score="">{scoreLabel(r)}</strong> <span className="muted small">— une aide à la décision, jamais une décision.</span>
          </p>
        </section>

        {(editable || r.decisions.length > 0) && (
          <section className="portfolio-block" aria-label="Décision">
            <h2>Décision</h2>
            {r.decisions.length > 0 && (
              <ol className="demand-decisions">
                {r.decisions.map((d) => (
                  <li key={d.id}>
                    <strong>{REQUEST_STATUS_LABELS[d.outcome]}</strong> le {formatDateTime(d.decidedAt)} ({d.decidedBy}) : {d.note}
                  </li>
                ))}
              </ol>
            )}
            {editable && (
              <form className="demand-decide" onSubmit={decide}>
                <fieldset>
                  <legend>Votre décision</legend>
                  {(Object.keys(REQUEST_OUTCOME_LABELS) as RequestOutcome[])
                    .filter((o) => o !== r.status)
                    .map((o) => (
                      <label key={o} className="demand-choice">
                        <input type="radio" name="demand-outcome" value={o} checked={outcome === o} onChange={() => setOutcome(o)} /> {REQUEST_OUTCOME_LABELS[o]}
                      </label>
                    ))}
                </fieldset>
                <FormField label="Justification" htmlFor="dm-note" required>
                  <textarea id="dm-note" rows={2} value={note} onChange={(e) => setNote(e.target.value)} />
                </FormField>
                <Button variant="primary" type="submit" disabled={busy || !outcome || !note.trim()}>
                  Enregistrer la décision
                </Button>
              </form>
            )}
          </section>
        )}
      </Modal>
      {editing && <RequestFormDialog request={r} programs={programs} onClose={() => setEditing(false)} onSaved={() => setEditing(false)} />}
      {converting && (
        <NewProjectWizard
          fromRequest={{
            ref: r.ref,
            name: r.title,
            description: [r.need, r.expectedResult && `Résultat attendu : ${r.expectedResult}`].filter(Boolean).join('\n\n'),
            fields: (projectFields) => requestProjectFields(r, projectFields),
            link: async (inBatch, projectId) => {
              await inBatch('portfolio.convertRequest', { id: r.id, rev: r.rev, projectId });
            },
          }}
          onClose={() => setConverting(false)}
          onCreated={(id) => {
            setConverting(false);
            openProject(id, 'cockpit');
          }}
        />
      )}
    </>
  );
}
