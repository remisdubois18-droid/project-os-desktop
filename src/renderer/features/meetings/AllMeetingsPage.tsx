/**
 * Entrée « Réunions » du menu : toutes les réunions des projets actifs, à venir et passées. Aucun calcul refait : date, état et
 * compte rendu viennent du module des réunions. Un projet dont la lecture échoue est compté. Ouvrir une réunion mène à l'onglet
 * « Réunions » de son projet, réunion choisie.
 */
import type { SortColumns } from '../../../core/domain/table-sort';
import { SortTh, useTableSort } from '../../components/table-sort/TableSort';
import { useEffect, useMemo, useState } from 'react';
import type { GuestMeetingSummary, MeetingSummary } from '../../../core/contracts/api/meetings';
import type { ProjectSummary } from '../../../core/contracts/entities';
import type { StateCategory } from '../../../core/contracts/method';
import { addDays, formatDateFr, toIsoDate } from '../../../core/domain/dates';
import { searchFold } from '../../../core/domain/search-text';
import { hoursWithHere } from '../../../core/meetings/here';
import { compareSummaries } from '../../../core/meetings/order';
import { call } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { ensureLatest, loadGenerations } from '../../api/load-generations';
import { Badge, EmptyState, ErrorBanner, Spinner } from '../../components/ui';
import { plural } from '../../components/text';
import { useNavigation } from '../../shell/navigation';
import { AddInProject } from '../projects/AddInProject';
import { useCreateProject } from '../projects/use-create-project';
import { requestMeeting } from '../../shell/menu/meeting-request';
import { GuestCopyPanel } from './GuestCopyPanel';
import { meetingToClose } from './PastMeetingClose';

type Period = 'week' | 'upcoming' | 'past' | 'all';

const PERIODS: [Period, string][] = [
  ['week', 'Cette semaine'],
  ['upcoming', 'À venir'],
  ['past', 'Passées'],
  ['all', 'Toutes'],
];

const CATEGORY_LABELS = { todo: 'À venir', active: 'En cours', done: 'Tenue', cancelled: 'Annulée' } as const;

/** État d'une réunion à ce jour : passée et encore ouverte, elle est « À clore », comme dans son projet. */
function meetingStateLabel(m: Pick<MeetingSummary, 'date' | 'category'>, today: string): string {
  return meetingToClose(m, today) ? 'À clore' : m.category ? CATEGORY_LABELS[m.category] : '—';
}

interface Row {
  project: ProjectSummary;
  meeting: MeetingSummary;
}

/** Ce que compare chaque titre (D-1544). Statut : à clore, en cours, à venir, puis le reste. */
const STATE_ORDER = ['À clore', 'En cours', 'À venir', 'Tenue', 'Passée', 'Annulée'];
const stateRank = (label: string) => (STATE_ORDER.includes(label) ? STATE_ORDER.indexOf(label) : null);
const meetingSorts = (today: string): SortColumns<Row> => ({
  date: { value: ({ meeting: m }) => (m.date ? [m.date, m.hours?.start ?? ''] : null) },
  title: { value: ({ meeting: m }) => m.item.title },
  project: { value: (r) => r.project.name },
  state: { value: (r) => stateRank(meetingStateLabel(r.meeting, today)) },
  minutes: { value: (r) => r.meeting.minutesVersion, first: -1 },
});
const NO_COPIES: readonly GuestMeetingSummary[] = [];
const guestSorts = (today: string): SortColumns<GuestMeetingSummary> => ({
  date: { value: (g) => g.date },
  title: { value: (g) => g.title },
  project: { value: (g) => g.projectName },
  state: { value: (g) => stateRank(guestStateLabel(g, today)) },
  minutes: { value: (g) => g.minutesVersion, first: -1 },
});

/** Un seul chargement actif : une relecture plus récente, ou l'écran quitté, arrête le précédent (LIV-20261006-0735-U). */
const generations = loadGenerations();

/** Réunions de chaque projet actif ; une erreur sur un projet n'empêche pas les autres. Un chargement dépassé s'arrête en entier. */
export async function loadAllMeetings(): Promise<{ rows: Row[]; failed: number; projects: number }> {
  const isLatest = generations.start();
  const projects = await call('projects.list', { status: ['active'] });
  ensureLatest(isLatest);
  const results = await Promise.all(
    projects.map(async (project) => {
      try {
        return { project, meetings: await call('meetings.list', { projectId: project.id }), failed: false };
      } catch {
        return { project, meetings: [] as MeetingSummary[], failed: true };
      }
    }),
  );
  return {
    rows: results.flatMap((r) => r.meetings.map((meeting) => ({ project: r.project, meeting }))),
    failed: results.filter((r) => r.failed).length,
    projects: projects.length,
  };
}

