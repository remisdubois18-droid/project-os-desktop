/**
 * Entrée « Réunions » du menu (chantier U, lots U3 et U5 ; R-50 Q8) : toutes les réunions des projets actifs que le
 * compte peut lire, à venir et passées. Données : API existantes seulement (`projects.list`, puis `meetings.list` par
 * projet, REP-20261005-1230-U, U-10 (c)), appelées seulement si le droit est acquis (lecture sans trace, MC69-U-2) ;
 * aucun calcul refait : date, état et compte rendu viennent du module des réunions. Un projet non lisible est compté,
 * sans rien afficher de lui. Ouvrir une réunion mène à l'onglet « Réunions » de son projet, réunion choisie.
 */
import { useEffect, useMemo, useState } from 'react';
import type { GuestMeetingSummary, MeetingSummary } from '../../../core/contracts/api/meetings';
import type { ProjectSummary } from '../../../core/contracts/entities';
import { addDays, formatDateFr, toIsoDate } from '../../../core/domain/dates';
import { call, callFor } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { Badge, EmptyState, ErrorBanner, Spinner } from '../../components/ui';
import { loadGenerations, readProjectRights, SupersededLoadError } from '../../components/permissions';
import { plural } from '../../components/text';
import { useNavigation } from '../../shell/navigation';
import { requestMeeting } from '../../shell/menu/meeting-request';
import { ListErrorNotice } from '../projects/partial-read-notice';
import { GuestCopyPanel } from './GuestCopyPanel';

type Period = 'week' | 'upcoming' | 'past' | 'all';

const PERIODS: [Period, string][] = [
  ['week', 'Cette semaine'],
  ['upcoming', 'À venir'],
  ['past', 'Passées'],
  ['all', 'Toutes'],
];

const CATEGORY_LABELS = { todo: 'À venir', active: 'En cours', done: 'Tenue', cancelled: 'Annulée' } as const;

interface Row {
  project: ProjectSummary;
  meeting: MeetingSummary;
}

/** Un seul chargement actif : une relecture plus récente, ou l'écran quitté, arrête le précédent (LIV-20261006-0735-U). */
const generations = loadGenerations();

/**
 * Réunions de chaque projet actif lisible ; un refus ou une erreur sur un projet n'empêche pas les autres. Un
 * chargement dépassé ou un écran quitté n'appelle plus le noyau (LIV-20261006-0735-U).
 */
export async function loadAllMeetings(): Promise<{ rows: Row[]; refused: number; failed: number }> {
  const isLatest = generations.start();
  // Droits lus une fois pour l'espace, puis par projet seulement si besoin (MC73-UB-7) ; compte contrôlé avant chaque appel.
  const rights = await readProjectRights(['meetings.list'], isLatest);
  const projects = await callFor(rights.account, 'projects.list', { status: ['active'] });
  // Projets lus en parallèle (chargement court, LIV-20261006-0735-U) ; aucun appel d'un chargement dépassé.
  const results = await Promise.all(
    projects.map(async (project) => {
      // Droits du projet lus dans le `try` : une erreur sur un projet le compte « en échec », sans faire échouer l'écran
      // (MC84-U-2) ; un chargement dépassé s'arrête, lui, en entier.
      try {
        if (!(await rights.forProject(project.id, project.copy))('meetings.list')) return { project, meetings: [] as MeetingSummary[], refused: true, failed: false };
        rights.ensureCurrent();
        return { project, meetings: await callFor(rights.account, 'meetings.list', { projectId: project.id }), refused: false, failed: false };
      } catch (e) {
        if (e instanceof SupersededLoadError) throw e;
        return { project, meetings: [] as MeetingSummary[], refused: false, failed: true };
      }
    }),
  );
  return {
    rows: results.flatMap((r) => r.meetings.map((meeting) => ({ project: r.project, meeting }))),
    refused: results.filter((r) => r.refused).length,
    failed: results.filter((r) => r.failed).length,
  };
}