/** Copie reçue où l'on est invité : passée et encore ouverte, elle est « Passée » ; seul l'organisateur peut la clore. */
function guestStateLabel(g: Pick<GuestMeetingSummary, 'date' | 'category'>, today: string): string {
  const m = { date: g.date, category: g.category as StateCategory | null };
  return meetingToClose(m, today) ? 'Passée' : m.category ? (CATEGORY_LABELS[m.category] ?? m.category) : '—';
}

/** Réunions de la période, dans l'ordre commun (date, heure de début, référence) ; les passées, de la plus récente à la plus ancienne. */
export function meetingRows(all: readonly Row[], p: { period: Period; query: string; today: string }): Row[] {
  const { period, today } = p;
  const weekEnd = addDays(today, 6);
  const q = searchFold(p.query).trim();
  const back = period === 'past' ? -1 : 1;
  return all
    .filter(({ meeting: m }) => {
      if (period === 'week') return !!m.date && m.date >= today && m.date <= weekEnd;
      if (period === 'upcoming') return !m.date || m.date >= today;
      if (period === 'past') return !!m.date && m.date < today;
      return true;
    })
    .filter(({ project, meeting: m }) => !q || searchFold(`${m.item.ref} ${m.item.title} ${project.name}`).includes(q))
    .sort((a, b) => back * compareSummaries(a.meeting, b.meeting) || a.project.name.localeCompare(b.project.name, 'fr'));
}

export function AllMeetingsPage({ initialPeriod = 'week' }: { initialPeriod?: Period }) {
  const { navigate } = useNavigation();
  const create = useCreateProject();
  useEffect(() => () => generations.cancel(), []);
  const data = useQuery(loadAllMeetings, [], (n) => n.some((x) => x.entityKind === 'project' || x.entityKind.startsWith('meeting') || x.entityKind === 'item'));
  /** « Réunions où je suis invité » : la section n'existe que si ce poste a reçu une copie de réunion (ou une erreur à montrer). */
  const invited = useQuery(() => call('meetings.listInvited', {}), []);
  const [guestCopy, setGuestCopy] = useState<GuestMeetingSummary | null>(null);
  const [period, setPeriod] = useState<Period>(initialPeriod);
  const [query, setQuery] = useState('');
  const today = toIsoDate(new Date());

  const rows = useMemo(() => meetingRows(data.data?.rows ?? [], { period, query, today }), [data.data, period, query, today]);

  const sorts = useMemo(() => ({ mine: meetingSorts(today), invited: guestSorts(today) }), [today]);
  const sort = useTableSort('meetings', rows, sorts.mine);
  const invitedSort = useTableSort('meetings-invited', invited.data ?? NO_COPIES, sorts.invited);

  const open = (r: Row) => {
    requestMeeting(r.project.id, r.meeting.item.id);
    navigate({ kind: 'project', projectId: r.project.id, tab: 'tab:meetings' });
  };

  return (
    <div className="page meetings-all">
      {create.dialog}
      <header className="page-header">
        <div>
          <h1>Réunions</h1>
          <p className="muted">Les réunions de vos projets actifs.</p>
        </div>
        {(data.data?.projects ?? 0) > 0 && (
          <div className="page-header-actions">
            <AddInProject kind="meeting" />
          </div>
        )}
      </header>
      {/* Audit de simplicité (S4, D-450) : sans aucune réunion dans les projets, ni période ni recherche. */}
      {(data.data?.rows.length ?? 0) > 0 && (
      <div className="view-toolbar">
        <span className="view-choice" role="group" aria-label="Période">
          {PERIODS.map(([key, label]) => (
            <button key={key} type="button" className="btn btn-secondary btn-sm" aria-pressed={period === key} onClick={() => setPeriod(key)}>
              {label}
            </button>
          ))}
        </span>
        <label className="sr-only" htmlFor="meetings-all-search">
          Rechercher une réunion
        </label>
        <input id="meetings-all-search" type="search" placeholder="Rechercher par titre, référence ou projet" value={query} onChange={(e) => setQuery(e.target.value)} />
        {data.data && <span className="muted small">{plural(rows.length, 'réunion', 'réunions', 'Aucune réunion')}</span>}
      </div>
      )}
      {/* Liste des projets non lue : message expliqué avec « Détails » (fiche `uc08-visibilite`, T0). */}
      <ErrorBanner error={data.error} />
      {data.loading && !data.data && <Spinner />}
      {data.data && data.data.failed > 0 && (
        <p className="muted small" role="status">
          {plural(data.data.failed, 'projet n’a pas pu être lu (erreur) : ses réunions ne sont pas listées.', 'projets n’ont pas pu être lus (erreur) : leurs réunions ne sont pas listées.')}
        </p>
      )}
      {data.data && rows.length === 0 && (
        <EmptyState action={data.data.projects === 0 ? create.button : undefined} title={data.data.rows.length === 0 ? 'Aucune réunion' : period === 'week' ? 'Aucune réunion cette semaine' : 'Aucune réunion'}>
          {data.data.failed > 0
            ? 'Aucune réunion dans les projets qui ont pu être lus.'
            : data.data.projects === 0
              ? 'Vous n’avez pas de projet actif.'
              : data.data.rows.length === 0
              ? 'Aucun de vos projets actifs n’a encore de réunion.'
              : 'Essayez une autre période ou une autre recherche.'}
        </EmptyState>
      )}
      {rows.length > 0 && (
        <div className="table-wrap">
          <table className="table meetings-all-table" data-testid="meetings-all">
            <caption className="sr-only">Réunions de vos projets</caption>
            <thead>
              <tr>
                <SortTh by={sort} id="date">Date</SortTh>
                <SortTh by={sort} id="title">Réunion</SortTh>
                <SortTh by={sort} id="project">Projet</SortTh>
                <SortTh by={sort} id="state">Statut</SortTh>
                <SortTh by={sort} id="minutes">Compte rendu</SortTh>
              </tr>
            </thead>
            <tbody>
              {sort.rows.map((r) => (
                <tr key={r.meeting.item.id} data-item-ref={r.meeting.item.ref} data-project={r.project.name}>
                  <td>{r.meeting.date ? [formatDateFr(r.meeting.date), r.meeting.hours ? hoursWithHere(r.meeting.date, r.meeting.hours) : ''].filter(Boolean).join(', ') : 'Sans date'}</td>
                  <td>
                    <button type="button" className="link-button" onClick={() => open(r)}>
                      <span className="ref">{r.meeting.item.ref}</span> {r.meeting.item.title}
                    </button>
                    <span className="muted small"> · {r.meeting.meetingTypeLabel}</span>
                    {r.meeting.pendingProposals > 0 && (
                      <span className="small"> · {plural(r.meeting.pendingProposals, 'proposition en attente', 'propositions en attente')}</span>
                    )}
                  </td>
                  <td>{r.project.name}</td>
                  <td>{r.meeting.category ? <Badge tone={r.meeting.category === 'done' ? 'success' : r.meeting.category === 'cancelled' ? 'warning' : 'neutral'}>{meetingStateLabel(r.meeting, today)}</Badge> : '—'}</td>
                  <td>{r.meeting.minutesVersion !== null ? `Publié (version ${r.meeting.minutesVersion})` : <span className="muted">Non publié</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {(invited.error || (invited.data && invited.data.length > 0)) && (
        <section className="meetings-invited" data-testid="meetings-invited" aria-labelledby="meetings-invited-h">
          <h2 id="meetings-invited-h">Réunions où je suis invité</h2>
          <p className="muted small">Copies de réunion reçues sur ce poste : lecture seule, elles ne remontent pas aux réunions vivantes des projets.</p>
          <ErrorBanner error={invited.error} />
          {invited.data && invited.data.length > 0 && (
            <div className="table-wrap">
              <table className="table meetings-all-table">
                <caption className="sr-only">Copies de réunions reçues où vous êtes invité</caption>
                <thead>
                  <tr>
                    <SortTh by={invitedSort} id="date">Date</SortTh>
                    <SortTh by={invitedSort} id="title">Réunion</SortTh>
                    <SortTh by={invitedSort} id="project">Projet</SortTh>
                    <SortTh by={invitedSort} id="state">Statut</SortTh>
                    <SortTh by={invitedSort} id="minutes">Compte rendu</SortTh>
                  </tr>
                </thead>
                <tbody>
                  {invitedSort.rows.map((g) => (
                    <tr key={g.meetingId} data-guest-meeting={g.meetingId}>
                      <td>{g.date ? formatDateFr(g.date) : 'Sans date'}</td>
                      <td>
                        <button type="button" className="link-button" onClick={() => setGuestCopy(g)}>
                          {g.title}
                        </button>
                        {g.unreadable ? (
                          <Badge tone="danger" title="Le document reçu ne peut pas être lu : ouvrez la ligne pour le motif.">
                            Illisible
                          </Badge>
                        ) : (
                          <span className="muted small"> · {g.meetingTypeLabel}</span>
                        )}
                      </td>
                      <td>{g.projectName}</td>
                      <td>{g.category ? <Badge tone={g.category === 'done' ? 'success' : g.category === 'cancelled' ? 'warning' : 'neutral'}>{guestStateLabel(g, today)}</Badge> : '—'}</td>
                      <td>{g.minutesVersion !== null ? `Publié (version ${g.minutesVersion})` : <span className="muted">Non publié</span>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}
      {guestCopy && <GuestCopyPanel invited={guestCopy} onClose={() => setGuestCopy(null)} />}
    </div>
  );
}