export function AllMeetingsPage() {
  const { navigate } = useNavigation();
  useEffect(() => () => generations.cancel(), []);
  const data = useQuery(loadAllMeetings, [], (n) => n.some((x) => x.entityKind === 'project' || x.entityKind.startsWith('meeting') || x.entityKind === 'item' || x.entityKind.startsWith('access_')));
  /**
   * « Réunions où je suis invité » (R-48 ; écran des copies, REP-20261009-2230 point 4) : copies remises à ce
   * poste par la synchronisation, propres au compte titulaire de son jeton — la section n'existe que s'il y a
   * une copie (ou une erreur à montrer) ; lecture locale, sans droit particulier (`always` au catalogue).
   */
  const invited = useQuery(() => call('meetings.listInvited', {}), []);
  const [guestCopy, setGuestCopy] = useState<GuestMeetingSummary | null>(null);
  const [period, setPeriod] = useState<Period>('week');
  const [query, setQuery] = useState('');
  const today = toIsoDate(new Date());
  const weekEnd = addDays(today, 6);

  const rows = useMemo(() => {
    const q = query.trim().toLocaleLowerCase('fr');
    return (data.data?.rows ?? [])
      .filter(({ meeting: m }) => {
        if (period === 'week') return !!m.date && m.date >= today && m.date <= weekEnd;
        if (period === 'upcoming') return !m.date || m.date >= today;
        if (period === 'past') return !!m.date && m.date < today;
        return true;
      })
      .filter(({ project, meeting: m }) => !q || `${m.item.ref} ${m.item.title} ${project.name}`.toLocaleLowerCase('fr').includes(q))
      .sort((a, b) => {
        const da = a.meeting.date ?? '9999-12-31';
        const db = b.meeting.date ?? '9999-12-31';
        if (da !== db) return period === 'past' ? (da < db ? 1 : -1) : da < db ? -1 : 1;
        return a.project.name.localeCompare(b.project.name, 'fr');
      });
  }, [data.data, period, query, today, weekEnd]);

  const open = (r: Row) => {
    requestMeeting(r.project.id, r.meeting.item.id);
    navigate({ kind: 'project', projectId: r.project.id, tab: 'tab:meetings' });
  };

  return (
    <div className="page meetings-all">
      <header className="page-header">
        <div>
          <h1>Réunions</h1>
          <p className="muted">Les réunions de vos projets actifs. Pour planifier une réunion, ouvrez la rubrique « Réunions » de son projet.</p>
        </div>
      </header>
      {/* Audit de simplicité (S4, D-450) : sans aucune réunion dans les projets, ni période ni recherche. */}
      {(data.data?.rows.length ?? 0) > 0 && (
      <div className="view-toolbar" role="group" aria-label="Période">
        {PERIODS.map(([key, label]) => (
          <button key={key} type="button" className="btn btn-secondary btn-sm" aria-pressed={period === key} onClick={() => setPeriod(key)}>
            {label}
          </button>
        ))}
        <label className="sr-only" htmlFor="meetings-all-search">
          Rechercher une réunion
        </label>
        <input id="meetings-all-search" type="search" placeholder="Rechercher par titre, référence ou projet" value={query} onChange={(e) => setQuery(e.target.value)} />
        {data.data && <span className="muted small">{plural(rows.length, 'réunion', 'réunions', 'Aucune réunion')}</span>}
      </div>
      )}
      {/* Liste des projets refusée : message expliqué avec « Détails » (fiche `uc08-visibilite`, T0). */}
      <ListErrorNotice error={data.error} />
      {data.loading && !data.data && <Spinner />}
      {data.data && data.data.refused > 0 && (
        <p className="muted small" role="status">
          {plural(
            data.data.refused,
            'projet que votre compte ne peut pas lire en entier : ses réunions ne sont pas listées.',
            'projets que votre compte ne peut pas lire en entier : leurs réunions ne sont pas listées.',
          )}
        </p>
      )}
      {data.data && data.data.failed > 0 && (
        <p className="muted small" role="status">
          {plural(data.data.failed, 'projet n’a pas pu être lu (erreur) : ses réunions ne sont pas listées.', 'projets n’ont pas pu être lus (erreur) : leurs réunions ne sont pas listées.')}
        </p>
      )}
      {data.data && rows.length === 0 && (
        <EmptyState title={data.data.rows.length === 0 ? 'Aucune réunion' : period === 'week' ? 'Aucune réunion cette semaine' : 'Aucune réunion'}>
          {data.data.refused + data.data.failed > 0
            ? 'Aucune réunion dans les projets que votre compte peut lire.'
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
                <th scope="col">Date</th>
                <th scope="col">Réunion</th>
                <th scope="col">Projet</th>
                <th scope="col">État</th>
                <th scope="col">Compte rendu</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.meeting.item.id} data-item-ref={r.meeting.item.ref} data-project={r.project.name}>
                  <td>{r.meeting.date ? formatDateFr(r.meeting.date) : 'Sans date'}</td>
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
                  <td>{r.meeting.category ? <Badge tone={r.meeting.category === 'done' ? 'success' : r.meeting.category === 'cancelled' ? 'warning' : 'neutral'}>{CATEGORY_LABELS[r.meeting.category]}</Badge> : '—'}</td>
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
                <caption className="sr-only">Copies de réunions reçues où votre compte est invité</caption>
                <thead>
                  <tr>
                    <th scope="col">Date</th>
                    <th scope="col">Réunion</th>
                    <th scope="col">Projet</th>
                    <th scope="col">État</th>
                    <th scope="col">Compte rendu</th>
                  </tr>
                </thead>
                <tbody>
                  {invited.data.map((g) => (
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
                      <td>{g.category ? <Badge tone={g.category === 'done' ? 'success' : g.category === 'cancelled' ? 'warning' : 'neutral'}>{CATEGORY_LABELS[g.category as keyof typeof CATEGORY_LABELS] ?? g.category}</Badge> : '—'}</td>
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
